import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOKS, lookFor, contextAct, fingerKind, isDouble, swipeDir, GESTURE, makeTeach, teachTick, learned, TEACH } from '../src/client/touchlook.js';
import { WORDS } from '../src/client/words.js';

const flying = { active: true, armed: true };

test('The look is classic unless chosen, and the address chooses it for the visit over the setting', () => {
  assert.deepEqual(LOOKS, ['classic', 'a', 'b']);
  assert.equal(lookFor('', {}), 'classic'); assert.equal(lookFor('', { touchLook: 'b' }), 'b');
  assert.equal(lookFor('?touch=a', { touchLook: 'b' }), 'a'); assert.equal(lookFor('?touch=b&map=steel', {}), 'b');
  assert.equal(lookFor('?touch=zzz', { touchLook: 'a' }), 'a'); assert.equal(lookFor('?touch=zzz', { touchLook: 'nonsense' }), 'classic'); assert.equal(lookFor(undefined, undefined), 'classic');
});

test('Flying with nothing near, the one button fires, and with both hands free it is a rope', () => { assert.equal(contextAct(flying), 'fire'); assert.equal(contextAct({ ...flying, armed: false, free: true }), 'rope'); assert.equal(contextAct({ ...flying, armed: false, free: true, contact: true, grip: true }), 'push'); });

test('Holding a surface the one button pushes off, unless an enemy is in the sights of a hand that can fire', () => {
  const held = { ...flying, contact: true, grip: true };
  assert.equal(contextAct(held), 'push'); assert.equal(contextAct({ ...held, target: true }), 'fire'); assert.equal(contextAct({ ...held, target: true, armed: false }), 'push');
});

test('Touching a surface the hands have not closed on, the one button grabs it; then it pushes', () => {
  assert.equal(contextAct({ ...flying, contact: true }), 'grab'); assert.equal(contextAct({ ...flying, contact: true, grip: true }), 'push');
});

test('Knees up refuse a push, so the button does not offer one; frozen legs offer it only while the hands can let go', () => {
  assert.equal(contextAct({ ...flying, contact: true, grip: true, kneesUp: true }), 'fire');
  assert.equal(contextAct({ ...flying, contact: true, legs: true, canLetGo: true }), 'push');
  assert.equal(contextAct({ ...flying, contact: true, legs: true, canLetGo: false }), 'fire');
});

test('Something a hand would close on is a grab, an action in reach is use, and a target still wins over both', () => {
  assert.equal(contextAct({ ...flying, reach: true }), 'grab'); assert.equal(contextAct({ ...flying, use: true }), 'use');
  assert.equal(contextAct({ ...flying, reach: true, use: true }), 'grab'); assert.equal(contextAct({ ...flying, reach: true, target: true }), 'fire');
});

test('Out of your body the button takes over a squadmate when one can be taken, and is nothing otherwise', () => {
  assert.equal(contextAct({ active: false, canTakeover: true, contact: true, target: true }), 'take');
  assert.equal(contextAct({ active: false }), 'none'); assert.equal(contextAct(null), 'none');
});

test('Every act the button can show has its word', () => { for (const a of ['take', 'push', 'grab', 'use', 'fire']) assert.ok(WORDS.touchLook.act[a], a); });

test('A finger that travels is a look whatever its time; a still one is a tap when short and a hold when long', () => {
  assert.equal(fingerKind({ ms: 80, dist: 3 }), 'tap'); assert.equal(fingerKind({ ms: 600, dist: 2 }), 'hold');
  assert.equal(fingerKind({ ms: 80, dist: GESTURE.still + 1 }), 'look'); assert.equal(fingerKind({ ms: 900, dist: 40 }), 'look');
  assert.equal(fingerKind({ ms: GESTURE.tap + 10, dist: 0 }), 'none');
});

test('A double tap is a second tap soon after and near the first', () => {
  assert.ok(isDouble(150, 10)); assert.ok(!isDouble(GESTURE.double + 1, 10)); assert.ok(!isDouble(150, GESTURE.near + 1)); assert.ok(!isDouble(Infinity, 0));
});

test('A swipe on the weapon strip: up is the next weapon, down the one before, short or sideways is nothing', () => {
  assert.equal(swipeDir(0, -40), 1); assert.equal(swipeDir(4, 50), -1); assert.equal(swipeDir(0, -10), 0); assert.equal(swipeDir(60, -40), 0);
});

