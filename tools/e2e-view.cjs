#!/usr/bin/env node
// The view on odd screens and in the City (its walls, its landings and its wall kick too), end to end: real viewport changes mid-battle on an emulated phone and on a desktop, real touches on Push; the debug hook only starts battles, steps the sim and reads back. No real phone has run this.
//   node tools/e2e-view.cjs <url>        CHROME=<binary> uses another Chromium. tools/e2e.cjs runs it too
const { wait, frames, cityAt, cityRun } = require('./e2e-lib.cjs'), { pathToFileURL } = require('node:url'), path = require('node:path');

const tanHalf = deg => Math.tan(deg * Math.PI / 360), near = (a, b, d = 0.02) => Math.abs(a - b) < d;
const UPRIGHT = { width: 390, height: 844 }, SIDEWAYS = { width: 844, height: 390 };
// the title's slow orbit asks for 70 degrees (main.js, `fitFov(70)`); a battle asks for the setting, read from the page
const ATTRACT = 70;

async function viewChecks({ browser, url, check, watch }) {
  // the fitted fov is the game's own sum: a phone caps past 16:9, a desktop does not (main.js, `viewFov(fov, aspect, isTouch)`)
  const { viewFov } = await import(pathToFileURL(path.join(__dirname, '../src/client/view.js')).href), fit = (fov, vp, touch) => viewFov(fov, vp.width / vp.height, touch);
  const read = page => page.evaluate(() => { const b = __holdthat, h = document.getElementById('turnhint'), m = document.getElementById('gatemark'), t = /translate\((-?\d+)px, ?(-?\d+)px\)/.exec(m.style.transform);
    return { fov: b.camera.fov, aspect: b.camera.aspect, kick: b.FX.fovKick, set: b.SET.fov, hint: !h.hidden, opacity: h.style.opacity, mode: b.state.mode, W: innerWidth, H: innerHeight, mark: m.hidden || !t ? null : { x: +t[1], y: +t[2], edge: m.classList.contains('edge') } }; });
  // a battle opens on a fov kick: the fitted value is what it decays to
  const settled = async page => { for (let i = 0; i < 80 && (await read(page)).kick > 0; i++) await wait(250); await frames(page); return read(page); };
  const rotate = async (page, vp) => { await page.setViewportSize(vp); await frames(page); return read(page); };
  const open = async vp => { const ctx = await browser.newContext({ viewport: vp, ...(vp.touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : {}) }); const page = await ctx.newPage(); watch(page); await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 }); await frames(page);
    // each time the turn hint comes up, counted as it does: it is up for four and a half seconds, and a slow page can take longer than that to be asked
    await page.evaluate(() => { const h = document.getElementById('turnhint'); window.__hints = 0; new MutationObserver(() => { if (!h.hidden) window.__hints++; }).observe(h, { attributes: true, attributeFilter: ['hidden'] }); }); return { ctx, page }; };
  const battle = (page, which) => page.evaluate(which => { const b = __holdthat; b.startBattle(which, { side: 0 }); b.skipIntro(); }, which);

  /* ---------- a phone ---------- */
  const { ctx, page } = await open({ ...UPRIGHT, touch: true });
  let r = await read(page); check('view: the attract camera widens upright too', near(r.fov, fit(ATTRACT, UPRIGHT, true)), { fov: r.fov, want: fit(ATTRACT, UPRIGHT, true) });
  await battle(page, 'tdm'); await frames(page);
  check('view: an upright battle opens with the turn hint', await page.evaluate(() => window.__hints) >= 1);
  r = await settled(page); check('view: 390x844 widens until it sees 70 degrees across', near(r.fov, fit(r.set, UPRIGHT, true)) && near(r.aspect, 390 / 844, 1e-6), { fov: r.fov, want: fit(r.set, UPRIGHT, true), aspect: r.aspect });
  // the crosshair: the spread at real speed through the fitted fov, not the setting. A real tap on Push, the sim held still, so the sum can be redone here
  await page.evaluate(() => __holdthat.setManual(true)); await frames(page);
  const box = await page.locator('#tPush').boundingBox(); await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await page.evaluate(() => __holdthat.step(3)); await frames(page);
  const ring = () => page.evaluate(() => { const b = __holdthat, s = b.player, deg = (s.grab && s.contact || s.fr.legs || s.hold ? 0.06 : 0.15) + 0.03 * s.vel.length() + 0.075 * s.spin.length() + (s.staggerT > b.world.time ? 0.75 : 0), at = fov => 2 * Math.tan(deg * Math.PI / 90) / Math.tan(fov * Math.PI / 360) * innerHeight / 2; return { v: s.vel.length(), px: parseFloat(getComputedStyle(document.getElementById('cross')).getPropertyValue('--spread')), want: at(b.camera.fov), atSetting: at(b.SET.fov) }; });
  const c = await ring(); await page.setViewportSize(SIDEWAYS); await frames(page); const c2 = await ring();
  check('view: at speed the crosshair is the spread through the fitted fov, upright and on its side', c.v > 5 && near(c.px, c.want, 1) && !near(c.want, c.atSetting, 5) && near(c2.px, c2.want, 1), { upright: c, sideways: c2 });
  await page.evaluate(() => __holdthat.setManual(false));
  r = await settled(page); check('view: turning sideways mid-battle fits the view and hides the hint', near(r.fov, fit(r.set, SIDEWAYS, true)) && near(r.aspect, 844 / 390, 1e-6) && !r.hint && r.mode === 'play', { fov: r.fov, want: fit(r.set, SIDEWAYS, true), aspect: r.aspect, hint: r.hint });
  r = await rotate(page, UPRIGHT); check('view: turning upright mid-battle shows the hint again and fits the view', r.hint && r.opacity === '1' && near(r.aspect, 390 / 844, 1e-6) && near(r.fov, fit(r.set, UPRIGHT, true), 0.02 + r.kick * 7), { fov: r.fov, want: fit(r.set, UPRIGHT, true), kick: r.kick, aspect: r.aspect, hint: r.hint });
  // the old fade timer must not hide a hint that came back while it ran
  await page.waitForFunction(() => document.getElementById('turnhint').style.opacity === '0', null, { polling: 50, timeout: 20000 });
  await rotate(page, SIDEWAYS); await rotate(page, UPRIGHT); await wait(1500); const back = await read(page); await wait(5500); r = await read(page);
  check('view: turning away and back during the fade leaves the hint up, and it still fades on its own', back.hint && back.opacity === '1' && !r.hint, { back: { hint: back.hint, opacity: back.opacity }, later: { hint: r.hint } });
  const bar = { width: 390, height: 780 }; r = await rotate(page, bar); check('view: a browser bar going away follows the fov and does not bring the hint back', !r.hint && near(r.fov, fit(r.set, bar, true)), { hint: r.hint, fov: r.fov, want: fit(r.set, bar, true) });
  await rotate(page, SIDEWAYS); await page.evaluate(() => __holdthat.togglePause(true)); await frames(page, 1); r = await rotate(page, UPRIGHT); check('view: turning upright on the pause menu fits the view, with no hint over the menu', !r.hint && r.mode === 'pause' && near(r.fov, fit(r.set, UPRIGHT, true)), { hint: r.hint, mode: r.mode, fov: r.fov, want: fit(r.set, UPRIGHT, true) });
  await page.evaluate(() => __holdthat.togglePause(false)); await frames(page, 1);
  r = await read(page); check('view: a flip made on the pause menu is answered on the way back', r.hint && r.opacity === '1' && r.mode === 'play', { hint: r.hint, opacity: r.opacity });
  await page.evaluate(() => __holdthat.togglePause(true)); await frames(page, 1); const paused = await read(page);
  await page.evaluate(() => __holdthat.togglePause(false)); await frames(page, 1); r = await read(page);
  check('view: pausing with the hint up puts it away, and a resume with no flip does not bring it back', !paused.hint && paused.mode === 'pause' && !r.hint && r.mode === 'play', { paused: { hint: paused.hint, mode: paused.mode }, resumed: { hint: r.hint, mode: r.mode } });
  // a real hold on Push: the charge still pulls the view in, off the fitted value. Bodies are placed as the touch checks place them; the coil is the real press
  await battle(page, 0); await frames(page);
  await page.evaluate(() => { const b = __holdthat, st = b.world.cover[0]; b.setManual(true); b.player.contact = { kind: 'star', n: new b.THREE.Vector3(0, 1, 0), star: st }; b.player.grab = true; }); await frames(page);
  const base = (await settled(page)).fov, cdp = await ctx.newCDPSession(page), pb = await page.locator('#tPush').boundingBox();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pb.x + pb.width / 2, y: pb.y + pb.height / 2, id: 1 }] });
  let held = null; for (let i = 0; i < 20; i++) { await wait(200); held = await page.evaluate(() => ({ charge: !!__holdthat.P.charge, fov: __holdthat.camera.fov })); if (held.charge && held.fov < base - 0.2) break; }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.evaluate(() => __holdthat.setManual(false));
  check('view: holding Push pulls the fov in off the fitted value', held.charge && held.fov < base && held.fov >= base - 4.01, { base, held });
  // the gate marker: the same direction in the room on both screens, at the new size. A drill, where it shows
  await battle(page, 0); await frames(page, 4); const m0 = await read(page), m1 = await rotate(page, SIDEWAYS); const ndcY = m => (1 - m.mark.y / m.H * 2) * tanHalf(m.fov);
  check('view: the gate marker reads the new size when the phone turns', m0.mark && m1.mark && !m0.mark.edge && !m1.mark.edge && m1.mark.x === 422 && m0.mark.x === 195 && near(ndcY(m0), ndcY(m1), 0.02), { m0: m0.mark, m1: m1.mark });
  await ctx.close();
  // a phone that opens on its side
  const side = await open({ ...SIDEWAYS, touch: true }); await battle(side.page, 'tdm'); await frames(side.page);
  const opened = await read(side.page); r = await rotate(side.page, UPRIGHT);
  check('view: a battle opening on its side has no hint, and turning it upright shows it', !opened.hint && r.hint, { opened: opened.hint, upright: r.hint }); await side.ctx.close();
  // the title's showreel on a phone: the suit the camera is with stays on the part of the screen the menu leaves free. The menu's rectangle is the page's own (`#title .title-col`), the suit is put
  // through the page's own camera, and the clock is held: a tick a frame, read in the page as each frame is drawn. Two clips, from their start and from five seconds in, the camera given 15 frames to settle
  const filmed = (page, skip) => page.evaluate(skip => new Promise(done => { const b = __holdthat, c = b.camera, m = document.querySelector('#title .title-col').getBoundingClientRect(), v = new b.THREE.Vector3(), out = []; let f = 0; if (skip) b.step(skip);
    const each = () => {
      if (f >= 15) { const r = b.reel, s = r.playing ? b.world.soldiers[r.on] : null; if (!s) out.push({ kind: r.kind, ok: false }); else { v.copy(s.rpos || s.pos).applyMatrix4(c.matrixWorldInverse); const front = v.z < 0; v.applyMatrix4(c.projectionMatrix); const x = Math.round((v.x + 1) / 2 * innerWidth), y = Math.round((1 - v.y) / 2 * innerHeight);
        out.push({ kind: r.kind, x, y, ok: front && x >= 0 && x <= innerWidth && y >= 0 && y <= innerHeight && !(x >= m.left && x <= m.right && y >= m.top && y <= m.bottom) }); } }
      if (++f >= 40) return done({ menu: [m.left, m.top, m.right, m.bottom].map(Math.round), out }); b.step(1); requestAnimationFrame(each); };
    requestAnimationFrame(each); }), skip);
  // (the first and the last of the clips the title plays, reel.js REEL_PLAY, however many there are)
  const reel = await open({ ...UPRIGHT, touch: true }), clear = [], lastClip = await reel.page.evaluate(() => __holdthat.reel.clips.length - 1);
  for (const vp of [UPRIGHT, SIDEWAYS]) { await rotate(reel.page, vp);
    for (const n of [0, lastClip]) { const did = await reel.page.evaluate(n => { __holdthat.setManual(true); return __holdthat.reel.jump(n); }, n); await frames(reel.page, 3);
      for (const skip of [0, 300]) { const s = await filmed(reel.page, skip), bad = s.out.filter(p => !p.ok); clear.push({ size: `${vp.width}x${vp.height}`, clip: n, from: skip, did, menu: s.menu, read: s.out.length, kinds: [...new Set(s.out.map(p => p.kind))].join(), bad: bad.length, first: bad[0] }); } } }
  check('view: at 390x844 and 844x390 the suit the showreel\'s camera is with is on the screen and outside the menu\'s rectangle in every frame read, of two clips', lastClip > 0 && clear.length === 8 && clear.every(c => c.did === true && c.read === 25 && c.bad === 0), clear); await reel.ctx.close();

  /* ---------- a desktop ---------- */
  const d = await open({ width: 1280, height: 720 });
  // 1280x720 (16:9), a maximized browser wider than its monitor (1920x950) and 16:10 (1440x900): each is exactly the setting, as view.js fits it, with the aspect following the window
  const title = await read(d.page); await battle(d.page, 'tdm'); const sizes = [{ ...(await settled(d.page)), w: 1280, h: 720 }];
  for (const [w, h] of [[1920, 950], [1440, 900]]) { await d.page.setViewportSize({ width: w, height: h }); await frames(d.page); sizes.push({ ...(await settled(d.page)), w, h }); }
  check('view: on a desktop the attract camera stays at 70, and 1280x720, 1920x950 and 1440x900 are each exactly the setting with the aspect following the window and no hint',
    title.fov === ATTRACT && title.fov === fit(ATTRACT, { width: 1280, height: 720 }, false) && sizes.every(s => s.fov === s.set && s.fov === fit(s.set, { width: s.w, height: s.h }, false) && near(s.aspect, s.w / s.h, 1e-6)) && !sizes[0].hint,
    { title: title.fov, sizes: sizes.map(s => ({ w: s.w, h: s.h, fov: s.fov, set: s.set, aspect: s.aspect, hint: s.hint })) });
  const tall = await rotate(d.page, { width: 600, height: 900 }); await rotate(d.page, { width: 1280, height: 720 }); r = await settled(d.page);
  check('view: a tall desktop window widens with no phone hint, and back at 1280x720 it is exactly the setting again', tall.fov > tall.set && !tall.hint && r.fov === r.set && r.fov === fit(r.set, { width: 1280, height: 720 }, false) && !r.hint, { tall: { fov: tall.fov, set: tall.set, hint: tall.hint }, back: { fov: r.fov, set: r.set, hint: r.hint } });
  // third person, by its real key: at your own gate with the glass right behind you, your helmet is in the picture and out of its middle, the camera is in the room and the crosshair in the middle; a shot freezes the man under it, beside you or far; the key gives your own eyes back
  await d.page.evaluate(() => { const b = __holdthat; b.startBattle('duel', { side: 0, map: 'sphere' }); b.skipIntro(); b.setManual(true); }); await frames(d.page); const own = await d.page.evaluate(() => __holdthat.viewModel.visible), until = (hands, page = d.page) => page.waitForFunction(h => __holdthat.viewModel.visible === h && (h || __holdthat.third().k === 1), hands, { timeout: 20000 }).then(() => frames(page, 2));
  await d.page.keyboard.press('Comma'); await until(false);
  const tp = await d.page.evaluate(() => { const b = __holdthat, s = b.player, at = (s.rpos || s.pos).clone().addScaledVector(s.up, 0.6).applyMatrix4(b.camera.matrixWorldInverse), c = document.getElementById('cross').getBoundingClientRect(); b.C.bind(b.world); return { off: Math.atan2(Math.hypot(at.x, at.y), -at.z) * 180 / Math.PI, far: at.length(), room: b.C.nearestSurface(b.camera.position, at.clone(), 0).d, cross: [c.left + c.width / 2 - innerWidth / 2, c.top + c.height / 2 - innerHeight / 2] }; });
  check('view: third person with a wall behind you keeps your helmet in the picture and clear of its middle, the camera inside the room and the crosshair in the middle', own && tp.far > 0.5 && tp.off > 20 && tp.off < 75 && tp.room > 0.1 && tp.cross.every(x => Math.abs(x) < 1.5), { own, tp });
  const shots = []; for (const far of [4, 25]) { await d.page.evaluate(far => { const b = __holdthat; b.startBattle('duel', { side: 0, map: 'sphere' }); b.skipIntro(); b.setManual(true); const me = b.player, foe = b.world.soldiers.find(s => s.army.side !== me.army.side), f = new b.THREE.Vector3(0, 0, -1).applyQuaternion(b.camera.quaternion); b.P.dragLook = true; me.pos.set(0, 14, 20); me.vel.set(0, 0, 0); me.contact = null; me.grab = false; foe.puppet = true; foe.vel.set(0, 0, 0); foe.contact = null; b.step(1); window.__far = far; window.__foe = foe; }, far); await frames(d.page, 70);
    shots.push(await d.page.evaluate(() => { const b = __holdthat, foe = window.__foe, f = new b.THREE.Vector3(0, 0, -1).applyQuaternion(b.camera.quaternion), got = []; foe.pos.copy(b.camera.position).addScaledVector(f, window.__far); foe.vel.set(0, 0, 0); b.tap((w, k) => { if (k) for (const e of w.events) if (e.type === 'shot') got.push(e.hit); }); const c = document.getElementById('c'), o = { button: 0, buttons: 1, bubbles: true, clientX: 640, clientY: 360 }; c.dispatchEvent(new MouseEvent('mousedown', o)); b.step(4); window.dispatchEvent(new MouseEvent('mouseup', { ...o, buttons: 0 })); b.step(2); b.tap(null); return { far: window.__far, got, foe: foe.id }; })); }
  check('view: in third person the shot meets the man under the crosshair, four metres before the camera and twenty-five', shots.every(s => s.got[0] === s.foe), shots);
  // a cut leaves a moment after its press, and the rules read the aim again then: from a hold on the wall it still goes to the crosshair
  const cut = await d.page.evaluate(() => { const b = __holdthat; b.startBattle('duel', { side: 0, map: 'steel' }); b.skipIntro(); b.setManual(true); const me = b.player, foe = b.world.soldiers.find(s => s.army.side !== me.army.side); foe.puppet = true; b.P.dragLook = true; me.pos.set(b.C.HX - 1.06, 10, 5); me.vel.set(0, 0, 0); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft', bubbles: true })); b.drawSlot(2); b.step(40); return !!me.contact; }); await frames(d.page, 60);
  const blow = await d.page.evaluate(() => { const b = __holdthat, me = b.player, foe = b.world.soldiers.find(s => s.army.side !== me.army.side), f = new b.THREE.Vector3(0, 0, -1).applyQuaternion(b.camera.quaternion), out = []; const c = b.third().off.z, at = b.camera.position.clone().addScaledVector(f, c + 1.6); foe.pos.copy(at); foe.vel.set(0, 0, 0); b.step(10); const eye = me.pos.clone().addScaledVector(me.up, b.C.EYE), want = at.clone().sub(eye).normalize(), o = { button: 0, buttons: 1, bubbles: true, clientX: 640, clientY: 360 };
    b.tap((w, k) => { if (k && me.arc) out.push(+(me.aim.angleTo(want) * 180 / Math.PI).toFixed(1)); }); document.getElementById('c').dispatchEvent(new MouseEvent('mousedown', o)); b.step(2); window.dispatchEvent(new MouseEvent('mouseup', { ...o, buttons: 0 })); b.step(20); b.tap(null); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ShiftLeft', bubbles: true })); return { hand: me.hand, look: +(f.angleTo(want) * 180 / Math.PI).toFixed(1), out }; });
  check('view: in third person a cut from a hold on the wall is aimed at the crosshair until it lands', cut && blow.out.length > 3 && blow.out.slice(0, 6).every(a => a < 12 && a < blow.look / 2), { cut, blow });
  await d.page.keyboard.press('Comma'); await until(true); const eyes = await d.page.evaluate(() => { const b = __holdthat, s = b.player; return { hands: b.viewModel.visible, k: b.third().k, blocked: document.getElementById('blocked').hidden, from: b.camera.position.distanceTo((s.rpos || s.pos).clone().addScaledVector(s.up, b.C.EYE)) }; }); check('view: the same key gives your own eyes back', eyes.hands && eyes.k === 0 && eyes.blocked && eyes.from < 0.4, eyes);
  // another soldier's gun points where his shot goes, whatever his body is doing: read as each shot is drawn, in a battle of bots
  await d.page.evaluate(() => { const b = __holdthat; b.startBattle('tdm', { side: 0, map: 'steel', arms: 'guns' }); b.skipIntro(); b.setManual(true); const seen = new Map(), V = b.THREE.Vector3; window.__guns = [];
    b.onDraw(w => { for (const s of w.soldiers) { const f = s.fxAim, A = s.anim; if (!f || seen.get(s.id) === f) continue; seen.set(s.id, f); if (s === b.player || s.full || s.fr.arms || !A || s.hand !== 'gun') continue; window.__guns.push(A.gunOn ? new V(0, 0, 1).applyQuaternion(A.gun).angleTo(f.d) * 180 / Math.PI : 180); } }); });
  let guns = []; for (let i = 0; i < 400 && guns.length < 8; i++) { await d.page.evaluate(() => __holdthat.step(6)); await frames(d.page, 1); guns = await d.page.evaluate(() => window.__guns); }
  check('view: every shot a bot fires leaves along the gun drawn in his hands', guns.length >= 8 && guns.every(a => a < 1), guns.map(a => +a.toFixed(1)));
  await d.ctx.close();

  /* ---------- the City, and your up (surfaceview.js) ---------- */
  const c1 = await open({ width: 1280, height: 720 }), P = c1.page; if (await P.evaluate(() => document.getElementById('trainSub').hidden)) await P.click('#trainMenu'); await P.click('#cityBtn');
  const inCity = await P.waitForFunction(() => __holdthat.state.mode === 'play' && __holdthat.world.map === 'city', null, { timeout: 60000 }).then(() => true, () => false); await P.waitForFunction(() => __holdthat.world.tick > 70, null, { timeout: 60000 });
  const place = () => P.evaluate(() => { const b = __holdthat, t = b.world.stars.find(s => s.part === 'tower' && s.h.y > 14 && s.h.x > 8 && s.min.y < -79), s = b.player; b.setManual(true); s.pos.set(t.c.x, t.min.y + 6, t.max.z + 1.2); s.vel.set(0, 0, -2); s.contact = null; b.P.bodyQ.identity(); b.P.pitch = 0; }); await place();
  const upNow = () => P.evaluate(() => { const b = __holdthat, u = new b.THREE.Vector3(0, 1, 0).applyQuaternion(b.P.bodyQ), n = b.player.contact && b.player.contact.n; return { up: u.toArray().map(x => +x.toFixed(3)), n: n && n.toArray(), y: b.player.pos.y, levels: b.P.levels }; });
  const run = async n => { for (let i = 0; i < n; i++) { await P.evaluate(() => __holdthat.step(6)); await frames(P, 2); } };
  await P.keyboard.down('ShiftLeft'); await run(25); await run(10); const held0 = await upNow(); await P.keyboard.down('KeyW'); await run(10); await P.keyboard.up('KeyW'); const climbed = await upNow(); await P.keyboard.up('ShiftLeft');
  check('view: City in the menu opens the city; on a tower your view stays level, and forward climbs it', inCity && held0.up[1] > 0.999 && climbed.up[1] > 0.999 && climbed.y > held0.y + 3, { inCity, held: held0, climbed });
  // nothing but his own look turns the view where there is gravity: the owner gets dizzy when it turns by itself, so Feet down has no say there, on or off
  await P.evaluate(() => __holdthat.togglePause(true)); await P.click('#pauseSettings'); await P.click('#setTab-screen'); await P.click('.srow:has(#sSurface)'); await P.keyboard.press('Escape'); await frames(P); const set = await P.evaluate(() => ({ surface: __holdthat.SET.surface, kept: JSON.parse(localStorage.getItem('hold-that.settings')).surface })); await P.evaluate(() => __holdthat.state.mode === 'pause' && __holdthat.togglePause(false)); await P.waitForFunction(() => __holdthat.state.mode === 'play', null, { timeout: 20000 });
  await place(); await P.keyboard.down('ShiftLeft'); await run(15); const heldOn = await upNow(); await P.keyboard.down('KeyW'); await run(10); await P.keyboard.up('KeyW'); const climbedOn = await upNow(); await P.keyboard.up('ShiftLeft');
  check('view: with Feet down switched on in Settings, Display, a held wall in the City still never turns your view', set.surface === 1 && set.kept === 1 && !!heldOn.n && heldOn.up[1] > 0.999 && climbedOn.up[1] > 0.999 && climbedOn.y > heldOn.y + 3, { set, held: heldOn, climbed: climbedOn });

  /* ---------- the City's moves, by their keys ---------- */
  const K = P.keyboard, last = l => l[l.length - 1], turned = (a, b) => Math.hypot(...a.map((x, i) => x - b[i])), chord = async (...keys) => { for (const k of keys) await K.down(k); const l = await cityRun(P, 18); for (const k of keys.reverse()) await K.up(k); return l; };
  // the same running jump twice, C held at the second one's landing
  const jump = async c => { await cityAt(P, { at: [22, -78.93, 60] }); await K.down('KeyW'); await cityRun(P, 84); await K.press('Space'); const l = await cityRun(P, 12); if (c) await K.down('KeyC'); l.push(...await cityRun(P, 48)); await K.up('KeyC'); await K.up('KeyW'); return { air: Math.max(...l.filter(x => !x.floor).map(x => x.flat)), rolled: l.some(x => x.roll), end: last(l).flat }; };
  const plain = await jump(false), rolled = await jump(true);
  check('move: C at the landing of a running jump in the City rolls him and keeps his speed, and without C he lands with no roll', !plain.rolled && rolled.rolled && plain.air > 15 && rolled.air > 15 && rolled.end > rolled.air * 0.85 && rolled.end > plain.end + 4, { plain, rolled });
  await cityAt(P, { at: [45, -70.93, -8], vel: [9, 2, 0], look: [-1, 1, 0] }); let met = null; for (let i = 0; i < 40 && !(met && met.fold); i++) met = last(await cityRun(P, 1)); await K.down('Space'); await cityRun(P, 2); await K.up('Space'); const off = last(await cityRun(P, 12));
  check('move: Space as he folds on a wall in the air, with no Grab, kicks him off it at speed', met.fold && met.wall && !met.grab && !off.wall && off.vel[0] < -7 && off.speed > 9, { met: met.at, off: off.at, vel: off.vel });
  await cityAt(P, { at: [45, -78.93, 56.3] }); const foot = last(await cityRun(P, 6)), press = await chord('ShiftLeft', 'ControlLeft', 'KeyC'), on = last(await cityRun(P, 6)); await K.down('KeyW'); const up = last(await cityRun(P, 60)); await K.up('KeyW');
  check('view: Shift, Ctrl and C at a wall in the City puts him on it with the view as it was, and W climbs', foot.floor && on.wall && on.grab && press.every(l => turned(l.fwd, foot.fwd) < 1e-3) && up.at[1] > on.at[1] + 4, { foot: foot.at, on: on.at, up: up.at, fwd: [foot.fwd, on.fwd] });
  // the wall as his floor: up points out of it, and once he looks along it W goes along it, not up it
  const hold = last(await cityRun(P, 6)); await chord('ShiftLeft', 'KeyV'); const floor = last(await cityRun(P, 60));
  await P.mouse.move(640, 360); await P.mouse.down(); await P.mouse.move(1040, 360, { steps: 4 }); await P.mouse.up(); const from = last(await cityRun(P, 12)); await K.down('KeyW'); const to = last(await cityRun(P, 30)); await K.up('KeyW');
  const way = [to.at[0] - from.at[0], to.at[1] - from.at[1]], see = [from.fwd[0], from.fwd[1]], along = (way[0] * see[0] + way[1] * see[1]) / (Math.hypot(...way) * Math.hypot(...see));
  check('view: Shift and V on the wall makes it his floor, and W walks where he looks along it', hold.up[1] > 0.999 && floor.up[2] > 0.9 && Math.hypot(...way) > 2 && Math.abs(way[0]) > 1 && along > 0.98, { before: hold.up, floor: floor.up, way, see, along });
  // the next battle begins with W still down from the climb: he runs where he looks, not on along the wall he was on
  await cityAt(P, { at: [45, -78.93, 56.3] }); await cityRun(P, 6); await chord('ShiftLeft', 'ControlLeft', 'KeyC'); await K.down('KeyW'); await cityRun(P, 40); await cityAt(P, { at: [22, -78.93, 60], look: [-0.6, 0, -0.8] }); const go = await cityRun(P, 60); await K.up('KeyW'); const g0 = go[0].at, g1 = last(go).at, ran = [g1[0] - g0[0], g1[2] - g0[2]], far = Math.hypot(...ran);
  check('move: a battle begun again while W is held on a climb runs him where he looks', far > 4 && (ran[0] * -0.6 + ran[1] * -0.8) / far > 0.99, { ran }); await c1.ctx.close();
  const c3 = await open({ width: 1280, height: 720 }); await battle(c3.page, 'duel'); check('view: and in a battle it is off until asked for', await c3.page.evaluate(() => !__holdthat.surfaceOn() && !__holdthat.SET.surface)); await c3.ctx.close();
  await waitCheck({ browser, check, watch });
}

// the test room (mise run try) is in a build of its own, so this makes one and serves it: a moment opened by its link, the pointer free, stands on its tick until the first press, and that press does nothing else
async function waitCheck({ browser, check, watch }) {
  const fs = require('node:fs'), os = require('node:os'), root = path.join(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'holdthat-wait-')), dist = path.join(dir, 'dist'); let s = null;
  try {
    require('node:child_process').execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'error'], { cwd: root, env: { ...process.env, VITE_TRY: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
    fs.writeFileSync(path.join(dist, 'build.json'), JSON.stringify({ id: 'check', note: '' }));
    s = await (await import(pathToFileURL(path.join(__dirname, 'try.mjs')).href)).serve({ port: 0, host: '127.0.0.1', dir, dist }); const { replayScene } = await import(pathToFileURL(path.join(root, 'src/sim/index.js')).href);
    const at = p => p.evaluate(() => { const b = __holdthat, r = b.sandbox.recording(); return { tick: b.world.tick, waiting: __try.waiting, frames: __try.frames.list.length, log: r.log.length, shots: b.pilot.stats.shots, ropes: window.__ropes, hand: b.player.hand, hint: !document.getElementById('lockhint').hidden, lock: !!document.pointerLockElement }; });
    // (a script of Playwright's counts as the player's own press, and the page would be given the pointer for it: a page opened by a link has had none)
    const unpressed = p => p.addInitScript(() => Object.defineProperty(navigator, 'userActivation', { value: { isActive: false, hasBeenActive: false } }));
    // every shot, cut and rope of yours from here on
    const heard = p => p.evaluate(() => { const b = __holdthat; window.__ropes = window.__acts = 0; b.tap((w, k) => { if (!k) return; const s = b.player; if (s.line || s.line2) window.__ropes++; for (const e of w.events) if (['shot', 'slash', 'line'].includes(e.type) && (e.id === s.id || e.by === s.id)) window.__acts++; }); });
    const acts = p => p.evaluate(() => window.__acts), ready = (p, id) => p.waitForFunction(id => window.__try && __try.S.ready && __try.S.at.id === id && __holdthat.state.mode === 'play', id, { polling: 50, timeout: 90000 }), ran = p => p.waitForFunction(() => __holdthat.world.tick > window.__from + 60, null, { timeout: 60000 }), open = async (o, id) => { const c = await browser.newContext(o), p = await c.newPage(); watch(p); await unpressed(p); await p.goto(`http://127.0.0.1:${s.port}/?case=${id}`); await ready(p, id); await heard(p); return { c, p }; };
    for (const button of ['left', 'right', 'middle']) {
      const { c, p } = await open({ viewport: { width: 1280, height: 720 } }, 'city-swing'), a = await at(p); await wait(1000); const b = await at(p); await p.evaluate(() => { window.__from = __holdthat.world.tick; });
      await p.mouse.move(640, 360); await p.mouse.down({ button }); await ran(p); const held = await at(p); await p.mouse.up({ button }); await wait(500); const e = await at(p), did = await acts(p), rec = await p.evaluate(() => __holdthat.sandbox.recording()), back = replayScene(rec), asked = rec.log.flatMap(l => ['fire', 'slash', 'line', 'kick', 'push', 'throw'].filter(k => l.c[k]));
      check(`view: a moment opened by its link stands on its tick until the first press; the ${button} button starts it, held and let go it does nothing else, and what was played replays`, a.waiting && b.waiting && b.tick === a.tick && b.log === 0 && b.frames === 0 && b.hint && !held.waiting && held.lock && e.tick > held.tick && !did && !e.ropes && e.shots === 0 && e.hand === a.hand && !asked.length && back.ok, { asked, opened: a, waited: b, held, after: e, acts: did, replays: back.ok });
      if (button === 'left') { await p.keyboard.press('F7'); await p.waitForFunction(t => __try.S.ready && __holdthat.world.tick < t, e.tick, { timeout: 60000 }); const w0 = (await at(p)); await wait(500); const w1 = await at(p); check('view: Again with the pointer taken starts the moment at once', w0.lock && !w0.waiting && w1.tick > w0.tick, { w0, w1 });
        await p.mouse.down(); await wait(400); await p.mouse.up(); check('view: and the next click in it is a shot, as ever', await p.waitForFunction(() => __holdthat.pilot.stats.shots > 0, null, { timeout: 20000 }).then(() => true, () => false), await at(p)); }
      await c.close();
    }
    // a phone: a finger on Fire, held, starts it and fires nothing
    { const { c, p } = await open({ viewport: SIDEWAYS, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, 'city-swing'), a = await at(p); await wait(1000); const b = await at(p), box = await p.locator('#tFire').boundingBox(), cdp = await c.newCDPSession(p); await p.evaluate(() => { window.__from = __holdthat.world.tick; });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }] }); await ran(p); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(400); const e = await at(p), did = await acts(p);
      check('view: on a phone the first touch starts the moment, and held on Fire it fires nothing', a.waiting && b.waiting && a.tick === b.tick && !e.waiting && !did && e.shots === 0 && !e.ropes, { a, b, e, did }); await c.close(); }
    // a pad: its trigger, held, starts it and fires nothing; let go and pressed again it fires
    { const c = await browser.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage(); watch(p); await unpressed(p); await p.addInitScript(() => { const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), pad = { id: 'check', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons, timestamp: 0 }; navigator.getGamepads = () => [pad]; window.__pull = v => { buttons[7] = { pressed: v, touched: v, value: +v }; }; });
      await p.goto(`http://127.0.0.1:${s.port}/?case=city-swing`); await ready(p, 'city-swing'); await heard(p); const a = await at(p); await wait(1000); const b = await at(p); await p.evaluate(() => { window.__from = __holdthat.world.tick; window.__pull(true); }); await ran(p); const e = await at(p), did = await acts(p); await p.evaluate(() => window.__pull(false)); await wait(300); await p.evaluate(() => window.__pull(true)); const again = await p.waitForFunction(() => __holdthat.pilot.stats.shots > 0, null, { timeout: 20000 }).then(() => true, () => false);
      check('view: a pad\'s trigger starts the moment and fires nothing while it is held, and the next pull fires', a.waiting && b.waiting && a.tick === b.tick && !e.waiting && !did && e.shots === 0 && again, { a, b, e, did, again }); await c.close(); }
  } finally { if (s) await s.app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
}

module.exports = { viewChecks };

if (require.main === module) require('./e2e-lib.cjs').run('view', viewChecks, { quality: 0, map: 'steel' });
