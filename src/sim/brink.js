/* The end of the Open City is a real place: the city stands on a rock in space (the owner, 2027-01-01). Past the low quay wall there is no weight and no air. Whoever goes over it floats on with the speed he had, has no use of his hands, and is dead for want of air BRINK.air seconds later;
   what is left of him floats on until he is back in the city, as after any death. The same for everybody: a player, a policeman, a bot, whoever is in the car (whose engine dies out there too, car.js), a body thrown over, a blade, a grenade, a flag.
   Nothing tells a player beforehand, and nothing may: no word, no mark on a map. Only in a world made with `brink: true`; without it the room has the walls it always had, and old recordings play on.
   The rock is the one that is drawn (client/cityrim.js draws rockRows), so no body lands on air or falls into stone. (Bodies only: the car, a blade and a grenade go by it) */
import { V3, R, H, HX, mulberry, dsin } from './constants.js';
import { W, emit } from './ctx.js';
import { OPEN, riverMouths } from './opencity.js';
import { GREAT, onGreat } from './greattree.js';
import { letGoAll } from './halls.js';
import { freezePart } from './combat.js';

// wall: how thick the quay wall is, m: past its outer side it begins. far: how far out the room's own sides then stand, farther than anything thrown over gets before it is taken back. air: seconds from there to his death. lift: m/s up for one who walks off, so that he leaves the stone. turn: how much of his speed goes into tumbling, once dead
// stop: m before the wall at which a bot goes no further out by himself, and legs: m/s over which it is no walking
// car: seconds after which the car, out there, is back in its place. back: what a body keeps of its speed into the rock
export const BRINK = { wall: 0.8, far: 600, air: 1, lift: 0.7, turn: 0.09, stop: 1.2, legs: 14, car: 6, back: 0.35 };
export const overEdge = p => !!W.brink && (Math.abs(p.x) > HX + BRINK.wall || Math.abs(p.z) > H + BRINK.wall) && !(W.great && onGreat(p.x, p.z, BRINK.wall));

// who is put somewhere by hand (the police with the one they have: chase.js) is put inside the wall, m from it; off its top he is put down behind it
export function keepIn(p, m = 1.6) { if (!W.brink) return p; if (W.great && p.x > HX - m && onGreat(p.x, p.z, 9)) { p.x = Math.min(p.x, GREAT.x[1] - m); p.z = Math.max(GREAT.z[0] + m, Math.min(GREAT.z[1] - m, p.z)); return p; } const x = HX - m, z = H - m; if (Math.abs(p.x) <= x && Math.abs(p.z) <= z) return p; p.x = Math.max(-x, Math.min(x, p.x)); p.z = Math.max(-z, Math.min(z, p.z)); if (p.y < OPEN.floor + 3 && p.y > OPEN.floor) p.y = OPEN.floor + R; return p; }

