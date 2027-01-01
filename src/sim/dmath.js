/* Maths the same to the last bit in every JavaScript engine. Math.sin, cos, pow (and so `**`) are not: Chrome 141 and Node 22 differ in the last bit for some inputs
   (tools/math-agree.cjs), and a world stepped in the page then parts from the same world stepped on a server or in a replay. Nor are three.js's setFromAxisAngle,
   slerp and rotateTowards, which call them. Nor is Math.atan2 any more (Node 26 and Chrome 156 differ). Everything here uses only + - * /, Math.round and Math.sqrt (IEEE makes sqrt exact):
   the argument brought into a small range and fdlibm's polynomials. Each is within a unit or two in the last place of Math's. The rules use these and never Math's
   (test/determinism.test.mjs holds all of src/sim to it) */

// sin and cos: the argument brought into [-pi/4, pi/4] (pi/2 in two parts, so the reduction loses nothing for |x| up to about 1e6)
const PIO2_HI = 1.57079632673412561417, PIO2_LO = 6.07710050650619224932e-11, S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03, S3 = -1.98412698298579493134e-04,
  S4 = 2.75573137070700676789e-06, S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10, C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03,
  C3 = 2.48015872894767294178e-05, C4 = -2.75573143513906633035e-07, C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;
const ksin = x => { const z = x * x; return x + z * x * (S1 + z * (S2 + z * (S3 + z * (S4 + z * (S5 + z * S6))))); };
const kcos = x => { const z = x * x, hz = 0.5 * z, w = 1 - hz; return w + (((1 - w) - hz) + z * z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))))); };
export const dsin = x => { const k = Math.round(x / (PIO2_HI + PIO2_LO)), r = (x - k * PIO2_HI) - k * PIO2_LO, n = ((k % 4) + 4) % 4; return n === 0 ? ksin(r) : n === 1 ? kcos(r) : n === 2 ? -ksin(r) : -kcos(r); };
export const dcos = x => { const k = Math.round(x / (PIO2_HI + PIO2_LO)), r = (x - k * PIO2_HI) - k * PIO2_LO, n = ((k % 4) + 4) % 4; return n === 0 ? kcos(r) : n === 1 ? -ksin(r) : n === 2 ? -kcos(r) : ksin(r); };

// 2 to an integer power, by doubling or halving, each step exact
const pow2 = k => { let p = 1; if (k > 0) for (let i = 0; i < k; i++) p *= 2; else for (let i = 0; i > k; i--) p *= 0.5; return p; };

// e to the x: x = k ln2 + r with |r| <= ln2/2 (ln2 in two parts, the first with trailing zeros so k * LN2_HI is exact), fdlibm's rational approximation, then times 2^k
const LN2_HI = 6.93147180369123816490e-01, LN2_LO = 1.90821492927058770002e-10, INV_LN2 = 1.44269504088896338700,
  P1 = 1.66666666666666019037e-01, P2 = -2.77777777770155933842e-03, P3 = 6.61375632143793436117e-05, P4 = -1.65339022054652515390e-06, P5 = 4.13813679705723846039e-08;
export const dexp = x => {
  if (x !== x) return x; if (x > 709.78) return Infinity; if (x < -745.2) return 0;
  const k = Math.round(x * INV_LN2), hi = x - k * LN2_HI, lo = k * LN2_LO, r = hi - lo, t = r * r, c = r - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  const y = 1 - ((lo - (r * c) / (2 - c)) - hi);
  return k > 1000 ? y * pow2(k - 1000) * pow2(1000) : k < -1000 ? y * pow2(k + 1000) * pow2(-1000) : y * pow2(k);
};

// the natural log of x > 0: x = m 2^k with m in [sqrt(1/2), sqrt(2)), found by exact doubling and halving, then fdlibm's series in s = (m - 1) / (m + 1)
const LG1 = 6.666666666666735130e-01, LG2 = 3.999999999940941908e-01, LG3 = 2.857142874366239149e-01, LG4 = 2.222219843214978396e-01, LG5 = 1.818357216161805012e-01,
  LG6 = 1.531383769920937332e-01, LG7 = 1.479819860511658591e-01, SQRT2 = 1.41421356237309504880, SQRT1_2 = 0.70710678118654752440;
export const dlog = x => {
  if (!(x > 0)) return x === 0 ? -Infinity : NaN; if (x === Infinity) return x;
  let m = x, k = 0; while (m >= SQRT2) { m *= 0.5; k++; } while (m < SQRT1_2) { m *= 2; k--; }
  const f = m - 1, s = f / (2 + f), z = s * s, w = z * z, R = z * (LG1 + w * (LG3 + w * (LG5 + w * LG7))) + w * (LG2 + w * (LG4 + w * LG6)), hfsq = 0.5 * f * f;
  return k * LN2_HI - ((hfsq - (s * (hfsq + R) + k * LN2_LO)) - f);
};

