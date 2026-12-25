// The forest's shapes and the feel of speed, as plain numbers: no DOM and no WebGL, so node --test can run them (test/forest.test.mjs).
// render.js builds the trunks from trunkRadius and main.js reads speedFeel; the rules (src/sim) know nothing of either.

// a trunk's cross-section: SIDES points round it. The sim's trunk is a square box, and a hand or a rope's end sits on its faces, so the
// picture keeps to the box: flat faces bulged out by a few centimetres, corners rounded in by about a tenth of a metre, the top drawn in by 3 cm, and lit with round
// normals (render.js) so it reads as a round trunk. Near the ground the corners spread into roots; the faces barely do
export const SIDES = 16, BULGE = 0.04, TAPER = 0.03, ROOTS = 3, ROOT_SPREAD = 1.1, ROOT_FACE = 0.12;
// h: the box's half side (m); up: metres over the ground; frac: how far up the trunk, 0 to 1. The distance from the axis at angle a
export function trunkRadius(a, h, up = 10, frac = 0.5) {
  const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), p = 16, sq = 1 / Math.pow(Math.pow(c, p) + Math.pow(s, p), 1 / p); // a rounded square
  const face = Math.cos(2 * a) ** 2, corner = 1 - face, root = up < ROOTS ? (1 - up / ROOTS) ** 2 : 0;
  return h * sq + BULGE * face - TAPER * frac + root * (ROOT_SPREAD * corner + ROOT_FACE * face);
}

// what speed feels like: k from 0 at a jog to 1 at the speed a pull tops out at. fov: degrees added to the view; lines: how strong the
// speed lines are; wind: the wind's level. With the motion setting off there are no lines and no change of view, only the wind
export const FEEL = { from: 12, to: 40, fov: 10 };
export function speedFeel(speed, motion = true) {
  const k = Math.min(1, Math.max(0, (speed - FEEL.from) / (FEEL.to - FEEL.from))), e = k * k * (3 - 2 * k);
  return { k, fov: motion ? FEEL.fov * e : 0, lines: motion ? e : 0, wind: e };
}

/* the canopy: leaf masses, each [x, y, z, rx, ry, rz, owner] (owner: the index in boxes of the trunk or bough it grows on). A mass is a ball
   stretched by rx, ry, rz and dented by up to DENT (render.js). Every mass is wholly over the top of what it grows on (its bottom at least
   0.5 m above it), a forest trunk's within 6 m of its axis (a thicker trunk's crown is wider by as much), so leaves never cover a face a rope can catch on, a trunk's green top or a bough's back.
   boxes: { x, y, z, hx, hy, hz, part, seed }; r: a seeded random. big: one broad mass a trunk, drawn at every quality; small: the rest.
   A box with a seed (its star's number) draws its masses from a random of its own, so taking a felled tree out of the list leaves every other tree's crown as it was;
   each mass carries a seed of its own at [7], for its dents and its green */
// (tidy: keep CROWN: the tests hold the trees to it)
export const DENT = 1.16, CROWN = 6;
// a small seeded random (mulberry32), one a tree
export function treeRand(seed) { let a = (Math.imul(seed | 0, 2654435761) + 0x9e3779b9) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function canopyMasses(boxes, r0) {
  const big = [], small = [], own = b => b.seed != null ? treeRand(b.seed) : r0, tag = (m, r) => { m.push(Math.floor(r() * 1e9)); return m; };
  // a thicker trunk than the forest's own (3 m) carries a crown as much wider as it is thicker, up to 2.5 times: the hunt's lone trees, the deepwood's giant ones
  const grow = b => Math.min(2.5, Math.max(1, b.hx / 1.5));
  boxes.forEach((b, i) => { if (b.part !== 'trunk') return; const top = b.y + b.hy, r = own(b), g = grow(b);
    const rx = (4 + r()) * g, rz = (4 + r()) * g, ry = (2.4 + r() * 0.8) * (0.6 + 0.4 * g); big.push(tag([b.x, top + 0.5 + ry * DENT + r(), b.z, rx, ry, rz, i], r));
    const n = 3 + Math.floor(r() * 2), a0 = r() * 6.283;
    for (let k = 0; k < n; k++) { const a = a0 + k / n * 6.283 + r() * 0.5, d = (1 + r() * 1.5) * g, sx = (2 + r() * 0.8) * g, sz = (2 + r() * 0.8) * g, sy = (1.6 + r() * 0.8) * (0.6 + 0.4 * g);
      small.push(tag([b.x + Math.cos(a) * d, top + 0.5 + sy * DENT + r() * 2.5, b.z + Math.sin(a) * d, sx, sy, sz, i], r)); } });
  boxes.forEach((b, i) => { if (b.part !== 'bough') return; const r = own(b); // two small masses on the back of the bough, toward its free end. A bough runs along z (the forest's) or x (the wilds' too)
    const ax = b.hx > b.hz, A = ax ? 'x' : 'z', S = ax ? 'z' : 'x', hA = ax ? b.hx : b.hz;
    const t = boxes.reduce((best, o) => o.part === 'trunk' && Math.abs(o[S] - b[S]) < 0.5 && (!best || Math.abs(o[A] - b[A]) < Math.abs(best[A] - b[A])) ? o : best, null), out = t ? Math.sign(b[A] - t[A]) || 1 : 1, end = b[A] + out * hA;
    const g = t ? grow(t) : 1; // (a thick tree's bough carries fuller leaves, as its crown does)
    for (let k = 0; k < 2; k++) { const sy = (1.4 + r() * 0.5) * (0.6 + 0.4 * g), side = b[S] + (r() - 0.5), y = b.y + b.hy + 0.5 + sy * DENT + r() * 0.8, along = end - out * (1.5 + k * 2.5), rx = (2.2 + r() * 0.6) * g, rz = (2.2 + r() * 0.6) * g;
      small.push(tag(ax ? [along, y, side, rx, sy, rz, i] : [side, y, along, rx, sy, rz, i], r)); } });
  // two boughs can share a trunk: a mass that would reach into any trunk or bough is left out
  const clear = ([x, y, z, rx, ry, rz]) => !boxes.some(b => (b.part === 'trunk' || b.part === 'bough') && Math.abs(x - b.x) < rx * DENT + b.hx && Math.abs(y - b.y) < ry * DENT + b.hy && Math.abs(z - b.z) < rz * DENT + b.hz);
  return { big: big.filter(clear), small: small.filter(clear) };
}
