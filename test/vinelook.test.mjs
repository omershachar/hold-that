import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newVine, stepVine, vineRows, VINELOOK } from '../src/client/vinelook.js';

const rows = V => { const L = []; vineRows(V, (i, x, y, z) => L.push([x, y, z])); return L; }, gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), long = L => L.slice(1).reduce((n, p, i) => n + gap(p, L[i]), 0);

test('a vine nobody has hangs straight down to where the rules end it, and nothing of it is drawn again', () => {
  const V = newVine(40), L = rows(V); assert.equal(L.length, VINELOOK.rows); assert.ok(gap(L[0], [0, 0, 0]) < 1e-9); assert.ok(gap(L.at(-1), [0, -40, 0]) < 1e-6); assert.equal(stepVine(V, null, 1 / 60), false);
});

test('a vine with a hand on it goes through that hand, straight above it and down under it, and is as long as before', () => {
  const V = newVine(40), hand = [12, -16, 5]; for (let i = 0; i < 60; i++) assert.equal(stepVine(V, hand, 1 / 60), true); const L = rows(V);
  assert.ok(gap(L[VINELOOK.over], hand) < 1e-6); assert.ok(Math.abs(long(L) - 40) < 0.5, String(long(L))); const end = L.at(-1); assert.ok(end[1] < hand[1] - 15, 'the rest hangs'); assert.ok(Math.hypot(end[0] - hand[0], end[2] - hand[2]) < 1.5, 'under his hand');
});

test('a vine taken or let go never jumps, and it swings itself to rest', () => {
  const V = newVine(40); let was = rows(V), most = 0; const see = () => { const L = rows(V); L.forEach((p, i) => { most = Math.max(most, gap(p, was[i])); }); was = L; };
  for (let i = 0; i < 90; i++) { const a = -0.06 + i * 0.008; stepVine(V, [Math.sin(a) * 20, -Math.cos(a) * 20, 0], 1 / 60); see(); } assert.ok(most < 1.6, `taken: ${most} m in a frame`); most = 0;
  let n = 0; while (stepVine(V, null, 1 / 60)) { see(); assert.ok(++n < 3000, 'it comes to rest'); } assert.ok(n > 60); assert.ok(most < 2, `let go: ${most} m in a frame`); assert.ok(gap(rows(V).at(-1), [0, -40, 0]) < 1e-6);
});

test('a vine that lies round a bough goes through every bend and the hand, and hangs on under it', () => {
  const V = newVine(40), way = [[3, -6, 0], [3, -7, 1]], hand = [-4, -16, 2]; for (let i = 0; i < 30; i++) stepVine(V, hand, 1 / 60, way); const L = rows(V); assert.equal(L.length, VINELOOK.rows); [[0, 0, 0], ...way, hand].forEach((p, i) => assert.ok(gap(L[i], p) < 1e-6, `row ${i}`)); assert.ok(L.flat().every(Number.isFinite)); assert.ok(Math.abs(long(L) - 40) < 0.6, String(long(L))); assert.ok(L.at(-1)[1] < hand[1] - 10);
  stepVine(V, null, 1 / 60); assert.ok(rows(V).flat().every(Number.isFinite), 'let go'); for (let i = 0; i < 5; i++) stepVine(V, hand, 1 / 60, Array.from({ length: 6 }, (_, i) => [i, -i - 1, 0])); assert.ok(rows(V).length === VINELOOK.rows && rows(V).flat().every(Number.isFinite), 'the most bends there are');
});
