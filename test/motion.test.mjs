// How bodies, swords and the camera move with weight (src/client/motion.js): drawing only, so each curve is checked on its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spring, springTo, springVec, leanOf, LEAN, flightSpread, rollPose, landDepth, landTime, stumble, STUMBLE, collapse, COLLAPSE, strideStep, strideAmp, STRIDE, swingTwist, SWING, followBlade, kick, bankOf, BANK, swayOf, SWAY, giantFall, GFALL, twitchAt, cutLean, CUTLEAN, pushLean, PUSHLEAN, idleFloat, handDrag, HANDLAG, lookAngles, LOOK } from '../src/client/motion.js';
import { V3 } from '../src/sim/constants.js';

test('a critically damped spring arrives without passing its target, and a slow frame does not throw it', () => {
  const s = spring(0); let most = 0; for (let i = 0; i < 120; i++) { springTo(s, 1, 10, 1 / 60); most = Math.max(most, s.x); }
  assert.ok(Math.abs(s.x - 1) < 1e-3 && most <= 1 + 1e-9, `at ${s.x}, most ${most}`);
  const b = spring(0); springTo(b, 1, 10, 0.5); assert.ok(Number.isFinite(b.x) && b.x <= 1, 'one long frame');
  const u = spring(0); let over = 0; for (let i = 0; i < 120; i++) over = Math.max(over, springTo(u, 1, 12, 1 / 60, 0.4)); assert.ok(over > 1.1, 'under-damped it overshoots');
  const p = V3(), v = V3(); for (let i = 0; i < 120; i++) springVec(p, v, V3(0, 2, 0), 10, 1 / 60); assert.ok(p.distanceTo(V3(0, 2, 0)) < 1e-2, 'the vector one too');
});

test('a body leans toward the force it feels: across its up, bounded, and nothing at all in free fall or standing still', () => {
  const up = V3(0, 1, 0), out = V3();
  leanOf(out, V3(0, 9.81, 0), up); assert.equal(out.length(), 0, 'standing (or hanging straight under a rope): no lean');
  leanOf(out, V3(30, 9.81, 0), up); assert.ok(out.x > 0 && Math.abs(out.y) < 1e-9, 'tips toward the pull, at right angles to up');
  leanOf(out, V3(1e5, 0, 0), up); assert.ok(out.length() <= LEAN.most + 1e-9, 'never past the most');
  leanOf(out, V3(0, 0, 0), up); assert.equal(out.length(), 0, 'falling: nothing felt');
});

test('legs spread with speed, from none when slow to all of it when fast', () => {
  assert.equal(flightSpread(1), 0); assert.equal(flightSpread(40), 1); assert.ok(flightSpread(10) > 0 && flightSpread(10) < flightSpread(20));
});

test('a roll is one whole turn, the knees up through the middle of it and down at the end', () => {
  assert.equal(rollPose(0).spin, 0); assert.ok(Math.abs(rollPose(1).spin - Math.PI * 2) < 1e-9); assert.ok(rollPose(0.5).tuck > 0.9);
  let last = -1; for (let u = 0; u <= 1; u += 0.05) { const s = rollPose(u).spin; assert.ok(s >= last - 1e-9, 'it never turns back'); last = s; }
  assert.ok(rollPose(1).tuck < 0.6 && rollPose(0).tuck === 0);
});

test('a harder landing folds the knees deeper and for longer', () => {
  assert.ok(landDepth(2) < landDepth(8) && landDepth(8) < landDepth(20)); assert.ok(landDepth(40) <= 1 && landDepth(0) >= 0.3);
  assert.ok(landTime(3) < landTime(15));
});

test('a stumble pitches the torso and dies away inside its time; down is a fall that speeds up, lands and lies still', () => {
  const o = stumble(0.05); assert.ok(Math.abs(o.pitch) > 0.2, `pitched ${o.pitch}`); assert.equal(stumble(STUMBLE.dur + 0.01).pitch, 0); assert.ok(Math.abs(stumble(0.5).pitch) < 0.05);
  assert.equal(collapse(0), 0); const T = COLLAPSE.fall; assert.ok(collapse(T / 2) < 0.5 * 0.6, 'slow at first, as a fall is');
  assert.ok(collapse(T * 0.99) > 0.95); let low = 1; for (let t = T; t < T + 1; t += 0.01) low = Math.min(low, collapse(t)); assert.ok(low > 0.88 && low < 1, 'a small give on landing');
  assert.ok(Math.abs(collapse(5) - 1) < 1e-3, 'then still');
});

test('the stride moves with the ground covered: twice as fast, twice the phase a second; a longer step when faster', () => {
  const a = strideStep(0, 2, 1), b = strideStep(0, 4, 1); assert.ok(Math.abs(b - 2 * a) < 1e-9); assert.equal(strideStep(1, 0, 1), 1, 'standing still, the feet stay');
  assert.ok(Math.abs(strideStep(0, 2, 1) - Math.PI * 2 / (STRIDE.len / 2)) < 1e-9, 'a half-cycle each half stride'); assert.ok(strideAmp(1) < strideAmp(4) && strideAmp(99) === STRIDE.most);
});

