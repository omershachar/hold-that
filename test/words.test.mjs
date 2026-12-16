// What the game calls an action: the keyboard's name on a desktop, the on-screen button on a phone, the pad's whenever a pad is in hand.
import { test, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { input, kbd, kbdMove, ACTIONS, KEY, settleKeys, rebind, padName, touchName, actionsFor, nextStyle, styleCode, SLOT_ACTIONS, SQUAD_ACTIONS, KEYS_V } from '../src/client/keys.js';
import { STYLE_NAMES, SLOTS } from '../src/sim/index.js';
import { WORDS, say, tipFor, FIXED, KEYCARD, keyCard, keyCap, keyLabel, squadKeys, bladeWord, swordsWord, gravSay, gravityOn, sayIn, tookDown, gravHint } from '../src/client/words.js';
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

test('every entry is a string, a function, or all three forms of those, and says something in each', () => {
  const all = entries(); assert.ok(all.length > 60, `${all.length} entries`);
  for (const [path, e] of all) {
    if (e && typeof e === 'object') assert.deepEqual(Object.keys(e).sort(), [...FORMS].sort(), `${path} carries a keyboard, a pad and a touch form`);
    for (const f of FORMS) for (const a of STATES) { input.pad = f === 'pad'; input.touch = f === 'touch'; const out = say(e, a); assert.equal(typeof out, 'string', `${path} (${f})`); assert.ok(!/undefined|\[object|NaN/.test(out), `${path} (${f}): ${out}`); }
  }
});

test('every entry index.html asks for is in the table, and the words in its markup are the table\'s, so the page reads right before the script loads', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), at = p => p.split('.').reduce((o, k) => o && o[k], WORDS);
  const asked = [...html.matchAll(/<[a-z0-9]+\b[^<>]*?\bdata-w0?="([^"]+)"[^<>]*>([^<]*)/g)]; assert.equal(asked.length, html.match(/\bdata-w0?=/g).length, 'every data-w is read');
  assert.ok(asked.length > 30, `${asked.length} entries`);
  for (const [, path, typed] of asked) { assert.equal(typeof at(path), 'string', path); assert.equal(typed, at(path), `${path} reads differently in index.html`); }
  for (const [, id] of html.matchAll(/data-words="([^"]+)"/g)) assert.ok(WORDS.settings[id] && WORDS.settings[id].touch, id);
});

test('an entry with one form for every device names no key and no control', () => {
  for (const [path, e] of entries()) if (typeof e !== 'object') for (const a of STATES) { const out = say(e, a); assert.ok(!KEYISH.test(out) && !TYPED.test(out) && !out.includes('<kbd>'), `${path}: ${out}`); }
});

test('key names come from the live key map: with every key moved, no keyboard sentence still names an old one', () => {
  let i = 0; for (const id in KEY) KEY[id] = `Moved${i++}`;
  const fixed = new RegExp(`left click|right click|Move the mouse|${Object.values(FIXED).join('|')}`, 'gi'); // the mouse and Esc are on no key map
  for (const [path, e] of entries()) for (const a of STATES) { const out = say(e, a, 'key').replace(fixed, ''); assert.ok(!TYPED.test(out) && !/\bShift\b/.test(out), `${path}: ${out}`); }
  assert.ok(say(WORDS.hints.charge, A).includes('<kbd>Moved'), 'and the new one is there'); assert.ok(tip(0).includes('Tuck with Moved'), tip(0));
});

test('a tip that names a key reads on a keyboard exactly as the sim wrote it, and every other tip is the sim\'s own', () => {
  for (const id in TIPS) assert.equal(tip(id), TIPS[id].tip, id);
  for (const id in TIPS) if (KEYISH.test(TIPS[id].tip) || BARE.test(TIPS[id].tip) || /blade key/.test(TIPS[id].tip)) assert.ok(WORDS.brief.tips[id], `${id} names a key and has no forms: ${TIPS[id].tip}`);
  for (const b of [...Object.values(TIPS), VERSUS]) assert.ok(!KEYISH.test(b.text) && !BARE.test(b.text), `a briefing names no key: ${b.text}`);
});