// a square, which is what `x ** 2` was
export const sq = x => x * x;
// base to a power; an integer power is plain multiplication, and any other is exp(p log base)
// (tidy: keep dpow: the whole set stays, so that no rule reaches for Math.pow)
export const dpow = (b, p) => { if (p === 2) return b * b; if (Number.isInteger(p) && Math.abs(p) <= 64) { let r = 1, n = Math.abs(p); for (let x = b; n; n >>= 1, x *= x) if (n & 1) r *= x; return p < 0 ? 1 / r : r; } return b === 0 ? (p > 0 ? 0 : Infinity) : dexp(p * dlog(b)); };

// the arc tangent of y / x in all four quarters: fdlibm's atan and atan2 written out, which is what Math.atan2 was in every engine when the rules began with it, so old recordings play on
const AT_HI = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00], AT_LO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17],
  AT = [3.33333333333329318027e-01, -1.99999999998764832476e-01, 1.42857142725034663711e-01, -1.11111104054623557880e-01, 9.09088713343650656196e-02, -7.69187620504482999495e-02, 6.66107313738753120669e-02, -5.83357013379057348645e-02, 4.97687799461593236017e-02, -3.65315727442169155270e-02, 1.62858201153657823623e-02], PI_LO = 1.2246467991473531772e-16;
// of x >= 0
const katan = x => {
  let k = -1; if (x < 0.4375) { if (x < 7.450580596923828e-9) return x; } else if (x < 0.6875) { k = 0; x = (2 * x - 1) / (2 + x); } else if (x < 1.1875) { k = 1; x = (x - 1) / (x + 1); } else if (x < 2.4375) { k = 2; x = (x - 1.5) / (1 + 1.5 * x); } else { k = 3; x = -1 / x; }
  const z = x * x, w = z * z, a = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10]))))), b = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9])))); return k < 0 ? x - x * (a + b) : AT_HI[k] - ((x * (a + b) - AT_LO[k]) - x); };
export const datan2 = (y, x) => {
  const back = x < 0 || x === 0 && 1 / x < 0, neg = y < 0 || y === 0 && 1 / y < 0; if (y === 0) return back ? neg ? -Math.PI : Math.PI : y; if (x === 0) return neg ? -Math.PI / 2 : Math.PI / 2;
  const z = katan(Math.abs(y / x)); return back ? neg ? (z - PI_LO) - Math.PI : Math.PI - (z - PI_LO) : neg ? -z : z; };
// the inverse ones, from atan2 and sqrt; (1 - x)(1 + x) keeps the precision of 1 - x * x near 1
// (tidy: keep datan: the whole set stays)
export const datan = x => datan2(x, 1);
export const dacos = x => datan2(Math.sqrt((1 - x) * (1 + x)), x);
// (tidy: keep dasin: the whole set stays)
export const dasin = x => datan2(x, Math.sqrt((1 - x) * (1 + x)));

/* three.js's quaternion helpers with these inside, line for line the same otherwise */
// q.setFromAxisAngle(axis, angle); the axis is a unit vector
export function qAxisAngle(q, axis, angle) { const h = angle / 2, s = dsin(h); return q.set(axis.x * s, axis.y * s, axis.z * s, dcos(h)); }
// q.slerp(qb, t)
export function qSlerp(q, qb, t) {
  if (t === 0) return q; if (t === 1) return q.copy(qb);
  const x = q.x, y = q.y, z = q.z, w = q.w; let ch = w * qb.w + x * qb.x + y * qb.y + z * qb.z, bx = qb.x, by = qb.y, bz = qb.z, bw = qb.w;
  if (ch < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; ch = -ch; }
  if (ch >= 1) return q;
  const sq = 1 - ch * ch;
  if (sq <= Number.EPSILON) { const s = 1 - t; return q.set(s * x + t * bx, s * y + t * by, s * z + t * bz, s * w + t * bw).normalize(); }
  const sh = Math.sqrt(sq), ht = datan2(sh, ch), ra = dsin((1 - t) * ht) / sh, rb = dsin(t * ht) / sh;
  return q.set(x * ra + bx * rb, y * ra + by * rb, z * ra + bz * rb, w * ra + bw * rb);
}
// q.setFromUnitVectors(a, b), as three r170 had it. It has no trigonometry in it, but three has since moved the line under which two opposite vectors get a turn of their own making
// (1 + a.b under Number.EPSILON, now under 1e-8), so between the two lines the new one gives another quaternion, and a recording that passes there would part from its hashes
export function qFromUnit(q, a, b) {
  const r = a.x * b.x + a.y * b.y + a.z * b.z + 1;
  if (r < Number.EPSILON) return (Math.abs(a.x) > Math.abs(a.z) ? q.set(-a.y, a.x, 0, 0) : q.set(0, -a.z, a.y, 0)).normalize();
  return q.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x, r).normalize();
}
// q.rotateTowards(qb, step): turn q at most `step` radians towards qb
export function qTurnTowards(q, qb, step) { const d = q.x * qb.x + q.y * qb.y + q.z * qb.z + q.w * qb.w, angle = 2 * dacos(Math.abs(d < -1 ? -1 : d > 1 ? 1 : d)); if (angle === 0) return q; return qSlerp(q, qb, Math.min(1, step / angle)); }
