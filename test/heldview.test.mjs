// The held pilot's view: it turns with the pair, less with the Motion setting down, and names the edge the hand holds from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { turnSince, withoutRoll, heldSide, clearAlong, gripEase, gripFront, GRIP_VIEW } from '../src/client/heldview.js';

const near = (a, b, d = 1e-9) => assert.ok(Math.abs(a - b) < d, `${a} vs ${b}`);
const q = (x, y, z, deg) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z).normalize(), deg * Math.PI / 180);

test('the turn since the last frame, put on the view, keeps a point turning with the pair where it was in the view', () => {
  const was = q(1, 2, 0.5, 40), step = q(0.3, -1, 2, 7), now = step.clone().multiply(was);
  const d = turnSince(new THREE.Quaternion(), now, was); near(d.angleTo(step), 0, 1e-7);
  // a view, and the holder 2 m off its left; both turn with the pair: he is where he was in it
  const view = q(0, 1, 0, 30), holder = new THREE.Vector3(-2, 0.4, -1);
  const seen = holder.clone().applyQuaternion(view.clone().invert());
  const view2 = d.clone().multiply(view), seen2 = holder.clone().applyQuaternion(d).applyQuaternion(view2.clone().invert());
  near(seen2.distanceTo(seen), 0, 1e-7);
});

test('the turn is taken the short way round, whichever sign the two quaternions carry', () => {
  const was = q(0, 1, 0, 10), now = q(0, 1, 0, 25); now.set(-now.x, -now.y, -now.z, -now.w);
  const d = turnSince({}, now, was); assert.ok(d.w > 0); near(2 * Math.acos(d.w) * 180 / Math.PI, 15, 1e-6);
});

test('with the Motion setting down the view still swings to follow the pair but does not roll about the crosshair', () => {
  const fwd = new THREE.Vector3(0, 0, -1), turn = q(0.2, 1, 0.7, 30), out = withoutRoll(new THREE.Quaternion(), turn, fwd);
  // the crosshair goes where the full turn sends it
  near(fwd.clone().applyQuaternion(out).distanceTo(fwd.clone().applyQuaternion(turn)), 0, 1e-7);
  // a pure roll about the crosshair is taken out whole, and a turn with no roll is kept whole
  near(withoutRoll({}, q(0, 0, 1, 50), fwd).w, 1, 1e-9);
  const yaw = q(0, 1, 0, 20), kept = withoutRoll(new THREE.Quaternion(), yaw, fwd); near(kept.angleTo(yaw), 0, 1e-7);
});

test('the edge named is the side the hand is on, in front of the view or behind it', () => {
  assert.equal(heldSide(1, 0.2), 'right'); assert.equal(heldSide(-3, 1), 'left'); assert.equal(heldSide(0.1, 0.9), 'top'); assert.equal(heldSide(0.2, -0.5), 'bottom'); assert.equal(heldSide(0, 0), 'bottom');
});

test('in a grip the view goes out over the shoulder as far as it wants in open room, and stops short of a star or the wall of the room behind it', () => {
  const eye = { x: 0, y: 0, z: 0 }, back = { x: 0, y: 0, z: 1 }, m = GRIP_VIEW.margin;
  near(clearAlong(eye, back, 1.7, [], 30), 1.7);
  // a star 1 m behind: the view stops its margin short of it; one off to the side does not stop it
  near(clearAlong(eye, back, 1.7, [{ min: { x: -1, y: -1, z: 1 }, max: { x: 1, y: 1, z: 3 } }], 30), 1 - m);
  near(clearAlong(eye, back, 1.7, [{ min: { x: 2, y: -1, z: 0 }, max: { x: 4, y: 1, z: 3 } }], 30), 1.7);
  // the room's wall 1.2 m behind, a box room and a ball room; and a star the eye is inside of is not counted
  near(clearAlong({ x: 0, y: 0, z: 8.8 }, back, 1.7, [], 10), 1.2 - m);
  near(clearAlong({ x: 0, y: 0, z: 8.8 }, back, 1.7, [], 100, 10), 1.2 - m);
  near(clearAlong(eye, back, 1.7, [{ min: { x: -1, y: -1, z: -1 }, max: { x: 1, y: 1, z: 1 } }], 30), 1.7);
});

test('the view goes out while the grip lasts and comes back after, more slowly with the Motion setting down', () => {
  let k = 0, c = 0; for (let i = 0; i < 30; i++) { k = gripEase(k, true, 1 / 60); c = gripEase(c, true, 1 / 60, false); }
  assert.ok(k > 0.9 && c > 0.6 && c < k, `${k} ${c}`);
  for (let i = 0; i < 120; i++) k = gripEase(k, false, 1 / 60); assert.ok(k < 0.01, `${k}`);
});

test('the view steps back all the way for a suit in front of you, part way for one beside you, and not at all for one behind, where it would go into him', () => {
  near(gripFront(1), 1); near(gripFront(0.6), 1); near(gripFront(GRIP_VIEW.side), 0); near(gripFront(-0.8), 0); near(gripFront(-1), 0);
  const a = gripFront(-0.2), b = gripFront(0); assert.ok(a > 0 && a < b && b < 1, `${a} ${b}`);
});
