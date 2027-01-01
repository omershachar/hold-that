/* The way to one place from everywhere else in a room with a street: the room as squares of `CELL` metres, each as high as the top of what stands on it, and for each the seconds it takes to get to the one who is wanted (W.ways.cost).
   A step up a body's ledge high is walked, a wall is a rope to its top, and down is a jump. Made a piece a tick, so no tick is slow, and again as soon as it is done: a second behind at most.
   (A square has one height: what is under a roof is not on this map) */
import { pastCity } from './greattree.js';
import { V3, HX as HALF, HY, WAY_N as N } from './constants.js';
import { W } from './ctx.js';

// (N squares of CELL a side: as wide as the room that is stepped. In a room wider than WIDE only the squares within REACH of the goal are asked, so that one large city costs what one street does)
export { N }; export const CELL = 2; const WIDE = 128, REACH = 66, STEPUP = 2.1, ROPE = 120, A_TICK = 1800;
const clampC = v => Math.max(0, Math.min(N - 1, v));
export const cellAt = p => clampC(Math.floor((p.x + HALF) / CELL)) + N * clampC(Math.floor((p.z + HALF) / CELL));
export const cellPos = (c, out = V3()) => out.set((c % N + 0.5) * CELL - HALF, 0, (Math.floor(c / N) + 0.5) * CELL - HALF);
const heights = () => { const h = new Float64Array(N * N).fill(-HY), o = 0.35; for (const s of W.stars) if (!W.great || !pastCity(s)) for (let j = clampC(Math.ceil((s.min.z - o + HALF) / CELL - 0.5)); j < N && (j + 0.5) * CELL - HALF < s.max.z + o; j++) for (let i = clampC(Math.ceil((s.min.x - o + HALF) / CELL - 0.5)); i < N && (i + 0.5) * CELL - HALF < s.max.x + o; i++) { const c = i + N * j; if (s.max.y > h[c]) h[c] = s.max.y; } return h; };
// seconds from a square at height a to the next at height b, d metres off
export const stepCost = (a, b, d) => { const up = b - a; return d / 14 + (up > STEPUP ? up > ROPE ? Infinity : 1.2 + up / 9 : up > 0.4 ? 0.15 : up < -STEPUP ? 0.25 + Math.sqrt(-up / 10) * 0.6 : 0); };
// the highest top within r squares of a place
export function topAround(K, x, z, r) { const i0 = clampC(Math.floor((x + HALF) / CELL)), j0 = clampC(Math.floor((z + HALF) / CELL)); let m = -Infinity; for (let j = Math.max(0, j0 - r); j <= Math.min(N - 1, j0 + r); j++) for (let i = Math.max(0, i0 - r); i <= Math.min(N - 1, i0 + r); i++) if (K.h[i + N * j] > m) m = K.h[i + N * j]; return m; }
export const WAYS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

const newField = () => ({ cost: new Float64Array(N * N), work: new Float64Array(N * N), heap: [], ready: false, busy: false });
const NO_WAY = { ready: false, cost: null }, place = K => Object.defineProperty(W, 'ways', { value: K, enumerable: false, configurable: true });
// goal: a place, or a list of them (more than one player: the way to the nearest)
export function waysStep(goal) {
  let K = W.ways; if (K && K.lent) return; if (!K) { K = { h: heights(), ...newField() }; place(K); } if (!K.cost) Object.assign(K, newField());
  fill(K, K.h, goal, K.ready ? A_TICK : 1e9);
}
// a way of its own to each of several places (the flags of games.js): W.ways.to[name], never all in one tick, not even the first time
// reach: squares, where it has to be asked from farther off than that
export function wayTo(name, goal, reach) { let K = W.ways; if (K && K.lent) return K.to && K.to[name] || NO_WAY; /* (another world's, copy.js) */ if (!K) { K = { h: heights(), to: {} }; place(K); } if (!K.to) K.to = {}; const F = K.to[name] || (K.to[name] = newField()); fill(F, K.h, goal, A_TICK, reach); return F; }
function fill(K, h, goal, most, reach) {
  const { heap } = K; if (!K.busy) { K.work.fill(Infinity); heap.length = 0; for (const g of Array.isArray(goal) ? goal : [goal]) { const c = cellAt(g); if (K.work[c]) heap.push([0, c]); K.work[c] = 0; } K.busy = true;
    const far = reach ?? (N > WIDE ? REACH : N); let i0 = N, i1 = 0, j0 = N, j1 = 0; for (const [, c] of heap) { const i = c % N, j = (c - i) / N; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); } K.box = [Math.max(0, i0 - far), Math.min(N - 1, i1 + far), Math.max(0, j0 - far), Math.min(N - 1, j1 + far)]; }
  const work = K.work, [bx0, bx1, bz0, bz1] = K.box; let n = 0;
  while (heap.length && n++ < most) {
    const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= last[0]) break; heap[i] = heap[k]; i = k; } heap[i] = last; }
    const [t, c] = top; if (t > work[c]) continue; const x = c % N, z = (c - x) / N;
    // (from the goal outward: what it costs to come from there to here)
    for (const [dx, dz] of WAYS8) { const i = x + dx, j = z + dz; if (i < bx0 || j < bz0 || i > bx1 || j > bz1) continue; const o = i + N * j; if (dx && dz) { const most = Math.max(h[o], h[c]) + 0.6; if (h[x + dx + N * z] > most || h[x + N * j] > most || Math.abs(h[o] - h[c]) > STEPUP) continue; }
      const v = t + stepCost(h[o], h[c], dx && dz ? CELL * 1.4142 : CELL); if (v < work[o]) { work[o] = v; let k = heap.length; const e = [v, o]; heap.push(e); while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= v) break; heap[k] = heap[p]; k = p; } heap[k] = e; } }
  }
  if (!heap.length) { K.work = K.cost; K.cost = work; K.ready = true; K.busy = false; }
}
