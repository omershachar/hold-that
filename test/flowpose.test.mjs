// The run along a wall, the kick off it and the swing as they are drawn (src/client/flowpose.js), and the marks of the next rope and the next kick (aimmark.js): no renderer
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FLOW, newFlow, flowMode, stepFlow, flowTrunk, flowLegs, flowTake, flowHand, flowDown } from '../src/client/flowpose.js';
import { handMarks, pushLegs } from '../src/client/aimmark.js';
import { rollNow, rollLeft } from '../src/client/rollpose.js';
import { HIP, LEG, solveArm } from '../src/client/rig.js';
import { createWorld, step, setCommand, emptyCommand, bind, pickAnchor, pushExit, wallKick, MOVES, GRAV, PLAY, PUSH_MIN, PUSH_MAX, R } from '../src/sim/index.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), DT = 1 / 60, FACE = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI); // (he looks down -z)
const body = () => ({ F: newFlow(), r: { feet: [V(-0.16, -0.76, 0.1), V(0.16, -0.62, 0.24)], vel: [V(), V()], poles: [V(0, 0, 1), V(0, 0, 1)], stepWas: [V(), V()], stride: 0 }, pos: V(), d: R, k: V(), h: V() });
// one drawn frame, as render.js makes it. wall: its normal and the body stands B.d from it
const frame = (B, mode, vel, n = null, rope = null) => { const { F, r } = B; B.pos.addScaledVector(vel, DT); const G = stepFlow(F, mode, B.pos, vel, FACE, n, rope, DT); if (!G) return null; const q = flowTrunk(F, FACE, new THREE.Quaternion()), qi = q.clone().invert(), gap = B.d + (FLOW.run.gap - B.d) * F.in; F.gap = gap; flowTake(F, r); flowLegs(F, r, qi, HIP, gap, DT);
  const ankles = [0, 1].map(i => { solveArm(HIP[i], r.feet[i], r.poles[i], LEG.thigh, LEG.shin, B.k, B.h); return B.h.clone().applyQuaternion(q); }); return { q, qi, gap, ankles }; };

