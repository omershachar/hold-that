// Up an edge as it is drawn (src/client/ledgepose.js), the swing of a body with weight (flowpose.js), and the limbs that never jump and the view that opens softly (limbcap.js): no renderer
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { onEdge, ledgeSword, ledgeGun, newReach, stepReach, ledgeShoulder, LEDGE, newLedgePose, stepLedge, restLedge, ledgeUp, ledgeFoot, ledgeHand, ledgeHold } from '../src/client/ledgepose.js';
import { flowHand, flowEdge, newFlow, flowMode, stepFlow, flowTrunk, flowLegs, flowCycle } from '../src/client/flowpose.js';
import { LIMB, newFeet, stepFeet, leaps, ruled, stepWide } from '../src/client/limbcap.js';
import { groundBusy } from '../src/client/groundpose.js';
import { newEase, stepEase, startEase, easeTo, edgeArm, onHilt, gunArm, ownArm, swordArm, mirX } from '../src/client/gunside.js';
import { HIP } from '../src/client/rig.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), DT = 1 / 60, UP = V(0, 1, 0);
// a climb as the rules carry him, read off two real ones: [the share of its time, how far out from the edge, how high over it]. The wall faces +x, its top is at y 0
const HIGH = [[0, 1.86, -0.93], [0.18, 1.6, -0.63], [0.33, 1.39, -0.3], [0.43, 1.23, -0.02], [0.58, 1.02, 0.36], [0.69, 0.8, 0.69], [0.83, 0.51, 0.94], [1, 0.15, 1.07]], LOW = [[0, 1.94, -0.28], [0.15, 1.7, -0.23], [0.24, 1.54, -0.14], [0.39, 1.3, 0.09], [0.58, 0.98, 0.47], [0.78, 0.65, 0.83], [0.97, 0.3, 1.05], [1, 0.25, 1.06]];
const at = (K, u, c) => { let j = 0; while (j < K.length - 2 && u > K[j + 1][0]) j++; return K[j][c] + (K[j + 1][c] - K[j][c]) * (u - K[j][0]) / (K[j + 1][0] - K[j][0]); };
const climb = (h, T, each) => { const E = newLedgePose(), e = { at: V(), n: V(1, 0, 0), h, T, t: 0 }, N = Math.round(T / DT); for (let i = 0; i <= N; i++) { const u = i / N, K = h > 1.5 ? HIGH : LOW, pos = V(at(K, u, 1), at(K, u, 2), 0);
  stepLedge(E, e, pos, i === 0, null, 0, DT); E.hips.copy(pos).add(E.shift); each(E, u, pos); } return E; };

test('up an edge his free hand is put on it and stays on that one place while he goes over it, and then lets go', () => {
  for (const [h, T] of [[1.97, 0.46], [1.3, 0.34]]) { const to = V(), was = V(); let on = 0, held = false; climb(h, T, (E, u) => { const sh = ledgeShoulder(E, 1, E.hips, V()), w = ledgeHold(E, 1, sh, DT); ledgeHand(E, 1, to); if (held) assert.ok(to.distanceTo(was) < 1e-9); was.copy(to); held = true; if (w > 0.99) { on++; assert.ok(sh.distanceTo(to) < 0.72, 'the arm reaches it: ' + sh.distanceTo(to)); } });
    assert.ok(on >= 2, on + ' frames on the edge'); assert.ok(Math.abs(to.y - LEDGE.hand[2]) < 1e-9 && to.x < 0); }
});
test('the leading foot ends on the top of the edge, the other is behind it, and neither jumps', () => {
  const f = [V(), V()], was = [V(), V()], rel = [V(), V()], S = newFeet(), pole = V(); let n = 0, most = 0; climb(1.97, 0.46, (E, u) => { for (let i = 0; i < 2; i++) ledgeFoot(E, i, rel[i], pole); stepFeet(S, rel, DT, false, 5); for (let i = 0; i < 2; i++) { f[i].copy(S.at[i]).add(E.hips); if (n) most = Math.max(most, f[i].distanceTo(was[i])); was[i].copy(f[i]); } n++; if (u > 0.55 && u < 0.7) assert.ok(f[0].y > f[1].y + 0.2, 'one knee up, the other leg long: ' + f[0].y + ' ' + f[1].y); });
  assert.ok(most < 0.3, most + ' m in a frame'); assert.ok(Math.abs(f[0].y - LEDGE.foot[1]) < 0.12 && f[0].x < 0, 'on the top: ' + f[0].toArray());
});
test('he folds over the edge as he goes over it, less in a low vault, and what the climb put on his place is gone soon after', () => {
  const fold = h => { let m = 0; climb(h, 0.4, E => { m = Math.max(m, E.fold); }); return m; }; assert.ok(fold(2) > 0.7 && fold(0.8) < fold(2) * 0.8); const E = climb(2, 0.46, () => {}); for (let i = 0; i < 90; i++) restLedge(E, DT); assert.equal(E.shift.length(), 0); assert.equal(E.arms, 0);
});
const swing = (vel, rope, N = 60, F = newFlow(), r = { feet: [V(-0.16, -0.76, 0.1), V(0.16, -0.62, 0.24)], vel: [V(), V()], poles: [V(0, 0, 1), V(0, 0, 1)], stepWas: [V(), V()], stride: 0 }) => { F.heavy = true; F.slack = 0; const q0 = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI), q = new THREE.Quaternion(), was = [V(), V()]; let most = 0;
  for (let i = 0; i < N; i++) { stepFlow(F, 'swing', V(), typeof vel === 'function' ? vel(i) : vel, q0, null, rope, DT); flowTrunk(F, q0, q); was.forEach((w, k) => w.copy(r.feet[k])); flowLegs(F, r, q.clone().invert(), HIP, 0, DT); if (i) most = Math.max(most, r.feet[0].distanceTo(was[0]), r.feet[1].distanceTo(was[1])); } const at = r.feet.map(f => f.clone().applyQuaternion(q)); return { F, r, most, ahead: -(at[0].z + at[1].z) / 2, len: (r.feet[0].length() + r.feet[1].length()) / 2 }; };
