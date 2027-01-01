/* The Great Tree: land of its own past the wood in the east of the Open City, with one tree on it higher than the clouds, its boughs as wide as roads (the city's own ceiling is 145 m up; here the sky is open over all of it).
   Only in a world made with `great: true` (and `brink`). The room is not made larger for it: the city's size is in every way, map and hash, so this is an island of boxes joined on to its east side, and brink.js alone says where the ground ends and space begins.
   The boxes come last in the city's list and have dice of their own, so the city is the same with it and without. Their names are their own too: what picks a tree of the wood by `trunk` never finds this one.
   How it is drawn: src/client/greatroom.js */
import { mulberry } from './constants.js';

// x, z: the land, side to side. floor: the city's ground. sky: how high the world goes over it, for everybody in it. wall: the low quay wall round its three outer sides, as the city's.
// tree: where it stands, how tall, its trunk at the ground and at the top, each storey of it. boughs: from, to, how far up from one to the next (a rope reaches 60), the lowest one's length and the highest's, how wide, one piece's length, how much each piece climbs
export const GREAT = { x: [416, 701], z: [-155, 130], floor: -70, sky: 480, deep: 5, wall: 0.8,
  tree: { at: [562, -12], tall: 400, wide: [36, 12], storey: 20 }, boughs: { from: 30, to: 384, gap: 9, long: [104, 30], wide: [8, 3.4], piece: 8, rise: 0.55 } };
GREAT.top = GREAT.floor + GREAT.sky;
// on that land, or m past its edge (the side it shares with the city has none)
export const onGreat = (x, z, m = 0) => x >= GREAT.x[0] - 1 && x <= GREAT.x[1] + m && z >= GREAT.z[0] - m && z <= GREAT.z[1] + m;
// what belongs to it and not to the city, for whoever lays a map of squares over the city: its edge squares would take these in
export const pastCity = b => b.c.x > GREAT.x[0] + 1;
const S = Math.SQRT1_2, WAYS = [[1, 0], [S, S], [0, 1], [-S, S], [-1, 0], [-S, -S], [0, -1], [S, -S]];

