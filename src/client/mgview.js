// The machine gun as the player is told about it, with no renderer in it: when the hint offers the gun, and what the HUD says of its heat and its jam.
// The rules are the sim's (mg.js): this only asks them.
import { canMount, gunInReach } from '../sim/index.js';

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
