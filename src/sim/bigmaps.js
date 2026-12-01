/* The big rooms (the wilds, the deepwood: BIG in battles.js). Laid out over a kilometre or two, a fight there never happened: the giants stood where the map put them, and the deepwood's
   two starts were the two clearings furthest apart. So the fight is brought to the players, at the world's making, from the seed by a stream of its own (never the world's):
   - a hunt's first giants stand in a ring round the hunters' start, facing it, and the rest wait further out and come in waves (giants.js bigStep walks them in);
   - a duel or a team fight starts its two sides within BIG.near m of each other. */
import { mulberry, dsin, dcos, HX } from './constants.js';
import { BIG } from './battles.js';
import { gridOf, near } from './grid.js';

const _near = [];
export const isBig = w => BIG.maps.includes(w.map) && !!w.groundAt;
// is the ground at x, z dry r m round, no step in it higher than BIG.step, with nothing standing on it, inside the room (BIG.edge / 2 off its walls) and well outside a town's wall?
function clearAt(w, x, z, r) {
  const m = HX - BIG.edge / 2 - r; if (Math.abs(x) > m || Math.abs(z) > m) return false;
  if (w.town && Math.hypot(x - w.town.x, z - w.town.z) < w.town.r + r + 10) return false;
  const y = w.groundAt(x, z), list = near(gridOf(w), x - r, z - r, x + r, z + r, _near);
  for (let j = 0; j < list.length; j++) { const st = w.stars[list[j]]; if (st.max.x <= x - r || st.min.x >= x + r || st.max.z <= z - r || st.min.z >= z + r) continue; if (st.part === 'bed' || st.max.y > y + (st.part === 'ground' ? BIG.step : 0.5)) return false; }
  return true;
}
// where a hunt's giants stand: the layout's giants, each keeping its size, the first BIG.first in a ring BIG.ring m round the hunters' start, the rest at BIG.from m; and the wave each comes in
// (0: there from the start). A giant with no clear spot found keeps the layout's
export function huntSpots(w, wl) {
  const r = mulberry(Math.imul((w.seed >>> 0) ^ 0xb16b0, 0x9E3779B1)), [sx, , sz] = wl.starts[0], all = wl.giants, n1 = Math.min(all.length, BIG.first[w.map] ?? 0), spots = [], waves = [];
  const put = (j, [lo, hi], a0) => {
    for (let t = 0; t < 300; t++) { const a = a0 + (t ? (r() - 0.5) * 2 * Math.PI * Math.min(1, t / 30) : 0), d = lo + r() * (hi - lo), x = Math.round(sx + dcos(a) * d), z = Math.round(sz + dsin(a) * d);
      if (!clearAt(w, x, z, BIG.clear) || spots.some(p => Math.hypot(p[0] - x, p[2] - z) < 40)) continue;
      const k = ((Math.round(Math.atan2(sz - z, sx - x) / (Math.PI / 2)) % 4) + 4) % 4; spots.push([x, w.groundAt(x, z), z, k, all[j][4]]); return; } // (facing the start, to the nearest quarter)
    spots.push(all[j].slice()); };
  const a0 = r() * 2 * Math.PI; for (let j = 0; j < n1; j++) { put(j, BIG.ring, a0 + j * 2 * Math.PI / n1); waves.push(0); }
  let wave = 1, left = 0; for (let j = n1; j < all.length; j++) { if (!left) { left = BIG.count[0] + Math.floor(r() * (BIG.count[1] - BIG.count[0] + 1)); if (j > n1) wave++; } put(j, BIG.from, r() * 2 * Math.PI); waves.push(wave); left--; }
  return { spots, waves, rng: r };
}
// after the giants stand (placeGiants): each its wave, and the hunt's own state: where the hunters were last heard (their start, to begin with), the wave come last and when the next comes
export function startHunt(w, hs) {
  w.giants.forEach((g, i) => { g.wave = hs.waves[i]; g.callT = 0; g.march = false; });
  const [x, , z] = w.starts[0]; w.bh = { x, z, t: 0, wave: 0, next: BIG.every[0] + hs.rng() * (BIG.every[1] - BIG.every[0]), rng: hs.rng };
}
// a duel or a team fight: the second side's start within BIG.near m of the first's when the map put it further, on clear ground with no giant within 60 m
export function nearStarts(w) {
  const [a, b] = w.starts; if (Math.hypot(a[0] - b[0], a[2] - b[2]) <= BIG.near) return;
  const r = mulberry(Math.imul((w.seed >>> 0) ^ 0x57a27, 0x85EBCA6B));
  for (let t = 0; t < 400; t++) { const ang = r() * 2 * Math.PI, d = BIG.near * (0.6 + 0.35 * r()), x = Math.round(a[0] + dcos(ang) * d), z = Math.round(a[2] + dsin(ang) * d);
    if (!clearAt(w, x, z, BIG.clear) || (w.giants || []).some(g => Math.hypot(g.pos.x - x, g.pos.z - z) < 60)) continue;
    w.starts = [a, [x, w.groundAt(x, z), z]]; return; }
}
// a goal for a bot kept inside the room, BIG.edge m off its walls
export function keepIn(p) { const m = HX - BIG.edge; if (p.x > m) p.x = m; else if (p.x < -m) p.x = -m; if (p.z > m) p.z = m; else if (p.z < -m) p.z = -m; return p; }
