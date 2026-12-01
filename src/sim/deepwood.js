/* The deepwood: a dev room with gravity, two kilometres square, an old forest of giant trees, and no town. Built as the wilds are (wilds.js): a ground of 4 m columns, every
   thing a box among the world's stars with a part that says what it is, made from the world's seed by a random stream of its own, so a seed is a map.
   What is in it: hills and dips; a gorge across the whole of it, steep sided in steps, with a river in its bed, and a shallow river the other way; rocky outcrops; clearings, the two starts
   in two of them as far apart as there are; giant trees (some 100 to 150 m tall, 6 to 10 m thick) with roots spread round their feet and long boughs; ordinary trees between them;
   old fallen logs; and giants, one in each clearing and the rest among the trees. */
import { mulberry } from './constants.js';
import { merge } from './wilds.js';

/* size, tall, floor, block, base: as WILDS's (the room is 2000 x 220 x 2000 m; the ground base blocks over the floor). hills, hill, layers, inset, dips, dip: as WILDS's.
   gorge: [width of its river least, most (m), its shoulder each side (m), how many blocks the shoulder is under the ground, reach least, most (m)]: one across x, its bed `bed` blocks.
   river: [width least, most (m)]: a shallow one across z. rocks: outcrops [count, boxes in one least, most, side least, most (m), tall least, most (m)].
   clearings: [count, radius least, most]. big: the giant trees, on a grid `pitch` apart moved up to `jitter`, `share` of the grid points; thick, tall least to most; roots: [count each, out past the trunk least, most (m), thick, tall];
   boughs: up to this many, bough: [length least, most], boughTh, boughAt (a share of the height). small: the ordinary trees, the same way, never within `gap` m of a giant tree's side.
   logs: old fallen logs [count, length least, most, thick least, most]. giants: how many, giantSizes: each size's share. start: no tree, rock or log nearer a start than this */
export const DEEPWOOD = {
  size: 2000, tall: 220, floor: -110, block: 4, base: 6,
  hills: 70, hill: [80, 300], layers: [1, 5], inset: [10, 30], dips: 16, dip: [40, 120],
  gorge: [16, 28, 14, 3, 60, 160], bed: 1, river: [10, 16],
  rocks: [44, 2, 6, 6, 18, 4, 26],
  clearings: [12, 30, 60],
  big: { pitch: 46, jitter: 10, share: 0.5, thick: [6, 10], tall: [100, 150], roots: [4, 5, 11, 2.5, 3], boughs: 3, bough: [12, 26], boughTh: 3, boughAt: [0.45, 0.8] },
  small: { pitch: 26, jitter: 7, thick: [2, 4], tall: [30, 80], boughs: 2, bough: [6, 12], boughTh: 2, boughAt: [0.5, 0.85], gap: 8 },
  logs: [160, 14, 40, 2, 4],
  giants: 30, giantSizes: [0.35, 0.4, 0.25], start: 40,
  parts: ['ground', 'bed', 'trunk', 'bough', 'root', 'log', 'rock'],
};