// [x, y, z, sx, sy, sz, part], as the city's
export function greatBoxes(seed) {
  const out = [], G = GREAT, [cx, cz] = G.tree.at, T = G.tree, B = G.boughs, r = mulberry(Math.imul((seed >>> 0) ^ 0x6ea7, 0x9E3779B1)), pick = (a, b) => a + (b - a) * r();
  const at = (x, z, sx, sz, from, to, part) => out.push([x, G.floor + (from + to) / 2, z, sx, to - from, sz, part]), thick = h => T.wide[0] + (T.wide[1] - T.wide[0]) * Math.min(1, h / T.tall);
  at((G.x[0] + G.x[1]) / 2, (G.z[0] + G.z[1]) / 2, G.x[1] - G.x[0], G.z[1] - G.z[0], -G.deep, 0, 'land');
  // a pad of leaves, and a smaller one over it
  const leaves = (x, z, w, h) => { at(x, z, w, w, h, h + 2.2, 'greatleaf'); at(x + pick(-2, 2), z + pick(-2, 2), w * 0.6, w * 0.6, h + 2.2, h + 4.4, 'greatleaf'); };
  // the trunk: three boxes a storey, so it is eight-sided, each storey a little narrower and a little aside: ledges all the way up
  for (let h = 0; h < T.tall; h += T.storey) { const w = thick(h), x = cx + (h ? pick(-0.7, 0.7) : 0), z = cz + (h ? pick(-0.7, 0.7) : 0); at(x, z, w, w * 0.52, h, h + T.storey, 'greattrunk'); at(x, z, w * 0.52, w, h, h + T.storey, 'greattrunk'); at(x, z, w * 0.8, w * 0.8, h, h + T.storey, 'greattrunk'); }
  // the roots: eight of them, down in steps a body goes up
  WAYS.forEach(([a, b], i) => { const slant = i % 2, n = slant ? 9 : 12; for (let k = 0; k < n; k++) { const d = T.wide[0] * (slant ? 0.46 : 0.5) + 2 + k * 3.6, w = 7.5 - k * 0.35; at(cx + a * d, cz + b * d, slant || a ? 5.4 : w, slant || b ? 5.4 : w, 0, (n - k) * 1.4, 'greatroot'); } });
  // a bough: pieces end to end, each a step higher, out from the trunk; two arms off it, leaves at every end and over it
  const bough = (h, way, long, wide) => { const [a, b] = WAYS[way], slant = way % 2, step = slant ? wide * 0.4 : B.piece, d0 = thick(h) * 0.4, n = Math.max(3, Math.round((long - d0) / step)), deep = w => w * 0.42; let up = h, x = cx, z = cz;
    for (let k = 0; k < n; k++) { const q = k / (n - 1), w = wide * (1 - q * 0.45), d = d0 + (k + 0.5) * step; x = cx + a * d; z = cz + b * d; up = h + k * B.rise * (slant ? step / B.piece : 1); at(x, z, slant || a ? Math.max(step + 0.3, slant ? w : 0) : w, slant || b ? Math.max(step + 0.3, slant ? w : 0) : w, up - deep(w), up, 'greatbough');
      for (const [j, e] of [[Math.floor(n * 0.45), 1], [Math.floor(n * 0.72), -1]]) if (k === j) { const [c, f] = WAYS[(way + (slant ? 1 : 2) * e + 8) % 8], l = Math.max(8, long * 0.24) * pick(0.8, 1.1), v = w * 0.55, o = w / 2 + l / 2 - 0.5; at(x + c * o, z + f * o, c ? l : v, f ? l : v, up - v * 0.5, up - 0.05, 'greatbough'); leaves(x + c * (o + l / 2), z + f * (o + l / 2), pick(9, 13), up + 3.4); } }
    leaves(x + a * 3, z + b * 3, pick(13, 19), up + 3.6); };
  // (five eighths round from one to the next: no bough has another close over it)
  for (let h = B.from, k = 0; h <= B.to; h += B.gap, k++) { const q = (h - B.from) / (B.to - B.from); bough(h, k * 5 % 8, (B.long[0] + (B.long[1] - B.long[0]) * q) * (k * 5 % 8 === 4 || k % 3 ? pick(0.86, 1) : 1), B.wide[0] + (B.wide[1] - B.wide[0]) * q); }
  // the crown: a deck to stand on over everything, leaves round it lower down
  at(cx, cz, 16, 16, T.tall, T.tall + 1, 'greatbough'); for (const [a, b] of WAYS) leaves(cx + a * 15, cz + b * 15, 12, T.tall - 7 - r() * 5);
  // what grows round it: low mounds, and small trees of its own kind
  for (let k = 0; k < 26; k++) { const x = pick(G.x[0] + 14, G.x[1] - 14), z = pick(G.z[0] + 14, G.z[1] - 14), dx = x - cx, dz = z - cz, tree = k % 2, t = pick(10, 24), w = pick(12, 26); if (dx * dx + dz * dz < 68 * 68) continue;
    if (tree) { at(x, z, 1.8, 1.8, 0, t, 'greattrunk'); leaves(x, z, pick(7, 11), t - 1); } else { const e = Math.min(w / 2, x - G.x[0] - 1, G.x[1] - x - 1, z - G.z[0] - 1, G.z[1] - z - 1); at(x, z, e * 2, e * 2, 0, 1.3, 'mound'); at(x, z, e * 1.2, e * 1.2, 1.3, 2.6, 'mound'); } }
  return out;
}
/* The vines: they hang from the edges of the boughs, free all the way down. A rope key pressed with one in reach takes it, whatever he looks at, and it is an ordinary rope from then on (line.js fireLine), hung from the bough: he swings on it, W climbs it, and letting the key go lets it go.
   They are no state of the world: where they hang comes out of its seed, and who is on which is on his rope (l.vine). { x, y, z: where it hangs from, end: how low it comes, box: which of greatBoxes its bough is }
   one: the share of the boughs' pieces that have one. long: metres. low: metres over what is under it. off: metres out from the bough's edge. clear: metres round it with nothing in them. trunk: metres from the trunk's side. reach: metres from a body's middle to the vine that takes it */
