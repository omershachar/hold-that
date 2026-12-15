import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roundsView } from '../src/client/roundsview.js';
import { changePlan } from '../src/sim/ammo.js';
import { AMMO } from '../src/sim/index.js';

test('the count is the magazine in the weapon, the spares are beside it fullest first, and few left is a warning', () => {
  const v = roundsView('gun', { in: 20, sp: [3, 20, 0] }); assert.equal(v.n, 20); assert.equal(v.tone, 'ok'); assert.equal(v.total, 23); assert.deepEqual(v.mags.map(m => m.n), [20, 3, 0]); assert.deepEqual(v.mags.map(m => m.tone), ['ok', 'low', 'none']); assert.equal(v.word, null);
  assert.equal(roundsView('gun', { in: 4, sp: [] }).tone, 'low'); assert.equal(roundsView('m24', { in: AMMO.m24.mag, sp: [] }).f, 1);
});
test('empty says to reload while there is something to reload with, and that there is nothing when there is not', () => {
  assert.equal(roundsView('gun', { in: 0, sp: [20] }).word, 'press'); assert.equal(roundsView('gun', { in: 0, sp: [0] }).word, 'none'); assert.equal(roundsView('gun', { in: 0, sp: [20], no: true }).n, null);
});
test('a change names each stage as the rules have it, and runs from 0 to 1', () => {
  for (const kind of ['gun', 'm24']) for (const drop of [false, true]) { const plan = changePlan(kind, drop), at = (t, no) => roundsView(kind, { in: no ? 0 : 5, sp: [5], no }, { at: t, plan, drop });
    assert.equal(at(0).word, drop ? 'drop' : 'out'); assert.equal(at(plan.out + 0.01, true).word, 'in'); assert.equal(at(plan.in + 0.01).word, 'ready'); assert.equal(at(0).u, 0); assert.equal(at(plan.t).u, 1); }
});
