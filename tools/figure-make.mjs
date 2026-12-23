// Sculpts the figure of src/client/figure.js, once, into src/client/models/figure.json:  node tools/figure-make.mjs [--check]
// Every piece (shirt, trousers, gloves, boots ...) is a shape grown round the bind pose as a distance field, meshed finely, then thinned to the count it is given (twice: near and far). A point's normal, bones and
// part of the body are read off WHERE it is (bonesAt), never painted, so anything else sculpted here, an outfit's jacket or a plate, bends exactly as the body under it does. Run it after changing a number
import * as THREE from 'three'; import fs from 'node:fs'; import { FIG, BONE, HANDBIND, SHEATH, bindJoints } from '../src/client/figure.js';
const { min, max, abs, hypot, sin, cos, sqrt, PI, exp } = Math, clamp = (x, a = 0, b = 1) => max(a, min(b, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const J = bindJoints(), S = J.sh[1], W = J.hd[1], H = V3(FIG.hip.x, FIG.hip.y, 0), AN = J.an[1], AX = FIG.armDown, LG = FIG.legDown, OUT = V3(-AX.y, AX.x, 0), HN = HANDBIND[1].n;
function V3(x, y, z) { return new THREE.Vector3(x, y, z); }
// ---------- shapes. Everything is asked at |x|: the bind pose is the same on both sides ----------
export const cone = (x, y, z, ax, ay, az, bx, by, bz, r0, r1) => { const ex = bx - ax, ey = by - ay, ez = bz - az, px = x - ax, py = y - ay, pz = z - az, t = clamp((px * ex + py * ey + pz * ez) / (ex * ex + ey * ey + ez * ez)); return hypot(px - ex * t, py - ey * t, pz - ez * t) - (r0 + (r1 - r0) * t); };
export const egg = (x, y, z, cx, cy, cz, rx, ry, rz) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k = hypot(a, b, c), g = hypot(a / rx, b / ry, c / rz); return g < 1e-6 ? -min(rx, ry, rz) : k * (k - 1) / g; };
export const slab = (a, b, c, ha, hb, hc, r) => { const x = abs(a) - ha + r, y = abs(b) - hb + r, z = abs(c) - hc + r; return hypot(max(x, 0), max(y, 0), max(z, 0)) + min(max(x, y, z), 0) - r; };
const lerp = (a, b, t) => a + (b - a) * t;
// a limb's section: how thick it is along its length (metres from its root), out of a list of [at, radius], smoothly; wider or deeper by wz
const prof = (P, s) => { if (s <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (s <= P[i][0]) { const t = ss(P[i - 1][0], P[i][0], s); return lerp(P[i - 1][1], P[i][1], t); } return P[P.length - 1][1]; };
const ARMR = [[0, 0.062], [0.07, 0.06], [0.17, 0.0535], [0.27, 0.0435], [0.31, 0.042], [0.38, 0.0475], [0.47, 0.04], [0.58, 0.0305], [0.64, 0.029]];
const LEGR = [[-0.02, 0.092], [0.08, 0.088], [0.2, 0.078], [0.34, 0.06], [0.42, 0.055], [0.5, 0.054], [0.56, 0.056], [0.66, 0.047], [0.78, 0.037], [0.86, 0.036]];
// along a limb from its root: s how far, and the two ways across it (o out from the body, z ahead)
const armS = (x, y) => (x - S.x) * AX.x + (y - S.y) * AX.y, armO = (x, y) => (x - S.x) * OUT.x + (y - S.y) * OUT.y, legS = (x, y) => (x - H.x) * LG.x + (y - H.y) * LG.y, legO = (x, y) => (x - H.x) * -LG.y + (y - H.y) * LG.x;
export function arm(x, y, z, fat = 0) { const s = armS(x, y), o = armO(x, y), zz = z - S.z, r = prof(ARMR, s) + fat;
  // the upper arm's muscle ahead and behind, the forearm's swell on its outside
  const fz = 0.006 * exp(-(((s - 0.17) / 0.07) ** 2)), bz = 0.005 * exp(-(((s - 0.14) / 0.08) ** 2)), fo = 0.005 * exp(-(((s - 0.38) / 0.06) ** 2)); const rz = r + (zz > 0 ? fz : bz), ro = r * lerp(1, 0.94, ss(0.1, 0.3, s)) + (o > 0 ? fo : 0);
  const c = hypot(o / ro, zz / rz), d = (c - 1) * min(ro, rz), end = max(-s - 0.01, s - 0.63); let q = max(d, end); q = smin(q, egg(o, s, zz, 0.008, 0.035, 0.002, 0.069 + fat, 0.088 + fat, 0.071 + fat), 0.02); return q; }
export function leg(x, y, z, fat = 0) { const s = legS(x, y), o = legO(x, y), r = prof(LEGR, s) + fat;
  // the thigh is deeper than it is wide, its front full above the knee; the kneecap ahead; the calf behind
  const f = 0.014 * exp(-(((s - 0.17) / 0.13) ** 2)) + 0.007 * exp(-(((s - 0.415) / 0.035) ** 2)), b = 0.012 * exp(-(((s - 0.1) / 0.12) ** 2)) + 0.021 * exp(-(((s - 0.55) / 0.085) ** 2)), zc = -0.004 * ss(0.3, 0.5, s) - 0.006 * ss(0.5, 0.8, s);
  const zz = z - zc, rz = r + (zz > 0 ? f : b), ro = r + 0.004 * exp(-(((s - 0.54) / 0.07) ** 2)), c = hypot(o / ro, zz / rz); return max((c - 1) * min(ro, rz), max(-s - 0.05, s - 0.86)); }
// the trunk without its arms and legs: ribs, chest, back, waist, hips
export function trunk(x, y, z, fat = 0) {
  let d = egg(x, y, z, 0, 0.335, -0.006, 0.172 + fat, 0.215, 0.118 + fat); d = smin(d, egg(x, y, z, 0, 0.1, 0, 0.138 + fat, 0.2, 0.1 + fat), 0.05); d = smin(d, egg(x, y, z, 0, -0.055, -0.006, 0.158 + fat, 0.125, 0.108 + fat), 0.05);
  d = smin(d, cone(x, y, z, 0, 0.475, -0.022, 0.178, 0.482, -0.014, 0.078 + fat, 0.062 + fat), 0.04);
  d = smin(d, egg(x, y, z, 0.082, 0.392, 0.066, 0.093 + fat, 0.068, 0.052 + fat), 0.024); d = smin(d, cone(x, y, z, 0.1, 0.2, -0.03, 0.135, 0.42, -0.045, 0.045 + fat, 0.055 + fat), 0.04);
  d = smin(d, cone(x, y, z, 0.03, 0.6, -0.028, 0.165, 0.528, -0.022, 0.038 + fat, 0.038 + fat), 0.035); return smin(d, egg(x, y, z, 0.072, -0.095, -0.052, 0.084 + fat, 0.088, 0.072 + fat), 0.035); }
const folds = (s, at, w, k, n, ang, a) => a * exp(-(((s - at) / w) ** 2)) * sin((s - at) * k + n * sin(ang) + 0.7 * sin(ang * 2 + 1));
// ---------- the pieces of the plain figure ----------
const neck = (x, y, z) => cone(x, y, z, 0, 0.47, -0.022, 0, 0.7, -0.014, 0.066, 0.061);
export const shirt = (x, y, z) => { const s = armS(x, y), an = Math.atan2(armO(x, y), z); let d = smin(trunk(x, y, z, 0.004), arm(x, y, z, 0.005 + 0.004 * exp(-(((s - 0.3) / 0.07) ** 2))), 0.045); d = smin(d, cone(x, y, z, 0, 0.5, -0.02, 0, 0.605, -0.016, 0.074, 0.071), 0.03);
  if (s > 0.12) d -= folds(s, 0.31, 0.085, 84, 1.3, an, 0.0068) + folds(s, 0.53, 0.05, 105, 0.9, an, 0.005) + folds(s, 0.14, 0.05, 80, 1.6, an, 0.0035); d -= folds(-y, -0.075, 0.075, 72, 1.6, Math.atan2(x, z) * 1.5, 0.0075) * (1 - ss(0.16, 0.2, x)); return smax(smax(d, y - 0.612, 0.008), smax(-0.03 - y - (s > 0.1 && x > 0.24 ? 9 : 0), s - 0.6, 0.004), 0.004); };
export const trousers = (x, y, z) => { const s = legS(x, y), an = Math.atan2(legO(x, y), z), hips = max(trunk(x, y, z, 0.008), y - 0.09); let d = smin(hips, leg(x, y, z, 0.013 + 0.004 * ss(0.3, 0.45, s) + 0.02 * exp(-(((s - 0.655) / 0.035) ** 2))), 0.03);
  d -= folds(s, 0.42, 0.1, 68, 1.6, an, 0.0085) + folds(s, 0.61, 0.06, 92, 1.1, an, 0.0075) + folds(s, 0.05, 0.05, 70, 2, an, 0.006); return smax(smax(d, y - 0.006, 0.004), s - 0.7, 0.01); };
export const belt = (x, y, z) => smax(max(smin(trunk(x, y, z, 0.021), leg(x, y, z, 0.024), 0.03), -trunk(x, y, z, -0.01)), abs(y - 0.004) - 0.027, 0.005);
export const buckle = (x, y, z) => slab(x, y - 0.004, z - 0.134, 0.032, 0.023, 0.012, 0.005);
export const hood = (x, y, z) => { let d = egg(x, y, z, 0, 0.768, -0.012, 0.078, 0.098, 0.098); d = smin(d, egg(x, y, z, 0, 0.705, 0.03, 0.056, 0.058, 0.058), 0.045); d = smin(d, egg(x, y, z, 0, 0.738, 0.09, 0.013, 0.026, 0.02), 0.018); d = smin(d, egg(x, y, z, 0.076, 0.75, -0.008, 0.012, 0.03, 0.02), 0.012); d = smin(d, egg(x, y, z, 0.026, 0.79, 0.07, 0.034, 0.013, 0.02), 0.015);
  d = smin(d, neck(x, y, z), 0.03); d -= folds(y, 0.64, 0.04, 170, 1, Math.atan2(x, z) * 2, 0.0022); return max(d, 0.5 - y); };
export const glasses = (x, y, z) => { const yy = y - 0.772 + 0.012 * ss(0.03, 0, x), d = egg(x, y, z, 0, 0.768, 0, 0.0865, 0.1, 0.0985); return smax(max(d, -d - 0.012), smax(abs(yy) - 0.0215 + 0.006 * ss(0.04, 0.085, x), 0.018 - z, 0.004), 0.004); };
// the hand, along its own three lines from the wrist: b to the knuckles, t to the thumb, n out of the palm
const FN = [[0.0305, 0.066, 0.0098], [0.0105, 0.075, 0.0102], [-0.0095, 0.071, 0.0098], [-0.0285, 0.056, 0.0088]];
export const glove = (x, y, z) => { const px = x - W.x, py = y - W.y, b = px * AX.x + py * AX.y, n = px * HN.x + py * HN.y, t = z - W.z; if (b < -0.12) return 1;
  let d = slab(b - 0.056, t - 0.001, n - 0.002, 0.042, lerp(0.034, 0.041, ss(0.02, 0.09, b)), 0.0155, 0.0145); d = smin(d, egg(b, t, n, 0.04, 0.022, 0.012, 0.034, 0.02, 0.016), 0.012); d = smin(d, egg(b, t, n, 0.09, 0.001, -0.004, 0.014, 0.038, 0.013), 0.008); d = smin(d, cone(b, t, n, -0.03, 0, 0, 0.03, 0, 0, 0.031, 0.027), 0.02);
  let f = 1; for (const [ft, L, r] of FN) { f = min(f, cone(b, t, n, 0.085, ft, 0.0005, 0.092 + L * 0.55, ft * 1.04, 0.002, r * 1.08, r)); f = min(f, cone(b, t, n, 0.092 + L * 0.55, ft * 1.04, 0.002, 0.092 + L, ft * 1.02, 0.006, r, r * 0.86)); } d = smin(d, f, 0.006);
  d = smin(d, min(cone(b, t, n, 0.028, 0.024, 0.006, 0.062, 0.05, 0.014, 0.0145, 0.0118), cone(b, t, n, 0.062, 0.05, 0.014, 0.093, 0.058, 0.018, 0.0118, 0.0095)), 0.008);
  return min(max(d, -0.05 - b), smax(hypot(t, n) - 0.0385 - 0.12 * max(0, -b - 0.02), abs(b + 0.028) - 0.034, 0.004)); };
export const boot = (x, y, z) => { const s = legS(x, y), px = x - AN.x, py = y - AN.y; let d = cone(x, y, z, AN.x - LG.x * 0.2, AN.y - LG.y * 0.2, -0.012, AN.x, AN.y, -0.006, 0.056, 0.048); d = max(d, 0.665 - s);
  let f = cone(px, py, z, 0, -0.045, -0.045, 0.004, -0.058, 0.09, 0.043, 0.042); f = smin(f, egg(px, py, z, 0.005, -0.06, 0.13, 0.051, 0.041, 0.058), 0.018); f = smin(f, egg(px, py, z, 0, -0.045, -0.052, 0.045, 0.05, 0.036), 0.015); f = smin(f, cone(px, py, z, 0, 0, -0.01, 0.002, -0.035, 0.075, 0.046, 0.032), 0.03); d = smin(d, f, 0.03);
  d -= 0.004 * exp(-(((s - 0.79) / 0.05) ** 2)) * sin((s - 0.79) * 110 + z * 14); d = min(d, max(slab(px + LG.x * 0.1, (s - 0.775) * 0.98, z - 0.047 - 0.028 * ss(0.8, 0.88, s), 0.017, 0.1, 0.014, 0.006), 0.68 - s)); const rim = smax(abs(s - 0.68) - 0.012, hypot(px + LG.x * 0.16, z + 0.011) - 0.0625, 0.005); return smax(min(d, max(rim, 0.665 - s)), -0.086 - py, 0.004); };
export const sole = (x, y, z) => { const px = x - AN.x - 0.003, py = y - AN.y, w = lerp(0.045, 0.057, ss(-0.02, 0.1, z)) - 0.01 * ss(0.13, 0.19, z); const e = hypot(px / w, max(0, z - 0.128) / 0.066, min(0, z + 0.052) / 0.05) - 1; return smax(e * 0.045, abs(py + 0.09 + (z < 0.012 ? 0.006 : 0)) - (z < 0.012 ? 0.02 : 0.014), 0.003); };
// ---------- the suit: padded all over, bellows where it bends, hard pieces where it does not ----------
const bell = (s, at, w, k, a) => a * exp(-(((s - at) / w) ** 4)) * cos((s - at) * k);
const inBox = (x, y, z, cx, cy, cz, hx, hy, hz, r) => slab(x - cx, y - cy, z - cz, hx, hy, hz, r);
export const padTop = (x, y, z) => { const s = armS(x, y); let d = smin(trunk(x, y, z, 0.02), arm(x, y, z, 0.019 + 0.008 * ss(0.36, 0.5, s) + (s > 0.15 ? bell(s, 0.31, 0.06, 185, 0.005) : 0)), 0.05); d = smin(d, cone(x, y, z, 0, 0.5, -0.02, 0, 0.6, -0.016, 0.1, 0.095), 0.03); if (y < 0.24 && x < 0.24) d -= bell(y, 0.1, 0.075, 150, 0.0045); return smax(smax(d, y - 0.625, 0.008), smax(-0.03 - y - (s > 0.1 && x > 0.26 ? 9 : 0), s - 0.575, 0.006), 0.006); };
export const padLegs = (x, y, z) => { const s = legS(x, y); let d = smin(max(trunk(x, y, z, 0.022), y - 0.09), leg(x, y, z, 0.026 + 0.009 * ss(0.45, 0.56, s) + bell(s, 0.42, 0.07, 160, 0.005)), 0.04); return smax(smax(d, y - 0.006, 0.004), s - 0.72, 0.012); };
export const wideBelt = (x, y, z) => smax(max(smin(trunk(x, y, z, 0.036), leg(x, y, z, 0.037), 0.03), -trunk(x, y, z, 0)), abs(y - 0.004) - 0.03, 0.007);
export const pouches = (x, y, z) => min(inBox(x, y, z, 0.105, -0.012, 0.137, 0.034, 0.042, 0.026, 0.01), inBox(x, y, z, 0.19, -0.014, 0.02, 0.026, 0.045, 0.045, 0.01));
export const plate = (x, y, z) => smax(max(trunk(x, y, z, 0.042), -trunk(x, y, z, 0.006)), smax(slab(x, y - 0.345, 0, 0.158 + 0.02 * ss(0.4, 0.28, y), 0.135, 1, 0.05), cone(x, y, z, 0, 0.45, -0.02, 0, 0.7, -0.016, 0.125, 0.125) * -1, 0.02), 0.012);
export const panel = (x, y, z) => inBox(x, y, z - 0.012 * ss(0.3, 0.4, y), 0, 0.33, 0.158, 0.062, 0.04, 0.02, 0.01);
export const lamp = (x, y, z) => inBox(x, y, z - 0.012 * ss(0.3, 0.4, y), 0, 0.33, 0.178, 0.042, 0.009, 0.007, 0.004);
export const pauldron = (x, y, z) => { const s = armS(x, y), o = armO(x, y); return smax(smax(arm(x, y, z, 0.038), -arm(x, y, z, 0.01), 0.008), smax(s - 0.125, 0.012 - o + 0.12 * max(0, -s), 0.03), 0.012); };
export const kneepad = (x, y, z) => { const s = legS(x, y); return smax(smax(leg(x, y, z, 0.048), -leg(x, y, z, 0.005), 0.006), hypot((s - 0.42) / 0.095, legO(x, y) / 0.075) * 0.07 - 0.07 + (z < 0 ? 1 : 0), 0.014); };
export const elbowpad = (x, y, z) => { const s = armS(x, y); return smax(smax(arm(x, y, z, 0.038), -arm(x, y, z, 0.008), 0.006), hypot((s - 0.31) / 0.06, armO(x, y) / 0.055) * 0.05 - 0.05 + (z > 0 ? 1 : 0), 0.012); };
const dome = (x, y, z, f = 0) => egg(x, y, z, 0, 0.782, -0.004, 0.143 + f, 0.152 + f, 0.158 + f);
const jaw = (x, y, z, f = 0) => smin(dome(x, y, z, f), egg(x, y, z, 0, 0.705, 0.04, 0.1 + f, 0.075 + f, 0.108 + f), 0.05);
const window_ = (x, y, z, g) => smax(slab(x, y - 0.785, 0, 0.122 + g, 0.062 + g, 9, 0.045), 0.012 - g - z, 0.01);
export const helmet = (x, y, z) => { let d = jaw(x, y, z); d = smax(d, -smax(window_(x, y, z, 0), -jaw(x, y, z, -0.012), 0.004), 0.004); return smax(d, 0.645 - y, 0.01); };
export const visor = (x, y, z) => smax(max(jaw(x, y, z, -0.003), -jaw(x, y, z, -0.022)), window_(x, y, z, 0.006), 0.004);
export const crest = (x, y, z) => smax(max(jaw(x, y, z, 0.009), -jaw(x, y, z, -0.01)), smax(x - 0.034, smax(0.862 - y, 9 * -1, 0.01) - (z < 0 ? 0.13 : 0), 0.01), 0.006);
export const ears = (x, y, z) => { const r = hypot(y - 0.765, z + 0.012); return smax(r - 0.046, abs(x - 0.142) - 0.022, 0.01); };
export const collar = (x, y, z) => { const r = hypot(x / 1.06, z + 0.012); return hypot(max(0, abs(y - 0.628) - 0.012), r - 0.112) - 0.021; };
export const backpack = (x, y, z) => min(inBox(x, y, z, 0, 0.35, -0.195, 0.115, 0.14, 0.058, 0.032), smax(hypot(x - 0.062, z + 0.2) - 0.03, abs(y - 0.2) - 0.035, 0.006));
export const packBand = (x, y, z) => smax(inBox(x, y, z, 0, 0.35, -0.195, 0.121, 0.146, 0.064, 0.036), abs(y - 0.41) - 0.024, 0.004);
export const bigGlove = (x, y, z) => { const s = armS(x, y); return min(glove(x, y, z) - 0.0045, smax(arm(x, y, z, 0.034), abs(s - 0.565) - 0.03, 0.008)); };
export const bigBoot = (x, y, z) => { const s = legS(x, y); return smax(min(boot(x, y, z) - 0.013, 9), -0.086 - (y - AN.y), 0.004); };
export const bootCuff = (x, y, z) => { const s = legS(x, y); return smax(hypot(legO(x, y), z + 0.004) - 0.096, abs(s - 0.7) - 0.026, 0.012); };
export const bigSole = (x, y, z) => sole(AN.x + 0.003 + (x - AN.x - 0.003) / 1.2, y, z / 1.08) * 1.0;

// the scabbard, on the back and fixed to the pack's right side. Its upper half is open: an arm cannot pull a metre of blade out of a closed one behind its own shoulder, so the blade lifts out to the side. SHEATH in figure.js says where the sword lies in it, so the sword and its scabbard cannot come apart
const SHX = V3(0, 0, 0).crossVectors(SHEATH.w, SHEATH.d).normalize();
const shAt = (x, y, z) => { const a = x - SHEATH.at.x, b = y - SHEATH.at.y, c = z - SHEATH.at.z, D = SHEATH.d, W = SHEATH.w; return [a * D.x + b * D.y + c * D.z, a * W.x + b * W.y + c * W.z, a * SHX.x + b * SHX.y + c * SHX.z]; };
export const scabbard = (x, y, z) => { const [s, w, t] = shAt(x, y, z); return min(slab(s - 0.715, w, t, 0.255, 0.037 - 0.006 * ss(0.5, 0.95, s), 0.016, 0.012), slab(s - 0.3, w, t + 0.015, 0.2, 0.022, 0.007, 0.005), inBox(x, y, z, -0.122, 0.33, -0.228, 0.034, 0.045, 0.02, 0.008)); };
export const chapes = (x, y, z) => { const [s, w, t] = shAt(x, y, z); return min(slab(s - 0.125, w, t + 0.008, 0.02, 0.042, 0.018, 0.008), slab(s - 0.945, w, t, 0.035, 0.036, 0.021, 0.012), slab(s - 0.475, w, t, 0.018, 0.043, 0.021, 0.008)); };

// ---------- the bones a point follows, from where it is ----------
const put = (L, b, w) => { if (w > 1e-3) L.push([b, w]); };
export function bonesAt(X, y, z, hint) { const x = abs(X), k = X < 0 ? 0 : 1, B = n => BONE[n + k], L = [];
  // a hard piece does not bend: it rides on the bones it names
  if (hint && hint.on) { for (const [b, w] of hint.on) put(L, BONE[b] ?? B(b), w); return { L, zone: hint.zone }; }
  if (hint === 'head') { const h = ss(0.57, 0.68, y); if (h < 0.5) { put(L, BONE.chest, 1 - 2 * h); put(L, BONE.neck, 2 * h); } else { put(L, BONE.neck, 2 - 2 * h); put(L, BONE.head, 2 * h - 1); } return { L, zone: h > 0.25 ? 0 : 1 }; }
  if (hint === 'hand') { const px = x - W.x, py = y - W.y, b = px * AX.x + py * AX.y, n = px * HN.x + py * HN.y, t = z - W.z;
    if (b < 0.015) { const h = ss(-0.03, 0.012, b); put(L, B('foreB'), 1 - h); put(L, B('hand'), h); } else { const th = ss(0.002, 0.012, min(glove0(b, t, n), 1) - thumb0(b, t, n)); const a = ss(FIG.knuckle - 0.014, FIG.knuckle + 0.012, b) * (1 - th), c = ss(FIG.knuckle + FIG.finger - 0.011, FIG.knuckle + FIG.finger + 0.011, b) * (1 - th); put(L, B('thumb'), th); put(L, B('hand'), (1 - th) * (1 - a / max(1e-6, 1 - th))); put(L, B('fingA'), a - c); put(L, B('fingB'), c); } return { L, zone: 2 }; }
  // the arm: how far a point is the arm's and not the trunk's
  const s = armS(x, y), da = hypot(armO(x, y), z - S.z, max(0, -s)) - 0.055, a = hint === 'legs' || y < 0 && x < 0.3 ? 0 : ss(-0.05, 0.045, trunk(x, y, z) - da);
  if (a > 0) { const e = clamp((s - FIG.upper) / 0.06, -1, 1), up = 1 - ss(-1, 1, e * 1.0), twist = ss(0.06, 0.26, s), far = ss(FIG.upper + 0.05, FIG.upper + FIG.fore - 0.03, s), half = e > -1 && e < 1 ? 1 - abs(e) : 0, u = e < 0 ? 1 - half : 0, f = e > 0 ? 1 - half : 0;
    const c = max(0, 1 - 2 * a), h = 1 - abs(2 * a - 1), l = max(0, 2 * a - 1); put(L, BONE.chest, c); put(L, B('shoulder'), h); put(L, B('upperA'), l * u * (1 - twist)); put(L, B('upperB'), l * u * twist); put(L, B('elbow'), l * half); put(L, B('foreA'), l * f * (1 - far)); put(L, B('foreB'), l * f * far); return { L, zone: a > 0.42 ? 2 : 1 }; }
  // the leg
  // (one rule at the waist for everything worn there: a belt that went by another slid off the trousers with the knees up)
  const g = legS(x, y), l0 = ss(-0.07, 0.15, g) * ss(0.025, -0.09, y) * lerp(ss(-0.045, 0.075, x), 1, ss(0.12, 0.25, g));
  if (l0 > 0) { const e = clamp((g - FIG.thigh) / 0.085, -1, 1), half = 1 - abs(e), u = e < 0 ? 1 - half : 0, f = e > 0 ? 1 - half : 0, twist = ss(0.08, 0.34, g), ft = ss(FIG.thigh + FIG.shin - 0.05, FIG.thigh + FIG.shin + 0.03, g), c = max(0, 1 - 2 * l0), h = 1 - abs(2 * l0 - 1), l = max(0, 2 * l0 - 1);
    put(L, BONE.pelvis, c); put(L, B('hip'), h); put(L, B('thighA'), l * u * (1 - twist)); put(L, B('thighB'), l * u * twist); put(L, B('knee'), l * half); put(L, B('shin'), l * f * (1 - ft)); put(L, B('foot'), l * f * ft); return { L, zone: l0 > 0.35 ? 3 : 1 }; }
  const h = ss(-0.03, 0.2, y); if (h < 0.5) { put(L, BONE.pelvis, 1 - 2 * h); put(L, BONE.spine, 2 * h); } else { put(L, BONE.spine, 2 - 2 * h); put(L, BONE.chest, 2 * h - 1); }
  const n = ss(0.53, 0.62, y); if (n > 0 && x < 0.09) { for (const w of L) w[1] *= 1 - n * 0.6; put(L, BONE.neck, n * 0.6); } return { L, zone: 1 }; }
const thumb0 = (b, t, n) => min(cone(b, t, n, 0.034, 0.03, 0.008, 0.062, 0.05, 0.014, 0.0145, 0.0118), cone(b, t, n, 0.062, 0.05, 0.014, 0.093, 0.058, 0.018, 0.0118, 0.0095)), glove0 = (b, t, n) => { let f = slab(b - 0.056, t - 0.001, n - 0.002, 0.042, 0.038, 0.0155, 0.0145); for (const [ft, L, r] of FN) f = min(f, cone(b, t, n, 0.085, ft, 0, 0.092 + L, ft, 0.004, r, r)); return f; };

// ---------- from a field to a mesh: a point a cell the surface goes through, then the least-needed edges drawn together until so many triangles are left ----------
function nets(f, lo, hi, cell) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1), [nx, ny, nz] = n, G = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k); for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) G[at(i, j, k)] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const ids = new Int32Array(nx * ny * nz).fill(-1), P = [], T = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { let c = 0, X = 0, Y = 0, Z = 0; const g = [0, 1, 2, 3, 4, 5, 6, 7].map(b => G[at(i + (b & 1), j + (b >> 1 & 1), k + (b >> 2))]);
    for (let b = 0; b < 8; b++) for (const e of [1, 2, 4]) if (!(b & e)) { const u = g[b], v = g[b | e]; if (u < 0 !== v < 0) { const t = u / (u - v); X += (b & 1) + (e === 1 ? t : 0); Y += (b >> 1 & 1) + (e === 2 ? t : 0); Z += (b >> 2) + (e === 4 ? t : 0); c++; } } if (c) { ids[at(i, j, k)] = P.length / 3; P.push(lo[0] + (i + X / c) * cell, lo[1] + (j + Y / c) * cell, lo[2] + (k + Z / c) * cell); } }
  const quad = (a, b, c, d, flip) => { if (flip) T.push(a, c, b, a, d, c); else T.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const g = G[at(i, j, k)] < 0; if (g !== G[at(i + 1, j, k)] < 0) quad(ids[at(i, j - 1, k - 1)], ids[at(i, j, k - 1)], ids[at(i, j, k)], ids[at(i, j - 1, k)], !g); if (g !== G[at(i, j + 1, k)] < 0) quad(ids[at(i - 1, j, k - 1)], ids[at(i - 1, j, k)], ids[at(i, j, k)], ids[at(i, j, k - 1)], !g); if (g !== G[at(i, j, k + 1)] < 0) quad(ids[at(i - 1, j - 1, k)], ids[at(i, j - 1, k)], ids[at(i, j, k)], ids[at(i - 1, j, k)], !g); }
  return { P, T };
}
const grad = (f, x, y, z, e = 0.0015) => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };
function thin({ P, T }, want, heavy) { // edges drawn together by how far that moves the surface (Garland and Heckbert). heavy(x, y, z): how much more a place counts, for the joints
  const K = 1 / 0.006, n = P.length / 3, Q = new Float64Array(n * 10), F = Array.from({ length: n }, () => new Set()), tri = []; P = Float64Array.from(P, v => v * K); // (in cells, not metres: the sums below are cubes of lengths)
  const addQ = (v, a, b, c, d, w) => { const o = v * 10; Q[o] += w * a * a; Q[o + 1] += w * a * b; Q[o + 2] += w * a * c; Q[o + 3] += w * a * d; Q[o + 4] += w * b * b; Q[o + 5] += w * b * c; Q[o + 6] += w * b * d; Q[o + 7] += w * c * c; Q[o + 8] += w * c * d; Q[o + 9] += w * d * d; };
  const nrm = (a, b, c, out) => { const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2]; out[0] = uy * vz - uz * vy; out[1] = uz * vx - ux * vz; out[2] = ux * vy - uy * vx; return hypot(...out); }, N = [0, 0, 0], M = [0, 0, 0];
  for (let i = 0; i < T.length; i += 3) { const t = [T[i], T[i + 1], T[i + 2]], id = tri.length; if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue; const l = nrm(...t, N); if (l < 1e-14) continue; tri.push(t); for (const v of t) F[v].add(id); const w = l * (heavy ? heavy(P[t[0] * 3] / K, P[t[0] * 3 + 1] / K, P[t[0] * 3 + 2] / K) : 1), a = N[0] / l, b = N[1] / l, c = N[2] / l, d = -(a * P[t[0] * 3] + b * P[t[0] * 3 + 1] + c * P[t[0] * 3 + 2]); for (const v of t) addQ(v, a, b, c, d, w); }
  const ver = new Int32Array(n), heap = [], less = (a, b) => a.c < b.c, push = e => { let i = heap.push(e) - 1; while (i) { const p = i - 1 >> 1; if (!less(heap[i], heap[p])) break; [heap[i], heap[p]] = [heap[p], heap[i]]; i = p; } }, pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && less(heap[c + 1], heap[c])) c++; if (!less(heap[c], heap[i])) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } } return r; };
  const cost = (a, b) => { const q = Array.from({ length: 10 }, (_, i) => Q[a * 10 + i] + Q[b * 10 + i]), err = (x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9]; const det = q[0] * (q[4] * q[7] - q[5] * q[5]) - q[1] * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * q[5] - q[4] * q[2]);
    const A = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]], B = [P[b * 3], P[b * 3 + 1], P[b * 3 + 2]], C = A.map((v, i) => (v + B[i]) / 2), L = hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]), c = [A, B, C];
    if (abs(det) > 1e-14) { const r = [-q[3], -q[6], -q[8]], x = (r[0] * (q[4] * q[7] - q[5] * q[5]) - q[1] * (r[1] * q[7] - q[5] * r[2]) + q[2] * (r[1] * q[5] - q[4] * r[2])) / det, y = (q[0] * (r[1] * q[7] - q[5] * r[2]) - r[0] * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * r[2] - r[1] * q[2])) / det, z = (q[0] * (q[4] * r[2] - r[1] * q[5]) - q[1] * (q[1] * r[2] - r[1] * q[2]) + r[0] * (q[1] * q[5] - q[4] * q[2])) / det; if (hypot(x - C[0], y - C[1], z - C[2]) < L) c.push([x, y, z]); }
    let best = null, bc = Infinity; for (const p of c) { const e = max(0, err(...p)); if (e < bc) { bc = e; best = p; } } return { a, b, p: best, c: bc + L * L * 1e-9, va: ver[a], vb: ver[b] }; };
  let left = tri.length; for (let pass = 0; pass < 5 && left > want; pass++) { const flip = [0.4, 0.25, 0.1, 0, 0][pass]; heap.length = 0; const seen = new Set(); for (const t of tri) if (t) for (let i = 0; i < 3; i++) { const a = min(t[i], t[(i + 1) % 3]), b = max(t[i], t[(i + 1) % 3]), k = a * n + b; if (!seen.has(k)) { seen.add(k); push(cost(a, b)); } }
  while (left > want && heap.length) { const e = pop(); if (e.va !== ver[e.a] || e.vb !== ver[e.b] || !F[e.a].size || !F[e.b].size) continue; const { a, b, p } = e, share = [...F[a]].filter(t => F[b].has(t)); if (share.length !== 2) continue;
    const ring = v => new Set([...F[v]].flatMap(t => tri[t])); const ra = ring(a), rb = ring(b); let com = 0; for (const v of ra) if (rb.has(v)) com++; if (com !== 4) continue; // (still one closed skin)
    let bad = false; for (const v of [a, b]) for (const t of F[v]) { if (share.includes(t)) continue; const l0 = nrm(...tri[t], N), o = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]; P[v * 3] = p[0]; P[v * 3 + 1] = p[1]; P[v * 3 + 2] = p[2]; const l1 = nrm(...tri[t], M); P[v * 3] = o[0]; P[v * 3 + 1] = o[1]; P[v * 3 + 2] = o[2]; if (l1 < 1e-12 || (N[0] * M[0] + N[1] * M[1] + N[2] * M[2]) / (l0 * l1) < flip) { bad = true; break; } } if (bad) continue;
    for (let i = 0; i < 3; i++) P[a * 3 + i] = p[i]; for (let i = 0; i < 10; i++) Q[a * 10 + i] += Q[b * 10 + i]; for (const t of share) { for (const v of tri[t]) F[v].delete(t); tri[t] = null; left--; } for (const t of F[b]) { tri[t] = tri[t].map(v => v === b ? a : v); F[a].add(t); } F[b].clear(); ver[a]++; ver[b]++; const nb = new Set([...F[a]].flatMap(t => tri[t])); nb.delete(a); for (const v of nb) push(cost(min(a, v), max(a, v))); } }
  return { P: P.map(v => v / K), T: tri.filter(Boolean) };
}
// slots as bodies.js has them: 0 its own shade of grey, 1 the army's colour, 2 the second, 3 the accent, 4 glass, 5 a light
export const joints = (x, y, z) => { x = abs(x); const n = (c, r) => exp(-((hypot(x - c.x, y - c.y, z - c.z) / r) ** 2)); return 1 + 3 * n(J.el[1], 0.08) + 3 * n(J.kn[1], 0.1) + 2 * n(J.sh[1], 0.09) + 2 * n(H, 0.12); };
export function piece({ name, f, box, cell, near, far, slot, shade = 1, bones, hidden = [], heavy = joints, one = false }) {
  const g = one ? f : (x, y, z) => f(abs(x), y, z), fine = nets(g, box[0], box[1], cell), out = [];
  for (const want of [near, far]) { const m = thin(fine, want, heavy), V = [], I = [], key = new Map();
    for (const t of m.T) { const c = t.map(v => [m.P[v * 3], m.P[v * 3 + 1], m.P[v * 3 + 2]]); if (c.every(p => hidden.some(h => h(abs(p[0]), p[1], p[2]) < -0.007))) continue; // (under another piece in every pose: they follow the same bones)
      const u = c[1].map((v, i) => v - c[0][i]), w = c[2].map((v, i) => v - c[0][i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = hypot(...n) || 1;
      t.forEach((v, i) => { let q = grad(g, ...c[i]), k = v + 's'; if ((q[0] * n[0] + q[1] * n[1] + q[2] * n[2]) / l < 0.62) { q = n.map(a => a / l); k = v + q.map(a => a.toFixed(1)).join(); } let id = key.get(k); if (id == null) { id = V.length; key.set(k, id); const { L, zone } = bonesAt(...c[i], bones); L.sort((a, b) => b[1] - a[1]); L.length = min(4, L.length); const sum = L.reduce((a, b) => a + b[1], 0); V.push({ p: c[i], n: q, slot, shade, zone, L: L.map(([b, w]) => [b, w / sum]) }); } I.push(id); }); }
    out.push({ V, I }); } console.log(name.padEnd(10), 'fine', fine.T.length / 3, 'near', out[0].I.length / 3, 'far', out[1].I.length / 3); return out; }
const box = (x, y0, y1, z0, z1) => [[-x, y0, z0], [x, y1, z1]];
const H_ = { on: [['head', 1]], zone: 0 }, C_ = { on: [['chest', 1]], zone: 1 };
const SCABBARD = [
  { name: 'scabbard', f: scabbard, one: true, box: [[-0.26, -0.36, -0.42], [0.08, 0.62, -0.17]], cell: 0.006, near: 200, far: 60, slot: 0, shade: 0.035, heavy: null, bones: { on: [['chest', 1]], zone: 1 } },
  { name: 'chapes', f: chapes, one: true, box: [[-0.28, -0.38, -0.44], [0.1, 0.64, -0.17]], cell: 0.005, near: 160, far: 50, slot: 1, heavy: null, bones: { on: [['chest', 1]], zone: 1 }, hidden: [] },
];
export const SUIT = [
  ...SCABBARD,
  { name: 'top', f: padTop, box: box(0.7, -0.05, 0.66, -0.2, 0.2), cell: 0.0095, near: 2400, far: 640, slot: 2, hidden: [plate, wideBelt, bigGlove, backpack] },
  { name: 'legs', f: padLegs, box: box(0.36, -0.86, 0.04, -0.22, 0.2), cell: 0.0095, near: 1700, far: 480, slot: 2, bones: 'legs', hidden: [wideBelt, bigBoot, kneepad] },
  { name: 'belt', f: wideBelt, box: box(0.26, -0.05, 0.06, -0.19, 0.19), cell: 0.007, near: 260, far: 90, slot: 0, shade: 0.03, heavy: null, hidden: [padLegs, padTop] },
  { name: 'pouches', f: pouches, box: box(0.25, -0.09, 0.05, -0.05, 0.19), cell: 0.006, near: 200, far: 60, slot: 0, shade: 0.06, heavy: null, hidden: [wideBelt], bones: { on: [['pelvis', 1]], zone: 1 } },
  { name: 'plate', f: plate, box: box(0.24, 0.17, 0.53, -0.21, 0.21), cell: 0.008, near: 700, far: 200, slot: 1, heavy: null, bones: C_, hidden: [padTop, backpack] },
  { name: 'panel', f: panel, box: box(0.08, 0.27, 0.39, 0.11, 0.21), cell: 0.005, near: 60, far: 24, slot: 0, shade: 0.04, heavy: null, bones: C_, hidden: [plate] },
  { name: 'lamp', f: lamp, box: box(0.06, 0.31, 0.35, 0.15, 0.22), cell: 0.0035, near: 40, far: 16, slot: 5, heavy: null, bones: C_, hidden: [panel] },
  { name: 'pauldrons', f: pauldron, box: box(0.44, 0.3, 0.64, -0.14, 0.14), cell: 0.007, near: 440, far: 120, slot: 1, heavy: null, bones: { on: [['shoulder', 0.35], ['upperA', 0.65]], zone: 2 }, hidden: [padTop] },
  { name: 'knees', f: kneepad, box: box(0.26, -0.6, -0.36, -0.02, 0.17), cell: 0.006, near: 240, far: 70, slot: 1, heavy: null, bones: 'legs', hidden: [padLegs] },
  { name: 'elbows', f: elbowpad, box: box(0.52, 0.13, 0.35, -0.12, 0.02), cell: 0.006, near: 200, far: 60, slot: 0, shade: 0.05, heavy: null, hidden: [padTop] },
  { name: 'helmet', f: helmet, box: box(0.18, 0.62, 0.96, -0.19, 0.19), cell: 0.0075, near: 900, far: 260, slot: 2, heavy: null, bones: H_, hidden: [ears, collar] },
  { name: 'visor', f: visor, box: box(0.17, 0.7, 0.87, -0.01, 0.18), cell: 0.0065, near: 300, far: 90, slot: 4, shade: 0.008, heavy: null, bones: H_, hidden: [helmet] },
  { name: 'crest', f: crest, box: box(0.06, 0.7, 0.96, -0.19, 0.18), cell: 0.0055, near: 160, far: 50, slot: 1, heavy: null, bones: H_, hidden: [helmet] },
  { name: 'ears', f: ears, box: box(0.18, 0.7, 0.83, -0.08, 0.05), cell: 0.006, near: 180, far: 60, slot: 1, heavy: null, bones: H_, hidden: [helmet] },
  { name: 'collar', f: collar, box: box(0.16, 0.58, 0.68, -0.17, 0.14), cell: 0.006, near: 360, far: 90, slot: 0, shade: 0.04, heavy: null, bones: { on: [['chest', 0.6], ['neck', 0.4]], zone: 1 }, hidden: [padTop, helmet] },
  { name: 'pack', f: backpack, box: box(0.14, 0.14, 0.52, -0.28, -0.1), cell: 0.0075, near: 300, far: 80, slot: 2, shade: 0.7, heavy: null, bones: C_, hidden: [plate] },
  { name: 'band', f: packBand, box: box(0.15, 0.36, 0.46, -0.28, -0.1), cell: 0.006, near: 120, far: 40, slot: 1, heavy: null, bones: C_, hidden: [plate, backpack] },
  { name: 'gloves', f: bigGlove, box: box(0.82, -0.27, 0.13, -0.09, 0.1), cell: 0.0042, near: 1400, far: 260, slot: 0, shade: 0.05, bones: 'hand', heavy: null },
  { name: 'boots', f: bigBoot, box: box(0.27, -1.01, -0.68, -0.15, 0.24), cell: 0.007, near: 700, far: 200, slot: 0, shade: 0.05, bones: 'legs', heavy: null },
  { name: 'cuffs', f: bootCuff, box: box(0.29, -0.85, -0.69, -0.13, 0.12), cell: 0.0065, near: 200, far: 60, slot: 1, bones: 'legs', heavy: null, hidden: [bigBoot] },
  { name: 'soles', f: bigSole, box: box(0.28, -1.02, -0.95, -0.14, 0.24), cell: 0.006, near: 220, far: 60, slot: 0, shade: 0.02, bones: 'legs', heavy: null, hidden: [bigBoot] },
];
// the slim one in the hood and the dark glasses: no soldier's look (the owner found him disturbing), and kept for that, as a boss for the bots
export const PLAIN = [
  ...SCABBARD,
  { name: 'shirt', f: shirt, box: box(0.68, -0.05, 0.63, -0.17, 0.17), cell: 0.0095, near: 2700, far: 660, slot: 1, hidden: [belt, hood] },
  { name: 'trousers', f: trousers, box: box(0.33, -0.86, 0.04, -0.2, 0.17), cell: 0.0095, near: 2000, far: 500, slot: 2, bones: 'legs', hidden: [belt, boot] },
  { name: 'belt', f: belt, box: box(0.22, -0.04, 0.05, -0.16, 0.16), cell: 0.006, near: 260, far: 90, slot: 0, shade: 0.03, heavy: null, hidden: [trousers, shirt] },
  { name: 'buckle', f: buckle, box: box(0.05, -0.04, 0.05, 0.09, 0.16), cell: 0.0035, near: 60, far: 20, slot: 0, shade: 0.35, heavy: null },
  { name: 'hood', f: hood, box: box(0.12, 0.48, 0.9, -0.14, 0.14), cell: 0.0065, near: 900, far: 260, slot: 0, shade: 0.045, bones: 'head', heavy: null, hidden: [shirt] },
  { name: 'glasses', f: glasses, box: box(0.12, 0.73, 0.82, -0.01, 0.13), cell: 0.0038, near: 200, far: 60, slot: 4, shade: 0.02, bones: 'head', heavy: null, hidden: [hood] },
  { name: 'gloves', f: glove, box: box(0.8, -0.25, 0.09, -0.07, 0.09), cell: 0.0036, near: 1500, far: 260, slot: 0, shade: 0.05, bones: 'hand', heavy: null },
  { name: 'boots', f: boot, box: box(0.25, -1.01, -0.68, -0.13, 0.22), cell: 0.0065, near: 1000, far: 240, slot: 0, shade: 0.045, bones: 'legs', heavy: null },
  { name: 'soles', f: sole, box: box(0.25, -1.02, -0.96, -0.13, 0.22), cell: 0.005, near: 240, far: 60, slot: 0, shade: 0.02, bones: 'legs', heavy: null, hidden: [boot] },
];
// a point is 22 bytes: its place (3 x 16 bits in the box), normal (3), slot and part, shade, four bones, four weights
export function pack(list) { const V = [], I = []; for (const m of list) { const o = V.length; for (const v of m.V) V.push(v); for (const i of m.I) I.push(i + o); } const lo = [0, 1, 2].map(k => min(...V.map(v => v.p[k]))), hi = [0, 1, 2].map(k => max(...V.map(v => v.p[k]))), B = Buffer.alloc(V.length * 19 + I.length * 2);
  V.forEach((v, i) => { const o = i * 19; for (let k = 0; k < 3; k++) { B.writeUInt16LE(Math.round((v.p[k] - lo[k]) / (hi[k] - lo[k]) * 65535), o + k * 2); B.writeInt8(Math.round(clamp(v.n[k], -1, 1) * 127), o + 6 + k); } B[o + 9] = v.slot * 8 + v.zone; B[o + 10] = Math.round(sqrt(v.shade) * 255); let left = 255; for (let k = 0; k < 4; k++) { const w = v.L[k]; B[o + 11 + k] = w ? w[0] : 0; const b = w ? k === v.L.length - 1 ? left : min(left, Math.round(w[1] * 255)) : 0; B[o + 15 + k] = b; left -= b; } });
  I.forEach((v, i) => B.writeUInt16LE(v, V.length * 19 + i * 2)); return { n: V.length, tris: I.length / 3, lo, hi, data: B.toString('base64') }; }
if (process.argv[1] && process.argv[1].endsWith('figure-make.mjs')) for (const [name, list] of [['figure', SUIT], ['boss', PLAIN]]) { const made = list.map(piece), out = { near: pack(made.map(m => m[0])), far: pack(made.map(m => m[1])) }; fs.writeFileSync(new URL(`../src/client/models/${name}.json`, import.meta.url), JSON.stringify(out)); console.log(name, 'near', out.near.n, 'points', out.near.tris, 'triangles; far', out.far.n, out.far.tris, '; file', JSON.stringify(out).length); }