test('in a run the sole of a foot that is down is on the wall, and stays on its place while he goes past, whichever side the wall is on and at any speed', () => {
  for (const nx of [1, -1]) for (const v of [6, 10, 14, 20]) for (const vy of [-4, 0, 4]) { const B = body(), n = V(nx, 0, 0), vel = V(0, vy, -v); let downs = 0, last = [null, null], steps = new Set();
    for (let i = 0; i < 90; i++) { const f = frame(B, 'run', vel, n); if (i < 40) continue; for (let k = 0; k < 2; k++) { if (!flowDown(B.F, k)) { last[k] = null; continue; } downs++; steps.add(k); const off = f.ankles[k].dot(n) + f.gap - FLOW.run.sole; assert.ok(Math.abs(off) < 0.05, `${nx} ${v} ${vy}: ${off}`); const at = f.ankles[k].clone().add(B.pos); if (last[k]) assert.ok(at.distanceTo(last[k]) < 0.05, `it slid ${at.distanceTo(last[k])} at ${v}`); last[k] = at; } }
    assert.ok(downs > 5 && steps.size === 2, 'left and right: ' + downs); }
});
test('no foot goes into the wall, and the body leans out from it', () => {
  for (const nx of [1, -1]) { const B = body(), n = V(nx, 0, 0); for (let i = 0; i < 90; i++) { const f = frame(B, 'run', V(0, 0, -13), n); if (i < 25) continue; for (const a of f.ankles) assert.ok(a.dot(n) + f.gap > FLOW.run.sole - 0.05); const up = V(0, 1, 0).applyQuaternion(f.q); assert.ok(up.dot(n) > 0.2 && up.dot(n) < 0.5 && up.z < -0.05, up.toArray().join()); } }
});
test('pulled up a wall by a rope he faces it and runs up it, a foot to each side, and between two ropes too; hung still, both feet are on it', () => {
  const row = MOVES.weight, n = V(1, 0, 0), S = { fr: {}, contact: { n }, vel: V(0, 11, 0) }, B = body(), sides = [0, 0]; let downs = 0;
  for (let i = 0; i < 90; i++) { const mode = flowMode(S, row, B.F, 1000 + i * 1000 * DT, i > 40 && i < 50 ? null : 0); assert.equal(mode, 'run'); const f = frame(B, mode, S.vel, B.F.wn); if (i < 30) continue; assert.ok(V(0, 0, 1).applyQuaternion(f.q).dot(n) < -0.7, 'he faces it'); f.ankles.forEach((a, k) => { assert.ok(a.dot(n) + f.gap > FLOW.run.sole - 0.05); sides[k] += a.z; if (flowDown(B.F, k)) downs++; }); }
  assert.ok(downs > 5 && sides[0] * sides[1] < 0, [downs, sides].join());
  S.vel.set(0, 0, 0); for (let i = 0; i < 60; i++) { const f = frame(B, flowMode(S, row, B.F, 3000 + i * 16, 0), S.vel, B.F.wn); if (i > 45) for (const a of f.ankles) assert.ok(Math.abs(a.dot(n) + f.gap - FLOW.run.sole) < 0.08); }
  assert.equal(flowMode({ ...S, vel: V(0, -9, 0) }, row, newFlow(), 9000, null), null, 'with no rope he only falls past it');
});
test('on a rope a left-hander has the other leg ahead, as a right-hander in a mirror', () => {
  for (const row of [MOVES.weight, MOVES.swing]) { const ahead = [false, true].map(lefty => { const B = body(), S = { fr: {}, contact: null, lefty, vel: V(0, 0, -10) }; let f; for (let i = 0; i < 60; i++) f = frame(B, flowMode(S, row, B.F, 1000 + i * 16, 0), S.vel, null, V(0, 1, 0)); return f.ankles[1].z - f.ankles[0].z; }); assert.ok(Math.abs(ahead[0]) > 0.05 && Math.abs(ahead[0] + ahead[1]) < 0.02, ahead.join()); }
});
test('from flight into a run, a kick, a swing and out again, neither the feet nor the trunk jump between two frames', () => {
  const B = body(), n = V(1, 0, 0), rope = V(0.35, 0.8, -0.45).normalize(); B.F.wallN = n.clone(); let was = null, feet = 0, turn = 0;
  const go = (N, mode, vel, r) => { for (let i = 0; i < N; i++) { const f = frame(B, mode, vel(i), n, r); const q = f ? f.q : FACE.clone(), a = B.r.feet.map(x => x.clone()); if (was) { feet = Math.max(feet, a[0].distanceTo(was.a[0]), a[1].distanceTo(was.a[1])); turn = Math.max(turn, q.angleTo(was.q)); } was = { a, q }; } };
  go(50, 'run', () => V(0, 0, -13)); go(30, 'kick', () => V(10, 5, -14)); go(8, null, () => V(10, 3, -14)); go(80, 'swing', i => V(0, -10 + i * 0.25, -14), rope); go(40, null, () => V(0, 2, -14));
  assert.ok(feet < 0.45 && turn < 0.3, `${feet} m, ${turn} rad in a frame`);
});
test('swinging, he hangs in line with the rope, his legs behind him going down and before him coming up', () => {
  const B = body(), rope = V(0.1, 0.85, -0.5).normalize(), ahead = V(0, 0, -1).addScaledVector(rope, rope.z).normalize(), of = f => (f.ankles[0].dot(ahead) + f.ankles[1].dot(ahead)) / 2; let f; for (let i = 0; i < 60; i++) f = frame(B, 'swing', V(0, -9, -12), null, rope);
  assert.ok(V(0, 1, 0).applyQuaternion(f.q).angleTo(rope) < 0.06); assert.ok(of(f) < -0.25, 'behind: ' + of(f)); for (let i = 0; i < 60; i++) f = frame(B, 'swing', V(0, 9, -12), null, rope); assert.ok(of(f) > 0.25, 'before: ' + of(f));
});
test('at a kick one leg is straight to the wall at once and the other knee is up, and then both are long behind him', () => {
  const B = body(), n = V(1, 0, 0), v = V(11, 6, -13), d = v.clone().normalize(); for (let i = 0; i < 50; i++) frame(B, 'run', V(0, 0, -13), n); B.F.wallN = n.clone(); let f; for (let i = 0; i < 6; i++) f = frame(B, 'kick', v); const leg = B.F.leg, len = k => f.ankles[k].clone().sub(HIP[k].clone().applyQuaternion(f.q)); assert.ok(len(leg).length() > 0.74 && len(leg).dot(n) < -0.4, len(leg).toArray().join()); assert.ok(len(1 - leg).dot(d) > 0);
  for (let i = 0; i < 18; i++) f = frame(B, 'kick', v); assert.ok(len(0).dot(d) < -0.3 && len(1).dot(d) < -0.3);
});
test('the near hand is on the wall in a run, and a hand with a weapon in it is not', () => {
  const B = body(), n = V(-1, 0, 0), out = V(); let f; for (let i = 0; i < 50; i++) f = frame(B, 'run', V(0, 0, -13), n); const k = B.F.near; assert.ok(flowHand(B.F, k, f.qi, f.gap, false, out)); assert.ok(Math.abs(out.applyQuaternion(f.q).dot(n) + f.gap - FLOW.run.hand[2]) < 1e-6); flowHand(B.F, k, f.qi, f.gap, true, out); assert.ok(out.applyQuaternion(f.q).dot(n) + f.gap > 0.19);
});
test('only a room where walls are run along has any of this', () => {
  const s = { fr: {}, run: { n: V(1, 0, 0), t: 0 } }; assert.equal(flowMode(s, MOVES.swing, newFlow(), 0, null), 'run'); for (const k of ['space', 'forest', 'lab', 'city']) assert.equal(flowMode(s, MOVES[k], newFlow(), 0, 0), null); assert.equal(flowMode({ fr: {} }, MOVES.swing, newFlow(), 0, 0), 'swing'); assert.equal(flowMode({ fr: {} }, MOVES.swing, newFlow(), 0, 5), null);
});
const X = (PLAY.street.x[0] + PLAY.street.x[1]) / 2, world = () => { const w = createWorld({ battle: 'duel', map: 'playground', crouch: true, freeHands: true, roll: true, lines: 'endless', seats: [0], seed: 7, noIntro: true, sandbox: true }); bind(w); for (let i = 0; i < 5; i++) step(w); const s = w.pilots[0].soldier; for (const o of w.soldiers) if (o !== s) { o.puppet = true; o.pos.set(100, PLAY.floor + R, 120); } return { w, s }; }, put = (s, at, v) => { s.pos.set(...at); s.vel.set(...v); s.contact = null; s.grab = false; s.crawl = null; s.absorb = null; };
test('the marks are where each free hand\'s rope goes, and one alone when both go to the same place', () => {
  for (const side of [-1, 1]) { const { w, s } = world(); put(s, [X, PLAY.floor + 16, 60], [0, 0, -14]); s.aim.set(0, 0, -1); const marks = handMarks(d => pickAnchor(s, w, 0, d), () => false, []); assert.equal(marks.length, 2); setCommand(w, 0, { ...emptyCommand(), aim: [0, 0, -1], line: side }); step(w); assert.ok(s.line.at.distanceTo(marks[side < 0 ? 0 : 1].at) < 0.5, 'the rope is at its mark'); assert.equal(handMarks(d => pickAnchor(s, w, 0, d), d => d === side, []).length, 1); }
  const { w, s } = world(); put(s, [X, PLAY.floor + 16, 60], [0, 0, -14]); s.aim.set(0.8, -0.3, -0.52).normalize(); assert.equal(handMarks(d => pickAnchor(s, w, 0, d), () => false, []).length, 1); assert.equal(handMarks(() => null, () => false, []).length, 0);
});
test('what is shown of a kick off a wall is what the kick does', () => {
  const { w, s } = world(); put(s, [PLAY.street.x[0] + R + 0.5, PLAY.floor + 16, -50], [-5, 0, -13]); for (let i = 0; i < 60 && !s.run; i++) { setCommand(w, 0, { ...emptyCommand(), aim: [0, 0, -1] }); step(w); } const d = V(1, 0.5, -0.6).normalize(), want = pushExit(s, d, pushLegs(wallKick(s), 0.6, PUSH_MIN, PUSH_MAX), s.run.n, null, V()); setCommand(w, 0, { ...emptyCommand(), aim: d.toArray(), push: { dir: d.toArray(), power: 0.6, kick: true } }); step(w); assert.ok(s.vel.distanceTo(want) < 0.4, s.vel.distanceTo(want) + ' m/s apart'); bind(createWorld({ battle: 'duel', map: 'sphere', seats: [0], seed: 1 })); assert.equal(wallKick({ run: { n: V(1, 0, 0) } }), false); assert.equal(pushLegs(false, 0.6, 7, 15), 7 + 8 * 0.6);
});
test('a roll that came by itself is let go of smoothly when he leaves it, and any other is drawn as before', () => {
  const s = { roll: { start: 100, end: 100 + GRAV.rollLand, kind: 'land', own: true }, fxRoll: 100 }; const p = rollNow({ tick: 110 }, s); assert.equal(rollLeft({ tick: 110 }, s), 1); s.roll = null; let was = 1; for (let t = 111; t < 119; t++) { assert.equal(rollNow({ tick: t }, s), p); const k = rollLeft({ tick: t }, s); assert.ok(k < was && was - k < 0.2); was = k; } for (let t = 119; t < 150; t++) assert.equal(rollNow({ tick: t }, s), -1);
  s.fxRoll = 300; assert.equal(rollNow({ tick: 300 + GRAV.rollLand / 2 }, s), 0.5); assert.equal(rollLeft({ tick: 300 + GRAV.rollLand / 2 }, s), 1);
});
