// The sandbox's moving hints (src/client/sbxhints.js), the watch's chosen key (sbxstate.js), the two keys-only switches, and the Shift switch's visible result in the room (the crate hands back what the room took).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS } from '../src/client/keys.js';
import { DRAFTS } from '../src/client/sbxdrafts.js';
import { HINTS, KEY_HINTS, hintSvg, HINT_SECONDS } from '../src/client/sbxhints.js';
import { BOARD, FIXED } from '../src/client/sbxlayout.js';
import { makeSandbox } from '../src/client/sbxstate.js';
import { watchKeyIn, watchKeyOf } from '../src/client/sbxbehave.js';
import { setCommand, emptyCommand, step, drainEvents, SCENE, playScene, crateAt, kitOf } from '../src/sim/index.js';

const DEFAULTS = Object.fromEntries(ACTIONS.flatMap(([, l]) => l.map(([id, , code]) => [id, code])));
const fakeStore = (init = {}) => { const m = new Map(Object.entries(init).map(([k, v]) => [k, JSON.stringify(v)])); return { get: (k, d) => m.has(k) ? JSON.parse(m.get(k)) : d, set: (k, v) => m.set(k, JSON.stringify(v)) }; };
const mk = () => { const KEY = { ...DEFAULTS }, sbx = makeSandbox({ KEY, store: fakeStore(), SET: { holo: 0 } }); sbx.enter(); return { KEY, sbx }; };

test('every switch has a hint of its own, and every key whose picture says too little: moving, about two seconds, looping, no word in it', () => {
  for (const d of DRAFTS) assert.ok(HINTS[d.id], `${d.id} has a hint`);
  for (const [action, id] of Object.entries(KEY_HINTS)) assert.ok(HINTS[id], `${action} has a hint`);
  assert.equal(HINT_SECONDS, 2);
  for (const id of Object.keys(HINTS)) {
    const svg = hintSvg(id); assert.ok(svg.startsWith('<svg'), id); assert.ok(!/<text|<tspan/.test(svg), `${id} has no word in it`);
    assert.ok(/<animate/.test(svg), `${id} moves`); assert.ok(/repeatCount="indefinite"/.test(svg), `${id} loops`); assert.ok(/dur="2s"/.test(svg), `${id} lasts about two seconds`);
    assert.ok(!/<animate/.test(hintSvg(id, true)), `${id} is still for a player who asked for less motion`);
    assert.equal((svg.match(/<svg/g) || []).length, 1); assert.equal(svg.split('<g').length, svg.split('</g>').length, `${id} is well formed`);
  }
  assert.equal(hintSvg('nothing'), '');
});

test('the watch has a default key, a chosen one while no action has it, and goes back to the default when a setup gives the chosen key an action', () => {
  const { KEY, sbx } = mk(); assert.equal(sbx.watch, watchKeyIn(KEY)); assert.equal(sbx.watchChosen, false);
  const free = BOARD.find(c => c !== sbx.watch && !FIXED[c] && !Object.values(KEY).includes(c)); assert.ok(free);
  assert.equal(sbx.chooseWatch(free), true); assert.equal(sbx.watch, free); assert.equal(sbx.watchChosen, true);
  const bound = KEY.forward; assert.equal(sbx.chooseWatch(bound), false, 'a key with an action is not the watch\'s'); assert.equal(sbx.watch, free);
  assert.equal(watchKeyOf({ a: 'KeyQ' }, 'KeyQ'), watchKeyIn({ a: 'KeyQ' }), 'taken since: the default');
  sbx.leave(); assert.equal(sbx.chooseWatch(free), false, 'outside the sandbox: nothing'); sbx.enter(); assert.equal(sbx.watchChosen, false, 'a new visit starts on the default');
});

test('Caps speaks: while that switch is on the key of Talk is Caps and K is free, and every setup comes back with it off', () => {
  const { KEY, sbx } = mk(); assert.equal(KEY.talk, 'KeyK'); sbx.setDraft('capstalk', true); assert.equal(KEY.talk, 'CapsLock'); assert.ok(!Object.values(KEY).includes('KeyK') || Object.entries(KEY).every(([a, c]) => c !== 'KeyK' || a !== 'talk'));
  sbx.use('standard'); assert.equal(KEY.talk, 'CapsLock', 'a setup switched keeps it'); sbx.use('today'); sbx.setDraft('capstalk', false); assert.equal(KEY.talk, 'KeyK');
  sbx.setDraft('capstalk', true); sbx.seed(); sbx.leave(); assert.equal(KEY.talk, 'KeyK', 'leaving puts the key back'); sbx.enter(); assert.deepEqual(sbx.mine, {}, 'Yours does not keep what a switch did');
});

test('Shift at the crate has a visible result: the switch takes the weapons (the arms frozen, thawed bare), and Use at the crate hands every one back', () => {
  const w = playScene(SCENE.sandbox, []), s = w.pilots[0].soldier, tick = c => { drainEvents(w); setCommand(w, 0, { ...emptyCommand(), ...c }); step(w); return drainEvents(w); };
  assert.equal(kitOf(s, w).length, 4, 'the room gives every weapon');
  tick({ sbx: [{ op: 'set', id: s.id, ice: 'arms' }] }); tick({ sbx: [{ op: 'set', id: s.id, whole: true, vel: [0, 0, 0] }] }); assert.equal(kitOf(s, w).length, 0, 'bare');
  tick({ sbx: [{ op: 'set', id: s.id, at: crateAt(w, 0).toArray(), vel: [0, 0, 0] }] }); const ev = tick({ use: true });
  assert.ok(ev.some(e => e.type === 'rearm' && e.id === s.id)); assert.equal(kitOf(s, w).length, 4, 'all four back');
  tick({ sbx: [{ op: 'set', id: s.id, weapon: 'all' }] }); assert.equal(kitOf(s, w).length, 4, 'switched off: whole again wherever he is');
});

test('the room does not refill the bag of a suit it left bare, so the weapons stay gone until the crate gives them back', async () => {
  const { upkeep, upkeepState } = await import('../src/client/sbxroom.js');
  const w = playScene(SCENE.sandbox, []), s = w.pilots[0].soldier, st = upkeepState(), tick = c => { drainEvents(w); setCommand(w, 0, { ...emptyCommand(), ...c }); step(w); };
  tick({ sbx: [{ op: 'set', id: s.id, ice: 'arms' }] }); assert.equal(s.grenades, 0);
  for (let i = 0; i < 200; i++) { const ops = upkeep(w, st, s); assert.ok(!ops.some(o => o.op === 'kit'), 'no refill while bare'); tick({ sbx: ops }); }
  assert.equal(kitOf(s, w).length, 0, 'still nothing in the hands after the thaw');
});
