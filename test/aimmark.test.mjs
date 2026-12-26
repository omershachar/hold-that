import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RING, ringScale, lowered } from '../src/client/aimmark.js';

test('the ring where a push would land never reaches more than four degrees from its middle, however near the wall is', () => {
  for (let d = 0.05; d < 120; d += 0.05) {
    const deg = Math.atan(RING.r * (1 + RING.pulse) * ringScale(d) / d) * 180 / Math.PI;
    assert.ok(deg <= 4 + 1e-9, `${deg.toFixed(2)} degrees at ${d.toFixed(2)} m`);
  }
});

test('the ring where a push would land is its full size far away and shrinks without a jump on the way in', () => {
  for (const d of [20, 40, 120]) assert.equal(ringScale(d), 1);
  for (let d = 0; d < 25; d += 0.01) { const step = ringScale(d + 0.01) - ringScale(d); assert.ok(step >= 0 && step < 0.001, `a step of ${step} at ${d.toFixed(2)} m`); }
});
test('the mark of a rope up a wall in his face stays in the picture, on that wall, and is the place itself once he looks up at it', () => {
  const at = { x: 1, y: 14, z: 0 }, eye = { x: 0, y: 0, z: 0 }, out = {}, D = Math.PI / 180;
  lowered(at, eye, 40 * D, out); assert.ok(out.x === 1 && out.z === 0 && Math.abs(Math.atan(out.y) / D - 34) < 1e-6); lowered(at, eye, 100 * D, out); assert.equal(out.y, 14); lowered(at, eye, -10 * D, out); assert.ok(out.y < 0);
});
