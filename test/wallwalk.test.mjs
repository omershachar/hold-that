// On the wall (src/client/wallwalk.js): the press that puts a player on a wall in a room with gravity. One way of it.
import test from 'node:test'; import assert from 'node:assert/strict';
import { WALL, wallLean, newWall, wallAble, wallDown, wallStep, wallGoes } from '../src/client/wallwalk.js';
import { READY, makeRunner, begunBy, wallMoved, MINE } from '../src/client/combos.js'; import { cleanKeys } from '../src/client/touchkeys.js';

const near = { x: 0, y: 0, z: -1 }, dt = 1 / 60, hold = S => { for (let i = 0; i < 3; i++) wallStep(S, { steep: true, dt }); };
test('the press does something only with a wall within reach, and only where there is gravity', () => {
  const S = newWall();
  assert.equal(wallAble(S, { gravity: true, near: null }), false); assert.equal(wallAble(S, { gravity: false, near }), false); assert.equal(wallAble(S, { gravity: true, near }), true);
  assert.equal(wallDown(S, { near: null }), null); assert.equal(S.on, false); assert.equal(wallDown(S, { gravity: false, near }), null); assert.equal(S.on, false);
});
test('a press puts you on the wall at once and the same press takes you off, with no wall needed to let go', () => {
  const S = newWall(); assert.equal(wallDown(S, { near }), 'on'); assert.equal(S.on, true);
  hold(S); assert.equal(wallAble(S, { gravity: true, near: null }), true); assert.equal(wallDown(S, { near: null }), 'off'); assert.equal(S.on, false);
});
test('against a wall the press leans him into it for three ticks at most, and not for one tick once a hand is on it', () => {
  const S = newWall(); wallDown(S, { near }); let n = 0; for (let i = 0; i < 10; i++) { wallStep(S, { steep: false, dt }); if (wallGoes(S)) n++; } assert.equal(n, WALL.lean); assert.ok(WALL.lean <= 3);
  const T = newWall(); wallDown(T, { near }); wallStep(T, { steep: false, dt }); assert.equal(wallGoes(T), true); wallStep(T, { steep: true, hand: false, dt }); assert.equal(wallGoes(T), true, 'a crawl on it is not a hand on it yet');
  wallStep(T, { steep: true, hand: true, dt }); assert.equal(wallGoes(T), false); wallStep(T, { steep: false, dt }); assert.equal(wallGoes(T), false, 'and it never leans again');
  assert.equal(wallGoes(newWall()), false);
});
test('leaving the wall ends it: after a quarter of a second off it, and a ledge rounded in less does not', () => {
  const S = newWall(); wallDown(S, { near }); wallStep(S, { steep: true, dt }); wallStep(S, { steep: false, dt }); assert.equal(S.had, false, 'a touch in passing is not a hold'); hold(S); assert.equal(S.had, true);
  for (let i = 0; i < 10; i++) assert.equal(wallStep(S, { steep: false, dt }), false); hold(S); let ended = false, n = 0; while (!ended && n < 100) { ended = wallStep(S, { steep: false, dt }); n++; }
  assert.equal(ended, true); assert.ok(Math.abs(n * dt - WALL.off) < 2 * dt); assert.equal(S.on, false);
});
test('a press whose wall is never reached gives up by itself', () => {
  const S = newWall(); wallDown(S, { near }); let n = 0; while (S.on && n < 100) { wallStep(S, { steep: false, dt }); n++; } assert.ok(Math.abs(n * dt - WALL.go) < 2 * dt);
});
test('Shift, Ctrl and C give the wall press, Shift and C alone no longer do, and a wall combo kept on Shift and C moves to the three keys', () => {
  const r = READY.find(q => q.n === 'wall'), G = cleanKeys({ groups: [{ k: 0, n: 'Wall', i: r.i, all: 1, c: r.c, key: r.key }, { k: 1, n: 'Duck', c: [{ id: 'tTuck' }], key: ['ControlLeft', 'KeyC'] }] }).groups, held = (...on) => c => on.includes(c);
  assert.deepEqual(G[0].key, ['ShiftLeft', 'ControlLeft', 'KeyC']); assert.equal(begunBy(G, 'key', 'KeyC', held('ShiftLeft', 'ControlLeft')), G[0]);
  assert.equal(begunBy(G, 'key', 'KeyC', held('ShiftLeft')), null, 'Shift and C are the regular moves\' again'); assert.equal(begunBy(G, 'key', 'KeyC', held()), null); assert.equal(begunBy(G, 'key', 'KeyC', held('ControlLeft')), G[1], 'Ctrl and C are another press');
  for (const key of [['ControlLeft'], ['ShiftLeft', 'ControlLeft'], ['ShiftLeft', 'KeyC', 'ControlLeft'], ['ShiftLeft', 'AltLeft', 'KeyC'], ['ShiftLeft', 'ShiftLeft', 'KeyC'], ['KeyA', 'KeyB', 'KeyC', 'KeyD']]) assert.equal(cleanKeys({ groups: [{ k: 0, key }] }).groups[0].key, undefined, 'Ctrl is only ever held: ' + key);
  assert.equal(cleanKeys({ groups: [{ k: 0, pad: [4, 5, 2] }] }).groups[0].pad, undefined);
  const old = [{ k: 0, c: r.c, key: ['ShiftLeft', 'KeyC'] }, { k: 1, c: [{ id: 'tTuck' }], key: ['ShiftLeft', 'KeyC'] }]; assert.equal(wallMoved(old), 1); assert.deepEqual(old[0].key, r.key); assert.deepEqual(old[1].key, ['ShiftLeft', 'KeyC'], 'a combo of his own on Shift and C stays'); assert.equal(wallMoved(old), 0);
});
test('the wall is a ready-made combo begun by Shift, Ctrl and C, on at the press, kept when the keys are let go, and refused with no wall in reach', () => {
  const r = READY.find(q => q.n === 'wall'); assert.deepEqual(r.key, ['ShiftLeft', 'ControlLeft', 'KeyC']); assert.deepEqual(r.c, [{ id: 'xWall', h: MINE }]);
  const G = cleanKeys({ groups: [{ k: 0, n: 'Wall', i: r.i, all: 1, c: r.c, key: r.key }] }).groups; assert.deepEqual(G[0].c, r.c); assert.deepEqual(G[0].key, r.key);
  assert.equal(begunBy(G, 'key', 'KeyC', c => c === 'ShiftLeft' || c === 'ControlLeft'), G[0]); assert.equal(begunBy(G, 'key', 'KeyC', () => false), null);
  const S = newWall(), said = []; let wall = null;
  const run = makeRunner({ able: id => id !== 'xWall' || wallAble(S, { gravity: true, near: wall }), canOrder: () => true, order() { }, down: () => said.push(wallDown(S, { near: wall })), up: () => said.push('up') });
  run.start(G[0]); assert.deepEqual(said, []); assert.equal(run.busy, false); // (no wall: the press is not made at all)
  wall = near; run.start(G[0]); assert.deepEqual(said, ['on']); run.tick(2); assert.equal(S.on, true); run.release(0); run.tick(0.1); assert.equal(S.on, true, 'letting the keys go leaves him on the wall');
});
test('from a step away the press walks him in for as long as the way there takes and no longer, and a key of his own away from the wall ends it', () => {
  const walk = gap => { const S = newWall(); wallDown(S, { near, gap }); let x = 0, v = 0, n = 0, on = false; for (let i = 0; i < 60 && S.on && !on; i++) { wallStep(S, { steep: false, dt }); if (wallGoes(S)) { n++; v += WALL.acc * dt; } x += v * dt; on = x >= gap; } assert.ok(on, 'he gets there from ' + gap); wallStep(S, { steep: true, dt }); assert.equal(wallGoes(S), false); return n; };
  for (const gap of [0.05, 0.25, 0.45, WALL.reach]) { const n = walk(gap); assert.ok(n <= wallLean(gap) && wallLean(gap) * dt < 0.36, gap + ' m: ' + n + ' ticks of ' + wallLean(gap)); }
  assert.ok(WALL.reach >= 0.7 && wallLean(0.1) === WALL.lean && wallLean(0.25) < wallLean(0.7));
  const S = newWall(); wallDown(S, { near, gap: 0.6 }); wallStep(S, { steep: false, dt }); assert.equal(wallGoes(S), true); assert.equal(wallStep(S, { steep: false, away: true, dt }), true); assert.equal(S.on, false); assert.equal(wallGoes(S), false);
  const E = newWall(); wallDown(E, { near, gap: 0.7 }); wallStep(E, { steep: false, dt }); let more = 0; for (let i = 0; i < 9; i++) { wallStep(E, { steep: true, hand: false, dt }); if (wallGoes(E)) more++; } assert.ok(more <= 3, 'at the wall sooner than thought, he is not walked up it: ' + more);
  const H = newWall(); wallDown(H, { near }); hold(H); assert.equal(wallStep(H, { steep: true, away: true, dt }), false, 'on the wall his keys climb, whichever way'); assert.equal(H.on, true);
});
