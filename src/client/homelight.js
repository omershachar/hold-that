/* The light in the penthouse (src/sim/penthouse.js), worked out once as the room is built and never again: what falls on a point from the dusk in the two sides of glass, from the lit recess in the ceiling, from the strips along the two walls and from the small lamps before them, each shaded by the furniture.
   The room is a plain box, so nothing but furniture stands between a lamp and a wall. Numbers only, no renderer: a test can ask it. Colours are linear */
import { HOME } from '../sim/penthouse.js';

// where the sun has just gone down: a way over the ground, as a unit, and how high it still is
const l = Math.hypot(0.42, 1); export const DUSK = { sun: [0.42 / l, 0.012, -1 / l], zenith: [0.035, 0.065, 0.17], mid: [0.2, 0.16, 0.3], low: [1.05, 0.4, 0.17], under: [0.07, 0.055, 0.065] };
// tray: the recess in the ceiling, its sides and how deep it is; lamp: its light's colour, and how strong each kind is. strip: along the top of the west and the south wall. spots: [x, z] of the small lamps
const [x0, x1] = HOME.x, [z0, z1] = HOME.z;
export const LAMPS = { warm: [1, 0.66, 0.38], tray: { x: [-4.6, 6.2], z: [-4.4, 3], up: 0.2, k: 2.1 }, strip: 3, spot: 3.4, spots: [...[-4.9, -1.9, 1.1, 4.1].map(z => [x0 + 0.75, z]), ...[-6.2, -3, 0.2, 3.4, 6.6].map(x => [x, z1 - 0.75])], fill: [0.2, 0.17, 0.15] };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
// the sky that way, [x, y, z] a unit: homeview.js has the same lines in its shader
export function skyAt([x, y, z]) {
  const S = DUSK.sun, g = Math.hypot(x, z) || 1, a = Math.max(0, (x * S[0] + z * S[2]) / g), h = Math.max(0, y); if (y < 0) return DUSK.under;
  return mix(mix(DUSK.zenith, DUSK.mid, Math.exp(-h * 3.2)), DUSK.low.map(v => v * (0.3 + 0.7 * a * a)), Math.exp(-h * 8));
}
// every lamp as points: p, the way it shines (n; null: every way), and its colour times its size
const LIGHTS = (() => {
  const out = [], put = (p, n, c, k, sky) => out.push({ p, n, c: c.map(v => v * k), sky }), W = LAMPS.warm, T = LAMPS.tray, H = HOME.h;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) { const y = H * (j + 0.5) / 3; put([x0 + (i + 0.5) * (x1 - x0) / 12, y, z0], [0, 0, 1], [1, 1, 1], (x1 - x0) / 12 * H / 3, true); put([x1, y, z0 + (i + 0.5) * (z1 - z0) / 12], [-1, 0, 0], [1, 1, 1], (z1 - z0) / 12 * H / 3, true); }
  const nx = 9, nz = 6, dx = (T.x[1] - T.x[0]) / nx, dz = (T.z[1] - T.z[0]) / nz; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const e = Math.min(i, nx - 1 - i, j, nz - 1 - j); put([T.x[0] + (i + 0.5) * dx, H, T.z[0] + (j + 0.5) * dz], [0, -1, 0], W, T.k * dx * dz * (e ? 0.35 : 0.75)); }
  for (let i = 0; i < 20; i++) { put([x0 + 0.16, H - 0.05, z0 + (i + 0.5) * (z1 - z0) / 20], null, W, LAMPS.strip * 0.09 * (z1 - z0) / 20); put([x0 + (i + 0.5) * (x1 - x0) / 20, H - 0.05, z1 - 0.16], null, W, LAMPS.strip * 0.09 * (x1 - x0) / 20); }
  for (const [x, z] of LAMPS.spots) out.push({ p: [x, H - 0.02, z], n: [0, -1, 0], c: W.map(v => v * LAMPS.spot), spot: true });
  return out;
})();
// is there a box of `solid` ([x, y, z, sx, sy, sz]) between a and b? skip: one not asked
function shaded(a, b, solid, skip) {
  for (let i = 0; i < solid.length; i++) { if (i === skip) continue; const s = solid[i]; let t0 = 0, t1 = 1; for (let k = 0; k < 3 && t0 <= t1; k++) { const d = b[k] - a[k], lo = s[k] - s[k + 3] / 2 - a[k], hi = s[k] + s[k + 3] / 2 - a[k]; if (Math.abs(d) < 1e-9) { if (lo > 0 || hi < 0) t1 = -1; } else { const u = lo / d, v = hi / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } } if (t0 <= t1) return true; }
  return false;
}
// how open a point is to the room: ways out of it that meet no furniture within a metre (the soft dark where a thing stands on the floor)
const WAYS = Array.from({ length: 20 }, (_, i) => { const r = Math.sqrt((i + 0.5) / 20), t = i * 2.39996; return [r * Math.cos(t), r * Math.sin(t), Math.sqrt(1 - r * r)]; });
/* what falls on the point p of a face that looks along n (both [x, y, z]): [r, g, b], so that a face of colour c is seen as c times that. solid: the boxes that stand in the room, skip: the one p is on */
export function lightAt(p, n, solid = [], skip = -1) {
  const q = p.map((v, i) => v + n[i] * 0.015), t = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], u = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]], ul = Math.hypot(...u), U = u.map(v => v / ul), V = [n[1] * U[2] - n[2] * U[1], n[2] * U[0] - n[0] * U[2], n[0] * U[1] - n[1] * U[0]];
  let open = 1; if (solid.length) { let hit = 0; for (const [a, b, c] of WAYS) if (shaded(q, q.map((v, i) => v + (U[i] * a + V[i] * b + n[i] * c) * 1.1), solid, skip)) hit++; open = 1 - hit / WAYS.length; }
  const out = LAMPS.fill.map(v => v * (0.12 + 0.88 * open) * (n[1] < -0.5 ? 1.15 : 1));
  for (const L of LIGHTS) {
    const d = L.p.map((v, i) => v - q[i]), r2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], r = Math.sqrt(r2), c0 = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / r; if (c0 <= 0) continue;
    const c1 = L.n ? -(d[0] * L.n[0] + d[1] * L.n[1] + d[2] * L.n[2]) / r : 1; if (c1 <= 0) continue;
    // (a lamp is as large as the piece of it this point stands for, so nothing near it burns out)
    let k = L.spot ? c0 * Math.max(0, (c1 - 0.55) / 0.45) ** 1.5 / (r2 + 0.3) / Math.PI : c0 * c1 / (r2 + (L.n ? 0.45 : 0.3)) / Math.PI; if (k < 1e-5 || solid.length && shaded(q, L.p, solid, skip)) continue;
    const c = L.sky ? skyAt([d[0] / r, d[1] / r, d[2] / r]) : L.c, w = L.sky ? L.c[0] * 1.5 : 1; for (let i = 0; i < 3; i++) out[i] += c[i] * w * k;
  }
  return out;
}
