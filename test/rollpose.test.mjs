// The landing roll as it is drawn (src/client/rollpose.js): the turn, the tuck, the eye's dip and the press that counts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ROLLPOSE, rollTurn, rollTuck, rollEye, rollLow, rollWay, rollQuat, rollNow, pressCounts, ROLLBODY, bodyTurn, bodyBall, bodyWeight, rollBody, newRoll } from '../src/client/rollpose.js';
import { GRAV } from '../src/sim/index.js';
import { readFileSync } from 'node:fs';
import { solveArm, LEG } from '../src/client/rig.js';
import { BONES, HIPJ, SHEATH, bindJoints, newJoints, shoulderAt, restHand, figureBones } from '../src/client/figure.js';
import { figureShape } from '../src/client/figuredraw.js';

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

test('others see him go once round, never backwards, folded into the ball before 45 degrees and until 300, and on his feet at both ends', () => {
  assert.ok(Math.abs(bodyTurn(0)) < 1e-9 && Math.abs(bodyTurn(1) - 2 * Math.PI) < 1e-9); assert.equal(bodyBall(0), 0); assert.equal(bodyBall(1), 0); assert.equal(bodyWeight(0), 0); assert.equal(bodyWeight(1), 0);
  for (let i = 1; i <= 200; i++) { const p = i / 200, d = bodyTurn(p) * 180 / Math.PI; assert.ok(bodyTurn(p) > bodyTurn(p - 1 / 200), 'forward at ' + p); if (d > 45 && d < 300) assert.ok(bodyBall(p) > 0.99 && bodyWeight(p) > 0.99, 'open at ' + d + ' degrees'); }
});

test('the ball stays on the ground: the lowest point of the body itself is within 5 cm of it all the way round, and it is a shoulder that meets it, not the head', () => {
  const g = figureShape(JSON.parse(readFileSync(new URL('../src/client/models/figure.json', import.meta.url))).near), P = g.attributes.position.array, B = g.attributes.aBone.array, W = g.attributes.aWeight.array, M = new Float32Array(BONES.length * 12), J = bindJoints(newJoints()), R = newRoll(), X = V(1, 0, 0), turn = new THREE.Quaternion(), way = V(0, 0, 1), q = new THREE.Quaternion(), rel = V(0, 0, 0);
  // (the scabbard on his back is no part of the ball)
  const body = []; for (let k = 0; k < P.length / 3; k++) { rel.set(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]).sub(SHEATH.at); rel.addScaledVector(SHEATH.d, -rel.dot(SHEATH.d)); if (!(rel.length() < 0.075 && P[k * 3 + 2] < -0.17)) body.push(k); }
  for (let t = 1; t < GRAV.rollLand; t++) { const p = t / GRAV.rollLand; rollBody(p, q, UP, way, R, solveArm, HIPJ, LEG.thigh);
    J.p.set(0, R.h, 0); J.qH.copy(R.q); J.qU.copy(R.q).multiply(turn.setFromAxisAngle(X, R.bend)); J.qN.copy(J.qU).multiply(R.neck);
    for (let s = 0; s < 2; s++) { J.kp[s].copy(R.poles[s]); solveArm(HIPJ[s], R.feet[s], R.poles[s], LEG.thigh, LEG.shin, J.kn[s], J.an[s]); J.toe[s].copy(R.toe[s]); J.up[s].copy(R.up[s]); const e = ROLLBODY.elbow; J.ep[s].set((s ? 1 : -1) * e[0], e[1], e[2]); shoulderAt(s, R.hands[s], J.sh[s]); solveArm(J.sh[s], R.hands[s], J.ep[s], 0.31, 0.3, J.el[s], J.hd[s]); restHand(J, s); }
    figureBones(J, M, 0); let low = 9, at = 0; for (const k of body) { let y = 0; for (let j = 0; j < 4; j++) { const w = W[k * 4 + j] / 255; if (w) { const o = B[k * 4 + j] * 12 + 4; y += w * (M[o] * P[k * 3] + M[o + 1] * P[k * 3 + 1] + M[o + 2] * P[k * 3 + 2] + M[o + 3]); } } if (y < low) { low = y; at = B[k * 4]; } }
    assert.ok(Math.abs(low) < 0.05, 'at ' + p.toFixed(2) + ' of the roll he is ' + low.toFixed(3) + ' m off the ground at his ' + BONES[at]); assert.notEqual(BONES[at], 'head', 'on his head at ' + p.toFixed(2));
    if (R.ball === 1) for (let s = 0; s < 2; s++) assert.ok(J.an[s].distanceTo(HIPJ[s]) < 0.42, 'the heel is by the seat'); }
});

test('a left-hander rolls over his other shoulder: every part of him is a right-hander\'s in a mirror, all the way round', () => {
  const way = V(0, 0, 1), q = new THREE.Quaternion(), A = newRoll(), B = newRoll(), m = v => V(-v.x, v.y, v.z), far = (a, b) => a.distanceTo(b), room = (R, v) => v.clone().applyQuaternion(R.q);
  for (let i = 1; i < 60; i++) { const p = i / 60; rollBody(p, q, UP, way, A, solveArm, HIPJ, LEG.thigh); rollBody(p, q, UP, way, B, solveArm, HIPJ, LEG.thigh, -1);
    assert.ok(Math.abs(A.h - B.h) < 1e-9 && A.bend === B.bend, 'as high at ' + p); for (let k = 0; k < 2; k++) for (const part of ['feet', 'toe', 'up', 'poles']) assert.ok(far(m(room(A, A[part][k])), room(B, B[part][1 - k])) < 1e-9, part + ' ' + k + ' at ' + p);
    const blade = V().fromArray(ROLLBODY.blade); assert.ok(far(m(room(A, blade)), room(B, m(blade))) < 1e-9, 'the sword at ' + p); }
});
