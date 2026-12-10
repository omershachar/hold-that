// The weapons crate on the HUD (the rules: sim crate.js): what the chip under the crosshair says about your arms, and the pick a player gets at his own crate with Grab held.
// No DOM and no renderer: node --test loads it (test/cratepick.test.mjs)
import { LOADOUTS, ARMS, hasCrates, atCrate, isBare } from '../sim/index.js';

// the loadouts the pick offers, in the order of their keys (1 to 4 are the weapon keys, 5 and 6 the first two squads' while the pick is open): every one a suit can take, not the mixed deal
export const PICK = Object.keys(LOADOUTS).filter(k => !LOADOUTS[k].mixed);
export const pickName = id => (LOADOUTS[id] && LOADOUTS[id].name) || '';
// the loadout at a place in the pick, counted from 1; null past its end
export const pickAt = n => PICK[n - 1] || null;
// a pad walks the pick with the d-pad: the next place either way, round the ends
export const pickStep = (i, d) => ((i + d) % PICK.length + PICK.length) % PICK.length;
// the pick is open: a room with crates, a suit whose hands work, Grab held, and his own crate in reach
export const pickOpen = (w, s, grab) => !!s && !!grab && hasCrates(w) && !s.full && !s.disabled && !s.fr.arms && !s.zombie && atCrate(w, s);
/* what the chip says about this suit's arms, or null when there is nothing to say: { kind: 'frozen', left } while his arms are frozen (left: seconds to the thaw, null when not known),
   { kind: 'bare', near } once they thaw with nothing in them, until a crate or a respawn arms him (near: his crate is in reach). frozeAt: when the client saw them freeze, for a mirror,
   which is not told the rules' own moment (s.armsT0) */
export function armsState(w, s, frozeAt = null) {
  if (!s || s.full || s.disabled || !hasCrates(w)) return null;
  if (s.fr.arms) { const t0 = Number.isFinite(s.armsT0) ? s.armsT0 : frozeAt; return { kind: 'frozen', left: Number.isFinite(t0) ? Math.max(0, ARMS.thaw - (w.time - t0)) : null }; }
  if (isBare(s)) return { kind: 'bare', near: atCrate(w, s) };
  return null;
}
