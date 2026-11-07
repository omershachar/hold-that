#!/usr/bin/env node
// Grab and Hands by real input: real keys and a real mouse on the page. The debug hook only places bodies, steps the sim and reads back the effect; nothing here calls a grab in or bumps a stat.
// The pad and the touches are in tools/e2e-pad.cjs and tools/e2e-touch.cjs. No GPU or real device has run this.
//   node tools/e2e-grab.cjs [url]        CHROME=<binary> uses another Chromium. tools/e2e.cjs runs it too
const { chromium } = require('playwright');

const wait = ms => new Promise(r => setTimeout(r, ms));
const frames = (page, n = 3) => page.evaluate(n => new Promise(r => { const f = () => (--n <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

async function grabChecks({ browser, url, check, watch }) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } }), page = await ctx.newPage(); watch(page);
  const B = (fn, arg) => page.evaluate(fn, arg), step = (n = 1) => B(n => __battleroom.step(n), n);
  // one star left in a battle in manual time, the others out of the way and shot at nobody
  const enter = async (battle = 'tdm') => { await B(n => { const b = __battleroom; b.startBattle(n, { side: 0 }); b.skipIntro(); b.setManual(true); }, battle); await page.waitForFunction(() => __battleroom.state.mode === 'play', null, { polling: 50, timeout: 30000 }); await frames(page, 2);
    await B(() => { const b = __battleroom, me = b.player; for (const s of b.world.soldiers) if (s !== me) { s.pos.set(40, 50, s.id * 3); s.vel.set(0, 0, 0); s.dormant = true; } me.shieldT = 1e9; me.contact = null; me.grab = false; b.P.bodyQ.identity(); b.P.pitch = 0; const st = b.world.stars.slice().sort((x, y) => x.c.length() - y.c.length())[0]; window.__st = st; me.pos.set(st.max.x + 30, st.c.y, st.c.z); me.vel.set(0, 0, 0); b.step(1); }); };
  const place = (dx, dy, dz, vx, vy, vz) => B(([dx, dy, dz, vx, vy, vz]) => { const b = __battleroom, s = b.player, st = window.__st; s.contact = null; s.grab = false; s.absorb = null; s.swing = null; s.pos.set(st.max.x + dx, st.c.y + dy, st.max.z + dz); s.vel.set(vx, vy, vz); }, [dx, dy, dz, vx, vy, vz]);
  const me = () => B(() => { const b = __battleroom, s = b.player, p = b.pilot.stats; return { v: s.vel.length(), vel: s.vel.toArray(), pos: s.pos.toArray(), grab: s.grab, swing: !!s.swing, contact: !!s.contact, hand: s.hand, stowed: !!s.stowed, shots: p.shots, swings: p.swings, slams: p.slams, spin: s.spin.length(), tq: s.tq.w }; });
  await page.goto(url); await page.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 90000 }); await wait(400);
  await B(() => { const b = __battleroom; b.SET.hints = 1; b.SET.preview = 1; b.SET.autoCatch = 0; b.QUALITY[0].scale = 0.3; b.applyQuality(0, 'grab checks'); });

  /* ---------- slow: the hand stops you. Off the star's outermost point, on a cube's face or a diamond's tip alike ---------- */
  await enter(); await B(() => { const s = __battleroom.player, st = window.__st; s.contact = null; s.grab = false; s.pos.set(st.max.x + 0.9, st.c.y, st.c.z); s.vel.set(0, 4, 0); }); await page.keyboard.down('ShiftLeft'); let m = null, stoppedAt = -1; for (let i = 0; i < 40; i++) { await step(1); m = await me(); if (m.v < 0.01) { stoppedAt = i; break; } }
  check('grab: a real Shift near a surface under 6 m/s stops dead, with no swing', stoppedAt >= 0 && stoppedAt < 30 && m.swings === 0 && !m.swing, { stoppedAt, v: m.v, swings: m.swings, grab: m.grab });
  await frames(page, 3); const quiet = await B(() => document.getElementById('hint').textContent); check('grab: and the stop says nothing about a swing', !/fly off/.test(quiet), quiet);
  await page.keyboard.up('ShiftLeft'); await step(1);

  /* ---------- Hands ---------- */
  await enter(); const h0 = await me(); await page.keyboard.press('KeyY'); await step(1); const h1 = await me(); await frames(page, 3); const hud = await B(() => document.getElementById('bladeV').textContent);
  check('hands: a real key puts the weapon on its clip, both hands free', h0.hand && h1.stowed && h1.hand === null, { h0: h0.hand, h1: h1.hand, stowed: h1.stowed });
  check('hands: the panel says so', hud === 'Hands free', hud);
  await B(() => { __battleroom.P.dragLook = true; }); await page.mouse.move(400, 225); await page.mouse.down(); await page.mouse.up(); await step(2); const h2 = await me();
  check('hands: a real click takes it back out, with no shot', !h2.stowed && h2.hand === h0.hand && h2.shots === 0, { hand: h2.hand, shots: h2.shots });
  await step(30); await page.mouse.down(); await page.mouse.up(); await step(2); const h3 = await me(); check('hands: and the next click fires', h3.shots === 1, h3.shots);
  await page.keyboard.press('KeyY'); await step(1); const h4 = await me(); await page.keyboard.press('KeyY'); await step(1); const h5 = await me(); check('hands: the key again takes it back out', h4.stowed && !h5.stowed && h5.hand === h0.hand, { h4: h4.stowed, h5: h5.hand });

  /* ---------- at speed: round the point, off along the preview ---------- */
  await enter(); const v0 = await B(() => { const b = __battleroom, T = b.THREE; b.step(1); return { up: new T.Vector3(0, 1, 0).applyQuaternion(b.camera.quaternion).toArray() }; });
  await place(2, 0, 8, 0, 0, -12); await page.keyboard.down('ShiftLeft'); let sw = false; for (let i = 0; i < 180 && !sw; i++) { await step(1); sw = (await me()).swing; }
  check('swing: a real Shift past a star at speed swings', sw && (await me()).swings === 1, await me());
  await step(6); await frames(page, 4); const seen = await B(() => { const b = __battleroom, s = b.player, h = document.getElementById('hint').textContent, e = document.getElementById('eta'); return { hint: h, eta: e.hidden ? null : e.textContent, swing: !!s.swing, dir: s.vel.clone().normalize().toArray(), from: s.pos.toArray(), speed: s.vel.length() }; });
  check('swing: the hint says let go to fly off', /let go of Shift to fly off/.test(seen.hint), seen.hint);
  check('swing: the preview shows where letting go lands', seen.swing && /^let go: /.test(seen.eta || ''), seen.eta);
  await page.keyboard.up('ShiftLeft'); await step(1); const off = await B(() => { const s = __battleroom.player; return { swing: !!s.swing, dir: s.vel.clone().normalize().toArray(), speed: s.vel.length() }; });
  check('swing: letting go leaves on the previewed tangent, at the speed shown', !off.swing && apart(off.dir, seen.dir) < 0.25 && Math.abs(off.speed - seen.speed) < 1, { off, was: seen.dir });

  /* ---------- held too long: a slam ---------- */
  await enter(); const c0 = await B(() => { const b = __battleroom, T = b.THREE; return { up: new T.Vector3(0, 1, 0).applyQuaternion(b.P.bodyQ).toArray(), fwd: new T.Vector3(0, 0, -1).applyQuaternion(b.P.bodyQ).toArray() }; });
  await place(2, 0, 8, 0, 0, -15); await page.keyboard.down('ShiftLeft'); let sl = null; for (let i = 0; i < 240; i++) { await step(1); const k = await me(); if (k.slams) { sl = { at: i, ...k }; break; } } const knock = await B(() => __battleroom.FX.knock);
  check('slam: Shift held too long slams: slower, and tumbling', !!sl && sl.v < 6 && sl.spin > 2, sl && { at: sl.at, v: sl.v, spin: sl.spin });
  check('slam: the knock is on', knock > 0.3, knock);
  await step(1); const no = await me(); check('slam: no hands for a moment, though Shift is still down', !no.grab && !no.swing, { grab: no.grab, swing: no.swing });
  await frames(page, 5); const c1 = await B(() => { const b = __battleroom, T = b.THREE, q = b.camera.quaternion; return { up: new T.Vector3(0, 1, 0).applyQuaternion(q).toArray(), fwd: new T.Vector3(0, 0, -1).applyQuaternion(q).toArray(), spin: b.player.spin.length() }; });
  await page.keyboard.up('ShiftLeft'); check('slam: the body tumbles and the view does not: up and forward as they were', c1.spin > 1 && apart(c0.up, c1.up) < 1e-6 && apart(c0.fwd, c1.fwd) < 1e-6, c1);
  await wait(400); await frames(page, 4); check('slam: the knock is over', await B(() => __battleroom.FX.knock) === 0, await B(() => __battleroom.FX.knock));
  const sounds = await B(() => { const A = __battleroom.Audio; A.init(); A.slam(1, 0); A.handCatch(1, 0); return true; }); check('sound: the slam and the hand catching play without an error', sounds);
  await B(() => { const b = __battleroom; b.setManual(false); b.toTitle(); }); await frames(page, 2);

  /* ---------- the tutorial, its grab steps by real keys ---------- */
  await B(() => { const b = __battleroom; b.startBattle('train'); b.skipIntro(); b.setManual(true); }); await page.waitForFunction(() => __battleroom.state.mode === 'play', null, { polling: 50, timeout: 30000 });
  const words = await B(() => { const a = __battleroom.tutorial.steps, f = t => a.find(s => s.t === t).s; return { c: f('Catch a star'), s: f('Swing round a star'), h: f('Both hands free') }; });
  check('words: the steps say it: stop when slow, pivot when fast, slam, Hands, the hardest push', /6 m\/s or under/.test(words.c) && /stops you dead/.test(words.c) && /arm's length/.test(words.s) && /slam/.test(words.s) && /hardest/.test(words.h) && /<kbd>Y<\/kbd>/.test(words.h), words);
  const stepIs = () => B(() => { const b = __battleroom; return b.tutorial.steps[b.tutorial.step].t; }), toStep = t => B(t => { const b = __battleroom; while (b.tutorial.steps[b.tutorial.step].t !== t) b.tutorialNext(); }, t);
  await toStep('Swing round a star'); await B(() => { const b = __battleroom, st = b.world.stars.slice().sort((x, y) => x.c.length() - y.c.length())[0]; window.__st = st; b.step(30); });
  await place(2, 0, 8, 0, 0, -12); await page.keyboard.down('ShiftLeft'); await step(70); await page.keyboard.up('ShiftLeft'); await step(30); const t1 = await stepIs();
  check('tutorial: the swing step takes a real swing', t1 !== 'Swing round a star', t1);
  await toStep('Both hands free'); await step(40); const t2 = await stepIs(); await page.keyboard.press('KeyY'); await step(30); const t3 = await stepIs();
  check('tutorial: the Hands step waits for the key, and takes it', t2 === 'Both hands free' && t3 !== t2, { t2, t3 });
  await B(() => { const b = __battleroom; b.setManual(false); b.toTitle(); b.openHelp('title'); }); const help = await B(() => document.getElementById('helpFlow').textContent); await B(() => __battleroom.closeHelp());
  check('words: Help has Grab, Swing and Hands', /Grab\..*stops you dead/.test(help) && /Swing\..*slam/.test(help) && /Hands\..*hardest/.test(help), help.slice(0, 200));
  await ctx.close();

  /* ---------- online: a stow through a real server, seen by the other browser ---------- */
  const open = async name => { const c = await browser.newContext({ viewport: { width: 800, height: 450 } }), p = await c.newPage(); watch(p); await p.goto(url); await p.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 90000 }); await p.evaluate(() => { const b = __battleroom; b.QUALITY[0].scale = 0.3; b.applyQuality(0, 'grab checks'); }); await p.click('#mpBtn'); await p.fill('#mpName', name); await p.click('#mpConnectBtn'); await p.waitForFunction(() => !document.getElementById('mpLobby').hidden, null, { polling: 100, timeout: 8000 }); return { c, p }; };
  const A = await open('Alpha'), G = await open('Bravo'), pa = A.p, pb = G.p;
  await pa.click('#mpBattle button[data-v="duel"]'); await pa.click('#mpCreate'); await pa.waitForFunction(() => !document.getElementById('mpRoom').hidden, null, { polling: 100, timeout: 8000 });
  const code = await pa.evaluate(() => document.getElementById('mpRoomCode').textContent);
  await pb.waitForFunction(c => !!document.querySelector(`#mpRooms button[data-code="${c}"]`), code, { polling: 100, timeout: 8000 }); await pb.click(`#mpRooms button[data-code="${code}"]`);
  await pa.waitForFunction(() => document.querySelectorAll('#mpSides li:not(.away)').length === 2, null, { polling: 100, timeout: 8000 }); await pa.click('#mpStart');
  for (const pg of [pa, pb]) { await pg.waitForFunction(() => ['intro', 'play'].includes(__battleroom.state.mode), null, { polling: 100, timeout: 8000 }); await pg.evaluate(() => __battleroom.skipIntro()); await pg.waitForFunction(() => __battleroom.state.mode === 'play', null, { polling: 100, timeout: 8000 }); }
  await wait(600); const id = await pa.evaluate(() => __battleroom.player.id);
  await pa.keyboard.press('KeyY'); const mine = await pa.waitForFunction(() => __battleroom.player.stowed && __battleroom.player.hand === null, null, { polling: 30, timeout: 4000 }).then(() => true, () => false), theirs = await pb.waitForFunction(id => { const s = __battleroom.world.soldiers[id]; return s.stowed && s.hand === null; }, id, { polling: 30, timeout: 4000 }).then(() => true, () => false);
  check('online: the key stows through the server, and the other browser sees two free hands', mine && theirs, { mine, theirs });
  await A.c.close(); await G.c.close();
}

module.exports = { grabChecks };

if (require.main === module) (async () => {
  const url = process.argv[2] || 'http://localhost:8790/';
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const _ctx = browser.newContext.bind(browser);
  browser.newContext = async o => { const c = await _ctx(o); await c.addInitScript(() => { try { if (!localStorage.getItem('battleroom.settings')) localStorage.setItem('battleroom.settings', JSON.stringify({ quality: 0 })); } catch { } }); return c; };
  let failed = 0, total = 0; const errors = [];
  const check = (name, ok, detail) => { total++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  ' + JSON.stringify(detail) : ''}`); };
  const watch = page => { page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); };
  await grabChecks({ browser, url, check, watch });
  check('grab: no console errors or page errors', errors.length === 0, errors.slice(0, 5));
  await browser.close();
  console.log(`\n${total - failed}/${total} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
