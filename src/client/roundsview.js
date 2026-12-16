// The rounds panel at the bottom right: what it shows, from the rules' own magazines (ammo.js). No DOM: test/roundsview.test.mjs runs it, main.js (updateRounds) writes it.
import { AMMO, clamp } from '../sim/constants.js';
import { magTone } from './magpose.js';

/* A: the weapon's magazines (s.am[kind]). at, plan: how far into a change and its stages (ammo.js changeAt, changePlan), or null. drop: the old one is let go. topping: rounds are being moved by hand.
   n: the rounds that can be fired now, null while there is no magazine in the weapon; tone: how it is coloured; total: every round in the spares; mags: the spares, fullest first, each 0 to 1 and its tone;
   word: what is happening, by its key in WORDS.arm.ammo.stage, or null; u: how much of it is done, 0 to 1 */
export function roundsView(kind, A, { at = null, plan = null, drop = false, topping = false } = {}) {
  const cap = AMMO[kind].mag, gone = !!A.no, mags = [...A.sp].sort((a, b) => b - a).map(n => ({ n, f: n / cap, tone: magTone(kind, n) })), total = A.sp.reduce((a, b) => a + b, 0), n = gone ? null : A.in;
  const on = at != null && plan; let word = null; if (on) word = at < plan.out ? (drop ? 'drop' : 'out') : at < plan.in ? 'in' : 'ready'; else if (topping) word = 'top'; else if (gone || A.in <= 0) word = total > 0 ? 'press' : 'none';
  return { n, cap, f: gone ? 0 : A.in / cap, tone: gone ? 'none' : magTone(kind, A.in), total, mags, word, u: on ? clamp(at / plan.t, 0, 1) : 0 };
}
