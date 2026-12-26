// What tools/run-report.mjs measures: a tick in which the physics does to a body what its own speed does not explain, and the line that did it
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, bind, stateHash, R } from '../src/sim/index.js';
import { PLAY } from '../src/sim/playground.js';
import { measure } from '../tools/run-report.mjs';

const F = PLAY.floor, X0 = PLAY.street.x[0];
const world = (more = {}) => { const w = createWorld({ battle: 'duel', map: 'playground', crouch: true, freeHands: true, roll: true, lines: 'endless', seats: [0], seed: 7, noIntro: true, sandbox: true, ...more }); bind(w); for (let i = 0; i < 5; i++) step(w); const s = w.pilots[0].soldier; for (const o of w.soldiers) if (o !== s) { o.puppet = true; o.pos.set(100, F + R, 120); } return { w, s }; };
const put = (s, x, h, z, v) => { s.pos.set(x, F + R + h, z); s.vel.set(...v); s.contact = null; s.grab = false; s.crawl = null; };
const run = (w, m, n, more = {}) => { for (let i = 0; i < n; i++) { setCommand(w, 0, { ...emptyCommand(), ...more }); step(w); if (m) m.tick(); } };

test('the measure finds a wall that takes a quarter of his speed in one tick, and names the function and the keys', () => {
  const { w, s } = world(); put(s, X0 + R + 0.5, 15, -50, [-14, 0, -15]); const m = measure(w, s); run(w, m, 20, { move: [0, 1] });
  assert.equal(m.faults.length, 1); const f = m.faults[0]; assert.deepEqual([f.kind, f.cause, f.from, f.to, f.keys], ['loss', 'meetWall', 'air', 'wall run', 'W']);
  assert.ok(Math.abs(f.size - (Math.hypot(14, 15) - 15)) < 0.1 && Math.abs(f.before.into - 14) < 0.1 && Math.abs(f.before.along - 15) < 0.5 && /^src\/sim\/physics\.js:\d+$/.test(f.at), JSON.stringify(f));
});
test('a wall met head-on is counted apart, and is no fault', () => {
  const { w, s } = world(); put(s, X0 + R + 0.5, 15, -50, [-14, 0, -2]); const m = measure(w, s); run(w, m, 10); assert.equal(m.faults.length, 0); assert.deepEqual(m.apart.map(f => f.apart), ['head-on']);
});
test('a plain walk, from standing to standing, has nothing in it, and measuring it changes nothing', () => {
  const walk = watched => { const { w, s } = world(), m = watched ? measure(w, s) : null; run(w, m, 30); run(w, m, 90, { move: [0, 1] }); run(w, m, 60); if (m) m.off(); return { m, hash: stateHash(w) }; };
  const { m, hash } = walk(true), S = m.summary(); assert.deepEqual([m.faults, m.apart], [[], []]); assert.equal(S.toTopSpeed.times.length, 1); assert.ok(S.states['run on ground'] > 1.5 && !S.states.air, JSON.stringify(S.states)); assert.equal(hash, walk(false).hash);
});
test('a jump and the landing that only stops its fall are his own and are counted apart, no fault', () => {
  const { w, s } = world({ moves: 'weight' }), m = measure(w, s); run(w, m, 60, { move: [0, 1] }); run(w, m, 6, { move: [0, 1], charge: 0.1 }); run(w, m, 90, { move: [0, 1] });
  assert.deepEqual(m.faults, []); assert.deepEqual(m.apart.map(f => f.apart), ['own push', 'landing']);
});
