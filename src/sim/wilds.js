/* The wilds: a dev room with gravity, a kilometre square, made of blocks. A ground of 4 m columns with hills, dips and two rivers; forests of tall trees with clearings;
   and in the middle a walled town, Hollowgate: a ring wall with two gates, streets, alleys, houses of two to six storeys with flat or stepped roofs, a square, two towers
   and bridges between houses. Everything is a box, among the world's stars, with a `part` that says what it is (WILDS.parts).
   Made from the world's seed by a random stream of its own (never the world's, never Math.random), so a seed is a map: the same on the room server and in every mirror. */
import { mulberry } from './constants.js';

/* size: the room, metres across x and z. tall: its height; floor: the room's floor (y), under the ground. block: a ground column's side and a ground block's height (m).
   base: the ground's height in blocks; hills: how many, each `layers` steps of one block, `hill` the outer side (m), each step in by `inset` a side. dips: as hills, downward.
   rivers: [count, width least, most (m)]; a river's bed is `bed` blocks, so its banks stand base - bed blocks over it; it meanders in steps of `reach` metres and stays `clear` metres off the town's middle.
   forest: blobs of trees (`r` their radius), trees on a grid `pitch` apart moved up to `jitter`; a trunk `thick` metres square (2 to 4) and `tall` metres over the ground; up to `boughs` boughs, each `bough` long
   and `boughTh` thick, `boughAt` the share of the trunk's height. clearings: how many, their radius. giants: how many, one in each clearing and the rest on open ground outside the wall (giantRing: metres past the wall, least to most), each of the three sizes by `giantSizes` (shares). start: how far outside a gate the second side starts.
   town: r, its wall's outer radius; wall: thickness and height; gate: the opening's width and height; square: its side; street: the two main streets' width; ring: the street inside the wall;
   plot: a house's side, least to most; alley: the gap between two, least to most; storey: metres a storey, storeys least to most; pitched: the share of stepped roofs; towers: [count, side, least, most tall];
   bridges: the share of neighbouring houses joined by one, its thickness and width */
export const WILDS = {
  size: 1000, tall: 160, floor: -80, block: 4, base: 3,
  hills: 60, hill: [48, 180], layers: [1, 4], inset: [8, 24], dips: 18, dip: [32, 100],
  rivers: [2, 12, 20], bed: 1, reach: [40, 120], clear: 220,
  forest: { blobs: 14, r: [70, 160], pitch: 22, jitter: 6, thick: [2, 4], tall: [30, 80], boughs: 2, bough: [6, 12], boughTh: 2, boughAt: [0.5, 0.85] },
  clearings: [11, 22, 34], giants: 16, giantRing: [60, 320], giantSizes: [0.4, 0.4, 0.2], start: 30,
  town: { r: 150, wall: [8, 50], gate: [16, 22], square: 52, street: 12, ring: 12, plot: [14, 26], alley: [4, 6], storey: 4, storeys: [2, 6], pitched: 0.4, towers: [2, 10, 40, 60], bridges: [0.25, 2, 3] },
  parts: ['ground', 'bed', 'trunk', 'bough', 'wall', 'building', 'roof', 'tower', 'bridge'],
};

// greedy rectangles over an nx x nz grid of keys (0: nothing): each run along x grown along z while the whole row matches, so a field of equal columns is one box. emit(i0, j0, i1, j1, key)
export function merge(nx, nz, key, emit) {
  const done = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = key[j * nx + i]; if (!k || done[j * nx + i]) continue;
    let i1 = i; while (i1 + 1 < nx && key[j * nx + i1 + 1] === k && !done[j * nx + i1 + 1]) i1++;
    let j1 = j; grow: while (j1 + 1 < nz) { for (let a = i; a <= i1; a++) if (key[(j1 + 1) * nx + a] !== k || done[(j1 + 1) * nx + a]) break grow; j1++; }
    for (let b = j; b <= j1; b++) for (let a = i; a <= i1; a++) done[b * nx + a] = 1;
    emit(i, j, i1, j1, k);
  }
}

