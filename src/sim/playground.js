/* The Playground: one room with every move in it, a loop to play alone (docs/superpowers/specs/2026-12-26-one-movement-design.md). Down a street between towers on ropes, along a long bare wall where the street's left side goes on,
   to the right up between the two walls of an alley, up a wall with a ledge every six metres to a roof, off its edge on to open ground, and back over low things and four single edges, each higher than the last, to where you began. Its boxes are the City's kinds (city.js), so ropes,
   hands and feet treat them the same. The seed changes how tall the towers are and where the low things lie, never the way round. Nothing is a pit or a closed yard: every gap is wide enough for a body, and every one is open */
import { mulberry, R } from './constants.js';

// size: metres wall to wall. tall: the room's height. floor: the ground's. street: its sides (x) and its ends (z). gap: between the towers on its right, a way out of it. terrace: how far a tower steps back above its lower part. lip: how far a roof stands out, and how thick it is.
// wall: the bare wall's height; it goes on from the street's left side to z `end`. alley: its ends (x), its sides (z), its walls' height. climb: the house with the ledges: its sides, how many ledges, how far apart, how far out and how thick; its roof's top is the last step.
// left, right, east: how tall the towers are, from the start on, give or take `vary`. inner: the towers on the open ground, [x, z, side, height]. low: the things to run over, one a `cell` of the open ground (x0, x1, z0, z1) at most, `clear` m from anything else, as [wide, steps, deep]. A step is `rise` m up and the next one `inset` m in from it:
// over 0.3 m the edge of a box is no footing for a body (GRAV.footing) and one met at a slant stops him dead, unless his room's row goes over edges (moves.js, ledge), so what is higher goes up in steps, but for the edges
// edges: single boxes with upright sides and a flat top, on the way from the last stop to the first behind the street's end, run at toward -x: the side of the first one he meets (x), its sides (z), how deep each is, how far from one to the next, their heights. The first stop is in the middle of a gap: none is behind his back there
const P = { size: 256, tall: 140, floor: -70, street: { x: [-95, -81], z: [-47, 105] }, gap: 8, deep: 24, terrace: 4, lip: [0.7, 1], vary: 4,
  wall: { end: -110, h: 28 }, alley: { x: [-76, -50], z: [-117.5, -112.5], h: 32, thick: 10 }, climb: { x: [-36, 24], z: -100, step: 6, n: 3, out: 1, thick: 0.6, top: 25 },
  left: [78, 95, 66, 88, 72], right: [68, 82, 94, 70, 86], east: { x: 78, h: [38, 56, 30, 62, 44] }, inner: [[30, 40, 22, 72], [-32, -45, 20, 58], [40, -45, 22, 64], [48, 92, 22, 46]],
  low: { x: [-52, 72], z: [-80, 122], cell: 13, share: 0.6, clear: 4, rise: 0.3, inset: 1.25, kinds: [[7, 1, 1.2], [1.2, 1, 7], [7, 3, 7], [5, 2, 5]] },
  edges: { x: -64, z: [113, 125], deep: 3, apart: 15, h: [0.5, 1, 1.5, 2] } };
const mid = ([a, b]) => (a + b) / 2, foot = P.floor + R, SX = mid(P.street.x), AZ = mid(P.alley.z), CX = P.climb.x, up = foot + P.climb.top;

// stops: the way round in order, a body's middle where it stands there, and the way it looks
// jail: the station's cell (a chase's, chase.js), on the ground floor of the first block at the east side, its bars to the open ground. x, z: its sides; h: its height; sill: the wall under the bars; bar: [how thick, how far apart]. at: where he stands in it
const JAIL = { x: [P.east.x, P.east.x + 7], z: [-109, -102], h: 5, sill: 0.8, head: 3.8, bar: [0.18, 0.75] };
// the station round the cell. hall: the corridor; lobby: behind the door; door: the way in from the open ground, in the west wall (z, and its height); north: the z of the cells across the corridor; cells: the x of each cell beside his and across;
// gate: the x of the gap in his bars, shut by a gate the rules keep (chase.js); desk: a box in the lobby; pad: where the car comes down. inmates: who is in, where (x, z), doing what, facing where; the first shares his cell. bunks: [x, z] of each bed's middle
const STN = { hall: { x: [78.6, 106], z: [-102, -98] }, lobby: { x: [78.6, 85], z: [-98, -84] }, door: { z: [-92.4, -89.2], h: 3.3 }, north: [-98, -91], cells: [[85.6, 92], [92.6, 99], [99.6, 106]], gate: [80.4, 82.8], desk: [82.6, 84.4, -88, -86.4], pad: [69, -90.8],
  inmates: [{ at: [83.4, -107.4], pose: 'read', face: [-1, 0, 0.4] }, { at: [88.8, -107.9], pose: 'sleep' }, { at: [90.2, -104.6], pose: 'pace', face: [0, 0, 1] }, { at: [95.8, -107.3], pose: 'read', face: [0, 0, 1] }, { at: [102.8, -107.9], pose: 'sleep' },
    { at: [88.8, -92.6], pose: 'sit', face: [0, 0, -1] }, { at: [95.8, -92.1], pose: 'sleep' }, { at: [97.6, -95.2], pose: 'read', face: [-1, 0, -1] }, { at: [102.8, -94.6], pose: 'pace', face: [0, 0, -1] }],
  bunks: [[80.6, -107.9], [88.8, -107.9], [95.8, -107.9], [102.8, -107.9], [88.8, -92.1], [95.8, -92.1], [102.8, -92.1]] };
