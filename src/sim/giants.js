// Practice giants, in the forest: tall still figures that stand in the lanes. A giant is boxes (GIANT), and its boxes are among the world's stars (part 'giant'), so it is flown into, shot,
// roped and seen past exactly as a trunk is. It has one weak spot, a small box at the back of its neck: a blade that goes through that fast enough (GRAV.giantCut) drops it,
// and it is out of play for GRAV.giantBack seconds, then stands again where it was. It does not move, think or attack. world.giants[i] = { i, pos (the ground under it), k (the way it
// faces: 0 +x, 1 +z, 2 -x, 3 -z), face [x, z], boxes (its stars: legs, torso, head), weak { min, max, c }, down, upAt, drops }
import { V3, GRAV, GIANT, GROUND_START, mulberry } from './constants.js';
import { FOREST } from './battles.js';
import { W, emit } from './ctx.js';
import { releaseLine } from './line.js';
import { pilotStats } from './combat.js';

const SUNK = 1000; // a giant that is down has its boxes this far under the ground: nothing in the room meets them there
const box = (c, sx, sy, sz) => { const h = V3(sx / 2, sy / 2, sz / 2); return { c, h, min: c.clone().sub(h), max: c.clone().add(h) }; };
function makeGiant(w, i, x, z, k, y0 = FOREST.floor) {
  const G = GIANT, sg = k < 2 ? 1 : -1, alongX = k % 2 === 0, boxes = [];
  // a part: across the shoulders, tall, front to back, with its foot `up` metres over the ground and its centre `fwd` metres toward the face
  const part = ([across, tall, deep], up, fwd = 0) => box(V3(x + (alongX ? sg * fwd : 0), y0 + up + tall / 2, z + (alongX ? 0 : sg * fwd)), alongX ? deep : across, tall, alongX ? across : deep);
  for (const [size, up] of [[G.legs, 0], [G.torso, G.legs[1]], [G.head, G.height - G.head[1]]]) { const st = part(size, up); st.i = w.stars.length; st.part = 'giant'; st.giant = i; w.stars.push(st); boxes.push(st); }
  const weak = part(G.weak, G.weakUp - G.weak[1] / 2, -(G.torso[2] - G.weak[2]) / 2);
  return { i, pos: V3(x, y0, z), k, face: alongX ? [sg, 0] : [0, sg], boxes, weak, down: false, upAt: 0, drops: 0 };
}
// FOREST.giants of them, from the world's seed: in the middle of lanes (the squares between four trunks), never within GIANT.clear of where a suit starts,
// and never on the open line between the gates. They come in pairs through the centre of the room, so neither side has more of them near it, and the odd one goes where the seed says
export function makeGiants(w) {
  const F = FOREST, r = mulberry(Math.imul((w.seed >>> 0) ^ 0x61a17, 0x9E3779B1)), cells = [], lane = i => (i - (F.n - 2) / 2) * F.pitch, start = (GROUND_START[w.map] || [Infinity])[0];
  for (let j = 0; j < F.n - 1; j++) for (let i = 0; i < F.n - 1; i++) { const x = lane(i), z = lane(j); if (x !== 0 && (z > 0 || (z === 0 && x > 0)) && Math.abs(z) <= start - GIANT.clear) cells.push([x, z]); }
  w.giants = []; const add = (x, z, k) => w.giants.push(makeGiant(w, w.giants.length, x, z, k));
  for (let n = 0; n < Math.floor(F.giants / 2) && cells.length; n++) { const [x, z] = cells.splice(Math.floor(r() * cells.length), 1)[0], k = Math.floor(r() * 4); add(x, z, k); add(-x, -z, (k + 2) % 4); }
  if (F.giants % 2 && cells.length) { const [x, z] = cells.splice(Math.floor(r() * cells.length), 1)[0], sg = r() < 0.5 ? -1 : 1; add(sg * x, sg * z, Math.floor(r() * 4)); }
}
// giants where a map says: [x, y of the ground under it, z, the way it faces] each (the wilds)
export function placeGiants(w, spots) { w.giants = []; for (const [x, y, z, k] of spots) w.giants.push(makeGiant(w, w.giants.length, x, z, k, y)); }
const lift = (g, dy) => { for (const b of g.boxes) { b.c.y += dy; b.min.y += dy; b.max.y += dy; } };
// the giant goes down, cut by s with a blade moving at `speed` against it. Ropes on it have nothing to hold
export function dropGiant(g, s, speed, at) {
  if (g.down) return;
  for (const o of W.soldiers) for (const l of [o.line, o.line2]) { if (!l || l.body) continue; if (l.wraps && l.wraps.some(w => g.boxes.includes(w.st))) { releaseLine(o, false, l); continue; } if (g.boxes.some(b => Math.max(b.min.x - l.at.x, l.at.x - b.max.x, b.min.y - l.at.y, l.at.y - b.max.y, b.min.z - l.at.z, l.at.z - b.max.z) < 0.2)) releaseLine(o, false, l); }
  g.down = true; g.upAt = W.time + GRAV.giantBack; g.drops++; lift(g, -SUNK); const ps = pilotStats(s); if (ps) ps.giants++;
  emit('giantDown', { giant: g.i, by: s.id, speed, own: s.vel.length(), tick: W.tick, at: at.toArray() });
}
export function giantsStep() {
  for (const g of W.giants) if (g.down && W.time >= g.upAt) { g.down = false; lift(g, SUNK); emit('giantUp', { giant: g.i }); }
}
