// What you see is what you hit: a spin ends, a shot counts for the part of the drawn suit it is on, and a blade cuts for as long as it is drawn sweeping.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, bind, fireRay, freezePart, zoneAlong, BLADE, SPIN, STEP, R, V3 } from '../src/sim/index.js';
import { createMirror, applySnapshot, advanceMirror, encodeSnapshot, worldConfig } from '../src/net/protocol.js';

// two suits alone in the open: a the pilot's, at `apart` m from b along z, b with no mind of its own
function pair(apart = 10, arms = 'blades') {
  const w = createWorld({ battle: 'duel', seats: [0], seed: 3, arms }); bind(w); const a = w.pilots[0].soldier, b = w.soldiers.find(s => s !== a);
  b.puppet = true; b.ai.cmd = emptyCommand(); w.stars.length = 0;
  for (const s of [a, b]) { s.grab = false; s.contact = null; s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.tq.identity(); s.q.identity(); s.up.set(0, 1, 0); s.fwd.set(0, 0, 1); s.shieldT = -9; }
  a.pos.set(0, 0, 0); b.pos.set(0, 0, -apart); return { w, a, b };
}
const ahead = { q: [0, 0, 0, 1], aim: [0, 0, -1] };

test('a live suit thrown round at full speed is steady and upright again inside four seconds, with nobody touching a key', () => {
  const { w, b } = pair(40); b.spin.set(SPIN.max, 0, 0); let t = 0; while (t < 4 && (b.spin.lengthSq() > 0 || b.tq.w < 0.999)) { step(w); t += STEP; }
  assert.ok(t < 4, `still turning at ${b.spin.length().toFixed(2)} rad/s after ${t.toFixed(1)} s`); assert.ok(t > 1, 'the hit still threw him round');
});

test('a shot at the chest of a man is on his body from in front, above, below and behind, not his head or his legs', () => {
  const { b } = pair();
  for (const from of [[0, 0, 1], [0, 1, 1], [0, -1, 1], [0.5, 0.8, 1], [0, 0.7, -1], [0.3, -0.7, 1]]) {
    const d = V3(...from).normalize().negate(), chest = b.pos.clone().add(V3(0, 0.2, 0)), along = chest.clone().sub(b.pos).dot(d), off2 = chest.distanceToSquared(b.pos) - along * along;
    const at = chest.clone().addScaledVector(d, -along - Math.sqrt(R * R - off2)); assert.equal(zoneAlong(b, at, d), 'torso', `from ${from}`);
  }
});

test('a tumbling man is hit where he is drawn: upside down, the shot at the head you see freezes him', () => {
  const { w, a, b } = pair(); b.tq.set(0, 0, 1, 0); // half a turn about his chest's line: the head is drawn below
  const r = fireRay(a, V3(0, -0.8, 0), V3(0, 0, -1)); assert.equal(r.hit, b); assert.equal(r.part, 'head'); assert.ok(b.full); assert.ok(w);
});

test('a cut made a moment early lands when the man comes into the sweep, once, and one made too early does not', () => {
  // closing at 14 m/s: `early` ticks before he is in reach
  const cut = early => { const { w, a, b } = pair(); b.vel.set(0, 0, 14); b.pos.z = -(BLADE.reach + R + 14 * STEP * early); const ev = [];
    for (let i = 0; i < 40; i++) { setCommand(w, 0, { ...emptyCommand(), ...ahead, slash: i === 0 }); step(w); ev.push(...drainEvents(w)); } return { a, n: ev.filter(e => e.type === 'cut' && e.by === a.id).length, swings: ev.filter(e => e.type === 'slash' && e.id === a.id).length }; };
  for (const early of [0, 5, 10]) assert.deepEqual([cut(early).n, cut(early).swings], [1, 1], `${early} ticks early`);
  assert.equal(cut(BLADE.sweep + 8).n, 0);
});

