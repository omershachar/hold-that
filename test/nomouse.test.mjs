// Playing without a mouse (src/client/nomouse.js): the blade under a held look key, and the aim help.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrowOf, keyGuard, helpReach } from '../src/client/nomouse.js';
import { makeKeyLook } from '../src/client/keylook.js';
import { flickBuffer, noteLook, guardFlick } from '../src/client/swingdir.js';

const RAD = 0.0022, DEG = Math.PI / 180;
// a look key held this long with the guard up, 60 frames a second: where the blade was turned to, or null
function guardAfter(way, ms, across) { const K = makeKeyLook(), b = flickBuffer(); let got = null; K.step(0); K.press(way, 1); K.release(way, 1 + ms); for (let t = 1000 / 60; t < ms + 200; t += 1000 / 60) { K.step(t, across); noteLook(b, K.hand.yaw / RAD, -K.hand.pitch / RAD, t); got = guardFlick(b, t, keyGuard(across, RAD)) || got; } return got; }
test('with the guard up a short press of a look key follows him, and one held turns the blade that way, at any turn speed', () => {
  for (const across of [60, 140, 300]) for (const [way, to] of [['right', [1, 0]], ['left', [-1, 0]], ['up', [0, 1]], ['down', [0, -1]]]) { assert.equal(guardAfter(way, 120, across), null, way + across); assert.deepEqual(guardAfter(way, 600, across), to, way + across); }
});
test('the aim help for the look keys reaches far up and down, hardly to the sides, less through a scope, and never behind him', () => {
  const at = (x, y, d = 30) => [Math.sin(x * DEG) * Math.cos(y * DEG) * d, Math.sin(y * DEG) * d, -Math.cos(x * DEG) * Math.cos(y * DEG) * d], reach = (x, y, zoom) => helpReach([0, 0, -1], [0, 1, 0], at(x, y), 30, zoom);
  assert.ok(Math.abs(reach(0, 0) - 1) < 1e-9); for (const y of [12, -12]) assert.ok(reach(0, y) > 0); assert.ok(reach(0, 17) <= 0); assert.ok(reach(1, 0) > 0); for (const x of [3, -3]) assert.ok(reach(x, 0) <= 0); assert.ok(reach(0, 12, 0.25) <= 0); assert.ok(reach(180, 0) <= 0); assert.ok(reach(0, 3) > reach(0, 9));
});
test('the arrows walk a menu for everybody, and the keys he looks and moves with too when he plays without a mouse', () => {
  assert.deepEqual(arrowOf('ArrowDown'), [0, 1]); assert.deepEqual(arrowOf('ArrowLeft', 'grab'), [-1, 0]); assert.equal(arrowOf('KeyW'), null); assert.equal(arrowOf('Enter', 'fire'), null);
  for (const [a, to] of [['forward', [0, -1]], ['lookD', [0, 1]], ['left', [-1, 0]], ['lookR', [1, 0]]]) assert.deepEqual(arrowOf('KeyJ', a), to, a);
});
