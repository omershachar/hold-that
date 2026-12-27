#!/usr/bin/env node
// The ropes and the whip by real input: real key presses and a real mouse through the page, and online a real room on a real server, seen from a second browser. The debug hook only places bodies,
// steps the sim and reads back the effect; nothing here calls a line in or bumps a stat. The pad's are in tools/e2e-pad.cjs and the touches in tools/e2e-touch.cjs. No GPU or real device has run this.
//   node tools/e2e-line.cjs <url>        CHROME=<binary> uses another Chromium. tools/e2e.cjs runs it too
const { wait, frames, openDuel, cityAt, cityRun } = require('./e2e-lib.cjs');

const ready = page => page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
// how the view is held: its up and its forward, off the camera itself
const view = page => page.evaluate(() => { const b = __holdthat, T = b.THREE; return { up: new T.Vector3(0, 1, 0).applyQuaternion(b.camera.quaternion).toArray(), fwd: new T.Vector3(0, 0, -1).applyQuaternion(b.camera.quaternion).toArray(), body: b.P.bodyQ.toArray() }; });
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

async function lineChecks({ browser, url, check, watch }) {
  const { WHIP } = await import('../src/sim/index.js'); // the whip's speed is the rules', not a number written here
  const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } }), page = await ctx.newPage(); watch(page);
  // a browser that refuses the mouse, so the view turns by dragging and a drag here is a turn: since #135 a click asks for the mouse again, and a mouse held moves the view by every
  // later move, which took back each turn as the pointer went back to the middle
  await page.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new Error('refused here')); }; });
  const B = (fn, arg) => page.evaluate(fn, arg);
  const step = (n = 1) => B(n => __holdthat.step(n), n);
  // a battle in manual time, the others out of the way, a wall in range
  const enter = async () => { await B(() => { const b = __holdthat; b.startBattle('tdm', { side: 0 }); b.skipIntro(); b.setManual(true); }); await page.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 50, timeout: 30000 }); await frames(page, 2); await B(() => { const b = __holdthat, me = b.player; b.world.stars = []; b.world.cover = []; for (const s of b.world.soldiers) if (s !== me) { s.pos.set(30, 40, s.id * 2 - 20); s.vel.set(0, 0, 0); s.dormant = true; } me.pos.set(0, 0, -30); me.vel.set(0, 0, 0); me.grab = false; me.contact = null; me.lines = 2; b.P.bodyQ.identity(); b.P.pitch = 0; b.step(1); me.pos.set(0, 0, -30); me.vel.set(0, 0, 0); }); await frames(page, 2); };
  const line = () => B(() => { const s = __holdthat.player, l = s.line; return { on: !!l, side: l && l.side, body: l && l.body ? l.body.id : -1, at: l ? l.at.toArray() : null, whip: !!s.whip, lines: s.lines, stats: __holdthat.pilot.stats.lines, whips: __holdthat.pilot.stats.whips }; });
  const ropes = () => B(() => { const s = __holdthat.player; return [s.line, s.line2].filter(Boolean).map(l => ({ side: l.side, at: l.at.toArray() })).sort((a, b) => a.side - b.side); });
  // a real drag turns the view, as a person with no pointer lock does: the left button down fires into nothing here
  const turn = async dx => { await B(() => { __holdthat.P.dragLook = true; }); await page.mouse.move(400, 225); await page.mouse.down(); await page.mouse.move(400 + dx, 225, { steps: 4 }); await page.mouse.up(); };
  const rightClick = async () => { await B(() => { __holdthat.P.dragLook = true; }); await page.mouse.move(400, 225); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); };
  const feed = () => B(() => document.getElementById('feed').textContent);
  const foe = (x, y, z) => B(([x, y, z]) => { const b = __holdthat, o = b.world.soldiers.find(s => s.army !== b.player.army); o.dormant = false; o.pos.set(x, y, z); o.vel.set(0, 0, 0); o.shieldT = -9; o.armor = 0; o.ai.think = 99; return o.id; }, [x, y, z]);
  await page.goto(url); await ready(page); await wait(400);
  await B(() => { const b = __holdthat; b.SET.hints = 1; b.SET.preview = 1; b.SET.lines = 'on'; /* (ropes that run out, which are counted here) */ b.QUALITY[0].scale = 0.3; b.applyQuality(0, 'line checks'); });

  /* ---------- the keys ---------- */
  await enter();
  await B(() => __holdthat.player.pos.set(0, 0, -30));
  const v0 = await view(page), m0 = await B(() => { const b = __holdthat, P = b.P; b.step(1); return new Promise(r => setTimeout(() => requestAnimationFrame(() => r({ at: P.lineAim && P.lineAim.at.toArray(), lit: document.getElementById('cross').classList.contains('line'), others: !!b.P.marks })), 200)); });
  check('line: the crosshair is the one mark, and it lights when a line would catch', m0.at && m0.lit && !m0.others, m0);
  await page.keyboard.down('KeyE'); await frames(page, 2); await step(1); const on = await line();
  await step(40); await frames(page, 4); const v1 = await view(page), pulled = await B(() => __holdthat.player.vel.length());
  check('line: the reel pulls, and the view neither rolls nor turns with it: up and forward as they were', pulled > 2 && apart(v0.up, v1.up) < 1e-6 && apart(v0.fwd, v1.fwd) < 1e-6 && apart(v0.body, v1.body) < 1e-6, { pulled, up: v1.up, fwd: v1.fwd });
  const held = await line(); await page.keyboard.up('KeyE'); await step(1); const off = await line();
  await enter(); await page.keyboard.down('KeyQ'); await step(1); const l = await line();
  check('line: a real E fires one counted line from the right hand that lands where the crosshair said and goes when the key is let go, and a real Q fires from the left hand', on.on && on.side === 1 && on.lines === 1 && on.stats === 1 && apart(on.at, m0.at) < 1 && held.on && !off.on && l.on && l.side === -1, { on, aim: m0.at, held, off, l });
  await turn(120); await page.keyboard.down('KeyE'); await step(1); await frames(page, 3); const two = await ropes(), drawn = await B(() => __holdthat.ribbons), spent = await line();
  check('rope: real Q, a real turn and real E give two ropes, one a hand, on different anchors, and two ribbons on the screen', two.length === 2 && two[0].side === -1 && two[1].side === 1 && apart(two[0].at, two[1].at) > 3 && spent.lines === 0 && spent.stats === 2 && drawn === 2, { two, spent, drawn });
  await page.keyboard.up('KeyQ'); await step(1); const left = await ropes();
  await page.keyboard.up('KeyE'); await step(1); const lastOff = !(await line()).on;
  // the Ropes experiment adds the mouse; it once took Q and E away from anyone with a weapon in hand, in every battle of his own
  await B(() => { __holdthat.SET.exp = { ropes: true }; }); await enter(); await page.keyboard.down('KeyQ'); await step(1); const expRopes = await ropes(), armed = await B(() => __holdthat.player.hand); await page.keyboard.up('KeyQ'); await step(1); await B(() => { __holdthat.SET.exp = {}; });
  check('rope: with the Ropes experiment on and a weapon in hand, Q still fires a rope', !!armed && expRopes.length === 1, { armed, expRopes });
  await enter(); await page.keyboard.down('KeyE'); await step(1); await page.keyboard.down('KeyQ'); await step(1); await page.keyboard.up('KeyE'); await step(1); const other = await ropes(); await page.keyboard.up('KeyQ'); await step(1);
  check('rope: lifting Q lets go of its rope and leaves the other where it was, lifting that one lets go, and the other way round E, Q, lift E leaves Q', left.length === 1 && left[0].side === 1 && apart(left[0].at, two[1].at) < 1e-3 && lastOff && other.length === 1 && other[0].side === -1, { left, lastOff, other });

  /* ---------- the blade and the rope ---------- */
  await enter(); await page.keyboard.down('KeyE'); await step(1); const toCut = await line(); await rightClick(); await step(5); const cutOff = await line(), cutN = await B(() => ({ stats: __holdthat.pilot.stats.ropeCuts, label: document.getElementById('hitlabel').textContent })); await frames(page, 2); const said = await feed(); await page.keyboard.up('KeyE'); await step(1);
  check('cut: a real right click along your own rope cuts it, the key still down does not fire another, and the feed says so without calling it a miss', toCut.on && !cutOff.on && cutN.stats === 1 && cutOff.lines === 1 && /You cut your own rope/.test(said) && cutN.label !== 'Missed', { toCut, cutOff, cutN, said });
  await enter(); await page.keyboard.down('KeyE'); await step(1); await turn(150); await rightClick(); await step(5); const beside = await line(); await page.keyboard.up('KeyE'); await step(1);
  check('cut: swinging away from your rope leaves it', beside.on && (await B(() => __holdthat.pilot.stats.ropeCuts)) === 0, beside);
  // someone has a rope on you. Placed: the placing is the hook's, and the hint and the cut are real
  const hook = () => B(() => { const b = __holdthat, me = b.player, o = b.world.soldiers.find(s => s.army !== me.army); o.dormant = false; o.pos.set(0, 0, -44); o.vel.set(0, 0, 0); o.shieldT = -9; o.ai.think = 99; o.ai.target = me; o.ai.lineFor = 99; o.ai.cmd.line = 1; o.wasLine = 1; o.line = { side: 1, at: me.pos.clone(), body: me, r: 14, u: 0, t: 0, v0: 0 }; me.hookedBy = o; return o.id; });
  await enter(); const hid = await hook(); await frames(page, 3); const hookHint = await B(() => document.getElementById('hint').textContent);
  await rightClick(); await step(5); await frames(page, 2); const freed = await B(id => ({ line: !!__holdthat.world.soldiers[id].line, hooked: !!__holdthat.player.hookedBy, cuts: __holdthat.pilot.stats.ropeCuts }), hid), freedSaid = await feed();
  // with no blade the hint is not shown at all: main.js decides that, and no unit test does
  await enter(); await hook(); await B(() => { __holdthat.player.blade = false; __holdthat.player.hand = 'gun'; }); await frames(page, 3); const noBladeHint = await B(() => document.getElementById('hint').textContent);
  check('cut: a rope on you gets a hint naming RMB, a real right click along it cuts it and you are told, and with no blade the hint says nothing of it', /Roped/.test(hookHint) && /RMB/.test(hookHint) && !freed.line && !freed.hooked && freed.cuts === 1 && /You cut .*rope/.test(freedSaid) && !/Roped/.test(noBladeHint), { hookHint, freed, freedSaid, noBladeHint });
  await enter(); await page.keyboard.press('Digit2'); await step(40); await B(() => { const s = __holdthat.player; s.pos.set(0, 0, -30); s.vel.set(0, 0, 0); }); await page.keyboard.down('KeyE'); await step(1); await page.keyboard.press('KeyR'); await step(1); const hung = await B(() => { const b = __holdthat, t = b.world.blades[0]; for (let i = 0; i < 45 && t.state !== 'rope'; i++) b.step(1); return { state: t.state, on: t.on && t.on === b.player, snags: b.pilot.stats.snags, off: t.on ? t.pos.distanceTo(b.player.pos) : -1 }; }); await frames(page, 3); const hungSaid = await feed();
  await page.keyboard.up('KeyE'); await step(1); const flew = await B(() => { const t = __holdthat.world.blades[0]; return t ? t.state : 'taken'; });
  check('snag: a blade thrown down your own rope by a real R catches on it and rides it, you are told, and letting the rope go takes the blade off it', hung.state === 'rope' && hung.on && hung.snags === 1 && /caught on your rope/.test(hungSaid) && flew !== 'rope', { hung, hungSaid, flew });
  await enter(); await B(() => { window.__e = new KeyboardEvent('keydown', { code: 'KeyE' }); window.dispatchEvent(window.__e); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); __holdthat.step(1); }); const tapOn = await B(() => __holdthat.pilot.stats.lines); await step(1);
  check('line: a tap between two sim steps still fires, and does not stay out', tapOn === 1 && !(await line()).on, tapOn);

  /* ---------- nothing latches ---------- */
  await enter(); await page.keyboard.down('KeyE'); await step(1); const a1 = (await line()).on; await page.keyboard.press('Escape'); await step(2); const a2 = await line(), paused = await B(() => __holdthat.state.mode);
  await page.keyboard.press('Escape'); await step(2); const a3 = await line(); await page.keyboard.up('KeyE'); await step(1);
  check('line: a pause lets go, and the key still down fires nothing on the way back', a1 && paused === 'pause' && !a2.on && !a3.on && a3.stats === 1, { a1, paused, a2, a3 });
  await enter(); await page.keyboard.down('KeyQ'); await step(1); const b1 = (await line()).on; await B(() => window.dispatchEvent(new Event('blur'))); await step(2); const b2 = await line(); await page.keyboard.up('KeyQ');
  check('line: losing focus lets go', b1 && !b2.on, { b1, b2 });

  /* ---------- the view has no roll keys ---------- */
  await enter(); const rOff0 = await view(page); await page.keyboard.down('BracketRight'); await wait(300); await frames(page, 3); await page.keyboard.up('BracketRight');  await frames(page, 2); const rOff1 = await view(page);
  check('roll: ] does nothing to the view', apart(rOff0.up, rOff1.up) < 1e-6 && apart(rOff0.fwd, rOff1.fwd) < 1e-6, { up: rOff1.up });

  /* ---------- the two options, by the real controls ---------- */
  await B(() => { __holdthat.SET.preview = 0; }); await enter(); await B(() => __holdthat.player.pos.set(0, 0, -30)); await step(1); await wait(250); await frames(page, 3);
  const dark = await B(() => ({ aim: !!__holdthat.P.lineAim, lit: document.getElementById('cross').classList.contains('line') }));
  await page.keyboard.down('KeyE'); await step(1); const darkOn = await line(); await page.keyboard.up('KeyE'); await step(1);
  check('option: with Rings off the crosshair stays plain, and the line works just the same', dark.aim && !dark.lit && darkOn.on, { dark, darkOn }); await B(() => { __holdthat.SET.preview = 1; });
  await B(() => { __holdthat.SET.lines = 'off'; }); await enter(); await B(() => __holdthat.player.pos.set(0, 0, -30)); await step(1); await page.keyboard.down('KeyE'); await step(1); const noLine = await line(); await page.keyboard.up('KeyE'); await step(1);
  check('option: a battle with lines off: E fires nothing, and the world says so', !noLine.on && noLine.stats === 0 && await B(() => __holdthat.world.lines === false), noLine); await B(() => { __holdthat.SET.lines = 'on'; });
  /* ---------- what the crosshair says ---------- */
  await enter(); await B(() => __holdthat.player.pos.set(0, 0, -30)); const id = await foe(0, 0.6, -42); await step(1); await wait(250); await frames(page, 3);
  const mark = await B(() => { const P = __holdthat.P; return { body: P.lineAim && P.lineAim.body ? P.lineAim.body.id : -1 }; });
  await page.keyboard.down('KeyE'); await step(1); const onBody = await line(); await page.keyboard.up('KeyE');
  check('crosshair: a person under it is what it would catch, and that is what the line catches', mark.body === id && onBody.body === id, { mark, onBody });
  await enter(); await B(() => __holdthat.freezeLegs()); await step(1); await wait(150); await frames(page, 3); const gone = await B(() => ({ aim: !!__holdthat.P.lineAim, lit: document.getElementById('cross').classList.contains('line') }));
  await page.keyboard.down('KeyE'); await step(1); const refused = await line(); await page.keyboard.up('KeyE'); await step(1);
  check('crosshair: frozen legs still fire one in the floating room: the mark stays lit and E fires the rope', gone.aim && gone.lit && refused.on, { gone, refused });

  /* ---------- the whip, from the key ---------- */
  await enter(); await B(() => { const s = __holdthat.player; s.vel.set(0, 20, 0); }); await page.keyboard.down('KeyE'); await step(20); const fast = await B(() => __holdthat.player.vel.length()); await page.keyboard.up('KeyE'); await step(1); const w1 = await line(); await frames(page, 3);
  const chip = await B(() => { const c = document.getElementById('whipchip'); return { hidden: c.hidden, text: c.textContent }; });
  check('whip: letting go of a line faster than the whip\'s speed with a blade on you puts it on, as the sim counts it, and the chip counts it down', w1.whip && w1.whips === 1 && !w1.on && fast >= WHIP.min && !chip.hidden && /Whip\s*[01]\.\d/.test(chip.text), { fast, min: WHIP.min, w1, chip });
  const tgt = await B(() => { const b = __holdthat, me = b.player, o = b.world.soldiers.find(s => s.army !== me.army); o.dormant = false; o.shieldT = -9; o.armor = 0; o.up.set(0, 1, 0); o.fwd.set(0, 0, 1); o.q.identity(); o.ai.cmd.q = [0, 0, 0, 1]; o.ai.cmd.aim = [0, 0, 1]; o.grab = false; o.contact = null; /* (upright and facing: the blade meets the body it is drawn as) */ o.pos.copy(me.pos); o.pos.z -= 1.6; o.vel.copy(me.vel); o.ai.think = 99; b.P.dragLook = true; return o.id; });
  await page.mouse.move(400, 225); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); await step(12);
  const cut = await B(id => { const b = __holdthat, o = b.world.soldiers[id]; return { frozen: o.full || Object.values(o.fr).some(Boolean), cuts: b.pilot.stats.cuts, whip: !!b.player.whip }; }, tgt); await frames(page, 2); const chipGone = await B(() => document.getElementById('whipchip').hidden);
  check('whip: a real right click swings out of it, the cut lands and freezes, the whip is spent and the chip is gone', cut.frozen && cut.cuts === 1 && !cut.whip && chipGone, { cut, chipGone });

  /* ---------- the sounds and the tell run with nothing thrown ---------- */
  // the grab's two sounds are played here too, so e2e-grab need not play them
  await enter(); const heard = await B(() => { const A = __holdthat.Audio; A.init(); const names = ['lineFire', 'lineOff', 'ropeCut', 'snag', 'whip', 'whipLand', 'slam', 'handCatch']; for (const n of names) A[n](1, 0.2); return names.every(n => typeof A[n] === 'function'); });
  check('sound: fire, let go, a cut, a snag, the whip, landing it, the slam and the hand catching play without an error', heard);
  await B(() => { const b = __holdthat; b.setManual(false); b.toTitle(); }); await frames(page, 2);

  /* ---------- the words and the tutorial ---------- */
  await B(() => { const b = __holdthat; b.startBattle('train'); b.skipIntro(); b.setManual(true); }); await page.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 50, timeout: 30000 });
  const tut = await B(() => { const b = __holdthat, all = b.tutorial.steps; return { names: all.map(s => s.t), kick: all.find(s => s.t === 'Kick through').s, line: all.find(s => s.t === 'Fire a rope').s, two: all.find(s => s.t === 'Two ropes').s, cut: all.find(s => s.t === 'Cut a rope').s, whip: all.find(s => s.t === 'The whip').s }; });
  check('words: the kick says you leave where you look and no more of reflection, and the steps for the rope, for two, for the whip (at its speed) and for a cut name the keys and call no rope a line', !/reflect/i.test(tut.kick) && /leave where you look/.test(tut.kick) && /<kbd>Q<\/kbd>/.test(tut.line) && /<kbd>E<\/kbd>/.test(tut.line) && /<kbd>Q<\/kbd>/.test(tut.two) && /<kbd>E<\/kbd>/.test(tut.two) && tut.whip.includes(`${WHIP.min} m/s`) && /<kbd>RMB<\/kbd>/.test(tut.cut) && ![tut.line, tut.two, tut.whip, tut.cut].some(t => /\ba line\b|\blines?\b/i.test(t)), tut);
  await B(() => { const b = __holdthat; while (b.tutorial.steps[b.tutorial.step].t !== 'Fire a rope') b.tutorialNext(); const me = b.player; b.world.stars = []; b.world.cover = []; me.contact = null; me.grab = false; me.pos.set(0, 0, -30); me.vel.set(0, 0, 0); b.P.bodyQ.identity(); b.P.pitch = 0; b.step(30); me.pos.set(0, 0, -30); me.vel.set(0, 0, 0); });
  const stepIs = () => B(() => { const b = __holdthat; return b.tutorial.steps[b.tutorial.step].t; }), n0 = await stepIs();
  await step(40); const waits = await stepIs(); await page.keyboard.down('KeyE'); await step(2); await page.keyboard.up('KeyE'); await step(30); const n1 = await stepIs();
  const reset = () => B(() => { const b = __holdthat, me = b.player; me.contact = null; me.grab = false; me.lines = 2; me.pos.set(0, 0, -30); me.vel.set(0, 0, 0); });
  await reset(); await page.keyboard.down('KeyE'); await step(30); const oneOnly = await stepIs(); await page.keyboard.up('KeyE'); await step(1); await reset(); await page.keyboard.down('KeyE'); await step(1); await page.keyboard.down('KeyQ'); await step(30); await B(() => __holdthat.player.vel.set(0, 0, 0)); await page.keyboard.up('KeyQ'); await page.keyboard.up('KeyE'); await step(1); const n15 = await stepIs();
  check('tutorial: the rope step waits for a real rope and takes it, and the two-rope step wants two and takes real Q and E', n0 === 'Fire a rope' && waits === n0 && n1 === 'Two ropes' && oneOnly === 'Two ropes' && n15 === 'The whip', { n0, waits, n1, oneOnly, n15 });
  await B(() => { const b = __holdthat, me = b.player; me.contact = null; me.grab = false; me.lines = 2; me.pos.set(0, 0, -30); me.vel.set(0, 20, 0); }); await page.keyboard.down('KeyE'); await step(20); await page.keyboard.up('KeyE'); await step(30); const n2 = await stepIs();
  await B(() => { const b = __holdthat; while (b.tutorial.steps[b.tutorial.step].t !== 'Cut a rope') b.tutorialNext(); }); await reset(); await step(40); const cutWaits = await stepIs(); await reset(); await page.keyboard.down('KeyE'); await step(1); await rightClick(); await step(30); await page.keyboard.up('KeyE'); await step(1); const n3 = await stepIs();
  check('tutorial: the whip step takes a real whip, and the cut step waits for a real cut of a real rope and takes it', n2 !== 'The whip' && cutWaits === 'Cut a rope' && n3 !== 'Cut a rope', { n2, cutWaits, n3 });
  await B(() => { const b = __holdthat; b.setManual(false); b.toTitle(); }); await frames(page, 2);
  await B(() => __holdthat.openHelp('title')); const help = await B(() => document.getElementById('helpKeys').textContent), ropeCaps = await B(() => [...document.querySelectorAll('#help #helpKeys li')].find(li => /ropes, a hand each/.test(li.textContent))?.querySelectorAll('kbd').length); await B(() => __holdthat.closeHelp());
  await B(() => { __holdthat.SET.arms = 'guns'; __holdthat.openHelp('title'); }); const gunsHelp = await B(() => document.getElementById('helpKeys').textContent); await B(() => { __holdthat.closeHelp(); __holdthat.SET.arms = 'standard'; });
  await B(() => { __holdthat.SET.lines = 'off'; __holdthat.openHelp('title'); }); const offHelp = await B(() => document.getElementById('helpKeys').textContent); await B(() => { __holdthat.closeHelp(); __holdthat.SET.lines = 'on'; });
  // the key card's rows (words.js KEYCARD): the long words of the old Help (the whip, a cut, a catch) are Training's now, and the card says only what each key does
  const ROPES = /ropes, a hand each/, ROLL = /roll the view/, SETDOWN = /turn upright/, LEVEL = /twice: level your view/, BLADE = /hold to guard|throw the blade/;
  check('words: the key card has a row for the two ropes with a key for each hand, Grab with its brake and swing, and Hands, and Tuck twice for a level view, and no roll and no Turn upright; guns only keeps the ropes and drops the blade; ropes off has no rope row', ROPES.test(help) && ropeCaps === 2 && /grab · brake · swing/.test(help) && /hands free/.test(help) && BLADE.test(help) && !ROLL.test(help) && !SETDOWN.test(help) && LEVEL.test(help) && ROPES.test(gunsHelp) && !BLADE.test(gunsHelp) && !ROPES.test(offHelp) && /grab · brake · swing/.test(offHelp), { help: help.slice(0, 200), ropeCaps, gunsHelp: gunsHelp.slice(0, 200), offHelp: offHelp.slice(0, 200) });
  
  /* ---------- the City's rope ---------- */
  // from rest in the air: a rope that only holds him keeps its length, the one that reels has most of it in within a second and a half, with no other key (the City's older rope had a third of it in)
  await cityAt(page, { at: [22, -44, 138], look: [0, 0.55, -1] }); await cityRun(page, 6); await page.keyboard.down('KeyE'); const reel = (await cityRun(page, 90)).filter(l => l.rope).map(l => l.rope); await page.keyboard.up('KeyE'); const let0 = await cityRun(page, 6);
  check('rope: holding E at a tower in the City takes the rope in by itself, with no other key, and letting go ends it', reel.length > 60 && reel[reel.length - 1] < reel[0] * 0.4 && reel.every((r, i) => !i || r < reel[i - 1] + 0.05) && let0.length > 0 && let0.slice(1).every(l => !l.rope), { ticks: reel.length, from: reel[0], to: reel[reel.length - 1], after: let0.map(l => l.rope) });
  await ctx.close();
  await bladeInHand({ browser, url, check, watch });

  /* ---------- a keymap saved before the line existed ---------- */
  const oldCtx = await browser.newContext({ viewport: { width: 800, height: 450 } }); await oldCtx.addInitScript(() => { try { localStorage.setItem('hold-that.keys', JSON.stringify({ rollL: 'KeyQ', rollR: 'KeyE', push: 'Space', freeze: 'KeyF', tuck: 'ControlLeft' })); } catch { } });
  const old = await oldCtx.newPage(); watch(old); await old.goto(url); await ready(old); await wait(300);
  await old.evaluate(() => { const b = __holdthat; b.startBattle('tdm', { side: 0 }); b.skipIntro(); b.setManual(true); }); await old.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 50, timeout: 30000 }); await frames(old, 2);
  await old.evaluate(() => { const b = __holdthat, me = b.player; b.world.stars = []; b.world.cover = []; for (const s of b.world.soldiers) if (s !== me) s.dormant = true; me.pos.set(0, 0, -30); me.vel.set(0, 0, 0); me.contact = null; me.grab = false; b.step(1); me.pos.set(0, 0, -30); });
  const o0 = await view(old); await old.keyboard.down('KeyE'); await old.evaluate(() => __holdthat.step(1)); await wait(200); await frames(old, 3); const oldOn = await old.evaluate(() => !!__holdthat.player.line), o1 = await view(old); await old.keyboard.up('KeyE');
  check('keys: an old saved map with the roll on Q and E: E is a rope, and no roll comes with it', oldOn && apart(o0.up, o1.up) < 1e-6, { oldOn, up: o1.up });
  await old.evaluate(() => { const b = __holdthat; b.setManual(false); b.toTitle(); b.openSettings(); }); await frames(old, 2);
  // (F froze your own legs once; that action is gone from the saved map, and F is the action's now: Use)
  const shown = await old.evaluate(() => [...document.querySelectorAll('#settings #keymap .keybtn')].map(k => k.textContent)), short = await old.evaluate(() => [...document.querySelectorAll('#settings #keymap .keybtn')].filter(k => !k.closest('#moreKeys')).map(k => k.textContent)), onF = await old.evaluate(() => [...document.querySelectorAll('#keymap .keybtn')].filter(k => k.textContent === 'F').map(k => k.dataset.act).join()), onR = await old.evaluate(() => [...document.querySelectorAll('#settings #keymap .keybtn')].filter(k => k.textContent === 'R').map(k => k.dataset.act).join());
  check('keys: and Settings lists the twenty keys of a fight, none twice, the rest folded under them; F is Use and, once he is out, the ghost; R is Reload, the throw with the blade in hand and, once out, the replay; nothing is on the semicolon', short.length === 20 && new Set(short).size === 20 && shown.length > 40 && onF.split(',').sort().join() === 'ghost,use' && onR.split(',').sort().join() === 'reload,replay,throw' && !shown.includes(';'), { onF, onR, shown: shown.join(' ') });
  // Ctrl, Alt and the system key are the browser's (Ctrl+W closes the tab): a saved Tuck on Ctrl loads as C, and Settings refuses Ctrl with a word and goes on listening for a key it can take
  const tuckBtn = '#settings #keymap .keybtn[data-act="tuck"]', keyState = () => old.evaluate(() => ({ tuck: document.querySelector('#settings #keymap .keybtn[data-act="tuck"]').textContent, note: document.querySelector('#settings #keyNote').hidden ? '' : document.querySelector('#settings #keyNote').textContent }));
  const kLoaded = await keyState(); await old.evaluate(() => { __holdthat.showTab('keys'); }); await old.click(tuckBtn); await old.keyboard.press('ControlLeft'); const noCtrl = await keyState(); await old.keyboard.press('KeyK'); const kTaken = await keyState();
  check('keys: Tuck saved on Ctrl loads on C, Settings refuses Ctrl with a word and keeps listening, and the next key is taken', kLoaded.tuck === 'C' && noCtrl.tuck === 'Press a key…' && /Ctrl\+W closes the tab/.test(noCtrl.note) && kTaken.tuck === 'K' && !kTaken.note, { kLoaded, noCtrl, kTaken });
  await oldCtx.close();

  /* ---------- a keymap saved before the weapons took the numbers and Tab (no hold-that.keysV beside it): the map was on Tab, and this player had put Tuck on F, Follow on 1 and Hold on 5 ---------- */
  {
  const v1Ctx = await browser.newContext({ viewport: { width: 800, height: 450 } }); await v1Ctx.addInitScript(() => { try { localStorage.setItem('hold-that.keys', JSON.stringify({ map: 'Tab', tuck: 'KeyF', follow: 'Digit1', hold: 'Digit5' })); } catch { } });
  const v1 = await v1Ctx.newPage(); watch(v1); await v1.goto(url); await ready(v1); await wait(300);
  await v1.evaluate(() => { const b = __holdthat; b.openSettings(); b.showTab('keys'); }); await frames(v1, 2);
  const moved = await v1.evaluate(() => { const k = Object.fromEntries([...document.querySelectorAll('#settings #keymap .keybtn')].map(e => [e.dataset.act, e.textContent])), all = Object.entries(k).filter(([id, t]) => t.length < 3 && !['ghost', 'replay', 'throw', 'inspect', 'film', 'lay', 'detonate'].includes(id)).map(([, t]) => t); return { n: Object.keys(k).length, twice: all.filter((c, i) => all.indexOf(c) !== i), map: k.map, last: k.last, tuck: k.tuck, follow: k.follow, hold: k.hold, use: k.use, slot1: k.slot1, squad1: k.squad1 }; });
  // and Tab, a real press, is the last weapon's: with every weapon carried it puts another one in the hand, and the tactical map stays as it was
  await v1.evaluate(() => { const b = __holdthat; b.closeSettings(); b.startBattle('tdm', { side: 0, arms: 'all' }); b.skipIntro(); b.setManual(true); }); await v1.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 50, timeout: 30000 }); await frames(v1, 2);
  const tab0 = await v1.evaluate(() => { __holdthat.step(2); return __holdthat.player.hand; }); await v1.keyboard.press('Tab'); const tab1 = await v1.evaluate(() => { __holdthat.step(2); return __holdthat.player.hand; });
  check('keys: a map saved before the weapons had the numbers migrates: the map leaves Tab for no key, Tab is the last weapon and draws one, the keys the player chose (F, 1, 5) stay his, the new actions they are in the way of take free keys, and no key of a fight has two actions',
    moved.n > 40 && moved.twice.length === 0 && moved.map.length > 2 && moved.last === 'Tab' && moved.tuck === 'F' && moved.follow === '1' && moved.hold === '5' && !['F', '1', '5'].includes(moved.use) && !['F', '1', '5'].includes(moved.slot1) && !['F', '1', '5'].includes(moved.squad1) && tab0 === 'gun' && tab1 !== 'gun', { moved, tab0, tab1 });
  await v1.evaluate(() => { const b = __holdthat; b.setManual(false); b.toTitle(); }); await v1Ctx.close();
  }

  /* ---------- online: a real room on the real server, and the other browser sees it ---------- */
  const { A, G, pa, pb } = await openDuel({ browser, url, watch, viewport: { width: 400, height: 225 }, label: 'line checks' });
  await wait(800);
  // The sweep goes all the way round and up and down in steps that do not repeat, and settles for nearer when nothing far is in reach: the reels leave the body wherever they leave it, and from some
  // of those places six headings and three pitches found nothing, and every check after that failed with it
  // on the wall by the gate: turn until the crosshair lights on something far enough, and out in the room rather than along the wall you are on, that the rope is still out when a slow page looks, as a person would
  const seek = (least = 24, dead = false) => pa.evaluate(([least, dead]) => { const b = __holdthat, T = b.THREE, s = b.player, x = new T.Vector3(1, 0, 0), q = new T.Quaternion(); for (const far of [least, least * 0.7, least * 0.45]) for (let i = 0; i < 400; i++) { q.copy(b.P.bodyQ).multiply(new T.Quaternion().setFromAxisAngle(x, b.P.pitch)); s.aim.set(0, 0, -1).applyQuaternion(q); const a = b.pickAnchor(s, b.world), c = s.contact; if (a && !a.body && a.dist >= far && (!c || s.aim.dot(c.n) > 0.3) && (!dead || !a.star || a.at.clone().sub(s.pos).normalize().dot(s.aim) > 0.999)) return true; b.look(23, ((i * 5) % 9 - 4) * 9); } return false; }, [least, dead]);
  check('online: the crosshair works on the mirror', await seek() && await pa.waitForFunction(() => !!__holdthat.P.lineAim, null, { polling: 50, timeout: 5000 }).then(() => true, () => false));
  const aId = await pa.evaluate(() => __holdthat.player.id);
  // a recorder on the soldier itself, in both browsers: every time a rope is put on a hand or taken off, what the hands hold is noted then and there. Not a timer:
  // on a slow page one frame outlasts a snapshot, and a timer looks after the server has answered, when the press's own rope has already become the server's
  for (const pg of [pa, pb]) await pg.evaluate(id => {
    const s = __holdthat.world.soldiers[id], v = { line: s.line, line2: s.line2 }; window.__had = new Map(); window.__seq = []; window.__first = null;
    // the server's answer to a press settles the rope where it is, with nothing put on a hand: so a predicted rope says when its prediction is taken off it, and where it was then
    const answered = l => { if (!l || l.pred == null || l.__spy) return; let p = l.pred; l.__spy = true; Object.defineProperty(l, 'pred', { get: () => p, set: x => { p = x; if (x == null && !window.__srv) window.__srv = l.at.toArray(); }, enumerable: true, configurable: true }); };
    const note = () => { answered(v.line); answered(v.line2); if (v.line && v.line === v.line2) return; const r = [v.line, v.line2].filter(Boolean).map(l => ({ side: l.side, pred: l.pred != null, at: l.at.toArray() })).sort((a, b) => a.side - b.side), k = r.map(l => l.side).join(); if (!window.__had.has(k)) window.__had.set(k, r); window.__seq.push(k); if (r.length && !window.__first) window.__first = r[0]; if (r.length === 1 && !r[0].pred && !window.__srv) window.__srv = r[0].at; };
    for (const k of ['line', 'line2']) Object.defineProperty(s, k, { get: () => v[k], set: x => { v[k] = x; note(); }, enumerable: true, configurable: true });
  }, aId);
  // and how far the view's up has moved while a rope is out and the body is in flight, frame by frame in the page. Not a look some time later: on a slow page that is after the reel has landed the body on the wall, which is another matter.
  // Two frames first: the sweep before it turns the look in one go, and until that is drawn the camera is still where it was, so on a slow page the sweep's own turn was read as a roll
  const spyOn = async () => { await pa.bringToFront(); await frames(pa, 2); await pa.evaluate(() => { window.__first = null; window.__srv = null; const b = __holdthat, T = b.THREE, up = () => new T.Vector3(0, 1, 0).applyQuaternion(b.camera.quaternion), u0 = up(); window.__roll = { most: 0, frames: 0 }; let flew = false, done = false;
    const f = () => { const s = b.player; if (done || !s) return; if (s.line) { if (!s.contact) flew = true; if (flew && s.contact) { done = true; return; } window.__roll.most = Math.max(window.__roll.most, up().distanceTo(u0)); window.__roll.frames++; } else if (window.__roll.frames) { done = true; return; } requestAnimationFrame(f); }; requestAnimationFrame(f); }); };
  // and everything the feed has said, as it says it: a line is on the screen for five seconds, and on a slow page the waits before a look at it can take that long
  await pa.evaluate(() => { window.__said = ''; new MutationObserver(l => { for (const m of l) for (const n of m.addedNodes) window.__said += n.textContent + '\n'; }).observe(document.getElementById('feed'), { childList: true }); });
  const fed = (re, ms = 6000) => pa.waitForFunction(src => new RegExp(src).test(window.__said), re.source, { polling: 30, timeout: ms }).then(() => true, () => false);
  const seen = (pg, want, ms = 4000) => pg.waitForFunction(([id, want]) => !!__holdthat.world.soldiers[id].line === want, [aId, want], { polling: 30, timeout: ms }).then(() => true, () => false);
  const ready1 = () => pa.waitForFunction(() => { const s = __holdthat.player; return s.lines >= 1 && !s.line && (s.vel.length() < 1 || !s.contact); }, null, { polling: 100, timeout: 12000 }).then(() => true, () => false);
  const refill = () => pa.waitForFunction(() => { const s = __holdthat.player; return s.lines >= 2 && !s.line && s.vel.length() < 1; }, null, { polling: 100, timeout: 25000 }).then(() => true, () => false);
  const forget = pg => pg.evaluate(() => { window.__had.clear(); window.__seq.length = 0; });
  // what a failed check shows of the pilot: most of these fail because the body was not where the check took it to be
  const body = () => pa.evaluate(() => { const b = __holdthat, s = b.player; return s ? { mode: b.state.mode, paused: !!b.state.paused, lines: s.lines, line: !!s.line, v: +s.vel.length().toFixed(1), contact: !!s.contact, grab: !!s.grab, full: !!s.full, fr: Object.keys(s.fr).filter(k => s.fr[k]).join(), dormant: !!s.dormant, time: +b.world.time.toFixed(0), over: !!b.world.result } : { mode: b.state.mode, player: null }; }).catch(e => String(e).slice(0, 80));
  const handsAre = (pg, want, ms = 4000) => pg.waitForFunction(k => window.__had.has(k), want.join(), { polling: 30, timeout: ms }).then(() => true, () => false);
  const hadHands = (pg, want) => pg.evaluate(k => window.__had.get(k) || [], want.join());
  // the first press, and as everywhere here: a press the server refuses, because the two worlds differ by a moment, is tried again as a person would
  let predicted = null, thereSaw = false;
  for (let i = 0; i < 4 && !thereSaw; i++) {
    if (i) { await pa.keyboard.up('KeyE'); await frames(pa, 3); await pa.evaluate(() => __holdthat.look(90, 0)); await ready1(); await seek(); }
    await forget(pb); await spyOn(); await pa.keyboard.down('KeyE');
    predicted = await pa.waitForFunction(() => window.__first, null, { polling: 50, timeout: 8000 }).then(h => h.jsonValue(), () => null); thereSaw = await handsAre(pb, [1], 4000);
  }
  const there = ((await hadHands(pb, [1]))[0] || {}).at, here = await pa.waitForFunction(() => window.__srv, null, { polling: 30, timeout: 3000 }).then(h => h.jsonValue(), () => null);
  check('online: the press draws your own line before the server answers, the other browser sees it through the server, and both browsers have the server\'s anchor', !!(predicted && predicted.pred) && thereSaw && there && here && apart(there, here) < 0.01, { predicted, thereSaw, there, here });
  await wait(300); const roll = await pa.evaluate(() => window.__roll); check('online: the view does not roll while your own rope is out', roll.frames > 0 && roll.most < 1e-6, roll);
  await pa.keyboard.up('KeyE'); const gone1 = await pa.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(!__holdthat.player.line))))), goneThere = await seen(pb, false);
  await wait(150); const staysGone = await pa.evaluate(() => !__holdthat.player.line);
  check('online: keyup takes your own line down at once, the other browser sees it go, and it does not come back from a snapshot in the post', gone1 && goneThere && staysGone, { gone1, goneThere, staysGone });
  await pa.evaluate(() => { __holdthat.look(0, 0); });
  // a press the server refuses is a press into nothing: the two worlds differ by a moment, and a person would try again
  const fire = async (least = 24, dead = false) => { for (let i = 0; i < 6; i++) { if (!(await ready1() && await seek(least, dead))) continue; await forget(pb); await pa.keyboard.down('KeyE'); if (await handsAre(pb, [1], 2500)) return true; await pa.keyboard.up('KeyE'); await frames(pa, 3); await pa.evaluate(() => __holdthat.look(90, 0)); } return false; };
  // a pause with the key down: the server has to hear of it, though no commands go behind a menu
  const pre = await fire(); await pa.keyboard.press('Escape'); const let1 = await seen(pb, false, 2500); await pa.keyboard.up('KeyE');
  check('online: a pause with a line out lets it go on the server', pre && let1 && await pa.evaluate(() => __holdthat.state.mode === 'pause'), { pre, let1 });
  await pa.evaluate(() => { __holdthat.P.dragLook = true; }); await pa.click('#resumeBtn'); await pa.waitForFunction(() => __holdthat.state.mode === 'play' && !__holdthat.state.paused, null, { polling: 50, timeout: 4000 });
  // both hands, hand by hand: each press draws at once, each let-go at once, the other hand's rope stays, and the other browser sees all of it.
  // A rope lives three and a half seconds, so nothing is read between the presses and the lift that can be read after: the recorders keep what each browser's hands held and in what order.
  // And a press the server refuses is tried again, as with one rope
  let q1 = false, firstFrame = false, two2 = false, tries2 = 0, state2 = null;
  for (; tries2 < 4 && !(q1 && firstFrame && two2); tries2++) {
    if (tries2) { await pa.keyboard.up('KeyQ'); await pa.keyboard.up('KeyE'); await frames(pa, 3); await pa.evaluate(() => __holdthat.look(90, 0)); }
    const full2 = await refill(), aim2 = await seek(); state2 = { full2, aim2, before: await body() }; await forget(pa); await forget(pb); await pa.keyboard.down('KeyQ'); q1 = await handsAre(pa, [-1], 1500);
    await pa.evaluate(() => { const b = __holdthat, T = b.THREE, s = b.player, x = new T.Vector3(1, 0, 0), q = new T.Quaternion(), first = s.line ? s.line.at : null; for (let i = 0; i < 120; i++) { b.look(40, 0); q.copy(b.P.bodyQ).multiply(new T.Quaternion().setFromAxisAngle(x, b.P.pitch)); s.aim.set(0, 0, -1).applyQuaternion(q); const a = b.pickAnchor(s, b.world); if (a && !a.body && a.dist >= 8 && (!first || a.at.distanceTo(first) > 2)) return; } }); await pa.keyboard.down('KeyE');
    firstFrame = await handsAre(pa, [-1, 1], 3000); two2 = firstFrame && await handsAre(pb, [-1, 1], 3000);
    if (two2) { const h = await hadHands(pb, [-1, 1]); two2 = h.length === 2 && apart(h[0].at, h[1].at) > 0.3; } // one anchor for both: the turn between the presses had not reached the server
  }
  await pa.keyboard.up('KeyQ'); const afterQ = await handsAre(pa, [1], 3000), thereQ = await handsAre(pb, [1]);
  const mine2 = await hadHands(pa, [-1, 1]), hB = await hadHands(pb, [-1, 1]); await wait(250); const seq = await pa.evaluate(() => window.__seq.slice()), after = seq.slice(seq.lastIndexOf('1') + 1);
  check('online: Q then E draws the second rope beside the first and the first stays, lifting Q takes its rope down at once and E\'s stays, and no snapshot in the post brings it back', q1 && firstFrame && mine2.length === 2 && afterQ && seq.includes('1') && !after.includes('-1,1') && !after.includes('-1'), q1 && firstFrame ? { mine2, afterQ, seq } : { tries2, ...state2, q1, firstFrame, mine2, afterQ, seq, now: await body() });
  await pa.keyboard.up('KeyE'); const lastThere = await handsAre(pb, []) || await seen(pb, false);
  check('online: the other browser has two ropes through the server, each with its hand, on different anchors, sees just Q\'s go, and then E\'s', two2 && hB.length === 2 && apart(hB[0].at, hB[1].at) > 0.3 && thereQ && lastThere, { tries2, hB, thereQ, lastThere });
  // what the server says happened, as it arrives with a snapshot
  await pa.evaluate(() => { const w = __holdthat.world; let ev = w.events; window.__ev = []; const tap = a => { const push = a.push; a.push = function (...x) { for (const e of x) window.__ev.push({ type: e.type, id: e.id, by: e.by }); return push.apply(this, x); }; return a; }; tap(ev); Object.defineProperty(w, 'events', { get: () => ev, set: a => { ev = tap(a); }, configurable: true }); });
  const told = (pg, type, ms = 3000) => pg.waitForFunction(type => window.__ev.some(e => e.type === type), type, { polling: 30, timeout: ms }).then(() => true, () => false);
  // a press, and the server's own rope for it back on this page, which is in front and quick to ask. The other browser is behind it and slow, and the reel does not wait: what it saw is read from its recorder afterwards
  const fireHere = async (least = 24, dead = false) => { for (let i = 0; i < 6; i++) { if (!(await ready1() && await seek(least, dead))) continue; await forget(pb); await pa.keyboard.down('KeyE'); if (await pa.waitForFunction(() => { const l = __holdthat.player.line; return !!l && l.pred == null; }, null, { polling: 20, timeout: 2500 }).then(() => true, () => false)) return true; await pa.keyboard.up('KeyE'); await frames(pa, 3); await pa.evaluate(() => __holdthat.look(90, 0)); } return false; };
  // a real cut through the real server, seen from the other browser. The rope has to be out still when the click lands: on a slow page the reel can be done first, the rope goes by itself, and nothing was there to cut. Then again, as a person would
  // The right button cuts only while another weapon is in the hand, and the cut leaves the blade there: from then on the button is the guard. So a try after one whose cut came too late, or found the rope
  // already reeled in, cut nothing however long it waited. Each try starts with the gun back in hand, by the real swap key. And the cut is a press that waits for this page's next frame and an answer that waits
  // for the one after: it is waited for until it comes or the rope is gone without it, not for a time
  let cutOn = false, cutSrv = false, cutSeen = false, cutGone = false, cutHere = false, cutFeed = false, cutStays = false; const cutTries = [];
  const handIs = () => pa.evaluate(() => __holdthat.player.hand), gunBack = async () => { for (let k = 0; k < 3 && await handIs() === 'blade'; k++) { await pa.keyboard.press('Tab'); await pa.waitForFunction(() => __holdthat.player.hand !== 'blade', null, { polling: 30, timeout: 10000 }).catch(() => { }); } return handIs(); };
  for (let i = 0; i < 4 && !cutSrv; i++) {
    await pa.evaluate(() => { __holdthat.P.dragLook = true; window.__ev.length = 0; window.__said = ''; }); await pa.mouse.move(200, 112); const hand = await gunBack();
    cutOn = await fireHere(); await pa.mouse.down({ button: 'right' }); await pa.mouse.up({ button: 'right' });
    await pa.waitForFunction(() => window.__ev.some(e => e.type === 'ropecut') || !__holdthat.player.line, null, { polling: 30, timeout: 20000 }).catch(() => { }); cutSrv = cutOn && await told(pa, 'ropecut', 500); cutTries.push({ hand, cutOn, cutSrv });
    if (cutSrv) { cutSeen = await handsAre(pb, [1], 10000); cutGone = await seen(pb, false, 10000); cutHere = await seen(pa, false, 10000); cutFeed = await fed(/You cut your own rope/); await wait(200); cutStays = await pa.evaluate(() => !__holdthat.player.line); }
    await pa.keyboard.up('KeyE');
  }
  check('online: a real right click along your rope cuts it on the server, the other browser saw it out and sees it go, and it goes from your own, stays gone with the key still down, and the feed says so', cutOn && cutSrv && cutSeen && cutGone && cutHere && cutStays && cutFeed, cutOn && cutSrv ? { cutOn, cutSrv, cutSeen, cutGone, cutHere, cutStays, cutFeed, cutTries } : { cutOn, cutSrv, cutTries, now: await body() });
  // Not asked here: a real throw down your own rope catching on it, online. The blade has to pass within 0.7 m of the rope, thrown along where this page thinks the rope lies, and a page behind the
  // server by a frame or two throws wide of where the server has it: it caught on a fast machine and missed on a slow one, with the throw in time by the server's own clock. The catch is in
  // test/line.test.mjs, and a blade on a rope reaching a mirror in test/net.test.mjs
  await A.c.close(); await G.c.close();
}

