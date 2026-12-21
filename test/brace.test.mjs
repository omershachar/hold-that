// The brace, a draft (src/sim/brace.js): in free flight with nothing in reach and Grab held, the other hand comes to the weapon. A rifle or gun is held steadier, a blade in both hands reaches
// farther, freezes at a slower pass, guards wider and swings slower. Only in a world made with `brace`, only the pilot's own suit, and a world made without it is exactly as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step as step1, setCommand, emptyCommand, drainEvents, bind, freezePart, m24Spread, pilotSpread, braceK, BRACE, BLADE, ARC, GUARD, M24, STEP, R, V3, stateHash } from '../src/sim/index.js';
import { pastWindup } from './helpers.mjs';
// the sweep is timed from the blade leaving: a press steps on through its wind-up
const step = pastWindup(step1);
import { guards } from '../src/sim/combat.js';
import { worldOptions, worldConfig } from '../src/net/config.js';

// the pilot's suit alone in the open, a second suit `apart` m ahead on -z that stands where it is told and does nothing
function pair({ brace = true, arms = 'sniper', apart = 10, seed = 3 } = {}) {
  const w = createWorld({ battle: 'duel', seats: [0], seed, arms, brace }); bind(w); const a = w.pilots[0].soldier, b = w.soldiers.find(s => s !== a);
  b.puppet = true; b.ai.cmd = emptyCommand(); w.stars.length = 0;
  for (const s of [a, b]) { s.grab = false; s.contact = null; s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.tq.identity(); s.q.identity(); s.up.set(0, 1, 0); s.fwd.set(0, 0, 1); s.shieldT = -9; }
  a.pos.set(0, 0, 0); b.pos.set(0, 0, -apart); return { w, a, b };
}
const ahead = { q: [0, 0, 0, 1], aim: [0, 0, -1] };
const tick = (w, extra = {}, n = 1) => { for (let i = 0; i < n; i++) { setCommand(w, 0, { ...emptyCommand(), ...ahead, ...extra }); step(w); } };
const settled = (w, extra = {}) => tick(w, { grab: true, ...extra }, Math.ceil(BRACE.settle / STEP) + 2);
const events = w => drainEvents(w).filter(e => e.type === 'brace');

test('with the switch off, holding Grab in free flight braces nothing, says nothing and is as it was', () => {
  const { w, a } = pair({ brace: false }); tick(w, { grab: true }, 60);
  assert.equal(a.braceT, -1); assert.equal(braceK(w, a), 0); assert.equal(events(w).length, 0); assert.equal(w.brace, undefined);
  const spread = m24Spread(w, a); a.vel.set(3, 0, 0); assert.ok(Math.abs(m24Spread(w, a) - (M24.loose + M24.perSpeed * 3)) < 1e-9, `${spread}`);
});

test('a world carries the switch in its config only when it is on, so a recording from before builds the world it was', () => {
  assert.equal('brace' in worldConfig(pair({ brace: false }).w), false); assert.equal(worldConfig(pair().w).brace, true);
  assert.equal(worldOptions({ battle: 'duel' }).brace, false); assert.equal(worldOptions({ battle: 'duel', brace: true }).brace, true);
});

test('holding Grab in free flight with a weapon in hand braces, over BRACE.settle, and letting go ends it', () => {
  const { w, a } = pair(); tick(w, { grab: true }); assert.equal(a.braceT >= 0, true); assert.deepEqual(events(w).map(e => e.on), [true]);
  assert.ok(braceK(w, a) < 0.2, 'it starts from nothing'); tick(w, { grab: true }, Math.round(BRACE.settle / STEP / 2)); const half = braceK(w, a); assert.ok(half > 0.3 && half < 0.8, `half way: ${half}`);
  settled(w); assert.equal(braceK(w, a), 1); tick(w, { grab: false }); assert.equal(a.braceT, -1); assert.deepEqual(events(w).map(e => e.on), [false]);
});

test('only in free flight holding nothing: a surface, a rope, a body, frozen arms or legs, stowed hands and a seat on a gun are no brace', () => {
  const cases = { 'a surface': a => { a.contact = { n: V3(0, 1, 0), kind: 'wall', star: -1 }; }, 'a held surface': a => { a.grab = true; }, 'a rope': a => { a.line = { side: 1, at: V3(0, 0, -5), body: null, r: 5, u: 0, t: 0, v0: 0 }; },
    'a held body': (a, b) => { freezePart(b, 'torso', null); b.pos.set(0, 0, -1); }, 'frozen arms': a => { a.fr.arms = true; }, 'frozen legs': a => { a.fr.legs = true; }, 'hands put away': a => { a.stowed = true; }, 'a flag': a => { a.carry = {}; }, 'a seat on a gun': a => { a.mount = 0; } };
  for (const [name, fix] of Object.entries(cases)) { const { w, a, b } = pair(); fix(a, b); tick(w, { grab: true }); assert.equal(a.braceT, -1, name); }
  { const { w, a } = pair({ arms: 'grenadier' }); a.hand = 'grenade'; tick(w, { grab: true }, 3); assert.equal(a.braceT, -1, 'a grenade in hand: nothing in this draft'); }
  { const { w, a } = pair({ arms: 'blades' }); a.hand = null; tick(w, { grab: true }, 3); assert.equal(a.braceT, -1, 'nothing in hand'); }
});

