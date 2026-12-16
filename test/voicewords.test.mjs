// Voice orders: a heard phrase becomes the order a key gives, with the player's own words, and nothing else does
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORDER_KINDS, plain, settleWords, grammar, matchPhrase, matchTyped } from '../src/client/voicewords.js';
import { ORDER_NAMES } from '../src/sim/index.js';
import { WORDS } from '../src/client/words.js';

const NAMES = WORDS.set.voice.orders, W = settleWords({}, NAMES);

test('the orders voice can give are the orders the rules have, and each is named in words.js', () => {
  assert.deepEqual([...ORDER_KINDS].sort(), Object.keys(ORDER_NAMES).sort());
  for (const k of ORDER_KINDS) assert.ok(NAMES[k], k);
});

test('a heard order with no squad goes where the orders go now, and a squad said first sends it to that squad', () => {
  assert.deepEqual(matchPhrase('hold that star', W), { which: null, kind: 'hold' });
  assert.deepEqual(matchPhrase('two hold that star', W), { which: 1, kind: 'hold' });
  assert.deepEqual(matchPhrase('squad five rush the gate', W), { which: 4, kind: 'gate' });
  assert.deepEqual(matchPhrase('all spread out', W), { which: 'all', kind: 'spread' });
});

test('an unknown word, silence, a squad with no order or words that are no order\'s give nothing', () => {
  for (const t of ['[unk]', 'hold that star [unk]', '', '   ', 'two', 'six hold that star', 'hold that', 'constructor follow me', undefined]) assert.equal(matchPhrase(t, W), null, String(t));
});
