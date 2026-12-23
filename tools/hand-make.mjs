// Makes the gloved hand of handmodel.js once (src/client/models/hand.json): the hand is grown round its bones as one smooth shape, the glove's guard, pads, folds and cuff laid on it, then covered in points
// about CELL apart, each with a shade and the bones it follows. Run it after changing a number here or in handmodel.js:  node tools/hand-make.mjs
import * as THREE from 'three'; import fs from 'node:fs'; import { FINGERS, THUMB, POSES, newBones, poseBones } from '../src/client/handmodel.js';
const CELL = 0.003, V = (x, y, z) => new THREE.Vector3(x, y, z), B = poseBones(POSES.bind, newBones()), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
// a bone's own shape: a cone with round ends. H: how far along, and from it, the last one asked was
const H = { t: 0, d: 0 };
const cone = (x, y, z, a, b, r0, r1) => { const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, px = x - a.x, py = y - a.y, pz = z - a.z, t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); H.t = t; return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (r0 + (r1 - r0) * t); };
const egg = (x, y, z, c, r) => { const a = (x - c.x) / r.x, b = (y - c.y) / r.y, d = (z - c.z) / r.z, k = Math.hypot(a, b, d); return (k - 1) * Math.min(r.x, r.y, r.z); };
const slab = (x, y, z, c, h, r) => { const a = Math.abs(x - c.x) - h.x + r, b = Math.abs(y - c.y) - h.y + r, d = Math.abs(z - c.z) - h.z + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r; };
const chain = (i, len) => [0, 1, 2].map(j => ({ a: B[i + j].p, b: B[i + j].p.clone().addScaledVector(B[i + j].d, len[j]), d: B[i + j].d }));
const F = FINGERS.map((f, i) => { const s = chain(1 + i * 3, f.len); for (const o of s) o.up = V(0, 1, 0).addScaledVector(o.d, -o.d.y).normalize(); return { ...f, s, w: V(f.at.x * 0.66, 0.001, 0.05) }; }), T = { ...THUMB, s: chain(13, THUMB.len) };
// the thumb's back faces out and up, away from the palm
for (const o of T.s) { o.up = V(-0.62, 0.78, -0.1); o.up.addScaledVector(o.d, -o.up.dot(o.d)).normalize(); }
const SH = { cloth: 0.95, palm: 0.5, pad: 0.66, guard: 0.3, strap: 0.42, cuff: 0.62, fold: 0.7 };
const R = { shade: 0, part: 0, rigid: 0 }; // what the last point asked was on
// a finger: three cones, a knuckle at each joint, folds over the middle one, a pad on the back of each bone, leather on the inside
function digit(x, y, z, D, thumb) {
  let d = 1, best = 1, j0 = 0, t0 = 0; for (let j = 0; j < 3; j++) { const s = D.s[j], q = cone(x, y, z, s.a, s.b, D.r[j], D.r[j + 1]); if (q < best) { best = q; j0 = j; t0 = H.t; } d = smin(d, q, 0.0035); if (j) d = smin(d, Math.hypot(x - s.a.x, y - s.a.y, z - s.a.z) - D.r[j] * 1.04, 0.003); }
  const s = D.s[j0], cx = x - s.a.x - (s.b.x - s.a.x) * t0, cy = y - s.a.y - (s.b.y - s.a.y) * t0, cz = z - s.a.z - (s.b.z - s.a.z) * t0, l = Math.hypot(cx, cy, cz) || 1, up = (cx * s.up.x + cy * s.up.y + cz * s.up.z) / l, L = D.len[j0]; let shade = up < -0.12 ? SH.palm : SH.cloth;
  if (j0 < 2 || thumb) { const lo = j0 ? 0.3 : thumb ? 0.55 : 0.42, hi = 0.8, on = ss(lo - 0.02, lo + 0.06, t0) * (1 - ss(hi - 0.06, hi + 0.02, t0)) * ss(0.36, 0.5, up); d -= 0.0017 * on; if (on > 0.5) shade = SH.pad; } // the pad
  for (let j = 1; j < 3; j++) { const J = D.s[j], a = (x - J.a.x) * (J.d.x + D.s[j - 1].d.x) + (y - J.a.y) * (J.d.y + D.s[j - 1].d.y) + (z - J.a.z) * (J.d.z + D.s[j - 1].d.z), k = a / 1.9; if (Math.abs(k) < 0.0085 && up > 0) { d += 0.0005 * (1 - Math.cos(k / 0.0085 * Math.PI * 2)) * ss(0, 0.4, up); shade = SH.fold; } }
  if (j0 === 2) { const k = Math.abs(t0 - 0.3) * L; d += 0.0008 * (1 - ss(0.0006, 0.0018, k)); if (t0 > 0.3 && up < 0.3) shade = SH.palm; if (k < 0.0012) shade = SH.fold; } // the seam round the end
  R.shade = shade; return d;
}
const KN = F.map(f => f.at.clone().add(V(0, 0.0082, 0.0015)));
function hand(x, y, z) {
  // the palm: a bone to each knuckle, the flesh of the hand under them, the heel and the ball of the thumb
  let p = 1; F.forEach((f, i) => { p = smin(p, cone(x, y, z, f.w, f.at, 0.0125, f.r[0] * 1.05), 0.012); }); p = smin(p, egg(x, y, z, V(0.002, -0.0075, -0.006), V(0.034, 0.0135, 0.043)), 0.010);
  p = smin(p, cone(x, y, z, V(0.0250, -0.0075, 0.0360), V(0.0285, -0.0060, -0.0180), 0.0150, 0.0118), 0.012); const wx = x / 0.0285, wy = (y + 0.001) / 0.0205; let w = Math.max((Math.hypot(wx, wy) - 1) * 0.0225, 0.028 - z, z - 0.1); p = smin(p, w, 0.012);
  let d = p, shade = y < -0.004 - 0.1 * Math.max(0, Math.abs(x) - 0.026) ? SH.palm : SH.cloth, part = 0, rigid = 0;
  // the back: a raised panel with a line down each side
  { const on = ss(-0.028, -0.024, z) * (1 - ss(0.026, 0.031, z)) * (1 - ss(0.019, 0.0225, Math.abs(x + 0.002))) * ss(0.004, 0.008, y); d -= 0.0011 * on; if (on > 0.5) shade = SH.pad; }
  let best = 1; F.forEach((f, i) => { const q = digit(x, y, z, f, false), sh = R.shade, m = smin(p, q, 0.0075); if (m < d) d = m; if (q < best) { best = q; if (q < p + 0.0005) shade = sh; if (q < p + 0.012) part = 1 + i; } });
  { const q = digit(x, y, z, T, true), sh = R.shade, m = smin(d, q, 0.0125); if (q < best && q < p + 0.012) part = 5; if (q < Math.min(best, p) + 0.0004) shade = sh; d = m; }
  // the guard over the knuckles: a hard bar with a dome on each
  let g = 1; for (let i = 0; i < 4; i++) { g = smin(g, egg(x, y, z, KN[i], V(0.0098, 0.0072, 0.0118)), 0.002); if (i) g = smin(g, cone(x, y, z, KN[i - 1], KN[i], 0.0052, 0.0052), 0.003); } if (g < d) { shade = SH.guard; part = 0; rigid = 1; } d = Math.min(d, g);
  // the cuff, and the strap that shuts it
  { const e = V2 => (Math.hypot(x / V2[0], (y + 0.001) / V2[1]) - 1) * V2[1], c = smax(e([0.0322, 0.0242]), Math.max(0.047 - z, z - 0.103), 0.003), t = smax(e([0.0342, 0.0262]), Math.abs(z - 0.064) - 0.0085, 0.003), b = slab(x, y, z, V(0.006, 0.0245, 0.063), V(0.0125, 0.0028, 0.0070), 0.0012); if (c < d) { shade = SH.cuff; rigid = 1; part = 0; } d = Math.min(d, c); if (t < d) { shade = SH.strap; rigid = 1; part = 0; } d = Math.min(d, t); if (b < d) { shade = SH.guard; rigid = 1; part = 0; } d = Math.min(d, b); }
  R.shade = shade; R.part = part; R.rigid = rigid; return d;
}
// the points: one in every cell the surface goes through, drawn onto it
const lo = V(-0.105, -0.115, -0.125), hi = V(0.056, 0.036, 0.108), N = [0, 1, 2].map(k => Math.ceil((hi.getComponent(k) - lo.getComponent(k)) / CELL) + 1), at = (i, j, k) => i + N[0] * (j + N[1] * k), G = new Float32Array(N[0] * N[1] * N[2]);
for (let k = 0; k < N[2]; k++) for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++) G[at(i, j, k)] = hand(lo.x + i * CELL, lo.y + j * CELL, lo.z + k * CELL);
const id = new Int32Array(G.length).fill(-1), P = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], grad = (p, e = 0.0004) => V(hand(p.x + e, p.y, p.z) - hand(p.x - e, p.y, p.z), hand(p.x, p.y + e, p.z) - hand(p.x, p.y - e, p.z), hand(p.x, p.y, p.z + e) - hand(p.x, p.y, p.z - e)).multiplyScalar(0.5 / e);
for (let k = 0; k + 1 < N[2]; k++) for (let j = 0; j + 1 < N[1]; j++) for (let i = 0; i + 1 < N[0]; i++) { const c = [0, 1, 2, 3, 4, 5, 6, 7].map(q => G[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]); let n = 0, X = 0, Y = 0, Z = 0;
  for (const [a, b] of E) if (c[a] < 0 !== c[b] < 0) { const t = c[a] / (c[a] - c[b]); n++; X += (a & 1) + ((b & 1) - (a & 1)) * t; Y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; Z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; }
  if (!n) continue; const p = V(lo.x + (i + X / n) * CELL, lo.y + (j + Y / n) * CELL, lo.z + (k + Z / n) * CELL), was = p.clone(); for (let s = 0; s < 3; s++) { const g = grad(p), l = g.lengthSq(); if (l > 0.05) p.addScaledVector(g, clamp(-hand(p.x, p.y, p.z) / l, -0.001, 0.001)); } if (p.distanceTo(was) > CELL * 0.7) p.lerpVectors(was, p, CELL * 0.7 / p.distanceTo(was)); id[at(i, j, k)] = P.push(p) - 1; }
