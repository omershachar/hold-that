// The weapons crate on the HUD (the rules: sim crate.js): what the chip under the crosshair says about your arms.
// No DOM and no renderer: node --test loads it (test/cratepick.test.mjs)
import { ARMS, hasCrates, isBare, missing, canReclaim, short } from '../sim/index.js';

/* what the chip says about this suit's arms, or null when there is nothing to say: { kind: 'frozen', left } while his arms are frozen (left: seconds to the thaw, null when not known),
   { kind: 'crate' } beside his own crate with something he was issued gone (the action gives it back), { kind: 'rounds' } the same with only rounds gone, { kind: 'bare' } with nothing in his hands anywhere else.
   frozeAt: when the client saw them freeze, for a mirror, which is not told the rules' own moment (s.armsT0) */
export function armsState(w, s, frozeAt = null) {
  if (!s || s.full || s.disabled || !hasCrates(w)) return null;
  if (s.fr.arms) { const t0 = Number.isFinite(s.armsT0) ? s.armsT0 : frozeAt; return { kind: 'frozen', left: Number.isFinite(t0) ? Math.max(0, ARMS.thaw - (w.time - t0)) : null }; }
  if (canReclaim(w, s) && missing(w, s)) return { kind: short(w, s) ? 'crate' : 'rounds' };
  return isBare(s) ? { kind: 'bare' } : null;
}
