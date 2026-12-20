#!/usr/bin/env node
// How a phone draws, on an emulated phone at dpr 3: the real composer target at each quality, picked by real CDP touches; Dead Orbit's GPU memory over restarts; auto quality climbing and stopping;
// the title's calm 30 fps. Software rendering can't reach 55 fps, so the climb is judged on forceFps through the real frame loop. No real phone has run this, and a phone's GPU frame times can't be measured here.
//   node tools/e2e-render.cjs <url>        CHROME=<binary> uses another Chromium. tools/e2e.cjs runs it too
const { wait, frames } = require('./e2e-lib.cjs');


async function renderChecks({ browser, url, check, watch }) {
  // the comic look (the default since #56, and put on once for everyone: `comicOn` says that is done) is off on every page here: it draws twice a frame (the scene, then its ink), which three's frame count reads as two frames, and it smooths no edge,
  // so it would hide the samples each level asks for
  const LOOK = '{"quality":0,"comic":0}';
  const phone = async (settings, viewport = { width: 844, height: 390 }) => {
    const ctx = await browser.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
    await ctx.addInitScript(s => { localStorage.setItem('hold-that.settings', JSON.stringify(s)); localStorage.setItem('hold-that.comicOn', 'true'); }, { comic: 0, ...settings });
    const page = await ctx.newPage(); watch(page); const cdp = await ctx.newCDPSession(page);
    await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    const tap = async sel => { const b = await page.locator(sel).evaluate(e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); const t = Date.now() / 1000;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [b], timestamp: t }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: t + 0.06 }); await wait(250); };
    return { ctx, page, tap, B: (fn, arg) => page.evaluate(fn, arg) };
  };
  const target = B => B(() => { const b = __holdthat, rt = b.composer.target, c = b.renderer.domElement; return { level: b.GFX.level, target: [Math.floor(rt.width), Math.floor(rt.height)], samples: rt.samples, canvas: [c.width, c.height], note: document.getElementById('qualityNote').textContent }; });
  const same = t => t.target[0] === t.canvas[0] && t.target[1] === t.canvas[1];
  // what QUALITY says a level draws on this page's viewport: three's setSize floors css size x scale, and Settings names the level and its scale
  const rule = async (page, B, v) => { const q = await B(v => { const q = __holdthat.QUALITY[v]; return { name: q.name, scale: q.scale * __holdthat.GFX.res, msaa: q.msaa }; }, v), vp = page.viewportSize();
    return { canvas: [Math.floor(vp.width * q.scale), Math.floor(vp.height * q.scale)], samples: q.msaa, say: `${q.name} at ${q.scale.toFixed(2)}x` }; };
  const drawsAs = (t, r) => same(t) && t.canvas[0] === r.canvas[0] && t.canvas[1] === r.canvas[1] && t.samples === r.samples;
  // the page's own requestAnimationFrame hands the real frame() a display's timestamps, slowly, starting from the game's first request. __jump(ms) puts a gap in front of the next frame
  const clocked = hz => { const real = window.requestAnimationFrame.bind(window), each = Math.max(1, Math.round(hz / 30)); let queue = []; window.__n = 0; window.__jump = ms => { window.__clock += ms; };
    window.requestAnimationFrame = f => { if (window.__clock === undefined) window.__clock = performance.now(); queue.push(f); return 0; }; const tick = () => { for (let k = 0; k < each && window.__clock !== undefined; k++) { const q = queue; queue = []; window.__clock += 1000 / hz; window.__n++; for (const f of q) f(window.__clock); } real(tick); }; real(tick); };

  /* ---------- the composer draws what Settings says ---------- */
  { const { ctx, page, tap, B } = await phone({ quality: 0 });
    await tap('#settingsBtn'); await B(() => __holdthat.showTab('screen')); // Graphics quality is on Settings → Screen
    const taps = []; for (const v of [1, 2, 1, 0]) { await tap(`#sQuality button[data-v="${v}"]`); await frames(page, 2); const t = await target(B), r = await rule(page, B, v); taps.push({ v, ok: t.level === v && drawsAs(t, r) && t.note.includes(r.say), ...t, want: r }); }
    check('render: tapping Medium, High, Medium and Low in Settings makes the composer\'s target the canvas at that level\'s scale and samples at dpr 3, and Settings says so', taps.every(t => t.ok), taps);
    // turning the phone keeps the scale
    await tap('#sQuality button[data-v="1"]'); await page.setViewportSize({ width: 390, height: 844 }); await wait(400); await frames(page, 2); const upright = await target(B), uprightWant = (await rule(page, B, 1)).canvas;
    await tap('#sQuality button[data-v="2"]'); await frames(page, 2); await page.setViewportSize({ width: 844, height: 390 }); await wait(400); await frames(page, 2); const side = await target(B), sideWant = (await rule(page, B, 2)).canvas;
    check('render: turning the phone upright at Medium and back on its side at High keeps each level\'s scale', same(upright) && upright.canvas[0] === uprightWant[0] && upright.canvas[1] === uprightWant[1] && same(side) && side.canvas[0] === sideWant[0] && side.canvas[1] === sideWant[1], { upright, uprightWant, side, sideWant });
    await ctx.close(); }

  /* ---------- Dead Orbit's vents leave nothing behind ---------- */
  { const { ctx, page, B } = await phone({ quality: 0 });
    // read after the renderer has really drawn the new battle: a requestAnimationFrame can pass with no draw (a lost context draws nothing and three's memory reads 0), so count three's own drawn frames
    const start = async n => { const f0 = await B(n => { __holdthat.startBattle(n, { side: 0 }); return __holdthat.renderer.info.render.frame; }, n); await page.waitForFunction(f0 => __holdthat.renderer.info.render.frame >= f0 + 3, f0, { polling: 'raf', timeout: 60000 }); return B(() => { const b = __holdthat, seen = new Set(); let vents = 0; b.camera.parent.traverse(o => { if (o.geometry && o.geometry.parameters && o.geometry.parameters.radiusTop === 2.2) { vents++; seen.add(o.geometry); } }); return { ...b.renderer.info.memory, vents, discs: seen.size }; }); };
    // the first battle is played into for a moment before counting: what a battle builds once, when play begins (about six textures and two geometries, read 2026-12-20), is built by then and
    // is not a leak; the restarts after it must add nothing
    await start('survival'); await B(() => __holdthat.skipIntro()); await page.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 100, timeout: 30000 }); await frames(page, 30);
    const runs = []; for (let i = 0; i < 4; i++) runs.push(await start('survival'));
    const other = await start('tdm');
    check('render: Dead Orbit over three more restarts keeps geometries and textures level with ten vents on one shared disc, and another battle has no vents', runs.every(r => r.geometries === runs[0].geometries && r.textures === runs[0].textures && r.vents === 10 && r.discs === 1) && other.vents === 0, { runs, other });
    await ctx.close(); }

  /* ---------- auto quality: a real Settings tap, the real frame loop, a stated frame rate ---------- */
  { const { ctx, page, tap, B } = await phone({ quality: 1 });
    await B(() => __holdthat.forceFps(60)); await tap('#settingsBtn'); await B(() => __holdthat.showTab('screen')); await tap('#sQuality button[data-v="-1"]'); await tap('#settingsClose');
    const auto = await B(() => ({ auto: __holdthat.GFX.auto, level: __holdthat.GFX.level, mode: __holdthat.state.mode })); check('render: tapping Auto on a phone starts at Medium', auto.auto && auto.level === 1 && auto.mode === 'title', auto);
    await wait(18000); const calm = await B(() => ({ level: __holdthat.GFX.level, streak: __holdthat.GFX.highStreak })); check('render: 18 s at 60 fps on the calm title do not climb: it only draws half its frames', calm.level === 1 && calm.streak === 0, calm);
    await B(() => { const b = __holdthat; b.startBattle('tdm', { side: 0 }); b.skipIntro(); b.setManual(true); }); await page.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 100, timeout: 30000 });
    const t0 = Date.now();
    // Auto quality judges a second only when no frame in it took longer than one (a longer gap is boot, or a phone waking). A runner whose software renderer is slower than that can never be judged,
    // up or down: then these say so and stand aside, and are not failures. The decisions themselves are in test/autoquality.test.mjs
    const worstFrame = () => B(() => new Promise(r => { let last = performance.now(), worst = 0, n = 0; const f = () => { const now = performance.now(); worst = Math.max(worst, now - last); last = now; if (++n < 12) requestAnimationFrame(f); else r(+(worst / 1000).toFixed(2)); }; requestAnimationFrame(f); }));
    const tooSlow = async what => { const g = await worstFrame(); if (g <= 0.9) return false; console.log(`SKIP  render: ${what}: a frame takes ${g} s here, and auto quality judges no second with a frame over one second in it`); return true; };
    const climbed = await page.waitForFunction(() => __holdthat.GFX.level === 2, null, { polling: 100, timeout: 120000 }).then(() => true, () => false);
    if (climbed || !(await tooSlow('the climb to High'))) {
      const took = (Date.now() - t0) / 1000; await frames(page, 2); const up = await target(B);
      const high = await rule(page, B, 2); check('render: about 15 s at 60 fps climbs to High, and the composer goes with it', took >= 13 && up.level === 2 && same(up) && up.canvas[0] === high.canvas[0] && up.samples === high.samples, { seconds: +took.toFixed(1), ...up, want: high });
      await B(() => __holdthat.forceFps(30)); const stepped = await page.waitForFunction(() => __holdthat.GFX.level === 1, null, { polling: 100, timeout: 180000 }).then(() => true, () => false);
      if (stepped || !(await tooSlow('the step back to Medium'))) {
        await frames(page, 2); const down = await target(B), medium = await rule(page, B, 1);
        check('render: slow seconds take the resolution of High down and then step back to Medium, and the feed says so', down.level === 1 && same(down) && down.canvas[0] === medium.canvas[0] && await B(() => __holdthat.GFX.res < 1) && await B(() => __holdthat.GFX.stepped && /Graphics set to Medium/.test(document.getElementById('feed').textContent)), { ...down, want: medium });
      }
    }
    await ctx.close(); }

  /* ---------- the calm title. A real 60 Hz can't happen on software rendering, so the real frame() runs on the clock above: drawn frames, the fps and the sim's time are all read against that clock ---------- */
  const rates = async (touch, hz, seconds) => { const ctx = await browser.newContext({ viewport: { width: 320, height: 180 }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
    await ctx.addInitScript(look => { localStorage.setItem('hold-that.settings', look); localStorage.setItem('hold-that.comicOn', 'true'); }, LOOK); await ctx.addInitScript(clocked, hz);
    const page = await ctx.newPage(); watch(page); await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    const read = () => page.evaluate(() => ({ clock: __clock, n: __n, drawn: __holdthat.renderer.info.render.frame, sim: __holdthat.world.time, fps: __holdthat.fps, attract: __holdthat.state.attract }));
    // the battle behind the title starts a moment after the page is up, in real time, while this clock runs on: read from when it moves
    await page.waitForFunction(() => __holdthat.world.time > 0.1, null, { polling: 50, timeout: 60000 });
    const a = await read(); await page.waitForFunction(end => __clock >= end, a.clock + seconds * 1000, { polling: 250, timeout: 300000 }); const e = await read(); await ctx.close(); const s = (e.clock - a.clock) / 1000;
    return { hz, display: +((e.n - a.n) / s).toFixed(1), drawn: +((e.drawn - a.drawn) / s).toFixed(1), simPerSecond: +((e.sim - a.sim) / s).toFixed(2), fps: +e.fps.toFixed(1), attract: e.attract }; };
  const phones = []; for (const hz of [60, 120, 30]) phones.push(await rates(true, hz, 2.5));
  const plain = await rates(false, 60, 1.5);
  check('render: a phone at 60, 120 or 30 Hz draws the title at about 30 fps with its battle in real time and fps reading the display rate, and a desktop still draws every frame of it',
    phones.every(r => r.attract && Math.abs(r.drawn - 30) <= 2 && Math.abs(r.simPerSecond - 1) <= 0.1 && Math.abs(r.fps - r.hz) <= r.hz * 0.1) && plain.attract && Math.abs(plain.drawn - 60) <= 3 && Math.abs(plain.simPerSecond - 1) <= 0.1, { phones, plain });
  /* ---------- a size change draws at once on the calm title, where the next frame might have been skipped ---------- */
  { const ctx = await browser.newContext({ viewport: { width: 320, height: 180 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }); await ctx.addInitScript(look => { localStorage.setItem('hold-that.settings', look); localStorage.setItem('hold-that.comicOn', 'true'); }, LOOK); await ctx.addInitScript(clocked, 60);
    const page = await ctx.newPage(); watch(page); await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    // from the frame just after a draw, does the very next frame draw?
    const nextDraws = act => page.evaluate(act => new Promise(done => { const b = __holdthat, info = b.renderer.info.render; let was = info.frame; const seek = () => { if (info.frame === was) { was = info.frame; return requestAnimationFrame(seek); } const f = info.frame; if (act === 'quality') b.applyQuality(0, 'check'); if (act === 'resize') dispatchEvent(new Event('resize')); requestAnimationFrame(() => done(info.frame - f)); }; requestAnimationFrame(seek); }), act);
    const none = await nextDraws(null), quality = await nextDraws('quality'), size = await nextDraws('resize');
    check('render: on the calm title the frame after a draw is skipped, unless the quality or the size just changed', none === 0 && quality === 1 && size === 1, { none, quality, size });
    await ctx.close(); }

  /* ---------- a suit that is not posed because it is out of the picture is out of the picture ---------- */
  { const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } }), page = await ctx.newPage(); watch(page); await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    const r = await page.evaluate(() => new Promise(done => { const b = __holdthat, V = b.camera.position.constructor; b.startBattle(0); b.skipIntro(); let n = 0, wrong = 0, left = 0, seen = 0, turn = 0; const f = new V(), was = new V(), v = new V(), r = new V();
      const look = () => { b.camera.getWorldDirection(f); if (n > 1) turn = Math.max(turn, f.angleTo(was) * 57.3); was.copy(f); b.camera.updateMatrixWorld(); const t = Math.tan(b.camera.fov * Math.PI / 360);
        // (a suit is a ball of 1.4 m: in the picture when any of it is. Its place in the camera's own axes against the picture's four sides)
        for (const s of b.world.soldiers) { if (s.pilot != null || !s.anim) continue; const on = s.anim.unseen; if (on) left++; else seen++; if (!on) continue; v.copy(s.rpos || s.pos).applyMatrix4(b.camera.matrixWorldInverse); const z = -v.z + 1.4; if (z > 0 && Math.abs(v.x) - 1.8 < z * t * b.camera.aspect && Math.abs(v.y) - 1.8 < z * t) wrong++; }
        n++; if (n < 240) { b.look(n % 80 < 40 ? 90 : 6, Math.sin(n / 9) * 25); requestAnimationFrame(look); } else done({ frames: n, wrong, left, seen, turn: +turn.toFixed(1) }); }; requestAnimationFrame(look); }));
    const all = await page.evaluate(() => new Promise(done => { const b = __holdthat; b.spectate(true); let n = 0; const f = () => ++n < 6 ? requestAnimationFrame(f) : done(b.unseen.n); requestAnimationFrame(f); }));
    check('render: in 40 a side the suits out of the picture are not posed, not one of them is in it however fast you turn, and whoever watches sees them all', r.wrong === 0 && r.left > r.seen / 4 && r.turn > 4 && all === 0, { ...r, all });
    await ctx.close(); }

  /* ---------- the real fps measure with real gaps in the clock: no forceFps here ---------- */
  { const ctx = await browser.newContext({ viewport: { width: 320, height: 180 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }); await ctx.addInitScript(() => localStorage.setItem('hold-that.settings', JSON.stringify({ quality: -1, map: 'steel' }))); await ctx.addInitScript(clocked, 60);
    const page = await ctx.newPage(); watch(page); await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title' && __n > 5, null, { polling: 250, timeout: 90000 });
    const G = () => page.evaluate(() => { const g = __holdthat.GFX; return { auto: g.auto, level: g.level, stepped: g.stepped, low: g.lowStreak, high: g.highStreak, fps: +__holdthat.fps.toFixed(1) }; });
    const jump = async ms => { await page.evaluate(ms => { __jump(ms); window.__at = __n; }, ms); await page.waitForFunction(() => __n >= __at + 4, null, { polling: 50, timeout: 60000 }); };
    for (const ms of [3000, 1500, 1200, 20000]) await jump(ms); const woke = await G();
    await page.evaluate(() => { const b = __holdthat; b.startBattle('tdm', { side: 0 }); b.skipIntro(); b.setManual(true); }); await page.waitForFunction(() => __holdthat.state.mode === 'play' && __holdthat.GFX.highStreak >= 1, null, { polling: 100, timeout: 240000 });
    await jump(1500); const long = await G();
    await page.waitForFunction(() => __holdthat.GFX.highStreak >= 1, null, { polling: 100, timeout: 240000 }); await page.evaluate(() => __jump(600)); await page.waitForFunction(() => __holdthat.GFX.lowStreak === 1, null, { polling: 50, timeout: 240000 }); const hitch = await G();
    check('render: gaps of 3, 1.5, 1.2 and 20 s, as a boot or waking the phone would leave, are no slow seconds, a gap over a second in play ends the climb\'s run without counting as slow, and a 0.6 s hitch counts as one slow second',
      woke.auto && woke.level === 1 && !woke.stepped && woke.low === 0 && long.high === 0 && long.low === 0 && long.level === 1 && !long.stepped && hitch.high === 0 && hitch.low === 1 && hitch.fps < 42 && hitch.level === 1, { woke, long, hitch });
    await ctx.close(); }
}

module.exports = { renderChecks };

if (require.main === module) require('./e2e-lib.cjs').run('render', renderChecks);
