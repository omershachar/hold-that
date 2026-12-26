// How a gun sits on a soldier and changes hands (gunhold.js), and the shape of a kick (kickpose.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GUN, SLUNG, SWAP, swapStep, shouldered, toSling, liftFor, bodyInWay, POCKET } from '../src/client/gunhold.js';
import { kickPose, kickReach, KICK_POSE } from '../src/client/kickpose.js';
import { zoomed } from '../src/client/thirdcam.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), swap = () => ({ S: { hand: undefined, from: null, t: 0 }, out: {} });

test('a gun aimed ahead has its butt in the shoulder and its barrel along the aim', () => {
  for (const k of ['gun', 'm24']) { const p = V(), q = Q(), rel = Q().setFromEuler(new THREE.Euler(0.3, -0.4, 0)); shouldered(k, rel, 0, p, q); assert.ok(GUN[k].butt.clone().applyQuaternion(q).add(p).distanceTo(POCKET) < 1e-6); assert.ok(V(0, 0, 1).applyQuaternion(q).distanceTo(V(0, 0, 1).applyQuaternion(rel)) < 1e-6); }
});
test('a weapon change puts the old one away before the next comes out, and at no moment are two in one hand', () => {
  const { S, out } = swap(); swapStep(S, 'gun', 0, out); assert.equal(out.kind, 'gun'); assert.equal(out.w, 0); let was = 'gun', flips = 0, w = 0;
  for (let t = 1000; t < 2200; t += 5) { swapStep(S, 'm24', t, out); if (out.kind !== was) { flips++; was = out.kind; assert.ok(w > 0.97 && out.w > 0.97, 'it changes only with the hand at the pack'); } w = out.w; }
  assert.equal(flips, 1); assert.equal(out.kind, 'm24'); assert.equal(out.w, 0); assert.equal(out.on, 1); assert.ok(SWAP.gun.away + SWAP.m24.out < 0.85);
});
test('to the sword, the gun goes to the pack and stays there', () => { const { S, out } = swap(); swapStep(S, 'gun', 0, out); swapStep(S, 'blade', 100, out); assert.equal(out.kind, 'gun'); swapStep(S, 'blade', 900, out); assert.equal(out.kind, null); });
test('on its way to the pack a gun never passes through the trunk or the head', () => {
  for (const k of ['gun', 'm24']) for (let w = 0; w <= 1.0001; w += 0.02) { const p = V(), q = Q(); shouldered(k, Q(), 0, p, q); toSling(k, w, p, q);
    if (w < 0.02) continue; for (const [end, a] of [[GUN[k].butt, 0], [GUN[k].muzzle, 1]]) for (let i = 0; i <= 10; i++) { const at = V().lerp(end, i / 10).applyQuaternion(q).add(p); const trunk = at.y > 0 && at.y < 0.5 && Math.hypot(at.x / 0.17, at.z / 0.11) < 1, head = at.distanceTo(V(0, 0.79, 0)) < 0.13; assert.ok(!trunk && !head, `${k} ${w.toFixed(2)} ${a ? 'barrel' : 'stock'} at ${at.toArray().map(v => v.toFixed(2))}`); } }
  for (const k in SLUNG) { const p = V(), q = Q(); shouldered(k, Q(), 0, p, q); toSling(k, 1, p, q); assert.ok(p.distanceTo(SLUNG[k].p) < 1e-6); }
});
test('the handgun hangs outside the thigh and the belt with its whole length, and in front of the gun slung on the pack', () => {
  const S = SLUNG.pistol, side = 0.24; for (let i = 0; i <= 10; i++) { const at = V(0, 0.1, 0.34 * i / 10).applyQuaternion(S.q).add(S.p); assert.ok(at.x > side - 0.05, `barrel at ${at.x.toFixed(3)}`); assert.ok(at.z > SLUNG.gun.p.z + 0.12); assert.ok(at.y < 0.1); }
});
test('a barrel comes up when a body stands where it would be, and only then', () => {
  const len = 0.73, up = V(0, 1, 0), way = d => bodyInWay(V(), V(0, 0, 1), len, V(0, 0, d), up); assert.equal(way(1.5), Infinity); assert.equal(liftFor(Infinity, len), 0); assert.ok(way(0.6) < 0.5); assert.ok(liftFor(way(0.6), len) > 0.6);
});
test('a kick draws up, is straight as the rules land it, stays, and comes home', () => {
  const s = { windup: { act: 'kick2', t0: 0, t: 25, dir: [0, 0, 1] }, fxK: null }, o = {}; kickPose(s, 0, 12, o); assert.ok(o.ch > 0.7 && o.ex < 0.01); kickPose(s, 0, 25, o); assert.equal(o.ex, 1); assert.equal(o.both, 1);
  s.windup = null; s.fxK = { t: 1000, feet: 2, dir: [0, 0, 1], pre: false }; assert.equal(kickPose(s, 1050, 0, o).ex, 1); assert.equal(kickPose(s, 1000 + 1000 * (KICK_POSE.stay + KICK_POSE.home[1]) + 1, 0, o), null); assert.equal(s.fxK, null);
});
test('the sole lands on the other suit at every distance a kick reaches', () => {
  for (let d = 1.05; d <= 1.65; d += 0.05) { const o = kickReach(d, false, {}); assert.ok(Math.abs(o.go + o.leg + KICK_POSE.sole + KICK_POSE.chest - d) < 0.02, `${d}: ${JSON.stringify(o)}`); }
});
test('aiming in third person keeps the view over the shoulder, and only a scope goes on to the eye', () => { const a = zoomed(1, 0); assert.ok(a.s > 0.3 && a.k === 1); assert.equal(zoomed(1, 1).k, 0); });
test('from the sword the handgun waits on the hip until the hand is free, and from a rifle no hand goes from the pack to the hip', () => {
  let { S, out } = swap(); swapStep(S, 'blade', 0, out); swapStep(S, 'pistol', 100, out); swapStep(S, 'pistol', 300, out); assert.equal(out.kind, null); swapStep(S, 'pistol', 500, out); assert.equal(out.kind, 'pistol'); swapStep(S, 'pistol', 900, out); assert.deepEqual([out.w, out.on], [0, 1]);
  for (const [a, b] of [['gun', 'pistol'], ['pistol', 'm24']]) { ({ S, out } = swap()); swapStep(S, a, 0, out); for (let t = 100, was = 1; t < 1200; t += 5) { swapStep(S, b, t, out); assert.equal(out.reach, 1); assert.ok(Math.abs(out.on - was) < 0.25, 'the hands let go and take hold, never at once'); was = out.on; if (out.kind === a && out.on < 0.99) assert.equal(out.w, 1, 'it is let go only in its place'); } assert.equal(out.kind, b); assert.equal(out.on, 1); }
});