/* the rock from its rim down: [metres out past the wall, how much of that the dice may add, metres down, how much that may move] */
const FALL = [[0.4, 0, 1.6, 0], [2, 4, 3, 1], [5, 12, 9, 5], [8, 28, 20, 9], [11, 56, 36, 15], [14, 90, 60, 22], [15, 118, 94, 28], [12, 126, 140, 34], [0, 110, 200, 36], [-30, 70, 270, 36], [-110, 50, 330, 30], [-220, 40, 385, 24], [-330, 20, 425, 16], [-415, 0, 440, 0]];
export const ROCK = { rows: FALL.length, sides: 320 }; const ROW = ROCK.sides + 1, len = (x, z) => Math.sqrt(x * x + z * z);
// a point on the rock: t goes once round the city's square, out is metres past its wall
function onSquare(t, half, out) { const s = (t % 1 + 1) % 1 * 4, i = Math.floor(s), u = (s - i) * 2 - 1, [x, z] = [[1, u], [-u, 1], [-1, -u], [u, -1]][i], round = Math.min(1, out / 160), k = half + out, c = k * (1 - round) + k * 1.12 / len(x, z) * round; return [x * c, z * c]; }
// its points, row by row, x, y, z after one another. rd: the dice, which whoever draws it goes on with
export function rockRows(rd = mulberry(90210)) {
  const pos = [], half = OPEN.size / 2, y0 = OPEN.floor, mouths = riverMouths(OPEN), waves = Array.from({ length: 26 }, () => [1 + Math.floor(rd() * 60), rd() * Math.PI * 2, 0.4 + rd() * 0.6, rd() * 7]), sum = waves.reduce((a, w) => a + w[2] / Math.sqrt(w[0]), 0) * 0.42;
  // (mostly a cliff, with a spur of rock here and there)
  const wave = (t, j) => { let v = 0; for (const [n, a, k, lean] of waves) v += dsin(t * Math.PI * 2 * n + a + j * lean * 0.35) * k / Math.sqrt(n); const c = Math.max(0, Math.min(1, 0.5 + v / sum * 0.75)), q = Math.sqrt(c); return c * q * Math.sqrt(q); };
  // where the river goes over, the rock stands back, so the water has nothing to fall on
  const back = (x, z) => { let k = 1; for (const m of mouths) k = Math.min(k, Math.max(0.05, Math.min(1, (len(x - m.x, z - m.z) - 24) / 40))); return k; };
  FALL.forEach(([out, more, down, dy], j) => { for (let i = 0; i < ROW; i++) {
    const t = (i % ROCK.sides) / ROCK.sides, w = wave(t, j), jag = j && j < FALL.length - 1 ? rd() : 0.5, edge = onSquare(t, half, 0), k = out > 0 ? back(...edge) : 1, [x, z] = onSquare(t + (j ? (jag - 0.5) * 0.4 / ROCK.sides : 0), half, out > 0 ? out * k + more * w * k : out + more * w);
    if (i === ROCK.sides) { const n = pos.length - ROCK.sides * 3; pos.push(pos[n], pos[n + 1], pos[n + 2]); } else pos.push(x, y0 - down - dy * (jag * 0.7 + (1 - w) * 0.6 - 0.6), z); } });
  return pos;
}
let rock = null;
// how high the rock stands at a place past the wall, or -Infinity: nothing is under him there
export function rockTop(x, z) {
  rock ||= rockRows(); const a = Math.abs(x), b = Math.abs(z), k = Math.max(a, b), s = a >= b ? x > 0 ? (z / a + 1) / 2 : 2 + (1 - z / a) / 2 : z > 0 ? 1 + (1 - x / b) / 2 : 3 + (x / b + 1) / 2, c = s / 4 * ROCK.sides, i = Math.min(ROCK.sides - 1, Math.floor(c)), f = c - i;
  let top = -Infinity, m0 = 0, y0 = 0;
  for (let j = 0; j < ROCK.rows; j++) { const p = (j * ROW + i) * 3, q = p + 3, m = Math.max(Math.abs(rock[p]), Math.abs(rock[p + 2])) * (1 - f) + Math.max(Math.abs(rock[q]), Math.abs(rock[q + 2])) * f, y = rock[p + 1] * (1 - f) + rock[q + 1] * f;
    if (j && k >= Math.min(m0, m) && k <= Math.max(m0, m)) top = Math.max(top, Math.abs(m - m0) < 1e-9 ? Math.max(y, y0) : y0 + (y - y0) * (k - m0) / (m - m0)); m0 = m; y0 = y; }
  return top;
}
// a body out there against the rock (physics.collide): the way it is pushed off into n, or false
export function onRock(p, r, n) {
  const y = rockTop(p.x, p.z); if (p.y - r >= y) return false; const e = 0.5, g = (a, b) => { const v = a - b; return Number.isFinite(v) ? Math.max(-6, Math.min(6, v)) : 0; };
  n.set(-g(rockTop(p.x + e, p.z), rockTop(p.x - e, p.z)), 2 * e, -g(rockTop(p.x, p.z + e), rockTop(p.x, p.z - e))).normalize(); p.addScaledVector(n, Math.min(1, (y + r - p.y) * n.y)); return true;
}

// nobody but a player goes over by his own will: a policeman after him stops at the wall. One who was thrown (his hands are gone, or he is faster than any legs) goes as he was thrown
function holdBack(s) {
  if (s.full || s.heldBy || s.drives || W.tick < s.stunT) return; const p = s.pos, v = s.vel; if (v.x * v.x + v.z * v.z > BRINK.legs * BRINK.legs) return;
  const open = W.great && p.x > 0 && onGreat(Math.max(p.x, GREAT.x[0]), p.z), land = open && p.x > HX, x1 = open ? GREAT.x[1] : HX, z0 = land ? GREAT.z[0] : -H, z1 = land ? GREAT.z[1] : H, m = BRINK.stop; // (the land of the Great Tree goes on from the city's east side, and has edges of its own)
  for (const u of [v, s.crawl]) if (u) { if (p.x > x1 - m && u.x > 0 || p.x < m - HX && u.x < 0) u.x = 0; if (p.z > z1 - m && u.z > 0 || p.z < z0 + m && u.z < 0) u.z = 0; } // (a walk is his crawl: physics.js)
}

// once a tick, before the bodies move
export function brinkStep() {
  for (const s of W.soldiers) {
    if (s.held) continue; // (stopped with the time: stop.js)
    if (s.dormant || s.gone || !overEdge(s.pos)) { if (s.adrift != null) s.adrift = null; if (s.pilot == null && !s.dormant && !s.gone) holdBack(s); continue; }
    if (s.adrift == null) {
      s.adrift = W.tick; if (!s.drives) { const walks = !!s.contact && !s.full; letGoAll(s); s.ledge = s.kerb = null; if (walks) s.vel.y = Math.max(s.vel.y, 0) + BRINK.lift; }
      if (!s.full) emit('air', { id: s.id, pos: s.pos.toArray() }); }
    s.stunT = Math.max(s.stunT, W.tick + 3); if (!s.drives) { s.contact = s.crawl = s.absorb = s.run = null; s.grab = s.wantGrab = false; }
    if (s.full || W.tick - s.adrift < BRINK.air * 60) continue;
    // (nothing he wears helps him: a plate or the moment of grace after coming back is against a hit)
    s.shieldT = -99; s.armor = 0; s.hp = undefined; const v = s.vel; if (freezePart(s, 'torso', null)) s.spin.set(v.z * BRINK.turn + 0.3, 0.2, -v.x * BRINK.turn);
  }
  if (W.flags) for (const f of W.flags) if (f.state === 'loose' && overEdge(f.pos)) f.droppedT = -1e9; // (it goes home at once: modes.js)
}
export function brinkMix(w, mix) { for (const s of w.soldiers) if (s.adrift != null) { mix(-37); mix(s.id); mix(s.adrift); } }