test('Each gesture is taught the first two times it becomes possible and never again', () => {
  const T = makeTeach(); let t = 0, shown = 0;
  for (let round = 0; round < 4; round++) {
    assert.equal(teachTick(T, {}, t += 5), null);
    const g = teachTick(T, { push: true }, t += 0.1); if (g === 'push') shown++;
    assert.equal(teachTick(T, { push: true }, t += 1), g, 'stays on the line while it is possible');
  }
  assert.equal(shown, TEACH.times); assert.equal(T.seen.push, TEACH.times);
});

test('A lesson leaves the line when its gesture stops being possible, or after its time, and the next waits for the gap', () => {
  const T = makeTeach(); assert.equal(teachTick(T, { fire: true, push: true }, 0), 'fire');
  assert.equal(teachTick(T, { fire: true, push: true }, 1), 'fire'); assert.equal(teachTick(T, { fire: true, push: true }, TEACH.show + 0.1), null, 'time is up');
  assert.equal(teachTick(T, { fire: true, push: true }, TEACH.show + 0.2), null, 'the gap');
  assert.equal(teachTick(T, { fire: true, push: true }, TEACH.show + TEACH.gap + 0.2), 'push', 'push waited its turn');
  assert.equal(teachTick(T, { fire: true }, TEACH.show + TEACH.gap + 0.5), null, 'push no longer possible: gone at once');
});

test('A gesture the player has made is learned and never taught, and one saved as taught twice is not taught', () => {
  const T = makeTeach({ rope: 2 }); assert.equal(teachTick(T, { rope: true, fire: true }, 0), 'fire');
  learned(T, 'fire', 0.5); assert.equal(teachTick(T, { rope: true, fire: true }, 0.6), null);
  for (let t = 1; t < 30; t += 0.5) assert.equal(teachTick(T, { fire: t % 2 < 1, rope: t % 2 < 1 }, t), null);
});

import { thumbSizes, floatStick, LOOK, lookGain, makeLookFinger, lookTake, lookMove, lookLift, AIM_FROM } from '../src/client/touchlook.js';
const tch = (identifier, clientX, clientY) => ({ identifier, clientX, clientY });

test('The main button and the stick are sized for a thumb from the screen, far over the 44 point floor, and the same upright and sideways', () => {
  const p = thumbSizes(390, 844), l = thumbSizes(844, 390);
  assert.deepEqual(p, l); assert.ok(p.btn >= 100, `button ${p.btn}`); assert.ok(p.ring >= 136, `ring ${p.ring}`); assert.ok(p.btn > 92 && p.ring > 120, 'larger than 0.50.0 (92 and 120 at most)');
  const small = thumbSizes(320, 568), tab = thumbSizes(1024, 1366);
  assert.ok(small.btn >= 88 && small.ring >= 120, 'a small phone keeps a thumb-sized button'); assert.ok(tab.btn <= 120 && tab.ring <= 172, 'a tablet does not get a dinner plate');
  for (const z of [p, small, tab]) { assert.ok(z.more >= 44); assert.ok(z.travel > 40 && z.travel < z.ring / 2); assert.ok(z.dead > 0 && z.dead <= 0.15); }
});

test('The floating stick does nothing inside its dead zone, rises from nothing at its edge, is full at its rim, and drags its centre along past it', () => {
  const T = 56;
  assert.deepEqual([floatStick(3, 2, T).x, floatStick(3, 2, T).y], [0, 0]);
  const edge = floatStick(T * 0.1 + 0.5, 0, T); assert.ok(edge.x > 0 && edge.x < 0.02, 'no jump at the edge of the dead zone');
  const half = floatStick(0, -T / 2, T); assert.ok(half.y < -0.4 && half.y > -0.5); assert.equal(half.ox, 0);
  const full = floatStick(T, 0, T); assert.ok(Math.abs(full.x - 1) < 1e-9); assert.equal(full.ox, 0);
  const past = floatStick(T + 30, 0, T); assert.ok(Math.abs(past.x - 1) < 1e-9); assert.equal(past.ox, 30, 'the centre follows the thumb'); assert.equal(past.kx, T, 'the knob stops at the rim');
  assert.ok(Math.abs(Math.hypot(floatStick(200, 200, T).x, floatStick(200, 200, T).y) - 1) < 1e-9, 'never faster than full');
});

