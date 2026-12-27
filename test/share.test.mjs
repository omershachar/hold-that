// Settings as one small JSON object (src/net/share.js), and a browser that keeps only what its player changed (src/client/settings.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
const kept = new Map(); globalThis.localStorage = { get length() { return kept.size; }, key: i => [...kept.keys()][i], getItem: k => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) };
const { cleanShare, readShare, shareOf, forEveryone, SHARED } = await import('../src/net/share.js');
const { cleanChange, applyChange, emptyBoard } = await import('../src/net/board.js');
let n = 0; const visit = () => import(`../src/client/settings.js?share=${++n}`), stored = k => JSON.parse(kept.get('hold-that.' + k) ?? 'null');
const card = (settings, more = {}) => ({ holdThat: 'settings', name: 'Omer', game: '0.82.0', settings, ...more });

test('only what differs is in it, and it reads back the same', async () => {
  const { DEFAULTS } = await visit(), s = shareOf({ name: 'Omer', game: '0.82.0', set: { ...DEFAULTS, fov: 95, journey: 0, quality: 2 }, defaults: DEFAULTS, keys: { grab: 'KeyC', push: 'Space' }, keyDefaults: { grab: 'ShiftLeft', push: 'Space' } });
  assert.deepEqual(s, card({ fov: 95 }, { keys: { grab: 'KeyC' } })); assert.deepEqual(readShare(JSON.stringify(s)), s);
});

test('the hand and playing without a mouse are never everyone\'s, nor the keys that go with them', () => {
  assert.deepEqual(forEveryone(card({ fov: 95, lefty: 1, mouseLeft: 1 }, { keys: { grab: 'KeyC' } })), card({ fov: 95 })); assert.deepEqual(forEveryone(card({ noMouse: 'arrows' }, { keys: { grab: 'KeyC' } })), card({})); assert.deepEqual(forEveryone(card({ lefty: 1 }, { keys: { grab: 'KeyC' } })), card({}, { keys: { grab: 'KeyC' } }));
});

test('a card says what is different in the page\'s own words, and is cut between two of them', async () => {
  const { WORDS } = await import('../src/client/words.js'), { shareSays, cardText } = await import('../src/client/sharesays.js'), says = shareSays(card({ fov: 95, sens: 1.2, comic: 0, lefty: 1, lines: 'off', arms: 'standard' }, { keys: { grab: 'KeyC' } }), WORDS);
  assert.ok(says.includes('View 95') && says.includes('Comic off') && says.includes('Left-handed on'), says.join()); assert.ok(says.some(s => /^Grab: C$/.test(s)), says.join()); for (const k in SHARED) assert.equal(shareSays(card({ [k]: 1 }), WORDS).length, 1, k + ' has a word');
  const long = cardText(Array.from({ length: 40 }, (_, i) => 'Setting ' + i)); assert.ok(long.length <= 160 && /\+\d+$/.test(long), long); assert.equal(cardText(['View 95', 'Aim 1.2']), 'View 95 · Aim 1.2');
});

test('every default of the game may be sent, so a player who shares never loses one on the way', async () => { const { DEFAULTS } = await visit(); for (const k in SHARED) { assert.ok(k in DEFAULTS, k); assert.ok(SHARED[k](DEFAULTS[k]), k); } });

test('from a stranger: a wrong value, an unknown name, a trick or something else altogether is dropped', () => {
  assert.deepEqual(cleanShare(card({ fov: 9000, sens: '1', arms: '<b>', journey: 1, constructor: 1, exp: { brace: 'x' }, hud: { own: { a: { b: { c: { d: { e: 1 } } } } } }, comic: 0 }, { keys: { grab: '<b>', push: 'Escape', toString: 'KeyA', tuck: 'KeyT' } })), card({ comic: 0 }, { keys: { tuck: 'KeyT' } }));
  assert.deepEqual(cleanShare(JSON.parse('{"holdThat":"settings","settings":{"__proto__":{"x":1},"hud":{"__proto__":{"x":1}}}}')).settings, {}); assert.equal({}.x, undefined);
  for (const bad of [null, 7, [], {}, card(null), { settings: { fov: 90 } }]) assert.equal(cleanShare(bad), null); for (const t of ['', 'hello', '[]', 'x'.repeat(30000)]) assert.equal(readShare(t), null);
});

