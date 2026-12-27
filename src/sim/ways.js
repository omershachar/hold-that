/* The way to one place from everywhere else in a room with a street: the room as squares of `CELL` metres, each as high as the top of what stands on it, and for each the seconds it takes to get to the one who is wanted (W.ways.cost).
   A step up a body's ledge high is walked, a wall is a rope to its top, and down is a jump. Made a piece a tick, so no tick is slow, and again as soon as it is done: a second behind at most.
   (A square has one height: what is under a roof is not on this map) */
import { V3 } from './constants.js';
import { W } from './ctx.js';
import { PLAY } from './playground.js';

export const CELL = 2, N = PLAY.size / CELL; const HALF = PLAY.size / 2, STEPUP = 2.1, ROPE = 120, A_TICK = 1800;
const clampC = v => Math.max(0, Math.min(N - 1, v));
export const cellAt = p => clampC(Math.floor((p.x + HALF) / CELL)) + N * clampC(Math.floor((p.z + HALF) / CELL));
export const cellPos = (c, out = V3()) => out.set((c % N + 0.5) * CELL - HALF, 0, (Math.floor(c / N) + 0.5) * CELL - HALF);
const heights = () => { const h = new Float64Array(N * N).fill(PLAY.floor), o = 0.35; for (const s of W.stars) for (let j = clampC(Math.ceil((s.min.z - o + HALF) / CELL - 0.5)); j < N && (j + 0.5) * CELL - HALF < s.max.z + o; j++) for (let i = clampC(Math.ceil((s.min.x - o + HALF) / CELL - 0.5)); i < N && (i + 0.5) * CELL - HALF < s.max.x + o; i++) { const c = i + N * j; if (s.max.y > h[c]) h[c] = s.max.y; } return h; };
// seconds from a square at height a to the next at height b, d metres off
export const stepCost = (a, b, d) => { const up = b - a; return d / 14 + (up > STEPUP ? up > ROPE ? Infinity : 1.2 + up / 9 : up > 0.4 ? 0.15 : up < -STEPUP ? 0.25 + Math.sqrt(-up / 10) * 0.6 : 0); };
// the highest top within r squares of a place
export function topAround(K, x, z, r) { const i0 = clampC(Math.floor((x + HALF) / CELL)), j0 = clampC(Math.floor((z + HALF) / CELL)); let m = -Infinity; for (let j = Math.max(0, j0 - r); j <= Math.min(N - 1, j0 + r); j++) for (let i = Math.max(0, i0 - r); i <= Math.min(N - 1, i0 + r); i++) if (K.h[i + N * j] > m) m = K.h[i + N * j]; return m; }
export const WAYS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function waysStep(goal) {
  let K = W.ways; if (!K) { K = { h: heights(), cost: new Float64Array(N * N), work: new Float64Array(N * N), heap: [], ready: false, busy: false }; Object.defineProperty(W, 'ways', { value: K, enumerable: false, configurable: true }); }
  const { h, heap } = K; if (!K.busy) { K.work.fill(Infinity); heap.length = 0; const c = cellAt(goal); K.work[c] = 0; heap.push([0, c]); K.busy = true; }
  const work = K.work; let n = 0;
  while (heap.length && n++ < (K.ready ? A_TICK : 1e9)) {
    const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= last[0]) break; heap[i] = heap[k]; i = k; } heap[i] = last; }
    const [t, c] = top; if (t > work[c]) continue; const x = c % N, z = (c - x) / N;
    // (from the goal outward: what it costs to come from there to here)
    for (const [dx, dz] of WAYS8) { const i = x + dx, j = z + dz; if (i < 0 || j < 0 || i >= N || j >= N) continue; const o = i + N * j; if (dx && dz) { const most = Math.max(h[o], h[c]) + 0.6; if (h[x + dx + N * z] > most || h[x + N * j] > most || Math.abs(h[o] - h[c]) > STEPUP) continue; }
      const v = t + stepCost(h[o], h[c], dx && dz ? CELL * 1.4142 : CELL); if (v < work[o]) { work[o] = v; let k = heap.length; const e = [v, o]; heap.push(e); while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= v) break; heap[k] = heap[p]; k = p; } heap[k] = e; } }
  }
  if (!heap.length) { K.work = K.cost; K.cost = work; K.ready = true; K.busy = false; }
}