test('The look curve is slow for a slow drag, fast for a swipe, never falls as the finger speeds up, and is the old straight line in the middle', () => {
  assert.equal(lookGain(0), LOOK.slow); assert.equal(lookGain(10), LOOK.fast); assert.ok(LOOK.slow < 1 && LOOK.fast > 1.5);
  let was = 0; for (let v = 0; v <= 2; v += 0.01) { const g = lookGain(v); assert.ok(g >= was - 1e-12); was = g; }
  assert.ok(Math.abs(lookGain((LOOK.v0 + LOOK.v1) / 2) - (LOOK.slow + LOOK.fast) / 2) < 1e-9);
});

test('A slow drag turns less than the same drag as a quick swipe, by the finger\'s own times, whatever the frame rate', () => {
  const run = (ms, steps) => { const F = lookTake(makeLookFinger(), tch(1, 0, 0), 0); let sum = 0; for (let i = 1; i <= steps; i++) sum += lookMove(F, tch(1, 120 * i / steps, 0), ms * i / steps)[0]; return sum; };
  const slow = run(1500, 60), quick = run(100, 6); assert.ok(quick > slow * 2, `${quick} vs ${slow}`);
  // the same swipe seen as 6 events (a slow frame rate) or 30 lands close
  assert.ok(Math.abs(run(100, 6) - run(100, 30)) / run(100, 30) < 0.25);
  // up and down a little slower than across
  const F = lookTake(makeLookFinger(), tch(1, 0, 0), 0); lookMove(F, tch(1, 0, 0), 16); const [x] = lookMove(F, tch(1, 10, 0), 32); const G = lookTake(makeLookFinger(), tch(1, 0, 0), 0); lookMove(G, tch(1, 0, 0), 16); const [, y] = lookMove(G, tch(1, 0, 10), 32);
  assert.ok(Math.abs(y / x - LOOK.pitch) < 1e-9);
});

test('Over an enemy the look is braked a little, never stopped and never pulled', () => {
  const a = lookMove(lookTake(makeLookFinger(), tch(1, 0, 0), 0), tch(1, 20, 0), 40)[0], b = lookMove(lookTake(makeLookFinger(), tch(1, 0, 0), 0), tch(1, 20, 0), 40, { sticky: true })[0];
  assert.ok(b > 0 && b < a && Math.abs(b / a - LOOK.sticky) < 1e-9);
  assert.deepEqual(lookMove(lookTake(makeLookFinger(), tch(1, 0, 0), 0), tch(1, 0, 0), 40, { sticky: true }), [0, 0], 'a still finger does not move the view');
});

test('Classic keeps its straight line: 2.2 a pixel at any speed', () => {
  const F = lookTake(makeLookFinger(), tch(1, 0, 0), 0); assert.deepEqual(lookMove(F, tch(1, 10, -5), 1, { curve: false }), [22, -11]);
  assert.deepEqual(lookMove(F, tch(1, 20, -5), 900, { curve: false }), [22, 0]);
});

test('A second finger landing does not move the view, and when the looking one lifts the other takes over from where it is, with no jump', () => {
  const F = lookTake(makeLookFinger(), tch(1, 100, 100), 0); lookMove(F, tch(1, 110, 100), 16);
  assert.equal(lookMove(F, tch(2, 300, 50), 20), null, 'the second finger is not the look');
  lookLift(F, 1, [tch(1, 110, 100), tch(2, 300, 50)], 30); assert.equal(F.id, 2);
  assert.deepEqual(lookMove(F, tch(2, 300, 50), 40), [0, 0], 'the first move of the new finger from where it was is nothing');
  lookLift(F, 9, [], 50); assert.equal(F.id, 2, 'another finger lifting changes nothing'); lookLift(F, 2, [], 60); assert.equal(F.id, null);
});

test('A drag that starts on the one button also aims: the button is a look surface, and the finger that pressed it turns the view', () => {
  assert.ok(AIM_FROM.includes('tCtx')); for (const id of ['tFire', 'tBlade', 'tLineL', 'tLineR']) assert.ok(AIM_FROM.includes(id), id);
  const F = lookTake(makeLookFinger(), tch(7, 330, 760), 0); const d = lookMove(F, tch(7, 300, 740), 50); assert.ok(d[0] < 0 && d[1] < 0);
});
