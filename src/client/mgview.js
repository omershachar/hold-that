// The machine gun as the player is told about it, with no renderer in it: when the hint offers the gun, and what the HUD says of its heat and its jam.
// The rules are the sim's (mg.js): this only asks them.
import { canMount, gunInReach, SLOTS, WEAPONS, loadoutOf } from '../sim/index.js';

// the gun this soldier could take with a fresh press of Grab right now, or null: a world with no guns, a soldier who is Out or whose hands are full, or no free gun in reach
export function mountable(world, s) {
  if (!world || !world.guns || !s || s.dormant || !canMount(s)) return null;
  return gunInReach(world, s);
}
// the gun a soldier is on, or null
export const gunOf = (world, s) => world && world.guns && s && s.mount != null ? world.guns[s.mount] || null : null;
// heat as a word: the gun jams at 1, so the last third is the warning
export const heatWord = heat => heat >= 0.66 ? 'hot' : heat >= 0.33 ? 'warm' : 'cool';
// what the HUD's line reads from: { jam: seconds left, rounded up to a tenth, or 0; pct: heat 0 to 100; word; warn: the line is drawn as a warning }
export function gunState(g) {
  const jam = g.jam > 0 ? Math.ceil(g.jam * 10) / 10 : 0, heat = Math.min(1, Math.max(0, g.heat || 0));
  return { jam, pct: Math.round(heat * 100), word: heatWord(heat), warn: jam > 0 || heat >= 0.66 };
}
// a tracer: a short bright slug somewhere along the shot's line, `k` (0 to 1) how far along. [from, to] as distances from the muzzle
export const TRACER = 7;
export function tracerSpan(len, k) { const n = Math.min(TRACER, len), a = (len - n) * Math.min(1, Math.max(0, k)); return [a, a + n]; }
// the gun's marker in the world: the nearest gun to a soldier who is not on one, within MARK metres of him, and whether it is free. Null past that, and in a world with no guns
export const MARK = 60;
export function gunMark(world, s, range = MARK) {
  if (!world || !world.guns || !s || s.dormant || s.mount != null) return null; let best = null;
  for (const g of world.guns) { const d = s.pos.distanceTo(g.seat); if (d <= range && (!best || d < best.d)) best = { gun: g, d, free: g.by == null }; }
  return best;
}
/* the weapons a soldier carries, by their numbers (the rules' SLOTS: the command's `slot` is `n`), for the HUD's strip: [{ n, weapon, has: it can be put in the hand now (a thrown blade and spent grenades cannot),
   inHand, count: grenades left, or null }]. Empty for a soldier with one weapon or none: there is nothing to switch, so no strip */
export function weaponStrip(world, s) {
  if (!world || !s || s.zombie) return [];
  const carried = loadoutOf(world, s).carries, list = SLOTS.map((weapon, i) => ({ n: i + 1, weapon })).filter(e => carried.includes(e.weapon));
  return list.length < 2 ? [] : list.map(e => ({ ...e, has: !!WEAPONS[e.weapon].has(s), inHand: s.hand === e.weapon, count: e.weapon === 'grenade' ? s.grenades || 0 : null }));
}