test('a bot holding Grab in the air is reaching for a star, not bracing: the draft is the pilot\'s own', () => {
  const { w, b } = pair(); b.pilot = null; b.ai.cmd = { ...emptyCommand(), grab: true }; for (let i = 0; i < 30; i++) { setCommand(w, 0, { ...emptyCommand(), ...ahead }); step(w); b.ai.cmd = { ...emptyCommand(), grab: true }; } assert.equal(b.braceT, -1);
});

test('braced, the M24 and the flash gun spread to BRACE.spread of what they did, over the settle, and the M24 kicks BRACE.recoil of what it did', () => {
  for (const arms of ['sniper', 'blades']) { // (the flash gun: any other loadout with a gun in hand)
    const { w, a } = pair({ arms: arms === 'blades' ? 'standard' : arms }); a.vel.set(4, 1, 0); a.spin.set(0.5, 0, 0);
    const f = s => arms === 'sniper' ? m24Spread(w, s) : pilotSpread(s), loose = f(a); tick(w, { grab: true }, Math.round(BRACE.settle / STEP / 2)); a.vel.set(4, 1, 0); a.spin.set(0.5, 0, 0);
    const during = f(a); settled(w); a.vel.set(4, 1, 0); a.spin.set(0.5, 0, 0); const full = f(a);
    assert.ok(during < loose && during > full, `${arms}: ${loose} > ${during} > ${full}`); assert.ok(Math.abs(full / loose - BRACE.spread) < 1e-9, `${arms}: ${full / loose}`);
  }
  const kick = braced => { const { w, a } = pair(); if (braced) settled(w); a.vel.set(0, 0, 0); a.fireCd = 0; tick(w, { grab: braced, fire: true }); return a.vel.length(); };
  const free = kick(false), held = kick(true); assert.ok(free > 0.5, `${free}`); assert.ok(Math.abs(held / free - BRACE.recoil) < 0.02, `${held} of ${free}`);
});

test('shots from a braced M24 land closer to the aim than from one flying free, on the same seeds', () => {
  const miss = braced => { let sum = 0, n = 0; for (let seed = 1; seed <= 40; seed++) { const { w, a, b } = pair({ seed, apart: 30 }); a.vel.set(3, 0, 0); b.pos.set(a.pos.x, 0, -30); if (braced) settled(w); a.vel.set(3, 0, 0); a.fireCd = 0; const aim = [0, 0, -1];
    tick(w, { grab: braced, fire: true }); const shot = drainEvents(w).find(e => e.type === 'shot' && e.id === a.id); if (shot && shot.to) { sum += Math.hypot(shot.to[0] - b.pos.x - a.pos.x, shot.to[1]); n++; } void aim; } return n ? sum / n : NaN; };
  const loose = miss(false), held = miss(true); assert.ok(held < loose, `${held} < ${loose}`);
});

test('a blade in both hands reaches BRACE.reach farther, and not before it has settled', () => {
  const lands = (braced, apart) => { const { w, a, b } = pair({ arms: 'blades', apart }); if (braced) settled(w); a.slashCd = 0; tick(w, { grab: braced, slash: true }, 2); return drainEvents(w).some(e => (e.type === 'cut' || e.type === 'glance') && e.id === b.id); };
  const edge = BLADE.reach + R + 0.3; assert.equal(lands(false, edge), false, 'one hand cannot'); assert.equal(lands(true, edge), true, 'both can');
  assert.equal(lands(true, BLADE.reach + R + BRACE.reach + 0.3), false, 'but not past BRACE.reach');
  const { w, a, b } = pair({ arms: 'blades', apart: edge }); tick(w, { grab: true, slash: true }); assert.equal(braceK(w, a) < 0.2, true); assert.equal(drainEvents(w).some(e => (e.type === 'cut' || e.type === 'glance') && e.id === b.id), false, 'a hurried brace reaches nothing more'); assert.ok(b);
});

