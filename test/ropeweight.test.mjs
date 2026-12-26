// The rope of a body with weight (src/sim/moves.js, the row 'weight', rope.give): it takes up over several ticks, swings him as a pendulum does, and holds him under a soft top speed. The row it is built over is test/ropeswing.test.mjs and test/flow.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createWorld, step, setCommand, emptyCommand, bind, stateHash, MOVES, R } from '../src/sim/index.js';
import { PLAY } from '../src/sim/playground.js';
import { measure } from '../tools/run-report.mjs';

const F = PLAY.floor, X = (PLAY.street.x[0] + PLAY.street.x[1]) / 2, AHEAD = [0, 0, -1], ROW = MOVES.weight, G = ROW.g, GIVE = ROW.rope.give, MOST = GIVE.pull / 60 + G / 60;
const world = (more = {}) => { const w = createWorld({ battle: 'duel', map: 'playground', moves: 'weight', crouch: true, freeHands: true, roll: true, lines: 'endless', seats: [0], seed: 7, noIntro: true, sandbox: true, ...more }); bind(w); for (let i = 0; i < 5; i++) step(w); const s = w.pilots[0].soldier, o = w.soldiers.find(x => x !== s); o.puppet = true; o.pos.set(100, F + R, 120); return { w, s }; };
const put = (s, x, h, z, v = [0, 0, 0]) => { s.pos.set(x, F + R + h, z); s.vel.set(...v); s.contact = null; s.grab = false; s.crawl = null; s.absorb = null; };
const tick = (w, more = {}) => { setCommand(w, 0, { ...emptyCommand(), aim: AHEAD, ...more }); step(w); };
const height = s => s.pos.y - F - R, energy = s => s.vel.lengthSq() / 2 + G * s.pos.y;
// a rope in one hand (1 right, -1 left; the other's stays) to a point `back` from him, `len` long
const rope = (s, back, len, side = 1) => { const l = { side, at: s.pos.clone().add(new Vector3(...back)), body: null, r: len, u: 0, t: 0, v0: 0 }; if (s.line) { s.line2 = l; s.wasLine = 2; } else { s.line = l; s.wasLine = side; } return l; };
// a rope `len` long that runs out over him as he flies at v, `deg` from across it (0) to straight down against it (90)
const taut = (v, deg, len = 25) => { const a = world(), q = deg * Math.PI / 180; put(a.s, -20, 100, 60, [0, -v * Math.sin(q), -v * Math.cos(q)]); return { ...a, l: rope(a.s, [0, len, 0], len + 0.01), m: measure(a.w, a.s) }; };
// hung still at `x` radians from straight down on a rope `len` long, in the open
const hung = (x, len) => { const a = world(); put(a.s, 5, 95, 60); return { ...a, l: rope(a.s, [-len * Math.sin(x), len * Math.cos(x), 0], len) }; };