// the sword others see is the one the rules sweep, in either hand: real buttons, the blade read back off the picture (drawnBlade) and off the rules (bladePose, and heldSword in a guard) in every frame
async function bladeInHand({ browser, url, check, watch }) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } }), page = await ctx.newPage(); watch(page); await page.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new Error('refused here')); }; });
  await page.goto(url); await ready(page); await page.mouse.move(400, 225); const run = async n => { for (let i = 0; i < n; i++) { await page.evaluate(() => __holdthat.step(1)); await frames(page, 1); } };
  for (const lefty of [0, 1]) {
    await page.evaluate(lefty => { const h = __holdthat; h.SET.lefty = lefty; h.sandbox.load({ id: 'hand', title: 'hand', group: 'x', world: { battle: 'duel', map: 'steel', arms: 'all', crouch: true, freeHands: true, handgun: true, seats: [0], sandbox: true }, tick: 60, ops: { 60: [{ op: 'set', id: 0, at: [0, 14, 0] }, { op: 'set', id: 1, at: [0, 14, -40], face: [0, 0, 1], puppet: true }] }, setup: null }); h.setManual(true); h.P.dragLook = true; h.P.bodyQ.identity(); h.P.pitch = 0; h.drawSlot(2); }, lefty); await run(30);
    await page.evaluate(() => { const h = __holdthat, s = h.player, V = h.THREE.Vector3, L = h.sim.swordOf(h.world), from = new V(), dir = new V(), off = new V(), M = window.__hand = { cut: [0, 0], stab: [0, 0], guard: [0, 0], side: null }; h.freecam([s.pos.x - 1.6, s.pos.y + 0.5, s.pos.z - 2.6], s.pos.toArray(), [0, 1, 0]);
      const note = (k, d) => { M[k][0]++; M[k][1] = Math.max(M[k][1], +d.toFixed(3)); };
      h.onDraw(() => { const d = h.drawnBlade(s.id); if (!d) return; off.copy(s.rpos || s.pos).sub(s.pos); d.tip.sub(off); d.from.sub(off); if (s.arc) { const q = s.arc.out && h.sim.bladePose(s, L); if (q) note(s.arc.stab ? 'stab' : 'cut', d.tip.distanceTo(q.tip)); }
        else if (s.guard && h.world.tick - M.up > 25 && h.sim.heldSword(s, from, dir)) { M.side = s.guardG.slice(); from.addScaledVector(dir, d.tip.clone().sub(from).dot(dir)); note('guard', Math.max(d.tip.distanceTo(from), d.tip.sub(d.from).normalize().distanceTo(dir))); } }); M.up = h.world.tick; });
    await page.mouse.down({ button: 'right' }); await run(40); await page.keyboard.down('KeyW'); await run(2); await page.mouse.down(); await run(2); await page.mouse.up(); await page.keyboard.up('KeyW'); await run(8); await page.mouse.up({ button: 'right' }); await run(60); await page.mouse.down(); await run(2); await page.mouse.up(); await run(50);
    const m = await page.evaluate(() => { const h = __holdthat; h.onDraw(null); h.freecam(null); return { ...window.__hand, lefty: h.player.lefty }; });
    check(`hand: a ${lefty ? 'left' : 'right'}-hander's sword is drawn where the rules have it through a cut, a stab and a guard, and a guard with no flick faces his sword's side`, m.lefty === !!lefty && ['cut', 'stab', 'guard'].every(k => m[k][0] > 3 && m[k][1] < (k === 'guard' ? 0.15 : 0.05)) && /* (a held guard sways with him, up to 0.12 m in either hand) */ m.side[0] === (lefty ? -1 : 1), m);
  }
  await ctx.close();
}

module.exports = { lineChecks };

if (require.main === module) require('./e2e-lib.cjs').run('line', lineChecks, { quality: 0 });
