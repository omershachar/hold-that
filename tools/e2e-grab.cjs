#!/usr/bin/env node
// Grab and Hands by real input: real keys and a real mouse on the page. The debug hook only places bodies, steps the sim and reads back the effect; nothing here calls a grab in or bumps a stat.
// And what the hand holds: the weapons by their numbers and Tab, the arms a mixed fight deals, the machine gun taken and left with the action key.
// The pad and the touches are in tools/e2e-pad.cjs and tools/e2e-touch.cjs. No GPU or real device has run this.
//   node tools/e2e-grab.cjs <url>       CHROME=<binary> uses another Chromium. tools/e2e.cjs runs it too
const { wait, frames, openDuel } = require('./e2e-lib.cjs');

const STOW_MS = 30000; // how long the online stow may take to come back from the server
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// An experiment by real input: a middle click raises the watch, a short press opens its apps, the arrows walk its rows and Enter takes one, which turns an experiment on,
// and again off. And Tuck pressed on the ground lowers the body, with nothing to turn on first, until it is pressed again. The hook only starts the battle and reads back
async function experimentCheck(page, check) {
  const B = (fn, arg) => page.evaluate(fn, arg), step = (n = 1) => B(n => __holdthat.step(n), n);
  const start = async () => { await B(() => { const b = __holdthat; b.startBattle('duel', { side: 0, map: 'city' }); b.skipIntro(); b.setManual(true); }); await page.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 50, timeout: 30000 }); await frames(page, 2);
    await B(() => { const b = __holdthat; for (const s of b.world.soldiers) if (s !== b.player) s.dormant = true; b.step(60); }); };
  // the rows' ids are read off the watch's own menu, to know how many arrows: the keys do the walking
  const walk = async id => { const n = await B(id => { const m = __holdthat.wrist.menu, i = m ? m.items.findIndex(x => x.id === id) : -1; return i < 0 ? null : i - m.sel; }, id); if (n == null) return false; for (let i = 0; i < Math.abs(n); i++) { const grid = await B(() => !!__holdthat.wrist.menu.grid); await page.keyboard.press(grid ? n > 0 ? 'ArrowRight' : 'ArrowLeft' : n > 0 ? 'ArrowDown' : 'ArrowUp'); } await page.keyboard.press('Enter'); return true; };
  // (the watch stays up on the app last used, into the next battle: its key then puts it down, and again raises it on its apps)
  const click = async () => { await B(() => { __holdthat.SET.watchOn = 1; __holdthat.P.dragLook = true; }); await page.keyboard.press('KeyB'); };
  const turn = async () => { const was = await B(() => __holdthat.wrist.menu ? __holdthat.wrist.menu.app || 'apps' : null); if (was === 'exp') return walk('exp-capstalk'); if (was) await click(); await click();
    const up = await page.waitForFunction(() => !!__holdthat.wrist.menu, null, { polling: 50, timeout: 5000 }).then(() => true, () => false); return up && await walk('set') && await walk('exp') && await walk('exp-capstalk'); };
  const press = async () => { await page.keyboard.down('KeyC'); await step(4); await page.keyboard.up('KeyC'); await step(10); }, tuck = async () => { await press(); const r = await B(() => { const b = __holdthat, s = b.player; return { contact: !!s.contact, crouched: !!s.crouched }; }); await press(); r.after = await B(() => !!__holdthat.player.crouched); return r; }, on = () => B(() => !!(__holdthat.SET.exp && __holdthat.SET.exp.capstalk));
  await start(); const t = await tuck(); check('Tuck pressed on the ground lowers the body, with nothing to turn on first, and pressed again it stands', t.contact && t.crouched && !t.after, t);
  const was = await on(), turnedOn = await turn(), lit = await on(), turnedOff = await turn(), after = await on();
  check('experiments: the watch\'s key, the arrows and Enter turn an experiment on in the watch, and again off', !was && turnedOn && lit && turnedOff && !after, { was, turnedOn, lit, turnedOff, after });
  await start(); await B(() => { __holdthat.SET.watchOn = 1; __holdthat.P.dragLook = true; }); if (await B(() => !!__holdthat.wrist.menu)) await click(); await page.mouse.move(400, 225); await page.mouse.down({ button: 'middle' }); await step(2); await page.mouse.up({ button: 'middle' }); const wk = await B(() => ({ act: (__holdthat.player.windup || {}).act, menu: !!__holdthat.wrist.menu, face: __holdthat.wrist.face }));
  check('kick: with the watch on, the wheel\'s press is still the kick and leaves the watch alone', wk.act === 'kick' && !wk.menu && wk.face === 'rest', wk); 
  // the watch's key brings the phone onto the glass (phone.js): the arm stays down with its dial on it, behind the gun, and the gun stays at your eye
  const seen = async () => { for (let i = 0; i < 12; i++) { await step(3); await frames(page, 2); } return B(() => ({ dial: !document.getElementById('wristdial').hidden, phone: !document.getElementById('phone').hidden, sights: __holdthat.P.aimK || 0 })); };
  await page.mouse.down({ button: 'right' }); const aiming = await seen(); await page.keyboard.press('KeyB'); const raised = await seen(); await page.keyboard.press('KeyB'); const away = await seen(); await page.mouse.up({ button: 'right' });
  check('the watch: its key brings the phone onto the glass and puts it away again; the arm stays down, its dial on it, and the sights stay up', !aiming.dial && !aiming.phone && !raised.dial && raised.phone && !away.phone && raised.sights >= aiming.sights - 0.05 && (aiming.sights > 0.5 || await B(() => __holdthat.player.hand !== 'gun')), { aiming, raised, away }); await B(() => { __holdthat.SET.watchOn = 0; });
  await B(() => { const b = __holdthat; b.setManual(false); b.toTitle(); }); await frames(page, 2);
}