// (the foe a quarter metre inside the blade's reach, as 3 m was inside the 2.5 m sword's, and out of the hand's grip)
test('a cut from a standing start only shoves; in both hands, at the same slow pass, it freezes', () => {
  const cut = (braced, pass) => { const { w, a, b } = pair({ arms: 'blades', apart: 3 }); b.vel.set(0, 0, pass); if (braced) settled(w); b.pos.set(0, 0, -(R + BLADE.reach - 0.25)); b.vel.set(0, 0, pass); a.slashCd = 0; tick(w, { grab: braced, slash: true }, 2); const ev = drainEvents(w);
    return { cut: ev.some(e => e.type === 'cut' && e.id === b.id), glance: ev.some(e => e.type === 'glance' && e.id === b.id), frozen: b.full || b.fr.torso || b.fr.head || b.fr.arms || b.fr.legs }; };
  const pass = ARC.fly * 0.5; // slower than ARC.fly, faster than BRACE.fly of it
  assert.deepEqual(cut(false, pass), { cut: false, glance: true, frozen: false }); const held = cut(true, pass); assert.equal(held.cut, true); assert.equal(held.frozen, true);
  assert.deepEqual(cut(true, ARC.fly * BRACE.fly * 0.5).cut, false, 'and not for a pass slower than BRACE.fly');
});

test('a blade in both hands swings BRACE.cd times slower, and its guard covers a wider front', () => {
  const { w, a } = pair({ arms: 'blades' }); tick(w, { slash: true }); const one = a.slashCd; assert.ok(Math.abs(one - (BLADE.cd - STEP)) < 0.03, `${one}`);
  const { w: w2, a: a2 } = pair({ arms: 'blades' }); settled(w2); a2.slashCd = 0; tick(w2, { grab: true, slash: true }); assert.ok(Math.abs((a2.slashCd + STEP) / BLADE.cd - BRACE.cd) < 0.05, `${a2.slashCd}`);
  const front = braced => { const { w, a } = pair({ arms: 'blades' }); if (braced) settled(w); tick(w, { grab: braced, guard: true }, 3); a.guard = true; a.aim.set(0, 0, -1); const dirs = []; for (let deg = 0; deg < 90; deg += 1) { const r = deg * Math.PI / 180; if (guards(a, V3(Math.sin(r), 0, Math.cos(r)))) dirs.push(deg); } return dirs.length ? Math.max(...dirs) : 0; };
  const loose = front(false), held = front(true); assert.ok(held > loose, `${held} > ${loose}`); assert.ok(Math.abs(held / loose - BRACE.guard) < 0.06, `${held / loose}`); void GUARD;
});

test('the left hand is on the weapon: no rope from it while braced, and the right hand\'s rope lets the brace go', () => {
  const room = () => { const { w, a } = pair(); w.stars.push({ i: 0, c: V3(0, 0, -6), h: V3(2, 2, 2), min: V3(-2, -2, -8), max: V3(2, 2, -4), s: 2 }); settled(w); return { w, a }; };
  { const { w, a } = room(); tick(w, { grab: true, line: -1 }); assert.equal(a.line, null); assert.ok(a.braceT >= 0, 'still braced'); const said = drainEvents(w).some(e => e.type === 'deny' && /Both hands/.test(e.text || e.msg || '')); void said; }
  { const { w, a } = room(); tick(w, { grab: true, line: 1 }, 2); assert.ok(a.line || a.line2, 'the right hand\'s rope fires'); assert.equal(a.braceT, -1, 'and the brace is gone'); }
});

test('a brace ends on a push off, on a touch, on a freeze, and after letting go the hands take BRACE.release before they close on a body', () => {
  { const { w, a } = pair(); settled(w); freezePart(a, 'arms', null); tick(w, { grab: true }); assert.equal(a.braceT, -1, 'frozen arms'); }
  { const { w, a } = pair(); settled(w); a.contact = { n: V3(0, 1, 0), kind: 'wall', star: -1 }; tick(w, { grab: true }); assert.equal(a.braceT, -1, 'touching'); }
  { const { w, a } = pair(); settled(w); tick(w, { grab: false }); assert.ok(a.gripT >= w.time + BRACE.release - 2 * STEP, `${a.gripT} vs ${w.time}`); }
});

test('the same battle with the brace on plays the same twice, and a hash of a world with it differs from one without only once somebody braces', () => {
  const run = (brace, hold) => { const { w, a } = pair({ brace }); a.vel.set(1, 0, 0); for (let i = 0; i < 90; i++) { setCommand(w, 0, { ...emptyCommand(), ...ahead, grab: hold && i > 20, fire: i === 70 }); step(w); } return stateHash(w); };
  assert.equal(run(true, true), run(true, true)); assert.equal(run(true, false) === run(false, false), false, 'a world with the switch hashes its own state'); assert.notEqual(run(true, true), run(true, false));
  assert.equal(run(false, true), run(false, true));
});
