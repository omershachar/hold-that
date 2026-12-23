import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawn, KEYS, KSIZE, KALL, cleanKeys, keyAt, keyRect, madeSize, fitAll, swapSides, sideOf } from '../src/client/touchkeys.js';

const S = { left: 0, top: 0, right: 844, bottom: 390 };
test('a button dragged anywhere is found again in the same place, at any size, with every button larger or smaller too', () => {
  for (let i = 0; i < 300; i++) { const s = 0.6 + (i % 13) / 10, all = 0.6 + (i % 10) / 10, w = drawn(55, s, all), r = { left: (i * 71) % (844 - w), top: (i * 29) % (390 - w), width: w, height: w };
    const b = keyRect(keyAt(r, S, s, all), 55, S, all); assert.ok(Math.abs(b.left - r.left) <= 1 && Math.abs(b.top - r.top) <= 1, JSON.stringify([r, b])); }
});
test('a button cannot leave the screen or go under the notch, on this phone or a smaller one', () => {
  const N = { left: 47, top: 0, right: 797, bottom: 369 }, p = keyAt({ left: -90, top: 900, width: 60, height: 60 }, N), r = keyRect(p, 60, N); assert.deepEqual([r.left, r.top], [47, 309]);
  const q = keyRect({ ax: 0, ay: 0, x: 3000, y: 3000, s: 1 }, 60, N); assert.deepEqual([q.left, q.top], [737, 309]);
});
test('what is stored cannot break the screen: an unknown button, a broken place and a wild size are put right, and the stick and Pause are never hidden', () => {
  assert.deepEqual(cleanKeys(null), { wide: null, tall: null }); assert.deepEqual(cleanKeys({ wide: 4, tall: { own: { nope: {} } } }), { wide: null, tall: null });
  const v = cleanKeys({ wide: { all: 99, own: { tFire: { ax: 1, ay: 1, x: 'a', y: -5, s: 50, off: 1 }, tPush: { ax: 0.5, ay: 1 }, stick: { ax: 0, ay: 1, x: 1, y: 1, s: 1, off: 1 }, tPause: { ax: 1, ay: 0, x: 1, y: 1, s: 1, off: 1 } } } }).wide;
  assert.equal(v.all, KALL.max); assert.deepEqual(v.own.tFire, { ax: 1, ay: 1, x: 0, y: 0, s: KSIZE.max, off: 1 }); assert.ok(!v.own.tPush && !v.own.stick.off && !v.own.tPause.off);
});
test('all the buttons grow together only as far as every one stays on the screen and on its own side', () => {
  const own = { stick: { ax: 0, ay: 1, x: 22, y: 10, s: 1 }, tNade: { ax: 0, ay: 1, x: 141, y: 199, s: 1 }, tFire: { ax: 1, ay: 1, x: 22, y: 10, s: 1 } }, k = fitAll(own, 1.5, S, 390); assert.ok(k > 1.2 && k <= 1.5, String(k));
  for (const [id, p] of Object.entries(own)) { const m = madeSize(id, 390), r = keyRect(p, m, S, k); assert.ok(p.ax ? r.left >= 422 : r.left + r.width <= 422); assert.ok(r.top >= 0); }
  // Pause stays in its corner while the stack under it grows: they never meet
  const up = { tPause: { ax: 1, ay: 0, x: 22, y: 8, s: 1 }, tReload: { ax: 1, ay: 1, x: 31, y: 159, s: 1 } }, q = fitAll(up, 1.5, S, 390), a = keyRect(up.tPause, 44, S, q), b = keyRect(up.tReload, madeSize('tReload', 390), S, q); assert.ok(q > 1 && a.top + a.height <= b.top + 12, String(q));
  assert.equal(fitAll(own, 0.7, S, 390), 0.7);
});
test('a hidden button does not hold the others back from growing, and two small sizes together never make one too small for a finger', () => {
  const own = { tFire: { ax: 1, ay: 1, x: 22, y: 10, s: 1 }, tKick: { ax: 1, ay: 1, x: 100, y: 10, s: 1 } }, k = fitAll({ ...own, tKick: { ...own.tKick, x: 98 } }, 1.5, S, 390), off = fitAll({ ...own, tKick: { ...own.tKick, x: 98, off: 1 } }, 1.5, S, 390); assert.ok(off >= k); assert.equal(off, 1.5);
  assert.ok(drawn(44, 0.6, 0.6) >= 34); assert.equal(drawn(60, 1.8, 1.5), 60 * 1.8);
});
test('swapping sides puts every button under the other hand but Pause, and swapping again puts them back', () => {
  const own = Object.fromEntries(KEYS.map((id, i) => [id, { ax: i % 2, ay: 1, x: i, y: i, s: 1 }])), t = swapSides(own); assert.equal(t.stick.ax, 1); assert.equal(t.tPause.ax, own.tPause.ax); assert.deepEqual(swapSides(t), own);
});
test('a phone on its side and standing up each have their own layout', () => { assert.equal(sideOf(844, 390), 'wide'); assert.equal(sideOf(390, 844), 'tall'); });
