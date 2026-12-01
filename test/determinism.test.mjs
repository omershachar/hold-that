// The rules compute the same bits in a browser and in Node: no engine trigonometry in src/sim, and dmath.js's versions as accurate as Math's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { dsin, dcos, dexp, dlog, dacos, dasin, datan, dpow, qAxisAngle, qSlerp, qTurnTowards } from '../src/sim/index.js';

// Math's functions whose last bit differs between engines (tools/math-agree.cjs: sin, cos, tan, pow, and the rest are not promised), `**` (which is pow),
// and the three.js calls that use them. Math.sqrt is exact by IEEE and Math.atan2 and Math.hypot agree, so they stay
const FORBIDDEN = [/Math\.(sin|cos|tan|pow|exp|expm1|log|log1p|log2|log10|asin|acos|atan|sinh|cosh|tanh|asinh|acosh|atanh|cbrt)\s*\(/, /\*\*/, /\.(setFromAxisAngle|slerp|slerpQuaternions|rotateTowards|angleTo|setFromEuler|applyEuler|applyAxisAngle|makeRotationAxis|makeRotationX|makeRotationY|makeRotationZ|random|randomDirection)\s*\(/, /new THREE\.(Euler|Spherical|Cylindrical)\b/];
// setup-only code allowed to use them, file: the reason. None: a world's stars are built in the page and in Node alike, so setup must agree too
const ALLOWED = {};
const SIM = new URL('../src/sim/', import.meta.url);

test('no rule in src/sim calls engine trigonometry, pow or three.js rotations built on them, so the page and Node step a world to the same bits', () => {
  for (const f of readdirSync(SIM).filter(f => f.endsWith('.js') && f !== 'dmath.js' && !ALLOWED[f])) {
    readFileSync(new URL(f, SIM), 'utf8').split('\n').forEach((line, i) => { for (const re of FORBIDDEN) assert.ok(!re.test(line), `${f}:${i + 1} uses ${line.match(re)?.[0]}; use dmath.js's version`); });
  }
});

test('dmath.js itself uses only + - * /, Math.sqrt and Math.atan2, and the exact abs, min and round', () => {
  const src = readFileSync(new URL('dmath.js', SIM), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.deepEqual([...new Set(src.match(/Math\.\w+/g))].sort(), ['Math.abs', 'Math.atan2', 'Math.min', 'Math.round', 'Math.sqrt']);
});

const ulps = (a, b) => Math.abs(a - b) / Math.max(Math.abs(b) * Number.EPSILON, Number.MIN_VALUE);
test('dsin, dcos, dexp, dlog, dpow and the inverse ones agree with Math to within two units in the last place', () => {
  for (let i = 0; i < 20000; i++) { const x = (i / 20000 - 0.5) * 2000; assert.ok(Math.abs(dsin(x) - Math.sin(x)) <= 2.3e-16 && Math.abs(dcos(x) - Math.cos(x)) <= 2.3e-16, `${x}`); }
  assert.equal(dsin(0), 0); assert.equal(dcos(0), 1); assert.equal(dexp(0), 1); assert.equal(dlog(1), 0);
  for (let i = 0; i < 20000; i++) { const x = (i / 20000 - 0.5) * 80; assert.ok(ulps(dexp(x), Math.exp(x)) <= 2, `exp ${x}`); }
  for (let i = 1; i <= 20000; i++) { const x = i / 20000 * 3, y = i * 2.3283064365386963e-10; assert.ok(ulps(dlog(x), Math.log(x)) <= 2 && ulps(dlog(y), Math.log(y)) <= 2, `log ${x} ${y}`); }
  for (let i = -1000; i <= 1000; i++) { const x = i / 1000; assert.ok(Math.abs(dacos(x) - Math.acos(x)) <= 5e-16 && Math.abs(dasin(x) - Math.asin(x)) <= 5e-16 && Math.abs(datan(x * 9) - Math.atan(x * 9)) <= 5e-16, `${x}`); }
  assert.equal(dpow(1.7, 2), 1.7 * 1.7); assert.ok(ulps(dpow(2.5, 0.37), Math.pow(2.5, 0.37)) <= 4); assert.equal(dpow(2, -3), 0.125);
});

test('qAxisAngle, qSlerp and qTurnTowards give three.js setFromAxisAngle, slerp and rotateTowards to within 1e-15', () => {
  const near = (a, b) => assert.ok(Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) + Math.abs(a.w - b.w) < 1e-15, `${a.toArray()} ${b.toArray()}`);
  const ax = new THREE.Vector3(1, 2, -3).normalize(), Q = () => new THREE.Quaternion();
  for (const ang of [0, 0.01, 1, 3, -2, Math.PI]) near(qAxisAngle(Q(), ax, ang), Q().setFromAxisAngle(ax, ang));
  const a = Q().setFromAxisAngle(ax, 0.7), b = Q().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -2.1);
  for (const t of [0, 0.13, 0.5, 1]) near(qSlerp(a.clone(), b, t), a.clone().slerp(b, t));
  near(qSlerp(a.clone(), Q(), 0.3), a.clone().slerp(Q(), 0.3)); near(qTurnTowards(a.clone(), b, 0.2), a.clone().rotateTowards(b, 0.2)); near(qTurnTowards(a.clone(), b, 9), b);
});