export const VINE = { one: 0.6, long: [24, 48], least: 15, low: 1.6, off: 0.5, clear: 0.45, trunk: 7, reach: 2.4 };
const hung = new Map();
export function vinesOf(w) {
  if (!w.great) return NONE; let L = hung.get(w.seed); if (L) return L; L = []; const all = greatBoxes(w.seed), r = mulberry(Math.imul((w.seed >>> 0) ^ 0x51e5, 0x9E3779B1)), [cx, cz] = GREAT.tree.at, C = VINE.clear;
  for (const [box, [x, y, z, sx, sy, sz, part]] of all.entries()) { if (part !== 'greatbough') continue; const go = r() < VINE.one, side = r() < 0.5 ? -1 : 1, k = r(), long = VINE.long[0] + (VINE.long[1] - VINE.long[0]) * r(), dx = x - cx, dz = z - cz; if (!go) continue;
    // (off the side of it, not its end: across the way the bough goes)
    const along = Math.abs(dx) > Math.abs(dz), vx = along ? x + (k - 0.5) * sx * 0.6 : x + side * (sx / 2 + VINE.off), vz = along ? z + side * (sz / 2 + VINE.off) : z + (k - 0.5) * sz * 0.6, far = Math.max(Math.abs(vx - cx), Math.abs(vz - cz)); if (far < GREAT.tree.wide[0] / 2 + VINE.trunk) continue;
    let end = y - long, free = true; for (const b of all) { if (b[0] - b[3] / 2 > vx + C || b[0] + b[3] / 2 < vx - C || b[2] - b[5] / 2 > vz + C || b[2] + b[5] / 2 < vz - C) continue; const top = b[1] + b[4] / 2, foot = b[1] - b[4] / 2; if (top >= y && foot <= y) { free = false; break; } if (top < y && top + VINE.low > end) end = top + VINE.low; }
    if (free && y - end >= VINE.least) L.push(Object.freeze({ x: vx, y, z: vz, end, box })); }
  hung.set(w.seed, L); if (hung.size > 8) hung.delete(hung.keys().next().value); return L;
}
const NONE = Object.freeze([]);
// its bough is still there (the sandbox can take a box away). w.greatAt: where the tree's boxes begin in the world's
export const vineHangs = (w, v) => { const b = w.stars[w.greatAt + v.box]; return !!b && b.part === 'greatbough'; };
// how long a vine is, from its bough down
export const vineLong = (w, i) => { const v = vinesOf(w)[i]; return v ? v.y - v.end : 0; };
// the number of the vine he can take, the nearest, or -1. Never one that hangs from no higher than he is, nor one he has in his other hand: that hand is for the next
export function vineNear(w, s) {
  if (!w.great || s.pilot == null) return -1; const L = vinesOf(w), p = s.pos; let best = -1, bd = VINE.reach * VINE.reach; if (p.x < GREAT.x[0]) return -1; const a = s.line ? s.line.vine : undefined, c = s.line2 ? s.line2.vine : undefined;
  for (let i = 0; i < L.length; i++) { const v = L[i], x = p.x - v.x, z = p.z - v.z; let d = x * x + z * z; if (d >= bd || p.y > v.y - 5 || i === a || i === c || !vineHangs(w, v)) continue; const under = v.end - p.y; if (under > 0) d += under * under; if (d < bd) { bd = d; best = i; } }
  return best;
}