test('the sweep a cut leaves behind takes a live enemy, and never a frozen body, a friend or a man out of its reach', () => {
  const run = (fix, at = [0, 0.6, -2.5]) => { const { w, a, b } = pair(12); fix(b, a); let n = 0; for (let i = 0; i < 30; i++) { setCommand(w, 0, { ...emptyCommand(), ...ahead, slash: i === 0 }); step(w); if (i === 3) b.pos.set(...at); n += drainEvents(w).filter(e => e.type === 'cut' || e.type === 'glance').length; } return n; };
  assert.ok(run(() => { }) > 0, 'a live enemy is taken'); assert.equal(run(b => freezePart(b, 'torso', null)), 0, 'a frozen body is not');
  assert.equal(run(() => { }, [0, 0, -(BLADE.reach + R + 1)]), 0, 'nor a man out of reach'); assert.equal(run((b, a) => { b.army = a.army; }), 0, 'nor a friend');
});

// two pilots head on, both pressing `early` ticks before they are in reach; `first`: which of them the world steps first
function headOn(early, first) {
  const w = createWorld({ battle: 'duel', versus: true, seats: [0, 1], seed: 3, arms: 'blades' }); bind(w); w.stars.length = 0; const s = w.pilots.map(p => p.soldier), v = 14, gap = BLADE.reach + R + 2 * v * STEP * early;
  s.forEach((m, i) => { const k = i === first ? 1 : -1; m.grab = false; m.contact = null; m.spin.set(0, 0, 0); m.tq.identity(); m.shieldT = -9; m.pos.set(0, 0, k * gap / 2); m.vel.set(0, 0, -k * v); }); const ev = [];
  for (let i = 0; i < 25; i++) { s.forEach((m, j) => { const k = j === first ? 1 : -1; setCommand(w, j, { ...emptyCommand(), q: k > 0 ? [0, 0, 0, 1] : [0, 1, 0, 0], aim: [0, 0, -k], slash: i === 0 }); }); step(w); ev.push(...drainEvents(w)); }
  return { clashes: ev.filter(e => e.type === 'clash').length, cuts: ev.filter(e => e.type === 'cut' || e.type === 'glance').length, out: s.filter(m => m.full || m.fr.arms || m.fr.legs).length };
}
test('two early cuts that meet are a clash: neither man wins it by being stepped first', () => {
  for (const early of [1, 4, 8]) for (const first of [0, 1]) assert.deepEqual(headOn(early, first), { clashes: 1, cuts: 0, out: 0 }, `${early} ticks early, pilot ${first} in front`);
});

test('a shot that only grazes the ball at a man\'s side is on his arm, from any height, not his head or his legs', () => {
  const { b } = pair(); b.pos.set(0, 0, 0);
  for (const y of [1, -1]) for (const tilt of [-0.17, -0.01, 0, 0.01, 0.17]) { const d = V3(tilt, y, 0).normalize(), mid = V3(0.85, 0, 0); mid.addScaledVector(d, -mid.dot(d)); const at = mid.clone().addScaledVector(d, -Math.sqrt(R * R - mid.lengthSq())); assert.equal(zoneAlong(b, at, d), 'arms', `going ${y > 0 ? 'up' : 'down'}, tilt ${tilt}`); }
});

test('online a spinning suit is turned as the server has it, and comes upright with it', () => {
  const { w, b } = pair(40), m = createMirror(JSON.parse(JSON.stringify(worldConfig(w)))), wire = () => JSON.parse(JSON.stringify(encodeSnapshot(w))); b.spin.set(5, 2, 1); let now = 0, worst = 0; applySnapshot(m, wire(), now); const mb = m.soldiers.find(s => s.id === b.id);
  for (let i = 1; i <= 60 * 5; i++) { step(w); now += STEP; if (i % 3 === 0) applySnapshot(m, wire(), now); advanceMirror(m, now); worst = Math.max(worst, 2 * Math.acos(Math.min(1, Math.abs(b.tq.dot(mb.tq)))) * 180 / Math.PI); }
  assert.ok(worst < 20, `up to ${worst.toFixed(1)} degrees apart`); assert.ok(Math.abs(mb.tq.w) > 0.999, 'upright');
});
