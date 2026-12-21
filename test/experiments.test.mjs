// The experiments (src/client/experiments.js): one list, each off until turned on, kept in the settings and nowhere else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXPERIMENTS, EXP_IDS, expOn, expSet, expMigrate } from '../src/client/experiments.js';
import { WORDS } from '../src/client/words.js';

test('every experiment has a short name, every key behaviour is one, and the hologram is not', () => {
  for (const { id } of EXPERIMENTS) { const w = WORDS.exp.names[id]; assert.ok(w && w.length <= 14, id); }
  for (const id of ['grabuse', 'hands', 'ropes', 'wheel', 'mines', 'brace', 'crouch', 'uprightuse', 'capstalk']) assert.ok(EXP_IDS.includes(id), id);
  assert.ok(!EXP_IDS.includes('holo')); assert.ok(EXP_IDS.includes('gravity') && EXP_IDS.includes('firstMinute') && EXP_IDS.includes('brace'));
});

test('an experiment is off until set, set and unset in one place, and an unknown id is never on', () => {
  const S = {}; for (const id of EXP_IDS) assert.equal(expOn(S, id), false, id);
  assert.equal(expSet(S, 'gravity', true), true); assert.equal(expOn(S, 'gravity'), true); assert.deepEqual(S.exp, { gravity: true });
  expSet(S, 'gravity', false); assert.deepEqual(S.exp, {}); assert.equal(expSet(S, 'holo', true), false); assert.equal(expOn(S, 'holo'), false);
});

test('a returning player\'s old Brace and First minute switches move in once, and the old keys and unknown ids are dropped', () => {
  const S = expMigrate({ brace: 1, firstMinute: 0, exp: { gone: true, hands: true }, holo: 1 });
  assert.deepEqual(S.exp, { hands: true, brace: true }); assert.ok(!('brace' in S) && !('firstMinute' in S)); assert.equal(S.holo, 1);
  assert.deepEqual(expMigrate({ exp: 'junk' }).exp, {});
});
