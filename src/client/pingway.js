// The way to a place in the city, for a ping (ping.js draws it): which places there are, and the line to one of them, over the streets and roofs from wherever he stands. It reads the world and writes nothing in it. No DOM and no renderer: node --test runs it.
import { V3, R, HX, HY, OPEN, MAPS, stepCost, pastCity, GREAT } from '../sim/index.js';

const CELL = 2, OVER = 1.1, CLEAR = 0.6, EVEN = 0.6, STEP = 2.1, DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/* Every place of this world he can be shown the way to, from the world's own data: the games on the roofs, the giant buildings an arena stands in, the police's car. A new row in ROOFS.spots or OPEN.halls is on the phone with no more said. None in a world with none of them.
   at: one place, or a door each. there(s): he has arrived */
export function pingPlaces(w) {
  if (!w || !w.games && !w.halls && !w.car) return []; const L = [];
  if (w.games) for (const S of w.games.spots) L.push({ id: S.id, at: [V3().fromArray(S.at)], there: s => Math.hypot(s.pos.x - S.at[0], s.pos.z - S.at[2]) < S.ring && Math.abs(s.pos.y - S.at[1]) < 3 });
  if (w.halls) for (const S of OPEN.halls) L.push({ id: S.map, name: MAPS[S.map], icon: 'room-' + S.map, at: [-1, 1].map(k => V3(S.at[0], OPEN.floor + R, S.at[1] + k * (S.side[1] + 4))), there: () => !!w.inner });
  if (w.car) L.push({ id: 'ride', at: [w.car.pos], live: true, there: s => !!s.drives });
  if (w.gorilla && w.gorilla.banana && w.gorilla.banana.by < 0 && w.tick >= w.gorilla.banana.back) { const at = w.gorilla.banana.at; L.push({ id: 'banana', at: [at], there: s => s.pos.distanceTo(at) < 4 }); } // (where it hangs: gorilla.js)
  if (w.gorilla && w.gorilla.home) { const h = w.gorilla.home, at = V3(h.x - 9, OPEN.floor + R, h.z); L.push({ id: 'ape', at: [at], there: s => Math.hypot(s.pos.x - h.x, s.pos.z - h.z) < 14 }); } // (the foot of her tree)
  // (the map of the way ends with the city, so its goal is where the land joins that; sign: where the place itself is, the foot of the tree)
  if (w.great) { const [x, z] = GREAT.tree.at, foot = V3(x - GREAT.tree.wide[0] / 2 - 46, GREAT.floor + R, z); L.push({ id: 'great', at: [JOIN.clone()], sign: [foot], there: s => Math.hypot(s.pos.x - x, s.pos.z - z) < foot.distanceTo(V3(x, foot.y, z)) + 3 }); }
  return L;
}
const JOIN = V3(OPEN.size / 2 - 1, GREAT.floor + R, GREAT.tree.at[1]);
export const nearDoor = (at, p) => at.reduce((a, b) => b.distanceToSquared(p) < a.distanceToSquared(p) ? b : a);

