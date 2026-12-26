// Playing without a mouse: the actions a mouse does, on no key in the ordinary map, and the ready key maps (src/client/keys.js KEYBOARDS).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHORT, mirrorKey, settleKeyboard, playKeys, bringKeys, defaultKeys, ownKeys, enterDoes, enterFor, input, ACTIONS, KEY, KEYBOARDS, LEFT_MOUSE, readyFor, KEYS_V, MOUSE_ACTIONS, BROWSER_KEYS, settleKeys, setKeyboard, keyboardOf, rebind, resetKeys, actionsOn, actionsFor, keyName, held } from '../src/client/keys.js';
import { setupCode, readSetup } from '../src/client/combos.js';
import { clash } from '../src/client/keyshare.js';
import { WORDS, FIXED, say, keyCard, keyLabel } from '../src/client/words.js';

const ALL = ACTIONS.flatMap(([, l]) => l.map(([id]) => id)), TODAY = Object.fromEntries(ACTIONS.flatMap(([, l]) => l.filter(([, , c]) => c).map(([id, , c]) => [id, c])));
// what a hand holds at once, and the finger each key is under, for either hand: the left with the mouse in the right one, the right with it in the left
const LEFT = { little: 'ShiftLeft Tab', ring: 'KeyA KeyQ KeyX KeyZ Digit1', middle: 'KeyW KeyS Digit2 Digit3', index: 'KeyE KeyD KeyR KeyF KeyG KeyC KeyV KeyT KeyB Digit4 Digit5', thumb: 'Space' };
const FIGHT = [['forward', 'grab', 'push'], ['forward', 'grab', 'lineR', 'push'], ['forward', 'lineL', 'lineR'], ['forward', 'grab', 'reload'], ['forward', 'grab', 'use'], ['forward', 'grab', 'tuck'], ['lineL', 'nade'], ['lineL', 'reload'], ['forward', 'left', 'grab', 'push'], ['forward', 'orders'], ['forward', 'stow', 'grab'], ['forward', 'grab', 'throw']];
test('the keys of a fight are twenty, 5 for the handgun among them, and none lies right of T, G and B', () => {
  const near = /^(Digit[1-5]|Key[QWERTASDFGZXCVB]|Tab|ShiftLeft|Space)$/; assert.equal(SHORT.length, 20); for (const id of SHORT) assert.match(TODAY[id], near, id); assert.equal(new Set(SHORT.map(id => TODAY[id])).size, SHORT.length); assert.equal(TODAY.slot5, 'Digit5');
  for (const [id, c] of Object.entries(TODAY)) assert.match(c, near, id); for (const a of Object.keys(TODAY)) for (const b of Object.keys(TODAY)) assert.ok(a === b || TODAY[a] !== TODAY[b] || !clash(a, b), a + ' ' + b);
  for (const id of ['follow', 'hold', 'gate', 'spread', 'lock', 'squad1', 'squadAll', 'help', 'map', 'mapRange', 'mute', 'restart', 'view']) assert.equal(TODAY[id], undefined, id);
});
test('no finger is on two keys at once in a fight, in either hand', () => {
  const on = (F, c) => Object.keys(F).find(f => F[f].split(' ').includes(c)), RIGHT = Object.fromEntries(Object.entries(LEFT).map(([f, l]) => [f, l.split(' ').map(mirrorKey).join(' ')]));
  for (const set of FIGHT) { const f = set.map(id => on(LEFT, TODAY[id])); assert.ok(f.every(Boolean), set.join()); assert.equal(new Set(f).size, f.length, set.join()); }
  for (const c of Object.values(LEFT).join(' ').split(' ')) assert.equal(mirrorKey(mirrorKey(c)), c); assert.deepEqual(['KeyW', 'KeyE', 'KeyR', 'KeyF', 'KeyC', 'KeyG', 'KeyT', 'Digit1', 'Tab', 'ShiftLeft', 'Space'].map(mirrorKey), ['KeyI', 'KeyU', 'KeyY', 'KeyH', 'KeyM', 'KeyG', 'KeyT', 'Digit9', 'KeyP', 'ShiftRight', 'Space']); assert.ok(on(RIGHT, 'KeyI') === 'middle');
});
test('without a mouse there is one ready keyboard: the short list, the arrows and three keys beside them', () => {
  assert.deepEqual(Object.keys(KEYBOARDS), ['arrows']); assert.deepEqual(Object.keys(WORDS.set.keyboards), ['arrows']); const K = KEYBOARDS.arrows, more = Object.keys(K).filter(id => K[id] !== (TODAY[id] ?? null)); assert.deepEqual(more.sort(), ['blade', 'fire', 'kick', 'lookD', 'lookL', 'lookR', 'lookU']);
  assert.deepEqual(Object.keys(K).sort(), [...ALL].sort()); for (const c of Object.values(K)) assert.ok(!BROWSER_KEYS.includes(c) && c !== 'Escape' && c !== 'ShiftRight');
});
test('a player who had one of the keyboards that are gone has WASD and arrows, in his settings and in a setup he saved, and his own keys still wait for him', () => stored(() => {
  for (const n of ['laptop', 'lefty', 'left', 'right']) { const S = { noMouse: n }; rebind('fire', 'KeyJ'); assert.ok(settleKeyboard(S)); assert.equal(S.noMouse, 'arrows'); assert.equal(keyboardOf(), 'arrows'); const c = readSetup(setupCode({ keys: { push: 'Space', fire: 'KeyO' }, noMouse: n })); assert.equal(c.noMouse, 'arrows'); assert.equal(c.keys.fire, 'Enter'); }
  const S = { noMouse: 'arrows' }; assert.ok(!settleKeyboard(S, KEYS_V)); assert.ok(settleKeyboard(S, 4), 'the longer one from before the short list'); assert.ok(!settleKeyboard({ noMouse: null }, 4));
}));
test('a map saved today loads as it was, with what the mouse does on no key, and the lists a mouse player sees have none of it', () => {
  const mine = { ...TODAY, tuck: 'KeyX', hold: 'KeyC' }, k = settleKeys(JSON.parse(JSON.stringify(mine)), KEYS_V); for (const id of ALL) assert.equal(k[id], MOUSE_ACTIONS.includes(id) ? null : mine[id] ?? null, id);
  assert.deepEqual(settleKeys(JSON.parse(JSON.stringify(k)), KEYS_V), k, 'and again'); assert.ok(!Object.values(k).some(c => /^Arrow|Enter/.test(c)), 'the arrows and Enter are the menus\''); assert.equal(keyName(null), 'No key');
  const listed = (...a) => actionsFor(...a).flatMap(([, l]) => l.map(([id]) => id)); assert.ok(!listed(true).some(id => MOUSE_ACTIONS.includes(id))); assert.deepEqual(listed(true, true), ALL); for (const id of MOUSE_ACTIONS) assert.ok(keyLabel(id), id);
});
test('an action on no key takes one, and what it takes it from gets a free one', () => {
  resetKeys(); try { assert.deepEqual(actionsOn(null), []); assert.ok(!held(new Set(['KeyW']), 'fire')); assert.deepEqual(rebind('fire', 'KeyF'), ['use', 'ghost']); assert.equal(KEY.fire, 'KeyF'); assert.ok(KEY.use && KEY.use !== 'KeyF'); assert.equal(KEY.blade, null); } finally { resetKeys(); }
  assert.equal(KEY.fire, null);
});
test('a ready keyboard is put on whole, known again by its keys, and Default keys takes it off', () => {
  try { for (const n of Object.keys(KEYBOARDS)) { assert.ok(setKeyboard(n)); assert.equal(keyboardOf(), n); assert.deepEqual(settleKeys(JSON.parse(JSON.stringify(KEY)), KEYS_V), { ...KEY }); } rebind('fire', 'KeyF'); assert.equal(keyboardOf(), null); assert.ok(!setKeyboard('toString')); } finally { resetKeys(); }
  assert.equal(keyboardOf(), null); assert.equal(KEY.lookL, null);
});
test('playing without a mouse keeps the player\'s own map, through a change of keyboard, and gives it back', () => {
  const kept = new Map(), was = globalThis.localStorage; globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) };
  try { resetKeys(); rebind('tuck', 'KeyM'); const mine = { ...KEY }; assert.ok(playKeys('arrows')); assert.ok(playKeys(LEFT_MOUSE)); assert.equal(keyboardOf(), LEFT_MOUSE); assert.ok(!playKeys('toString')); assert.ok(playKeys(null)); assert.deepEqual({ ...KEY }, mine); } finally { resetKeys(); globalThis.localStorage = was; }
});
const stored = f => { const kept = new Map(), was = globalThis.localStorage; globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) }; try { resetKeys(); f(); } finally { input.noMouse = false; resetKeys(); globalThis.localStorage = was; } };
test('choosing the mouse while playing with the mouse changes no key', () => stored(() => {
  rebind('tuck', 'KeyM'); const mine = { ...KEY }; assert.ok(playKeys(null)); assert.deepEqual({ ...KEY }, mine);
}));
test('Default keys without a mouse puts the ready keyboard back and leaves the player\'s own map for later', () => stored(() => {
  rebind('tuck', 'KeyM'); const mine = { ...KEY }; playKeys('arrows'); rebind('fire', 'KeyB'); assert.equal(keyboardOf(), null); defaultKeys('arrows'); assert.equal(keyboardOf(), 'arrows'); playKeys(null); assert.deepEqual({ ...KEY }, mine);
  defaultKeys(null); assert.notDeepEqual({ ...KEY }, mine); assert.equal(KEY.lookL, null);
}));
test('a ready keyboard with a key moved is no longer the ready one, and put on again it is, its look, fire, knife and kick in the list', () => stored(() => {
  for (const n in KEYBOARDS) { playKeys(n); assert.equal(keyboardOf(), n); rebind('fire', 'F9'); assert.equal(keyboardOf(), null); playKeys(n); assert.equal(keyboardOf(), n); }
  const ids = actionsFor(false, true).flatMap(([, l]) => l.map(([id]) => id)); for (const id of MOUSE_ACTIONS) assert.ok(ids.includes(id), id);
}));
test('a setup brought in is his map from then on, one made without a mouse keeps his own aside, and taking it back restores both', () => stored(() => {
  rebind('tuck', 'KeyM'); const mine = { ...KEY }; playKeys('arrows'); const left = { ...KEY }, own = ownKeys(), theirs = { ...mine, tuck: 'KeyC', push: 'KeyM', lookL: 'KeyJ' };
  assert.equal(bringKeys(theirs, undefined), null); assert.equal(KEY.push, 'KeyM'); assert.equal(KEY.lookL, null); assert.equal(ownKeys(), null); const now = { ...KEY }; playKeys(null); assert.deepEqual({ ...KEY }, now, 'his old map does not come back over it');
  assert.equal(bringKeys(left, 'arrows', own), 'arrows'); assert.deepEqual({ ...KEY }, left); playKeys(null); assert.deepEqual({ ...KEY }, mine);
  assert.equal(bringKeys(KEYBOARDS.arrows, 'arrows'), 'arrows'); playKeys(null); assert.deepEqual({ ...KEY }, mine);
  assert.equal(bringKeys(mine, 'arrows'), null, 'a keyboard with nothing to look with is an ordinary one'); assert.equal(bringKeys(KEYBOARDS.arrows, 'toString'), null);
}));
test('a ghost and a watcher open the chat with Enter on every ready keyboard, and a step of the tutorial can be skipped on each', () => stored(() => {
  assert.ok(enterDoes('Enter', 'talk') && enterDoes('Enter', 'skip')); input.noMouse = true;
  for (const n in KEYBOARDS) { setKeyboard(n); assert.ok(enterDoes('Enter', 'talk'), n); assert.ok(say(WORDS.hud.ghost.online).includes('Enter to say'), n); assert.ok(enterFor('skip'), n); assert.ok(say(WORDS.tutorial.skipStep, {}, 'key').includes(enterFor('skip')), n); }
  setKeyboard('arrows'); assert.ok(!enterDoes('Enter', 'skip')); rebind('forward', 'Enter'); assert.ok(!enterDoes('Enter', 'talk')); assert.ok(say(WORDS.hud.ghost.online).includes('Num'));
}));
test('the words name the keys that stand for the mouse while he plays without one, and the mouse again after', () => {
  const lines = () => [FIXED.fire, FIXED.scope, FIXED.look, say(WORDS.first.skip, {}, 'key')];
  try { setKeyboard('arrows'); input.noMouse = true; assert.deepEqual(lines(), ['Enter', 'hold /', '← ↑ ↓ →', 'Skip <kbd>Num Enter</kbd>']); assert.ok(!keyCard({}).includes('LMB')); } finally { input.noMouse = false; resetKeys(); }
  assert.deepEqual(lines(), ['LMB', 'hold RMB', 'Mouse', 'Skip <kbd>Enter</kbd>']);
});
test('with the mouse in the left hand every key of the ordinary list is there, turned over, and what the mouse does is on none', () => stored(() => {
  playKeys(LEFT_MOUSE); assert.deepEqual(['forward', 'left', 'back', 'right', 'lineL', 'lineR', 'grab', 'reload', 'use', 'tuck', 'stow', 'orders', 'last', 'slot1', 'slot4', 'slot5'].map(id => KEY[id]), ['KeyI', 'KeyJ', 'KeyK', 'KeyL', 'KeyU', 'KeyO', 'ShiftRight', 'KeyY', 'KeyH', 'KeyM', 'Comma', 'Period', 'KeyP', 'Digit9', 'Digit6', 'Digit5']);
  for (const id of ALL) if (MOUSE_ACTIONS.includes(id)) assert.equal(KEY[id], null, id); else assert.equal(!!KEY[id], !!TODAY[id], id); assert.equal(new Set(SHORT.map(id => KEY[id])).size, SHORT.length); assert.equal(keyboardOf(), LEFT_MOUSE); assert.deepEqual(settleKeys(JSON.parse(JSON.stringify(KEY)), KEYS_V), { ...KEY }, 'and it loads again as it is');
}));
test('his own keys are kept while the mouse is in the left hand, through playing without a mouse and Default keys, and come back', () => stored(() => {
  rebind('tuck', 'KeyM'); const mine = { ...KEY }; playKeys(LEFT_MOUSE); assert.equal(KEY.forward, 'KeyI'); assert.equal(KEY.tuck, 'KeyM'); playKeys('arrows'); playKeys(LEFT_MOUSE); rebind('nade', 'KeyF'); defaultKeys(LEFT_MOUSE); assert.equal(keyboardOf(), LEFT_MOUSE); playKeys(null); assert.deepEqual({ ...KEY }, mine);
}));
test('a setup made with the mouse in the left hand goes on with his own keys kept, and none of it is a key that looks or fires', () => stored(() => {
  rebind('tuck', 'KeyX'); const mine = { ...KEY }; playKeys(LEFT_MOUSE); const left = { ...KEY }; playKeys(null); assert.equal(bringKeys({ ...left, fire: 'KeyF' }, LEFT_MOUSE), LEFT_MOUSE); assert.deepEqual({ ...KEY }, left); playKeys(null); assert.deepEqual({ ...KEY }, mine);
}));
test('which ready keyboard is on: one without a mouse before the left-hander\'s, and that one only for a left-hander', () => {
  for (const [s, r] of [[{}, null], [{ lefty: 1 }, null], [{ mouseLeft: 1, lefty: 0 }, null], [{ lefty: 1, mouseLeft: 1 }, LEFT_MOUSE], [{ lefty: 1, mouseLeft: 1, noMouse: 'arrows' }, 'arrows'], [{ noMouse: 'toString' }, null], [{ noMouse: LEFT_MOUSE }, null]]) assert.equal(readyFor(s), r, JSON.stringify(s));
});
test('the hints and the key card name the keys under his right hand, and an order by the orders\' key and its number', () => stored(() => {
  playKeys(LEFT_MOUSE); const card = keyCard({}); for (const c of ['I', 'J', 'K', 'L', 'LMB']) assert.ok(card.includes('<kbd>' + c + '</kbd>'), c); assert.ok(!/<kbd>[WASD]<\/kbd>/.test(card)); assert.equal(say(WORDS.brief.tips.command, {}, 'key').match(/press ([^:]*):/)[1], 'Period 2');
}));
