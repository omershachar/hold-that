// On the wall (src/client/wallwalk.js): the press that puts a player on a wall in a room with gravity, in its four ways.
import test from 'node:test'; import assert from 'node:assert/strict';
import { WALL, wayOf, newWall, wallAble, wallDown, wallUp, wallStep, wallGoes, wallTurns } from '../src/client/wallwalk.js';
import { READY, makeRunner, begunBy, MINE } from '../src/client/combos.js'; import { cleanKeys } from '../src/client/touchkeys.js';

const near = { x: 0, y: 0, z: -1 }, dt = 1 / 60, hold = S => { for (let i = 0; i < 3; i++) wallStep(S, { steep: true, dt }); };
test('the press does something only with a wall within reach, only where there is gravity, and never in the old way', () => {
  const S = newWall();
  assert.equal(wallAble(S, { way: 'a', gravity: true, near: null }), false); assert.equal(wallAble(S, { way: 'a', gravity: false, near }), false); assert.equal(wallAble(S, { way: 'd', gravity: true, near }), false);
  assert.equal(wallDown(S, { way: 'a', near: null }), null); assert.equal(S.on, false); assert.equal(wallDown(S, { way: 'a', gravity: false, near }), null);
  for (const way of ['a', 'b', 'c']) assert.equal(wallAble(newWall(), { way, gravity: true, near }), true); assert.equal(wayOf('x'), 'a'); assert.equal(wayOf('c'), 'c');
});
test('a press puts you on the wall at once and the same press takes you off, with no wall needed to let go', () => {
  const S = newWall(); assert.equal(wallDown(S, { way: 'a', near }), 'on'); assert.equal(S.on, true); assert.deepEqual(S.to, [0, 0, -1]); assert.equal(wallUp(S, { way: 'a' }), null); assert.equal(S.on, true);
  hold(S); assert.equal(wallAble(S, { way: 'a', gravity: true, near: null }), true); assert.equal(wallDown(S, { way: 'a', near: null }), 'off'); assert.equal(S.on, false);
});
test('held, you are on the wall only while the press is held', () => {
  const S = newWall(); assert.equal(wallDown(S, { way: 'c', near }), 'on'); assert.equal(wallDown(S, { way: 'c', near }), null); assert.equal(S.on, true); assert.equal(wallUp(S, { way: 'c' }), 'off'); assert.equal(S.on, false); assert.equal(wallUp(S, { way: 'c' }), null);
});
test('leaving the wall ends it: after a quarter of a second off it, and a ledge rounded in less does not', () => {
  const S = newWall(); wallDown(S, { way: 'a', near }); assert.equal(wallGoes(S), true); wallStep(S, { steep: true, dt }); wallStep(S, { steep: false, dt }); assert.equal(wallGoes(S), true, 'a touch in passing is not a hold'); hold(S); assert.equal(wallGoes(S), false);
  for (let i = 0; i < 10; i++) assert.equal(wallStep(S, { steep: false, dt }), false); hold(S); let ended = false, n = 0; while (!ended && n < 100) { ended = wallStep(S, { steep: false, dt }); n++; }
  assert.equal(ended, true); assert.ok(Math.abs(n * dt - WALL.off) < 2 * dt); assert.equal(S.on, false);
});
test('a press whose wall is never reached gives up by itself', () => {
  const S = newWall(); wallDown(S, { way: 'a', near }); let n = 0; while (S.on && n < 100) { wallStep(S, { steep: false, dt }); n++; } assert.ok(Math.abs(n * dt - WALL.go) < 2 * dt);
});
test('only the turning way turns the view, and only once the wall is held', () => {
  const S = newWall(); wallDown(S, { way: 'b', near }); assert.equal(wallTurns(S, 'b'), false); hold(S); assert.equal(wallTurns(S, 'b'), true); assert.equal(wallTurns(S, 'a'), false); assert.equal(wallTurns(S, 'c'), false);
  wallDown(S, { way: 'b', near }); assert.equal(wallTurns(S, 'b'), false);
});
test('the wall is a ready-made combo begun by Shift and C, held as long as the player holds it, and refused with no wall in reach', () => {
  const r = READY.find(q => q.n === 'wall'); assert.deepEqual(r.key, ['ShiftLeft', 'KeyC']); assert.deepEqual(r.c, [{ id: 'xWall', h: MINE }]);
  const G = cleanKeys({ groups: [{ k: 0, n: 'Wall', i: r.i, all: 1, c: r.c, key: r.key }] }).groups; assert.deepEqual(G[0].c, r.c); assert.deepEqual(G[0].key, r.key);
  assert.equal(begunBy(G, 'key', 'KeyC', c => c === 'ShiftLeft'), G[0]); assert.equal(begunBy(G, 'key', 'KeyC', () => false), null);
  const S = newWall(), said = []; let wall = null; const way = 'c';
  const run = makeRunner({ able: id => id !== 'xWall' || wallAble(S, { way, gravity: true, near: wall }), canOrder: () => true, order() { }, down: () => said.push(wallDown(S, { way, near: wall })), up: () => said.push(wallUp(S, { way })) });
  run.start(G[0]); assert.deepEqual(said, []); assert.equal(run.busy, false); // (no wall: the press is not made at all)
  wall = near; run.start(G[0]); assert.deepEqual(said, ['on']); run.tick(2); assert.equal(S.on, true); run.release(0); run.tick(0.1); assert.deepEqual(said, ['on', 'off']); assert.equal(S.on, false);
});
