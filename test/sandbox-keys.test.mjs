// The sandbox's key setups (src/client/keysetups.js, sbxstate.js): plain data and the apply and restore of the live key map.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS } from '../src/client/keys.js';
import { WORDS } from '../src/client/words.js';
import { NONE, SETUP_IDS, STANDARD, LEFT_REACH, EITHER_HAND, FIGHT, ALL_ACTIONS, setupKeys, bindIn, clashes, changed, makeKeyHolder } from '../src/client/keysetups.js';
import { makeSandbox } from '../src/client/sbxstate.js';

const DEFAULTS = Object.fromEntries(ACTIONS.flatMap(([, l]) => l.map(([id, , code]) => [id, code])));
const fakeStore = (init = {}) => { const m = new Map(Object.entries(init).map(([k, v]) => [k, JSON.stringify(v)])); return { get: (k, d) => m.has(k) ? JSON.parse(m.get(k)) : d, set: (k, v) => m.set(k, JSON.stringify(v)), raw: m }; };

test('every setup binds every action to one key or to none, and no key does two things', () => {
  for (const id of SETUP_IDS) { const map = setupKeys(id, DEFAULTS, {}); assert.deepEqual(Object.keys(map).sort(), ALL_ACTIONS.slice().sort(), id); assert.deepEqual(clashes(map), [], id); }
});

test('Today is the saved keys as they are, and Yours so far is Today with what was changed laid over it', () => {
  const today = { ...DEFAULTS, lay: 'KeyP' }; assert.deepEqual(setupKeys('today', today, {}), today);
  assert.deepEqual(setupKeys('mine', today, {}), today); assert.equal(setupKeys('mine', today, { reload: 'KeyV' }).reload, 'KeyV'); assert.equal(setupKeys('mine', today, { reload: 'KeyV' }).lay, 'KeyP');
});

test('Standard keeps every fight action in the left hand\'s reach and the rest on keys either hand may press, or on none', () => {
  const map = setupKeys('standard', DEFAULTS, {});
  for (const a of FIGHT) assert.ok(LEFT_REACH.includes(map[a]), `${a} on ${map[a]}`);
  for (const [a, code] of Object.entries(map)) if (code !== NONE) assert.ok(LEFT_REACH.includes(code) || EITHER_HAND.includes(code), `${a} on ${code}`);
  for (const code of Object.values(STANDARD)) assert.ok(!/^F\d|^Bracket|^Semicolon|^Backspace/.test(code), code);
});

test('Standard is the research\'s layout A: hands on the grave key, mines laid on X, Use on F, Backspace and the squad keys free', () => {
  const m = setupKeys('standard', DEFAULTS, {});
  assert.equal(m.stow, 'Backquote'); assert.equal(m.lay, 'KeyX'); assert.equal(m.use, 'KeyF'); assert.equal(m.restart, NONE); assert.equal(m.squad1, NONE); assert.equal(m.setdown, NONE);
  for (const a of ['forward', 'back', 'left', 'right', 'push', 'grab', 'tuck', 'lineL', 'lineR', 'reload', 'nade', 'throw']) assert.equal(m[a], DEFAULTS[a], a);
});

test('binding a key in a map swaps with the action that had it, as rebinding does outside, and never binds none', () => {
  const m = bindIn(DEFAULTS, 'reload', 'KeyG'); assert.equal(m.reload, 'KeyG'); assert.equal(m.nade, 'KeyR'); assert.deepEqual(clashes(m), []);
  assert.deepEqual(bindIn(DEFAULTS, 'reload', NONE), DEFAULTS); assert.deepEqual(changed(m, DEFAULTS).sort(), ['nade', 'reload']);
});

test('every action, every setup and every draft has its word, and no action the keys can carry is left without a picture', async () => {
  const { PIC } = await import('../src/client/sbxicons.js'), { DRAFTS } = await import('../src/client/sbxdrafts.js');
  for (const a of ALL_ACTIONS) { assert.ok(WORDS.sbx.short[a], a); assert.ok(PIC[a], 'picture for ' + a); }
  for (const id of SETUP_IDS) assert.ok(WORDS.sbx.setups[id], id);
  for (const d of DRAFTS) assert.ok(WORDS.sbx.drafts[d.id], d.id);
  for (const w of ['orders', 'fire', 'blade', 'watch', 'holo', 'wheel']) assert.ok(WORDS.sbx.short[w] && PIC[w], w);
});