test('a desktop keeps its keys', () => {
  assert.equal(kbd('push'), '<kbd>Space</kbd>'); assert.equal(kbd('grab'), '<kbd>Shift</kbd>'); assert.equal(kbd('tuck'), '<kbd>C</kbd>'); assert.equal(kbd('hold'), '<kbd>X</kbd>');
  assert.equal(kbdMove(), '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>');
  assert.equal(say(WORDS.tutorial.practiceStart), 'Shoot, kick and hold the balls. Esc leaves.'); assert.equal(say(WORDS.settings.trim), 'In the air WASD steers a little. Off: a flight is a straight line, by the book');
});

test('a hint names what cuts in the state it is shown in', () => {
  const H = WORDS.hints, bladeOut = { ...A, bladeOut: true };
  assert.ok(say(H.whip, A).includes('<kbd>RMB</kbd> cut')); assert.ok(say(H.whip, bladeOut).includes('<kbd>LMB</kbd> cut'));
  input.touch = true;
  assert.ok(say(H.whip, A).includes('<kbd>Blade</kbd> cut')); assert.ok(say(H.whip, bladeOut).includes('tap <kbd>Cut</kbd>')); assert.ok(say(H.clinch, { ...A, claws: true }).includes('tap <kbd>Claw</kbd>'));
  assert.equal(say(H.whip, { ...A, noCut: true }), 'Whip on'); assert.ok(say(H.hooked, bladeOut).includes('<kbd>Cut</kbd> cut it'));
});

test('a phone names the buttons on screen', () => {
  input.touch = true; const S = WORDS.tutorial.steps;
  assert.equal(kbd('push'), '<kbd>Push</kbd>'); assert.equal(kbd('setdown'), '<kbd>Upright</kbd>'); assert.equal(kbd('last'), '<kbd>Gun</kbd>'); assert.equal(kbd('nade'), '<kbd>Grenade</kbd>'); assert.equal(kbdMove(), '<kbd>Move stick</kbd>');
  assert.equal(say(S.look.s), 'Drag anywhere to look around.');
  assert.ok(say(S.balls.s).includes('Tap <kbd>Fire</kbd> to fire'));
  assert.equal(say(S.blade.s), '<kbd>Blade</kbd> draws the blade and cuts. <kbd>Gun</kbd> swaps back.');
  assert.equal(kbd('throw'), '<kbd>Throw</kbd>', 'a button of its own: no hidden one is needed'); assert.equal(say(S.guard.s), 'Hold <kbd>Blade</kbd> to raise the blade and block.');
  assert.equal(say(WORDS.hud.flagTaken), 'Their flag · hold Flag throws');
  assert.ok(tip('ctf').includes('(hold the Flag button while carrying)'));
  assert.equal(say(WORDS.tutorial.practiceStart), 'Shoot, kick and hold the balls. II leaves.');
});

test('no tip names a key on a phone, and none of them gets markup it cannot show', () => {
  input.touch = true;
  for (const id in TIPS) { const o = tip(id); assert.ok(!KEYISH.test(o) && !BARE.test(o), o); assert.ok(!o.includes('<'), o); }
  assert.ok(tip('survival').includes('Hold Grab next to a frozen teammate'), 'the sentence keeps its capital');
});

test('every action a phone has a button for is named, and nothing else claims one', () => {
  input.touch = true;
  const none = new Set(['rollL', 'rollR', 'map', 'mapRange', 'mute', 'last', 'talk', ...SLOT_ACTIONS, ...SQUAD_ACTIONS]); // (a phone's weapon button steps through what you carry, and its Orders panel picks the squad; voice orders are held on a key)
  for (const [, list] of ACTIONS) for (const [id] of list) if (!none.has(id)) assert.ok(!BARE.test(kbd(id)), `${id}: ${kbd(id)}`);
});

test('a pad wins over the phone it is plugged into', () => {
  input.touch = true; input.pad = true;
  assert.equal(kbd('push'), '<kbd>A</kbd>'); assert.equal(kbd('grab'), '<kbd>LB</kbd>'); assert.equal(kbdMove(), '<kbd>L stick</kbd>');
  assert.equal(say(WORDS.tutorial.practiceStart), 'Shoot, kick and hold the balls. Start leaves.'); assert.ok(say(WORDS.tutorial.steps.balls.s).includes('RT to fire')); assert.ok(tip('tdm').includes('hold LB,'));
  input.ps = true; assert.equal(kbd('push'), '<kbd>Cross</kbd>');
  input.pad = false; input.ps = false; assert.equal(kbd('push'), '<kbd>Push</kbd>');
});

