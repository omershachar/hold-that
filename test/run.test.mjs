// Running with weight (src/sim/run.js, the row 'weight'): a run, a sprint with the command's `sprint`, and the time and ground it takes to get up to them, to stop and to turn
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, sanitizeCommand, bind, stateHash, freezePart, MOVES, CROUCH, R } from '../src/sim/index.js';
import { PLAY } from '../src/sim/playground.js';

const F = PLAY.floor, X = (PLAY.street.x[0] + PLAY.street.x[1]) / 2, G = MOVES.weight.run, RUN = MOVES.weight.walk, W = [0, 1], S = [0, -1], FAST = { move: W, sprint: true, grab: true };
const world = (more = {}) => { const w = createWorld({ battle: 'duel', map: 'playground', moves: 'weight', crouch: true, freeHands: true, roll: true, lines: 'endless', seats: [0], seed: 7, noIntro: true, sandbox: true, ...more }); bind(w); for (let i = 0; i < 5; i++) step(w); const s = w.pilots[0].soldier, o = w.soldiers.find(x => x !== s); o.puppet = true; o.pos.set(100, F + R, 120); s.pos.set(X, F + R, 90); s.vel.set(0, 0, 0); s.contact = s.crawl = s.absorb = null; for (let i = 0; i < 20; i++) tick(w); return { w, s }; };
const tick = (w, more = {}) => { setCommand(w, 0, { ...emptyCommand(), ...more }); step(w); };
const flat = s => Math.hypot(s.vel.x, s.vel.z), go = (a, secs, cmd) => { for (let i = 0; i < Math.round(secs * 60); i++) tick(a.w, cmd); return flat(a.s); };
// seconds until he is within a twentieth of a metre a second of v
const until = (a, v, cmd) => { let i = 0; while (Math.abs(flat(a.s) - v) > 0.05 && i++ < 600) tick(a.w, cmd); return i / 60; };
const near = (got, want, by, what = '') => assert.ok(Math.abs(got - want) <= by, what + ': ' + got + ', not ' + want);

