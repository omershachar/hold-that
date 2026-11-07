#!/usr/bin/env node
// The line and the whip by real input: real key presses and a real mouse through the page, and online a real room on a real server, seen from a second browser. The debug hook only places bodies,
// steps the sim and reads back the effect; nothing here calls a line in or bumps a stat. The pad's are in tools/e2e-pad.cjs and the touches in tools/e2e-touch.cjs. No GPU or real device has run this.
//   node tools/e2e-line.cjs [url]        CHROME=<binary> uses another Chromium. tools/e2e.cjs runs it too
const { chromium } = require('playwright');

const wait = ms => new Promise(r => setTimeout(r, ms));
const frames = (page, n = 3) => page.evaluate(n => new Promise(r => { const f = () => (--n <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const ready = page => page.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 90000 });
// how the view is held: its up and its forward, off the camera itself
const view = page => page.evaluate(() => { const b = __battleroom, T = b.THREE; return { up: new T.Vector3(0, 1, 0).applyQuaternion(b.camera.quaternion).toArray(), fwd: new T.Vector3(0, 0, -1).applyQuaternion(b.camera.quaternion).toArray(), body: b.P.bodyQ.toArray() }; });
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

async function lineChecks({ browser, url, check, watch }) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } }), page = await ctx.newPage(); watch(page);
  const B = (fn, arg) => page.evaluate(fn, arg);
  const step = (n = 1) => B(n => __battleroom.step(n), n);
  // a battle in manual time, the others out of the way, a wall in range
  const enter = async () => { await B(() => { const b = __battleroom; b.startBattle('tdm', { side: 0 }); b.skipIntro(); b.setManual(true); }); await page.waitForFunction(() => __battleroom.state.mode === 'play', null, { polling: 50, timeout: 30000 }); await frames(page, 2); await B(() => { const b = __battleroom, me = b.player; b.world.stars = []; b.world.cover = []; for (const s of b.world.soldiers) if (s !== me) { s.pos.set(30, 40, s.id * 2 - 20); s.vel.set(0, 0, 0); s.dormant = true; } me.pos.set(0, 0, -30); me.vel.set(0, 0, 0); me.grab = false; me.contact = null; me.lines = 2; b.P.bodyQ.identity(); b.P.pitch = 0; b.step(1); me.pos.set(0, 0, -30); me.vel.set(0, 0, 0); }); await frames(page, 2); };
  const line = () => B(() => { const s = __battleroom.player, l = s.line; return { on: !!l, side: l && l.side, body: l && l.body ? l.body.id : -1, at: l ? l.at.toArray() : null, whip: !!s.whip, lines: s.lines, stats: __battleroom.pilot.stats.lines, whips: __battleroom.pilot.stats.whips }; });
  const foe = (x, y, z) => B(([x, y, z]) => { const b = __battleroom, o = b.world.soldiers.find(s => s.army !== b.player.army); o.dormant = false; o.pos.set(x, y, z); o.vel.set(0, 0, 0); o.shieldT = -9; o.armor = 0; o.ai.think = 99; return o.id; }, [x, y, z]);
  await page.goto(url); await ready(page); await wait(400);
  await B(() => { const b = __battleroom; b.SET.hints = 1; b.SET.preview = 1; b.QUALITY[0].scale = 0.3; b.applyQuality(0, 'line checks'); });

  /* ---------- the keys ---------- */
  await enter();
  await B(() => __battleroom.player.pos.set(0, 0, -30));
  const v0 = await view(page), m0 = await B(() => { const b = __battleroom, P = b.P; b.step(1); return new Promise(r => setTimeout(() => requestAnimationFrame(() => r({ at: P.lineAim && P.lineAim.at.toArray(), lit: document.getElementById('cross').classList.contains('line'), others: !!b.P.marks })), 200)); });
  check('line: the crosshair is the one mark, and it lights when a line would catch', m0.at && m0.lit && !m0.others, m0);
  await page.keyboard.down('KeyE'); await frames(page, 2); await step(1); const on = await line();
  check('line: a real E fires a line from the right hand, and it counts', on.on && on.side === 1 && on.lines === 1 && on.stats === 1, on);
  check('line: it lands where the crosshair said', apart(on.at, m0.at) < 1, { at: on.at, aim: m0.at });
  await step(40); await frames(page, 4); const v1 = await view(page), pulled = await B(() => __battleroom.player.vel.length());
  check('line: the reel pulls, and the view neither rolls nor turns with it: up and forward as they were', pulled > 2 && apart(v0.up, v1.up) < 1e-6 && apart(v0.fwd, v1.fwd) < 1e-6 && apart(v0.body, v1.body) < 1e-6, { pulled, up: v1.up, fwd: v1.fwd });
  const held = await line(); await page.keyboard.up('KeyE'); await step(1); const off = await line();
  check('line: letting go of the key lets go', held.on && !off.on, { held, off });
  await enter(); await page.keyboard.down('KeyQ'); await step(1); const l = await line();
  check('line: a real Q fires from the left hand', l.on && l.side === -1, l);
  await page.keyboard.down('KeyE'); await step(1); const both = await line();
  check('line: both held, the one pressed last wins', both.on && both.side === 1, both);
  await B(() => { __battleroom.player.lines = 2; }); await page.keyboard.up('KeyE'); await step(1); const back = await line();
  check('line: lifting it hands back to the other, still down', back.on && back.side === -1, back);
  await page.keyboard.up('KeyQ'); await step(1); check('line: lifting that one lets go', !(await line()).on);
  await enter(); await B(() => { window.__e = new KeyboardEvent('keydown', { code: 'KeyE' }); window.dispatchEvent(window.__e); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); __battleroom.step(1); }); const tapOn = await B(() => __battleroom.pilot.stats.lines); await step(1);
  check('line: a tap between two sim steps still fires, and does not stay out', tapOn === 1 && !(await line()).on, tapOn);

  /* ---------- nothing latches ---------- */
  await enter(); await page.keyboard.down('KeyE'); await step(1); const a1 = (await line()).on; await page.keyboard.press('Escape'); await step(2); const a2 = await line(), paused = await B(() => __battleroom.state.mode);
  await page.keyboard.press('Escape'); await step(2); const a3 = await line(); await page.keyboard.up('KeyE'); await step(1);
  check('line: a pause lets go, and the key still down fires nothing on the way back', a1 && paused === 'pause' && !a2.on && !a3.on && a3.stats === 1, { a1, paused, a2, a3 });
  await enter(); await page.keyboard.down('KeyQ'); await step(1); const b1 = (await line()).on; await B(() => window.dispatchEvent(new Event('blur'))); await step(2); const b2 = await line(); await page.keyboard.up('KeyQ');
  check('line: losing focus lets go', b1 && !b2.on, { b1, b2 });

  /* ---------- the roll is on its own keys ---------- */
  await enter(); const r0 = await view(page); await page.keyboard.down('BracketRight'); await wait(300); await frames(page, 3); await page.keyboard.up('BracketRight'); await frames(page, 2); const r1 = await view(page);
  check('roll: ] rolls the view and fires no line', apart(r0.up, r1.up) > 0.1 && apart(r0.fwd, r1.fwd) < 1e-3 && (await B(() => __battleroom.pilot.stats.lines)) === 0, r1.up);

  /* ---------- the two options, by the real controls ---------- */
  await B(() => { __battleroom.SET.lineHint = 0; }); await enter(); await B(() => __battleroom.player.pos.set(0, 0, -30)); await step(1); await wait(250); await frames(page, 3);
  const dark = await B(() => ({ aim: !!__battleroom.P.lineAim, lit: document.getElementById('cross').classList.contains('line') }));
  await page.keyboard.down('KeyE'); await step(1); const darkOn = await line(); await page.keyboard.up('KeyE'); await step(1);
  check('option: with the hint off the crosshair stays plain, and the line works just the same', dark.aim && !dark.lit && darkOn.on, { dark, darkOn }); await B(() => { __battleroom.SET.lineHint = 1; });
  await B(() => { __battleroom.SET.lines = 'off'; }); await enter(); await B(() => __battleroom.player.pos.set(0, 0, -30)); await step(1); await page.keyboard.down('KeyE'); await step(1); const noLine = await line(); await page.keyboard.up('KeyE'); await step(1);
  check('option: a battle with lines off: E fires nothing, and the world says so', !noLine.on && noLine.stats === 0 && await B(() => __battleroom.world.lines === false), noLine); await B(() => { __battleroom.SET.lines = 'on'; });
  /* ---------- what the crosshair says ---------- */
  await enter(); await B(() => __battleroom.player.pos.set(0, 0, -30)); const id = await foe(0, 0.6, -42); await step(1); await wait(250); await frames(page, 3);
  const mark = await B(() => { const P = __battleroom.P; return { body: P.lineAim && P.lineAim.body ? P.lineAim.body.id : -1 }; });
  check('crosshair: a person under it is what it would catch', mark.body === id, mark);
  await page.keyboard.down('KeyE'); await step(1); const onBody = await line(); await page.keyboard.up('KeyE'); check('line: and that is what the line catches', onBody.body === id, onBody);
  await enter(); await page.keyboard.press('KeyF'); await step(1); await wait(150); await frames(page, 3); const gone = await B(() => ({ aim: !!__battleroom.P.lineAim, lit: document.getElementById('cross').classList.contains('line') }));
  await page.keyboard.down('KeyE'); await step(1); const refused = await line(); await page.keyboard.up('KeyE'); await step(1);
  check('crosshair: frozen legs cannot fire one: it stays dark, and E does nothing', !gone.aim && !gone.lit && !refused.on && refused.stats === 0, { gone, refused });

  /* ---------- the whip, from the key ---------- */
  await enter(); await B(() => { const s = __battleroom.player; s.vel.set(0, 20, 0); }); await page.keyboard.down('KeyE'); await step(20); const fast = await B(() => __battleroom.player.vel.length()); await page.keyboard.up('KeyE'); await step(1); const w1 = await line(); await frames(page, 3);
  const chip = await B(() => { const c = document.getElementById('whipchip'); return { hidden: c.hidden, text: c.textContent }; });
  check('whip: letting go of a fast line with a blade on you puts it on, as the sim counts it', w1.whip && w1.whips === 1 && !w1.on && fast >= 16, { fast, w1 });
  check('whip: the chip counts it down', !chip.hidden && /Whip\s*[01]\.\d/.test(chip.text), chip);
  const tgt = await B(() => { const b = __battleroom, me = b.player, o = b.world.soldiers.find(s => s.army !== me.army); o.dormant = false; o.shieldT = -9; o.armor = 1; o.fr.arms = true; o.pos.copy(me.pos); o.pos.z -= 3; o.vel.copy(me.vel); o.ai.think = 99; b.P.dragLook = true; return o.id; });
  await page.mouse.move(400, 225); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); await step(2);
  const cut = await B(id => { const b = __battleroom, o = b.world.soldiers[id]; return { full: o.full, whipCuts: b.pilot.stats.whipCuts, whip: !!b.player.whip }; }, tgt); await frames(page, 2);
  check('whip: a real right click lands it through frozen arms and a plate, and spends it', cut.full && cut.whipCuts === 1 && !cut.whip, cut);
  check('whip: and the chip is gone', await B(() => document.getElementById('whipchip').hidden));
  await enter(); await B(() => { __battleroom.player.vel.set(0, 5, 0); }); await page.keyboard.down('KeyE'); await step(20); await page.keyboard.up('KeyE'); await step(1); const slow = await line();
  check('whip: a slow line gives none', !slow.whip && slow.whips === 0, slow);

  /* ---------- the sounds and the tell run with nothing thrown ---------- */
  await enter(); const heard = await B(() => { const A = __battleroom.Audio; A.init(); const names = ['lineFire', 'lineOff', 'whip', 'whipLand']; for (const n of names) A[n](1, 0.2); return names.every(n => typeof A[n] === 'function'); });
  check('sound: fire, let go, the whip and landing it play without an error', heard);
  await B(() => { const b = __battleroom; b.setManual(false); b.toTitle(); }); await frames(page, 2);

  /* ---------- the words and the tutorial ---------- */
  await B(() => { const b = __battleroom; b.startBattle('train'); b.skipIntro(); b.setManual(true); }); await page.waitForFunction(() => __battleroom.state.mode === 'play', null, { polling: 50, timeout: 30000 });
  const tut = await B(() => { const b = __battleroom, all = b.tutorial.steps; return { names: all.map(s => s.t), kick: all.find(s => s.t === 'Kick through').s, line: all.find(s => s.t === 'Fire a line').s, whip: all.find(s => s.t === 'The whip').s }; });
  check('words: the kick says no more of reflection, and says what Grab does', !/reflect/i.test(tut.kick) && /brake/.test(tut.kick), tut.kick);
  check('words: a step for the line, one for the whip, naming the keys', /<kbd>Q<\/kbd>/.test(tut.line) && /<kbd>E<\/kbd>/.test(tut.line) && /16 m\/s/.test(tut.whip), { line: tut.line, whip: tut.whip });
  await B(() => { const b = __battleroom; while (b.tutorial.steps[b.tutorial.step].t !== 'Fire a line') b.tutorialNext(); const me = b.player; b.world.stars = []; b.world.cover = []; me.contact = null; me.grab = false; me.pos.set(0, 0, -30); me.vel.set(0, 0, 0); b.P.bodyQ.identity(); b.P.pitch = 0; b.step(30); me.pos.set(0, 0, -30); me.vel.set(0, 0, 0); });
  const stepIs = () => B(() => { const b = __battleroom; return b.tutorial.steps[b.tutorial.step].t; }), n0 = await stepIs();
  await step(40); const waits = await stepIs(); await page.keyboard.down('KeyE'); await step(2); await page.keyboard.up('KeyE'); await step(30); const n1 = await stepIs();
  check('tutorial: the line step waits for a real line, and takes it', n0 === 'Fire a line' && waits === n0 && n1 === 'The whip', { n0, waits, n1 });
  await B(() => { const b = __battleroom, me = b.player; me.contact = null; me.grab = false; me.lines = 2; me.pos.set(0, 0, -30); me.vel.set(0, 20, 0); }); await page.keyboard.down('KeyE'); await step(20); await page.keyboard.up('KeyE'); await step(30); const n2 = await stepIs();
  check('tutorial: the whip step takes a real whip', n2 !== 'The whip', n2);
  await B(() => { const b = __battleroom; b.setManual(false); b.toTitle(); }); await frames(page, 2);
  await B(() => __battleroom.openHelp('title')); const help = await B(() => document.getElementById('help').textContent); await B(() => __battleroom.closeHelp());
  check('words: Help has the line, the whip and the brake, and the roll\'s new keys', /Line\./.test(help) && /Whip\./.test(help) && /Brake\./.test(help) && /Roll the view/.test(help), help.slice(0, 200));
  await ctx.close();

  /* ---------- a keymap saved before the line existed ---------- */
  const oldCtx = await browser.newContext({ viewport: { width: 800, height: 450 } }); await oldCtx.addInitScript(() => { try { localStorage.setItem('battleroom.keys', JSON.stringify({ rollL: 'KeyQ', rollR: 'KeyE', push: 'Space', freeze: 'KeyF' })); } catch { } });
  const old = await oldCtx.newPage(); watch(old); await old.goto(url); await ready(old); await wait(300);
  await old.evaluate(() => { const b = __battleroom; b.startBattle('tdm', { side: 0 }); b.skipIntro(); b.setManual(true); }); await old.waitForFunction(() => __battleroom.state.mode === 'play', null, { polling: 50, timeout: 30000 }); await frames(old, 2);
  await old.evaluate(() => { const b = __battleroom, me = b.player; b.world.stars = []; b.world.cover = []; for (const s of b.world.soldiers) if (s !== me) s.dormant = true; me.pos.set(0, 0, -30); me.vel.set(0, 0, 0); me.contact = null; me.grab = false; b.step(1); me.pos.set(0, 0, -30); });
  const o0 = await view(old); await old.keyboard.down('KeyE'); await old.evaluate(() => __battleroom.step(1)); await wait(200); await frames(old, 3); const oldOn = await old.evaluate(() => !!__battleroom.player.line), o1 = await view(old); await old.keyboard.up('KeyE');
  check('keys: an old saved map with the roll on Q and E: E is the line, and no roll comes with it', oldOn && apart(o0.up, o1.up) < 1e-6, { oldOn, up: o1.up });
  await old.evaluate(() => { const b = __battleroom; b.setManual(false); b.toTitle(); b.openSettings(); }); await frames(old, 2);
  const shown = await old.evaluate(() => [...document.querySelectorAll('#keymap .keybtn')].map(k => k.textContent)); check('keys: and Settings shows no key twice', shown.length > 20 && new Set(shown).size === shown.length, shown.join(' '));
  await oldCtx.close();

  /* ---------- online: a real room on the real server, and the other browser sees it ---------- */
  const open = async name => { const c = await browser.newContext({ viewport: { width: 800, height: 450 } }), p = await c.newPage(); watch(p); await p.goto(url); await ready(p); await p.evaluate(() => { const b = __battleroom; b.QUALITY[0].scale = 0.3; b.applyQuality(0, 'line checks'); }); await p.click('#mpBtn'); await p.fill('#mpName', name); await p.click('#mpConnectBtn'); await p.waitForFunction(() => !document.getElementById('mpLobby').hidden, null, { polling: 100, timeout: 8000 }); return { c, p }; };
  const A = await open('Alpha'), G = await open('Bravo'), pa = A.p, pb = G.p;
  await pa.click('#mpBattle button[data-v="duel"]'); await pa.click('#mpCreate'); await pa.waitForFunction(() => !document.getElementById('mpRoom').hidden, null, { polling: 100, timeout: 8000 });
  const code = await pa.evaluate(() => document.getElementById('mpRoomCode').textContent);
  await pb.waitForFunction(c => !!document.querySelector(`#mpRooms button[data-code="${c}"]`), code, { polling: 100, timeout: 8000 }); await pb.click(`#mpRooms button[data-code="${code}"]`);
  await pa.waitForFunction(() => document.querySelectorAll('#mpSides li:not(.away)').length === 2, null, { polling: 100, timeout: 8000 }); await pa.click('#mpStart');
  for (const pg of [pa, pb]) { await pg.waitForFunction(() => ['intro', 'play'].includes(__battleroom.state.mode), null, { polling: 100, timeout: 8000 }); await pg.evaluate(() => __battleroom.skipIntro()); await pg.waitForFunction(() => __battleroom.state.mode === 'play', null, { polling: 100, timeout: 8000 }); }
  await wait(800);
  // on the wall by the gate: turn until the crosshair lights, as a person would
  const seek = async () => { for (let i = 0; i < 40; i++) { const m = await pa.evaluate(() => !!__battleroom.P.lineAim); if (m) return true; await pa.evaluate(() => __battleroom.look(60, 0)); await wait(130); } return false; };
  check('online: the crosshair works on the mirror', await seek());
  const u0 = await view(pa), aId = await pa.evaluate(() => __battleroom.player.id);
  const spyOn = () => pa.evaluate(() => { window.__first = null; const f = () => { const l = __battleroom.player.line; if (l) { window.__first = { pred: l.pred != null }; return; } requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const seen = (pg, want, ms = 4000) => pg.waitForFunction(([id, want]) => !!__battleroom.world.soldiers[id].line === want, [aId, want], { polling: 30, timeout: ms }).then(() => true, () => false);
  await spyOn(); await pa.keyboard.down('KeyE');
  const predicted = await pa.waitForFunction(() => window.__first, null, { polling: 'raf', timeout: 3000 }).then(h => h.jsonValue(), () => null);
  check('online: the press draws your own line before the server answers', !!(predicted && predicted.pred), predicted);
  check('online: the other browser sees the line, through the server', await seen(pb, true));
  const there = await pb.evaluate(id => { const l = __battleroom.world.soldiers[id].line; return l && l.at.toArray(); }, aId), here = await pa.waitForFunction(() => { const l = __battleroom.player.line; return l && l.pred == null && l.at.toArray(); }, null, { polling: 30, timeout: 3000 }).then(h => h.jsonValue(), () => null);
  check('online: both browsers have the server\'s anchor', there && here && apart(there, here) < 0.01, { there, here });
  await wait(300); const u1 = await view(pa); check('online: no view roll with it', apart(u0.up, u1.up) < 1e-6, u1.up);
  await pa.keyboard.up('KeyE'); const gone1 = await pa.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(!__battleroom.player.line)))));
  check('online: keyup takes your own line down at once', gone1); check('online: and the other browser sees it go', await seen(pb, false));
  await wait(150); check('online: it does not come back from a snapshot in the post', await pa.evaluate(() => !__battleroom.player.line));
  await pa.evaluate(() => { __battleroom.look(0, 0); }); const hasLines = await pa.evaluate(() => __battleroom.player.lines); check('online: the pilot row carries lines left', hasLines === 1 || hasLines === 2, hasLines);
  // a pause with the key down: the server has to hear of it, though no commands go behind a menu
  await pa.waitForFunction(() => __battleroom.player.lines > 0, null, { polling: 100, timeout: 15000 }).catch(() => { }); await seek(); await pa.keyboard.down('KeyE'); const pre = await seen(pb, true); await pa.keyboard.press('Escape'); const let1 = await seen(pb, false, 2500); await pa.keyboard.up('KeyE');
  check('online: a pause with a line out lets it go on the server', pre && let1 && await pa.evaluate(() => __battleroom.state.mode === 'pause'), { pre, let1 });
  await A.c.close(); await G.c.close();
}

module.exports = { lineChecks };

if (require.main === module) (async () => {
  const url = process.argv[2] || 'http://localhost:8790/';
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const _ctx = browser.newContext.bind(browser);
  browser.newContext = async o => { const c = await _ctx(o); await c.addInitScript(() => { try { if (!localStorage.getItem('battleroom.settings')) localStorage.setItem('battleroom.settings', JSON.stringify({ quality: 0 })); } catch { } }); return c; };
  let failed = 0, total = 0; const errors = [];
  const check = (name, ok, detail) => { total++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  ' + JSON.stringify(detail) : ''}`); };
  const watch = page => { page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); };
  await lineChecks({ browser, url, check, watch });
  check('line: no console errors or page errors', errors.length === 0, errors.slice(0, 5));
  await browser.close();
  console.log(`\n${total - failed}/${total} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
