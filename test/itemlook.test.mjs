// A sword drawn from its data (src/client/itemlook.js): where the rules have it, and as wide, as bowed and of the colours it says
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkItem } from '../src/sim/index.js';
import { swordGeometry, swordOfItem, GUARD_AT } from '../src/client/itemlook.js';
const make = (o = {}, look = {}) => checkItem({ name: 'hold:one', version: 1, length: 1.6, weight: 1, does: ['cut'], ...o, look }).item;
const points = it => { const a = swordGeometry(it).getAttribute('position'), out = []; for (let i = 0; i < a.count; i++) out.push([a.getX(i), a.getY(i), a.getZ(i)]); return out; };

test('the point of a drawn sword is as far from the hand as the rules have it, straight or bowed', () => {
  for (const length of [0.4, 1.6, 2.2]) for (const curve of [-0.25, 0, 0.2]) { const P = points(make({ length }, { curve })), tip = P.reduce((a, b) => b[2] < a[2] ? b : a); assert.ok(Math.abs(tip[2] + length) < 1e-6); assert.ok(Math.abs(tip[1]) < 0.01); }
});
test('the blade is as wide as its data says and the guard too, and the triangles face out', () => {
  const it = make({}, { width: 0.1, taper: 0, guard: { width: 0.4 } }), P = points(it), blade = P.filter(p => p[2] < -GUARD_AT - 0.1), most = (l, k) => Math.max(...l.map(p => p[k])), least = (l, k) => Math.min(...l.map(p => p[k]));
  assert.ok(Math.abs(most(blade, 1) - least(blade, 1) - 0.1) < 0.004); assert.ok(Math.abs(most(P, 1) - least(P, 1) - 0.4) < 1e-6);
  let v = 0; for (let i = 0; i < P.length; i += 3) { const [a, b, c] = [P[i], P[i + 1], P[i + 2]]; v += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; } assert.ok(v > 0, 'the volume inside is positive: ' + v);
});
test('two items that say the same are one geometry, and another colour is another', () => { assert.equal(swordOfItem(make()), swordOfItem(make())); assert.notEqual(swordOfItem(make()), swordOfItem(make({}, { color: '#ff0000' }))); });
