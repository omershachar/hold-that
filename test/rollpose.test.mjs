// The landing roll as it is drawn (src/client/rollpose.js): the turn, the tuck, the eye's dip and the press that counts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ROLLPOSE, rollTurn, rollTuck, rollEye, rollLow, rollWay, rollQuat, rollNow, pressCounts } from '../src/client/rollpose.js';
import { GRAV } from '../src/sim/index.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), WAY = V(0, 0, -1);
const upAt = p => V(0, 1, 0).applyQuaternion(rollQuat(p, UP, WAY, new THREE.Quaternion()));

test('the body goes round exactly once over the roll, and never backwards', () => {
  assert.equal(rollTurn(0), 0); assert.ok(Math.abs(rollTurn(1) - 2 * Math.PI) < 1e-9);
  for (let i = 1; i <= 100; i++) assert.ok(rollTurn(i / 100) > rollTurn((i - 1) / 100), 'forward at ' + i);
});

test('he is upright at 0 and at 1, head down in the middle, and his head goes forward first', () => {
  assert.ok(upAt(0).y > 0.9999); assert.ok(upAt(1).y > 0.9999); assert.ok(upAt(0.5).y < -0.8, 'head down half way: ' + upAt(0.5).y);
  const early = upAt(0.12); assert.ok(early.dot(WAY) > 0.3, 'the head leans the way he goes: ' + early.dot(WAY));
});

test('it is a shoulder roll: the axis leans toward his way, so the head passes beside the line he travels', () => {
  assert.ok(Math.abs(upAt(0.25).x) > 0.15, 'off to one side: ' + upAt(0.25).x);
});

test('the eye dips by half a metre in the middle and its dip returns to 0', () => {
  assert.equal(rollEye(0), 0); assert.equal(rollEye(1), 0); assert.equal(rollEye(-1), 0); assert.ok(Math.abs(rollEye(0.5) - ROLLPOSE.dip) < 1e-9); assert.ok(Math.abs(ROLLPOSE.dip - 0.5) < 0.11);
  for (let i = 0; i <= 100; i++) { const d = rollEye(i / 100); assert.ok(d >= 0 && d <= ROLLPOSE.dip + 1e-9); }
});

test('he is a ball through the middle and standing at both ends, and the drawn body comes down with the tuck', () => {
  assert.equal(rollTuck(0), 0); assert.equal(rollTuck(1), 0); assert.equal(rollTuck(0.5), 1); assert.equal(rollLow(0), 0); assert.equal(rollLow(1), 0); assert.ok(Math.abs(rollLow(0.5) - ROLLPOSE.low) < 1e-9);
});

test('he rolls the way he is going along the ground, and the way he faces when he came straight down', () => {
  const out = V(0, 0, 0); assert.ok(rollWay(V(3, -9, 4), V(0, 0, 1), UP, out)); assert.ok(Math.abs(out.x - 0.6) < 1e-9 && Math.abs(out.z - 0.8) < 1e-9 && out.y === 0);
  assert.ok(rollWay(V(0, -9, 0), V(1, 0, 0), UP, out)); assert.ok(out.x > 0.999);
  assert.equal(rollWay(V(0, -9, 0), V(0, 1, 0), UP, out), false);
});

test('a mirror, which has no roll state, counts the roll from the tick its event came, and a world that has the state reads the state', () => {
  const s = { roll: null, fxRoll: 100 }; assert.equal(rollNow({ tick: 100 }, s), 0); assert.equal(rollNow({ tick: 100 + GRAV.rollLand / 2 }, s), 0.5); assert.equal(rollNow({ tick: 100 + GRAV.rollLand }, s), -1); assert.equal(rollNow({ tick: 99 }, s), -1);
  assert.equal(rollNow({ tick: 5 }, { roll: null }), -1);
  assert.equal(rollNow({ tick: 109 }, { roll: { start: 100, end: 136, kind: 'land' }, fxRoll: 100 }), 0.25);
});

test('a tap of Tuck a quarter of a second before the ground still counts as held, one a third of a second before does not, and no press counts for nothing', () => {
  assert.ok(pressCounts(1250, 1000)); assert.ok(pressCounts(1280, 1000)); assert.ok(!pressCounts(1334, 1000)); assert.ok(!pressCounts(1000, undefined));
});