// { boxes: [[x, y, z, sx, sy, sz, part]], starts: [[x, y, z] for side 0, side 1] (the ground under the middle of each), giants: [[x, y, z, k]] (the ground under each, and the way it faces),
//   town: { x, z, r, ground (y), gates: [[x, z]], square: [x0, z0, x1, z1], towers: [[x, z, top]] }, ground(x, z): the top of the ground there }
export function wildsLayout(seed) {
  const Wd = WILDS, T = Wd.town, F = Wd.forest, B = Wd.block, half = Wd.size / 2, n = Wd.size / B, r = mulberry(Math.imul((seed >>> 0) ^ 0x3a1d5, 0x9E3779B1));
  const rr = (a, b) => a + r() * (b - a), ri = (a, b) => a + Math.floor(r() * (b - a + 1)), snap = v => Math.round(v / B) * B;
  const hgt = new Int8Array(n * n).fill(Wd.base), wet = new Uint8Array(n * n), boxes = [];
  const col = x => Math.max(0, Math.min(n - 1, Math.floor((x + half) / B))), cx = i => -half + i * B + B / 2;
  const top = (x, z) => Wd.floor + hgt[col(z) * n + col(x)] * B;
  const rect = (x0, z0, x1, z1, fn) => { for (let j = col(z0); j <= col(z1 - 1e-6); j++) for (let i = col(x0); i <= col(x1 - 1e-6); i++) fn(j * n + i, i, j); };
  // the town's middle, near the room's
  const tx = snap(rr(-40, 40)), tz = snap(rr(-40, 40)), townR = T.r, gy = Wd.floor + Wd.base * B;
  const farFromTown = (x, z, m) => Math.hypot(x - tx, z - tz) > m;

  // hills and dips: stacked rectangles, each step in from the last
  const mound = (sign, size) => {
    const x = rr(-half, half), z = rr(-half, half); if (!farFromTown(x, z, townR + 60)) return;
    let w = rr(size[0], size[1]), d = rr(size[0], size[1]), ox = x, oz = z; const L = ri(Wd.layers[0], sign > 0 ? Wd.layers[1] : 2);
    for (let l = 1; l <= L && w > 8 && d > 8; l++) {
      const lv = Wd.base + sign * l; rect(ox - w / 2, oz - d / 2, ox + w / 2, oz + d / 2, k => { hgt[k] = sign > 0 ? Math.max(hgt[k], lv) : Math.min(hgt[k], lv); });
      w -= 2 * rr(Wd.inset[0], Wd.inset[1]); d -= 2 * rr(Wd.inset[0], Wd.inset[1]); ox += rr(-6, 6); oz += rr(-6, 6);
    }
  };
  for (let k = 0; k < Wd.hills; k++) mound(1, Wd.hill);
  for (let k = 0; k < Wd.dips; k++) mound(-1, Wd.dip);
  // the rivers: one across x and one across z, each in straight reaches that step sideways, never near the town
  const [nRiv, wLo, wHi] = Wd.rivers;
  for (let v = 0; v < nRiv; v++) {
    const alongX = v % 2 === 0, mid = alongX ? tz : tx, side = r() < 0.5 ? -1 : 1, w = snap(rr(wLo, wHi)), lo = mid + side * Wd.clear, hi = side > 0 ? half - 40 : -half + 40;
    let c = snap(rr(Math.min(lo, hi), Math.max(lo, hi))), along = -half;
    while (along < half) {
      const len = snap(rr(Wd.reach[0], Wd.reach[1])), next = snap(Math.max(Math.min(lo, hi), Math.min(Math.max(lo, hi), c + rr(-40, 40))));
      const a0 = along, a1 = Math.min(half, along + len), b0 = Math.min(c, next) - w / 2, b1 = Math.max(c, next) + w / 2;
      const mark = (p0, q0, p1, q1) => (alongX ? rect(p0, q0, p1, q1, k => { wet[k] = 1; }) : rect(q0, p0, q1, p1, k => { wet[k] = 1; }));
      mark(a0, c - w / 2, a1, c + w / 2); mark(a1 - w, b0, a1, b1); // the reach, then the step to the next one at its end
      c = next; along = a1;
    }
  }
  // the town and the yards outside its gates are level ground
  const gates = [[tx, tz + townR], [tx, tz - townR]], start1 = [tx, tz - townR - Wd.start];
  rect(tx - townR - 16, tz - townR - 16, tx + townR + 16, tz + townR + 16, (k, i, j) => { if (Math.hypot(cx(i) - tx, cx(j) - tz) < townR + 16) hgt[k] = Wd.base; });
  for (const [gx, gz] of gates) { const s = Math.sign(gz - tz); rect(gx - 24, Math.min(gz, gz + s * 70), gx + 24, Math.max(gz, gz + s * 70), k => { hgt[k] = Wd.base; wet[k] = 0; }); }
  // clearings, in the forests and away from the rivers and the town, each level with its middle
  const blobs = []; for (let k = 0; k < F.blobs; k++) { let x, z; do { x = rr(-half + 60, half - 60); z = rr(-half + 60, half - 60); } while (!farFromTown(x, z, townR + 40)); blobs.push([x, z, rr(F.r[0], F.r[1])]); }
  const clearings = [];
  for (let tries = 0; clearings.length < Wd.clearings[0] && tries < 400; tries++) {
    const [bx, bz, br] = blobs[tries % blobs.length], a = r() * 6.283, d = r() * br * 0.7, x = snap(bx + Math.cos(a) * d), z = snap(bz + Math.sin(a) * d), cr = rr(Wd.clearings[1], Wd.clearings[2]);
    if (Math.abs(x) > half - cr - 10 || Math.abs(z) > half - cr - 10 || !farFromTown(x, z, townR + 50 + cr) || Math.hypot(x - start1[0], z - start1[1]) < cr + 40) continue;
    if (clearings.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < pr + cr + 20)) continue;
    let dry = true; rect(x - cr - 8, z - cr - 8, x + cr + 8, z + cr + 8, k => { if (wet[k]) dry = false; }); if (!dry) continue;
    const lv = hgt[col(z) * n + col(x)]; rect(x - cr, z - cr, x + cr, z + cr, (k, i, j) => { if (Math.hypot(cx(i) - x, cx(j) - z) < cr) hgt[k] = lv; });
    clearings.push([x, z, cr]);
  }
  // the ground: a river's bed is its own part, at its own height
  const key = new Int16Array(n * n); for (let k = 0; k < n * n; k++) key[k] = wet[k] ? 1 : 2 + hgt[k];
  merge(n, n, key, (i0, j0, i1, j1, k) => { const h = (k === 1 ? Wd.bed : k - 2) * B; boxes.push([(cx(i0) + cx(i1)) / 2, Wd.floor + h / 2, (cx(j0) + cx(j1)) / 2, (i1 - i0 + 1) * B, h, (j1 - j0 + 1) * B, k === 1 ? 'bed' : 'ground']); });
  for (let k = 0; k < n * n; k++) if (wet[k]) hgt[k] = Wd.bed;

  // the wall: a ring of 4 m cells, merged, with a gate north and south: open up to the gate's height, the wall's own stone over it
  const [wTh, wTall] = T.wall, [gW, gTall] = T.gate, m = Math.ceil(townR / B), wn = 2 * m, wkey = new Uint8Array(wn * wn);
  for (let j = 0; j < wn; j++) for (let i = 0; i < wn; i++) { const u = (i - m) * B + B / 2, v = (j - m) * B + B / 2, d = Math.hypot(u, v); if (d < townR && d >= townR - wTh) wkey[j * wn + i] = Math.abs(u) < gW / 2 ? 2 : 1; }
  merge(wn, wn, wkey, (i0, j0, i1, j1, k) => { const x = tx + (i0 + i1 + 1 - wn) * B / 2, z = tz + (j0 + j1 + 1 - wn) * B / 2, sx = (i1 - i0 + 1) * B, sz = (j1 - j0 + 1) * B, y0 = gy + (k === 2 ? gTall : 0);
    boxes.push([x, (y0 + gy + wTall) / 2, z, sx, gy + wTall - y0, sz, 'wall']); });

  // the streets: a cross through the middle, from gate to gate and from side to side; between them, lots cut by alleys
  const inner = townR - wTh - T.ring, cuts = sign => { const out = []; let p = T.street / 2; while (p < inner) { const w = ri(T.plot[0], T.plot[1]); out.push(sign > 0 ? [p, p + w] : [-p - w, -p]); p += w + ri(T.alley[0], T.alley[1]); } return sign > 0 ? out : out.reverse(); };
  const xs = [...cuts(-1), ...cuts(1)], zs = [...cuts(-1), ...cuts(1)], sq = T.square / 2, lots = new Map();
  xs.forEach(([x0, x1], a) => zs.forEach(([z0, z1], b) => {
    if ([[x0, z0], [x1, z0], [x0, z1], [x1, z1]].some(([u, v]) => Math.hypot(u, v) > inner)) return;
    if (x1 > -sq && x0 < sq && z1 > -sq && z0 < sq) return; // the square
    lots.set(a * 1000 + b, { a, b, x0: tx + x0, x1: tx + x1, z0: tz + z0, z1: tz + z1 });
  }));
  // two towers: one on the lot nearest a corner of the square, one on a lot out toward the wall
  const lotList = [...lots.values()], nearest = (x, z) => lotList.reduce((p, q) => Math.hypot((q.x0 + q.x1) / 2 - x, (q.z0 + q.z1) / 2 - z) < Math.hypot((p.x0 + p.x1) / 2 - x, (p.z0 + p.z1) / 2 - z) ? q : p);
  const [nTow, tSide, tLo, tHi] = T.towers, towerAt = [nearest(tx + sq + 10, tz - sq - 10)], towers = [], ta = r() * 6.283;
  for (let k = 1; k < nTow; k++) { const a = ta + k * 2.4; towerAt.push(nearest(tx + Math.cos(a) * inner * 0.7, tz + Math.sin(a) * inner * 0.7)); }
  for (const L of lots.values()) {
    const cxl = (L.x0 + L.x1) / 2, czl = (L.z0 + L.z1) / 2;
    if (towerAt.includes(L)) { // a tower: a square shaft, a cap of two steps
      const s = Math.min(tSide, L.x1 - L.x0, L.z1 - L.z0), h = ri(tLo, tHi) - 3; boxes.push([cxl, gy + h / 2, czl, s, h, s, 'tower']); boxes.push([cxl, gy + h + 1, czl, s + 1, 2, s + 1, 'roof']); boxes.push([cxl, gy + h + 2.5, czl, s / 2, 1, s / 2, 'roof']);
      L.h = h; L.bx0 = cxl - s / 2; L.bx1 = cxl + s / 2; L.bz0 = czl - s / 2; L.bz1 = czl + s / 2; towers.push([cxl, czl, h + 3]); continue;
    }
    // a house fills its lot, or stands a metre or two in from one side or two
    const x0 = L.x0 + (r() < 0.3 ? ri(1, 2) : 0), x1 = L.x1 - (r() < 0.3 ? ri(1, 2) : 0), z0 = L.z0 + (r() < 0.3 ? ri(1, 2) : 0), z1 = L.z1 - (r() < 0.3 ? ri(1, 2) : 0), h = ri(T.storeys[0], T.storeys[1]) * T.storey;
    boxes.push([(x0 + x1) / 2, gy + h / 2, (z0 + z1) / 2, x1 - x0, h, z1 - z0, 'building']); L.h = h; L.bx0 = x0; L.bx1 = x1; L.bz0 = z0; L.bz1 = z1;
    if (r() < T.pitched) { // a stepped roof, its ridge along the longer side: three steps, each narrower across
      const alongX = x1 - x0 >= z1 - z0, across = alongX ? z1 - z0 : x1 - x0;
      for (let s = 0; s < 3; s++) { const wd = across * (3 - s) / 3, y = gy + h + s * 1.5 + 0.75; boxes.push(alongX ? [(x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, 1.5, wd] : [(x0 + x1) / 2, y, (z0 + z1) / 2, wd, 1.5, z1 - z0]); boxes[boxes.length - 1].push('roof'); }
    } else boxes.push([(x0 + x1) / 2, gy + h + 0.5, (z0 + z1) / 2, x1 - x0 + 1, 1, z1 - z0 + 1, 'roof']); // a flat roof, its edge a little over the walls
  }
  // bridges: between two houses across an alley or a street, a floor under the lower one's roof
  const [share, bTh, bW] = T.bridges;
  for (const L of lots.values()) for (const [da, db] of [[1, 0], [0, 1]]) {
    const M = lots.get((L.a + da) * 1000 + L.b + db); if (!M || r() >= share) continue;
    const y = gy + Math.min(L.h, M.h) - 3, alongX = da === 1;
    if (alongX) { const z0 = Math.max(L.bz0, M.bz0), z1 = Math.min(L.bz1, M.bz1); if (z1 - z0 < bW + 2) continue; const zc = z0 + (z1 - z0) / 2; boxes.push([(L.bx1 + M.bx0) / 2, y, zc, M.bx0 - L.bx1, bTh, bW, 'bridge']); }
    else { const x0 = Math.max(L.bx0, M.bx0), x1 = Math.min(L.bx1, M.bx1); if (x1 - x0 < bW + 2) continue; const xc = x0 + (x1 - x0) / 2; boxes.push([xc, y, (L.bz1 + M.bz0) / 2, bW, bTh, M.bz0 - L.bz1, 'bridge']); }
  }

  // the forests: trees on a jittered grid inside the blobs, none in a river, a clearing, the town, a yard or near a start
  const inBlob = (x, z) => blobs.some(([bx, bz, br]) => Math.hypot(x - bx, z - bz) < br), yard = (x, z) => gates.some(([gx, gz]) => Math.abs(x - gx) < 30 && Math.abs(z - gz) < 80);
  const trees = [];
  for (let gzv = -half + F.pitch / 2; gzv < half; gzv += F.pitch) for (let gxv = -half + F.pitch / 2; gxv < half; gxv += F.pitch) {
    const th = ri(F.thick[0], F.thick[1]), x = Math.round(gxv + rr(-F.jitter, F.jitter)), z = Math.round(gzv + rr(-F.jitter, F.jitter)), tall = rr(F.tall[0], F.tall[1]), nb = ri(0, F.boughs);
    if (!inBlob(x, z) || Math.abs(x) > half - 10 || Math.abs(z) > half - 10 || !farFromTown(x, z, townR + 30) || yard(x, z)) continue;
    if (clearings.some(([px, pz, pr]) => Math.hypot(x - px, z - pz) < pr + 4) || Math.hypot(x - start1[0], z - start1[1]) < 30) continue;
    let dry = true, low = Infinity; rect(x - th / 2 - 2, z - th / 2 - 2, x + th / 2 + 2, z + th / 2 + 2, k => { if (wet[k]) dry = false; low = Math.min(low, hgt[k]); }); if (!dry) continue;
    const y0 = Wd.floor + low * B; boxes.push([x, y0 + tall / 2, z, th, tall, th, 'trunk']); trees.push([x, z]);
    for (let b = 0; b < nb; b++) { const len = rr(F.bough[0], F.bough[1]), y = y0 + tall * rr(F.boughAt[0], F.boughAt[1]), dir = ri(0, 3), sg = dir < 2 ? 1 : -1, off = th / 2 + len / 2;
      if (Math.abs((dir % 2 === 0 ? x : z) + sg * (th / 2 + len)) > half) continue; // (never through the room's wall)
      boxes.push(dir % 2 === 0 ? [x + sg * off, y, z, len, F.boughTh, F.boughTh, 'bough'] : [x, y, z + sg * off, F.boughTh, F.boughTh, len, 'bough']); }
  }
  // the giants: one in the middle of each of the first clearings, facing where the seed says, and the rest out in the open round the town, on dry ground with no tree near and
  // nowhere near the second side's start. Each of the three sizes as the seed says
  const sizeOf = () => { const u = r(); return u < Wd.giantSizes[0] ? 0 : u < Wd.giantSizes[0] + Wd.giantSizes[1] ? 1 : 2; };
  const giants = clearings.slice(0, Wd.giants).map(([x, z]) => [x, top(x, z), z, ri(0, 3), sizeOf()]);
  for (let tries = 0; giants.length < Wd.giants && tries < 600; tries++) {
    const a = r() * 6.283, d = townR + rr(Wd.giantRing[0], Wd.giantRing[1]), x = snap(tx + Math.cos(a) * d), z = snap(tz + Math.sin(a) * d);
    if (Math.abs(x) > half - 40 || Math.abs(z) > half - 40 || Math.hypot(x - start1[0], z - start1[1]) < 90 || yard(x, z)) continue;
    let dry = true; rect(x - 12, z - 12, x + 12, z + 12, k => { if (wet[k]) dry = false; }); if (!dry || trees.some(([px, pz]) => Math.hypot(px - x, pz - z) < 20) || giants.some(([px, , pz]) => Math.hypot(px - x, pz - z) < 40)) continue;
    giants.push([x, top(x, z), z, ri(0, 3), sizeOf()]);
  }
  return { boxes, starts: [[tx, gy, tz], [start1[0], top(start1[0], start1[1]), start1[1]]], giants, clearings,
    town: { x: tx, z: tz, r: townR, ground: gy, gates, square: [tx - sq, tz - sq, tx + sq, tz + sq], towers, houses: lots.size - towers.length }, ground: top };
}
