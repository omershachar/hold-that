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
