// Third person: where the view stands (heldview.js thirdPlace), so it never ends in your own helmet, and the crosshair's distance.
import test from 'node:test'; import assert from 'node:assert/strict';
import { clearAlong, thirdPlace, easeNear, THIRD } from '../src/client/heldview.js';

const reach = Math.hypot(THIRD.right, THIRD.up), HALF = [14, 14, 14];
// you look down -z with your head up, the eye at `eye`
const clearFrom = (eye, stars = []) => (side, out, want) => { const o = { x: THIRD.right * side / reach, y: THIRD.up / reach, z: 0 };
  return out == null ? clearAlong(eye, o, want, stars, HALF) : clearAlong({ x: eye.x + o.x * out, y: eye.y + o.y * out, z: eye.z }, { x: 0, y: 0, z: 1 }, want, stars, HALF); };

test('in the open the third-person view stands its whole way out and back, at the right shoulder', () => {
  const p = thirdPlace(clearFrom({ x: 0, y: 0, z: 0 }), 1, false); assert.equal(p.side, 1); assert.ok(Math.abs(p.out - reach) < 1e-9 && Math.abs(p.back - THIRD.back) < 1e-9); assert.equal(p.tight, false);
});

test('with a wall right behind you the view stays out at the shoulder, so your own helmet does not fill the screen', () => {
  for (const gap of [0.3, 0.6, 1, 1.5]) { const p = thirdPlace(clearFrom({ x: 0, y: 0, z: 14 - gap }), 1, false);
    assert.ok(p.out > reach - 1e-9, `${gap} m: ${p.out} out`); assert.ok(p.back <= gap - 0.3 + 1e-9, 'not through the wall'); assert.equal(p.tight, false); }
});

test('with a wall on your right the view goes to your left shoulder, stays while the right one is still short of room, and comes back in the open', () => {
  const p = thirdPlace(clearFrom({ x: 13.5, y: 0, z: 0 }), 1, false); assert.equal(p.side, -1); assert.ok(p.out > reach - 1e-9); assert.equal(thirdPlace(clearFrom({ x: 12.75, y: 0, z: 0 }), -1, false).side, -1, 'not to and fro at the edge'); assert.equal(thirdPlace(clearFrom({ x: 0, y: 0, z: 0 }), -1, false).side, 1);
});

test('in a corner with no room at either shoulder the view is your own eyes, and does not flicker at the edge of it', () => {
  const corner = { x: 0, y: 13.65, z: 13.6 }; assert.equal(thirdPlace(clearFrom(corner), 1, false).tight, true);
  const edge = gap => { const c = () => gap; return [false, true].map(was => thirdPlace((s, out) => out == null ? c() : 0, 1, was).tight); };
  assert.deepEqual(edge(0.6), [true, true]); assert.deepEqual(edge(0.85), [false, true]); assert.deepEqual(edge(1.1), [false, false]);
});

test('the crosshair does not jump when the aim goes from a man to the wall behind him, and is there within half a second', () => {
  let n = easeNear(0, 2, 1 / 60); assert.equal(n, 0.5); const first = easeNear(n, 25, 1 / 60); assert.ok(n - first < 0.1, 'one frame'); for (let i = 0; i < 30; i++) n = easeNear(n, 25, 1 / 60); assert.ok(Math.abs(n - 1 / 25) < 0.005); assert.equal(easeNear(0, undefined, 1 / 60), 1 / 90);
});
