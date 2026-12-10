import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeHandCue, handTick, handEvent, catchable, flashKind, HANDCUE } from '../src/client/handcue.js';

const A = { side: 0 }, B = { side: 1 };
const suit = (o = {}) => ({ id: 1, army: A, fr: { arms: false }, blade: true, hand: 'blade', guard: false, wantGrab: false, grab: false, contact: null, hold: null, carry: null, heldBy: null, ...o });
const foe = (o = {}) => ({ id: 2, army: B, full: false, ...o }), mate = () => ({ id: 3, army: A, full: false });

test('Grab held with nothing in reach is reaching, and a body a press would catch lights the ring with that body marked', () => {
  const c = makeHandCue(), s = suit({ wantGrab: true });
  assert.equal(handTick(c, s, null, false, 0).grab, 'reach');
  const o = foe(); s.wantGrab = false;
  handTick(c, s, o, false, 0.1); assert.equal(c.grab, 'near'); assert.equal(c.who, o);
});

test('a teammate in reach is caught only on a fresh press, so with Grab already held he is not marked', () => {
  const s = suit(), m = mate();
  assert.equal(catchable(s, m, false), true);
  assert.equal(catchable(s, m, true), false);
  assert.equal(catchable(s, foe(), true), true);
  assert.equal(catchable(s, { ...m, full: true }, true), true);
});

test('holding the steel with the guard up shows both: the grip and the guard', () => {
  const c = makeHandCue(), s = suit({ wantGrab: true, grab: true, contact: { n: [0, 1, 0] }, guard: true });
  handTick(c, s, null, true, 0);
  assert.equal(c.grab, 'grip'); assert.equal(c.guard, 'up');
});

test('the guard button held while the blade is not up says so, and a gun in hand with nothing held shows nothing', () => {
  const c = makeHandCue();
  assert.equal(handTick(c, suit(), null, true, 0).guard, 'no');
  assert.equal(handTick(c, suit({ hand: 'gun' }), null, false, 0).guard, 'off');
});

test('taking hold of the steel flashes once, a catch flashes, a stop by the guard flashes as a parry or a block, and someone else\'s events do not', () => {
  const c = makeHandCue(), s = suit({ wantGrab: true });
  handTick(c, s, null, false, 0); s.grab = true; s.contact = { n: [0, 1, 0] }; handTick(c, s, null, false, 1);
  assert.equal(flashKind(c, 1.1), 'grip'); assert.equal(flashKind(c, 1 + HANDCUE.flash + 0.01), null);
  handTick(c, s, null, false, 3); assert.equal(c.flashT, 1);
  handEvent(c, { type: 'hold', id: 1, body: 2 }, 1, 4); assert.equal(flashKind(c, 4), 'catch');
  handEvent(c, { type: 'guard', id: 1, keen: true }, 1, 5); assert.equal(flashKind(c, 5), 'parry');
  handEvent(c, { type: 'guard', id: 1, keen: false }, 1, 6); assert.equal(flashKind(c, 6), 'block');
  handEvent(c, { type: 'slip', id: 9 }, 1, 6.1); assert.equal(flashKind(c, 6.1), 'block');
  handEvent(c, { type: 'slip', id: 1 }, 1, 7); assert.equal(flashKind(c, 7), 'slip');
});

test('a press over a body that does not close on it in a moment is a miss, and one that catches is not', () => {
  const c = makeHandCue(), s = suit(), o = foe();
  handTick(c, s, o, false, 0); s.wantGrab = true; handTick(c, s, o, false, 0.05);
  handTick(c, s, o, false, 0.05 + HANDCUE.miss); assert.equal(flashKind(c, 0.05 + HANDCUE.miss), 'miss');
  const d = makeHandCue(), t = suit();
  handTick(d, t, o, false, 0); t.wantGrab = true; handTick(d, t, o, false, 0.05); t.hold = o; handEvent(d, { type: 'hold', id: 1 }, 1, 0.06);
  handTick(d, t, null, false, 0.06 + HANDCUE.miss); assert.equal(d.grab, 'held'); assert.equal(flashKind(d, 0.06 + HANDCUE.miss), 'catch');
});

test('Grab pressed with frozen arms is refused at once, and shows as no hand', () => {
  const c = makeHandCue(), s = suit({ fr: { arms: true } });
  handTick(c, s, null, false, 0); s.wantGrab = true; handTick(c, s, foe(), false, 0.02);
  assert.equal(c.grab, 'no'); assert.equal(flashKind(c, 0.03), 'miss');
});

test('A grip on a wall that flickers off and back on between ticks flashes and sounds once, and a real new grip later flashes again', () => {
  const cue = makeHandCue(), s = { wantGrab: true, grab: true, contact: { kind: 'wall' }, hold: null, fr: { arms: false, legs: false }, full: false };
  handTick(cue, s, null, false, 1); assert.equal(cue.flash, 'grip'); const t0 = cue.flashT;
  s.contact = null; handTick(cue, s, null, false, 1.05); s.contact = { kind: 'wall' }; handTick(cue, s, null, false, 1.1); assert.equal(cue.flashT, t0, 'the flicker is the same grip');
  s.contact = null; handTick(cue, s, null, false, 2); s.contact = { kind: 'wall' }; handTick(cue, s, null, false, 2 + HANDCUE.regrip + 0.1); assert.ok(cue.flashT > t0, 'a grip taken again after a while is new');
});

test('a loose weapon in reach lights the ring as a body does, not with frozen arms, and taking it flashes the hand with no miss after', () => {
  const c = makeHandCue(), s = suit(), gun = { kind: 'gun', pos: { x: 0, y: 0, z: 1 } };
  handTick(c, s, null, false, 0, gun); assert.equal(c.grab, 'near'); assert.equal(c.who, gun);
  s.fr.arms = true; handTick(c, s, null, false, 0.1, gun); assert.equal(c.grab, 'off'); s.fr.arms = false;
  s.wantGrab = true; handTick(c, s, null, false, 0.2, gun); handEvent(c, { type: 'pickup', id: 1, weapon: 'gun', l: 4 }, 1, 0.21);
  handTick(c, s, null, false, 0.6, null); assert.equal(flashKind(c, 0.6), 'take');
  handEvent(c, { type: 'loot', id: 1, from: 2, weapon: 'm24' }, 1, 1.5); assert.equal(flashKind(c, 1.5), 'take');
  handEvent(c, { type: 'pickup', id: 1, b: 3 }, 1, 3); assert.equal(flashKind(c, 3), null, 'a thrown blade picked up is not this flash');
});