// { boxes: [[x, y, z, sx, sy, sz, part]], starts: [[x, y, z] for side 0, side 1], giants: [[x, y, z, k, size]], clearings: [[x, z, r]], town: null, ground(x, z) }
export function deepwoodLayout(seed) {
  const D = DEEPWOOD, B = D.block, half = D.size / 2, n = D.size / B, r = mulberry(Math.imul((seed >>> 0) ^ 0xd33b0, 0x9E3779B1));
  const rr = (a, b) => a + r() * (b - a), ri = (a, b) => a + Math.floor(r() * (b - a + 1)), snap = v => Math.round(v / B) * B;
  const hgt = new Int8Array(n * n).fill(D.base), wet = new Uint8Array(n * n), boxes = [];
  const col = x => Math.max(0, Math.min(n - 1, Math.floor((x + half) / B))), cx = i => -half + i * B + B / 2;
  const top = (x, z) => D.floor + hgt[col(z) * n + col(x)] * B;
  const rect = (x0, z0, x1, z1, fn) => { for (let j = col(z0); j <= col(z1 - 1e-6); j++) for (let i = col(x0); i <= col(x1 - 1e-6); i++) fn(j * n + i, i, j); };
  // hills and dips
  const mound = (sign, size) => { const x = rr(-half, half), z = rr(-half, half); let w = rr(size[0], size[1]), d = rr(size[0], size[1]), ox = x, oz = z; const L = ri(D.layers[0], sign > 0 ? D.layers[1] : 2);
    for (let l = 1; l <= L && w > 8 && d > 8; l++) { const lv = D.base + sign * l; rect(ox - w / 2, oz - d / 2, ox + w / 2, oz + d / 2, k => { hgt[k] = sign > 0 ? Math.max(hgt[k], lv) : Math.min(hgt[k], lv); });
      w -= 2 * rr(D.inset[0], D.inset[1]); d -= 2 * rr(D.inset[0], D.inset[1]); ox += rr(-8, 8); oz += rr(-8, 8); } };
  for (let k = 0; k < D.hills; k++) mound(1, D.hill);
  for (let k = 0; k < D.dips; k++) mound(-1, D.dip);
  // the gorge: across x, in straight reaches that step sideways; its river in the bed and a shoulder each side `shoulder` blocks under the ground, so its sides go down in two steps
  const [gw0, gw1, sh, shDown, re0, re1] = D.gorge, gorgeZ = snap(rr(-half * 0.3, half * 0.3)), inGorge = new Uint8Array(n * n);
  { let c = gorgeZ, along = -half; const w = snap(rr(gw0, gw1));
    while (along < half) { const len = snap(rr(re0, re1)), next = snap(Math.max(-half * 0.45, Math.min(half * 0.45, c + rr(-50, 50)))), a1 = Math.min(half, along + len), b0 = Math.min(c, next), b1 = Math.max(c, next);
      rect(along, c - w / 2 - sh, a1, c + w / 2 + sh, k => { hgt[k] = Math.min(hgt[k], D.base - shDown); inGorge[k] = 1; }); rect(a1 - w - 2 * sh, b0 - w / 2 - sh, a1, b1 + w / 2 + sh, k => { hgt[k] = Math.min(hgt[k], D.base - shDown); inGorge[k] = 1; });
      rect(along, c - w / 2, a1, c + w / 2, k => { wet[k] = 1; }); rect(a1 - w, b0 - w / 2, a1, b1 + w / 2, k => { wet[k] = 1; }); c = next; along = a1; } }
  // a shallow river across z, its bed one block down
  { let c = snap(rr(-half * 0.6, half * 0.6)), along = -half; const w = snap(rr(D.river[0], D.river[1]));
    while (along < half) { const len = snap(rr(60, 140)), next = snap(Math.max(-half + 80, Math.min(half - 80, c + rr(-40, 40)))), a1 = Math.min(half, along + len);
      rect(c - w / 2, along, c + w / 2, a1, k => { wet[k] = 1; }); rect(Math.min(c, next) - w / 2, a1 - w, Math.max(c, next) + w / 2, a1, k => { wet[k] = 1; }); c = next; along = a1; } }
  const dryAt = (x0, z0, x1, z1) => { let dry = true; rect(x0, z0, x1, z1, k => { if (wet[k] || inGorge[k]) dry = false; }); return dry; };
  // clearings, level with their middle, away from the water and the gorge; the two starts in the two of them furthest apart
  const clearings = [];
  for (let tries = 0; clearings.length < D.clearings[0] && tries < 600; tries++) { const cr = rr(D.clearings[1], D.clearings[2]), x = snap(rr(-half + cr + 40, half - cr - 40)), z = snap(rr(-half + cr + 40, half - cr - 40));
    if (clearings.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < pr + cr + 120) || !dryAt(x - cr - 8, z - cr - 8, x + cr + 8, z + cr + 8)) continue;
    const lv = hgt[col(z) * n + col(x)]; rect(x - cr, z - cr, x + cr, z + cr, (k, i, j) => { if (Math.hypot(cx(i) - x, cx(j) - z) < cr) hgt[k] = lv; }); clearings.push([x, z, cr]); }
  let sA = 0, sB = 1, far = -1; for (let a = 0; a < clearings.length; a++) for (let b = a + 1; b < clearings.length; b++) { const d = Math.hypot(clearings[a][0] - clearings[b][0], clearings[a][1] - clearings[b][1]); if (d > far) { far = d; sA = a; sB = b; } }
  const starts = [clearings[sA], clearings[sB]].map(([x, z]) => [x, top(x, z), z]);
  const open = (x, z, m) => !clearings.some(([px, pz, pr]) => Math.hypot(x - px, z - pz) < pr + m) && !starts.some(([px, , pz]) => Math.hypot(x - px, z - pz) < D.start + m);
  // the ground
  const key = new Int16Array(n * n); for (let k = 0; k < n * n; k++) key[k] = wet[k] ? 1 : 2 + hgt[k];
  merge(n, n, key, (i0, j0, i1, j1, k) => { const h = (k === 1 ? D.bed : k - 2) * B; boxes.push([(cx(i0) + cx(i1)) / 2, D.floor + h / 2, (cx(j0) + cx(j1)) / 2, (i1 - i0 + 1) * B, h, (j1 - j0 + 1) * B, k === 1 ? 'bed' : 'ground']); });
  for (let k = 0; k < n * n; k++) if (wet[k]) hgt[k] = D.bed;
  const low = (x0, z0, x1, z1) => { let m = Infinity; rect(x0, z0, x1, z1, k => { m = Math.min(m, hgt[k]); }); return D.floor + m * B; };
  // what stands on the ground, as footprints, so nothing is put through anything else
  const taken = []; const clash = (x0, z0, x1, z1, m) => taken.some(t => x0 < t[2] + m && x1 > t[0] - m && z0 < t[3] + m && z1 > t[1] - m);
  // rocky outcrops: piles of stone blocks, on dry open ground
  const [nRock, rb0, rb1, rs0, rs1, rt0, rt1] = D.rocks;
  for (let k = 0, tries = 0; k < nRock && tries < 600; tries++) { const x = rr(-half + 60, half - 60), z = rr(-half + 60, half - 60); if (!open(x, z, 30) || !dryAt(x - 30, z - 30, x + 30, z + 30)) continue; k++;
    const nb = ri(rb0, rb1); for (let b = 0; b < nb; b++) { const sx = ri(rs0, rs1), sz = ri(rs0, rs1), t = ri(rt0, rt1), bx = Math.round(x + rr(-14, 14)), bz = Math.round(z + rr(-14, 14)), y0 = low(bx - sx / 2, bz - sz / 2, bx + sx / 2, bz + sz / 2) - 2;
      boxes.push([bx, y0 + (t + 2) / 2, bz, sx, t + 2, sz, 'rock']); taken.push([bx - sx / 2, bz - sz / 2, bx + sx / 2, bz + sz / 2]); } }
  // a tree: its trunk, its boughs out of its sides, and (a giant one) its roots along the ground
  const tree = (T, x, z, th, tall, big) => {
    const y0 = low(x - th / 2 - 1, z - th / 2 - 1, x + th / 2 + 1, z + th / 2 + 1); boxes.push([x, y0 + tall / 2, z, th, tall, th, 'trunk']); taken.push([x - th / 2, z - th / 2, x + th / 2, z + th / 2]);
    if (big) { const [nr, o0, o1, rth, rt] = T.roots, dirs = [0, 1, 2, 3].sort(() => 0).slice(0, nr);
      for (const dir of dirs) { const len = rr(o0, o1), sg = dir < 2 ? 1 : -1, off = th / 2 + len / 2, along = (dir % 2 === 0 ? x : z) + sg * (th / 2 + len); if (Math.abs(along) > half - 2) continue;
        const sl = rr(-th / 4, th / 4); boxes.push(dir % 2 === 0 ? [x + sg * off, y0 + rt / 2, z + sl, len, rt, rth, 'root'] : [x + sl, y0 + rt / 2, z + sg * off, rth, rt, len, 'root']); } }
    const nb = ri(big ? 1 : 0, T.boughs), used = new Set();
    for (let b = 0; b < nb; b++) { const dir = ri(0, 3); if (used.has(dir)) continue; used.add(dir); const len = rr(T.bough[0], T.bough[1]), y = y0 + tall * rr(T.boughAt[0], T.boughAt[1]), sg = dir < 2 ? 1 : -1, off = th / 2 + len / 2;
      if (Math.abs((dir % 2 === 0 ? x : z) + sg * (th / 2 + len)) > half - 2) continue;
      boxes.push(dir % 2 === 0 ? [x + sg * off, y, z, len, T.boughTh, T.boughTh, 'bough'] : [x, y, z + sg * off, T.boughTh, T.boughTh, len, 'bough']); } };
  // the giant trees, then the ordinary ones between them
  const bigs = [];
  for (const [T, big] of [[D.big, true], [D.small, false]]) for (let gz = -half + T.pitch / 2; gz < half; gz += T.pitch) for (let gx = -half + T.pitch / 2; gx < half; gx += T.pitch) {
    const u = r(), th = ri(T.thick[0], T.thick[1]), x = Math.round(gx + rr(-T.jitter, T.jitter)), z = Math.round(gz + rr(-T.jitter, T.jitter)), tall = rr(T.tall[0], T.tall[1]);
    if (big && u > T.share) continue; const m = big ? 14 : 4;
    if (Math.abs(x) > half - 20 || Math.abs(z) > half - 20 || !open(x, z, m) || !dryAt(x - th / 2 - 2, z - th / 2 - 2, x + th / 2 + 2, z + th / 2 + 2)) continue;
    if (big ? clash(x - th / 2, z - th / 2, x + th / 2, z + th / 2, 14) : (clash(x - th / 2, z - th / 2, x + th / 2, z + th / 2, 3) || bigs.some(([bx, bz, bt]) => Math.abs(x - bx) < bt / 2 + T.gap + th / 2 + 11 && Math.abs(z - bz) < bt / 2 + T.gap + th / 2 + 11))) continue;
    tree(T, x, z, th, tall, big); if (big) bigs.push([x, z, th]);
  }
  // old fallen logs, lying along x or z on open ground
  const [nLog, l0, l1, t0, t1] = D.logs;
  for (let k = 0, tries = 0; k < nLog && tries < 3000; tries++) { const len = rr(l0, l1), th = ri(t0, t1), alongX = r() < 0.5, x = Math.round(rr(-half + 40, half - 40)), z = Math.round(rr(-half + 40, half - 40));
    const x0 = alongX ? x - len / 2 : x - th / 2, x1 = alongX ? x + len / 2 : x + th / 2, z0 = alongX ? z - th / 2 : z - len / 2, z1 = alongX ? z + th / 2 : z + len / 2;
    if (!open(x, z, len / 2 + 6) || !dryAt(x0, z0, x1, z1) || clash(x0, z0, x1, z1, 2)) continue; k++;
    const y0 = low(x0, z0, x1, z1); boxes.push([(x0 + x1) / 2, y0 + th / 2, (z0 + z1) / 2, x1 - x0, th, z1 - z0, 'log']); taken.push([x0, z0, x1, z1]); }
  // the giants: one in the middle of each clearing but the starts', the rest among the trees where nothing stands within 14 m, none near a start
  const sizeOf = () => { const u = r(); return u < D.giantSizes[0] ? 0 : u < D.giantSizes[0] + D.giantSizes[1] ? 1 : 2; };
  const giants = clearings.filter((c, i) => i !== sA && i !== sB).slice(0, D.giants).map(([x, z]) => [x, top(x, z), z, ri(0, 3), sizeOf()]);
  for (let tries = 0; giants.length < D.giants && tries < 4000; tries++) { const x = snap(rr(-half + 60, half - 60)), z = snap(rr(-half + 60, half - 60));
    if (starts.some(([px, , pz]) => Math.hypot(px - x, pz - z) < 150) || !dryAt(x - 14, z - 14, x + 14, z + 14) || clash(x - 14, z - 14, x + 14, z + 14, 0) || giants.some(([px, , pz]) => Math.hypot(px - x, pz - z) < 60)) continue;
    let flat = true; const y = top(x, z); rect(x - 10, z - 10, x + 10, z + 10, k => { if (D.floor + hgt[k] * B !== y) flat = false; }); if (!flat) continue;
    giants.push([x, y, z, ri(0, 3), sizeOf()]); }
  return { boxes, starts, giants, clearings, town: null, ground: top, gorge: gorgeZ };
}
