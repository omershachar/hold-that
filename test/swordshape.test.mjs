import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bladeShape, hiltBoxes, BLADE, HILT } from '../src/client/swordshape.js';

const xyz = pos => Array.from({ length: pos.length / 3 }, (_, i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);

test('the blade is one unit long, from the guard at -0.5 to a single point at 0.5, so a drawing stretches it to the sword length along its length only', () => {
  const v = xyz(bladeShape().pos), ys = v.map(p => p[1]);
  assert.equal(Math.min(...ys), -0.5); assert.equal(Math.max(...ys), 0.5);
  for (const p of v.filter(p => p[1] === 0.5)) assert.deepEqual(p.map(Math.abs), [0, 0.5, 0]);
});

test('the blade is slimmer than the unit across it and narrows from the guard toward the point', () => {
  const v = xyz(bladeShape().pos), widthAt = y => Math.max(...v.filter(p => p[1] === y).map(p => Math.abs(p[2]) * 2));
  assert.ok(widthAt(-0.5) <= 1 && widthAt(-0.5) === BLADE.base);
  assert.ok(widthAt(0.5 - BLADE.point) < widthAt(-0.5));
  assert.ok(Math.max(...v.map(p => Math.abs(p[0]) * 2)) < widthAt(-0.5), 'thinner than it is wide');
});

test('every face of the blade faces outward, so none is culled away', () => {
  const { pos, idx } = bladeShape(), v = xyz(pos);
  for (let k = 0; k < idx.length; k += 3) {
    const [a, b, c] = [v[idx[k]], v[idx[k + 1]], v[idx[k + 2]]], u = b.map((x, i) => x - a[i]), w = c.map((x, i) => x - a[i]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const mid = [0, 1, 2].map(i => (a[i] + b[i] + c[i]) / 3), out = [mid[0], 0, mid[2]];
    if (Math.hypot(...n) < 1e-12) continue; // a sliver where the point closes
    if (k >= idx.length - 6) assert.ok(n[1] < 0, 'the end at the guard faces back'); else assert.ok(n[0] * out[0] + n[2] * out[2] > 0, `face ${k / 3} faces in`);
  }
});

test('the hilt has its guard at the end the blade starts from, wider than the grip, and stays inside one unit of length', () => {
  const boxes = hiltBoxes(), guard = boxes.find(([, d]) => d[2] === HILT.guard);
  assert.ok(guard); assert.ok(Math.abs(guard[0][1] + guard[1][1] / 2 - 0.5) < 1e-9, 'its front face is at 0.5, where the blade starts');
  assert.ok(HILT.guard > HILT.grip * 3);
  for (const [c, d] of boxes) assert.ok(c[1] + d[1] / 2 <= 0.5 + 1e-9 && c[1] - d[1] / 2 >= -0.6);
});