test('the live key map is changed inside and put back on leaving, and the saved keys are never written', () => {
  const live = { ...DEFAULTS }, saved = { reload: 'KeyV' }, store = fakeStore({ keys: saved, keysV: 4 }), h = makeKeyHolder(live, store);
  h.enter(); h.use(setupKeys('standard', live, {})); assert.equal(live.lay, 'KeyX'); assert.equal(live.restart, NONE); assert.deepEqual(store.get('keys'), saved);
  h.leave(); assert.deepEqual(live, DEFAULTS); assert.deepEqual(store.get('keys'), saved); assert.equal(store.get('keysV'), 4); assert.equal(h.inside, false);
});

test('a rebind made in Settings while inside is not kept: the saved keys are the ones that were saved on the way in', () => {
  const live = { ...DEFAULTS }, store = fakeStore({ keys: { reload: 'KeyV' }, keysV: 4 }), h = makeKeyHolder(live, store);
  h.enter(); h.use(setupKeys('standard', live, {})); store.set('keys', { ...live }); h.leave(); assert.deepEqual(store.get('keys'), { reload: 'KeyV' }); assert.deepEqual(live, DEFAULTS);
});

test('a player with nothing saved leaves with nothing saved', () => {
  const live = { ...DEFAULTS }, store = fakeStore(), h = makeKeyHolder(live, store); h.enter(); h.use(setupKeys('standard', live, {})); store.set('keys', { ...live }); store.set('keysV', 4); h.leave(); assert.deepEqual(store.get('keys'), {}); assert.deepEqual(live, DEFAULTS);
});

test('the sandbox puts a setup on when entered, keeps Yours apart from the saved keys, and gives back the drafts it switched', () => {
  const live = { ...DEFAULTS }, store = fakeStore({ keys: {}, keysV: 4 }), SET = { holo: 0 }, sbx = makeSandbox({ KEY: live, store, SET });
  sbx.enter(); assert.equal(sbx.inside, true); assert.equal(sbx.setup, 'today'); assert.equal(live.lay, 'KeyU');
  assert.equal(sbx.use('standard'), true); assert.equal(live.lay, 'KeyX'); sbx.use('mine'); sbx.bindMine('reload', 'KeyB'); assert.equal(live.reload, 'KeyB'); assert.equal(live.nade, DEFAULTS.nade); assert.equal(store.get('sbxMine').reload, 'KeyB');
  assert.equal(sbx.draft('holo'), false); assert.equal(sbx.setDraft('holo', true), true); assert.equal(SET.holo, 1); assert.equal(sbx.draft('holo'), true); assert.equal(sbx.setDraft('nothing', true), false);
  sbx.leave(); assert.deepEqual(live, DEFAULTS); assert.equal(SET.holo, 0); assert.deepEqual(store.get('keys'), {}); assert.equal(sbx.inside, false);
  sbx.enter(); assert.equal(sbx.setup, 'mine'); assert.equal(live.reload, 'KeyB'); sbx.resetMine(); assert.equal(live.reload, DEFAULTS.reload); sbx.leave();
});

test('one key goes round the setups, and Yours starts as the setup you were looking at, with one step back', () => {
  const live = { ...DEFAULTS }, sbx = makeSandbox({ KEY: live, store: fakeStore({ keys: {}, keysV: 4 }), SET: { holo: 0 } }); sbx.enter();
  assert.deepEqual([sbx.cycle(), sbx.setup, sbx.cycle(), sbx.setup, sbx.cycle(), sbx.setup], [true, 'standard', true, 'mine', true, 'today']);
  sbx.use('standard'); sbx.seed(); assert.equal(sbx.setup, 'mine'); assert.equal(live.lay, 'KeyX'); assert.equal(live.stow, 'Backquote');
  sbx.bindMine('reload', 'KeyB'); assert.equal(live.reload, 'KeyB'); assert.equal(sbx.canUndo, true); sbx.undoMine(); assert.equal(live.reload, 'KeyR'); assert.equal(sbx.canUndo, false); assert.equal(sbx.undoMine(), false);
  sbx.use('today'); sbx.seed(); assert.equal(live.lay, 'KeyX', 'Yours already made from Standard stays as it is'); sbx.leave();
});

test('outside the sandbox nothing it offers does anything', () => {
  const live = { ...DEFAULTS }, sbx = makeSandbox({ KEY: live, store: fakeStore(), SET: { holo: 0 } });
  assert.equal(sbx.use('standard'), false); assert.equal(sbx.bindMine('reload', 'KeyB'), false); sbx.leave(); assert.deepEqual(live, DEFAULTS);
});
