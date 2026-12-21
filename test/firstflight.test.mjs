// The first flight is offered once, to a player nothing says has flown; its words and the full tutorial's stay short on every device.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_STEPS, hasFlown, shownLength, stripTags, guideStar, colourWord } from '../src/client/firstflight.js';
import { WORDS, say } from '../src/client/words.js';
import { input } from '../src/client/keys.js';

const FORMS = ['key', 'pad', 'touch'], A = { min: 3, whipMin: 9, whipWindow: 2, round: true, roll: true };
const each = f => { for (const form of FORMS) { input.pad = form === 'pad'; input.touch = form === 'touch'; f(form); } input.pad = input.touch = false; };

test('a new player has not flown, and anything the weightless game leaves behind says they have', () => {
  assert.equal(hasFlown({}), false); assert.equal(hasFlown({ standings: {}, arenaStandings: {}, learned: {}, unlocked: 1, flown: false }), false);
  for (const st of [{ flown: true }, { standings: { 0: { score: 1 } } }, { arenaStandings: { duel: {} } }, { unlocked: 2 }]) assert.equal(hasFlown(st), true, JSON.stringify(st));
});

test('the giants\' game does not cancel the first flight: its bests and a lesson learned in it are not flying', () => {
  for (const st of [{ giantsBest: { 'giants:alone:forest': { score: 9000 } } }, { learned: { hang: true } }, { giantsBest: { x: {} }, learned: { rope: true }, unlocked: 1 }]) assert.equal(hasFlown(st), false, JSON.stringify(st));
});

test('a line is measured without its markup, as it was before, odd brackets and all', () => {
  // (the lengths the old tag-stripping regex gave, written out: a copy of that regex here would itself be flagged by code scanning)
  for (const [h, n] of [['Press <kbd>Space</kbd> to push', 19], ['<<script>alert(1)</script>>', 9], ['a <> b', 6], ['a < b', 5], ['x &middot; y &amp', 10], ['&;', 2], ['<b>&lt;</b>', 1], ['tail <kbd', 9], ['', 0]]) assert.equal(shownLength(h), n, h);
  assert.equal(stripTags('<<x>>'), '>'); assert.equal(stripTags('<kbd>W</kbd>'), 'W');
});
