import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 as V } from 'three';
import { bearing, turned, placeMarks, SPAN } from '../src/client/compass.js';

const look = new V(0, 0, -1), right = new V(1, 0, 0), up = new V(0, 1, 0);
test('a thing to your right has a bearing to the right, and one well over you says so', () => {
  assert.ok(bearing(new V(10, 0, -10), look, right, up).b > 0.7); assert.ok(bearing(new V(-10, 0, -10), look, right, up).b < -0.7);
  assert.equal(bearing(new V(0, 9, -10), look, right, up).level, 1); assert.equal(bearing(new V(0, -9, -10), look, right, up).level, -1); assert.equal(bearing(new V(0, 2, -40), look, right, up).level, 0);
});
test('the ticks slide by exactly what you turn, at any roll', () => {
  for (let i = 0; i < 20; i++) { const q = new Quaternion(Math.sin(i), Math.cos(i * 2), Math.sin(i * 3), 1).normalize(), t = (i - 10) / 30, u = up.clone().applyQuaternion(q), n = new Quaternion().setFromAxisAngle(u, -t).multiply(q);
    assert.ok(Math.abs(turned(look.clone().applyQuaternion(q), look.clone().applyQuaternion(n), right.clone().applyQuaternion(n)) - t) < 1e-9); }
});
test('labels never print over each other: the less important one takes the next row, or keeps only its pip', () => {
  const marks = ['a', 'b', 'c', 'd'].map((name, i) => ({ name, b: i * 0.02, w: 80 })), got = placeMarks(marks, 400);
  assert.deepEqual(got.map(m => m.row), [0, 1, -1, -1]); assert.equal(got.length, 4);
  for (let i = 0; i < 200; i++) { const r = placeMarks(Array.from({ length: 9 }, (_, j) => ({ b: Math.sin(i * 7 + j * 3) * 3, w: 30 + (i * j) % 70, keep: j < 2 })), 420);
    for (const a of r) for (const b of r) if (a !== b && a.row >= 0 && a.row === b.row) assert.ok(Math.abs(a.tx - b.tx) >= (a.w + b.w) / 2); for (const a of r) if (a.row >= 0) assert.ok(a.tx - a.w / 2 >= 0 && a.tx + a.w / 2 <= 420); }
});
test('a gate behind you stays at the end it is nearest; a squad behind you is left out', () => {
  const r = placeMarks([{ b: SPAN + 0.3, w: 60, keep: true }, { b: -SPAN - 0.3, w: 60 }], 400); assert.equal(r.length, 1); assert.equal(r[0].end, 1); assert.equal(r[0].x, 400);
});
