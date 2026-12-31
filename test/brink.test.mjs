// The end of the Open City (src/sim/brink.js): over the quay wall there is no weight and no air
import test from 'node:test'; import assert from 'node:assert/strict';
import { createWorld, step, stateHash, applyOps, OPEN, BRINK, R, rockTop, drainEvents } from '../src/sim/index.js';

const HALF = OPEN.size / 2, city = more => createWorld({ battle: 'duel', map: 'opencity', arms: 'blades', seats: [0], seed: 11, diff: 1, crouch: true, stance: true, freeHands: true, handgun: true, roll: true, lines: 'endless', moves: 'weight', wind: true, sandbox: true, rough: true, brink: true, ...more });
const put = (s, x, y, z, v = [0, 0, 0]) => { s.pos.set(x, OPEN.floor + y, z); s.vel.set(...v); s.contact = null; s.grab = false; }, me = w => w.pilots[0].soldier;
// runs at the edge by the keys, toward +x, and jumps every so often
const run = (w, ticks, each = () => {}) => { const p = w.pilots[0]; for (let i = 0; i < ticks; i++) { Object.assign(p.cmd, { aim: [1, 0, 0], move: [0, 1], charge: i % 40 < 6 ? 0.2 : 0, push: i % 40 === 6 ? { dir: [0.5, 0.86, 0], power: 0.2 } : null }); p.consumed = false; step(w); each(i); } };

test('a player gets over the quay wall on his own feet, floats on with no weight, is dead a second later and is back in the city', () => {
  const w = city(), s = me(w); for (let i = 0; i < 30; i++) step(w); put(s, HALF - 6, R + 0.02, 40); let out = null, dead = null, back = null, y = null;
  run(w, 900, i => { if (out == null && s.adrift != null) { out = i; y = s.vel.y; } if (out != null && dead == null) { if (i < out + 50) assert.ok(s.vel.y >= y - 1e-6, 'nothing pulls him down'); if (s.full) dead = i; } if (dead != null && back == null && !s.full) { back = i; assert.ok(Math.abs(s.pos.x) < HALF && Math.abs(s.pos.z) < HALF); } });
  assert.ok(out != null, 'he got over it'); assert.ok(Math.abs(dead - out - BRINK.air * 60) <= 1, `${dead - out} ticks of life`); assert.ok(back != null, 'he came back'); assert.ok(drainEvents(w).some(e => e.type === 'air'));
});
test('a world that does not ask still ends at its walls', () => { const w = city({ brink: false }), s = me(w); put(s, HALF - 6, R + 0.02, 40); run(w, 300); assert.ok(s.pos.x <= HALF - R + 1e-6); assert.ok(!s.full); });
test('two runs over the edge come out the same to the last bit', () => { const play = () => { const w = city({ games: true, car: 'shared', people: true, chase: 'calm', footwork: true }); put(me(w), HALF - 6, 3, 40, [12, 2, 0]); const h = []; run(w, 400, i => { if (i % 50 === 0) h.push(stateHash(w)); }); return h.join(); }; assert.equal(play(), play()); });
test('the river takes whoever swims in it over the edge', () => { const w = city(), s = me(w); put(s, 12 - HALF, -OPEN.water, -156); /* (it runs out at -x) */ let gone = false; for (let i = 0; i < 900 && !gone; i++) { step(w); gone = s.adrift != null; } assert.ok(gone); });
test('whoever comes down on the rock lands on the rock that is drawn', () => { const w = city(), s = me(w); put(s, HALF + 3, 1, 40, [0, -14, 0]); let low = Infinity; for (let i = 0; i < 90; i++) { step(w); if (s.adrift != null) low = Math.min(low, s.pos.y - rockTop(s.pos.x, s.pos.z)); } assert.ok(low > R - 0.35 && low < 3, `${low} m over it at the lowest`); });
test('the car flown out there dies with who is in it, and stands in its place again later', () => { const w = city({ car: 'shared', games: true }), s = me(w), C = w.car, p = w.pilots[0], home = C.pos.clone(); put(s, 0, 0, 0); s.pos.copy(C.pos); s.pos.x += 1.5; for (let i = 0; i < 3; i++) step(w); p.cmd.use = true; p.consumed = false; step(w); assert.equal(C.by, s.id); C.pos.set(HALF - 0.5, OPEN.floor + 20, 40); C.vel.set(25, 0, 0); let dead = false; for (let i = 0; i < 600; i++) { step(w); if (s.full) dead = true; if (i === 60) assert.ok(C.vel.x > 20, 'it goes on as it went'); } assert.ok(dead); assert.ok(C.pos.distanceTo(home) < 1); });
test('one the police take on the quay wall stays inside it, and so do they; and nobody is taken past it', () => {
  const w = city({ chase: true, games: true, footwork: true }), s = me(w), C = w.chase; for (let i = 0; i < 60; i++) step(w); put(s, HALF + 0.4, 1.1 + R + 0.02, 60); s.blade = false; s.noHands = true; C.cuffed = true; let since = 0;
  for (let i = 0; i < 1500 && since < 200; i++) { step(w); if (C.phase !== 'caught') continue; since++; for (const o of [s, ...C.holders]) assert.ok(Math.abs(o.pos.x) < HALF, `${o.id} at ${o.pos.x}, tick ${i}`); assert.ok(!s.full); }
  assert.equal(since, 200, 'he was taken');
  const v = city({ chase: true, games: true, footwork: true }), t = me(v), D = v.chase; for (let i = 0; i < 400; i++) step(v); const c = D.cops.find(o => !o.dormant); assert.ok(c); put(t, HALF + 1, 1, 60, [1, 0, 0]); put(c, HALF - 0.8, R + 0.02, 60); t.blade = false; t.noHands = true; D.cuffed = true; D.grip = 0.5; D.graceT = -1;
  for (let i = 0; i < 90; i++) { step(v); assert.notEqual(D.phase, 'caught'); } assert.ok(t.full);
});
