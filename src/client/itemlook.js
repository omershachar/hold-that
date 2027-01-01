// A sword made from its data (src/sim/items.js): one geometry an item, in metres, the glove at 0 and the point `length` out along -Z where the rules have it, the edge up (+Y). No renderer in it: node can test it.
// Group 0 is the steel and the hilt, coloured by their points; group 1 the thin lit edge every blade in this game has
import * as THREE from 'three';

export const GUARD_AT = 0.122; // metres from the glove to the guard, as on the usual sword: the hands close on both alike
const STEPS = 18, THICK = 0.16, EDGE = 0.006; // (THICK: how thick the steel is, as a share of its width)
// how far along the blade (0 the guard, 1 the point), to its half width there: tapered evenly, then ground to the point over the last of it
const halfWidth = (L, u, blade) => { const tip = Math.min(0.5, Math.max(0.06, L.width * 1.8) / blade), w = L.width / 2 * (1 - L.taper * u); return u > 1 - tip ? w * Math.sqrt(Math.max(0, (1 - u) / tip)) : w; };
// the middle of the blade off the straight line from the guard to the point: a bow, so both its ends are where the rules have them
const bow = (L, u) => L.curve * 4 * u * (1 - u);
export function swordGeometry(it) {
  const L = it.look, P = [], C = [], blade = Math.max(0.05, it.length - GUARD_AT), c = new THREE.Color(); let cr = 1, cg = 1, cb = 1;
  const paint = (hex, k = 1) => { c.set(hex).multiplyScalar(k); cr = c.r; cg = c.g; cb = c.b; }, tri = (...p) => { for (const q of p) { P.push(...q); C.push(cr, cg, cb); } }, quad = (a, b, d, e) => { tri(a, d, b); tri(a, e, d); };
  // a ring of points carried on to the next, seen from outside; both rings go round the same way
  const skin = (a, b) => { for (let i = 0; i < a.length; i++) { const j = (i + 1) % a.length; quad(a[i], a[j], b[j], b[i]); } };
  const box = (x, y, z, at) => { const [X, Y] = [x / 2, y / 2], r = s => [[X, -Y, at + s * z / 2], [X, Y, at + s * z / 2], [-X, Y, at + s * z / 2], [-X, -Y, at + s * z / 2]], a = r(1), b = r(-1); skin(a, b); quad(a[3], a[2], a[1], a[0]); quad(b[0], b[1], b[2], b[3]); };
  const ring = (r, z, n = 10) => Array.from({ length: n }, (_, i) => { const t = i / n * Math.PI * 2; return [Math.cos(t) * r, Math.sin(t) * r, z]; });
  const at = u => { const w = halfWidth(L, u, blade), y = bow(L, u), z = -GUARD_AT - u * blade, t = Math.max(0.002, Math.min(0.009, L.width * THICK / 2)) * (w > 0 ? 1 : 0); return [[t, y - w * 0.3, z], [t * 0.4, y + w * 0.6, z], [0, y + w, z], [-t * 0.4, y + w * 0.6, z], [-t, y - w * 0.3, z], [0, y - w, z]]; };
  paint(L.color); for (let i = 0; i < STEPS; i++) skin(at(i / STEPS), at((i + 1) / STEPS));
  paint(L.grip.color); const g0 = -GUARD_AT, g1 = g0 + L.grip.length, n = Math.max(3, Math.round(L.grip.length / 0.022));
  for (let i = 0; i < n; i++) { const a = g0 + (g1 - g0) * i / n, b = g0 + (g1 - g0) * (i + 1) / n, m = (a + b) / 2; paint(L.grip.color, i % 2 ? 0.7 : 1); skin(ring(0.0165, b), ring(0.0185, m)); skin(ring(0.0185, m), ring(0.0165, a)); }
  paint(L.guard.color); if (L.guard.width > 0) box(0.03, L.guard.width, 0.022, g0 - 0.002);
  paint(L.pommel.color); if (L.pommel.size > 0) { const r = L.pommel.size, R = []; for (let i = 0; i <= 6; i++) { const t = i / 6 * Math.PI; R.push(ring(Math.sin(t) * r, g1 + r * 0.7 + Math.cos(t) * r)); } for (let i = 0; i < 6; i++) skin(R[i], R[i + 1]); }
  const steel = P.length / 3; paint('#ffffff');
  for (let i = 0; i < STEPS; i++) { const e = u => { const w = halfWidth(L, u, blade), y = bow(L, u) + w, z = -GUARD_AT - u * blade; return [[0.0022, y - EDGE * 0.7, z], [0, y + EDGE * 0.3, z], [-0.0022, y - EDGE * 0.7, z]]; }, a = e(i / STEPS), b = e((i + 1) / STEPS); skin(a, b); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); G.addGroup(0, steel, 0); G.addGroup(steel, P.length / 3 - steel, 1); G.computeVertexNormals(); return G;
}
// one geometry an item, whichever world it is in (a world read from a text has items of its own that say the same)
const made = new Map(), known = new WeakMap();
export function swordOfItem(it) { let g = known.get(it); if (!g) { const k = JSON.stringify(it); g = made.get(k); if (!g) made.set(k, g = swordGeometry(it)); known.set(it, g); } return g; }