test('a browser from before keeps what was changed and lets go of the rest, and a later default reaches the rest', async () => {
  kept.clear(); const { DEFAULTS } = await visit(); kept.clear(); for (const f of ['endlessOn', 'ringsOff', 'comicOn', 'autoGrabOn', 'ordersOn', 'suitOn']) kept.set('hold-that.' + f, 'true');
  kept.set('hold-that.settings', JSON.stringify({ ...DEFAULTS, fov: 95 })); const a = await visit(); assert.deepEqual(stored('settings'), { fov: 95 });
  assert.equal(a.takeEveryone(card({ fov: 100, sens: 1.4 })), true); assert.deepEqual([a.SET.fov, a.SET.sens], [95, 1.4]); assert.deepEqual(stored('settings'), { fov: 95 }); assert.equal(a.takeEveryone(card({ fov: 100, sens: 1.4 })), false);
  const b = await visit(); assert.deepEqual([b.SET.fov, b.SET.sens], [95, 1.4], 'the next visit too'); b.resetSome(['fov']); assert.equal(b.SET.fov, 100, 'Reset gives everyone\'s'); b.takeEveryone(null); assert.deepEqual([b.SET.fov, b.SET.sens], [DEFAULTS.fov, DEFAULTS.sens]);
});

test('a first visit starts with everyone\'s default as it is: no older change of the game\'s own is put over it', async () => {
  kept.clear(); kept.set('hold-that.everyone', JSON.stringify(card({ comic: 0, preview: 1, lines: 'on', ordersOpen: 0, autoCatch: 0 }))); const { SET } = await visit(); assert.deepEqual([SET.comic, SET.preview, SET.lines, SET.ordersOpen, SET.autoCatch], [0, 1, 'on', 0, 0]); kept.clear();
});

test('keys nobody changed follow everyone\'s default, a list with one changed stays whole, and Default keys follows again', async () => {
  const keys = q => import(`../src/client/keys.js?share=${q}`); kept.clear(); const { KEY: plain, KEYS_V } = await keys('a'); const all = card({}, { keys: { grab: 'KeyN' } });
  kept.clear(); kept.set('hold-that.keysV', String(KEYS_V)); kept.set('hold-that.keys', JSON.stringify(plain)); await keys('b'); assert.deepEqual(stored('keys'), {}, 'the whole list as the game has it is no change');
  kept.set('hold-that.keys', JSON.stringify({ ...plain, push: 'KeyN' })); assert.equal((await keys('c')).KEY.push, 'KeyN'); assert.equal(stored('keys').push, 'KeyN');
  const s = await import('../src/client/settings.js'), k = await import('../src/client/keys.js'); s.takeEveryone(all); k.resetKeys(); assert.equal(k.KEY.grab, 'KeyN'); assert.deepEqual(stored('keys'), {}); s.takeEveryone(null); k.followKeys(); assert.equal(k.KEY.grab, plain.grab); kept.clear();
});

test('a note on the Board carries settings, cleaned, and an ordinary note has none', () => {
  const b = emptyBoard(), at = '2026-12-27T00:00:00Z'; applyChange(b, cleanChange({ op: 'add', text: 'mine', area: 'todo', by: 'Omer', setup: card({ fov: 95, bad: 1 }) }), { id: 'aaaa1', at }); applyChange(b, cleanChange({ op: 'add', text: 'x', area: 'todo', setup: { evil: 1 } }), { id: 'aaaa2', at });
  assert.deepEqual(b.notes[0].setup, card({ fov: 95 })); assert.ok(!('setup' in b.notes[1]));
});