// the city as squares, each as high as the top of what stands on it (as the police see it: sim/ways.js, whose own are the rules' and are left alone)
export function makeGround(w) {
  const n = Math.round(HX * 2 / CELL), hx = HX, h = new Float32Array(n * n).fill(-HY), o = 0.35, c0 = v => Math.max(0, Math.min(n - 1, Math.ceil((v - o + hx) / CELL - 0.5)));
  for (const s of w.stars) { if (!s.min || w.great && pastCity(s)) continue; for (let j = c0(s.min.z); j < n && (j + 0.5) * CELL - hx < s.max.z + o; j++) for (let i = c0(s.min.x); i < n && (i + 0.5) * CELL - hx < s.max.x + o; i++) if (s.max.y > h[i + n * j]) h[i + n * j] = s.max.y; }
  if (w.map === 'opencity') { const top = OPEN.floor - OPEN.water; for (let i = 0; i < h.length; i++) if (h[i] < top) h[i] = top; } // (over the river the line runs on the water)
  const at = v => Math.max(0, Math.min(n - 1, Math.floor((v + hx) / CELL)));
  return { n, h, cell: p => at(p.x) + n * at(p.z), x: c => (c % n + 0.5) * CELL - hx, z: c => (Math.floor(c / n) + 0.5) * CELL - hx };
}
// may one go from square c to its neighbour that way: not across the corner of a wall
function next(G, c, dx, dz) { const { n, h } = G, x = c % n + dx, z = (c - c % n) / n + dz; if (x < 0 || z < 0 || x >= n || z >= n) return -1; const o = x + n * z; if (dx && dz) { const m = Math.max(h[o], h[c]) + 0.6; if (h[c + dx] > m || h[c + n * dz] > m || Math.abs(h[o] - h[c]) > STEP) return -1; } return o; }
/* The seconds from every square to the place, a slice at a time so that no picture waits for it: go(ms) until done. cost is Infinity where it has not come yet */
export function makeField(G, goals, clock = () => performance.now()) {
  const cost = new Float64Array(G.n * G.n).fill(Infinity), heap = [], F = { G, cost, goals: goals.map(g => g.clone()), done: false, go };
  const push = (v, c) => { let k = heap.length; const e = [v, c]; heap.push(e); while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= v) break; heap[k] = heap[p]; k = p; } heap[k] = e; };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= last[0]) break; heap[i] = heap[k]; i = k; } heap[i] = last; } return top; };
  for (const g of goals) { cost[G.cell(g)] = 0; push(0, G.cell(g)); }
  function go(ms = Infinity) { const end = clock() + ms; for (let i = 1; heap.length; i++) { if (i % 256 === 0 && clock() > end) return false; const [t, c] = pop(); if (t > cost[c]) continue;
    for (const [dx, dz] of DIRS) { const o = next(G, c, dx, dz); if (o < 0) continue; const v = t + stepCost(G.h[o], G.h[c], dx && dz ? CELL * 1.4142 : CELL); if (v < cost[o]) { cost[o] = v; push(v, o); } } } return F.done = true; }
  return F;
}
// does a straight line pass over everything between
function open(G, a, b) { const l = Math.hypot(b.x - a.x, b.z - a.z), k = Math.ceil(l); for (let i = 0; i <= k; i++) { const u = k ? i / k : 0, d = u * l; if (d < 1.5 || l - d < 1.5) continue; const c = G.cell({ x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u }); if (a.y + (b.y - a.y) * u < G.h[c] + CLEAR) return false; } return true; }
/* The line from him to the place, as points: down the field square by square, up and down the walls it meets, then drawn tight. far: metres of it, enough to follow. Null while the field has not reached him */
export function routeFrom(F, from, far = 170) {
  const { G, cost } = F, { h } = G; let c = G.cell(from);
  if (h[c] > from.y + 1) { let best = c, bv = Infinity; for (const [dx, dz] of DIRS) { const x = c % G.n + dx, z = (c - c % G.n) / G.n + dz; if (x < 0 || z < 0 || x >= G.n || z >= G.n) continue; const o = x + G.n * z; if (h[o] <= from.y + 1 && cost[o] < bv) { bv = cost[o]; best = o; } } c = best; } // (against a wall his square is the wall's)
  if (cost[c] === Infinity) return null; const P = [from.clone()], at = (o, y) => V3(G.x(o), y + OVER, G.z(o)); let long = 0;
  while (cost[c] > 0 && long < far) { let b = -1, bv = Infinity; for (const [dx, dz] of DIRS) { const o = next(G, c, dx, dz); if (o < 0 || cost[o] >= cost[c]) continue; const v = cost[o] + stepCost(h[c], h[o], dx && dz ? CELL * 1.4142 : CELL); if (v < bv) { bv = v; b = o; } } if (b < 0) break;
    const up = h[b] - h[c]; if (up > EVEN) P.push(at(c, h[b])); else if (up < -EVEN) P.push(at(b, h[c])); P.push(at(b, h[b])); long += CELL + Math.abs(up); c = b; }
  if (cost[c] === 0) P.push(nearDoor(F.goals, P[P.length - 1]).clone());
  const T = [P[0]]; for (let i = 0; i < P.length - 1;) { let j = P.length - 1; while (j > i + 1 && !open(G, P[i], P[j])) j--; T.push(P[j]); i = j; } return T;
}
/* The line to a place in a world with the land of the Great Tree, which no square lies on: over the city by the squares to where the land joins it, and from there straight on; the same the other way for one who stands on the land */
export function routeTo(F, place, from, great) {
  const out = great && from.x > JOIN.x; if (out && place.sign) return [from.clone(), place.sign[0].clone()];
  const P = routeFrom(F, out ? JOIN : from); if (!P) return null; if (out) P.unshift(from.clone()); if (place.sign && P[P.length - 1].distanceToSquared(place.at[0]) < 0.01) P.push(place.sign[0].clone()); return P;
}
// the line leaves him the way he looks and turns round into the way there, so that he sees it whichever way he faces
export function bend(P, look, ahead = 5, reach = 7) {
  const a = P[0], d = P[1].clone().sub(a), l = d.length(); if (l < reach * 1.5 || d.dot(look) / l > 0.8) return P;
  const b = a.clone().addScaledVector(d, reach / l), m = a.clone().addScaledVector(look, ahead), out = [a]; m.y = Math.max(m.y, Math.min(a.y, b.y)); for (let i = 1; i <= 8; i++) { const u = i / 8, v = 1 - u; out.push(V3(v * v * a.x + 2 * v * u * m.x + u * u * b.x, v * v * a.y + 2 * v * u * m.y + u * u * b.y, v * v * a.z + 2 * v * u * m.z + u * u * b.z)); } return [...out, ...P.slice(1)];
}
// the pieces of a line that runs along it: [from, to] pairs, each `len` long with as much between, `run` metres on
export function dashes(P, run, len = 1.4, start = 1.2, most = 64) {
  const out = [], gap = len * 2.4; let s = 0, d = start + run % gap - gap;
  for (let i = 0; i + 1 < P.length && out.length < most; i++) { const a = P[i], b = P[i + 1], l = a.distanceTo(b), e = s + l; if (l < 1e-6) continue;
    while (out.length < most) { const x = Math.max(d, s, start), y = Math.min(d + len, e); if (y > x) out.push([a.clone().lerp(b, (x - s) / l), a.clone().lerp(b, (y - s) / l)]); if (d + len <= e) d += gap; else break; } s = e; }
  return out;
}
