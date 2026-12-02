// The fight's loud moments: which callout a tick earns, the whoosh's tone, and a giant's eyes burning with its rage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCallouts, createOutCauses, OUT_SWAT, airTrack, CALLOUT, whooshTone, eyeGlow, CALM_GLOW } from '../src/client/juice.js';
import { GIANT, GRAV_STYLES, STYLES } from '../src/sim/constants.js';

const ME = 3, FOE = 7, MATE = 4;
const ctx = (time, o = {}) => ({ me: ME, time, air: false, grav: true, foe: id => id === FOE, ...o });

test('a giant your cut drops is called GIANT DOWN, and one somebody else drops is not called', () => {
  const C = createCallouts();
  assert.equal(C.take([{ type: 'giantDown', by: MATE }], ctx(1)), null);
  assert.equal(C.take([{ type: 'giantDown', by: ME }], ctx(2)), 'giant');
});

test('giants you drop within six seconds of each other are a DOUBLE and then a TRIPLE, and a longer gap starts over', () => {
  const C = createCallouts();
  assert.equal(C.take([{ type: 'giantDown', by: ME }], ctx(10)), 'giant');
  assert.equal(C.take([{ type: 'giantDown', by: ME }], ctx(10 + CALLOUT.chain - 0.5)), 'double');
  assert.equal(C.take([{ type: 'giantDown', by: ME }], ctx(10 + 2 * CALLOUT.chain - 1)), 'triple');
  assert.equal(C.take([{ type: 'giantDown', by: ME }], ctx(10 + 4 * CALLOUT.chain)), 'giant');
});

test('a foe you put Out while you are off the ground is an AIR KILL, and on the ground it is not', () => {
  const C = createCallouts();
  assert.equal(C.take([{ type: 'out', id: FOE, by: ME }], ctx(1, { air: true })), 'air');
  assert.equal(C.take([{ type: 'out', id: FOE, by: ME }], ctx(2)), null);
  assert.equal(C.take([{ type: 'out', id: MATE, by: ME }], ctx(3, { air: true })), null, 'a teammate is not a kill');
});

test('a down within a second of your dash is a DASH STRIKE, and later it is only what it was', () => {
  const C = createCallouts();
  C.take([{ type: 'roll', kind: 'dash', id: ME }], ctx(5));
  assert.equal(C.take([{ type: 'giantDown', by: ME }], ctx(5 + CALLOUT.dash - 0.1)), 'dash');
  C.take([{ type: 'roll', kind: 'dash', id: ME }], ctx(20));
  assert.equal(C.take([{ type: 'out', id: FOE, by: ME }], ctx(20.5)), 'dash');
  assert.equal(C.take([{ type: 'giantDown', by: ME }], ctx(22)), 'giant');
  C.take([{ type: 'roll', kind: 'land', id: ME }], ctx(30));
  assert.equal(C.take([{ type: 'out', id: FOE, by: ME }], ctx(30.2)), null, 'a landing roll is not a dash');
});

test('only a cut that froze the whole suit is a CLEAN CUT, however fast the blade was', () => {
  const C = createCallouts(), cut = o => ({ type: 'cut', by: ME, id: FOE, whip: false, froze: true, part: 'legs', speed: 60, ...o });
  assert.equal(C.take([cut({ whip: true, part: 'torso' })], ctx(1)), 'clean');
  assert.equal(C.take([cut({ part: 'torso' })], ctx(2)), 'clean');
  assert.equal(C.take([cut({ part: 'head' })], ctx(3)), 'clean');
  assert.equal(C.take([cut({})], ctx(4)), null, 'a fast blade that froze the legs did not decide');
  assert.equal(C.take([cut({ part: 'torso', froze: false })], ctx(5)), null, 'absorbed: nothing froze');
  assert.equal(C.take([cut({ whip: true, part: 'torso', speed: undefined })], ctx(6)), null, 'the old cut, with no swing, carries no speed');
});

test('one tick that earns several callouts shows the strongest of them', () => {
  const C = createCallouts();
  assert.equal(C.take([{ type: 'cut', by: ME, id: FOE, whip: true, froze: true, part: 'torso', speed: 40 }, { type: 'out', id: FOE, by: ME }], ctx(1, { air: true })), 'air');
  C.take([{ type: 'giantDown', by: ME }], ctx(10));
  C.take([{ type: 'roll', kind: 'dash', id: ME }], ctx(11));
  assert.equal(C.take([{ type: 'giantDown', by: ME }], ctx(11.5)), 'double', 'a run beats a dash');
});

test('nothing is called in a room without gravity, or with nobody to be', () => {
  const C = createCallouts();
  assert.equal(C.take([{ type: 'giantDown', by: ME }], ctx(1, { grav: false })), null);
  assert.equal(C.take([{ type: 'giantDown', by: ME }], ctx(1, { me: -1 })), null);
});

test('a faster blade whooshes higher and louder, and a still one is silent', () => {
  const a = whooshTone(8, GRAV_STYLES.medium.weight, 0.5, {}), b = whooshTone(16, GRAV_STYLES.medium.weight, 0.5, {});
  assert.ok(b.f > a.f && b.g > a.g);
  assert.equal(whooshTone(0, GRAV_STYLES.medium.weight, 0.5, {}).g, 0);
});

