// A body with weight (src/sim/moves.js, the row 'weight'): one gravity, a person's jump (src/sim/jump.js) and steering in the air that is weaker than it. The row it is built over, 'swing', stays as it was
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, bind, stateHash, movesOf, MOVES, GRAV, R } from '../src/sim/index.js';
import { PLAY } from '../src/sim/playground.js';

const F = PLAY.floor, X = (PLAY.street.x[0] + PLAY.street.x[1]) / 2, AHEAD = [0, 0, -1], UP = [0, 0.75, -0.6614], J = MOVES.weight.jump, A = MOVES.weight.air;
const world = (more = {}) => { const w = createWorld({ battle: 'duel', map: 'playground', moves: 'weight', crouch: true, freeHands: true, roll: true, lines: 'endless', seats: [0], seed: 7, noIntro: true, sandbox: true, ...more }); bind(w); for (let i = 0; i < 5; i++) step(w); const s = w.pilots[0].soldier, o = w.soldiers.find(x => x !== s); o.puppet = true; o.pos.set(100, F + R, 120); return { w, s }; };
const put = (s, x, h, z, v = [0, 0, 0]) => { s.pos.set(x, F + R + h, z); s.vel.set(...v); s.contact = null; s.grab = false; s.crawl = null; s.absorb = null; };
const tick = (w, more = {}) => { setCommand(w, 0, { ...emptyCommand(), ...more }); step(w); };
const height = s => s.pos.y - F - R, flat = s => Math.hypot(s.vel.x, s.vel.z);
const standing = (more, v) => { const a = world(more); put(a.s, X, 0, 90); for (let i = 0; i < 20; i++) tick(a.w); if (v) for (let i = 0; i < 60; i++) tick(a.w, { move: [0, 1] }); return a; };
// Space as the page sends it: a coil that grows while it is down, with Grab beside a surface, and a push as it comes up. Returns how high he went and for how long
const press = ({ w, s }, ticks, { aim = AHEAD, move = [0, 0] } = {}) => { const y = s.pos.y; let top = 0, air = 0, left = 0; for (let i = 0; i < 90; i++) { const on = i < ticks; tick(w, { aim, move, charge: on ? (i + 1) / 60 : 0, grab: on && !!s.contact, push: i === ticks ? { dir: aim, power: ticks / 60, body: true } : null }); if (!i) left = s.vel.y; top = Math.max(top, s.pos.y - y); if (s.pos.y - y > 0.05) air++; else if (air) break; } return { top, air: air / 60, left }; };