test('the ropes have their names, and the roll has none on a pad or a phone', () => {
  input.touch = true; assert.equal(kbd('lineL'), '<kbd>Rope L</kbd>'); assert.equal(kbd('lineR'), '<kbd>Rope R</kbd>');
  input.touch = false; assert.equal(kbd('lineL'), '<kbd>Q</kbd>'); assert.equal(kbd('lineR'), '<kbd>E</kbd>'); assert.equal(kbd('rollL'), '<kbd>[</kbd>');
  input.pad = true; assert.match(kbd('lineR'), /RB/); assert.equal(kbd('line2'), '<kbd>R3</kbd>'); assert.equal(padName('rollL'), '');
  input.ps = true; assert.match(kbd('lineR'), /R1/);
});

test('Hands has its names everywhere, on a key nothing else had', () => {
  assert.equal(kbd('stow'), '<kbd>Y</kbd>'); input.touch = true; assert.equal(kbd('stow'), '<kbd>Hands</kbd>'); input.pad = true; assert.equal(kbd('stow'), '<kbd>hold L3</kbd>'); assert.equal(kbd('last'), '<kbd>L3</kbd>'); assert.equal(kbd('nade'), '<kbd>Y</kbd>');
  const taken = settleKeys({ follow: 'KeyY' }); assert.equal(taken.follow, 'KeyY'); assert.notEqual(taken.stow, 'KeyY', 'a saved map with Y in use gives Hands a free key');
});