export const PLAY = { ...P, jail: { ...JAIL, ...STN, at: [mid(JAIL.x), foot, mid(JAIL.z)] }, stops: [
  { id: 'street', at: [SX, foot, P.street.z[1] + 5], face: [0, 0, -1] },
  { id: 'wall', at: [P.street.x[0] + 4, foot, P.street.z[0] + 2], face: [0, 0, -1] },
  { id: 'alley', at: [P.alley.x[0] - 2, foot, AZ], face: [1, 0, 0] },
  { id: 'ledges', at: [CX[0] - 4, foot, AZ], face: [1, 0, 0] },
  { id: 'roof', at: [CX[0] + 3, up, AZ], face: [1, 0, 0] },
  { id: 'drop', at: [CX[1] - 12, up, P.climb.z - 2], face: [0, 0, 1] },
  { id: 'back', at: [-46, foot, P.street.z[1] + 10], face: [-1, 0, 0] } ] };

// { boxes: [[x, y, z, sx, sy, sz, part]], starts, giants, town, ground(x, z) }, as city.js gives them
export function playgroundLayout(seed, jail = false) {
  const r = mulberry(Math.imul((seed >>> 0) ^ 0x91a7, 0x9E3779B1)), boxes = [], half = P.size / 2, y0 = P.floor, S = P.street, A = P.alley, C = P.climb, long = S.z[1] - S.z[0], vary = h => Math.round(h + (r() * 2 - 1) * P.vary);
  // from side to side, never past the room's walls
  const box = (x0, x1, z0, z1, from, to, part) => { x0 = Math.max(-half, x0); x1 = Math.min(half, x1); z0 = Math.max(-half, z0); z1 = Math.min(half, z1); boxes.push([(x0 + x1) / 2, y0 + (from + to) / 2, (z0 + z1) / 2, x1 - x0, to - from, z1 - z0, part]); };
  const roof = (x0, x1, z0, z1, top) => box(x0 - P.lip[0], x1 + P.lip[0], z0 - P.lip[0], z1 + P.lip[0], top - P.lip[1], top, 'roof');
  // a block with a flat roof and a hut on it, well in from every edge
  const block = (x0, x1, z0, z1, from, h, part) => { box(x0, x1, z0, z1, from, h - P.lip[1], part); roof(x0, x1, z0, z1, h); const x = (x0 + x1) / 2, z = (z0 + z1) / 2; box(x - 2.5, x + 2.5, z - 2, z + 2, h, h + 3.2, 'building'); };
  // a tower on the street (side: which way the street is): its upper part steps back from it, so there is a terrace to land and run on
  const tower = (x0, x1, z0, z1, h, side) => { const at = Math.round(h * 0.6), t = P.terrace; box(x0, x1, z0, z1, 0, at - P.lip[1], 'tower'); roof(x0, x1, z0, z1, at); block(side < 0 ? x0 + t : x0, side > 0 ? x1 - t : x1, z0, z1, at, h, 'tower'); };
  const l = long / P.left.length; P.left.forEach((h, i) => tower(-half, S.x[0], S.z[1] - (i + 1) * l, S.z[1] - i * l, vary(h), 1));
  const n = P.right.length, w = (long - P.gap * (n - 1)) / n; P.right.forEach((h, i) => { const z = S.z[1] - i * (w + P.gap); tower(S.x[1], S.x[1] + P.deep, z - w, z, vary(h), -1); });
  box(-half, S.x[0], P.wall.end, S.z[0], 0, P.wall.h, 'building');
  box(A.x[0], A.x[1], A.z[1], A.z[1] + A.thick, 0, A.h, 'building'); box(A.x[0], A.x[1], -half, A.z[0], 0, A.h, 'building');
  box(C.x[0], C.x[1], -half, C.z, 0, C.top - P.lip[1], 'building'); roof(C.x[0], C.x[1], -half, C.z, C.top); for (let i = 1; i <= C.n; i++) box(C.x[0] - C.out, C.x[0], -half, C.z, i * C.step - C.thick, i * C.step, 'roof');
  const e = P.size / P.east.h.length; P.east.h.forEach((h, i) => { const z0 = -half + i * e, z1 = z0 + e, up = vary(h), x = P.east.x; if (i || !jail) { block(x, half, z0, z1, 0, up, 'tower'); return; }
    // the police station: the same block, its ground floor a lobby behind a door, a corridor, cells with bars on both sides of it, and his own at the corner with a window to the open ground
    const J = JAIL, T = STN, H = J.h, bar = (bx, bz) => box(bx - 0.09, bx + 0.09, bz - 0.09, bz + 0.09, 0, J.head, 'bar');
    const rowX = (z, a, b, skip) => { box(a, b, z - 0.3, z + 0.3, J.head, H, 'station'); for (let bx = a + 0.45; bx < b - 0.2; bx += 0.9) if (!skip || bx < skip[0] - 0.05 || bx > skip[1] + 0.05) bar(bx, z); };
    block(x, half, z0, z1, H, up, 'tower'); box(x, half, z0, J.z[0], 0, H, 'station'); box(T.hall.x[1], half, J.z[0], T.north[1], 0, H, 'station'); box(T.lobby.x[1], half, T.north[1], z1, 0, H, 'station'); box(x, T.lobby.x[1], T.lobby.z[1], z1, 0, H, 'station');
    box(x, x + 0.6, J.z[1], T.door.z[0], 0, H, 'station'); box(x, x + 0.6, ...T.door.z, T.door.h, H, 'station'); box(x, x + 0.6, T.door.z[1], T.lobby.z[1], 0, H, 'station');
    box(x, x + 0.6, ...J.z, 0, J.sill, 'station'); box(x, x + 0.6, ...J.z, J.head, H, 'station'); for (let z = J.z[0] + J.bar[1]; z < J.z[1] - 0.2; z += J.bar[1]) box(x + 0.2, x + 0.2 + J.bar[0], z - J.bar[0] / 2, z + J.bar[0] / 2, J.sill, J.head, 'bar');
    box(T.lobby.x[1], T.lobby.x[1] + 0.6, ...T.north, 0, H, 'station'); for (const [, px] of T.cells.slice(0, -1)) { box(px, px + 0.6, ...J.z, 0, H, 'station'); box(px, px + 0.6, ...T.north, 0, H, 'station'); }
    // (between his cell and the next: bars, so he sees who is beside him)
    box(J.x[1], J.x[1] + 0.6, ...J.z, J.head, H, 'station'); for (let z = J.z[0] + 0.45; z < J.z[1] - 0.2; z += 0.9) bar(J.x[1] + 0.3, z);
    rowX(J.z[1], x + 0.6, J.x[1], T.gate); rowX(J.z[1], J.x[1] + 0.6, T.hall.x[1]); rowX(T.north[0], T.lobby.x[1] + 0.6, T.hall.x[1]); box(...T.desk, 0, 1.1, 'station'); });
  for (const [x, z, s, h] of P.inner) block(x - s / 2, x + s / 2, z - s / 2, z + s / 2, 0, vary(h), 'tower');
  // the low things, on the open ground only: each in the middle of its own cell or a little off it, so two never stand close
  const L = P.low, solid = boxes.slice(); for (let z = L.z[0]; z + L.cell <= L.z[1]; z += L.cell) for (let x = L.x[0]; x + L.cell <= L.x[1]; x += L.cell) { const [sx, steps, sz] = L.kinds[Math.floor(r() * L.kinds.length)], cx = x + L.cell / 2 + r() * 2 - 1, cz = z + L.cell / 2 + r() * 2 - 1, on = r() < L.share;
    const free = solid.every(([bx, by, bz, bw, bh, bd]) => by - bh / 2 > y0 + 4 || Math.max(Math.abs(cx - bx) - (sx + bw) / 2, Math.abs(cz - bz) - (sz + bd) / 2) >= L.clear) && PLAY.stops.every(({ at }) => Math.max(Math.abs(cx - at[0]) - sx / 2, Math.abs(cz - at[2]) - sz / 2) >= L.clear);
    if (on && free) for (let k = 0; k < steps; k++) { const a = sx / 2 - k * L.inset, b = sz / 2 - k * L.inset; box(cx - a, cx + a, cz - b, cz + b, k * L.rise, (k + 1) * L.rise, 'building'); } }
  // (after the low things, so that nothing the seed has placed moves)
  P.edges.h.forEach((h, i) => { const x = P.edges.x - i * P.edges.apart; box(x - P.edges.deep, x, ...P.edges.z, 0, h, 'building'); });
  // (a duel's one soldier is the first of a row of eight, world.placeAtGateWall: 9.8 m to the left of the row's middle)
  const [x, , z] = PLAY.stops[0].at, row = 9.8; return { boxes, starts: [[x + row, y0, z], [x + row, y0, S.z[0] + 10]], giants: [], town: null, ground: () => y0 };
}
