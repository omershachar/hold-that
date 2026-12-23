// The body in weightless flight and the feet in a step to the side (src/client/motion.js): what is drawn, never a rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { glideOf, GLIDE, strideFoot, strideLen, strideStep } from '../src/client/motion.js';

const up = { x: 0, y: 1, z: 0 }, zero = { x: 0, y: 0, z: 0 }, len = v => Math.hypot(v.x, v.y, v.z);

test('the jets tip the body the way they shove it, coasting keeps a little of it, and a body at rest is upright', () => {
  const jet = glideOf({}, { x: 0, y: 0, z: -6 }, zero, up), coast = glideOf({}, zero, { x: 0, y: 0, z: -5 }, up), rest = glideOf({}, zero, zero, up);
  assert.ok(jet.z < -0.15, 'toward the shove'); assert.ok(coast.z < -0.03 && len(coast) < len(jet), 'less of it, the same way'); assert.equal(len(rest), 0);
});

test('no speed and no bump tips the body further than a cut can still find it, and a shove along the spine tips nothing', () => {
  assert.ok(len(glideOf({}, { x: 60, y: 0, z: 0 }, { x: 24, y: 0, z: 0 }, up)) <= GLIDE.most + 1e-9);
  assert.ok(len(glideOf({}, { x: 0, y: 6, z: 0 }, { x: 0, y: 9, z: 0 }, up)) < 1e-9);
});

test('a foot that is down goes back exactly as fast as the ground, in a step ahead and in a short one to the side', () => {
  for (const short of [1, 0.45]) { const v = 6, dt = 1 / 240; let p = 0, seen = 0, was = null; for (let i = 0; i < 480; i++) { const f = strideFoot(p, v, {}, short); if (was && !f.lift && !was.lift && f.x < was.x) { assert.ok(Math.abs((was.x - f.x) / dt - v) < 0.01, `${short}: ${(was.x - f.x) / dt}`); seen++; } was = f; p = strideStep(p, v, dt); } assert.ok(seen > 10, strideLen(v) + ' m a stride'); }
});
