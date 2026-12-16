// What is said to the watch is understood by its meaning: the thing named and what is wanted of it, whatever the sentence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { things, understand, sentences } from '../src/client/watchvoice.js';

const did = [], apps = on => [{ id: 'play', label: 'Play', open: () => did.push('play'), items: [{ id: 'mode-duel', label: 'Duel', run: () => did.push('duel') }, { id: 'pause', label: 'Pause', run: () => did.push('pause') }] },
  { id: 'screen', label: 'Screen', open: at => did.push(at == null ? 'screen' : `row ${at}`), items: [{ id: 'mapbox', label: 'Map', on, turn: v => did.push(v) }] },
  { id: 'sound', label: 'Sound', open() { }, items: [{ id: 'musicOn', label: 'Music', on: true, turn: v => did.push('music ' + v) }, { id: 'music', label: 'Music %', nudge: d => did.push(d) }] }];
const WORDS = { hold: 'hold that star', gate: 'rush the gate', follow: 'follow me', spread: 'spread out', lock: 'lock on me' };
const say = (t, on = true) => { did.length = 0; const c = understand(t, things(apps(on), { mapbox: ['chart'], pause: ['stop'] }), WORDS); if (c && c.order) return c.order; if (c) c.run(); return did[0] ?? null; };

test('one wish said many ways does one thing', () => {
  for (const t of ['map off', 'turn off the map', 'take the map away', 'hide the map please', 'i want the chart off', 'remove [unk] map']) assert.equal(say(t), false, t);
  for (const t of ['show me the map', 'map on', 'bring back the map']) assert.equal(say(t, false), true, t);
  for (const t of ['turn the music down', 'lower the music', 'music quieter']) assert.equal(say(t), -1, t);
  assert.equal(say('stop the music'), 'music false'); assert.equal(say('stop'), 'pause'); assert.equal(say("let's play a duel"), 'duel'); assert.equal(say('map'), 'row 0');
});
test('orders, with a squad or everybody; nothing known does nothing', () => {
  assert.deepEqual(say('two hold that star'), { which: 1, kind: 'hold' }); assert.deepEqual(say('everybody follow me'), { which: 'all', kind: 'follow' }); assert.deepEqual(say('rush'), { which: null, kind: 'gate' });
  for (const t of ['', null, '[unk]', 'where is my coffee']) assert.equal(say(t), null, String(t));
});
test('"turn it on" said of what is already on was "off"', () => { assert.equal(say('turn the map on', true), false); assert.equal(say('turn the map on', false), true); });
test('the recogniser is told every name', () => { const s = sentences(things(apps(true))); for (const w of ['duel', 'map', 'turn off the map', 'music up']) assert.ok(s.includes(w), w); });