test('he runs at 9 m/s and sprints at 16, half a stick gives half of either, and crouched he goes half as fast as he runs', () => {
  near(go(world(), 3, { move: W }), 9, 1e-6, 'run'); near(go(world(), 3, FAST), 16, 1e-6, 'sprint'); near(go(world(), 3, { move: [0, 0.5] }), 4.5, 1e-6, 'half a stick'); near(go(world(), 3, { move: [0, 0.5], sprint: true }), 8, 1e-6, 'half a sprint');
  near(go(world(), 3, { ...FAST, tuck: true }), RUN * CROUCH.walk, 1e-6, 'crouched');
});
test('from standing he has his run in 0.4 s and his sprint within a second, and gains less the faster he goes', () => {
  near(until(world(), 9, { move: W }), 0.4, 0.05, 'run'); near(until(world(), 16, FAST), 0.97, 0.03, 'sprint');
  const a = world(), at = [0.2, 0.2, 0.2, 0.2].map(t => go(a, t, FAST)); for (let i = 2; i < 4; i++) assert.ok(at[i] - at[i - 1] < at[i - 1] - at[i - 2], at.join());
});
test('the sprint is only for a way forward, on whole legs: a little to the side is fine, sideways is a run and backward slower', () => {
  near(go(world(), 1.9, { ...FAST, move: [0.7071, 0.7071], aim: [-0.7071, 0, -0.7071], q: [0, 0.38268, 0, 0.92388] }), 16, 0.05, 'to the side of the look'); near(go(world(), 0.6, { ...FAST, move: [1, 0] }), 9, 1e-6, 'sideways'); near(go(world(), 1.5, { ...FAST, move: S }), G.back, 1e-6, 'backward'); near(go(world(), 1.5, { move: S }), 5.5, 1e-6);
  const a = world(); freezePart(a.s, 'legs', null); assert.ok(go(a, 3, FAST) < 9, 'legs frozen'); assert.equal(a.s.pace, 1);
});
test('letting the sprint go he loses 6 m/s in a second, and faster than any legs in a sprint, off a swing or a drop, only 1.5', () => {
  const a = world(); go(a, 3, FAST); near(go(a, 0.5, { move: W }), 13, 0.05); near(go(a, 0.7, { move: W }), 9, 1e-6);
  const b = world(); go(b, 1, FAST); b.s.vel.set(0, 0, -20); b.s.crawl.set(0, 0, -20); near(go(b, 0.5, FAST), 19.25, 0.01); near(go(b, 0.5, { move: W }), 16.25, 0.01, 'and with the sprint let go');
});
test('with no key he stops from a sprint in 0.45 s and 3.4 m, and the other way he brakes as hard before he builds up again', () => {
  const a = world(); go(a, 3, FAST); const z = a.s.pos.z; near(until(a, 0), 0.45, 0.03, 'seconds'); go(a, 0.1); near(z - a.s.pos.z, 3.4, 0.15, 'metres'); assert.equal(flat(a.s), 0);
  const b = world(); go(b, 3, FAST); let was = b.s.vel.z, least = 99; for (let i = 0; i < 60; i++) { tick(b.w, { move: S }); assert.ok(b.s.vel.z - was <= G.stop / 60 + 1e-6 && b.s.vel.z >= was - 1e-6); was = b.s.vel.z; least = Math.min(least, flat(b.s)); } assert.ok(least < 0.5 && b.s.vel.z > 5, 'he turned back');
});
test('a turn of 90 degrees at a sprint takes about half a second and at most a third of his speed, and at a run less time', () => {
  const turn = cmd => { const a = world(); go(a, 3, cmd); let least = 99, i = 0; while (a.s.vel.x < 0.999 * flat(a.s) && i++ < 200) { tick(a.w, { ...cmd, aim: [1, 0, 0], q: [0, -Math.SQRT1_2, 0, Math.SQRT1_2] }); least = Math.min(least, flat(a.s)); } return { t: i / 60, least }; };
  const fast = turn(FAST), run = turn({ move: W }); near(fast.t, 0.45, 0.08, 'sprint'); assert.ok(fast.least >= 16 * 2 / 3, 'kept ' + fast.least); assert.ok(run.t <= 0.32 && run.least > 8.4, JSON.stringify(run));
});
test('on flat ground no tick changes his speed over it by more than 1 m/s, whatever keys are pressed for a minute', () => {
  const a = world(), { w, s } = a; let r = 12345, held = {}, worst = 0, up = 0; const dice = () => (r = Math.imul(r, 1103515245) + 12345 & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 3600; i++) { if (i % 12 === 0) { const y = dice() * 6.283, shift = dice() < 0.5; held = { move: [Math.round(dice() * 2 - 1), Math.round(dice() * 2 - 1)], sprint: shift, grab: shift, tuck: dice() < 0.1, charge: dice() < 0.15 ? 0.2 : 0, aim: [Math.sin(y), 0, -Math.cos(y)], q: [0, -Math.sin(y / 2), 0, Math.cos(y / 2)] }; }
    // (Tuck only on his feet: in the air it is the roll's key, which turns his fall along the ground)
    if (!s.contact) held.tuck = false;
    // (put back in the middle of the street before he meets a wall)
    if (Math.abs(s.pos.x - X) > 3) s.pos.x = X; if (Math.abs(s.pos.z - 60) > 20) s.pos.z = 60;
    const x = s.vel.x, z = s.vel.z; tick(w, held); worst = Math.max(worst, Math.hypot(s.vel.x - x, s.vel.z - z)); if (!s.contact) up++; }
  assert.ok(worst <= 1, 'worst ' + worst); assert.ok(up > 60, 'he jumped too: ' + up);
});
test('a jump from a sprint covers about 12 m, and he lands running, with the keys still held, at the speed he left with', () => {
  const a = world(), { w, s } = a; go(a, 3, FAST); const z = s.pos.z; let off = false, least = 99, long = 0;
  for (let i = 0; i < 90; i++) { tick(w, { ...FAST, charge: i < 20 ? (i + 1) / 60 : 0 }); least = Math.min(least, flat(s)); if (s.pos.y > F + R + 0.05) off = true; else if (off && !long) long = z - s.pos.z; }
  near(long, 12.3, 0.8, 'metres'); assert.ok(least > 15.99, 'slowest ' + least); assert.equal(s.pace, 2); near(s.paceK, 1, 1e-6);
});
test('a sprint on his feet takes hold of nothing, and s.pace says standing, running or sprinting', () => {
  const a = world(), { w, s } = a, o = w.soldiers.find(x => x !== s); assert.equal(s.pace, 0); go(a, 1, { move: W }); assert.equal(s.pace, 1); near(s.paceK, 9 / 16, 1e-6);
  freezePart(o, 'torso', null); go(a, 1, FAST); assert.equal(s.pace, 2); o.pos.copy(s.pos).add({ x: 0, y: 0, z: -1.4 }); o.vel.set(0, 0, 0); tick(w, FAST); assert.equal(s.hold, null); go(a, 0.6); o.pos.copy(s.pos).add({ x: 0, y: 0, z: -1.4 }); o.vel.set(0, 0, 0); tick(w, { grab: true }); assert.equal(s.hold, o, 'and with no sprint he does');
});
test('a command\'s sprint is a yes or a no, and rooms of any other row play the same with it and without it', () => {
  assert.equal(sanitizeCommand({ sprint: 1 }).sprint, true); assert.equal(sanitizeCommand({}).sprint, false); assert.equal(emptyCommand().sprint, false);
  const run = (more, sprint) => { const a = world(more); let h = ''; for (let i = 0; i < 300; i++) { tick(a.w, { move: [i % 90 < 20 ? 1 : 0, i % 120 < 90 ? 1 : -1], grab: i % 70 > 50, charge: i % 100 > 80 ? 0.3 : 0, push: i % 100 === 0 ? { dir: [0, 0.6, -0.8], power: 0.5 } : null, sprint }); if (i % 20 === 0) h += stateHash(a.w); } return h; };
  for (const more of [{ moves: 'swing' }, { moves: 'forest' }, { gravity: 0 }]) assert.equal(run(more, true), run(more, false), JSON.stringify(more)); assert.notEqual(run({}, true), run({}, false));
});
