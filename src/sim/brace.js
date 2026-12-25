// The brace, a draft (BRACE in constants.js): in free flight with nothing in reach and Grab held, the other hand comes to the weapon, and it is held steady (a gun: less spread, the M24 less kick)
// or in both hands (a blade: it reaches farther, a cut freezes at a slower pass, the guard is wider, the swing slower). A world made with `brace` only, and only the pilot's own suit: a bot's Grab in the air is a reach for a star.
// It takes BRACE.settle seconds to take hold and everything grows over them. The state is one number on the soldier, braceT: the time he began, -1 for not braced.
import { W, emit } from './ctx.js';
import { BRACE } from './constants.js';

// how far into the brace a suit is, 0 to 1, in world `w` (the world is a parameter, as combat.m24Spread's: it reads no other)
// (the handgun, a proof of concept, is braced in every world: Grab in free flight puts the other hand on its magazine. braces: does this suit's weapon brace in world `w`)
export const braces = (w, s) => !!w.brace || s.hand === 'pistol';
export const braceK = (w, s) => braces(w, s) && s.braceT >= 0 ? Math.min(1, Math.max(0, (w.time - s.braceT) / BRACE.settle)) : 0;
// the weapon in hand that a second hand can take: the flash gun, the M24, a blade (the one a suit carries, not the Drift's claws)
export const braceHand = s => !s.stowed && !s.zombie && (s.hand === 'gun' || s.hand === 'm24' || s.hand === 'pistol' || (s.hand === 'blade' && s.blade));
// free flight holding nothing: no surface, rope, body, swing or crawl; nothing frozen; no seat on a gun; no flag in the hands; none in a room with gravity (a walk is not a float)
export const braceFree = s => !W.gravity && !s.contact && !s.grab && !s.hold && !s.heldBy && !s.block && !s.swing && !s.absorb && !s.line && !s.line2 && !s.crawl && !s.carry && s.mount == null && !s.arc
  && !s.full && !s.fr.head && !s.fr.torso && !s.fr.arms && !s.fr.legs;
// once a tick in applyCommand, after Grab has done what it does to surfaces and bodies: begins and ends the brace, and says so
export function braceStep(s, c) {
  const was = s.braceT >= 0; if (!was && !braces(W, s)) return;
  const on = braces(W, s) && s.pilot != null && !!c.grab && braceHand(s) && braceFree(s);
  if (on && !was) { s.braceT = W.time; emit('brace', { id: s.id, on: true, hand: s.hand }); }
  else if (!on && was) { s.braceT = -1; if (!c.grab) s.gripT = Math.max(s.gripT, W.time + BRACE.release); emit('brace', { id: s.id, on: false, hand: s.hand }); }
}
