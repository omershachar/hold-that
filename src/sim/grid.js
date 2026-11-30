// A world's boxes (its stars) in a uniform grid over the ground plane, x and z, so a question about one place asks the few boxes near it instead of every box in the room.
// Built once for a world's list of stars, and again only when that list is replaced or grows (a test that swaps w.stars). A star may move up and down (a giant that is down
// sinks), never across: the grid does not see y. Every query here answers with candidates only; the caller runs the same test it ran on every star, in the same order
// where order decides a tie, so an indexed answer is the full loop's answer to the last bit (test/wilds.test.mjs compares them).
import { GRID } from './constants.js';

// the grid of world w's stars, built on first use
export const gridOf = w => gridOfList(w.stars);
// the grid of any list of boxes (the stars, or an army's cover), kept beside the list itself and not on the world, so nothing that walks a world's fields (a recording, a snapshot) carries it
const grids = new WeakMap();
export function gridOfList(list) { let g = grids.get(list); if (!g || g.n !== list.length) { g = build(list); grids.set(list, g); } return g; }
function build(stars) {
  const cs = GRID.cell; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const st of stars) { if (st.min.x < x0) x0 = st.min.x; if (st.max.x > x1) x1 = st.max.x; if (st.min.z < z0) z0 = st.min.z; if (st.max.z > z1) z1 = st.max.z; }
  if (!stars.length) { x0 = z0 = 0; x1 = z1 = cs; }
  const nx = Math.max(1, Math.ceil((x1 - x0) / cs)), nz = Math.max(1, Math.ceil((z1 - z0) / cs)), cells = new Array(nx * nz);
  for (let i = 0; i < cells.length; i++) cells[i] = [];
  const g = { stars, n: stars.length, cs, x0, z0, x1, z1, nx, nz, cells, all: stars.map((st, k) => k), small: stars.length < GRID.least, mark: new Uint32Array(stars.length), stamp: 0 };
  g.maxH = stars.reduce((m, st) => Math.max(m, st.h.x, st.h.y, st.h.z), 0); // the largest half size of any box in it (nearestStar)
  // in order of the star's place in the list, so each cell's list is already sorted
  stars.forEach((st, k) => { const i0 = ix(g, st.min.x), i1 = ix(g, st.max.x), k0 = iz(g, st.min.z), k1 = iz(g, st.max.z); for (let c = k0; c <= k1; c++) for (let i = i0; i <= i1; i++) cells[c * nx + i].push(k); });
  return g;
}
// the cell a coordinate falls in; anything off the grid counts as in its edge cell, on both sides of a question, so the edge is never a hole
const ix = (g, x) => { const i = Math.floor((x - g.x0) / g.cs); return i < 0 ? 0 : i >= g.nx ? g.nx - 1 : i; };
const iz = (g, z) => { const k = Math.floor((z - g.z0) / g.cs); return k < 0 ? 0 : k >= g.nz ? g.nz - 1 : k; };
const nextStamp = g => { if (++g.stamp >= 0xffffffff) { g.mark.fill(0); g.stamp = 1; } return g.stamp; };

// every star whose footprint meets the rectangle [ax, bx] x [az, bz], each once and in the order of the list. Returns a cell's own list or `out`: read it, never change it
export function near(g, ax, az, bx, bz, out) {
  if (GRID.off || g.small) return g.all;
  const i0 = ix(g, ax), i1 = ix(g, bx), k0 = iz(g, az), k1 = iz(g, bz);
  if (i0 === i1 && k0 === k1) return g.cells[k0 * g.nx + i0];
  const st = nextStamp(g), mark = g.mark; let n = 0, lo = Infinity, hi = -1;
  for (let c = k0; c <= k1; c++) for (let i = i0; i <= i1; i++) { const cell = g.cells[c * g.nx + i]; for (let j = 0; j < cell.length; j++) { const k = cell[j]; if (mark[k] !== st) { mark[k] = st; out[n++] = k; if (k < lo) lo = k; if (k > hi) hi = k; } } }
  // in the order of the list, with nothing allocated: read the marks back over the span the stars found cover when it is short, or else put each in its place
  if (hi - lo < 4 * n) { n = 0; for (let k = lo; k <= hi; k++) if (mark[k] === st) out[n++] = k; }
  else for (let a = 1; a < n; a++) { const k = out[a]; let b = a - 1; while (b >= 0 && out[b] > k) { out[b + 1] = out[b]; b--; } out[b + 1] = k; }
  out.length = n; return out;
}
// does the rectangle cover every cell (so `near` gave every star)?
export const coversAll = (g, ax, az, bx, bz) => ax <= g.x0 && az <= g.z0 && bx >= g.x1 && bz >= g.z1;

// along a ray from o in direction d: fn(k, t) for each star whose footprint comes within pad of the ray's track over the ground between 0 and t, each once and in no set order,
// in pieces from o outward; fn returns the t to go on to (smaller once it has found something), and the walk stops when it is past it. Returns the last t.
// A hit at th <= t on a star is a point of that star on the track, so the piece of track that holds th has met the star: nothing that could answer is missed
export function alongRay(g, o, d, t, pad, fn) {
  const h = Math.max(Math.abs(d.x), Math.abs(d.z)), step = h > 1e-9 ? g.cs / h : Infinity, st = nextStamp(g), mark = g.mark; let ta = 0;
  if (!(t < Infinity) || GRID.off || g.small) { for (let k = 0; k < g.n; k++) t = fn(k, t); return t; } // a ray with no end: every star
  for (;;) {
    const tb = Math.min(ta + step, t), xa = o.x + d.x * ta, xb = o.x + d.x * tb, za = o.z + d.z * ta, zb = o.z + d.z * tb;
    const i0 = ix(g, Math.min(xa, xb) - pad), i1 = ix(g, Math.max(xa, xb) + pad), k0 = iz(g, Math.min(za, zb) - pad), k1 = iz(g, Math.max(za, zb) + pad);
    for (let c = k0; c <= k1; c++) for (let i = i0; i <= i1; i++) { const cell = g.cells[c * g.nx + i]; for (let j = 0; j < cell.length; j++) { const k = cell[j]; if (mark[k] !== st) { mark[k] = st; t = fn(k, t); } } }
    if (tb >= t) return t; ta = tb;
  }
}
