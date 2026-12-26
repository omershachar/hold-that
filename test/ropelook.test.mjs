// The rope as it is drawn (src/client/ropelook.js): straight when taut, hanging when slack, its ends where they belong, gone in its time
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROPE, TAIL, newRope, startRope, stepRope, letGo, stepFree, newTail, stepTail, hangLean, LIE, HEAD, ropeArm, inFist, clearHead, handBends } from '../src/client/ropelook.js';

const DT = 1 / 60, N = ROPE.n, at = (r, i) => [r.p[i * 3], r.p[i * 3 + 1], r.p[i * 3 + 2]], sound = r => r.p.every(Number.isFinite);
const off = (r, a, b) => { const d = b.map((v, k) => v - a[k]), l = Math.hypot(...d); let most = 0; for (let i = 0; i < N; i++) { const v = at(r, i).map((x, k) => x - a[k]), u = v.reduce((s, x, k) => s + x * d[k] / l, 0); most = Math.max(most, Math.hypot(...v.map((x, k) => x - d[k] / l * u))); } return most; };

test('a taut rope is straight within a few centimetres once it has settled, also with the hand flying at 25 m/s', () => {
  const r = startRope(newRope(), [0, 0, 0], [0, 30, -20]); let h; for (let i = 0; i < 60; i++) { h = [0, 0, -25 * DT * i]; stepRope(r, DT, h, [0, 30, -20], 0, 14); }
  assert.ok(off(r, h, [0, 30, -20]) < 0.03, String(off(r, h, [0, 30, -20])));
});
test('a thrown rope reaches what it caught in a fifth of a second at most, with a wave behind its end, and shivers as it goes tight', () => {
  const r = startRope(newRope(), [0, 0, 0], [0, 0, -40]); let wave = 0; for (let t = DT; t < r.T; t += DT) { stepRope(r, DT, [0, 0, 0], [0, 0, -40]); wave = Math.max(wave, off(r, [0, 0, 0], [0, 0, -40])); if (t < r.T / 2) assert.ok(at(r, N - 1)[2] > -39); assert.deepEqual(at(r, 0), [0, 0, 0]); }
  assert.ok(r.T >= ROPE.flyMin && r.T <= ROPE.flyMax); assert.ok(wave > 0.3, String(wave));
  stepRope(r, DT, [0, 0, 0], [0, 0, -40]); assert.deepEqual(at(r, N - 1), [0, 0, -40]); assert.ok(off(r, [0, 0, 0], [0, 0, -40]) > 0.05);
});
test('a slack rope hangs below its ends under gravity', () => {
  const r = startRope(newRope(), [0, 0, 0], [20, 0, 0], false); for (let i = 0; i < 180; i++) stepRope(r, DT, [0, 0, 0], [20, 0, 0], 3, 14);
  const low = Math.min(...Array.from({ length: N }, (_, i) => at(r, i)[1])); assert.ok(low < -2 && low > -8, String(low));
});
test('a slack rope with no gravity floats in a curve and does not sag', () => {
  const r = startRope(newRope(), [0, 0, 0], [20, 0, 0], false); for (let i = 0; i < 180; i++) stepRope(r, DT, [0, 0, 0], [20, 0, 0], 3, 0);
  const o = off(r, [0, 0, 0], [20, 0, 0]), low = Math.min(...Array.from({ length: N }, (_, i) => at(r, i)[1])); assert.ok(o > 0.3, 'it curves: ' + o); assert.ok(low > -1.5, 'it does not hang: ' + low);
});
test('both ends are exactly where they belong on every frame, taut or slack, and through a bend', () => {
  const r = startRope(newRope(), [0, 0, 0], [5, 20, 0]); for (let i = 0; i < 200; i++) { const h = [Math.sin(i / 9) * 6, -i / 40, i / 11], e = i < 100 ? [5, 20, 0] : [2, 9, 3]; stepRope(r, DT, h, e, i % 60 > 30 ? 2 : 0, 14); if (i > 20) { assert.deepEqual(at(r, 0), h); assert.deepEqual(at(r, N - 1), e); } }
});
test('let go, a rope falls under gravity from where it caught, springs back, and is gone in its time', () => {
  const r = startRope(newRope(), [0, 0, 0], [0, 20, -20], false); letGo(r, [[0, 0, 0], [0, 20, -20]], [0, 0, -10], 14, () => 0.3); let n = 0; while (stepFree(r, DT)) { n++; assert.ok(sound(r)); if (n === 40) { assert.ok(at(r, 0)[1] < -1, 'the end has dropped'); assert.deepEqual(at(r, N - 1), [0, 20, -20]); } assert.ok(n < 200); }
  assert.ok(Math.abs(n * DT - ROPE.gone) < 0.05); assert.equal(stepFree(r, DT), false); assert.equal(r.mode, 'off');
});
test('let go with no gravity, a rope drifts and does not fall', () => {
  const r = startRope(newRope(), [0, 0, 0], [0, 0, -20], false); letGo(r, [[0, 0, 0], [0, 0, -20]], [0, 0, 0], 0, () => 0.3); for (let i = 0; i < 50; i++) stepFree(r, DT);
  const mean = Array.from({ length: N }, (_, i) => at(r, i)[1]).reduce((a, b) => a + b) / N; assert.ok(Math.abs(mean) < 1.5, String(mean)); assert.ok(off(r, [0, 0, 0], [0, 0, -20]) > 0.3);
});
test('a rope let go round a corner starts from every bend it had', () => {
  const r = startRope(newRope(), [0, 0, 0], [10, 0, 0], false); letGo(r, [[0, 0, 0], [10, 0, 0], [10, 10, 0]], [0, 0, 0], 14, () => 0.3); assert.ok(Math.abs(r.len - 20) < 1e-9); assert.deepEqual(at(r, N - 1), [10, 10, 0]); assert.ok(Array.from({ length: N }, (_, i) => at(r, i)).every(p => p[0] > 9.99 || p[1] < 0.01));
});
test('a rope of no length, a frame of half a second and one of none give no broken number', () => {
  for (const g of [0, 14]) for (const e of [[0, 0, 0], [0, 12, 0]]) for (const thrown of [true, false]) { const r = startRope(newRope(), [0, 0, 0], e, thrown); for (const dt of [0, 0.5, DT, 0.5, 0]) for (const spare of [0, 4]) { stepRope(r, dt, [0, 0, 0], e, spare, g); assert.ok(sound(r)); } letGo(r, [[0, 0, 0], e], [30, 0, 0], g); for (const dt of [0, 0.5, DT]) { stepFree(r, dt); assert.ok(sound(r)); } }
});
test('the tail hangs a hand\'s length under the fist, and with no gravity goes on along the rope', () => {
  const S = newTail(); for (let i = 0; i < 30; i++) { stepTail(S, DT, [0, 0, 0], [0.6, 0.8, 0], 14); assert.ok(S.p[1] < 0, 'it never stands up out of the fist, from its first frame'); }
  const T = newTail(); for (let i = 0; i < 120; i++) stepTail(T, DT, [i * 0.01, 0, 0], [0.6, 0.8, 0], 14); assert.ok(Math.abs(Math.hypot(T.p[0] - 1.19, T.p[1], T.p[2]) - TAIL.len) < 1e-6); assert.ok(T.p[1] < -0.9 * TAIL.len);
  const F = newTail(); for (let i = 0; i < 240; i++) stepTail(F, DT, [0, 0, 0], [0, 0, -1], 0); assert.ok(F.p[2] > 0.95 * TAIL.len);
});
test('a body on a rope hangs along it, and one that has flown over its anchor is not turned upside down', () => {
  const up = { x: 0, y: 1, z: 0 }, o = { x: 0, y: 0, z: 0 }; hangLean(o, { x: 0, y: Math.SQRT1_2, z: -Math.SQRT1_2 }, up, 14); assert.ok(o.z < -0.6 && Math.abs(o.x) < 1e-9 && Math.abs(o.y) < 1e-9);
  hangLean(o, { x: 0, y: -0.9, z: -Math.sqrt(0.19) }, up, 14); assert.ok(Math.hypot(o.x, o.y, o.z) < 1e-9); hangLean(o, { x: 0, y: 1, z: 0 }, up, 14); assert.ok(Math.hypot(o.x, o.y, o.z) < 1e-9);
});
test('with a weapon out the empty hand holds the rope, whichever it was thrown as, and a second one goes round the other wrist', () => {
  const R = { side: 1 }, L = { side: -1 };
  for (const l of [R, L]) { assert.equal(ropeArm(l, null, 0), l.side); for (const free of [1, -1]) { assert.equal(ropeArm(l, null, free), free); assert.ok(inFist(ropeArm(l, null, free), free)); } }
  for (const free of [1, -1]) { const own = free > 0 ? R : L, other = free > 0 ? L : R; assert.equal(ropeArm(own, other, free), free); assert.equal(ropeArm(other, own, free), -free); assert.ok(!inFist(ropeArm(other, own, free), free)); }
  assert.equal(ropeArm(R, L, 0), 1); assert.equal(ropeArm(L, R, 0), -1); assert.ok(inFist(1, 0) && inFist(-1, 0));
});
test('a hand held up along its rope goes round the head, before the face or past his own ear, and is left alone away from it', () => {
  const d = T => Math.hypot(T.x, T.y - HEAD.y, T.z); for (const side of [1, -1]) for (const back of [true, false]) { const T = clearHead({ x: -0.05 * side, y: 0.8, z: back ? -0.1 : 0.05 }, side, back); assert.ok(d(T) >= HEAD.r - 1e-9); if (back) assert.ok(T.x * side > 0); else assert.ok(T.z > 0); }
  assert.deepEqual(clearHead({ x: 0.3, y: 1, z: 0.2 }, 1, false), { x: 0.3, y: 1, z: 0.2 });
});
test('a rope let go beside a wall and over a street stays out of both, and lies still in the street', () => {
  const near = (x, y, z, n) => { n[2] = 0; if (x < y) { n[0] = 1; n[1] = 0; return x; } n[0] = 0; n[1] = 1; return y; }; // a wall at x = 0, a street at y = 0
  const r = startRope(newRope(), [3, 1, 0], [0, 5, -6], false); letGo(r, [[3, 1, 0], [0, 5, -6]], [-12, 0, 4], 14, () => 0.3); let low = 9, in_ = 9, before; for (let i = 0; i < 60; i++) { stepFree(r, DT, near); assert.ok(sound(r)); if (i === 58) before = at(r, 0); for (let k = 0; k < N - 1; k++) { in_ = Math.min(in_, at(r, k)[0]); low = Math.min(low, at(r, k)[1]); } }
  assert.ok(in_ > -0.15 && low > -0.15, in_ + ' ' + low); assert.ok(at(r, 0)[1] < 0.2, 'its end is down in the street: ' + at(r, 0)); assert.ok(Math.hypot(...at(r, 0).map((x, k) => x - before[k])) < 0.03, 'and lies there');
});
test('a falling rope asks for one point in three a frame, and one far from everything falls as it did', () => {
  let n = 0; const a = startRope(newRope(), [0, 0, 0], [0, 20, -20], false), b = startRope(newRope(), [0, 0, 0], [0, 20, -20], false), P = [[0, 0, 0], [0, 20, -20]]; letGo(a, P, [0, 0, -10], 14, () => 0.3); letGo(b, P, [0, 0, -10], 14, () => 0.3);
  for (let i = 0; i < 30; i++) { stepFree(a, DT); stepFree(b, DT, () => { n++; return 50; }); } assert.deepEqual(a.p, b.p); assert.equal(n, 30 * N / LIE.every);
});
// the sharpest corner between two neighbouring pieces of the cord, in degrees
const corner = r => { let most = 0; for (let i = 1; i < N - 1; i++) { const a = at(r, i).map((x, k) => x - at(r, i - 1)[k]), b = at(r, i + 1).map((x, k) => x - at(r, i)[k]), c = a.reduce((s, x, k) => s + x * b[k], 0) / Math.max(Math.hypot(...a) * Math.hypot(...b), 1e-12); most = Math.max(most, Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI); } return most; };
test('a bend that gives twelve metres of spare rope over three metres of way makes no zigzag, coming or going', () => {
  const r = startRope(newRope(), [0, 0, 0], [6, 20, 18], false), B = [0.72, 2.4, -4.18], top = [[6, 20, 18]]; let h, worst = 0; // (the bend goes, as a real one does, when the hand has come in line with it)
  const go = (n, end, spare, past) => { for (let i = 0; i < n; i++) { h = [h ? h[0] : 0, 0, (h ? h[2] : 0) - 0.15]; stepRope(r, DT, h, end, spare, 14, past); assert.ok(sound(r)); worst = Math.max(worst, corner(r)); } };
  go(20, [6, 20, 18], 0, []); go(12, B, 11.75, top); go(4, B, 0.9, top); go(12, B, 0, top); assert.ok(off(r, h, B) < 0.05, 'straight again: ' + off(r, h, B)); go(20, [6, 20, 18], 0, []); assert.ok(worst < 40, worst + ' degrees'); assert.ok(off(r, h, [6, 20, 18]) < 0.05);
});
test('a bend that comes to a rope does not make it jump: a frame later it is still about where it was, and soon on its new way', () => {
  const A = [0, 20, -20], r = startRope(newRope(), [0, 0, 0], A, false); for (let i = 0; i < 90; i++) stepRope(r, DT, [0, 0, 0], A, 3, 14, []); const was = Array.from({ length: N }, (_, i) => at(r, i)), B = was[8]; stepRope(r, DT, [0, 0, 0], B, 0, 14, [A]);
  const gap = p => Math.min(...was.slice(1).map((b, i) => { const a = was[i], d = b.map((x, k) => x - a[k]), u = Math.max(0, Math.min(1, d.reduce((s, x, k) => s + x * (p[k] - a[k]), 0) / d.reduce((s, x) => s + x * x, 0))); return Math.hypot(...p.map((x, k) => x - a[k] - d[k] * u)); }));
  const far = Math.max(...Array.from({ length: N }, (_, i) => gap(at(r, i)))); assert.ok(far < 0.15, 'moved ' + far); for (let i = 0; i < 15; i++) stepRope(r, DT, [0, 0, 0], B, 0, 14, [A]); assert.ok(off(r, [0, 0, 0], B) < 0.03, 'straight on its new way: ' + off(r, [0, 0, 0], B));
});
test('the rope is bent round a ledge for the hand that holds it, and not at all where the hand sees what it holds', () => {
  const V = (x, y, z) => ({ x, y, z }), ledge = [{ min: V(0, 0, -10), max: V(4, 1, 10) }], q = [3, 9, 0]; assert.deepEqual(handBends([-1, 5, 0], q, ledge), []);
  const b = handBends([-1, -3, 2], q, ledge); assert.equal(b.length, 1); assert.ok(Math.abs(b[0][0] + 0.02) < 1e-9 && b[0][1] >= 1 && b[0][2] > 0 && b[0][2] < 2, String(b)); assert.equal(handBends([2, -3, 0], [2, 9, 0], ledge), null, 'in by one face and out by the opposite one: no way round is nearest');
});
