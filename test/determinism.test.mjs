// The rules compute the same bits in a browser and in Node: no engine trigonometry in src/sim, and dmath.js's versions as accurate as Math's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { mulberry, datan2, dsin, dcos, dexp, dlog, dacos, dasin, datan, dpow, qAxisAngle, qSlerp, qTurnTowards, qFromUnit } from '../src/sim/index.js';

// Math's functions whose last bit differs between engines (tools/math-agree.cjs: sin, cos, tan, pow, and the rest are not promised), `**` (which is pow),
// and the three.js calls that use them. Math.sqrt is exact by IEEE and Math.hypot agrees, so they stay; Math.atan2 agreed until Chrome 156 and Node 26. setFromUnitVectors has none of them in it, but three changed
// what it gives for two nearly opposite vectors (by r179), so the rules keep the one they began with (qFromUnit)
const FORBIDDEN = [/Math\.(sin|cos|tan|pow|exp|expm1|log|log1p|log2|log10|asin|acos|atan2?|sinh|cosh|tanh|asinh|acosh|atanh|cbrt)\s*\(/, /\*\*/, /\.(setFromAxisAngle|setFromUnitVectors|slerp|slerpQuaternions|rotateTowards|angleTo|setFromEuler|applyEuler|applyAxisAngle|makeRotationAxis|makeRotationX|makeRotationY|makeRotationZ|random|randomDirection)\s*\(/, /new THREE\.(Euler|Spherical|Cylindrical)\b/];
// setup-only code allowed to use them, file: the reason. None: a world's stars are built in the page and in Node alike, so setup must agree too
const ALLOWED = {};
const SIM = new URL('../src/sim/', import.meta.url);

test('no rule in src/sim calls engine trigonometry, pow or three.js rotations built on them, so the page and Node step a world to the same bits', () => {
  for (const f of readdirSync(SIM, { recursive: true }).filter(f => f.endsWith('.js') && f !== 'dmath.js' && !ALLOWED[f])) {
    readFileSync(new URL(f, SIM), 'utf8').split('\n').forEach((line, i) => { for (const re of FORBIDDEN) assert.ok(!re.test(line), `${f}:${i + 1} uses ${line.match(re)?.[0]}; use dmath.js's version`); });
  }
});

test('dmath.js itself uses only + - * / and Math.sqrt, and the exact abs, min and round', () => {
  const src = readFileSync(new URL('dmath.js', SIM), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.deepEqual([...new Set(src.match(/Math\.\w+/g))].sort(), ['Math.PI', 'Math.abs', 'Math.min', 'Math.round', 'Math.sqrt']);
});

const ulps = (a, b) => Math.abs(a - b) / Math.max(Math.abs(b) * Number.EPSILON, Number.MIN_VALUE);
test('dsin, dcos, dexp, dlog, dpow and the inverse ones agree with Math to within two units in the last place', () => {
  for (let i = 0; i < 20000; i++) { const x = (i / 20000 - 0.5) * 2000; assert.ok(Math.abs(dsin(x) - Math.sin(x)) <= 2.3e-16 && Math.abs(dcos(x) - Math.cos(x)) <= 2.3e-16, `${x}`); }
  assert.equal(dsin(0), 0); assert.equal(dcos(0), 1); assert.equal(dexp(0), 1); assert.equal(dlog(1), 0);
  for (let i = 0; i < 20000; i++) { const x = (i / 20000 - 0.5) * 80; assert.ok(ulps(dexp(x), Math.exp(x)) <= 2, `exp ${x}`); }
  for (let i = 1; i <= 20000; i++) { const x = i / 20000 * 3, y = i * 2.3283064365386963e-10; assert.ok(ulps(dlog(x), Math.log(x)) <= 2 && ulps(dlog(y), Math.log(y)) <= 2, `log ${x} ${y}`); }
  for (let i = -1000; i <= 1000; i++) { const x = i / 1000; assert.ok(Math.abs(dacos(x) - Math.acos(x)) <= 5e-16 && Math.abs(dasin(x) - Math.asin(x)) <= 5e-16 && Math.abs(datan(x * 9) - Math.atan(x * 9)) <= 5e-16, `${x}`); }
  const r = mulberry(7); for (let i = 0; i < 50000; i++) { const y = (r() - 0.5) * 20, x = (r() - 0.5) * (i % 2 ? 20 : 0.01); assert.ok(ulps(datan2(y, x), Math.atan2(y, x)) <= 2, `atan2 ${y} ${x}`); }
  for (const y of [0, -0, 1, -1]) for (const x of [0, -0, 1, -1]) assert.ok(Object.is(datan2(y, x), Math.atan2(y, x)), `atan2 ${y} ${x}`);
  assert.equal(dpow(1.7, 2), 1.7 * 1.7); assert.ok(ulps(dpow(2.5, 0.37), Math.pow(2.5, 0.37)) <= 4); assert.equal(dpow(2, -3), 0.125);
});

// three r170's slerp and rotateTowards, written out (three.js, MIT, (c) 2010-2024 three.js authors): the rules began with these, and three has had another slerp since r181
// (an arc cosine, and a straight blend when the two are near) that differs from this one in the last digits in about a third of cases
const slerp170 = (q, qb, t) => {
  if (t === 0) return q; if (t === 1) return q.copy(qb);
  const x = q.x, y = q.y, z = q.z, w = q.w; let c = w * qb.w + x * qb.x + y * qb.y + z * qb.z;
  if (c < 0) { q.set(-qb.x, -qb.y, -qb.z, -qb.w); c = -c; } else q.copy(qb);
  if (c >= 1) return q.set(x, y, z, w);
  const sq = 1 - c * c; if (sq <= Number.EPSILON) { const s = 1 - t; return q.set(s * x + t * q.x, s * y + t * q.y, s * z + t * q.z, s * w + t * q.w).normalize(); }
  const sh = Math.sqrt(sq), h = Math.atan2(sh, c), ra = Math.sin((1 - t) * h) / sh, rb = Math.sin(t * h) / sh;
  return q.set(x * ra + q.x * rb, y * ra + q.y * rb, z * ra + q.z * rb, w * ra + q.w * rb);
};
const turn170 = (q, qb, step) => { const a = 2 * Math.acos(Math.abs(Math.max(-1, Math.min(1, q.dot(qb))))); return a === 0 ? q : slerp170(q, qb, Math.min(1, step / a)); };
test('qAxisAngle gives three.js setFromAxisAngle, and qSlerp and qTurnTowards the slerp and rotateTowards three had when the rules were written, to within 1e-15', () => {
  const near = (a, b) => assert.ok(Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) + Math.abs(a.w - b.w) < 1e-15, `${a.toArray()} ${b.toArray()}`);
  const ax = new THREE.Vector3(1, 2, -3).normalize(), Q = () => new THREE.Quaternion();
  for (const ang of [0, 0.01, 1, 3, -2, Math.PI]) near(qAxisAngle(Q(), ax, ang), Q().setFromAxisAngle(ax, ang));
  const a = Q().setFromAxisAngle(ax, 0.7), b = Q().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -2.1);
  for (const t of [0, 0.13, 0.5, 1]) near(qSlerp(a.clone(), b, t), slerp170(a.clone(), b, t));
  near(qSlerp(a.clone(), Q(), 0.3), slerp170(a.clone(), Q(), 0.3)); near(qTurnTowards(a.clone(), b, 0.2), turn170(a.clone(), b, 0.2)); near(qTurnTowards(a.clone(), b, 9), b);
});

test('qFromUnit gives what three r170 gave for any two directions, to the bit, also where a newer three gives something else: two directions nearly opposite', () => {
  const Q = () => new THREE.Quaternion(), V = (x, y, z) => new THREE.Vector3(x, y, z).normalize(), same = (a, b, why) => assert.deepEqual(a.toArray(), b.toArray(), why);
  // r170's, written out: the quaternion (a x b, 1 + a.b) made unit, and for 1 + a.b under Number.EPSILON a half turn about something square to a
  const from170 = (a, b) => { const r = a.dot(b) + 1; return r < Number.EPSILON ? (Math.abs(a.x) > Math.abs(a.z) ? Q().set(-a.y, a.x, 0, 0) : Q().set(0, -a.z, a.y, 0)).normalize() : Q().set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x, r).normalize(); };
  let s = 7; const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296 * 2 - 1;
  // away from opposite, three's own is still the same
  for (let i = 0; i < 2000; i++) { const a = V(r(), r(), r()), b = V(r(), r(), r()); if (a.dot(b) < -0.99) continue; same(qFromUnit(Q(), a, b), Q().setFromUnitVectors(a, b), 'any two'); same(qFromUnit(Q(), a, b), from170(a, b), 'any two, written out'); }
  // nearly opposite, the band between the old line and the new: the turn still takes a on to b, as r170's did
  let band = 0; for (let i = 0; i < 2000; i++) { const a = V(r(), r(), r()), b = a.clone().negate().addScaledVector(V(r(), r(), r()), 5e-5 * (i % 20 + 1) / 20).normalize(), d = a.dot(b) + 1; if (!(d >= Number.EPSILON && d < 1e-8)) continue; band++;
    const q = qFromUnit(Q(), a, b); same(q, from170(a, b), 'nearly opposite'); assert.ok(a.clone().applyQuaternion(q).distanceTo(b) < 1e-6, 'it turns a on to b'); }
  assert.ok(band > 500, `the band was tried (${band})`);
  // exactly opposite: a half turn about an axis square to a
  for (const a of [V(0, 0, 1), V(1, 0, 0), V(0.3, -0.8, 0.2)]) { const q = qFromUnit(Q(), a, a.clone().negate()); same(q, from170(a, a.clone().negate()), 'opposite'); assert.equal(q.w, 0); assert.ok(a.clone().applyQuaternion(q).distanceTo(a.clone().negate()) < 1e-12); }
});
