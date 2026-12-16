// Mines (constants.MINE; a battle's `mines` setting, off unless chosen). A suit lays one on the surface it touches, where it stays, a thing in the room (W.mines) until it goes off:
// at its layer's signal from anywhere (the command's `detonate`, once it is armed), or when anything hits it, whoever's: a shot, a cut, another burst. Its burst is a grenade's (grenade.blast).
// A floating room has no ground, so a mine is pressed onto something: laid with nothing under the hand it would only ride beside the suit at his own speed, a grenade with no fuse, so it is not laid
import { V3, MINE, BLADE } from './constants.js';
import { W, emit } from './ctx.js';
import { nearestSurface, raySphere, rayEnv } from './physics.js';
import { eyeOf } from './combat.js';
import { blast } from './grenade.js';

const _n = V3(), _d = V3(), _e = V3();
// how many mines this suit has laid that are still in the room
export const laidBy = (w, s) => (w.mines || []).reduce((k, m) => k + (m.owner === s.id), 0);
// a mine may be set off by its layer's signal: laid at least MINE.arm ago
export const armed = (w, m) => w.time - m.t >= MINE.arm - 1e-9;

// lay one on the surface he touches, at the point of it nearest him, facing out of it. Returns the mine, or why not (a string)
export function layMine(s) {
  if (s.fr.arms) return 'Arms frozen';
  if (s.zombie || s.carry || !(s.mines > 0)) return s.carry ? 'Both hands on the flag' : 'No mines left';
  if (!s.contact) return 'Nothing to lay it on: touch a surface';
  const r = nearestSurface(s.pos, _n, 0), at = s.pos.clone().addScaledVector(_n, MINE.size - r.d);
  const m = { id: W.mineSeq++, owner: s.id, army: s.army.id, t: W.time, pos: at, n: _n.clone(), star: r.star ? r.star.i : -1 };
  s.mines--; W.mines.push(m);
  emit('mineLaid', { id: s.id, m: m.id, at: at.toArray(), n: m.n.toArray() });
  return m;
}
// his signal: every armed mine of his in the room goes off, in the order they were laid. Returns how many, or why none (a string)
export function detonate(s) {
  if (s.fr.arms) return 'Arms frozen';
  const mine = W.mines.filter(m => m.owner === s.id && armed(W, m)); if (!mine.length) return W.mines.some(m => m.owner === s.id) ? 'Not armed yet' : 'No mine of yours in the room';
  for (const m of mine) setOff(m, s, 'signal');
  return mine.length;
}
// it goes off: out of the room, then its burst, credited to whoever set it off. how: 'signal', 'shot', 'cut' or 'burst'
export function setOff(m, by, how) {
  const i = W.mines.indexOf(m); if (i < 0) return; W.mines.splice(i, 1);
  emit('mineGone', { m: m.id, owner: m.owner, by: by ? by.id : -1, how, at: m.pos.toArray() });
  blast(m.pos, by, MINE.r, MINE.lock, { g: -1, mine: m.id, by: by ? by.id : -1 });
}
// a burst at `at` reaching r: every mine within it with nothing of the room between goes off as well, nearest first
export function chainMines(at, by, r) {
  const near = [];
  for (const m of W.mines) { const len = _d.subVectors(m.pos, at).length(); if (len > r + MINE.size) continue; if (len > 1e-6 && rayEnv(at, _d.divideScalar(len)) < len - MINE.size) continue; near.push([len, m]); }
  near.sort((a, b) => a[0] - b[0] || a[1].id - b[1].id); for (const [, m] of near) setOff(m, by, 'burst');
}
// the nearest mine a shot from o along unit d meets before t, and how far: { m, t }, or null
export function mineAlong(o, d, t) {
  let best = null; for (const m of W.mines) { const tm = raySphere(o, d, m.pos, MINE.size); if (tm > 0 && tm < t) { t = tm; best = m; } }
  return best ? { m: best, t } : null;
}
// a cut along aim: every mine within the blade's reach of the eye and inside its cone goes off, as the ropes there are cut
export function cutMines(s, aim, reach) {
  if (!W.mines.length) return 0; eyeOf(s, _e); const hit = [];
  for (const m of W.mines) { _d.subVectors(m.pos, _e); const len = _d.length(), gap = len - MINE.size; if (gap > reach) continue; if (len > 1e-6 && _d.dot(aim) / len < BLADE.cone && gap > 0.2) continue; hit.push(m); }
  for (const m of hit) setOff(m, s, 'cut');
  return hit.length;
}
