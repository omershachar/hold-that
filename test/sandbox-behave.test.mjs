// The sandbox's behaviour drafts (src/client/sbxbehave.js, the rows of sbxdrafts.js, the brace op of src/sim/sandbox.js): the rule of each, with the clock handed in. Each is on only in the sandbox and only while its switch is on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS } from '../src/client/keys.js';
import { WORDS } from '../src/client/words.js';
import { setupKeys } from '../src/client/keysetups.js';
import { PIC, drawable } from '../src/client/sbxicons.js';
import { DRAFTS, draftById } from '../src/client/sbxdrafts.js';
import { makeSandbox } from '../src/client/sbxstate.js';
import { inHands, shiftPress, ringStep, ringOf, toHands, triggerSilent, mouseRope, ropeKeyWorks, watchKeyIn, makeMineKey, MINE_HOLD } from '../src/client/sbxbehave.js';
import { createWorld, setCommand, emptyCommand, step, drainEvents, stateHash, sanitizeSbx, SCENE, playScene, sceneFeeder } from '../src/sim/index.js';
import { run } from './helpers.mjs';

const DEFAULTS = Object.fromEntries(ACTIONS.flatMap(([, l]) => l.map(([id, , code]) => [id, code])));
const fakeStore = (init = {}) => { const m = new Map(Object.entries(init).map(([k, v]) => [k, JSON.stringify(v)])); return { get: (k, d) => m.has(k) ? JSON.parse(m.get(k)) : d, set: (k, v) => m.set(k, JSON.stringify(v)) }; };
const BEHAVIOURS = ['grabuse', 'hands', 'ropes', 'wheel', 'mines', 'brace', 'crouch', 'uprightuse', 'capstalk'];

test('the drafts table: the nine behaviours are rows of their own, off by default, one word and one picture each, each kept as the experiment of its id', () => {
  assert.deepEqual(DRAFTS.map(d => d.id), [...BEHAVIOURS, 'holo']); assert.ok(DRAFTS.length <= 10);
  for (const id of BEHAVIOURS) { const d = draftById(id); assert.equal(d.own, true); assert.equal(d.get({}), false, `${id} is off with nothing set`); assert.ok(drawable(PIC[d.icon]), id); assert.ok(/^\S+$/.test(WORDS.sbx.drafts[id]), id); assert.ok(d.binds && [d.binds.key, d.binds.mouse, d.binds.action].filter(Boolean).length === 1, id); }
  const S = {}; draftById('hands').set(S, true); assert.equal(draftById('hands').get(S), true); assert.equal(draftById('ropes').get(S), false); assert.deepEqual(S.exp, { hands: true });
});

test('a behaviour switched in the sandbox is its experiment in the settings, saved, and stays on after leaving; the hologram is put back', () => {
  let saved = 0; const SET = { holo: 0 }, told = [], sbx = makeSandbox({ KEY: { ...DEFAULTS }, store: fakeStore(), SET, onDraft: (id, v) => told.push([id, v]), save: () => saved++ });
  assert.equal(sbx.setDraft('hands', true), false, 'asked outside the sandbox: nothing'); assert.equal(sbx.draft('hands'), false);
  sbx.enter(); assert.deepEqual(sbx.drafts, []);
  for (const id of BEHAVIOURS) assert.equal(sbx.setDraft(id, true), true);
  assert.deepEqual(sbx.drafts, BEHAVIOURS); assert.deepEqual(Object.keys(SET.exp), BEHAVIOURS, 'each is its experiment'); assert.equal(saved, BEHAVIOURS.length); assert.deepEqual(told, BEHAVIOURS.map(id => [id, true]));
  sbx.setDraft('holo', true); assert.equal(SET.holo, 1); sbx.leave(); assert.deepEqual(sbx.drafts, BEHAVIOURS); assert.equal(SET.holo, 0);
  sbx.enter(); assert.deepEqual(sbx.drafts, BEHAVIOURS, 'a new visit finds them as they were left'); sbx.setDraft('hands', false); assert.equal(SET.exp.hands, undefined); sbx.leave();
});

test('1. Shift: a fresh press at something usable uses it, anywhere else or already holding on it grabs', () => {
  assert.equal(shiftPress({ usable: true, holding: false }), 'use'); assert.equal(shiftPress({ usable: false, holding: false }), 'grab');
  assert.equal(shiftPress({ usable: true, holding: true }), 'grab', 'a held grip wins over a crate'); assert.equal(shiftPress({ usable: false, holding: true }), 'grab');
});

