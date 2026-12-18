// The sandbox's pictures, drafts, cues and layout (src/client/sbxicons.js, sbxdrafts.js, sbxcues.js, sbxlayout.js): plain data and logic, no DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS } from '../src/client/keys.js';
import { WORDS } from '../src/client/words.js';
import { NONE, setupKeys, ALL_ACTIONS } from '../src/client/keysetups.js';
import { PIC, groupOf, iconSvg, drawable } from '../src/client/sbxicons.js';
import { DRAFTS, draftById } from '../src/client/sbxdrafts.js';
import { CUES, inputOf, makeCues } from '../src/client/sbxcues.js';
import { BOARD, keyActions, unbound, moved } from '../src/client/sbxlayout.js';

const DEFAULTS = Object.fromEntries(ACTIONS.flatMap(([, l]) => l.map(([id, , code]) => [id, code])));
const fakeStore = (init = {}) => { const m = new Map(Object.entries(init).map(([k, v]) => [k, JSON.stringify(v)])); return { get: (k, d) => m.has(k) ? JSON.parse(m.get(k)) : d, set: (k, v) => m.set(k, JSON.stringify(v)) }; };

test('a draft is one row of the table: an id, a picture it has, a one-word name, a way to read and set it, and optionally the input it takes over', () => {
  assert.ok(DRAFTS.length >= 1); assert.equal(new Set(DRAFTS.map(d => d.id)).size, DRAFTS.length);
  for (const d of DRAFTS) {
    assert.equal(typeof d.id, 'string'); assert.ok(PIC[d.icon], `${d.id} has a picture`); assert.ok(WORDS.sbx.drafts[d.id] && !/\s/.test(WORDS.sbx.drafts[d.id]), `${d.id} has one word`);
    const S = {}; d.set(S, true); assert.equal(d.get(S), true); d.set(S, false); assert.equal(d.get(S), false);
    if (d.binds) assert.ok([d.binds.key, d.binds.mouse, d.binds.action].filter(Boolean).length === 1 && (!d.binds.mouse || ['left', 'middle', 'right', 'wheel'].includes(d.binds.mouse)), `${d.id} takes over one input`);
  }
  assert.equal(draftById('holo').get({ holo: 1 }), true); assert.equal(draftById('nope'), null);
});

test('every picture draws, and the colour groups cover the actions that fight, move and use', () => {
  for (const [id, p] of Object.entries(PIC)) { assert.ok(drawable(p), id); assert.match(iconSvg(id), /^<svg/); }
  assert.equal(groupOf('forward'), 'move'); assert.equal(groupOf('lay'), 'fight'); assert.equal(groupOf('use'), 'tools'); assert.equal(groupOf('follow'), 'other');
  assert.match(iconSvg('nothing-at-all'), /<path/);
});

test('there are at most five cues, in one order, and each is an input of the setup in force', () => {
  assert.ok(CUES.length <= 5); const c = makeCues({ store: fakeStore() }), today = setupKeys('today', DEFAULTS, {}), seen = [];
  for (let i = 0; i < 6; i++) { const cur = c.current(today); if (!cur) break; seen.push(cur.id); const press = cur.input.mouse ? { mouse: cur.input.mouse } : { key: cur.input.key }; assert.equal(c.press(press, today), true); }
  assert.deepEqual(seen, CUES.map(x => x.id)); assert.equal(c.finished, true); assert.equal(c.current(today), null);
});

test('a cue asks for the key of the setup in force, and moves on only when that input is pressed', () => {
  const store = fakeStore(), c = makeCues({ store }), today = setupKeys('today', DEFAULTS, {}), std = setupKeys('standard', DEFAULTS, {});
  assert.deepEqual(c.current(today).input, { mouse: 'left', action: 'fire' }); assert.equal(c.press({ key: 'KeyW' }, today), false); assert.equal(c.press({ mouse: 'left' }, today), true);
  assert.equal(c.current(today).id, 'move'); assert.equal(c.current(today).input.key, today.forward); assert.equal(c.current({ ...today, forward: 'KeyI' }).input.key, 'KeyI');
  assert.equal(c.press({ key: today.forward }, today), true); const grab = c.current(std); assert.equal(grab.id, 'grab'); assert.equal(grab.input.key, 'ShiftLeft'); assert.equal(grab.world, 'hold');
  assert.equal(c.press({ key: 'ShiftLeft' }, std), true); assert.equal(c.current(std).id, 'use'); assert.equal(c.current(std).input.key, 'KeyF'); assert.equal(c.current(std).world, 'crate');
});

test('a cue for an action the setup gives no key is passed over, not asked for', () => {
  const c = makeCues({ store: fakeStore() }), keys = { ...setupKeys('today', DEFAULTS, {}), forward: NONE };
  c.press({ mouse: 'left' }, keys); assert.equal(c.current(keys).id, 'grab'); assert.equal(inputOf(CUES.find(x => x.id === 'move'), keys), null);
});

test('skipped or finished, the cues never come back, in this browser or the next, until they are asked for', () => {
  const store = fakeStore(), c = makeCues({ store }); assert.equal(c.finished, false); c.skip(); assert.equal(c.finished, true); assert.equal(c.current(DEFAULTS), null);
  const next = makeCues({ store }); assert.equal(next.finished, true); assert.equal(next.current(DEFAULTS), null);
  next.restart(); assert.equal(next.finished, false); assert.equal(next.current(DEFAULTS).id, CUES[0].id); assert.equal(makeCues({ store }).finished, false);
});

test('the layout: a key shows its action, an action off the board is in the tray, and a switch names the pictures that move', () => {
  const today = setupKeys('today', DEFAULTS, {}), std = setupKeys('standard', DEFAULTS, {}), on = keyActions(std);
  assert.equal(on.get('KeyW'), 'forward'); assert.equal(on.get('KeyX'), 'lay'); assert.ok(!on.has('KeyU'));
  assert.ok(unbound(std).includes('squad1') && unbound(std).includes('rollL') && !unbound(std).includes('forward'));
  const m = moved(today, std); assert.ok(m.some(([a, from, to]) => a === 'lay' && from === 'KeyU' && to === 'KeyX')); assert.ok(!m.some(([a]) => a === 'forward'));
  for (const [, from, to] of m) { assert.ok(BOARD.includes(from) && BOARD.includes(to)); assert.notEqual(from, to); }
  assert.ok(ALL_ACTIONS.every(a => a in today));
});