test('a rope that goes taut at 10, 20 or 30 m/s, across it, at a slant or straight against it, never pulls harder than its limit, and he keeps hold of it', () => {
  for (const len of [10, 25]) for (const v of [10, 20, 30]) for (const deg of [0, 30, 45, 60, 75, 90]) { const { w, s, l, m } = taut(v, deg, len), say = [len, v, deg].join(); for (let i = 0; i < 90; i++) { const was = s.vel.clone(); tick(w, { line: 1 }); m.tick(); assert.ok(was.distanceTo(s.vel) <= MOST + 1e-6, say + ' tick ' + i + ': ' + was.distanceTo(s.vel)); assert.equal(s.line, l, say); } m.off(); assert.equal(m.faults.length + m.apart.length, 0, say); }
});
test('moving across a rope that goes taut he keeps his speed in the turn, and falling straight against it he is stopped with no bounce', () => {
  for (const v of [10, 20, 30]) { for (const deg of [30, 45]) { const { w, s, m } = taut(v, deg), e = energy(s); for (let i = 0; i < 40; i++) tick(w, { line: 1 }); m.off(); assert.ok(Math.abs(energy(s) - e) < 0.03 * v * v / 2, [v, deg, energy(s) - e].join()); }
    const { w, s, m } = taut(v, 90); for (let i = 0; i < 120; i++) { tick(w, { line: 1 }); assert.ok(s.vel.y < 0.01, v + ' bounced: ' + s.vel.y); } m.off(); assert.ok(s.vel.length() < 0.05, v + ' hangs still: ' + s.vel.length()); }
});
test('it stretches no more than 1.5 m at 10 m/s, 4 m at 20 and 8 m at 30 on a rope of 25 m, and then holds that length', () => {
  for (const [v, most] of [[10, 1.5], [20, 4], [30, 8]]) for (const deg of [30, 45, 60, 75, 90]) { const { w, s, l, m } = taut(v, deg); let r = 0, end = 0; for (let i = 0; i < 90; i++) { tick(w, { line: 1 }); assert.ok(l.r >= r - 0.06, [v, deg, i].join() + ' springs back'); r = l.r; if (i === 60) end = r; } m.off(); assert.ok(r - 25 < most && Math.abs(r - end) < 0.1, [v, deg, r].join()); }
});
test('with no key a swing gives back its height and its speed: under two percent goes in three swings', () => {
  for (const [x, len] of [[1, 30], [0.5, 30], [0.8, 12]]) { const { w, s } = hung(x, len), y = s.pos.y, drop = len * (1 - Math.cos(x)); let fast = 0, tops = 0; for (let i = 0; i < 1500 && tops < 3; i++) { const v = s.vel.y; tick(w, { line: 1 }); fast = Math.max(fast, s.vel.length()); if (v > 0 && s.vel.y <= 0) { tops++; assert.ok(Math.abs(s.pos.y - y) < 0.02 * drop, [x, len, tops, s.pos.y - y].join()); } } assert.equal(tops, 3); assert.ok(Math.abs(fast / Math.sqrt(2 * G * drop) - 1) < 0.01, 'at the bottom ' + fast); }
});
test('a small swing takes the time a pendulum of its length takes', () => {
  for (const len of [10, 20, 40]) { const { w, s } = hung(0.1, len), at = []; for (let i = 0; i < 2000 && at.length < 3; i++) { const v = s.vel.x; tick(w, { line: 1 }); if (v > 0 && s.vel.x <= 0) at.push(i); } const T = 2 * Math.PI * Math.sqrt(len / G); assert.ok(Math.abs((at[2] - at[0]) / 120 / T - 1) < 0.02, len + ': ' + (at[2] - at[0]) / 120 + ' not ' + T); }
});
test('W eases the reel in and out over a fifth of a second, on a stick pushed most of the way too, and wound in on the way up a swing gains height', () => {
  for (const my of [1, 0.7]) { const { w, l } = hung(0.8, 30); let u = 0; for (let i = 0; i < 30; i++) { tick(w, { line: 1, move: [0, i < 15 ? my : 0] }); assert.ok(Math.abs(l.u - u) <= ROW.rope.reel.in / GIVE.ease / 60 + 1e-9); u = l.u; if (i === 14) assert.ok(u > 0.9 * ROW.rope.reel.in, 'wound up: ' + u); } assert.ok(Math.abs(u) < 1e-9, 'and still: ' + u); }
  const { w, s } = hung(0.8, 30), y = s.pos.y; let top = -99; for (let i = 0; i < 500 && top < -50; i++) { const v = s.vel.y; tick(w, { line: 1, move: [0, v > 1 ? 1 : 0] }); if (v > 0 && s.vel.y <= 0) top = Math.max(top, s.pos.y - y); } assert.ok(top > 2, 'gained ' + top);
});
test('W on a rope caught on the street lifts him off it, standing or running', () => {
  for (const run of [0, 45]) { const { w, s } = world(); put(s, X, 0, 110); for (let i = 0; i < 20 + run; i++) tick(w, { move: [0, i < 20 ? 0 : 1] }); for (let i = 0; i < 100; i++) tick(w, { line: 1, move: [0, 1] }); assert.ok(s.line && height(s) > 3, run + ': ' + height(s)); }
});
// standing in the street, a look at the left wall 30 m up that is d metres from his eye, and the rope sent there
const street = d => { const { w, s } = world(), aim = [-7 / d, 30 / d, -Math.sqrt(d * d - 949) / d]; put(s, X, 0, 100); for (let i = 0; i < 20; i++) tick(w); tick(w, { aim, line: 1 }); return { w, s, l: s.line, cmd: { aim, line: 1 } }; };
test('a rope thrown standing in the street at anything in its reach is still there a second later, and W lifts him by it', () => {
  for (const d of [42, 46, 50, 55, 59.9]) { const { w, s, l, cmd } = street(d); assert.ok(l && l.r > d - 1, d + ' caught'); for (let i = 0; i < 60; i++) tick(w, cmd); assert.ok(s.line === l && s.contact, d + ' held'); let top = 0; for (let i = 0; i < 240 && top < 3; i++) { tick(w, { ...cmd, move: [0, 1] }); top = height(s); } assert.ok(s.line === l && top >= 3, d + ': ' + top); }
});
test('a rope walked past its end is let go there, and S gives one out to about that length and holds him', () => {
  { const { w, s, l, cmd } = street(50), far = () => s.pos.distanceTo(l.at); let end = 0; assert.ok(l); for (let i = 0; i < 300 && s.line; i++) { end = far(); tick(w, { ...cmd, move: [0, -1] }); } assert.ok(!s.line && end > 63 && end < 64, 'let go at ' + end); }
  { const { w, s } = world(); put(s, -20, 60, 60); const l = rope(s, [0, 8, 0], 8); l.at.y = F + 135; s.pos.y = F + 85; l.r = 50; for (let i = 0; i < 300; i++) tick(w, { line: 1, move: [0, -1] }); assert.ok(s.line === l && l.r > 63 && l.r < 65, 'given out to ' + l.r); }
});
test('two ropes keep him under 45 m/s and never jerk him, wound in or not', () => {
  for (const v of [20, 30, 45]) for (const len of [15, 42]) for (const wide of [5, 15, 30]) for (const my of [0, 1]) { const { w, s } = world(), say = [v, len, wide, my].join(); put(s, -20, 95, 60, [0, -v / 2, -v * 0.866]); const far = Math.hypot(wide, 20, len); rope(s, [-wide, 20, -len], far); rope(s, [wide, 20, -len], far, -1);
    for (let i = 0; i < 240 && !s.contact; i++) { const was = s.vel.clone(); tick(w, { line: 2, move: [0, my] }); assert.ok(was.distanceTo(s.vel) < 4 && s.vel.length() < Math.max(v, 45) + 0.1, say + ' tick ' + i + ': ' + s.vel.length()); } }
});
test('letting go keeps his velocity whole, and only his weight changes it after', () => {
  const { w, s } = hung(0.9, 25); for (let i = 0; i < 70; i++) tick(w, { line: 1 }); const v = s.vel.clone(); assert.ok(v.length() > 10); tick(w); assert.ok(!s.line); assert.deepEqual(s.vel.toArray(), [v.x, v.y - G / 60, v.z]);
});
test('down the street from rope to rope no rope jerks him, and a chain that meets no wall has no tick over 4 m/s at all', () => {
  let clean = 0; for (const y of [0.15, 0.5]) for (const seed of [1, 2, 3, 7]) for (const v of [15, 25]) for (const hold of [50, 70, 90]) for (const up of [0, 1]) { const { w, s } = world({ seed }), m = measure(w, s); put(s, X, 30, 100, [0, 0, -v]); m.tick(); m.faults.length = m.apart.length = 0; let side = 1, met = false;
    for (let i = 0; i < 900 && s.pos.z > -30; i++) { if (i % hold === 0) side = -side; tick(w, { aim: [0, y, -Math.sqrt(1 - y * y)], line: i % hold < hold - 8 ? side : 0, move: [0, up && s.vel.y > 0 ? 1 : 0] }); m.tick(); if (s.contact) met = true; } m.off();
    const bad = [...m.faults, ...m.apart]; assert.deepEqual(bad.filter(f => f.chain.some(c => c === 'ropeLength' || c === 'takeUp' || c === 'ropeDrag')), [], [y, seed, v, hold, up].join()); if (!met && s.pos.z <= -30) { clean++; assert.deepEqual(bad, []); } }
  assert.ok(clean > 0, 'some chain meets no wall: ' + clean);
});
test('a rope too long for the ground still clears it by itself, with no jerk', () => {
  let n = 0; for (const seed of [1, 2]) for (let h = 6; h <= 40; h += 4) for (const v of [0, 10, 20, 30]) { const { w, s } = world({ seed }), c = { aim: [0.16, 0.66, -0.734], line: 1 }; put(s, X, h, 80, [0, 0, -v]); tick(w, c); if (!s.line) continue; n++; for (let i = 0; i < 240 && !s.contact; i++) { const was = s.vel.clone(); tick(w, c); if (s.contact) break; assert.ok(height(s) > 0.5 && was.distanceTo(s.vel) < 4, [seed, h, v, i, height(s)].join()); } }
  assert.ok(n > 50, n + ' ropes');
});
test('with a rope in hand Grab near a wall draws him nowhere, with grip gloves or without: he goes as he does with no Grab, and never in a jump', () => {
  const run = (gap, v, grab, more) => { const { w, s } = world(more), at = []; put(s, PLAY.street.x[0] + R + gap, 12, 40, [-v, 0, 0]); rope(s, [4, 12, 0], 14); for (let i = 0; i < 60; i++) { const p = s.pos.clone(), was = s.vel.length(); tick(w, { line: 1, grab }); assert.ok(p.distanceTo(s.pos) <= Math.max(was, s.vel.length()) / 60 + 0.05, [gap, v, i, p.distanceTo(s.pos)].join()); at.push(s.pos.toArray().join()); } return at; };
  for (const gap of [0.5, 1, 1.4]) for (const v of [0, 2, 5]) for (const more of [{}, { gloves: true }]) assert.deepEqual(run(gap, v, true, more), run(gap, v, false, more));
});
test('it plays the same from the same commands', () => {
  const run = () => { const { w, m } = taut(25, 50); for (let i = 0; i < 200; i++) tick(w, { line: 1, move: [i % 60 < 20 ? 1 : 0, i % 90 < 30 ? 1 : -1] }); m.off(); return stateHash(w); }; assert.equal(run(), run());
});