test('the strong style whooshes deep with a body under it, and the fast one thin with none to speak of', () => {
  const sp = st => GRAV_STYLES[st].angle * Math.PI / 180 / (GRAV_STYLES[st].ticks / 60) * 2.5; // its point's speed at an even pace, 2.5 m out
  const fast = whooshTone(sp('fast'), GRAV_STYLES.fast.weight, 0.5, {}), strong = whooshTone(sp('strong'), GRAV_STYLES.strong.weight, 0.5, {});
  assert.ok(strong.f < fast.f / 2, `${strong.f} vs ${fast.f}`); assert.ok(strong.sub > 4 * fast.sub); assert.ok(strong.q < fast.q);
});

test('the whoosh writes into the object it is given and makes no other', () => {
  const out = {}; assert.equal(whooshTone(12, 2, 0.3, out), out);
});

test('an enraged giant\'s eyes burn as long as the rules keep its fury and die with it', () => {
  const add = GIANT.rage.add, gone = GIANT.rage.fade; // one kill's rage (add) fades out in GIANT.rage.fade seconds
  assert.equal(eyeGlow(add, 0), 1);
  assert.ok(eyeGlow(add, gone / 2) > 0.4 && eyeGlow(add, gone / 2) < 0.6);
  assert.equal(eyeGlow(add, gone + 0.01), 0);
  assert.ok(eyeGlow(2 * add, gone) > 0.9, 'two kills burn twice as long');
});

test('a calm giant that only turns has its eyes flare and fade within a few seconds', () => {
  assert.ok(eyeGlow(0, 0) > 0.5); assert.equal(eyeGlow(0, CALM_GLOW + 0.1), 0);
});

test('a chained swing starts its whoosh from its own arc, never louder than a fresh swing', () => {
  const ang = 3, first = (A, now) => whooshTone(airTrack(A, { t0: 100, th: 0.1 }, now) * 2.5, 1.46, 0.03, {}).g;
  const fresh = { t0: -1, th: 0, t: 0, v: 0 }, chained = { t0: -1, th: 0, t: 0, v: 0 };
  for (let k = 0; k <= 30; k++) airTrack(chained, { t0: 70, th: ang * k / 30 }, 1000 + k * 16.7); // the swing before, swept to its end
  assert.ok(first(chained, 1600) <= first(fresh, 1600));
  assert.ok(airTrack(chained, { t0: 100, th: 0.2 }, 1616.7) < 10, 'the next tick reads the new arc\'s own speed');
});

test('a whoosh reads a style\'s weight in its room\'s own table: a weightless strong swing is heavy too', () => {
  const light = whooshTone(14, STYLES.fast.weight, 0.5, {}, STYLES), heavy = whooshTone(14, STYLES.strong.weight, 0.5, {}, STYLES);
  assert.ok(heavy.sub > 0.05 && light.sub === 0 && heavy.f < light.f);
});

test('each Out gets one cause: eaten, crushed, swatted, fell, cut, self, or other', () => {
  const O = createOutCauses(), out = (id, by = -1) => ({ type: 'out', id, by, full: true });
  O.take([{ type: 'giantEat', giant: 0, victim: 1, part: 'armL' }, out(1)], 10); assert.equal(O.causeOf(1), 'eaten');
  O.take([{ type: 'giantEat', giant: 0, victim: 2, part: 'body' }, out(2), { type: 'giantCrush', giant: 0, id: 2 }], 11); assert.equal(O.causeOf(2), 'eaten', 'the last bite crushes too: it is still eaten');
  O.take([out(3), { type: 'giantCrush', giant: 0, id: 3 }], 12); assert.equal(O.causeOf(3), 'crushed', 'held the whole hold (GIANT.hold) and crushed');
  O.take([{ type: 'giantSwat', giant: 0, id: 4 }], 20); O.take([{ type: 'impact', id: 4, tier: 'full' }, out(4)], 20 + OUT_SWAT - 0.5); assert.equal(O.causeOf(4), 'swatted');
  O.take([{ type: 'giantSwat', giant: 0, id: 5 }], 30); O.take([{ type: 'impact', id: 5, tier: 'full' }, out(5)], 30 + OUT_SWAT + 1); assert.equal(O.causeOf(5), 'fell', 'long after the swat it is the landing');
  O.take([out(6, 9)], 40); assert.equal(O.causeOf(6), 'cut');
  O.take([out(7, 7)], 41); assert.equal(O.causeOf(7), 'self');
  O.take([out(8)], 42); assert.equal(O.causeOf(8), 'other');
  assert.equal(O.causeOf(6), 'other', 'only the last batch\'s Outs are kept');
});

test('your cut that drops a giant to its knees is KNEECAPPED, your blade in its last eye is BLINDED, and a giant down outranks both', () => {
  const C = createCallouts();
  assert.equal(C.take([{ type: 'giantKneel', giant: 0, by: ME }], ctx(1)), 'kneel');
  assert.equal(C.take([{ type: 'giantKneel', giant: 0, by: MATE }], ctx(2)), null);
  assert.equal(C.take([{ type: 'giantBlind', giant: 0, by: ME, eye: 0, blind: false }], ctx(3)), null, 'one eye is no callout');
  assert.equal(C.take([{ type: 'giantBlind', giant: 0, by: ME, eye: 1, blind: true }], ctx(4)), 'blind');
  assert.equal(C.take([{ type: 'giantBlind', giant: 0, by: ME, eye: 1, blind: true }, { type: 'giantDown', by: ME }], ctx(5)), 'giant');
});
