#!/usr/bin/env node
// The ropes and the whip by real input: real key presses and a real mouse through the page, and online a real room on a real server, seen from a second browser. The debug hook only places bodies,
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
  const ropes = () => B(() => { const s = __battleroom.player; return [s.line, s.line2].filter(Boolean).map(l => ({ side: l.side, at: l.at.toArray() })).sort((a, b) => a.side - b.side); });
  // a real drag turns the view, as a person with no pointer lock does: the left button down fires into nothing here
  const turn = async dx => { await B(() => { __battleroom.P.dragLook = true; }); await page.mouse.move(400, 225); await page.mouse.down(); await page.mouse.move(400 + dx, 225, { steps: 4 }); await page.mouse.up(); };
  const rightClick = async () => { await B(() => { __battleroom.P.dragLook = true; }); await page.mouse.move(400, 225); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); };
  const feed = () => B(() => document.getElementById('feed').textContent);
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
  await turn(120); await page.keyboard.down('KeyE'); await step(1); await frames(page, 3); const two = await ropes(), drawn = await B(() => __battleroom.ribbons), spent = await line();
  check('rope: real Q, a real turn, real E: two ropes, one a hand, on different anchors', two.length === 2 && two[0].side === -1 && two[1].side === 1 && apart(two[0].at, two[1].at) > 3 && spent.lines === 0 && spent.stats === 2, { two, spent });
  check('rope: two ribbons on the screen', drawn === 2, drawn);
  await page.keyboard.up('KeyQ'); await step(1); const left = await ropes();
  check('rope: lifting Q lets go of its rope and leaves the other where it was', left.length === 1 && left[0].side === 1 && apart(left[0].at, two[1].at) < 1e-3, left);
  await page.keyboard.up('KeyE'); await step(1); check('rope: lifting that one lets go', !(await line()).on);
  await enter(); await page.keyboard.down('KeyE'); await step(1); await page.keyboard.down('KeyQ'); await step(1); await page.keyboard.up('KeyE'); await step(1); const other = await ropes(); await page.keyboard.up('KeyQ'); await step(1);
  check('rope: the other way round, and the order does not matter: E, Q, lift E leaves Q', other.length === 1 && other[0].side === -1, other);

  /* ---------- the blade and the rope ---------- */
  await enter(); await page.keyboard.down('KeyE'); await step(1); const toCut = await line(); await rightClick(); await step(2); const cutOff = await line(), cutN = await B(() => ({ stats: __battleroom.pilot.stats.ropeCuts, label: document.getElementById('hitlabel').textContent })); await frames(page, 2); const said = await feed(); await page.keyboard.up('KeyE'); await step(1);
  check('cut: a real right click along your own rope cuts it, and the key still down does not fire another', toCut.on && !cutOff.on && cutN.stats === 1 && cutOff.lines === 1, { toCut, cutOff, cutN });
  check('cut: it says so, and does not call it a miss', /You cut your own rope/.test(said) && cutN.label !== 'Missed', { said, label: cutN.label });
  await enter(); await page.keyboard.down('KeyE'); await step(1); await turn(150); await rightClick(); await step(2); const beside = await line(); await page.keyboard.up('KeyE'); await step(1);
  check('cut: swinging away from your rope leaves it', beside.on && (await B(() => __battleroom.pilot.stats.ropeCuts)) === 0, beside);
  // someone has a rope on you. Placed: the placing is the hook's, and the hint and the cut are real
  const hook = () => B(() => { const b = __battleroom, me = b.player, o = b.world.soldiers.find(s => s.army !== me.army); o.dormant = false; o.pos.set(0, 0, -44); o.vel.set(0, 0, 0); o.shieldT = -9; o.ai.think = 99; o.ai.target = me; o.ai.lineFor = 99; o.ai.cmd.line = 1; o.wasLine = 1; o.line = { side: 1, at: me.pos.clone(), body: me, r: 14, u: 0, t: 0, v0: 0 }; me.hookedBy = o; return o.id; });
  await enter(); const hid = await hook(); await frames(page, 3); const hookHint = await B(() => document.getElementById('hint').textContent);
  check('hint: a rope on you says a cut frees you, with the key', /rope is on you/.test(hookHint) && /RMB/.test(hookHint), hookHint);
  await rightClick(); await step(1); await frames(page, 2); const freed = await B(id => ({ line: !!__battleroom.world.soldiers[id].line, hooked: !!__battleroom.player.hookedBy, cuts: __battleroom.pilot.stats.ropeCuts }), hid), freedSaid = await feed();
  check('cut: a real right click along a rope that is on you cuts it, and you are told', !freed.line && !freed.hooked && freed.cuts === 1 && /You cut .*rope/.test(freedSaid), { freed, freedSaid });
  await enter(); await hook(); await B(() => { __battleroom.player.blade = false; __battleroom.player.hand = 'gun'; }); await frames(page, 3); const noBladeHint = await B(() => document.getElementById('hint').textContent);
  check('hint: and with no blade it says nothing of the kind', !/rope is on you/.test(noBladeHint), noBladeHint);
  await enter(); await page.keyboard.down('KeyE'); await step(1); await page.keyboard.press('KeyT'); await step(1); const hung = await B(() => { const b = __battleroom, t = b.world.blades[0]; for (let i = 0; i < 45 && t.state !== 'rope'; i++) b.step(1); return { state: t.state, on: t.on && t.on === b.player, snags: b.pilot.stats.snags, off: t.on ? t.pos.distanceTo(b.player.pos) : -1 }; }); await frames(page, 3); const hungSaid = await feed();
  check('snag: a blade thrown down your own rope by a real T catches on it, and rides it', hung.state === 'rope' && hung.on && hung.snags === 1, hung); check('snag: you are told', /caught on your rope/.test(hungSaid), hungSaid);
  await page.keyboard.up('KeyE'); await step(1); const flew = await B(() => { const t = __battleroom.world.blades[0]; return t ? t.state : 'taken'; });
  check('snag: let the rope go and the blade is off it', flew !== 'rope', flew);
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
  await enter(); const heard = await B(() => { const A = __battleroom.Audio; A.init(); const names = ['lineFire', 'lineOff', 'ropeCut', 'snag', 'whip', 'whipLand']; for (const n of names) A[n](1, 0.2); return names.every(n => typeof A[n] === 'function'); });
  check('sound: fire, let go, a cut, a snag, the whip and landing it play without an error', heard);
  await B(() => { const b = __battleroom; b.setManual(false); b.toTitle(); }); await frames(page, 2);

  /* ---------- the words and the tutorial ---------- */
  await B(() => { const b = __battleroom; b.startBattle('train'); b.skipIntro(); b.setManual(true); }); await page.waitForFunction(() => __battleroom.state.mode === 'play', null, { polling: 50, timeout: 30000 });
  const tut = await B(() => { const b = __battleroom, all = b.tutorial.steps; return { names: all.map(s => s.t), kick: all.find(s => s.t === 'Kick through').s, line: all.find(s => s.t === 'Fire a rope').s, two: all.find(s => s.t === 'Two ropes').s, cut: all.find(s => s.t === 'Cut a rope').s, whip: all.find(s => s.t === 'The whip').s }; });
  check('words: the kick says no more of reflection, and says what Grab does', !/reflect/i.test(tut.kick) && /brake/.test(tut.kick), tut.kick);
  check('words: a step for the rope, for two, for the whip and for a cut, naming the keys, and no "line" for a rope in them', /<kbd>Q<\/kbd>/.test(tut.line) && /<kbd>E<\/kbd>/.test(tut.line) && /<kbd>Q<\/kbd>/.test(tut.two) && /<kbd>E<\/kbd>/.test(tut.two) && /16 m\/s/.test(tut.whip) && /right click/.test(tut.cut) && ![tut.line, tut.two, tut.whip, tut.cut].some(t => /\ba line\b|\blines?\b/i.test(t)), tut);
  await B(() => { const b = __battleroom; while (b.tutorial.steps[b.tutorial.step].t !== 'Fire a rope') b.tutorialNext(); const me = b.player; b.world.stars = []; b.world.cover = []; me.contact = null; me.grab = false; me.pos.set(0, 0, -30); me.vel.set(0, 0, 0); b.P.bodyQ.identity(); b.P.pitch = 0; b.step(30); me.pos.set(0, 0, -30); me.vel.set(0, 0, 0); });
  const stepIs = () => B(() => { const b = __battleroom; return b.tutorial.steps[b.tutorial.step].t; }), n0 = await stepIs();
  await step(40); const waits = await stepIs(); await page.keyboard.down('KeyE'); await step(2); await page.keyboard.up('KeyE'); await step(30); const n1 = await stepIs();
  check('tutorial: the rope step waits for a real rope, and takes it', n0 === 'Fire a rope' && waits === n0 && n1 === 'Two ropes', { n0, waits, n1 });
  const reset = () => B(() => { const b = __battleroom, me = b.player; me.contact = null; me.grab = false; me.lines = 2; me.pos.set(0, 0, -30); me.vel.set(0, 0, 0); });
  await reset(); await page.keyboard.down('KeyE'); await step(30); const oneOnly = await stepIs(); await page.keyboard.up('KeyE'); await step(1); await reset(); await page.keyboard.down('KeyE'); await step(1); await page.keyboard.down('KeyQ'); await step(30); await B(() => __battleroom.player.vel.set(0, 0, 0)); await page.keyboard.up('KeyQ'); await page.keyboard.up('KeyE'); await step(1); const n15 = await stepIs();
  check('tutorial: the two-rope step wants two, and takes real Q and E', oneOnly === 'Two ropes' && n15 === 'The whip', { oneOnly, n15 });
  await B(() => { const b = __battleroom, me = b.player; me.contact = null; me.grab = false; me.lines = 2; me.pos.set(0, 0, -30); me.vel.set(0, 20, 0); }); await page.keyboard.down('KeyE'); await step(20); await page.keyboard.up('KeyE'); await step(30); const n2 = await stepIs();
  check('tutorial: the whip step takes a real whip', n2 !== 'The whip', n2);
  await B(() => { const b = __battleroom; while (b.tutorial.steps[b.tutorial.step].t !== 'Cut a rope') b.tutorialNext(); }); await reset(); await step(40); const cutWaits = await stepIs(); await reset(); await page.keyboard.down('KeyE'); await step(1); await rightClick(); await step(30); await page.keyboard.up('KeyE'); await step(1); const n3 = await stepIs();
  check('tutorial: the cut step waits for a real cut of a real rope, and takes it', cutWaits === 'Cut a rope' && n3 !== 'Cut a rope', { cutWaits, n3 });
  await B(() => { const b = __battleroom; b.setManual(false); b.toTitle(); }); await frames(page, 2);
  await B(() => __battleroom.openHelp('title')); const help = await B(() => document.getElementById('help').textContent); await B(() => __battleroom.closeHelp());
  check('words: Help has the rope, two ropes, the whip, a cut and the brake, and the roll\'s new keys', /Rope\./.test(help) && /Two ropes\./.test(help) && /Whip\./.test(help) && /Cut a rope\./.test(help) && /caught|catches/.test(help) && /Brake\./.test(help) && /Roll the view/.test(help) && /Rope, left hand \(hold\)/.test(help), help.slice(0, 200));
  await B(() => { __battleroom.SET.arms = 'guns'; __battleroom.openHelp('title'); }); const gunsHelp = await B(() => document.getElementById('help').textContent); await B(() => { __battleroom.closeHelp(); __battleroom.SET.arms = 'standard'; });
  check('words: guns only keeps the ropes and drops the cut and the catch', /Rope\./.test(gunsHelp) && !/Cut a rope|catches on it/.test(gunsHelp), gunsHelp.slice(0, 200));
  await B(() => { __battleroom.SET.lines = 'off'; __battleroom.openHelp('title'); }); const offHelp = await B(() => document.getElementById('helpFlow').textContent); await B(() => { __battleroom.closeHelp(); __battleroom.SET.lines = 'on'; });
  check('words: ropes off: none of it', !/Rope\.|Two ropes|Cut a rope/.test(offHelp), offHelp.slice(0, 120));
  await ctx.close();

  /* ---------- a keymap saved before the line existed ---------- */
  const oldCtx = await browser.newContext({ viewport: { width: 800, height: 450 } }); await oldCtx.addInitScript(() => { try { localStorage.setItem('battleroom.keys', JSON.stringify({ rollL: 'KeyQ', rollR: 'KeyE', push: 'Space', freeze: 'KeyF' })); } catch { } });
  const old = await oldCtx.newPage(); watch(old); await old.goto(url); await ready(old); await wait(300);
  await old.evaluate(() => { const b = __battleroom; b.startBattle('tdm', { side: 0 }); b.skipIntro(); b.setManual(true); }); await old.waitForFunction(() => __battleroom.state.mode === 'play', null, { polling: 50, timeout: 30000 }); await frames(old, 2);
  await old.evaluate(() => { const b = __battleroom, me = b.player; b.world.stars = []; b.world.cover = []; for (const s of b.world.soldiers) if (s !== me) s.dormant = true; me.pos.set(0, 0, -30); me.vel.set(0, 0, 0); me.contact = null; me.grab = false; b.step(1); me.pos.set(0, 0, -30); });
  const o0 = await view(old); await old.keyboard.down('KeyE'); await old.evaluate(() => __battleroom.step(1)); await wait(200); await frames(old, 3); const oldOn = await old.evaluate(() => !!__battleroom.player.line), o1 = await view(old); await old.keyboard.up('KeyE');
  check('keys: an old saved map with the roll on Q and E: E is a rope, and no roll comes with it', oldOn && apart(o0.up, o1.up) < 1e-6, { oldOn, up: o1.up });
  await old.evaluate(() => { const b = __battleroom; b.setManual(false); b.toTitle(); b.openSettings(); }); await frames(old, 2);
  const shown = await old.evaluate(() => [...document.querySelectorAll('#keymap .keybtn')].map(k => k.textContent)); check('keys: and Settings shows no key twice', shown.length > 20 && new Set(shown).size === shown.length, shown.join(' '));
  await oldCtx.close();

  /* ---------- online: a real room on the real server, and the other browser sees it ---------- */
  const open = async name => { const c = await browser.newContext({ viewport: { width: 400, height: 225 } }), p = await c.newPage(); watch(p); await p.goto(url); await ready(p); await p.evaluate(() => { const b = __battleroom; b.QUALITY[0].scale = 0.3; b.applyQuality(0, 'line checks'); }); await p.click('#mpBtn'); await p.fill('#mpName', name); await p.click('#mpConnectBtn'); await p.waitForFunction(() => !document.getElementById('mpLobby').hidden, null, { polling: 100, timeout: 8000 }); return { c, p }; };
  const A = await open('Alpha'), G = await open('Bravo'), pa = A.p, pb = G.p;
  await pa.click('#mpBattle button[data-v="duel"]'); await pa.click('#mpCreate'); await pa.waitForFunction(() => !document.getElementById('mpRoom').hidden, null, { polling: 100, timeout: 8000 });
  const code = await pa.evaluate(() => document.getElementById('mpRoomCode').textContent);
  await pb.waitForFunction(c => !!document.querySelector(`#mpRooms button[data-code="${c}"]`), code, { polling: 100, timeout: 8000 }); await pb.click(`#mpRooms button[data-code="${code}"]`);
  await pa.waitForFunction(() => document.querySelectorAll('#mpSides li:not(.away)').length === 2, null, { polling: 100, timeout: 8000 }); await pa.click('#mpStart');
  for (const pg of [pa, pb]) { await pg.waitForFunction(() => ['intro', 'play'].includes(__battleroom.state.mode), null, { polling: 100, timeout: 8000 }); await pg.evaluate(() => __battleroom.skipIntro()); await pg.waitForFunction(() => __battleroom.state.mode === 'play', null, { polling: 100, timeout: 8000 }); }
  await wait(800);
  // on the wall by the gate: turn until the crosshair lights on something far enough, and out in the room rather than along the wall you are on, that the rope is still out when a slow page looks, as a person would
  const seek = (least = 24, dead = false) => pa.evaluate(([least, dead]) => { const b = __battleroom, T = b.THREE, s = b.player, x = new T.Vector3(1, 0, 0), q = new T.Quaternion(); for (let i = 0; i < 300; i++) { q.copy(b.P.bodyQ).multiply(new T.Quaternion().setFromAxisAngle(x, b.P.pitch)); s.aim.set(0, 0, -1).applyQuaternion(q); const a = b.pickAnchor(s, b.world), c = s.contact; if (a && !a.body && a.dist >= least && (!c || s.aim.dot(c.n) > 0.3) && (!dead || !a.star || a.at.clone().sub(s.pos).normalize().dot(s.aim) > 0.999)) return true; b.look(60, i < 60 ? 0 : i % 2 ? 30 : -25); } return false; }, [least, dead]);
  check('online: the crosshair works on the mirror', await seek() && await pa.waitForFunction(() => !!__battleroom.P.lineAim, null, { polling: 50, timeout: 5000 }).then(() => true, () => false));
  const u0 = await view(pa), aId = await pa.evaluate(() => __battleroom.player.id);
  const spyOn = async () => { await pa.bringToFront(); await pa.evaluate(() => { window.__first = null; const f = () => { const l = __battleroom.player.line; if (l) { window.__first = { pred: l.pred != null }; clearInterval(id); } }, id = setInterval(f, 5); }); }; // on a timer: a tab behind another draws few frames, or none
  const seen = (pg, want, ms = 4000) => pg.waitForFunction(([id, want]) => !!__battleroom.world.soldiers[id].line === want, [aId, want], { polling: 30, timeout: ms }).then(() => true, () => false);
  await spyOn(); await pa.keyboard.down('KeyE');
  const predicted = await pa.waitForFunction(() => window.__first, null, { polling: 50, timeout: 8000 }).then(h => h.jsonValue(), () => null);
  check('online: the press draws your own line before the server answers', !!(predicted && predicted.pred), predicted);
  check('online: the other browser sees the line, through the server', await seen(pb, true));
  const there = await pb.evaluate(id => { const l = __battleroom.world.soldiers[id].line; return l && l.at.toArray(); }, aId), here = await pa.waitForFunction(() => { const l = __battleroom.player.line; return l && l.pred == null && l.at.toArray(); }, null, { polling: 30, timeout: 3000 }).then(h => h.jsonValue(), () => null);
  check('online: both browsers have the server\'s anchor', there && here && apart(there, here) < 0.01, { there, here });
  await wait(300); const u1 = await view(pa); check('online: no view roll with it', apart(u0.up, u1.up) < 1e-6, u1.up);
  await pa.keyboard.up('KeyE'); const gone1 = await pa.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(!__battleroom.player.line)))));
  check('online: keyup takes your own line down at once', gone1); check('online: and the other browser sees it go', await seen(pb, false));
  await wait(150); check('online: it does not come back from a snapshot in the post', await pa.evaluate(() => !__battleroom.player.line));
  await pa.evaluate(() => { __battleroom.look(0, 0); }); const hasLines = await pa.evaluate(() => __battleroom.player.lines); check('online: the pilot row carries lines left', hasLines === 1 || hasLines === 2, hasLines);
  const ready1 = () => pa.waitForFunction(() => { const s = __battleroom.player; return s.lines >= 1 && !s.line && (s.vel.length() < 1 || !s.contact); }, null, { polling: 100, timeout: 12000 }).then(() => true, () => false);
  const refill = () => pa.waitForFunction(() => { const s = __battleroom.player; return s.lines >= 2 && !s.line && s.vel.length() < 1; }, null, { polling: 100, timeout: 25000 }).then(() => true, () => false);
  const hands = pg => pg.evaluate(id => { const s = __battleroom.world.soldiers[id]; return [s.line, s.line2].filter(Boolean).map(l => ({ side: l.side, pred: l.pred != null, at: l.at.toArray() })).sort((a, b) => a.side - b.side); }, aId);
  // a recorder between frames: on this slow page a short flight can be over before a poll comes round
  for (const pg of [pa, pb]) await pg.evaluate(id => { window.__had = new Map(); setInterval(() => { const s = __battleroom.world.soldiers[id], r = [s.line, s.line2].filter(Boolean).map(l => ({ side: l.side, pred: l.pred != null, at: l.at.toArray() })).sort((a, b) => a.side - b.side), k = r.map(l => l.side).join(); if (!window.__had.has(k)) window.__had.set(k, r); }, 10); }, aId);
  const forget = pg => pg.evaluate(() => window.__had.clear());
  const handsAre = (pg, want, ms = 4000) => pg.waitForFunction(k => window.__had.has(k), want.join(), { polling: 30, timeout: ms }).then(() => true, () => false);
  const hadHands = (pg, want) => pg.evaluate(k => window.__had.get(k) || [], want.join());
  // a press the server refuses is a press into nothing: the two worlds differ by a moment, and a person would try again
  const fire = async (least = 24, dead = false) => { for (let i = 0; i < 6; i++) { if (!(await ready1() && await seek(least, dead))) continue; await forget(pb); await pa.keyboard.down('KeyE'); if (await handsAre(pb, [1], 2500)) return true; await pa.keyboard.up('KeyE'); await frames(pa, 3); await pa.evaluate(() => __battleroom.look(90, 0)); } return false; };
  // a pause with the key down: the server has to hear of it, though no commands go behind a menu
  const pre = await fire(); await pa.keyboard.press('Escape'); const let1 = await seen(pb, false, 2500); await pa.keyboard.up('KeyE');
  check('online: a pause with a line out lets it go on the server', pre && let1 && await pa.evaluate(() => __battleroom.state.mode === 'pause'), { pre, let1 });
  await pa.evaluate(() => { __battleroom.P.dragLook = true; }); await pa.click('#resumeBtn'); await pa.waitForFunction(() => __battleroom.state.mode === 'play' && !__battleroom.state.paused, null, { polling: 50, timeout: 4000 });
  // both hands, hand by hand: each press draws at once, each let-go at once, the other hand's rope stays, and the other browser sees all of it
  await refill(); await seek(); await forget(pa); await forget(pb); await pa.keyboard.down('KeyQ'); const q1 = await handsAre(pa, [-1], 1500);
  await pa.evaluate(() => { const b = __battleroom, T = b.THREE, s = b.player, x = new T.Vector3(1, 0, 0), q = new T.Quaternion(), first = s.line ? s.line.at : null; for (let i = 0; i < 120; i++) { b.look(40, 0); q.copy(b.P.bodyQ).multiply(new T.Quaternion().setFromAxisAngle(x, b.P.pitch)); s.aim.set(0, 0, -1).applyQuaternion(q); const a = b.pickAnchor(s, b.world); if (a && !a.body && a.dist >= 8 && (!first || a.at.distanceTo(first) > 2)) return; } }); await pa.keyboard.down('KeyE');
  const firstFrame = await handsAre(pa, [-1, 1], 3000), mine2 = await hadHands(pa, [-1, 1]);
  check('online: Q then E: the second is drawn beside the first, and the first stays', q1 && firstFrame && mine2.length === 2, mine2);
  const two2 = await handsAre(pb, [-1, 1]), hB = await hadHands(pb, [-1, 1]), hA = await hands(pa);
  check('online: the other browser has two ropes through the server, each with its hand, on different anchors', two2 && hB.length === 2 && apart(hB[0].at, hB[1].at) > 0.3, hB);
  await forget(pa); await forget(pb); await pa.keyboard.up('KeyQ'); const afterQ = await handsAre(pa, [1], 3000); check('online: lifting Q takes its rope down at once, and E\'s stays', afterQ, { afterQ, hA });
  check('online: and the other browser sees just that one go', await handsAre(pb, [1])); await forget(pa); await wait(250); const stale = await pa.evaluate(() => [...window.__had.keys()]); check('online: no snapshot in the post brings it back: never two again', !stale.includes('-1,1') && !stale.includes('-1'), stale);
  await pa.keyboard.up('KeyE'); check('online: lifting E lets the last one go, there too', await handsAre(pb, []) || await seen(pb, false));
  // a real cut through the real server, seen from the other browser
  const cutOn = await fire(); await pa.evaluate(() => { __battleroom.P.dragLook = true; }); await pa.mouse.move(200, 112); await pa.mouse.down({ button: 'right' }); await pa.mouse.up({ button: 'right' }); const cutGone = await seen(pb, false, 2500), cutHere = await seen(pa, false, 2500), cutFeed = await pa.waitForFunction(() => /You cut your own rope/.test(document.getElementById('feed').textContent), null, { polling: 30, timeout: 1500 }).then(() => true, () => false); await wait(200); const cutStays = await pa.evaluate(() => !__battleroom.player.line); await pa.keyboard.up('KeyE');
  check('online: a real right click along your rope cuts it on the server: the other browser sees it go', cutOn && cutGone, { cutOn, cutGone }); check('online: it goes from your own, stays gone with the key still down, and the feed says so', cutHere && cutStays && cutFeed, { cutHere, cutStays, cutFeed });
  // a blade on a rope reaches the other browser in that state. A real throw down your own rope, a long one so the blade reaches it before the reel has wound it in, and dead under the crosshair, not a star just off it, so the throw runs along it
  const snagOn = await fire(34, true); await pa.keyboard.press('KeyT');
  const onRope = await pb.waitForFunction(() => __battleroom.world.blades.some(b => b.state === 'rope'), null, { polling: 30, timeout: 3000 }).then(() => true, () => false), snagFeed = await pa.waitForFunction(() => /caught on your rope/.test(document.getElementById('feed').textContent), null, { polling: 30, timeout: 1500 }).then(() => true, () => false); await pa.keyboard.up('KeyE');
  check('online: a real throw down your own rope catches, and the other browser\'s mirror has the blade in state rope', snagOn && onRope, { snagOn, onRope }); check('online: the thrower is told', snagFeed);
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
