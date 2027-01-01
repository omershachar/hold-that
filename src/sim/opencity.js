/* The Open City: one large room with every place in it and a river between them, no loading from one to the next. In the middle the Playground's street with the police station (playground.js, not moved, so the chase and the cell are where they always were);
   west over the river the Rooftops' towers (rooftops.js, moved by OPEN.roofs); south and east streets of houses and towers, as the City's; north over the river an old town inside a wall; and on both banks in the east a wood of great trees on low hills.
   The ground is slabs that stand `deep` over the room's own floor, and where there is none the river runs: its bed is the room's floor. Everything is a plain box, as in the other rooms. The seed changes heights and which house is which, never where a place is.
   How it is drawn: src/client/cityroom.js */
import { mulberry, R } from './constants.js';
import { playgroundLayout } from './playground.js';
import { ROOFS, rooftopsLayout } from './rooftops.js';
import { GREAT, greatBoxes } from './greattree.js';

// size: metres wall to wall. floor: the ground's height; deep: the river's bed under it, and water: its surface under it. cell: the squares the land is cut by. flow: how fast the water goes, m/s.
// river: its reaches, [x0, x1, z0, z1, the way it runs (x, z)]: from the east along the north side to the west, and a second arm from there to the south
// roofs: where the Rooftops' middle is. town: its middle, its wall's outer radius, how thick and how high the wall is, a gate's width and height, the square's half side, a street's width
// blocks: the streets in the south and east: the first block's middle, from one to the next, a block's side, how many. bridges: [x0, x1, z0, z1] of each deck. great: the one with pylons, its middle
const P = { size: 832, tall: 145, floor: -70, deep: 5, water: 1.6, cell: 8, flow: 2.6, lip: [0.7, 1], storey: 3.5,
  river: [[312, 416, -208, -168, -1, 0], [272, 312, -232, -168, -1, 0], [160, 272, -232, -192, -1, 0], [120, 160, -232, -136, -1, 0], [-416, 120, -176, -136, -1, 0], [-176, -136, -136, 208, 0, 1], [-216, -136, 208, 248, 0, 1], [-216, -176, 248, 416, 0, 1]],
  roofs: [-296, 60], town: { at: [-200, -298], r: 108, wall: [6, 16], gate: [14, 10], square: 22, street: 9 },
  blocks: { from: [-104, 176], pitch: 44, side: 30, n: [12, 6] }, east: { from: [204, 44], n: [5, 3] },
  bridges: [[-182, -130, 136, 146], [-182, -130, -128, -120], [-206, -194, -182, -130], [-50, -40, -182, -130], [212, 218, -238, -186]] };
// quarters: every field of blocks: the south, the east, a row north of the Rooftops' towers, the south-west. squares: the blocks of the south left open
P.quarters = [P.blocks, P.east, { from: [-392, -94], pitch: 48, side: 32, n: [5, 1] }, { from: [-392, 222], n: [4, 5] }]; P.squares = [[2, 2], [7, 3]];
const unit = a => { const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); return a.map(v => v / l); }, HALF = P.size / 2, up = h => P.floor + h + R;
// start: on the roof of the long wall, over the place where the river parts: the old town across the water before him, the towers to his left
// car: the police's flying car, empty, beside him (car.js); spots: the games on the Rooftops, where they stand here (games.js)
const moved = ([x, y, z]) => [x + P.roofs[0], y, z + P.roofs[1]];
// tour: the round a bot at the wheel flies whoever rides with it (mind/wheel.js), points it passes: down to the river, along it under the bridges' towers, up round the Rooftops, over the old town, and home by the north bank
const over = (x, h, z) => [x, P.floor + h, z];
P.tour = [over(-140, 40, -140), over(-156, 24, -100), over(-156, 6, -40), over(-156, 6, 70), over(-156, 20, 120), over(-156, 24, 170), over(-176, 8, 226), over(-196, 10, 300), over(-196, 60, 370), over(-300, 110, 330), over(-392, 118, 200), over(-396, 100, 0), over(-370, 60, -140), over(-290, 64, -210), over(-200, 58, -298), over(-110, 40, -240), over(-60, 14, -160), over(30, 8, -156), over(90, 44, -158), over(100, 80, -90), over(0, 70, -70), over(-80, 50, -90)];
// halls: the giant buildings an arena stands in (halls.js): the room and its battle, the building's middle, from there to the room's gate (half), its half sides, its height, how wide and high its two doors are, front: 1 when its front door is the south one (halls.js). light: how many sides the light over a door has, if it is not a ring. The Hull and the Deep are bigger inside than out. A new row goes last: a room's seed is its place in the list
P.halls = [{ map: 'sphere', battle: 'tdm', at: [-57, 220], half: 60, side: [69, 70], tall: 140, gate: 8 },
  { map: 'steel', battle: 'tdm', at: [262, -68], half: 60, side: [69, 70], tall: 140, gate: 8, light: 4 }, // (in the wood east of the towers)
  { map: 'hull', battle: 'tdm', at: [30, -266], half: 60, side: [84, 70], tall: 104, gate: 8, light: 6, front: 1 }, // (on the north bank, by the small bridge: broad and low, as a ship's hall)
  { map: 'deep', battle: 'tdm', at: [250, -294], half: 34, side: [62, 44], tall: 140, gate: 8, light: 3, front: 1 }]; // (in the north wood, over the river from the Steel Cube)