test('a body with weight on a rope trails its legs on the way down, brings them through, and tucks them before it on the way up, fast or slow', () => {
  for (const v of [12, 25]) { const rope = V(0, 1, 0), down = swing(V(0, -v * 0.3, -v), rope), up = swing(V(0, v * 0.3, -v), rope); assert.ok(down.ahead < -0.2, 'behind: ' + down.ahead); assert.ok(up.ahead > 0.25, 'before: ' + up.ahead); assert.ok(up.len < down.len - 0.08, 'tucked: ' + up.len + ' ' + down.len); }
  const s = swing(i => V(0, -8 + i * 0.13, -20), V(0, 1, 0), 120); assert.ok(s.most < 0.2, 'and nothing jumps: ' + s.most);
});
test('where a body has weight a loose rope is a swing too, and so is the moment after one is let go, so the legs do not start again at every rope', () => {
  const s = { vel: V(0, 0, -20), fr: {} }, row = { run: {}, wall: { run: {} } }, F = newFlow(); F.mode = flowMode(s, row, F, 1000, 5); assert.equal(F.mode, 'swing'); F.mode = flowMode(s, row, F, 1200, null); assert.equal(F.mode, 'swing'); assert.equal(flowMode(s, row, F, 2000, null), null);
});
test('at the speed of a rope the legs of a run along a wall go no quicker than legs go, and in the other rows as before', () => { assert.ok(33 / flowCycle(33, true) <= 3.01); assert.equal(flowCycle(10, true), flowCycle(10)); assert.equal(flowCycle(33), 5); });
test('a foot asked to be somewhere else at once goes there at the speed of a foot, and a hand asked for more than that is eased', () => {
  const F = newFeet(), a = [V(), V()], b = [V(0, 0, 1), V(0, 0.05, 0)]; stepFeet(F, a, DT, false, 5); let n = 0; while (stepFeet(F, b, DT, false, 5)[0].distanceTo(b[0]) > 1e-9) { n++; assert.ok(n < 20); } assert.ok(n >= 1 / LIMB.foot / DT - 2); assert.ok(F.at[1].equals(b[1])); assert.ok(leaps(V(), V(0.3, 0, 0), DT) && !leaps(V(), V(0.1, 0, 0), DT));
});
test('the view opens for a kick over a fifth of a second and never past what was asked, at any frame rate', () => { for (const dt of [1 / 30, 1 / 60, 1 / 144]) { const W = { x: 0, v: 0 }; let t = 0, was = 0, most = 0; while (t < 0.3) { const x = stepWide(W, 10, dt); most = Math.max(most, (x - was) / dt); was = x; t += dt; assert.ok(x <= 10.001); } assert.ok(was > 9 && most / 30 < 2.6, was + ' ' + most / 30); } });
test('his hand holds the edge until he is well over it, not half the way up, and in his own eyes, where the body is not drawn in to the wall, as long as in the others\'', () => {
  let last = -9; climb(1.97, 0.46, E => { if (ledgeHold(E, 1, ledgeShoulder(E, 1, E.hips, V()), DT) > 0.95) last = E.y; }); assert.ok(last > 0.5, 'lets go at ' + last);
});
test('a second edge with no frame between it and the first is a new climb: the hand is planted again, on the new edge', () => {
  const E = climb(1.97, 0.46, E => ledgeHold(E, 1, ledgeShoulder(E, 1, E.hips, V()), DT)); assert.ok(E.off[1]); const e = { at: V(-3, 2, 0), n: V(1, 0, 0), h: 1.9, T: 0.46 }; stepLedge(E, e, V(-1.3, 1.1, 0), false, null, 1, DT); assert.ok(!E.off[1] && E.lead === 1 && E.t === DT); const t = E.t; stepLedge(E, e, V(-1.3, 1.2, 0), false, null, 0, DT); assert.ok(E.t > t && E.lead === 1);
});
test('the hand sets out for an edge before the climb begins, some of the way, and goes on from there without a stop', () => {
  const P = newReach(); for (let i = 0; i < 12; i++) stepReach(P, true, DT); assert.equal(P.k, LEDGE.ready); for (let i = 0; i < 60; i++) stepReach(P, false, DT); assert.equal(P.k, 0);
  const first = set => { const E = newLedgePose(); stepLedge(E, { at: V(), n: V(1, 0, 0), h: 1.9, T: 0.46 }, V(1.8, -0.9, 0), true, null, 0, DT, set); return ledgeHold(E, 1, V(1, 0, 0), DT); }; assert.ok(first(true) > 0.06 && first(false) < 0.03);
});
test('a cut takes the hand at once where the rules have the blade, however fast, and a hand with nothing to do with it is still eased', () => {
  const run = exact => { const E = newEase(); let off = 0; for (let i = 0; i < 12; i++) { stepEase(E, DT, i > 0); const to = V(i * 0.4, 0, 0), want = to.clone(); if (!exact && E.has && leaps(E.at[0], to, DT)) startEase(E); easeTo(E, 1, V()); easeTo(E, 0, to, exact); off = Math.max(off, to.distanceTo(want)); } return off; }; assert.equal(run(true), 0); assert.ok(run(false) > 0.2);
  assert.ok(ruled({ arc: {} }, 1000, false, false, false) && ruled({ fxSlash: 900 }, 1000, true, false, false) && ruled({ fxThrow: 900 }, 1000, true, false, false) && ruled({ guard: true }, 1000, false, false, false) && ruled({ fxGuard: 900 }, 1000, true, false, false) && ruled({}, 1000, false, true, false) && ruled({}, 1000, false, false, true)); assert.ok(ruled({ fxAim: { t: 900 } }, 1000, true, false, false) && !ruled({ fxAim: { t: 900 } }, 1000, false, false, false)); assert.ok(!ruled({ fxSlash: 100 }, 1000, true, false, false));
});
test('up an edge one hand is free for it: never both on the hilt, and not the one the gun, the grenade or the sword is in', () => {
  assert.ok(groundBusy({ twoT: 1 }, 1e4) && !groundBusy({ twoT: 1, ledge: {} }, 1e4)); assert.ok(onHilt({ twoT: 1 }) && !onHilt({ twoT: 1, ledge: {} }) && !onHilt({ twoT: -1 })); for (const h of ['gun', 'm24', 'pistol', 'grenade']) assert.ok(edgeArm({ hand: h }, 0, 0) === 1 && edgeArm({ hand: h }, 1, 0) === 0); assert.ok(edgeArm({ hand: 'blade' }, 0, 0) === 1 && edgeArm({ hand: 'blade' }, 0, 1) === 0);
});
test('up an edge the sword is out to its own side and points up, the same on either hand', () => { const a = V(), b = V(), p = V(), q = V(); ledgeSword(-1, a, p); ledgeSword(1, b, q); assert.ok(a.x < -0.3 && b.x === -a.x && p.y > 0.8 && p.x < -0.3 && q.x === -p.x && Math.abs(p.length() - 1) < 1e-9); });
test('a hand on an edge, or on its way to one, is placed in the room and does not trail the body', () => { assert.ok(onEdge({ flow: { mode: 'ledge' } }) && onEdge({ flow: null, reach: { k: 0.2 } })); assert.ok(!onEdge({}) && !onEdge({ flow: { mode: 'swing' }, reach: { k: 0 } })); });
test('a rope let go: the hand that had it comes down at once', () => { const F = newFlow(), o = V(), qi = new THREE.Quaternion(); F.mode = 'swing'; F.heavy = true; F.let = false; flowHand(F, 1, qi, 0, false, o); const up = o.y; F.let = true; flowHand(F, 1, qi, 0, false, o); assert.ok(o.y < up - 0.25 && o.y < 0.1); });
// one climb of a soldier with `hand` in his hands, as render.js puts it together: every frame the hand on the edge, the weapon and the way it points, the feet and his head, all in his own body's frame (his right is -x)
const climber = (hand, lefty, passed = false) => { const s = { hand, lefty }, held = !!hand && hand !== 'blade', g = gunArm(held, false, lefty), m = g === 0, edge = edgeArm(s, g, swordArm(s, passed)), F = newFlow(), e = { at: V(), n: V(1, 0, 0), h: 1.97, T: 0.46, t: 0 }, q0 = new THREE.Quaternion().setFromAxisAngle(UP, -Math.PI / 2), out = [], pole = V(); F.edge = e; F.lead = 1 - edge; F.heavy = true;
  for (let i = 0; i <= 28; i++) { const pos = V(at(HIGH, i / 28, 1), at(HIGH, i / 28, 2), 0), q = new THREE.Quaternion(); stepFlow(F, 'ledge', pos, V(-3, 3, 0), q0, null, null, DT); flowTrunk(F, q0, q); flowEdge(F, pos.clone().add(F.E.shift), DT); const qi = q.clone().invert(), H = V(), W = V(), way = V(0, 1, 0), feet = [V(), V()];
    flowHand(F, edge, qi, 0, false, H); if (held) ledgeGun(F.E, W); else ledgeSword(passed ? 1 : -1, W, way); mirX(W, m); mirX(way, m); feet.forEach((f, k) => { ledgeFoot(F.E, k, f, pole); f.applyQuaternion(qi); }); out.push({ H, W, way, feet, up: V(0, 1, 0).applyQuaternion(qi), hold: F.E.hold[edge] }); } return { edge, lead: F.lead, own: ownArm(s), out }; };