test('2. Hands are weapon 0: in hands when stowed or with nothing to hold; the ring goes hands first; the number keys go to hands from a weapon and do nothing in hands; the trigger stays quiet', () => {
  assert.equal(inHands({ stowed: true, hand: null }), true); assert.equal(inHands({ stowed: false, hand: null }), true); assert.equal(inHands({ stowed: false, hand: 'gun' }), false); assert.equal(inHands(null), false);
  const has = ['gun', 'blade', 'm24', 'grenade'];
  assert.deepEqual(ringOf(has, true), ['hands', ...has]); assert.deepEqual(ringOf(has, false), has);
  assert.equal(ringStep(has, 'gun', -1, true), 'hands', 'one notch back from the gun is the hands'); assert.equal(ringStep(has, 'hands', -1, true), 'grenade', 'and round the end'); assert.equal(ringStep(has, 'hands', 1, true), 'gun');
  assert.equal(ringStep([], 'hands', 1, true), null, 'with nothing carried there is nowhere to go'); assert.equal(ringStep(['gun'], 'gun', 1, true), 'hands');
  assert.equal(toHands({ stowed: false, hand: 'gun' }), true); assert.equal(toHands({ stowed: true, hand: null }), false);
  assert.equal(triggerSilent({ stowed: true, hand: null }), true); assert.equal(triggerSilent({ stowed: false, hand: 'gun' }), false);
});

test('3. Ropes on the mouse: left button the left rope, right button the right one, only with free hands; the rope keys work only with free hands', () => {
  const free = { stowed: true, hand: null }, gun = { stowed: false, hand: 'gun' };
  assert.equal(mouseRope(0, free), -1); assert.equal(mouseRope(2, free), 1); assert.equal(mouseRope(1, free), 0); assert.equal(mouseRope(0, gun), 0); assert.equal(mouseRope(2, gun), 0);
  assert.equal(ropeKeyWorks(free), true); assert.equal(ropeKeyWorks(gun), false);
});

test('4. The watch key: the first key of the left hand nothing has, and B where every one is taken', () => {
  assert.equal(watchKeyIn(setupKeys('standard', DEFAULTS, {})), 'KeyB'); const taken = { ...DEFAULTS }; assert.equal(watchKeyIn(taken), 'KeyB', 'Today has every one taken: B, whose order a fight does not need');
  assert.equal(watchKeyIn({ spread: 'KeyB' }), 'KeyV'); assert.equal(watchKeyIn({}), 'KeyB');
});

test('5. The mines key: a tap lays on its release, a hold sets them off once at 0.4 s and lays nothing, a tap with the bag empty sets them off, the fill runs to 1', () => {
  const k = makeMineKey(); assert.equal(MINE_HOLD, 0.4);
  k.press(10); assert.equal(k.tick(10.2), null); assert.equal(k.release(10.2, false), 'lay');
  k.press(20); assert.equal(k.release(20.1, true), 'detonate', 'a tap with the bag empty');
  k.press(30); assert.equal(k.tick(30.39), null); assert.equal(k.tick(30.5), 'detonate'); assert.equal(k.tick(30.9), null, 'once'); assert.equal(k.release(31, false), null, 'a hold lays nothing');
  k.press(40); assert.equal(k.release(40.5, false), 'detonate', 'a hold released between two ticks still sets off, once'); assert.equal(k.release(41, false), null);
  k.press(50); assert.equal(k.progress(50), 0); assert.ok(Math.abs(k.progress(50.2) - 0.5) < 1e-9); assert.equal(k.progress(51), 1); k.cancel(); assert.equal(k.progress(51), 0); assert.equal(k.down, false);
});

const sandboxWorld = () => playScene(SCENE.sandbox, []);
const tick = (w, c = {}) => { drainEvents(w); setCommand(w, 0, { ...emptyCommand(), ...c }); step(w); return drainEvents(w); };

test('6. The brace op turns the draft on in a sandbox world and off again, and is refused anywhere but a sandbox', () => {
  assert.deepEqual(sanitizeSbx([{ op: 'brace', on: true }]), [{ op: 'brace', on: true }]); assert.equal(sanitizeSbx([{ op: 'brace', on: 'yes' }]), null);
  const w = sandboxWorld(); assert.ok(!w.brace); tick(w, { sbx: [{ op: 'brace', on: true }] }); assert.equal(w.brace, true);
  const s = w.pilots[0].soldier; s.braceT = 1; tick(w, { sbx: [{ op: 'brace', on: false }] }); assert.ok(!w.brace); assert.equal(s.braceT, -1);
  const plain = createWorld({ battle: 'tdm', seats: [0], seed: 3 }); tick(plain, { sbx: [{ op: 'brace', on: true }] }); assert.ok(!plain.brace, 'a world that is not the sandbox does not honour it');
});

test('with the brace on and a hundred ticks of the same keys, a sandbox world replays to the same hash; with it off it is the hash it always was', () => {
  const go = on => { const w = sandboxWorld(), f = sceneFeeder(SCENE.sandbox); for (let i = 0; i < 100; i++) { f(w); tick(w, { move: [0, i % 7 < 3 ? 1 : 0], grab: i % 20 > 10, ...(i === 2 && on ? { sbx: [{ op: 'brace', on: true }] } : {}), fire: i % 30 === 5, slot: i === 1 ? 3 : 0 }); } return stateHash(w); };
  assert.equal(go(true), go(true)); assert.equal(go(false), go(false));
});
