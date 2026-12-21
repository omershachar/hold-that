import test from 'node:test';
import assert from 'node:assert/strict';
import { shotCam, SHOT, SHOTS, middle } from '../src/client/shots.js';

const sub = { pos: [10, 0, 0], vel: [3, 0, 0], fwd: [0, 0, 1], up: [0, 1, 0] };
const near = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);

test('the orbit shot stands behind the body along the look, as far as asked, and looks at it', () => {
  const c = shotCam('orbit', sub, { look: [1, 0, 0], dist: 6 }); assert.ok(near(c.p, [4, 0, 0])); assert.ok(near(c.t, sub.pos)); assert.equal(c.hide, false);
  assert.ok(near(shotCam('orbit', sub, { look: [1, 0, 0], dist: 999 }).p, [10 - SHOT.orbit.far, 0, 0]));
});
test('the chase shot is behind the flight and above it, and eases after its last place without crossing a cut', () => {
  const c = shotCam('chase', sub); assert.ok(near(c.p, [3, 2, 0])); assert.ok(near(c.t, sub.pos));
  assert.ok(near(shotCam('chase', sub, { prev: [1, 2, 0], was: 'chase' }).p, [1.5, 2, 0])); assert.ok(near(shotCam('chase', sub, { prev: [1, 2, 0], was: 'wide' }).p, [3, 2, 0]));
  assert.ok(near(shotCam('chase', { ...sub, vel: [0, 0, 0] }).p, [10, 2, -7]));
});
test('the close shot circles the body at 4 m and the wide one circles the middle of everyone', () => {
  const c = shotCam('close', sub, { t: 0 }); assert.ok(near(c.p, [14, 0.8, 0]));
  const w = shotCam('wide', sub, { t: 0, center: middle([[0, 0, 0], [10, 0, 10]]) }); assert.ok(near(w.t, [5, 0, 5])); assert.ok(near(w.p, [47, 14, 5]));
});
test('from the eyes the camera looks where the body faces and leaves the body undrawn', () => {
  const c = shotCam('fp', sub); assert.ok(near(c.p, [10, SHOT.eye, 0])); assert.ok(near(c.t, [10, SHOT.eye, 1])); assert.equal(c.hide, true);
  for (const k of SHOTS) assert.ok(shotCam(k, sub, { look: [0, 0, 1] }).p.every(Number.isFinite), k);
});
