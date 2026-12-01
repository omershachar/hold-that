// Blood (src/client/blood.js): pooled, capped, a third of it at Low, drops that fall and stain the ground and are gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBlood, setCap, spray, stepBlood, stainScale, alive, BLOOD } from '../src/client/blood.js';

const flat = () => 0, at = { x: 0, y: 2, z: 0 }, up = { x: 0, y: 1, z: 0 };
test('however much is sprayed, the drops never pass the pool, and Low uses a third of it', () => {
  const B = makeBlood(); for (let i = 0; i < 50; i++) spray(B, at, up, 40, 4, 2); assert.equal(alive(B), BLOOD.drops);
  const L = makeBlood(); setCap(L, 0); for (let i = 0; i < 50; i++) spray(L, at, up, 40, 4, 2); assert.equal(alive(L), Math.floor(BLOOD.drops / 3));
});
test('drops fall and die on the ground, leaving stains that spread, stay and go', () => {
  const B = makeBlood(); spray(B, at, up, 30, 3, 1); for (let i = 0; i < 240; i++) stepBlood(B, 1 / 60, flat);
  assert.equal(alive(B), 0, 'all landed or gone'); let stains = 0; for (let k = 0; k < B.ns; k++) if (B.sage[k] < 1e8) { stains++; assert.ok(Math.abs(B.spos[k * 3 + 1] - 0.03) < 1e-6, 'on the ground'); } assert.ok(stains > 5 && stains <= 30, `${stains} stains`);
  assert.equal(stainScale(0, 1), 0); assert.equal(stainScale(1, 1), 1); assert.equal(stainScale(BLOOD.stainLife, 1), 0);
});
test('with gore off nothing stains', () => { const B = makeBlood(); B.stainsOn = false; spray(B, at, up, 30, 3, 1); for (let i = 0; i < 240; i++) stepBlood(B, 1 / 60, flat); for (let k = 0; k < B.ns; k++) assert.ok(B.sage[k] > 1e8); });