export const OPEN = { ...P, start: { h: 28, at: [-125.5, up(28), -107], face: unit([-0.62, -0.2, -0.76]) }, car: { at: [-119, P.floor + 28 + 1.1, -104], yaw: -Math.PI / 2 },
  spots: ROOFS.spots.map(S => ({ ...S, at: moved(S.at), ...(S.homes && { homes: S.homes.map(h => ({ ...h, at: moved(h.at) })) }) })) };
// where the river's reaches end at the room's wall: the middle of each mouth, how wide it is, the way out
export const riverMouths = ({ river, size }) => { const h = size / 2, out = []; for (const [x0, x1, z0, z1] of river) { if (x1 === h || x0 === -h) out.push({ x: x1 === h ? h : -h, z: (z0 + z1) / 2, wide: z1 - z0, out: [x1 === h ? 1 : -1, 0] }); if (z1 === h || z0 === -h) out.push({ x: (x0 + x1) / 2, z: z1 === h ? h : -h, wide: x1 - x0, out: [0, z1 === h ? 1 : -1] }); } return out; };
// the low quay wall round it all, as boxes [x, y, z, sx, sy, sz, dam]. dam: a piece of its own where the river runs out under it. great: the land of the Great Tree is there, so the wall is open to it and goes on round its outer sides
export function quayWall({ size, floor, river = [], great = false }) { const half = size / 2, out = []; for (const [x, z, w, d] of [[half + 0.4, 0, 0.8, size + 1.6], [-half - 0.4, 0, 0.8, size + 1.6], [0, half + 0.4, size, 0.8], [0, -half - 0.4, size, 0.8]]) {
  const cut = riverMouths({ river, size }).filter(m => x ? m.out[0] * x > 0 : m.out[1] * z > 0).map(m => { const c = x ? m.z : m.x; return [c - m.wide / 2, c + m.wide / 2, true]; }).concat(great && x > 0 ? [[...GREAT.z, false]] : []).sort((a, b) => a[0] - b[0]), l = (x ? d : w) / 2, put = (a, b, dam) => out.push([x || (a + b) / 2, floor - 0.5, x ? (a + b) / 2 : z, x ? w : b - a, 3.2, x ? b - a : d, dam]); let from = -l;
  for (const [a, b, dam] of cut) { put(from, a, false); if (dam) put(a, b, true); from = b; } put(from, l, false); }
  if (great) { const [x0, x1] = GREAT.x, [z0, z1] = GREAT.z, w = GREAT.wall, x = (x0 + x1 + w) / 2, y = floor - 0.5; out.push([x1 + w / 2, y, (z0 + z1) / 2, w, 3.2, z1 - z0, false]); for (const z of [z0 - w / 2, z1 + w / 2]) out.push([x, y, z, x1 - x0 + w, 3.2, w, false]); }
  return out; }
