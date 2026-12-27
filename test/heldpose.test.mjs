// The player's body between three policemen, seen from outside (src/client/heldpose.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { solveArm } from '../src/client/rig.js';
import { HELD, heldRole, newHeld, stepHeld, heldFace, heldBend, heldHand, heldPole, heldGrip, holderArm, holderHand } from '../src/client/heldpose.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), SH = i => V((i ? 1 : -1) * 0.33, 0.47, 0.02), UPPER = 0.31, FORE = 0.3;

test('he is a man held on his feet between them, not in the car, and only the two at his sides hold his arms', () => {
  const me = {}, a = {}, b = {}, c = {}, C = { phase: 'caught', stage: 'march', holders: [a, b, c] };
  assert.deepEqual([me, a, b, c, {}].map(s => heldRole(C, s, me)), [1, 2, 2, 0, 0]);
  for (const stage of ['hold', 'march', 'out', 'walk', 'open']) assert.equal(heldRole({ ...C, stage }, me, me), 1, stage);
  for (const stage of ['load', 'fly', 'thrown']) assert.equal(heldRole({ ...C, stage }, me, me), 0, stage);
  assert.equal(heldRole({ ...C, phase: 'run' }, me, me), 0); assert.equal(heldRole({ ...C, phase: 'jail' }, a, me), 0); assert.equal(heldRole(undefined, me, me), 0);
});

test('the pose comes over a moment and is gone a moment after they let him go', () => {
  const H = newHeld(); stepHeld(H, 1, 1 / 60); assert.ok(H.man > 0 && H.man < 0.5, 'not there at once');
  for (let i = 0; i < 60; i++) stepHeld(H, 1, 1 / 60); assert.ok(H.man > 0.99 && H.cop === 0);
  let left = H; for (let i = 0; i < 90 && left; i++) left = stepHeld(H, 0, 1 / 60); assert.equal(left, null);
});

test('his chest is turned the way they walk, whichever way that is', () => {
  const q = new THREE.Quaternion();
  for (const d of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0.6, 0, -0.8]]) { const f = V(0, 0, 1).applyQuaternion(heldFace(V(...d), q)); assert.ok(f.distanceTo(V(...d)) < 1e-9, d + ' gave ' + f.toArray()); assert.ok(Math.abs(V(0, 1, 0).applyQuaternion(q).y - 1) < 1e-9, 'upright'); }
});

test('his upper arms are out to his sides, and a policeman half a step ahead at each side has his near hand on one', () => {
  for (let i = 0; i < 2; i++) { const sd = i ? 1 : -1, el = V(), hd = V(); solveArm(SH(i), heldHand(i, V()), heldPole(i, V()), UPPER, FORE, el, hd);
    const up = el.clone().sub(SH(i)); assert.ok(up.x * sd > 0.24, 'the elbow of arm ' + i + ' is ' + up.x * sd + ' m out'); assert.ok(up.x * sd > Math.abs(up.y) && up.x * sd > Math.abs(up.z), 'more out than down or back'); assert.ok(hd.y < el.y, 'the forearm hangs');
    // the policeman: the rules put him 0.95 m to that side and 0.4 m ahead (ARREST.side), facing the same way; the man's trunk is folded toward him
    const grip = heldGrip(SH(i), el, V()).applyAxisAngle(V(1, 0, 0), heldBend(0)), p = grip.clone().sub(V(sd * 0.95, 0, 0.4)), arm = holderArm(p);
    assert.equal(arm, 1 - i, 'the arm on the man\'s side'); const h = holderHand(p, arm, V()); assert.ok(Math.abs(h.distanceTo(p) - HELD.skin) < 1e-9, 'on the arm, not in it'); assert.ok(h.distanceTo(SH(arm)) < UPPER + FORE, 'his hand gets there'); }
  assert.equal(holderArm(V(1.4, 0.4, 0)), -1, 'a man too far off is not reached for');
});

test('pulling against them he rears up', () => { assert.ok(heldBend(0) > 0.3); assert.ok(heldBend(1) < heldBend(0) / 2); assert.ok(heldBend(1) >= 0); });
