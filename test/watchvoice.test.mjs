// What is said to the watch: every row answers to its own name, nothing else does anything.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commands, phrasesOf, findCommand } from '../src/client/watchvoice.js';

const did = [], apps = on => [{ id: 'play', label: 'Play', open: () => did.push('play'), items: [{ id: 'mode-duel', label: 'Duel', run: () => did.push('duel') }] },
  { id: 'screen', label: 'Screen', open: at => did.push(at == null ? 'screen' : `row ${at}`), items: [{ id: 'mapbox', label: 'Map', on, turn: v => did.push(v) }] }, { id: 'sound', label: 'Sound', open() { }, items: [{ id: 'sfx', label: 'Effects %', nudge: d => did.push(d) }] }];
const say = (t, on = true) => { did.length = 0; const c = findCommand(t, commands(apps(on), { mapbox: ['chart'] })); if (c) c.run(); return did[0] ?? null; };

test('a row, its other names, a switch and a step are all said; half a sentence, talk and an unknown word do nothing', () => {
  assert.equal(say('play duel'), 'duel'); assert.equal(say('open screen'), 'screen'); assert.equal(say('map off'), false); assert.equal(say('hide chart'), false); assert.equal(say('show map'), true); assert.equal(say('effects down'), -1); assert.equal(say('map'), 'row 0');
  for (const t of ['', null, 'map off [unk]', 'where is the map']) assert.equal(say(t), null, String(t));
  const all = phrasesOf(commands(apps(true))); assert.equal(new Set(all).size, all.length, 'no phrase means two things');
});
test('"turn it on" said of what is already on was "off"', () => { assert.equal(say('turn map on', true), false); assert.equal(say('turn map on', false), true); });
