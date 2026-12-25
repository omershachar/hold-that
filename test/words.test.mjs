// What the game calls an action: the keyboard's name on a desktop, the on-screen button on a phone, the pad's whenever a pad is in hand.
import { test, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { input, kbd, kbdMove, ACTIONS, KEY, settleKeys, rebind, padName, touchName, actionsFor, SLOT_ACTIONS, SQUAD_ACTIONS, KEYS_V } from '../src/client/keys.js';
import { SLOTS } from '../src/sim/index.js';
import { WORDS, say, tipFor, FIXED, KEYCARD, keyCard, keyCap, keyLabel, squadKeys, gravSay, gravityOn, sayIn, tookDown, gravHint } from '../src/client/words.js';
import { BATTLES, MODES, VERSUS, createWorld } from '../src/sim/index.js';

const FORMS = ['key', 'pad', 'touch'], DEFAULTS = { ...KEY };
// what a sentence for a phone must not say, and what a key typed in place of the key map's looks like
const KEYISH = /\bWASD\b|left click|right click|\bclick\b|\bmouse\b|\bSpace\b|\bShift\b|\bEsc\b|\bRMB\b|\bLMB\b/i, BARE = /<kbd>[A-Z0-9]<\/kbd>|\bPress [A-Z]\b|\bwith [A-Z]\b|\([A-Z]\)/, TYPED = /<kbd>[A-Z]<\/kbd>|\bPress [A-Z]\b|\bwith [A-Z]\b|\([A-Z]\)|\bWASD\b|\bSpace\b|\bshift\b/;
// every entry of the table, by its path: a string, a function, or the three forms of those. A tutorial step's title and its words are two entries
const entries = (o = WORDS, at = '') => Object.entries(o).flatMap(([k, v]) => v && typeof v === 'object' && !FORMS.some(f => f in v) ? entries(v, `${at}${k}.`) : [[at + k, v]]);
const ALL = { ropes: true, blade: true, swap: true, nade: true, scope: true, style: true, roll: true, own: true, squads: true };
const A = { min: 3, whipMin: 9, whipWindow: 2, round: true, who: 'Kestrel 1-2', pct: 50, kills: 1, kicks: 2, swings: 3, contact: false, bladeOut: false, blade: true, trim: true, rope: true, arms: 'standard', carry: 'Sniper', version: '1.2.3' };
// the states a hint is written for: the blade in hand, claws, a drill with no cutting, one with no ropes
const STATES = [A, { ...A, bladeOut: true }, { ...A, claws: true }, { ...A, noCut: true }, { ...A, noRopes: true, rope: false, contact: true, trim: false }];
const TIPS = { ...BATTLES, ...MODES }, tip = id => tipFor(isNaN(id) ? id : +id, TIPS[id]);
beforeEach(() => { input.pad = false; input.ps = false; input.touch = false; Object.assign(KEY, DEFAULTS); });

test('a saved keymap leaves no two actions on one key', () => {
  const dupes = k => { const v = Object.values(k); return v.filter((c, i) => v.indexOf(c) !== i); };
  const defaults = Object.fromEntries(ACTIONS.flatMap(([, l]) => l.map(([id, , c]) => [id, c]))), old = { ...defaults, rollL: 'KeyQ', rollR: 'KeyE' }; delete old.lineL; delete old.lineR; delete old.ghost;
  // a map saved before Inspect has neither of its keys
  delete old.inspect; delete old.film;
  const a = settleKeys(old); assert.deepEqual(dupes(a), []); assert.equal(a.lineL, 'KeyQ'); assert.equal(a.lineR, 'KeyE'); assert.ok(!('rollL' in a) && !('rollR' in a), 'the view has no roll keys');
  const taken = settleKeys({ ...old, follow: 'KeyQ' }); assert.deepEqual(dupes(taken), []); assert.equal(taken.follow, 'KeyQ', 'a key somebody chose stays theirs'); assert.ok(taken.lineL && taken.lineL !== 'KeyQ');
  assert.deepEqual(settleKeys({}), defaults);
});

test('a saved keymap with F on freezing your own legs loads clean, and F is the action\'s', () => {
  const defaults = Object.fromEntries(ACTIONS.flatMap(([, l]) => l.map(([id, , c]) => [id, c])));
  const a = settleKeys({ ...defaults, freeze: 'KeyF' }); assert.deepEqual(a, defaults); assert.ok(!('freeze' in a)); assert.equal(a.use, 'KeyF');
});

// the keys of version 2: the weapons have the numbers and Tab, the action has F, the squads and the map have moved
const dupes = k => { const v = Object.values(k); return v.filter((c, i) => v.indexOf(c) !== i); };
const V1 = () => { const d = Object.fromEntries(ACTIONS.flatMap(([, l]) => l.map(([id, , c]) => [id, c]))); for (const id of ['use', 'last', ...SLOT_ACTIONS, ...SQUAD_ACTIONS]) delete d[id]; d.map = 'Tab'; return d; };
test('the weapons are on 1 to 4 in the order of the rules, Tab is the last one, F is the action, the squads are on 5 to 0 and the map is off Tab', () => {
  assert.deepEqual(SLOT_ACTIONS.map(id => DEFAULTS[id]), ['Digit1', 'Digit2', 'Digit3', 'Digit4']); assert.deepEqual(SLOTS.slice(0, 4), ['gun', 'blade', 'm24', 'grenade']); // (the fifth, the handgun, a proof of concept, has no key of its own yet)
  assert.equal(DEFAULTS.last, 'Tab'); assert.equal(DEFAULTS.use, 'KeyF'); assert.equal(DEFAULTS.map, 'Backquote'); assert.equal(DEFAULTS.mute, 'KeyM');
  assert.deepEqual(SQUAD_ACTIONS.map(id => DEFAULTS[id]), ['Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0']);
  assert.deepEqual(dupes(DEFAULTS), [], 'no two actions share a default key'); assert.equal(KEYS_V, 4); assert.equal(DEFAULTS.reload, 'KeyR'); assert.equal(DEFAULTS.setdown, undefined, 'no Turn upright: Tuck twice levels the view'); assert.ok(!Object.values(DEFAULTS).includes('Semicolon'));
  assert.equal(padName('use'), 'B'); assert.equal(touchName('use'), 'Use'); assert.equal(padName('last'), 'L3', 'a tap of L3 is the way back, as Tab'); assert.equal(DEFAULTS.nade, 'KeyG'); assert.equal(DEFAULTS.gate, 'KeyV'); assert.equal(DEFAULTS.swap, undefined, 'no Swap: Tab is the switch'); assert.equal(squadKeys(), '5–0');
});

test('a key map saved before the numbers were weapons keeps every key its player chose, moves a map nobody moved off Tab, and ends with no key used twice', () => {
  const plain = settleKeys(V1(), 1); assert.deepEqual(plain, DEFAULTS, 'a map with nothing moved is today\'s defaults');
  // a player who put Swap on 1, Follow me on F and the map on M (and so the sound on Tab, by the swap a rebind makes)
  const mine = settleKeys({ ...V1(), swap: 'Digit1', follow: 'KeyF', map: 'KeyM', mute: 'Tab' }, 1); assert.deepEqual(dupes(mine), []);
  assert.equal(mine.swap, undefined, 'Swap is gone, and its key is free again'); assert.equal(mine.slot1, 'Digit1'); assert.equal(mine.follow, 'KeyF'); assert.equal(mine.map, 'KeyM', 'a map somebody moved stays'); assert.equal(mine.mute, 'Tab');
  for (const id of ['use', 'last']) assert.ok(mine[id] && !['Digit1', 'KeyF', 'Tab'].includes(mine[id]), `${id} took a free key: ${mine[id]}`);
  assert.equal(mine.slot2, 'Digit2'); assert.equal(mine.squad1, 'Digit5');
  // a player who had something on the map's new key
  const tick = settleKeys({ ...V1(), tuck: 'Backquote' }, 1); assert.deepEqual(dupes(tick), []); assert.equal(tick.tuck, 'Backquote'); assert.ok(tick.map && tick.map !== 'Tab' && tick.map !== 'Backquote'); assert.equal(tick.last, 'Tab');
  // saved since: a map put back on Tab was put there, and stays
  const back = settleKeys({ ...DEFAULTS, map: 'Tab', last: 'Backquote' }, KEYS_V); assert.equal(back.map, 'Tab'); assert.equal(back.last, 'Backquote');
});

test('a key map saved with the grenade on V and Rush the gate on G, as they came until version 3, gets them swapped, and a key somebody chose stays', () => {
  const was = { ...DEFAULTS, nade: 'KeyV', gate: 'KeyG' }; assert.deepEqual(settleKeys(was, 2), DEFAULTS);
  const mine = settleKeys({ ...was, nade: 'F7' }, 2); assert.equal(mine.nade, 'F7'); assert.equal(mine.gate, 'KeyG'); assert.deepEqual(dupes(mine), []);
  const old = settleKeys({ follow: 'KeyV', gate: 'KeyG' }, 1); assert.equal(old.follow, 'KeyV'); assert.equal(old.gate, 'KeyG', 'with V somebody\'s own, nothing swaps'); assert.deepEqual(dupes(old), []);
  const since = settleKeys(was, KEYS_V); assert.equal(since.nade, 'KeyV', 'put back since: it stays');
});

test('Ctrl, Alt and the system key cannot be an action\'s key, bound or saved: with a move key they are the browser\'s shortcuts (Ctrl+W closes the tab)', () => {
  const was = KEY.tuck;
  for (const code of ['ControlLeft', 'ControlRight', 'AltLeft', 'MetaLeft']) { assert.equal(rebind('tuck', code), false, code); assert.equal(KEY.tuck, was, code + ' left Tuck where it was'); }
  assert.equal(settleKeys({ tuck: 'ControlLeft' }).tuck, 'KeyC', 'a saved map with Tuck on Ctrl gets C back');
  assert.equal(settleKeys({ grab: 'AltLeft', push: 'MetaLeft' }).grab, 'ShiftLeft');
});

// the key card (Help): one list of what a player can do, its keys read from the live key map
const text = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
// a room with gravity (the forest) is not space: a hit hurts there and a suit is down, so no word of ice may reach its page
const ICY = /froz|freez|thaw|\bice\b/i;
const room = map => createWorld({ battle: 'duel', seats: [0], ...(map ? { map } : {}) }), FOREST = room('forest'), SPACE = room(), DOJO = room('dojo');
// what the page prints, as main.js writes it, and what each room shows: [line, weightless, forest]
const LINES = [
  ['FROZEN', 'FROZEN', 'DOWN'], ['ARMS FROZEN', 'ARMS FROZEN', 'ARMS HURT'], ['Frozen shield', 'Frozen shield', 'Hurt, a shield'],
  ['Condor 1-2 froze your legs', 'Condor 1-2 froze your legs', 'Condor 1-2 hurt your legs'], ['Your legs froze', 'Your legs froze', 'Your legs took a hit'], ['Frozen', 'Frozen', 'Down'], ['Friendly frozen', 'Friendly frozen', 'Friendly down'],
  ['You are frozen', 'You are frozen', 'You are down'], ['Legs thawed', 'Legs thawed', 'Legs work again'],
  ['Condor 1-1 frozen by you', 'Condor 1-1 frozen by you', 'Condor 1-1 downed by you'], ['Back at your gate', 'Back at your gate', 'Back at your gate'],
  ['First to 5 freezes', 'First to 5 freezes', 'First to 5 downs'], ['Your freezes', 'Your freezes', 'Your downs'], ['Ten freezes', 'Ten freezes', 'Ten downs'],
  ['Legs frozen · no push', 'Legs frozen · no push', 'Legs hurt · no jump'],
];
test('a key map from outside keeps only what a browser calls a key: markup in one never reaches the page', () => { const k = settleKeys({ ...DEFAULTS, push: '<img src=x onerror=alert(1)>', tuck: 'KeyX', grab: 7, reload: 'Numpad1' }, KEYS_V); assert.equal(k.push, DEFAULTS.push); assert.equal(k.grab, DEFAULTS.grab); assert.equal(k.tuck, 'KeyX'); assert.equal(k.reload, 'Numpad1'); });
test('a key map saved while Turn upright had a key still loads, without it, and keeps the rest', () => { const k = settleKeys({ ...DEFAULTS, setdown: 'KeyB', tuck: 'KeyX' }, KEYS_V); assert.equal(k.setdown, undefined); assert.equal(k.tuck, 'KeyX'); assert.deepEqual(k, settleKeys({ ...DEFAULTS, tuck: 'KeyX' }, KEYS_V)); });