// The phone where there is no battle and no key: over the title the watch's key brings it and Escape puts it away, a click takes a row; on a touch screen a tab at the edge brings it, on the title and in a battle
async function phoneChecks({ browser, url, check, watch }) {
  const open = async o => { const c = await browser.newContext({ serviceWorkers: 'block', ...o }), p = await c.newPage(); watch(p); await p.goto(url); await p.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 }); return p; };
  const at = p => p.evaluate(() => ({ mode: __holdthat.state.mode, rows: __holdthat.wrist.menu ? __holdthat.wrist.menu.items.length : 0, app: __holdthat.wrist.menu ? __holdthat.wrist.menu.app || 'home' : null, phone: !document.getElementById('phone').hidden, tab: !document.getElementById('phoneTab').hidden })), up = p => p.waitForFunction(() => !document.getElementById('phone').hidden, null, { polling: 50, timeout: 5000 }).then(() => true, () => false);
  const desk = await open({ viewport: { width: 800, height: 450 } }), rest = await at(desk); await desk.keyboard.press('KeyB'); await up(desk); const key = await at(desk);
  await desk.click('#phone button[data-i="0"]'); await desk.waitForFunction(() => __holdthat.wrist.menu && __holdthat.wrist.menu.app, null, { polling: 50, timeout: 5000 }).catch(() => { }); const row = await at(desk); await desk.keyboard.press('Escape'); await desk.waitForTimeout(200); const esc = await at(desk);
  // (a press as slow as a thumb on another job: until 2026-12-29 past 0.35 s it asked about the microphone instead)
  await desk.keyboard.down('KeyB'); await desk.waitForTimeout(700); const slow = await at(desk); await desk.keyboard.up('KeyB'); await desk.waitForTimeout(200); const after = await at(desk); await desk.keyboard.press('KeyB'); await desk.waitForTimeout(200);
  check('the phone: a slow press of its key opens it like a quick one, and it stays up when the key is let go', slow.phone && slow.app === 'home' && after.phone && after.app === 'home', { slow, after });
  check('the phone over the title: the watch\'s key brings it with nothing turned on, a click takes a row, Escape puts it away, and no tab stands on a computer', !rest.phone && !rest.tab && key.phone && key.rows > 3 && key.app === 'home' && row.phone && row.app !== 'home' && !esc.phone && esc.mode === 'title', { rest, key, row, esc }); await desk.context().close();
  const hand = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), t0 = await at(hand); await hand.tap('#phoneTab'); await up(hand); const t1 = await at(hand); await hand.tap('#phone .ph-x'); await hand.waitForTimeout(200); const t2 = await at(hand);
  await hand.evaluate(() => { const b = __holdthat; b.startBattle('duel', { side: 0, map: 'city' }); b.skipIntro(); }); await hand.waitForFunction(() => __holdthat.state.mode === 'play' && !document.getElementById('phoneTab').hidden, null, { polling: 50, timeout: 30000 }).catch(() => { });
  const p0 = await at(hand); await hand.tap('#phoneTab'); await up(hand); const p1 = await at(hand);
  check('the phone on a touch screen: a tab at the edge brings it, on the title and in a battle, and its cross puts it away', t0.tab && !t0.phone && t1.phone && !t1.tab && t1.rows > 3 && !t2.phone && t2.tab && p0.mode === 'play' && p0.tab && p1.phone && p1.rows > 3, { t0, t1, t2, p0, p1 }); await hand.context().close();
}
async function grabChecks({ browser, url, check, watch }) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } }), page = await ctx.newPage(); watch(page);
  const B = (fn, arg) => page.evaluate(fn, arg), step = (n = 1) => B(n => __holdthat.step(n), n);
  // one star left in a battle in manual time, the others out of the way and shot at nobody
  const enter = async (battle = 'tdm') => { await B(n => { const b = __holdthat; b.startBattle(n, { side: 0 }); b.skipIntro(); b.setManual(true); }, battle); await page.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 50, timeout: 30000 }); await frames(page, 2);
    await B(() => { const b = __holdthat, me = b.player; for (const s of b.world.soldiers) if (s !== me) { s.pos.set(40, 50, s.id * 3); s.vel.set(0, 0, 0); s.dormant = true; } me.shieldT = 1e9; me.contact = null; me.grab = false; b.P.bodyQ.identity(); b.P.pitch = 0; const st = b.world.stars.slice().sort((x, y) => x.c.length() - y.c.length())[0]; window.__st = st; me.pos.set(st.max.x + 30, st.c.y, st.c.z); me.vel.set(0, 0, 0); b.step(1); }); };
  const place = (dx, dy, dz, vx, vy, vz) => B(([dx, dy, dz, vx, vy, vz]) => { const b = __holdthat, s = b.player, st = window.__st; s.contact = null; s.grab = false; s.absorb = null; s.swing = null; s.pos.set(st.max.x + dx, st.c.y + dy, st.max.z + dz); s.vel.set(vx, vy, vz); }, [dx, dy, dz, vx, vy, vz]);
  const me = () => B(() => { const b = __holdthat, s = b.player, p = b.pilot.stats; return { v: s.vel.length(), vel: s.vel.toArray(), pos: s.pos.toArray(), grab: s.grab, swing: !!s.swing, contact: !!s.contact, hand: s.hand, stowed: !!s.stowed, shots: p.shots, swings: p.swings, slams: p.slams, spin: s.spin.length(), tq: s.tq.w }; });
  await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 }); await wait(400);
  await B(() => { const b = __holdthat; b.SET.hints = 1; b.SET.preview = 1; b.SET.autoCatch = 0; b.QUALITY[0].scale = 0.3; b.applyQuality(0, 'grab checks'); });

  /* ---------- slow: the hand stops you. Off the star's outermost point, on a cube's face or a diamond's tip alike ---------- */
  await enter(); await B(() => { const s = __holdthat.player, st = window.__st; s.contact = null; s.grab = false; s.pos.set(st.max.x + 0.9, st.c.y, st.c.z); s.vel.set(0, 4, 0); }); await page.keyboard.down('ShiftLeft'); let m = null, stoppedAt = -1; for (let i = 0; i < 40; i++) { await step(1); m = await me(); if (m.v < 0.01) { stoppedAt = i; break; } }
  await frames(page, 3); const quiet = await B(() => document.getElementById('hint').textContent);
  check('grab: a real Shift near a surface under 6 m/s stops dead with no swing, and the hint says nothing about a swing', stoppedAt >= 0 && stoppedAt < 30 && m.swings === 0 && !m.swing && !/release|fly off/.test(quiet), { stoppedAt, v: m.v, swings: m.swings, grab: m.grab, hint: quiet });
  await page.keyboard.up('ShiftLeft'); await step(1);

  /* ---------- Auto grab: on as it comes, a surface keeps you by itself; off, only while Shift is down ---------- */
  { const meet = async (auto, shift) => { await B(a => { __holdthat.SET.autoCatch = a; }, auto); await enter(); await B(() => { const s = __holdthat.player, st = window.__st; s.contact = null; s.grab = false; s.pushCd = 0; s.pos.set(st.c.x, st.c.y, st.max.z + 3); s.vel.set(0, 0, -5); }); if (shift) await page.keyboard.down('ShiftLeft'); await step(90); const r = await me(); if (shift) await page.keyboard.up('ShiftLeft'); return { grab: r.grab, v: r.v }; };
    const off = await meet(0, false), held = await meet(0, true), on = await meet(1, false); await B(() => { __holdthat.SET.autoCatch = 0; }); check('auto grab: off, a star sends you off again unless Shift is held; on, it stops you by itself', !off.grab && off.v > 0.3 && held.grab && held.v < 0.01 && on.grab && on.v < 0.01, { off, held, on }); }

  /* ---------- Hands ---------- */
  await enter(); const h0 = await me(); await page.keyboard.press('KeyX'); await step(1); const h1 = await me(); await frames(page, 3); const hud = await B(() => document.getElementById('bladeV').textContent);
  await B(() => { __holdthat.P.dragLook = true; }); await page.mouse.move(400, 225); const ropes = () => B(() => { const s = __holdthat.player; return [!!s.line, !!s.line2]; }); await page.mouse.down(); await step(2); const h2 = await me(), r2 = await ropes(); await page.mouse.up(); await step(2); const r3 = await ropes(); await page.mouse.down({ button: 'right' }); await step(2); const r4 = await ropes(); await page.mouse.up({ button: 'right' }); await step(2);
  await page.keyboard.press('KeyX'); await step(1); const h5 = await me(); await step(30); await page.mouse.down(); await page.mouse.up(); await step(2); const h3 = await me(); await page.keyboard.press('KeyX'); await step(1); const h4 = await me();
  check('hands: a real key clips the weapon with both hands free and the panel saying Hands free, each mouse button held is a rope of its own with no shot and no weapon drawn, the key takes the weapon back out, and then a click fires', h0.hand && h1.stowed && h1.hand === null && hud === 'Hands free' && h2.stowed && h2.shots === 0 && r2.some(Boolean) && !r3.some(Boolean) && r4.some(Boolean) && !h5.stowed && h5.hand === h0.hand && h3.shots === 1 && h4.stowed, { r2, r3, r4, h0: h0.hand, h1: h1.hand, stowed: h1.stowed, hud, h2: { hand: h2.hand, stowed: h2.stowed, shots: h2.shots }, h3: h3.shots, h4: h4.stowed, h5: { hand: h5.hand, stowed: h5.stowed } });

  /* ---------- the same hands when the weapons are gone: the sword thrown, and frozen arms that thawed ---------- */
  const seenFree = () => B(() => { const b = __holdthat, s = b.player, up = id => { const e = document.getElementById(id); return !e.hidden && e.getClientRects().length ? e.textContent : null; }; return { hand: s.hand, arms: s.fr.arms, panel: document.getElementById('bladeV').textContent, chip: up('armschip'), mark: !!up('cratemark'), hint: up('hint'), shots: b.pilot.stats.shots || 0, ropes: [!!s.line, !!s.line2] }; });
  let iced = null; const lose = { 'the sword thrown': async () => { await B(() => { const b = __holdthat; b.ops({ op: 'set', id: b.player.id, weapon: 'blades' }); b.step(1); b.bladeThrow(); b.step(20); }); },
    'arms frozen and thawed': async () => { await B(() => { const b = __holdthat; b.player.shieldT = -99; b.ops({ op: 'set', id: b.player.id, ice: 'arms' }); b.step(1); }); await frames(page, 2); iced = await seenFree(); await B(() => { const b = __holdthat, s = b.player; b.world.loose.length = 0; for (let i = 0; i < 900 && s.fr.arms; i++) b.step(1); }); } };
  for (const [why, go] of Object.entries(lose)) { await enter(); await go(); await B(() => { const b = __holdthat, s = b.player, st = window.__st; s.contact = null; s.grab = false; s.pos.set(st.c.x, st.c.y, st.max.z + 12); s.vel.set(0, 0, 0); b.P.dragLook = true; b.step(1); }); await frames(page, 3); const f0 = await seenFree(), ropes = [];
    for (const button of ['left', 'right']) { await page.mouse.down({ button }); await step(2); ropes.push((await seenFree()).ropes.some(Boolean)); await page.mouse.up({ button }); await step(2); ropes.push((await seenFree()).ropes.some(Boolean)); } const f1 = await seenFree();
    check(`hands: ${why}, the hands are free as they are with the weapon put away: the panel and the hint say so, no banner, the crate marked, and each mouse button is a rope`, f0.hand === null && !f0.arms && f0.panel === 'Hands free' && f0.hint === 'Hands free' && !f0.chip && f0.mark && ropes.join() === 'true,false,true,false' && f1.shots === 0, { f0, ropes, shots: f1.shots }); }
  check('hands: while the arms are frozen the chip counts them down, and the hands are not free', !!iced && iced.arms && /^Arms frozen/.test(iced.chip || '') && iced.panel !== 'Hands free', iced);

  /* ---------- at speed: round the point, off along the preview ---------- */
  await enter(); const v0 = await B(() => { const b = __holdthat, T = b.THREE; b.step(1); return { up: new T.Vector3(0, 1, 0).applyQuaternion(b.camera.quaternion).toArray() }; });
  await place(2, 0, 8, 0, 0, -12); await page.keyboard.down('ShiftLeft'); let sw = false; for (let i = 0; i < 180 && !sw; i++) { await step(1); sw = (await me()).swing; }
  const s1 = await me(); await step(6); await frames(page, 4); const seen = await B(() => { const b = __holdthat, s = b.player, h = document.getElementById('hint').textContent, e = document.getElementById('eta'); return { hint: h, eta: e.hidden ? null : e.textContent, swing: !!s.swing, dir: s.vel.clone().normalize().toArray(), from: s.pos.toArray(), speed: s.vel.length() }; });
  await page.keyboard.up('ShiftLeft'); await step(1); const off = await B(() => { const s = __holdthat.player; return { swing: !!s.swing, dir: s.vel.clone().normalize().toArray(), speed: s.vel.length() }; });
  check('swing: a real Shift past a star at speed swings once, the hint says release Shift, the preview shows where letting go lands, and letting go leaves on the previewed tangent at the speed shown', sw && s1.swings === 1 && /Shift release/.test(seen.hint) && seen.swing && /^let go: /.test(seen.eta || '') && !off.swing && apart(off.dir, seen.dir) < 0.25 && Math.abs(off.speed - seen.speed) < 1, { swing: sw, swings: s1.swings, hint: seen.hint, eta: seen.eta, off, was: seen.dir, wasSpeed: seen.speed });

  /* ---------- held too long: a slam ---------- */
  await enter(); const c0 = await B(() => { const b = __holdthat, T = b.THREE; return { up: new T.Vector3(0, 1, 0).applyQuaternion(b.P.bodyQ).toArray(), fwd: new T.Vector3(0, 0, -1).applyQuaternion(b.P.bodyQ).toArray() }; });
  await place(2, 0, 8, 0, 0, -15); await page.keyboard.down('ShiftLeft'); let sl = null; for (let i = 0; i < 240; i++) { await step(1); const k = await me(); if (k.slams) { sl = { at: i, ...k }; break; } } const knock = await B(() => __holdthat.FX.knock);
  await step(1); const no = await me();
  await frames(page, 5); const c1 = await B(() => { const b = __holdthat, T = b.THREE, q = b.camera.quaternion; return { up: new T.Vector3(0, 1, 0).applyQuaternion(q).toArray(), fwd: new T.Vector3(0, 0, -1).applyQuaternion(q).toArray(), spin: b.player.spin.length() }; });
  await page.keyboard.up('ShiftLeft'); await wait(400); await frames(page, 4); const knockAfter = await B(() => __holdthat.FX.knock);
  check('slam: Shift held too long slams slower and tumbling with the knock on, leaves no hands for a moment though Shift is still down, tumbles the body but not the view, and the knock ends', !!sl && sl.v < 6 && sl.spin > 2 && knock > 0.3 && !no.grab && !no.swing && c1.spin > 1 && apart(c0.up, c1.up) < 1e-6 && apart(c0.fwd, c1.fwd) < 1e-6 && knockAfter === 0, { slam: sl && { at: sl.at, v: sl.v, spin: sl.spin }, knock, grab: no.grab, swing: no.swing, view: c1, knockAfter });
  await B(() => { const b = __holdthat; b.setManual(false); b.toTitle(); }); await frames(page, 2);

  /* ---------- the tutorial, its grab steps by real keys ---------- */
  await B(() => { const b = __holdthat; b.startBattle('train'); b.skipIntro(); b.setManual(true); }); await page.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 50, timeout: 30000 });
  const words = await B(() => { const a = __holdthat.tutorial.steps, f = t => a.find(s => s.t === t).s; return { c: f('Catch a star'), s: f('Swing round a star'), h: f('Both hands free') }; });
  check('words: the steps say it: holding Shift stops you at a star, holding it flying past swings you round, and Hands is its key and helps you catch', /hold <kbd>Shift<\/kbd> to stop/.test(words.c) && /<kbd>Shift<\/kbd> flying past a star to swing round/.test(words.s) && /catch better/.test(words.h) && /<kbd>X<\/kbd>/.test(words.h), words);
  const stepIs = () => B(() => { const b = __holdthat; return b.tutorial.steps[b.tutorial.step].t; }), toStep = t => B(t => { const b = __holdthat; while (b.tutorial.steps[b.tutorial.step].t !== t) b.tutorialNext(); }, t);
  await toStep('Swing round a star'); await B(() => { const b = __holdthat, st = b.world.stars.slice().sort((x, y) => x.c.length() - y.c.length())[0]; window.__st = st; b.step(30); });
  await place(2, 0, 8, 0, 0, -12); await page.keyboard.down('ShiftLeft'); await step(70); await page.keyboard.up('ShiftLeft'); await step(30); const t1 = await stepIs();
  await toStep('Both hands free'); await step(40); const t2 = await stepIs(); await page.keyboard.press('KeyX'); await step(30); const t3 = await stepIs();
  check('tutorial: the swing step takes a real swing, and the Hands step waits for the key and takes it', t1 !== 'Swing round a star' && t2 === 'Both hands free' && t3 !== t2, { t1, t2, t3 });

  /* ---------- what is in the hand: the weapons by their numbers, the arms a mixed fight deals, the machine gun ---------- */
  // a team fight of your own with the clock held, alone: the bots are put away (one of them would take the machine gun)
  const fight = async opts => { await B(o => { const b = __holdthat; b.setManual(false); b.startBattle('tdm', { side: 0, ...o }); b.skipIntro(); b.setManual(true); }, opts); await page.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 50, timeout: 30000 }); await frames(page, 2);
    await B(() => { const b = __holdthat, me = b.player; for (const s of b.world.soldiers) if (s !== me) { s.pos.set(40, 50, s.id * 3); s.vel.set(0, 0, 0); s.dormant = true; } me.shieldT = 1e9; b.P.dragLook = true; b.step(2); }); };
  const press = async code => { await page.keyboard.press(code); await step(2); return B(() => __holdthat.player.hand); };
  // All weapons: 1 to 6 are the rules' SLOTS, Tab the weapon held before; the strip on the HUD lists the six with the one in hand lit
  await fight({ arms: 'all' }); const w0 = await B(() => __holdthat.player.hand), seq = []; for (const code of ['Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit1', 'Tab', 'Tab']) seq.push(await press(code));
  await frames(page, 3); const strip = await B(() => { const e = document.querySelector('#hud #wstrip'); return { shown: !e.hidden, n: e.querySelectorAll('.w').length, on: [...e.querySelectorAll('.w')].findIndex(x => x.classList.contains('on')), keys: [...e.querySelectorAll('kbd')].map(k => k.textContent).join('') }; });
  check('weapons: with All weapons real 1 to 6 put the gun, the blade, the M24, a grenade, the handgun and the shotgun in your hand, Tab the one held before and Tab again the one before that, and the strip shows the six with the one in hand lit', w0 === 'gun' && seq.join() === 'blade,m24,grenade,pistol,shotgun,gun,shotgun,gun' && strip.shown && strip.n === 6 && strip.on === 0 && strip.keys === '123456', { w0, seq, strip });
  // Mixed: a suit that comes back is dealt arms again, the player's too, never the same twice running, and the feed says what was drawn. The freeze is staged; the respawn and the deal are the rules'
  await fight({ arms: 'mixed' }); const dealt = [await B(() => __holdthat.player.arms)], drew = [];
  for (let i = 0; i < 2; i++) { await B(() => { const b = __holdthat, s = b.player; s.fr = { head: true, torso: true, arms: true, legs: true }; s.full = s.disabled = true; s.outT = b.world.time; s.respawnAt = b.world.time + 0.05; b.step(12); }); await frames(page, 3);
    const d = await B(() => { const b = __holdthat, s = b.player; return { arms: s.arms, back: !s.full, said: document.querySelector('#hud #feed').textContent.includes('You drew: ' + b.C.LOADOUTS[s.arms].name) }; }); dealt.push(d.arms); drew.push(d.back && d.said); }
  check('weapons: under Mixed the arms you carry change each time your suit comes back, and the feed says what you drew', !!dealt[0] && dealt[1] !== dealt[0] && dealt[2] !== dealt[1] && drew.every(Boolean), { dealt, drew });
  // the machine gun, on the Hull: beside it the prompt names the key, F takes it, the button held fires it and it heats, F leaves it
  await fight({ map: 'hull', arms: 'standard' });
  const beside = await B(() => { const b = __holdthat, s = b.player, g = b.world.guns && b.world.guns[0]; if (!g) return { gun: false }; s.contact = null; s.grab = false; s.vel.set(0, 0, 0); s.pos.copy(g.seat).addScaledVector(g.up, 1.5); b.step(1); return { gun: true, d: +s.pos.distanceTo(g.seat).toFixed(2) }; });
  await frames(page, 3); const offer = await B(() => { const e = document.querySelector('#hud #useprompt'); return { shown: !e.hidden, text: e.textContent, key: e.querySelector('kbd')?.textContent }; });
  await page.keyboard.press('KeyF'); await step(2); await frames(page, 3); const onIt = await B(() => { const b = __holdthat; return { mount: b.player.mount, by: b.world.guns[0]?.by === b.player.id, panel: !document.querySelector('#hud #gunhud').hidden, prompt: !document.querySelector('#hud #useprompt').hidden, heat: b.world.guns[0]?.heat }; });
  await page.mouse.move(400, 225); await page.mouse.down(); const burst = await B(() => { const b = __holdthat; let shots = 0, last = b.lastShot; for (let i = 0; i < 40; i++) { b.step(1); if (b.lastShot !== last) { last = b.lastShot; if (last.weapon === 'mg') shots++; } } return { shots, heat: +b.world.guns[0].heat.toFixed(3) }; }); await page.mouse.up();
  await frames(page, 3); const bar = await B(() => document.querySelector('#hud #gunWord').textContent);
  // the gun goes where you look, all the way round: the mouse dragged a quarter turn at a time (with no pointer lock a drag is the look), and at each of four bearings the gun's aim is read beside
  // the aim your own command carried, both as degrees round the gun's own up. The first drag measures what a pixel turns
  const round = () => B(() => { const b = __holdthat, T = b.THREE, g = b.world.guns[0]; b.step(2); const e1 = window.__e1 || (window.__e1 = new T.Vector3().copy(g.aim).addScaledVector(g.up, -g.aim.dot(g.up)).normalize()), e2 = new T.Vector3().crossVectors(g.up, e1);
    const deg = v => Math.atan2(v.dot(e2), v.dot(e1)) * 180 / Math.PI, look = new T.Vector3().fromArray(b.pilot.cmd.aim); return { gun: +deg(g.aim).toFixed(1), look: +deg(look).toFixed(1), gap: +(g.aim.angleTo(look) * 180 / Math.PI).toFixed(2), mount: b.player.mount }; });
  const drag = async px => { await page.mouse.up(); await page.mouse.move(30, 225); await page.mouse.down(); await page.mouse.move(30 + px, 225, { steps: 4 }); const r = await round(); await page.mouse.up(); return r; };
  // every press asks for the pointer lock again (#135), and a granted lock turns the drag's jump back to its start into a turn: the browser refuses it here, as it does for a moment after Esc
  await B(() => { document.exitPointerLock(); HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('refused')); __holdthat.P.dragLook = true; });
  const degs = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180), r0 = await round(), r1 = await drag(60), quarter = Math.round(60 * 90 / degs(r1.look, r0.look)), turn = [await drag(quarter - 60)]; for (let i = 0; i < 3; i++) turn.push(await drag(quarter));
  check('machine gun: the gun\'s aim follows the look through a full turn: at four bearings a quarter turn apart, dragged to with the mouse, it points where your command aims, within 2 degrees, and you are still on it',
    quarter > 0 && quarter < 740 && turn.every((t, i) => t.gap < 2 && degs(t.gun, t.look) < 2 && t.mount === 0 && Math.abs(degs(t.look, (turn[i - 1] || r0).look) - 90) < 8) && degs(turn[3].look, r0.look) < 16, { quarter, r0, r1, turn });
  await page.keyboard.press('KeyF'); await step(2); await frames(page, 3); const offIt = await B(() => { const b = __holdthat; return { mount: b.player.mount, by: b.world.guns[0].by, panel: !document.querySelector('#hud #gunhud').hidden }; });
  check('machine gun: within reach the prompt names F, a real F takes it and its panel replaces the prompt, the mouse button held fires it shot after shot and its heat rises, and F leaves it', beside.gun && offer.shown && offer.key === 'F' && /machine gun/i.test(offer.text) && onIt.mount === 0 && onIt.by && onIt.panel && !onIt.prompt && burst.shots >= 3 && burst.heat > onIt.heat && /Heat [1-9]/.test(bar) && offIt.mount == null && offIt.by == null && !offIt.panel, { beside, offer, onIt, burst, bar, offIt });
  await B(() => { const b = __holdthat; b.setManual(false); b.toTitle(); }); await frames(page, 2);
  await experimentCheck(page, check); await phoneChecks({ browser, url, check, watch });
  await ctx.close();

  /* ---------- online: a stow through a real server, seen by the other browser ---------- */
  const { A, G, pa, pb } = await openDuel({ browser, url, watch, viewport: { width: 800, height: 450 }, label: 'grab checks' });
  await wait(600); const id = await pa.evaluate(() => __holdthat.player.id);
  // the key waits for this page's next frame to become a command, and the answer for the frame after the snapshot: two pages drawn in software manage a frame a second or less, so four seconds was not enough on a runner
  await pa.keyboard.press('KeyX'); const [mine, theirs] = await Promise.all([pa.waitForFunction(() => __holdthat.player.stowed && __holdthat.player.hand === null, null, { polling: 30, timeout: STOW_MS }).then(() => true, () => false), pb.waitForFunction(id => { const s = __holdthat.world.soldiers[id]; return s.stowed && s.hand === null; }, id, { polling: 30, timeout: STOW_MS }).then(() => true, () => false)]);
  check('online: the key stows through the server, and the other browser sees two free hands', mine && theirs, { mine, theirs });
  await A.c.close(); await G.c.close();
}

module.exports = { grabChecks, experimentCheck };

if (require.main === module) require('./e2e-lib.cjs').run('grab', grabChecks, { quality: 0 });
