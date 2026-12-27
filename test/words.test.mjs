// What the game calls an action: the keyboard's name on a desktop, the on-screen button on a phone, the pad's whenever a pad is in hand.
import { test, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { input, kbd, kbdMove, ACTIONS, KEY, settleKeys, rebind, padName, touchName, actionsFor, SLOT_ACTIONS, SQUAD_ACTIONS, KEYS_V } from '../src/client/keys.js';
import { SLOTS } from '../src/sim/index.js';
import { clash } from '../src/client/keyshare.js';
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

// actions on one key that contradict each other (keyshare.js): none may
const dupes = k => Object.keys(k).filter(a => k[a] && Object.keys(k).some(b => a !== b && k[a] === k[b] && clash(a, b)));
test('a saved keymap leaves no two actions on one key that contradict', () => {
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

const V1 = () => { const d = Object.fromEntries(ACTIONS.flatMap(([, l]) => l.map(([id, , c]) => [id, c]))); for (const id of ['use', 'last', ...SLOT_ACTIONS, ...SQUAD_ACTIONS]) delete d[id]; d.map = 'Tab'; return d; };
test('the weapons are on 1 to 5 in the order of the rules, Tab is the last one, F is the action and Z the orders; squads, map and sound come with no key', () => {
  assert.deepEqual(SLOT_ACTIONS.map(id => DEFAULTS[id]), ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5']); assert.deepEqual(SLOTS, ['gun', 'blade', 'm24', 'grenade', 'pistol']);
  assert.equal(DEFAULTS.last, 'Tab'); assert.equal(DEFAULTS.use, 'KeyF'); assert.equal(DEFAULTS.orders, 'KeyZ'); for (const id of [...SQUAD_ACTIONS, 'map', 'mapRange', 'mute', 'help', 'gate']) assert.equal(DEFAULTS[id], null, id);
  assert.deepEqual(dupes(DEFAULTS), []); assert.equal(KEYS_V, 6); assert.equal(DEFAULTS.reload, 'KeyR'); assert.equal(DEFAULTS.setdown, undefined, 'no Turn upright: Tuck twice levels the view');
  assert.equal(padName('use'), 'B'); assert.equal(touchName('use'), 'Use'); assert.equal(padName('last'), 'L3', 'a tap of L3 is the way back, as Tab'); assert.equal(DEFAULTS.nade, 'KeyG'); assert.equal(DEFAULTS.swap, undefined, 'no Swap: Tab is the switch');
});
// every key as it came in version 4, about forty-eight of them
const V4 = { ...DEFAULTS, stow: 'KeyY', lay: 'KeyU', detonate: 'KeyI', throw: 'KeyT', follow: 'KeyZ', hold: 'KeyX', gate: 'KeyV', spread: 'KeyB', lock: 'KeyL', talk: 'KeyK', squad1: 'Digit5', squad2: 'Digit6', squad3: 'Digit7', squad4: 'Digit8', squad5: 'Digit9', squadAll: 'Digit0', replay: 'KeyN', view: 'Comma', watch: 'F4', ghost: 'KeyO', inspect: 'KeyP', film: 'Period', help: 'KeyH', map: 'Backquote', mapRange: 'KeyJ', mute: 'KeyM', restart: 'Backspace' }; delete V4.orders; delete V4.slot5;
test('a key map from before the short list: what nobody moved takes its new place or none, and every key its player chose is still his', () => {
  assert.deepEqual(settleKeys(V4, 4), DEFAULTS); const mine = settleKeys({ ...V4, tuck: 'KeyJ', follow: 'KeyX', nade: 'KeyZ', mapRange: 'KeyC', mute: 'F7' }, 4); assert.deepEqual([mine.tuck, mine.follow, mine.nade, mine.mapRange, mine.mute], ['KeyJ', 'KeyX', 'KeyZ', 'KeyC', 'F7']);
  assert.deepEqual(dupes(mine), []); assert.ok(mine.orders && mine.orders !== 'KeyZ'); assert.ok(mine.stow && mine.stow !== 'KeyX', 'never two at once on a key he gave to one'); assert.equal(mine.help, null); assert.deepEqual(settleKeys(mine, KEYS_V), mine);
});

test('a key map saved before the numbers were weapons keeps every key its player chose, and ends with no key used twice', () => {
  const plain = settleKeys(V1(), 1); assert.deepEqual(plain, DEFAULTS, 'a map with nothing moved is today\'s defaults');
  // a player who put Swap on 1, Follow me on F and the map on M (and so the sound on Tab, by the swap a rebind makes)
  const mine = settleKeys({ ...V1(), swap: 'Digit1', follow: 'KeyF', map: 'KeyM', mute: 'Tab' }, 1); assert.deepEqual(dupes(mine), []);
  assert.equal(mine.swap, undefined, 'Swap is gone, and its key is free again'); assert.equal(mine.slot1, 'Digit1'); assert.equal(mine.follow, 'KeyF'); assert.equal(mine.map, 'KeyM', 'a map somebody moved stays'); assert.equal(mine.mute, 'Tab');
  for (const id of ['use', 'last']) assert.ok(mine[id] && !['Digit1', 'KeyF', 'Tab'].includes(mine[id]), `${id} took a free key: ${mine[id]}`); assert.equal(mine.slot2, 'Digit2'); assert.equal(mine.slot5, 'Digit5');
  // saved since: a map put back on Tab was put there, and stays
  const back = settleKeys({ ...DEFAULTS, map: 'Tab', last: 'Backquote' }, KEYS_V); assert.equal(back.map, 'Tab'); assert.equal(back.last, 'Backquote');
});

test('two builds called their key map version 5, one with the handgun and the squads on 6 to 0, one with the short list: both come out the same, a chosen key stays, and settling twice changes nothing', () => {
  const long = { ...V4, slot5: 'Digit5', squad1: 'Digit6', squad2: 'Digit7', squad3: 'Digit8', squad4: 'Digit9', squad5: 'Digit0', squadAll: 'Minus' }; assert.deepEqual(settleKeys(long, 5), DEFAULTS); const short = { ...DEFAULTS }; delete short.slot5; assert.deepEqual(settleKeys(short, 5), DEFAULTS);
  const mine = settleKeys({ ...long, squad2: 'F7', tuck: 'Digit7' }, 5); assert.equal(mine.squad2, 'F7'); assert.equal(mine.tuck, 'Digit7'); assert.equal(mine.slot5, 'Digit5'); assert.deepEqual(settleKeys(mine, KEYS_V), mine);
  const five = settleKeys({ ...short, squad1: 'Digit5' }, 5); assert.equal(five.squad1, 'Digit5', 'he gave 5 to a squad himself'); assert.ok(five.slot5 && five.slot5 !== 'Digit5');
});

test('a key map saved with the grenade on V and Rush the gate on G, as they came until version 3, gets G for the grenade, and a key somebody chose stays', () => {
  const was = { ...DEFAULTS, nade: 'KeyV', gate: 'KeyG' }; assert.deepEqual(settleKeys(was, 2), DEFAULTS);
  const mine = settleKeys({ ...was, nade: 'F7' }, 2); assert.equal(mine.nade, 'F7'); assert.equal(mine.gate, null); assert.deepEqual(dupes(mine), []);
  const old = settleKeys({ follow: 'KeyV', gate: 'KeyG' }, 1); assert.equal(old.follow, 'KeyV'); assert.equal(old.nade, 'KeyG'); assert.deepEqual(dupes(old), []);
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
test('on footing where there is a run the line says run, sprint, jump and rope, and climb only on a wall; without one it says what it said', () => {
  const on = y => ({ contact: { n: { y } }, crawl: {} }), plain = h => String(h).replace(/<[^>]+>/g, ''), was = input.pad; input.pad = false;
  try { const run = plain(gravHint(on(1), false, true)); for (const w of ['run', 'sprint', 'jump', 'rope']) assert.ok(run.includes(w), run); assert.ok(!run.includes('climb'), run); assert.ok(plain(gravHint(on(0), false, true)).includes('climb')); assert.equal(plain(gravHint(on(0), false, true)), plain(gravHint(on(0), false))); assert.ok(!plain(gravHint(on(1), false)).includes('sprint')); } finally { input.pad = was; }
});
