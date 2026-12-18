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

test('Flying with nothing near, the one button fires', () => { assert.equal(contextAct(flying), 'fire'); });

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