test('a swing winds the shoulders back first, through and past the end, then settles to nothing; the blade after it goes past and settles', () => {
  assert.ok(swingTwist(0) < -0.3, 'wound against the sweep at the press'); assert.ok(swingTwist(1) > SWING.twist, 'past square at the end');
  assert.ok(Math.abs(swingTwist(1) - swingTwist(1, 0)) < 1e-9, 'the end of the arc and the start of the follow-through meet'); assert.equal(swingTwist(1, SWING.after), 0);
  assert.equal(followBlade(0), 1); assert.equal(followBlade(SWING.after), 0); assert.ok(followBlade(SWING.after * 0.3) > 0.5);
  assert.equal(kick(-0.1, 0.2), 0); assert.ok(kick(0.05, 0.25) > 0.6); assert.equal(kick(0.25, 0.25), 0);
});

test('the camera banks a little into a hard turn and never far; the hands lag the way away from a turn, a little', () => {
  assert.ok(bankOf(20) > 0 && bankOf(-20) < 0); assert.equal(bankOf(1e4), BANK.most); assert.ok(BANK.most < 0.07, 'under four degrees');
  assert.ok(swayOf(3) < 0 && swayOf(-3) > 0); assert.equal(swayOf(1e3), -SWAY.most);
});

test('a giant falls like a tree: slow, then fast, lands with a give, lies still; its twitches stay small and grow with how mad it is', () => {
  assert.equal(giantFall(0), 0); assert.ok(giantFall(GFALL.T / 2) < 0.2, 'slow at first'); assert.ok(giantFall(GFALL.T * 0.999) > 0.99);
  let low = 1; for (let t = GFALL.T; t < GFALL.T + 1; t += 0.01) low = Math.min(low, giantFall(t)); assert.ok(low > 0.93 && low < 1, 'a give'); assert.ok(Math.abs(giantFall(6) - 1) < 1e-3);
  const o = [0, 0]; let most = 0, calm = 0; for (let i = 1; i < 200; i++) { twitchAt(i * 1.7, 1, o); most = Math.max(most, Math.abs(o[0]), Math.abs(o[1])); twitchAt(i * 1.7, 0.2, o); calm = Math.max(calm, Math.abs(o[0])); }
  assert.ok(most <= 0.35 && most > 0.2, `at most ${most}`); assert.ok(calm < most / 3);
});

test('the torso draws back as a cut starts, leans furthest into it at the end, and settles to upright after with no jump', () => {
  assert.ok(cutLean(0.2) < 0 && cutLean(0.2) >= -CUTLEAN.back, 'a small draw-back first');
  assert.ok(Math.abs(cutLean(1) - CUTLEAN.into) < 1e-9 && Math.abs(cutLean(1, 0) - cutLean(1)) < 1e-9, 'into it at the bite, and the settle starts where the cut ended');
  assert.equal(cutLean(1, CUTLEAN.after), 0); assert.ok(cutLean(1, CUTLEAN.after * 0.5) > 0);
});

test('a push leans the body for a moment and lets it go, and a floating body moves only a little', () => {
  assert.equal(pushLean(-0.1), 0); assert.equal(pushLean(PUSHLEAN.dur), 0);
  let most = 0; for (let t = 0; t < PUSHLEAN.dur; t += 0.01) most = Math.max(most, pushLean(t)); assert.ok(most > PUSHLEAN.most * 0.5 && most <= PUSHLEAN.most);
  for (let t = 0; t < 20; t += 0.37) { const f = idleFloat(t, 3); assert.ok(Math.abs(f.pitch) <= 0.04 && Math.abs(f.roll) <= 0.03); }
});

test('a hand is pushed against the force the body feels, never further than its most', () => {
  const o = handDrag(V3(), V3(10, 0, 0)); assert.ok(o.x < 0 && o.y === 0);
  assert.ok(handDrag(V3(), V3(0, 1e4, 0)).length() <= HANDLAG.most + 1e-9); assert.equal(handDrag(V3(), V3()).length(), 0);
});

test('the head turns toward what it looks at, up as a negative pitch, and no further than a neck turns', () => {
  const a = lookAngles(V3(1, 0, 1)); assert.ok(Math.abs(a[0] - Math.PI / 4) < 1e-9 && Math.abs(a[1]) < 1e-12, 'level and to the right');
  assert.ok(lookAngles(V3(0, 1, 1))[1] < 0, 'looking up');
  assert.equal(lookAngles(V3(5, 0, -1))[0], LOOK.yaw, 'behind the shoulder: as far as it goes');
  assert.ok(Math.abs(lookAngles(V3(0, -10, 0.1))[1]) <= LOOK.pitch);
  assert.deepEqual(lookAngles(V3(0, 0, 0)), [0, 0]);
});