export const wetAt = (x, z) => { for (const q of P.river) if (x >= q[0] && x < q[1] && z >= q[2] && z < q[3]) return q; return null; };

// the land a giant building takes, and a way sixteen metres wide through the wood to each of its doors. A tree goes whole or stays, so no bough hangs where its trunk was; a hill is cut, so what grows on the rest of it still stands on it
function clearFor(boxes, { at: [cx, cz], side: [hx, hz] }) {
  const own = [cx - hx - 3, cx + hx + 3, cz - hz - 3, cz + hz + 3], way = [cx - 8, cx + 8, cz - hz - 30, cz + hz + 30], meets = (b, q, m = 0) => b[0] + b[3] / 2 + m >= q[0] && b[0] - b[3] / 2 - m <= q[1] && b[2] + b[5] / 2 + m >= q[2] && b[2] - b[5] / 2 - m <= q[3], out = []; let felled = false;
  const cut = (b, q) => { if (!meets(b, q)) return [b]; const [x0, x1, z0, z1] = [b[0] - b[3] / 2, b[0] + b[3] / 2, b[2] - b[5] / 2, b[2] + b[5] / 2], za = Math.max(z0, q[2]), zb = Math.min(z1, q[3]);
    return [[x0, x1, z0, q[2]], [x0, x1, q[3], z1], [x0, q[0], za, zb], [q[1], x1, za, zb]].filter(p => p[1] - p[0] > 0.5 && p[3] - p[2] > 0.5).map(p => [(p[0] + p[1]) / 2, b[1], (p[2] + p[3]) / 2, p[1] - p[0], b[4], p[3] - p[2], ...b.slice(6)]); };
  for (const b of boxes) { const part = b[6];
    if (part === 'hill') out.push(...cut(b, own).flatMap(p => cut(p, way))); else if (part === 'trunk') { felled = meets(b, own) || meets(b, way, 2.4); if (!felled) out.push(b); }
    else if (part === 'ground' || !meets(b, own) && !(felled && /^(root|bough|leaf)$/.test(part)) && !(/^(log|rock)$/.test(part) && meets(b, way))) out.push(b); }
  return out;
}
// { boxes: [[x, y, z, sx, sy, sz, part]], starts, ground(x, z) }, as city.js gives them
export function openLayout(seed, halls = false, brink = false, great = false) {
  let boxes = []; const y0 = P.floor, L = P.lip, dice = k => mulberry(Math.imul((seed >>> 0) ^ k, 0x9E3779B1)); let r = dice(0x0c17);
  const pick = (a, b) => a + (b - a) * r(), whole = (a, b) => a + Math.floor(r() * (b - a + 1)), storeys = h => Math.round(h / P.storey) * P.storey;
  // from side to side, never past the room's walls; heights over the ground
  const box = (x0, x1, z0, z1, from, to, part) => { x0 = Math.max(-HALF, x0); x1 = Math.min(HALF, x1); z0 = Math.max(-HALF, z0); z1 = Math.min(HALF, z1); if (x1 - x0 > 0.05 && z1 - z0 > 0.05) boxes.push([(x0 + x1) / 2, y0 + (from + to) / 2, (z0 + z1) / 2, x1 - x0, to - from, z1 - z0, part]); };
  const at = (x, z, sx, sz, from, to, part) => box(x - sx / 2, x + sx / 2, z - sz / 2, z + sz / 2, from, to, part);
  const roof = (x, z, sx, sz, top) => at(x, z, sx + L[0] * 2, sz + L[0] * 2, top - L[1], top, 'roof');
  const put = (list, dx, dz) => { for (const [x, y, z, ...b] of list) boxes.push([x + dx, y, z + dz, ...b]); };

  // the land: every dry square, in as few slabs as will do
  const n = P.size / P.cell, done = new Uint8Array(n * n), mid = i => -HALF + (i + 0.5) * P.cell, dry = (i, j) => !done[j * n + i] && !wetAt(mid(i), mid(j));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (!dry(i, j)) continue; let a = i, b = j; while (a + 1 < n && dry(a + 1, j)) a++; grow: while (b + 1 < n) { for (let k = i; k <= a; k++) if (!dry(k, b + 1)) break grow; b++; }
    for (let q = j; q <= b; q++) for (let k = i; k <= a; k++) done[q * n + k] = 1; const e = P.cell / 2; box(mid(i) - e, mid(a) + e, mid(j) - e, mid(b) + e, -P.deep, 0, 'ground'); }

  put(playgroundLayout(seed, true).boxes, 0, 0); put(rooftopsLayout(seed).boxes, ...P.roofs);

  // what stands on a roof: a hut, a tank, a row of machines
  const onRoof = (x, z, sx, sz, h) => { const k = whole(0, 2), px = x + pick(-0.2, 0.2) * sx, pz = z + pick(-0.2, 0.2) * sz; if (k === 0) at(px, pz, 5, 4, h, h + 3.2, 'building'); else if (k === 1) { at(px, pz, 1.2, 1.2, h, h + 3, 'building'); at(px, pz, 4, 4, h + 3, h + 7, 'building'); } else for (const d of [-3, 0, 3]) at(px + d, pz, 2, 2.4, h, h + 1.6, 'building'); };
  // a tower of one to three steps, a ledge round the taller ones; the height it ends at
  const tower = (x, z, side, h) => { const cut = h > 85 ? [0.45, 0.77, 1] : h > 50 ? [0.62, 1] : [1]; let from = 0, w = side; cut.forEach((k, i) => { const to = storeys(h * k); at(x, z, w, w, from, to - L[1], 'tower'); if (to - from > 24) at(x, z, w + 2, w + 2, from + storeys((to - from) * 0.55), from + storeys((to - from) * 0.55) + 0.6, 'roof'); roof(x, z, w, w, to); from = to; if (i < cut.length - 1) w -= 4; }); if (h > 95) at(x, z, 1.4, 1.4, from, from + 14, 'tower'); else onRoof(x, z, w, w, from); return from; };
  // four houses with alleys between them, wide enough to fly
  const houses = (x, z, side, lo, hi) => { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const h = storeys(pick(lo, hi)), sx = whole(11, 12), sz = whole(11, 12), hx = x + a * (side / 2 - sx / 2 - 0.7), hz = z + b * (side / 2 - sz / 2 - 0.7); at(hx, hz, sx, sz, 0, h - L[1], 'building'); roof(hx, hz, sx, sz, h); if (h > 18) at(hx, hz, sx + 2, sz + 2, 7, 7.6, 'roof'); if (r() < 0.6) onRoof(hx, hz, sx * 0.6, sz * 0.6, h); } };
  const clear = (x, z, m) => { for (const q of P.river) if (x > q[0] - m && x < q[1] + m && z > q[2] - m && z < q[3] + m) return false; return Math.abs(x) < HALF - m && Math.abs(z) < HALF - m; };
  const quarter = ({ from, n, pitch = P.blocks.pitch, side = P.blocks.side }, tall, open) => { const tops = {}; for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) { const x = from[0] + i * pitch, z = from[1] + j * pitch; if (!clear(x, z, side / 2 + 3) || open.includes(i + ',' + j)) continue; if (r() < tall) tops[i + ',' + j] = tower(x, z, whole(20, 26), pick(34, 104)); else houses(x, z, side, 10, 36); }
    // bridges between neighbours tall enough for one, over the street
    for (const k in tops) { const [i, j] = k.split(',').map(Number); for (const [a, b] of [[1, 0], [0, 1]]) { const t = tops[(i + a) + ',' + (j + b)]; if (!t || r() < 0.4) continue; const h = storeys(Math.min(tops[k], t) * 0.4), x = from[0] + i * pitch, z = from[1] + j * pitch, e = pitch - 20; at(x + a * pitch / 2, z + b * pitch / 2, a ? e : 4, b ? e : 4, h, h + 0.8, 'bridge'); } } };
  // the south and the east: streets, with two squares left open
  const S = P.blocks; quarter(S, 0.42, P.squares.map(q => q.join())); for (const [i, j] of P.squares) { const x = S.from[0] + i * S.pitch, z = S.from[1] + j * S.pitch; at(x, z, 8, 8, 0, 0.3, 'building'); at(x, z, 4, 4, 0.3, 2.3, 'building'); at(x, z, 1.6, 1.6, 2.3, 12, 'tower'); }
  r = dice(0x0c18); quarter(P.east, 0.2, []);
  // round the Rooftops' towers: a row of houses to the north of them, more streets to the south
  quarter(P.quarters[2], 0, []); quarter(P.quarters[3], 0.3, []);

  // the old town: a ring wall of squares with two gates, a cross of streets, houses with stepped or flat roofs, a square with a tower at its corner, bridges over the alleys
  r = dice(0x0c19); { const T = P.town, [tx, tz] = T.at, [thick, wallH] = T.wall, B = 4, m = Math.ceil(T.r / B), wn = m * 2, key = new Uint8Array(wn * wn), off = i => (i - m + 0.5) * B;
    for (let j = 0; j < wn; j++) for (let i = 0; i < wn; i++) { const d = Math.sqrt(off(i) * off(i) + off(j) * off(j)); if (d < T.r && d >= T.r - thick) key[j * wn + i] = Math.abs(off(i)) < T.gate[0] / 2 ? 2 : 1; }
    for (let j = 0; j < wn; j++) for (let i = 0; i < wn; i++) { const k = key[j * wn + i]; if (!k) continue; let a = i, b = j; while (a + 1 < wn && key[j * wn + a + 1] === k) a++; grow: while (b + 1 < wn) { for (let q = i; q <= a; q++) if (key[(b + 1) * wn + q] !== k) break grow; b++; } for (let q = j; q <= b; q++) for (let c = i; c <= a; c++) key[q * wn + c] = 0; box(tx + off(i) - 2, tx + off(a) + 2, tz + off(j) - 2, tz + off(b) + 2, k === 2 ? T.gate[1] : 0, wallH, 'wall'); }
    // gate towers, two at each gate
    for (const s of [-1, 1]) for (const e of [-1, 1]) { const x = tx + e * (T.gate[0] / 2 + 5), z = tz + s * (T.r - 4); at(x, z, 8, 9, 0, wallH + 7, 'wall'); at(x, z, 9.4, 10.4, wallH + 7, wallH + 8, 'roof'); }
    const inner = T.r - thick - 7, lots = new Map(), cuts = () => { const o = []; let p = T.street / 2; while (p < inner) { const w = whole(11, 18); o.push([p, p + w]); p += w + whole(4, 5); } return o; }, both = () => { const a = cuts(), b = cuts(); return [...a.map(([p, q]) => [-q, -p]).reverse(), ...b]; }, xs = both(), zs = both(), sq = T.square;
    xs.forEach(([x0, x1], a) => zs.forEach(([z0, z1], b) => { if ([[x0, z0], [x1, z0], [x0, z1], [x1, z1]].some(([u, v]) => u * u + v * v > inner * inner) || x1 > -sq && x0 < sq && z1 > -sq && z0 < sq) return; lots.set(a * 100 + b, { a, b, x0: tx + x0, x1: tx + x1, z0: tz + z0, z1: tz + z1 }); }));
    const all = [...lots.values()], near = (x, z) => all.reduce((p, q) => { const d = o => Math.abs((o.x0 + o.x1) / 2 - tx - x) + Math.abs((o.z0 + o.z1) / 2 - tz - z); return d(q) < d(p) ? q : p; }), spires = [near(sq + 9, -sq - 9), near(-inner * 0.6, inner * 0.45)];
    for (const o of all) { const x = (o.x0 + o.x1) / 2, z = (o.z0 + o.z1) / 2, sx = o.x1 - o.x0, sz = o.z1 - o.z0;
      if (spires.includes(o)) { const h = o === spires[0] ? 54 : 38; at(x, z, 9, 9, 0, h, 'wall'); at(x, z, 10.6, 10.6, h, h + 1, 'roof'); at(x, z, 7, 7, h + 1, h + 4, 'roof'); at(x, z, 4, 4, h + 4, h + 8, 'roof'); at(x, z, 1.2, 1.2, h + 8, h + 13, 'roof'); o.h = h; continue; }
      const h = o.h = whole(2, 5) * 3.5; at(x, z, sx, sz, 0, h, 'building');
      if (r() < 0.6) { const along = sx >= sz, across = along ? sz : sx; for (let k = 0; k < 3; k++) { const w = across * (3 - k) / 3 + (k ? 0 : 1.4); at(x, z, along ? sx + (k ? 0 : 1.4) : w, along ? w : sz + (k ? 0 : 1.4), h + k * 1.5, h + (k + 1) * 1.5, 'roof'); } } else roof(x, z, sx, sz, h + 1); }
    for (const o of all) for (const [da, db] of [[1, 0], [0, 1]]) { const q = lots.get((o.a + da) * 100 + o.b + db); if (!q || r() > 0.3) continue; const h = Math.min(o.h, q.h) - 3; if (h < 4) continue; if (da) { const z = (Math.max(o.z0, q.z0) + Math.min(o.z1, q.z1)) / 2; box(o.x1, q.x0, z - 1.5, z + 1.5, h, h + 0.8, 'bridge'); } else { const x = (Math.max(o.x0, q.x0) + Math.min(o.x1, q.x1)) / 2; box(x - 1.5, x + 1.5, o.z1, q.z0, h, h + 0.8, 'bridge'); } }
    at(tx, tz, 7, 7, 0, 0.3, 'wall'); at(tx, tz, 5, 5, 0.3, 1.1, 'wall'); at(tx, tz, 1.4, 1.4, 1.1, 5, 'wall'); } // (the well in the square)

  // the wood, on both banks: low hills in steps a body goes over, great trees with boughs to run on, smaller ones between, fallen logs, rocks
  r = dice(0x0c1a); { const woods = [[-60, 404, -404, -246], [172, 404, -160, 8]], tops = [], hillAt = (x, z) => { let h = 0; for (const t of tops) if (x > t[0] && x < t[1] && z > t[2] && z < t[3] && t[4] > h) h = t[4]; return h; }, stand = [];
    for (const [k, [x0, x1, z0, z1]] of woods.entries()) for (let c = 0; c < (k ? 4 : 8); c++) { let x = pick(x0 + 24, x1 - 24), z = pick(z0 + 20, z1 - 20), w = pick(40, 84), d = pick(36, 70); for (let l = 1, m = whole(2, 4); l <= m && w > 12 && d > 12; l++) { const q = [Math.max(x0, x - w / 2), Math.min(x1, x + w / 2), Math.max(z0, z - d / 2), Math.min(z1, z + d / 2)]; if (q[1] - q[0] < 8 || q[3] - q[2] < 8) break; box(...q, 0, l * 1.5, 'hill'); tops.push([...q, l * 1.5]); w -= pick(10, 20); d -= pick(10, 18); x += pick(-3, 3); z += pick(-3, 3); } }
    const free = (x, z, m) => clear(x, z, m + 2) && stand.every(([a, b, c]) => Math.abs(a - x) > c + m || Math.abs(b - z) > c + m);
    const tree = (x, z, th, tall, boughs, len, bt) => { const y = Math.max(0, Math.min(hillAt(x - th / 2, z - th / 2), hillAt(x + th / 2, z + th / 2), hillAt(x - th / 2, z + th / 2), hillAt(x + th / 2, z - th / 2))); stand.push([x, z, th / 2]); at(x, z, th, th, y, y + tall, 'trunk'); if (th > 4) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) at(x + a * (th / 2 + 1.2), z + b * (th / 2 + 1.2), a ? 2.4 : 1.6, b ? 2.4 : 1.6, y, y + 1.6, 'root');
      for (let k = 0; k < boughs; k++) { const h = y + tall * (0.28 + 0.6 * (k + r() * 0.6) / boughs), l = pick(...len), d = whole(0, 3), a = [1, -1, 0, 0][d], b = [0, 0, 1, -1][d], o = th / 2 + l / 2; at(x + a * o, z + b * o, a ? l : bt, b ? l : bt, h, h + bt * 0.7, 'bough'); at(x + a * (th / 2 + l * 0.7), z + b * (th / 2 + l * 0.7), l * 0.7, l * 0.7, h + bt * 0.7 + 2.6, h + bt * 0.7 + 4.6, 'leaf'); }
      const w = th > 4 ? 17 : pick(7, 10); at(x, z, w, w, y + tall - 2, y + tall + 2.5, 'leaf'); at(x, z, w * 0.62, w * 0.62, y + tall + 2.5, y + tall + 5.5, 'leaf'); };
    for (const [x0, x1, z0, z1] of woods) for (let z = z0 + 20; z < z1; z += 44) for (let x = x0 + 20; x < x1; x += 46) { const px = x + pick(-9, 9), pz = z + pick(-9, 9); if (r() < 0.7 && free(px, pz, 6)) tree(px, pz, whole(5, 8), pick(62, 104), 5, [11, 20], 2.4); }
    for (const [x0, x1, z0, z1] of woods) for (let z = z0 + 10; z < z1; z += 25) for (let x = x0 + 10; x < x1; x += 25) { const px = x + pick(-7, 7), pz = z + pick(-7, 7); if (r() < 0.62 && free(px, pz, 5)) tree(px, pz, whole(2, 3), pick(20, 44), whole(1, 3), [5, 9], 1.4); }
    for (let k = 0; k < 30; k++) { const [x0, x1, z0, z1] = woods[k % 3 ? 0 : 1], x = pick(x0 + 12, x1 - 12), z = pick(z0 + 12, z1 - 12), a = r() < 0.5, l = pick(9, 20), t = pick(1.2, 1.9); if (!free(x, z, l / 2)) continue; const y = hillAt(x, z); if (hillAt(x - (a ? l / 2 : 0), z - (a ? 0 : l / 2)) !== y || hillAt(x + (a ? l / 2 : 0), z + (a ? 0 : l / 2)) !== y) continue; if (k % 2) at(x, z, a ? l : t, a ? t : l, y, y + t, 'log'); else { at(x, z, l * 0.6, l * 0.5, y, y + 3, 'rock'); at(x + 1, z - 1, l * 0.36, l * 0.3, y + 3, y + 5.5, 'rock'); } stand.push([x, z, l / 2]); }
    // a great tree fallen across the river, to run over
    at(204, -212, 3, 60, -0.6, 1.6, 'log'); }

  // the bridges over the river: a deck level with the ground, a low wall down each side; the wide one hangs between two gates of 46 m
  for (const [x0, x1, z0, z1] of P.bridges.slice(0, 4)) { const along = x1 - x0 > z1 - z0; box(x0, x1, z0, z1, 0, 0.3, 'bridge'); for (const e of [0, 1]) { const w = 0.6; if (along) box(x0 + 3, x1 - 3, e ? z1 - w : z0, e ? z1 : z0 + w, 0.3, 1.2, 'rail'); else box(e ? x1 - w : x0, e ? x1 : x0 + w, z0 + 3, z1 - 3, 0.3, 1.2, 'rail'); } }
  { const [x0, x1, z0, z1] = P.bridges[0]; for (const x of [x0 + 11, x1 - 11]) { for (const z of [z0 - 2.4, z1 + 2.4]) at(x, z, 4, 4, -P.deep, 46, 'pylon'); for (const h of [16, 30, 43]) at(x, (z0 + z1) / 2, 2.4, z1 - z0 + 0.8, h, h + 2, 'pylon'); } for (const z of [z0 - 2.4, z1 + 2.4]) box(x0 + 13, x1 - 13, z - 0.6, z + 0.6, 30.4, 31.6, 'pylon'); }
  { const [x0, x1, z0, z1] = P.bridges[2], x = (x0 + x1) / 2; for (const z of [z0 + 18, z1 - 18]) at(x, z, x1 - x0 + 2, 5, -P.deep, 0, 'wall'); } // (the old town's: two piers in the water)
  // steps out of the river, on both banks, a pair every so often
  for (const z of [-40, 60, 180]) for (const [x, s] of [[-176, 1], [-136, -1]]) for (let k = 0; k < 4; k++) box(Math.min(x, x + s * (4 - k)), Math.max(x, x + s * (4 - k)), z - 4, z + 4, -P.deep + (k ? 2.6 + (k - 1) * 0.6 : 0), -P.deep + 2.6 + k * 0.6, 'wall');
  for (const x of [-330, -110, 40]) for (const [z, s] of [[-176, 1], [-136, -1]]) for (let k = 0; k < 4; k++) box(x - 4, x + 4, Math.min(z, z + s * (4 - k)), Math.max(z, z + s * (4 - k)), -P.deep + (k ? 2.6 + (k - 1) * 0.6 : 0), -P.deep + 2.6 + k * 0.6, 'wall');

  // the giant buildings, over the streets that would stand there: one mass with a tunnel in from each end (they never meet: between them is the room, which is a world of its own), a frame round each door, ledges to run on, and a roof in steps.
  // Put in last and with no dice, so the rest of the city is the same with them and without
  if (halls) for (const S of P.halls) { const [cx, cz] = S.at, [hx, hz] = S.side, g = S.gate / 2, T = S.tall, end = S.half - 4; boxes = clearFor(boxes, S);
    for (const e of [-1, 1]) at(cx + e * (hx + g) / 2, cz, hx - g, hz * 2, 0, T - 12, 'hall'); at(cx, cz, g * 2, hz * 2, S.gate, T - 12, 'hall'); at(cx, cz, g * 2, end * 2, 0, S.gate, 'hall');
    for (const [d, a, b] of [[10, T - 12, T - 6], [22, T - 6, T]]) at(cx, cz, (hx - d) * 2, (hz - d) * 2, a, b, 'hall');
    for (const h of [42, 84, T - 12]) if (h === T - 12 || h < T - 20) at(cx, cz, hx * 2 + 3, hz * 2 + 3, h - 1.2, h, 'hallrim');
    for (const e of [-1, 1]) for (let k = -4; k <= 4; k++) { const o = k * 19; if (Math.abs(o) > 30 && Math.abs(o) < hx - 7) at(cx + o, cz + e * (hz + 0.6), 3, 1.2, 0, T - 13.2, 'hallrib'); if (Math.abs(o) < hz - 7) at(cx + e * (hx + 0.6), cz + o, 1.2, 3, 0, T - 13.2, 'hallrib'); } // (ribs up the walls, to climb between; none across the light over a door: cityroom.js)
    for (const e of [-1, 1]) { const z = cz + e * (hz + 0.75); for (const d of [-1, 1]) at(cx + d * (g + 1), z, 2, 1.5, 0, S.gate + 2, 'hallgate'); at(cx, z, g * 2, 1.5, S.gate, S.gate + 2, 'hallgate'); } }
  if (brink) for (const [x, y, z, sx, sy, sz, dam] of quayWall({ ...P, great })) if (!dam) boxes.push([x, y, z, sx, sy, sz, 'quay']); // (a wall to get over: past it is brink.js. The river has none before it, and takes along who swims there)
  if (great) boxes.push(...greatBoxes(seed));
  const [x, , z] = OPEN.start.at, row = 9.8; return { boxes, starts: [[x + row, y0 + P.lip[1] + 27, z], [row, y0, 0]], ground: (x, z) => wetAt(x, z) ? y0 - P.deep : y0 }; // (row: a duel's one soldier is the first of a row of eight, world.placeAtGateWall)
}
