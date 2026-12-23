// Another soldier's gun points where his shots go, whatever his body is doing, and the hand that holds it stays outside his chest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { gunTurn, gunHand, GUN_AIM } from '../src/client/gunaim.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), dirs = []; for (let i = 0; i < 200; i++) { const y = 1 - 2 * (i + 0.5) / 200, r = Math.sqrt(1 - y * y), a = i * 2.39996; dirs.push(V(Math.cos(a) * r, y, Math.sin(a) * r)); }
const bodies = [new THREE.Quaternion(), ...[0.7, 1.9, 3.1].map(a => new THREE.Quaternion().setFromAxisAngle(V(1, 2, -0.5).normalize(), a))];

test('the gun points exactly along the shot from any body, tumbled or not, and straight over the head and past the feet too', () => {
  const q = new THREE.Quaternion(); for (const b of bodies) for (const d of [...dirs, V(0, 1, 0).applyQuaternion(b), V(0, -1, 0).applyQuaternion(b)]) { gunTurn(d, b, q); assert.ok(V(0, 0, 1).applyQuaternion(q).angleTo(d) < 1e-3); assert.ok(Math.abs(q.length() - 1) < 1e-6); }
});
test('aiming ahead, the gun stands as the body does and the hand is at its rest place', () => {
  const q = gunTurn(V(0, 0, 1), bodies[0], new THREE.Quaternion()); assert.ok(q.angleTo(bodies[0]) < 1e-6);
  assert.ok(gunHand(V(0.17, 0.36, 0.52), V(0.33, 0.47, 0.02), q, V(0, 0, 0)).distanceTo(V(0.17, 0.36, 0.52)) < 1e-6);
});
test('wherever he aims, the hand on the gun is never inside his chest', () => {
  const q = new THREE.Quaternion(), h = V(0, 0, 0); for (const d of dirs) { gunHand(V(0.17, 0.36, 0.52), V(0.33, 0.47, 0.02), gunTurn(d, bodies[0], q), h); assert.ok(Math.abs(h.x) >= GUN_AIM.half || Math.abs(h.z) >= GUN_AIM.front - 1e-9 || h.y >= 0.62, h.toArray().join()); }
});
