// What the game calls an action: the keyboard's name on a desktop, the on-screen button on a phone, the pad's whenever a pad is in hand.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { input, kbd, kbdMove, forTouch, ACTIONS, settleKeys, padName } from '../src/client/keys.js';
import { BATTLES, MODES } from '../src/sim/index.js';

const KEYISH = /\bWASD\b|left click|right click|\bclick\b|\bmouse\b|\bSpace\b|\bShift\b|\bEsc\b|\bRMB\b|\bLMB\b/i, BARE = /<kbd>[A-Z0-9]<\/kbd>|\bPress [A-Z]\b|\bwith [A-Z]\b|\([A-Z]\)/;
const TEXTS = [...BATTLES, ...Object.values(MODES)].flatMap(b => [b.text, b.tip]);
beforeEach(() => { input.pad = false; input.ps = false; input.touch = false; });

test('a desktop keeps its keys and every word of its briefings', () => {
  assert.equal(kbd('push'), '<kbd>Space</kbd>'); assert.equal(kbd('grab'), '<kbd>Shift</kbd>'); assert.equal(kbd('freeze'), '<kbd>F</kbd>'); assert.equal(kbd('hold'), '<kbd>X</kbd>');
  assert.equal(kbdMove(), '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>');
  for (const t of TEXTS) assert.equal(forTouch(t), t);
  assert.equal(forTouch('Left click to fire. Hold right click. Esc to leave.'), 'Left click to fire. Hold right click. Esc to leave.');
});

test('a phone names the buttons on screen', () => {
  input.touch = true;
  assert.equal(kbd('push'), '<kbd>Push</kbd>'); assert.equal(kbd('setdown'), '<kbd>Set down</kbd>'); assert.equal(kbd('freeze'), '<kbd>Frz legs</kbd>'); assert.equal(kbd('swap'), '<kbd>Gun</kbd>'); assert.equal(kbdMove(), '<kbd>Move stick</kbd>');
  assert.equal(forTouch('Move the mouse. Your head turns. Drag on a phone.'), 'Drag anywhere. Your head turns.');
  assert.equal(forTouch('Left click to fire: a hit.'), 'Tap <kbd>Fire</kbd>: a hit.');
  assert.equal(forTouch('Right click draws it and cuts; while it is out your trigger cuts too and the gun is away. <kbd>Gun</kbd> swaps back. <kbd>Blade + Set down</kbd> throws it.'), '<kbd>Blade</kbd> draws it and cuts; while it is out <kbd>Fire</kbd> reads <kbd>Cut</kbd> and the gun is away. <kbd>Gun</kbd> swaps back. <kbd>Blade + Set down</kbd> throws it.');
  assert.equal(kbd('throw'), '<kbd>Blade + Set down</kbd>'); assert.equal(forTouch('Hold right click: the blade is up.'), 'Hold <kbd>Blade</kbd>: the blade is up.');
  assert.equal(forTouch('Bring it to yours. Hold the blade key to throw it.'), 'Bring it to yours. Hold the Flag button to throw it.');
  assert.ok(forTouch(MODES.ctf.tip).includes('(hold the Flag button while carrying)'), MODES.ctf.tip);
  assert.equal(forTouch('Shoot the balls. Esc to leave.'), 'Shoot the balls. II to leave.');
});

test('no briefing or tip names a key on a phone, and none of them gets markup it cannot show', () => {
  input.touch = true;
  for (const t of TEXTS) { const o = forTouch(t); assert.ok(!KEYISH.test(o) && !BARE.test(o), o); assert.ok(!o.includes('<'), o); }
  assert.ok(forTouch(MODES.survival.tip).includes('Hold Grab next to a frozen teammate'), 'the sentence keeps its capital');
});

test('every action a phone has a button for is named, and nothing else claims one', () => {
  input.touch = true;
  const none = new Set(['rollL', 'rollR', 'map', 'mute']);
  for (const [, list] of ACTIONS) for (const [id] of list) if (!none.has(id)) assert.ok(!BARE.test(kbd(id)), `${id}: ${kbd(id)}`);
});

test('a pad wins over the phone it is plugged into', () => {
  input.touch = true; input.pad = true;
  assert.equal(kbd('push'), '<kbd>A</kbd>'); assert.equal(kbd('grab'), '<kbd>LB</kbd>'); assert.equal(kbdMove(), '<kbd>L stick</kbd>');
  assert.equal(forTouch('Left click to fire. Hold Shift. Esc to leave.'), 'RT to fire. Hold LB. Start to leave.');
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
  assert.equal(kbd('stow'), '<kbd>Y</kbd>'); input.touch = true; assert.equal(kbd('stow'), '<kbd>Hands</kbd>'); input.pad = true; assert.equal(kbd('stow'), '<kbd>hold L3</kbd>'); assert.equal(kbd('swap'), '<kbd>L3</kbd>'); assert.equal(kbd('freeze'), '<kbd>B</kbd>');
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