test('a left-hander goes up an edge as a right-hander in a mirror: the hand on it, the gun or the sword in the other, the way it points, his feet and his head', () => {
  for (const [hand, passed] of [['gun'], ['m24'], ['pistol'], ['grenade'], ['blade'], ['blade', true], [null]]) { const r = climber(hand, false, passed), l = climber(hand, true, passed), same = (a, b, what) => assert.ok(mirX(a.clone(), true).distanceTo(b) < 1e-9, [hand, passed, what, a.toArray(), b.toArray()].join(' '));
    assert.equal(l.edge, 1 - r.edge); assert.equal(l.lead, 1 - r.lead); if (hand) assert.equal(r.edge, passed ? 0 : 1, 'a right-hander puts his left on it'); assert.ok(Math.max(...r.out.map(f => f.hold)) > 0.99, 'it is planted');
    r.out.forEach((a, i) => { const b = l.out[i]; same(a.H, b.H, 'hand'); same(a.W, b.W, 'weapon'); same(a.way, b.way, 'way'); same(a.up, b.up, 'head'); same(a.feet[0], b.feet[1], 'foot'); same(a.feet[1], b.feet[0], 'foot'); if (hand) for (const [f, own] of [[a, passed ? 1 : -1], [b, passed ? -1 : 1]]) assert.ok(f.W.x * own > 0.1, hand + ' is in the correct hand: ' + f.W.x); }); }
});
test('a hand on its way to an edge is not let go while the shoulder still comes nearer, however far it is, and is once it goes away again', () => {
  const E = newLedgePose(); stepLedge(E, { at: V(), n: V(1, 0, 0), h: 1, T: 0.29 }, V(0.7, 0.4, 0), true, null, 0, DT); const sh = V(); ledgeHand(E, 1, sh); const by = d => ledgeHold(E, 1, sh.clone().add(V(d, 0, 0)), DT); for (const d of [0.9, 0.7, 0.64, 0.5, 0.6]) { by(d); assert.ok(!E.off[1], d + ' m'); } by(LEDGE.arm + 0.02); assert.ok(E.off[1]);
});
