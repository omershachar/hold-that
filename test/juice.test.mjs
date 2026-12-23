import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCallouts, CALLOUT_ORDER } from '../src/client/juice.js';
import { WORDS } from '../src/client/words.js';

test('a cut of yours that freezes the whole suit earns no big word over the fight', () => {
  const c = createCallouts(), ctx = { me: 0, time: 1, air: false, foe: () => true, grav: true };
  assert.equal(c.take([{ type: 'cut', by: 0, id: 1, speed: 20, froze: true, whip: true, part: 'torso' }], ctx), null);
});

test('every callout still named has its word', () => {
  for (const k of CALLOUT_ORDER) assert.ok(WORDS.callout[k], k);
});
