// Which hand the others see the gun and the rope in, and how the hands go over into a roll (src/client/gunside.js): no renderer
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { gunArm, handing, hipping, swapDone, freeOf, ropeSeat, mirX, mirQ, EASE, newEase, startEase, stepEase, easeTo } from '../src/client/gunside.js';
import { ropeArm, inFist } from '../src/client/ropelook.js';
import { bodyWeight, ROLLBODY } from '../src/client/rollpose.js';
import { GRAV } from '../src/sim/index.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = { side: 1 }, L = { side: -1 }, RIGHT = 0, LEFT = 1, EYES = { gun: -1, empty: 0 }; // (EYES: the free hand his own view asks ropeArm with, render.js vmRopeHands)
test('with a gun out and one rope the gun is in his right hand and the rope in his left fist, whichever key it was, as his own eyes show it', () => {
  const g = gunArm(true, false); assert.equal(g, RIGHT); assert.equal(freeOf(g), EYES.gun); for (const l of [R, L]) assert.deepEqual(ropeSeat(l, null, freeOf(g)), { arm: LEFT, fist: true });
});
test('with empty hands E is the right hand and Q the left, alone and together', () => {
  assert.equal(gunArm(false, false), 1); for (const [l, o, arm] of [[R, null, RIGHT], [L, null, LEFT], [R, L, RIGHT], [L, R, LEFT]]) assert.deepEqual(ropeSeat(l, o, EYES.empty), { arm, fist: true });
});
test('of two ropes with a gun out the left fist has its own and the other is made fast to the wrist of the gun, in both views', () => {
  const free = freeOf(gunArm(true, false)); assert.deepEqual(ropeSeat(L, R, free), { arm: LEFT, fist: true }); assert.deepEqual(ropeSeat(R, L, free), { arm: RIGHT, fist: false });
  for (const [l, o] of [[R, null], [L, null], [R, L], [L, R]]) { const at = ropeArm(l, o, EYES.gun), s = ropeSeat(l, o, free); assert.equal(s.arm, at > 0 ? RIGHT : LEFT); assert.equal(s.fist, inFist(at, EYES.gun)); }
});
test('the gun is in his own hand, on a rope and off it: the right one, and a left-hander\'s left one, whose pose is the other one in a mirror whatever he holds', () => {
  assert.equal(gunArm(true, false), RIGHT); assert.equal(gunArm(true, false, true), LEFT); for (const held of [true, false]) for (const busy of [true, false]) assert.equal(gunArm(held, busy, true), 1 - gunArm(held, busy, false));
});
test('a left-hander with a gun out and one rope has the rope in his right fist, whichever key it was', () => { const free = freeOf(gunArm(true, false, true)); for (const l of [R, L]) assert.deepEqual(ropeSeat(l, null, free), { arm: RIGHT, fist: true }); });
test('a gun on its way to or from the pack is a change of hands, a grenade out of the belt is none once the gun is away', () => {
  const S = { hand: 'gun', from: 'blade', t: 0 }; assert.equal(handing(null, 'gun', 0), false); assert.equal(handing(S, 'gun', 10), true); assert.equal(handing(S, 'gun', 5000), false); assert.equal(handing(S, 'm24', 5000), true);
  assert.equal(handing(S, 'grenade', 5000), true); assert.equal(handing({ hand: 'grenade', from: 'gun', t: 0 }, 'grenade', 5000), false); assert.equal(handing({ hand: 'gun', from: 'grenade', t: 0 }, 'gun', 10), false);
});
test('the handgun is drawn and put away by his own hand, a rifle by the other, and a change between them is one and then the other', () => {
  const at = (from, hand, ms) => handing({ hand, from, t: 0 }, hand, ms); for (const from of ['blade', null, 'grenade']) assert.equal(at(from, 'pistol', 10), false); assert.equal(at('gun', 'pistol', 10), true); assert.equal(at('gun', 'pistol', 310), false); assert.equal(at('pistol', 'gun', 10), false); assert.equal(at('pistol', 'gun', 210), true); assert.equal(at('pistol', 'grenade', 10), false);
  for (const to of ['blade', 'gun', 'grenade', null]) { assert.equal(hipping({ hand: 'pistol', from: null, t: 0 }, to, 5000), true); assert.equal(hipping({ hand: to, from: 'pistol', t: 0 }, to, 100), true); assert.equal(hipping({ hand: to, from: 'pistol', t: 0 }, to, 210), false); } assert.equal(hipping({ hand: 'pistol', from: null, t: 0 }, 'pistol', 5), false); assert.equal(hipping(undefined, 'gun', 5), false);
});
test('a change of weapon is over when it has run, with any weapon in the hand and with none', () => {
  for (const hand of ['gun', 'm24', 'pistol', 'grenade', 'blade', null, undefined]) for (const from of ['gun', 'blade', null]) { const S = { hand, from, t: 1000 }; assert.equal(swapDone(S, hand, 5000), true); assert.equal(swapDone(S, 'other', 5000), false); } assert.equal(swapDone({ hand: 'gun', from: 'm24', t: 1000 }, 'gun', 1500), false); assert.equal(swapDone(undefined, 'gun', 0), false);
});
test('a pose in the mirror is the same turn seen in a mirror', () => {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.7, -1.1, 0.4)), v = V(0.3, -0.5, 0.8), a = mirX(v.clone().applyQuaternion(q), true), b = mirX(v.clone(), true).applyQuaternion(mirQ(q.clone(), true)); assert.ok(a.distanceTo(b) < 1e-9); assert.ok(mirX(v.clone(), false).equals(v) && mirQ(q.clone(), false).equals(q));
});
// a hand that was up on a rope as he lands, then where the roll wants it: how far it moves over his chest in a frame
const intoRoll = (ease, fps = 60) => { const E = newEase(), up = V(0.12, 1.05, 0.25), ball = V().fromArray(ROLLBODY.hand[1]), to = V(); let was = null, most = 0, last = 0; for (let i = -5; i < fps; i++) { const dt = 1 / fps; stepEase(E, dt, i > -5); if (i === 0 && ease) startEase(E); to.copy(up).lerp(ball, i < 0 ? 0 : Math.max(bodyWeight(i * dt * 60 / GRAV.rollLand), i * dt * 60 / GRAV.rollLand > 0.5 ? 1 : 0)); const want = to.clone(); easeTo(E, 1, to); if (was) most = Math.max(most, to.distanceTo(was)); if (to.distanceTo(want) > 0.01) last = i * dt; was = to.clone(); } return { most, last }; };
test('as a roll starts no hand moves more than 0.2 m in a frame, and it is there within a fifth of a second', () => {
  const a = intoRoll(true); assert.ok(a.most <= EASE.step + 1e-6 && a.most < 0.2, a.most + ' m'); assert.ok(a.last < 0.2, a.last + ' s'); assert.ok(intoRoll(false).most > 0.2, 'it would without'); assert.ok(intoRoll(true, 30).most <= 2 * EASE.step + 1e-6);
});
test('once it is there a hand goes exactly where it is put, and one not drawn the frame before is not brought from an old place', () => {
  const E = newEase(), p = V(1, 0, 0); stepEase(E, 1 / 60, false); easeTo(E, 1, p.clone()); startEase(E); for (let i = 0; i < 30; i++) { stepEase(E, 1 / 60, true); easeTo(E, 1, p.clone()); } assert.equal(E.on, false); const far = V(-1, 0, 0); stepEase(E, 1 / 60, true); assert.equal(easeTo(E, 1, far), false); assert.equal(far.x, -1);
  startEase(E); stepEase(E, 1 / 60, false); const q = V(5, 0, 0); assert.equal(easeTo(E, 1, q), false); assert.equal(q.x, 5);
});
