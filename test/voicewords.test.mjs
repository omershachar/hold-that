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

test('with nothing saved each order is said with its own name, in lower case', () => {
  assert.deepEqual(W, { follow: 'follow me', hold: 'hold that star', gate: 'rush the gate', spread: 'spread out', lock: 'lock on me' });
});

test('a player\'s own words replace the name, tidied the way a recogniser writes them, and an empty field gives the name back', () => {
  const w = settleWords({ hold: '  Dig IN!! ', gate: '   ', spread: 42 }, NAMES);
  assert.equal(w.hold, 'dig in'); assert.equal(w.gate, 'rush the gate'); assert.equal(w.follow, 'follow me');
  assert.equal(plain('x'.repeat(80)).length, 40, 'a field is cut to forty letters');
});

test('a heard order with no squad goes where the orders go now, and a squad said first sends it to that squad', () => {
  assert.deepEqual(matchPhrase('hold that star', W), { which: null, kind: 'hold' });
  assert.deepEqual(matchPhrase('two hold that star', W), { which: 1, kind: 'hold' });
  assert.deepEqual(matchPhrase('squad five rush the gate', W), { which: 4, kind: 'gate' });
  assert.deepEqual(matchPhrase('all spread out', W), { which: 'all', kind: 'spread' });
});

test('the player\'s own words are what is matched, and the old name no longer gives the order', () => {
  const w = settleWords({ hold: 'dig in' }, NAMES);
  assert.deepEqual(matchPhrase('three dig in', w), { which: 2, kind: 'hold' });
  assert.equal(matchPhrase('hold that star', w), null);
});

test('an unknown word, silence, a squad with no order or words that are no order\'s give nothing', () => {
  for (const t of ['[unk]', 'hold that star [unk]', '', '   ', 'two', 'six hold that star', 'hold that', 'constructor follow me', undefined]) assert.equal(matchPhrase(t, W), null, String(t));
});

test('an order whose own words begin with a squad\'s number is that order, not a squad', () => {
  const w = settleWords({ follow: 'one more', spread: 'more' }, NAMES);
  assert.deepEqual(matchPhrase('one more', w), { which: null, kind: 'follow' });
  assert.deepEqual(matchPhrase('two more', w), { which: 1, kind: 'spread' });
});

test('the recogniser may hear exactly the orders\' words, alone and after a squad, and the unknown word', () => {
  const g = grammar(W);
  assert.equal(g.at(-1), '[unk]'); assert.equal(new Set(g).size, g.length, 'no phrase twice');
  for (const k of ORDER_KINDS) { assert.ok(g.includes(W[k])); assert.ok(g.includes(`two ${W[k]}`)); assert.ok(g.includes(`squad two ${W[k]}`)); }
  assert.equal(g.length, 5 + 5 * 6 * 2 + 1);
  for (const p of g) if (p !== '[unk]') assert.ok(matchPhrase(p, W), `every phrase it may hear is an order: ${p}`);
});

// the player's own dictation types the order into a field instead (Your own, in Settings > Voice)
test('a dictated order is matched as a heard one, its capitals, commas, full stop and digits read as words', () => {
  assert.deepEqual(matchTyped('Hold that star.', W), { which: null, kind: 'hold' });
  assert.deepEqual(matchTyped('Squad 2, rush the gate!', W), { which: 1, kind: 'gate' });
  assert.deepEqual(matchTyped('5 spread out', W), { which: 4, kind: 'spread' });
  assert.deepEqual(matchTyped('All, lock on me.', W), { which: 'all', kind: 'lock' });
});

test('a squad\'s number that dictation wrote as the word it sounds like is still that squad', () => {
  assert.deepEqual(matchTyped('To hold that star', W), { which: 1, kind: 'hold' });
  assert.deepEqual(matchTyped('squad for follow me', W), { which: 3, kind: 'follow' });
  assert.deepEqual(matchTyped('won spread out', W), { which: 0, kind: 'spread' });
});

test('dictated words that are no order give nothing, and an order\'s own words are never bent into a squad', () => {
  for (const t of ['', 'hello there', '6 hold that star', 'to', 'for the gate', 'squad 2']) assert.equal(matchTyped(t, W), null, t);
  const w = settleWords({ follow: 'to me' }, NAMES);
  assert.deepEqual(matchTyped('To me.', w), { which: null, kind: 'follow' });
  assert.deepEqual(matchTyped('2 to me', w), { which: 1, kind: 'follow' });
});