test('a saved keymap leaves no two actions on one key', () => {
  const dupes = k => { const v = Object.values(k); return v.filter((c, i) => v.indexOf(c) !== i); };
  const defaults = Object.fromEntries(ACTIONS.flatMap(([, l]) => l.map(([id, , c]) => [id, c]))), old = { ...defaults, rollL: 'KeyQ', rollR: 'KeyE' }; delete old.lineL; delete old.lineR;
  const a = settleKeys(old); assert.deepEqual(dupes(a), []); assert.equal(a.lineL, 'KeyQ'); assert.equal(a.lineR, 'KeyE'); assert.equal(a.rollL, 'BracketLeft'); assert.equal(a.rollR, 'BracketRight');
  const moved = settleKeys({ ...old, rollL: 'KeyP', rollR: 'KeyO' }); assert.deepEqual(dupes(moved), []); assert.equal(moved.rollL, 'KeyP', 'a roll somebody moved stays'); assert.equal(moved.lineL, 'KeyQ');
  const taken = settleKeys({ ...old, follow: 'KeyQ', rollL: 'KeyP', rollR: 'BracketLeft' }); assert.deepEqual(dupes(taken), []); assert.equal(taken.follow, 'KeyQ', 'a key somebody chose stays theirs'); assert.ok(taken.lineL && taken.lineL !== 'KeyQ');
  const newer = settleKeys({ ...defaults, lineL: 'KeyP', rollL: 'KeyQ' }); assert.deepEqual(dupes(newer), []); assert.equal(newer.rollL, 'KeyQ', 'chosen after the line existed, it stands');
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
  assert.deepEqual(SLOT_ACTIONS.map(id => DEFAULTS[id]), ['Digit1', 'Digit2', 'Digit3', 'Digit4']); assert.deepEqual(SLOTS, ['gun', 'blade', 'm24', 'grenade']);
  assert.equal(DEFAULTS.last, 'Tab'); assert.equal(DEFAULTS.use, 'KeyF'); assert.equal(DEFAULTS.map, 'Backquote'); assert.equal(DEFAULTS.mute, 'KeyM');
  assert.deepEqual(SQUAD_ACTIONS.map(id => DEFAULTS[id]), ['Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0']);
  assert.deepEqual(dupes(DEFAULTS), [], 'no two actions share a default key'); assert.equal(KEYS_V, 4); assert.equal(DEFAULTS.reload, 'KeyR'); assert.equal(DEFAULTS.setdown, 'Semicolon', 'Reload took R from Turn upright, a setting that is off unless asked for');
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

test('the key card has the action only where there is a crate or a machine gun, and only the numbers of the weapons carried', () => {
  const with_ = keyCard({ ...ALL, mg: true, crate: true }), without = keyCard(ALL);
  assert.ok(with_.includes('<kbd>F</kbd></span><span>take or leave the machine gun')); assert.ok(!without.includes('machine gun') && !without.includes('crate')); assert.ok(with_.includes('<kbd>F</kbd></span><span>your weapons back, at your crate'));
  assert.ok(with_.includes('<kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>4</kbd></span><span>a weapon by its number')); assert.ok(with_.includes('<kbd>Tab</kbd></span><span>the weapon before'));
  assert.ok(keyCard({ ...ALL, slots: [1, 2] }).includes('<span class="caps"><kbd>1</kbd><kbd>2</kbd></span>')); assert.ok(!keyCard({ ...ALL, swap: false }).includes('a weapon by its number'));
  assert.ok(with_.includes('<kbd>5–0</kbd></span><span>pick a squad')); assert.ok(with_.includes('<kbd>~</kbd></span><span>map'));
  input.pad = true; const pad = keyCard({ ...ALL, mg: true }); assert.ok(pad.includes('<kbd>B</kbd></span><span>take or leave the machine gun')); assert.ok(!pad.includes('a weapon by its number') && pad.includes('<kbd>L3</kbd></span><span>the weapon before'));
  input.pad = false; input.touch = true; assert.ok(keyCard({ ...ALL, mg: true }).includes('<kbd>Use</kbd></span><span>take or leave the machine gun'));
});

test('the machine gun\'s prompt, the arms note and the squads\' line name the keys as they are bound', () => {
  assert.equal(say(WORDS.arm.mg.take), '<kbd>F</kbd> Take the machine gun'); assert.equal(say(WORDS.arm.mg.leave), '<kbd>F</kbd> leave'); assert.equal(say(WORDS.arm.mg.fire), '<kbd>LMB</kbd> fire');
  assert.equal(say(WORDS.modes.allNote), '<kbd>1–4</kbd> pick one · <kbd>Tab</kbd> last one');
  assert.equal(say(WORDS.hud.ordersTo, { n: 2 }), 'Orders to squad 2 · 5–9 pick · 0 all'); assert.equal(say(WORDS.hud.ordersTo, { n: 0 }), 'Orders to all squads · 5–9 pick · 0 all');
  assert.ok(say(WORDS.tutorial.steps.order.s).includes('press <kbd>X</kbd>: your squad holds it'));
  rebind('use', 'KeyU'); rebind('last', 'CapsLock'); rebind('squad1', 'F6'); rebind('hold', 'KeyH'); assert.ok(say(WORDS.tutorial.steps.order.s).includes('press <kbd>H</kbd>'));
  assert.equal(say(WORDS.arm.mg.take), '<kbd>U</kbd> Take the machine gun'); assert.ok(say(WORDS.modes.allNote).includes('<kbd>Caps</kbd> last one')); assert.ok(say(WORDS.hud.ordersTo, { n: 1 }).includes('F6–9 pick'));
  input.pad = true; assert.equal(say(WORDS.arm.mg.take), '<kbd>B</kbd> Take the machine gun'); assert.equal(say(WORDS.arm.mg.fire), '<kbd>RT</kbd> fire');
  input.pad = false; input.touch = true; assert.equal(say(WORDS.arm.mg.take), '<kbd>Use</kbd> Take the machine gun');
  assert.equal(say(WORDS.arm.now, { carry: 'Sniper' }), 'You drew: Sniper');
});

test('Ctrl, Alt and the system key cannot be an action\'s key, bound or saved: with a move key they are the browser\'s shortcuts (Ctrl+W closes the tab)', () => {
  const was = KEY.tuck;
  for (const code of ['ControlLeft', 'ControlRight', 'AltLeft', 'MetaLeft']) { assert.equal(rebind('tuck', code), false, code); assert.equal(KEY.tuck, was, code + ' left Tuck where it was'); }
  assert.equal(settleKeys({ tuck: 'ControlLeft' }).tuck, 'KeyC', 'a saved map with Tuck on Ctrl gets C back');
  assert.equal(settleKeys({ grab: 'AltLeft', push: 'MetaLeft' }).grab, 'ShiftLeft');
});

test('Set down and the roll are listed only with their setting on, and no sentence names them with it off', () => {
  const ids = l => l.flatMap(([, x]) => x.map(([id]) => id)), roll = ['setdown', 'rollL', 'rollR'];
  for (const id of roll) { assert.ok(!ids(actionsFor(false, false)).includes(id), id); assert.ok(!ids(actionsFor(true, false)).includes(id), id); assert.ok(ids(actionsFor(false, true)).includes(id), id); }
  assert.ok(!ids(ACTIONS).includes('freeze'));
  const S = WORDS.tutorial.steps; assert.ok(!/roll/i.test(say(S.crawl.s, { roll: false }, 'key'))); assert.ok(say(S.crawl.s, { roll: true }, 'key').includes('Hold <kbd>;</kbd> and move the mouse to roll'));
  for (const f of FORMS) for (const id in WORDS.brief.tips) assert.ok(!/set down|gate is down|own legs/i.test(say(WORDS.brief.tips[id], {}, f)), `${id} ${f}`);
});

test('the blade line names your style with the real swing on, and nothing with it off', () => {
  assert.equal(bladeWord('In hand', 'strong', true), 'In hand · strong'); assert.equal(bladeWord('In hand', 'fast', true), 'In hand · fast');
  assert.equal(bladeWord(swordsWord(2), 'fast', true), 'Two swords · fast'); assert.equal(bladeWord(swordsWord(1), 'fast', false), 'One sword');
  assert.equal(bladeWord('In hand', 'strong', false), 'In hand'); assert.equal(bladeWord('In hand', undefined, true), 'In hand');
});

test('the blade style goes fast, medium, strong and round again, and the command carries it as the rules number it', () => {
  assert.deepEqual(['fast', 'medium', 'strong'].map(nextStyle), ['medium', 'strong', 'fast']); assert.equal(nextStyle(undefined), 'fast');
  for (const name of STYLE_NAMES) assert.equal(STYLE_NAMES[styleCode(name) - 1], name); assert.equal(styleCode('nonsense'), 2, 'a style nobody chose is the medium one');
});

test('the blade style is an action with a key, a pad button and a touch button, listed only with the real swing on', () => {
  const ids = list => list.flatMap(([, l]) => l.map(([id]) => id));
  assert.ok(ids(actionsFor(true)).includes('style')); assert.ok(!ids(actionsFor(false)).includes('style')); assert.equal(ids(actionsFor(false, true, true)).length, ids(ACTIONS).length - 1);
  assert.equal(DEFAULTS.style, 'KeyN'); assert.equal(Object.values(DEFAULTS).filter(c => c === 'KeyN').length, 1, 'no other action has its key');
  assert.equal(padName('style'), 'LT + B'); assert.equal(touchName('style'), 'Style');
  assert.equal(settleKeys({ push: 'KeyN' }).style !== 'KeyN' && !!settleKeys({ push: 'KeyN' }).style, true, 'a saved map with N taken gives it a free key');
});

test('with the real swing off the whip\'s words are the instant cut\'s, as they were; with it on they are the swing\'s', () => {
  assert.equal(say(WORDS.feed.whip, { swing: false, strong: 16 }), 'Whip on · next cut goes through');
  assert.equal(say(WORDS.feed.whip, { swing: true, strong: 16 }), 'Whip on · swing fast');
  assert.equal(say(WORDS.hints.whip, { ...A, bladeOut: true }), 'Whip on · <kbd>LMB</kbd> cut');
  assert.equal(say(WORDS.hints.whipSwing, { ...A, bladeOut: true }), 'Whip on · <kbd>LMB</kbd> swing fast');
  input.touch = true; assert.equal(say(WORDS.hints.whipSwing, { ...A, noCut: true }), 'Whip on');
});

// the key card (Help): one list of what a player can do, its keys read from the live key map
const text = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
test('the key card is rows of a key and a few words under at most four heads, with no paragraph', () => {
  assert.ok(KEYCARD.length <= 4); const card = keyCard(ALL);
  assert.equal(card.match(/<h3>/g).length, KEYCARD.length); assert.ok(!/<p\b/.test(card));
  for (const [, rows] of KEYCARD) for (const r of rows) { assert.ok(r.does.split(' ').length <= 6 && r.does.length <= 34, r.does); assert.ok(!KEYISH.test(r.does) && !BARE.test(r.does) && !r.does.includes('<'), `a row names no key: ${r.does}`); }
  assert.ok(card.includes('<li><span class="caps"><kbd>Space</kbd></span><span>push off · kick</span></li>'), card);
  assert.ok(card.includes('<kbd>Q</kbd><kbd>E</kbd></span><span>ropes, a hand each'), 'the two ropes are one row'); assert.ok(card.includes('<kbd>RMB</kbd></span><span>blade · hold to guard'));
});

test('every action of the key map is on the card and has its name in Settings > Keys, so neither goes out of date', () => {
  const card = keyCard({ ...ALL, mg: true, tell: true, voice: true });
  // (the squads' keys are one cap on the card, from the first squad's to the one for all of them)
  for (const [, list] of ACTIONS) for (const [id] of list) { assert.ok(SQUAD_ACTIONS.includes(id) ? card.includes(`<kbd>${squadKeys()}</kbd>`) : card.includes(kbd(id)), `${id} is on the card`); assert.ok(keyLabel(id), `${id} has a name`); }
  for (const id in FIXED) assert.ok(card.includes(`<kbd>${FIXED[id]}</kbd>`), `${id}: the mouse and Esc are on it too`);
});

test('the card shows the player\'s own key after a rebind, a pad\'s buttons on a pad and the buttons on screen on a phone', () => {
  rebind('push', 'KeyP'); assert.ok(keyCard(ALL).includes('<kbd>P</kbd></span><span>push off')); assert.ok(!keyCard(ALL).includes('<kbd>Space</kbd>'));
  input.pad = true; const pad = keyCard(ALL); assert.ok(pad.includes('<kbd>A</kbd></span><span>push off')); assert.ok(pad.includes('<kbd>RT</kbd></span><span>fire')); assert.ok(pad.includes('<kbd>hold RB</kbd></span><span>ropes'));
  assert.ok(!/roll the view|sound on or off|>map</.test(pad), 'a pad has no roll, no mute and no map button'); assert.equal(keyCap('rolls'), '');
  input.pad = false; input.touch = true; const phone = keyCard(ALL);
  assert.ok(phone.includes('<kbd>Push</kbd></span><span>push off')); assert.ok(phone.includes('<kbd>Rope L</kbd><kbd>Rope R</kbd>')); assert.ok(phone.includes('<kbd>Orders</kbd></span><span>order your squad')); assert.ok(!phone.includes('this card'), 'a phone opens the card from the pause: one row for that button, not two');
  assert.ok(!/follow me|restart|sandbox/.test(phone), 'the five orders are behind one button, and a phone has no restart key'); assert.ok(!KEYISH.test(text(phone)) && !BARE.test(phone), text(phone));
});

test('the card leaves out what the battle does not have', () => {
  const bare = keyCard({ own: true, squads: true });
  for (const w of ['ropes', 'hold to guard', 'throw the blade', 'scope', 'next weapon', 'blade style', 'roll the view', 'under your feet']) assert.ok(!bare.includes(w), w);
  assert.ok(keyCard({ ...ALL, grav: true, squads: false }).includes('</span><span>jump</span>')); assert.ok(!keyCard({ ...ALL, squads: false }).includes('<h3>Squad</h3>'));
  assert.ok(!keyCard({ ...ALL, own: false }).includes('restart'), 'no restart in a room on a server');
});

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
test('the forest says hurt, down and back up; space and the dojo print every line exactly as written', () => {
  assert.deepEqual([FOREST, SPACE, DOJO, null].map(gravityOn), [true, false, false, false]);
  for (const [line, space, forest] of LINES) { assert.equal(sayIn(SPACE, line), space); assert.equal(sayIn(DOJO, line), space); assert.equal(sayIn(FOREST, line), forest); }
  assert.deepEqual([WORDS.grav.impact.stagger, WORDS.grav.impact.legs, WORDS.grav.impact.full], ['Staggered', 'Legs hurt', 'Down']);
});

test('in the forest no line the page builds says frozen, freeze, thaw or ice', () => {
  for (const [path, e] of entries()) for (const f of FORMS) for (const a of [...STATES, { ...A, swing: true, strong: 16 }]) {
    input.pad = f === 'pad'; input.touch = f === 'touch'; const out = sayIn(FOREST, say(e, a)); assert.ok(!ICY.test(out), `${path} (${f}): ${out}`);
  }
  for (const id of Object.keys(MODES)) assert.ok(!ICY.test(sayIn(FOREST, MODES[id].intro || '')), `the intro line of ${id}`);
});

test('a name is never rewritten: a player called Frozen Fox or Ice stays so in the forest', () => {
  assert.equal(sayIn(FOREST, 'Frozen Fox frozen by Ice', ['Frozen Fox', 'Ice']), 'Frozen Fox downed by Ice');
  assert.equal(sayIn(FOREST, 'You thawed Ice.', ['Ice']), 'You helped up Ice.');
  assert.equal(gravSay('Frozen Fox · frozen', true, ['Frozen Fox']), 'Frozen Fox · down');
});

// every literal of main.js with an icy word in it, and how it reaches the page: through gs() (or a function that calls it), or on a screen gs() rewrites whole
test('every icy line in main.js reaches the page through the forest\'s words, and comes out with none', () => {
  const src = readFileSync(new URL('../src/client/main.js', import.meta.url), 'utf8'), lines = src.split('\n'), body = n => (src.match(new RegExp(`\\nfunction ${n}\\([^]*?\\n}`)) || [''])[0];
  const lit = l => [...l.matchAll(/'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)].map(m => (m[1] ?? m[2]).replace(/\$\{[^}]*\}/g, ' ')).filter(t => ICY.test(t) && /[A-Za-z] [a-z]|^[A-Z]+( [A-Z]+)?$|^[Ff]rozen$/.test(t));
  // the routes: the printers that call gs(), and the functions whose words land on a screen rewritten whole (the end screen) or handed to one (the objective)
  for (const f of ['log', 'killLog', 'hitLabel', 'flashStatus', 'setObjective', 'showPrompt', 'waveBanner']) assert.match(body(f), /\bgs\(/, `${f} goes through gs`);
  for (const f of ['showEnd', 'showArenaEnd', 'showHuntEnd', 'showWatchEnd']) assert.match(body(f), /gravText\(\$\('end'\)\); state\.mode = 'end'/, `${f} rewrites the end screen`);
  assert.equal([...src.matchAll(/sc\.medals/g)].length, [...body('showEnd').matchAll(/sc\.medals/g), ...body('showArenaEnd').matchAll(/sc\.medals/g), ...body('showHuntEnd').matchAll(/sc\.medals/g), ...body('saveStanding').matchAll(/sc\.medals/g)].length, 'medals are shown on the end screen only (saveStanding keeps them, and nothing shows what it keeps)');
  assert.ok(!/\.medals\b/.test(src.replace(/sc\.medals/g, '')), 'nothing reads a kept standing\'s medals');
  assert.ok(!/(?<!function )arenaObjective\(\)/.test(src.replace(/setObjective\(\.\.\.arenaObjective\(\)\)/g, '')), 'the arena objective only goes to setObjective');
  assert.match(body('gs'), /sayIn\(world,/); assert.match(body('gravOn'), /gravityOn\(world\)/);
  const SCREENS = ['arenaScore', 'huntScore', 'computeScore', 'showEnd', 'showArenaEnd', 'showHuntEnd', 'showWatchEnd', 'arenaObjective'], ROUTE = /\bgs\(|\blog\(|killLog\(|hitLabel\(|flashStatus\(|setObjective\(|showPrompt\(|waveBanner\(/;
  let fn = '', n = 0;
  lines.forEach((l, i) => { const m = l.match(/^function (\w+)/); if (m) fn = m[1]; const found = lit(l); if (!found.length) return; n += found.length;
    assert.ok(ROUTE.test(l) || SCREENS.includes(fn) || ROUTE.test(lines[i + 1] || ''), `main.js:${i + 1} (${fn}) prints ${found[0]} with no route through gs`);
    for (const t of found) assert.ok(!ICY.test(sayIn(FOREST, t)), `main.js:${i + 1}: ${t} -> ${sayIn(FOREST, t)}`); });
  assert.ok(n > 20, `${n} lines`);
});

test('in the forest a landing that puts you down says what took you down, and hurt legs are offered no jump and no roll', () => {
  assert.equal(tookDown('ground', 'you'), 'The ground took you down'); assert.equal(tookDown('trunk', 'Condor 1-1'), 'A trunk took Condor 1-1 down');
  assert.equal(tookDown('edge', 'you'), 'A wall took you down'); assert.equal(tookDown(null, 'you'), 'You hit hard: down');
  const s = { fr: { legs: true }, contact: { n: { y: 1 }, kind: 'wall' }, line: null, line2: null, gas: 1 }, air = { ...s, contact: null };
  for (const f of FORMS) { input.pad = f === 'pad'; input.touch = f === 'touch'; for (const t of [gravHint(s, false), gravHint(air, false)]) assert.ok(/Legs hurt/.test(t) && /rope/.test(t) && !/jump|roll/.test(t), `${f}: ${t}`); }
});
