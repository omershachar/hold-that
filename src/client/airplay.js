// Past the edge of the Open City (sim/brink.js), as he feels it: at once there is no sound but his own blood, and the dark comes in from the sides until he is dead. It reads the world and changes nothing in it
import { BRINK } from '../sim/index.js';
import { Audio } from './audio.js';

// beat: seconds between two beats of his heart, at first and at the end. back: seconds the dark takes to open again once he is dead, so that he sees where he floats
const FEEL = { beat: [0.42, 0.24], back: 0.9 };
let veil = null, next = 0, shown = 0, was = 0;
// how far gone he is, 0 to 1: nothing at first, then quicker and quicker
export const choke = (w, s) => { if (!w || !s || s.adrift == null || s.full) return 0; const k = Math.max(0, Math.min(1, (w.tick - s.adrift) / (BRINK.air * 60))); return k * k * (3 - 2 * k); };
// every frame. now: the page's seconds
export function airFrame(w, s, now) {
  const out = !!w && !!s && s.adrift != null, k = choke(w, s), dt = Math.min(0.1, now - was); was = now; Audio.vacuum(out);
  if (out && !s.full && now >= next) { next = now + FEEL.beat[0] + (FEEL.beat[1] - FEEL.beat[0]) * k; Audio.pulse(0.5 + 0.5 * k); }
  shown = out ? Math.max(k, shown - dt / FEEL.back) : 0; if (!shown) { if (veil) { veil.remove(); veil = null; } return; }
  if (!veil) { veil = document.createElement('div'); veil.id = 'noair'; veil.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:1'; document.body.append(veil); }
  const r = 78 - 74 * shown; veil.style.background = `radial-gradient(ellipse at center, rgba(4,2,8,${(shown * shown * 0.55).toFixed(3)}) ${(r * 0.35).toFixed(1)}%, rgba(4,2,8,${Math.min(1, shown * 1.3).toFixed(3)}) ${(r + 14).toFixed(1)}%)`;
}