const I = [], quad = (a, b, c, d, f) => { if (f) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
for (let k = 1; k + 1 < N[2]; k++) for (let j = 1; j + 1 < N[1]; j++) for (let i = 1; i + 1 < N[0]; i++) { const s = G[at(i, j, k)] < 0;
  if (s !== G[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s); if (s !== G[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s); if (s !== G[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s); }
// the bones each point follows: along its own finger from the knuckle out, half and half at a joint
const n = P.length, W = P.map(() => new Float32Array(16)), shade = new Uint8Array(n), nor = P.map(p => grad(p).normalize()), stiff = new Uint8Array(n);
P.forEach((p, i) => { hand(p.x, p.y, p.z); shade[i] = Math.round(R.shade * 255); const f = R.part, w = W[i]; stiff[i] = R.rigid; if (!f || R.rigid) { w[0] = 1; return; } const D = f === 5 ? T : F[f - 1], b0 = 1 + (f - 1) * 3; let left = 1, at0 = 0;
  for (let j = 0; j < 3; j++) { const J = D.s[j], prev = j ? D.s[j - 1].d : f === 5 ? V(-0.2, 0.1, -1).normalize() : V(0, 0, -1), nn = J.d.clone().add(prev).normalize(), b = j ? 0.0052 : f === 5 ? 0.014 : 0.0095, s = ss(-b, b, p.clone().sub(J.a).dot(nn)); w[at0] += left * (1 - s); left *= s; at0 = b0 + j; } w[at0] += left; });
const near = P.map(() => new Set()); for (let i = 0; i < I.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { near[I[i + a]].add(I[i + b]); near[I[i + b]].add(I[i + a]); }
for (let s = 0; s < 3; s++) { const was = W.map(w => w.slice()); for (let i = 0; i < n; i++) if (!stiff[i]) { const l = [...near[i]].filter(j => !stiff[j]); if (l.length) for (let b = 0; b < 16; b++) { let m = 0; for (const j of l) m += was[j][b]; W[i][b] = was[i][b] * 0.5 + m / l.length * 0.5; } } }
const buf = Buffer.alloc(n * 13 + I.length * 2), box = new THREE.Box3().setFromPoints(P); if (n > 65535) throw new Error('too many points');
P.forEach((p, i) => { const o = i * 13; for (let k = 0; k < 3; k++) { buf.writeUInt16LE(Math.round((p.getComponent(k) - box.min.getComponent(k)) / (box.max.getComponent(k) - box.min.getComponent(k)) * 65535), o + k * 2); buf.writeInt8(Math.round(clamp(nor[i].getComponent(k), -1, 1) * 127), o + 6 + k); }
  const r = [...W[i]].map((w, b) => [w, b]).sort((a, b) => b[0] - a[0]); buf[o + 9] = shade[i]; buf[o + 10] = r[0][1]; buf[o + 11] = r[1][1]; buf[o + 12] = Math.round(r[0][0] / (r[0][0] + r[1][0]) * 255); });
I.forEach((v, i) => buf.writeUInt16LE(v, n * 13 + i * 2));
fs.writeFileSync(new URL('../src/client/models/hand.json', import.meta.url), JSON.stringify({ n, tris: I.length / 3, lo: box.min.toArray().map(v => +v.toFixed(6)), hi: box.max.toArray().map(v => +v.toFixed(6)), data: buf.toString('base64') }) + '\n'); console.log(n, 'points,', I.length / 3, 'triangles,', Math.round(buf.length / 1024), 'KB');
