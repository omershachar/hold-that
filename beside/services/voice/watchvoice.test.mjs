// What is said to the watch is understood by its meaning: the thing named and what is wanted of it, whatever the sentence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { things, understand, sentences, woken } from './watchvoice.js';
import { WORDS as WORDS_ALL } from '../../../src/client/words.js';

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
test('freezing everyone, the sandbox, the rooms and the weapons are asked for in many ways', () => {
  const S = WORDS_ALL.watch.say, row = (id, label, o = {}) => ({ id, label, run: () => did.push(id), ...o }), step = (id, label) => row(id, label, { nudge: d => did.push(`${id} ${d}`) }), sw = (id, label) => row(id, label, { on: false, turn: v => did.push(`${id} ${v}`) });
  const list = [{ id: 'freeze', label: 'Freeze', open() { }, items: [row('freeze', 'Freeze everyone')] }, { id: 'sand', label: 'Sandbox', open() { }, items: [step('against', 'Against you'), step('with', 'With you'), step('gravity', 'Gravity'), sw('endless', 'No end'), row('mend', 'Mend me')] }, { id: 'room', label: 'Room', open() { }, items: [row('room-steel', 'Steel Cube'), row('room-sphere', 'The Sphere')] }, { id: 'kit', label: 'Arms', open() { }, items: [row('arms-blades', 'Blades only'), sw('nades', 'Grenades')] }, { id: 'play', label: 'Play', open() { }, items: [row('pause', 'Pause')] }];
  const hear = t => { did.length = 0; const c = understand(t, things(list, S), WORDS); if (c && c.order) return c.order.kind; if (c) c.run(); return did[0] ?? null; };
  for (const [t, want] of [['freeze everyone', 'freeze'], ['freeze', 'freeze'], ['stop time', 'freeze'], ['everybody stop', 'freeze'], ['more enemies', 'against 1'], ['less enemies please', 'against -1'], ['more friends', 'with 1'], ['gravity up', 'gravity 1'], ['take the gravity away', 'gravity -1'], ['go to the sphere', 'room-sphere'], ['take me to the steel cube', 'room-steel'], ['only swords', 'arms-blades'], ['give me grenades', 'nades true'], ['grenades on', 'nades true'], ['heal me', 'mend'], ['stop', 'pause']]) assert.equal(hear(t), want, t);
  const on = things([{ ...list[0], items: [row('thaw', 'Let them go')] }], S), c = t => { did.length = 0; const r = understand(t, on, WORDS); if (r) r.run(); return did[0]; }; for (const t of ['let them go', 'unfreeze', 'unfreeze everyone', 'start time']) assert.equal(c(t), 'thaw', t);
});
test('with no button held only what begins with its name is for the watch', () => {
  for (const [t, want] of [['slab freeze everyone', 'freeze everyone'], ['hey slab', ''], ['watch freeze everyone', 'freeze everyone'], ['hey watch map off', 'map off'], ['[unk] watch more enemies', 'more enemies'], ['watch', ''], ['map off', null], ['i watch the map', null], ['', null], [null, null]]) assert.equal(woken(t), want, String(t));
});
test('friends: the ring is opened, a room is made and left by voice, "more friends" is still men beside you, and nobody\'s name is something to say', () => {
  const S = WORDS_ALL.watch.say, A = WORDS_ALL.watch.apps, row = (id, label, o = {}) => ({ id, label, run: () => did.push(id), ...o });
  const list = [{ id: 'friends', label: A.friends, open: () => did.push('ring'), items: [row('r-ABCD', 'Freeze', { mute: true }), row('newroom', A.newroom), row('begin', A.begin), row('out', A.out)] }, { id: 'sand', label: A.sand, open() { }, items: [row('with', A.with, { nudge: d => did.push(`with ${d}`) })] }];
  const th = things(list, S), hear = t => { did.length = 0; const c = understand(t, th, WORDS); if (c && c.run) c.run(); return did[0] ?? null; };
  for (const [t, want] of [['friends', 'ring'], ['open friends', 'ring'], ['more friends', 'with 1'], ['open a room', 'newroom'], ['make a new room', 'newroom'], ['leave the room', 'out'], ['freeze', null]]) assert.equal(hear(t), want, t);
  assert.ok(!sentences(th).some(s => /freeze/.test(s)));
});