test('a tap of the jump lifts him a metre, holding it lifts him to 1.4 m and never past it, and he leaves on the press', () => {
  for (const ticks of [1, 3, 5]) { const r = press(standing(), ticks); assert.ok(Math.abs(r.top - J.tap) < 0.03 && r.left > 5, ticks + ': ' + JSON.stringify(r)); }
  let was = 0; for (const ticks of [8, 11, 14, 20, 60]) { const { top } = press(standing(), ticks); assert.ok(top >= was - 1e-9 && top <= J.most + 0.001, ticks + ': ' + top); was = top; } assert.ok(was > J.most - 0.03, 'held: ' + was);
});
test('a push with no press before it, an agent\'s, is a jump by its power, and no power makes it higher', () => {
  for (const [power, h] of [[0, 1], [0.5, 1.2], [1, 1.4]]) { const { w, s } = standing(); let top = 0; for (let i = 0; i < 60; i++) { tick(w, { push: i ? null : { dir: UP, power } }); top = Math.max(top, height(s)); } assert.ok(Math.abs(top - h) < 0.03, power + ': ' + top); }
});
test('where he looks changes nothing of a jump, standing or running', () => {
  for (const v of [false, true]) for (const y of [-0.99, -0.5, 0.5, 0.99]) { const a = standing({}, v), had = flat(a.s), k = Math.sqrt(1 - y * y), r = press(a, 20, { aim: [0, y, -k] }); assert.ok(Math.abs(r.top - J.most) < 0.03 && had > (v ? 6.9 : -1), y + ': ' + r.top); }
  const { w, s } = standing(); tick(w, { push: { dir: [0, -0.9, -0.436], power: 1 } }); assert.ok(flat(s) < 1e-9, 'no speed along the ground from the legs');
});
test('a jump keeps the speed he had along the ground, whole', () => {
  const { w, s } = standing({}, true), had = s.vel.clone(); assert.ok(flat(s) > 6.9); tick(w, { aim: [1, 0, 0], charge: 0.1, grab: true }); assert.ok(Math.abs(s.vel.x - had.x) < 1e-9 && Math.abs(s.vel.z - had.z) < 1e-9 && s.vel.y > 5, s.vel.toArray().join());
  for (let i = 0; i < 25; i++) tick(w); assert.ok(!s.contact && Math.abs(s.vel.z - had.z) < 1e-9);
});
test('holding the jump on through the landing does not jump again, and letting it go in the air does nothing', () => {
  const { w, s } = standing(); let n = 0; for (let i = 0; i < 120; i++) { const v = s.vel.y; tick(w, { charge: 0.5, grab: !!s.contact }); if (s.vel.y > v + 3 && s.vel.y > 3) n++; } assert.equal(n, 1); tick(w, { push: { dir: UP, power: 1, body: true } }); for (let i = 0; i < 5; i++) tick(w); assert.ok(Math.abs(height(s)) < 0.05, 'on the ground');
});
// off the roof's edge at a run, and the press `late` ticks after the ground was under him
const edge = late => { const { w, s } = world(), y = PLAY.climb.top; put(s, PLAY.stops.find(p => p.id === 'drop').at[0], y, PLAY.climb.z - 6); for (let i = 0; i < 20; i++) tick(w, { aim: [0, 0, 1] }); let off = 0, up = -99; for (let i = 0; i < 150 && off < late + 3; i++) { if (!s.crawl && s.pos.z > PLAY.climb.z) off++; tick(w, { aim: [0, 0, 1], move: [0, 1], push: off === late ? { dir: [0, 0, 1], power: 0.6, kick: true } : null }); if (off >= late) up = Math.max(up, s.vel.y); } return up; };
test('a press just after he ran off an edge still jumps, and a later one does not', () => {
  for (const late of [2, 5, 8]) assert.ok(edge(late) > 5, late + ' ticks: ' + edge(late)); assert.ok(edge(24) < 0, '24 ticks: ' + edge(24)); // (sooner than that the wall under the edge is still in reach of a foot, and he kicks off that)
});
test('a press just before he lands jumps as he lands, a metre up from the ground, and an earlier one is gone', () => {
  const drop = early => { const { w, s } = world(); put(s, X, 3, 90); let pressed = false, low = 9, top = 0, down = false; const T = Math.round(Math.sqrt(2 * 3 / w.gravity) * 60); for (let i = 0; i < T + 60; i++) { tick(w, { push: i === T - early ? { dir: [0, -0.9, -0.436], power: 0.6, kick: true } : null }); low = Math.min(low, height(s)); if (low < 0.1) down = true; if (down) top = Math.max(top, height(s)); } return top; };
  for (const early of [2, 5, 7]) assert.ok(Math.abs(drop(early) - J.tap) < 0.08, early + ' ticks: ' + drop(early)); assert.ok(drop(14) < 0.1, '14 ticks: ' + drop(14));
});
test('steering in the air turns him or slows him, and in a fall of three seconds gains him no more than its own pace', () => {
  const fall = (v, move, aim = AHEAD) => { const { w, s } = world(); put(s, -20, 125, 60, v); const y = s.vel.y; for (let i = 0; i < 180; i++) { tick(w, { aim, move }); assert.ok(!s.contact, 'in the air'); } return { s, down: y - s.vel.y }; };
  for (const aim of [AHEAD, UP, [0, -0.95, -0.312]]) { const a = fall([0, 0, 0], [0, 1], aim); assert.ok(flat(a.s) <= A.keep + 1e-6 && flat(a.s) > A.keep - 0.1, 'from rest: ' + flat(a.s)); assert.ok(Math.abs(a.down - GRAV.terminal) < 0.01 || Math.abs(a.down - MOVES.weight.g * 3) < 0.01, 'the look lifts nobody: ' + a.down); }
  const on = fall([0, 0, -12], [0, 1]).s; assert.ok(Math.abs(flat(on) - 12) < 1e-6); const side = fall([0, 0, -12], [1, 0]).s; assert.ok(side.vel.x > 6 && flat(side) <= 12 + 1e-6, side.vel.toArray().join()); const back = fall([0, 0, -12], [0, -1]).s; assert.ok(back.vel.z > 0 && flat(back) <= A.keep + 1e-6, 'slowed and turned: ' + back.vel.z);
});
test('one gravity: a free fall and the free end of a swing measure the same, and it is the row\'s', () => {
  const { w, s } = world(); assert.equal(w.gravity, MOVES.weight.g); put(s, -20, 108, 60); tick(w); const v = s.vel.y; for (let i = 0; i < 30; i++) tick(w); assert.ok(Math.abs((v - s.vel.y) * 2 - w.gravity) < 1e-6, 'falling');
  put(s, -20, 100, 60); s.line = { side: 1, at: s.pos.clone().add({ x: 0, y: 19, z: -17 }), body: null, r: Math.hypot(19, 17), u: 0, t: 0, v0: 0 }; s.wasLine = 1; let y = s.pos.y, low = Infinity, fast = 0; for (let i = 0; i < 150; i++) { tick(w, { aim: UP, line: 1 }); if (s.pos.y < low) { low = s.pos.y; fast = s.vel.length(); } } const g = fast * fast / 2 / (y - low); assert.ok(y - low > 5 && Math.abs(g / w.gravity - 1) < 0.05, 'on the rope: ' + g);
  tick(w, { aim: UP }); assert.ok(!s.line); const u = s.vel.y; tick(w); assert.ok(Math.abs((u - s.vel.y) * 60 - w.gravity) < 1e-6, 'after it');
});
test('a wall kick is the row\'s own, however it is pressed, and is no jump', () => {
  const kick = moves => { const { w, s } = world({ moves, gravity: 14 }); put(s, PLAY.street.x[0] + R + 0.5, 10, -70, [-8, 0, 0]); for (let i = 0; i < 20 && !s.absorb; i++) tick(w); assert.ok(s.absorb, 'folded on the wall'); tick(w, { aim: [0.8, 0.6, 0], push: { dir: [0.8, 0.6, 0], power: 0.6, kick: true } }); return s.vel.toArray(); };
  const K = MOVES.weight.wall.kick, [x, y] = kick('weight'); assert.ok(Math.abs(x - K.out - K.look * 0.8) < 0.1 && Math.abs(y + 14 / 60 - K.up - K.look * 0.6) < 0.1, x + ' out, ' + y + ' up'); assert.ok(kick('swing')[0] > 10, 'the row under it has its own');
});
test('the row is asked for by name, follows gravity, and leaves a room without gravity as it is, bit for bit', () => {
  const g = more => createWorld({ battle: 'duel', seats: [0], seed: 3, moves: 'weight', ...more }).gravity; assert.equal(g({ map: 'forest' }), 20); assert.equal(g({ map: 'forest', moves: 'swing' }), GRAV.g); assert.equal(g({ map: 'sphere' }), 0); assert.equal(g({ map: 'playground', gravity: 0 }), 0);
  assert.equal(movesOf({ map: 'playground', gravity: 14 }), MOVES.swing); const run = moves => script({ moves, gravity: 0 }); assert.equal(run('weight'), run('swing'));
});
const script = (more, street = true) => { const { w, s } = world(more); if (street) put(s, X, 0, 90); let h = 2166136261;
  for (let i = 0; i < 600; i++) { const k = i % 150, aim = k < 75 ? UP : [0.6, 0.3, -0.7416]; tick(w, { aim, move: [i % 40 < 10 ? 1 : 0, 1], charge: k > 20 && k < 40 ? (k - 20) / 30 : 0, push: k === 40 ? { dir: aim, power: 0.6, body: true } : k % 25 === 0 ? { dir: aim, power: 0.6, kick: true } : null, line: k > 50 && k < 110 ? 1 : 0, grab: k > 135 }); h = Math.imul(h ^ parseInt(stateHash(w), 16), 16777619) >>> 0; }
  return h.toString(16); };
// (taken from the code as it was before there was a row 'weight')
test('the row it is built over plays a scripted run to the hash it had before, by its name and by its map', () => {
  assert.equal(script({ moves: undefined }), '55c6ea5a'); assert.equal(script({ moves: 'swing' }), '55c6ea5a');
});
