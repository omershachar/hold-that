// The first flight is offered once, to a player nothing says has flown; its words and the full tutorial's stay short on every device.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_STEPS, hasFlown, shownLength, guideStar, colourWord } from '../src/client/firstflight.js';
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

test('the first flight is five steps, each a title of at most four words and one line of at most 60 characters that begins with its control', () => {
  assert.equal(FIRST_STEPS.length, 5);
  each(form => { for (const id of FIRST_STEPS) { const w = WORDS.first.steps[id], line = say(w.s, A);
    assert.ok(w.t.split(' ').length <= 4, `${id}: ${w.t}`); assert.ok(shownLength(line) <= 60, `${id} ${form}: ${shownLength(line)}: ${line}`); assert.ok(/^<kbd>[^<]+<\/kbd>/.test(line), `${id} ${form}: ${line}`); } });
});

test('the marked star is the nearest one ahead, and a side has a colour word', () => {
  const stars = [{ c: { x: 0, y: 0, z: 5 } }, { c: { x: 0, y: 0, z: -30 } }, { c: { x: 2, y: 0, z: -12 } }], at = { x: 0, y: 0, z: 0 };
  assert.equal(guideStar(stars, at, { x: 0, y: 0, z: -1 }), stars[2], 'not the nearer one behind'); assert.equal(guideStar(stars, at, { x: 1, y: 0, z: 0 }), stars[0], 'none ahead: the nearest'); assert.equal(guideStar([], at, { x: 0, y: 0, z: -1 }), null);
  assert.equal(colourWord(0xc8431f), 'red'); assert.equal(colourWord(0x4f9fd8), 'blue'); assert.equal(colourWord(0x8fd14f), 'green'); assert.equal(colourWord(0x808080), 'grey');
});

test('every step of the full training is at most 140 characters on a keyboard, a pad and a phone', () => {
  each(form => { for (const [id, w] of Object.entries(WORDS.tutorial.steps)) { const line = say(w.s, A); assert.ok(shownLength(line) <= 140, `${id} ${form}: ${shownLength(line)}: ${line}`); } });
});
