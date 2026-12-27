// Try it (Settings): the settings step aside and every press goes to a player who stands where he is. From the title he is somebody out of the battle behind the menu, taken over as a ghost takes a body;
// from a paused battle he is you, in a copy of it, so the battle itself is not touched. No page and no picture in here: main.js shows it.
import { createWorld, jumpIn, jumpOut, applyOps, drainEvents, isMixed, bind, nearestSurface } from '../sim/index.js'; import { Vector3 } from 'three';

const fit = s => !s.gone && !s.dormant && !s.orb && !s.full && !s.disabled && !s.zombie && !s.puppet && s.pilot == null && s.mount == null && !s.carry && !s.inHand && !(s.army && s.army.inert), sound = s => !s.fr.arms && !s.fr.legs && !s.fr.torso && !s.fr.head;
// room round him (m), so he is seen from behind and not the wall at his back
const ROOM = 5, _n = new Vector3(), open = (w, s) => { bind(w); return !s.contact && nearestSurface(s.pos, _n, ROOM).d > ROOM; };
// one of them, whole and in the open if there is one: rnd is 0 to 1. Null: nobody in there can be taken
export function pickModel(w, rnd) { const all = w.soldiers.filter(fit), whole = all.filter(sound), free = whole.filter(s => open(w, s)), of = free.length ? free : whole.length ? whole : all; return of.length ? of[Math.min(of.length - 1, Math.floor(rnd * of.length))] : null; }

// the same battle again with everybody where he is now, for you to press keys in. options: what builds the battle (net/config.js worldOptions of its config). Null: it cannot be built
export function copyBattle(real, options) {
  let w; try { w = createWorld({ ...options, ...(real.swing ? { swing: true } : {}), ...(real.freeHands ? { freeHands: true, roll: true } : {}), ...(real.handgun ? { handgun: true } : {}), own: true, pilots: 0, seats: [], giants: false }); } catch (e) { return null; }
  for (const s of w.soldiers) { const o = real.soldiers[s.id]; if (!o) continue; s.pos.copy(o.pos); s.q.copy(o.q); s.up.copy(o.up); s.fwd.copy(o.fwd); s.aim.copy(o.aim); s.vel.set(0, 0, 0); s.dormant = o.dormant; s.gone = o.gone; s.suit = o.suit; s.army.color = o.army.color; }
  drainEvents(w); return w;
}

// into his body: held where he is, with every weapon, so each key has something to do. Null: he cannot be taken
export function standIn(w, id, still = false) {
  w.own = true; const p = jumpIn(w, id); if (!p) return null;
  applyOps(w, [{ op: 'set', id, whole: true, frozen: true }, ...kit(w, id), ...(still ? [{ op: 'still', on: true }] : [])]); return p;
}
const kit = (w, id) => isMixed(w) ? [] : [{ op: 'set', id, own: 'all' }];
// and out of it: the body is its bot's again, with the arms it had, and time runs
export function standOut(w, id) {
  const was = w.ownArms && w.ownArms[id]; if (was) delete w.ownArms[id]; applyOps(w, [{ op: 'set', id, frozen: false }]); jumpOut(w); const s = w.soldiers[id]; if (s && was) s.arms = null;
}

/* what he needs to go on: frozen, he thaws after a moment (long enough to see it); the knife thrown or the rounds and grenades gone, he has them again. T is the caller's, kept between calls: { cold, bare } */
export const TEND = { cold: 1.2, bare: 2.5 };
export function tend(w, s, T, dt) {
  const cold = s.full || s.disabled || !sound(s), rounds = !s.am || Object.values(s.am).every(a => a.in > 0 || a.sp.some(n => n > 0)), bare = !cold && !isMixed(w) && (!s.blade || !s.grenades || !rounds);
  T.cold = cold ? (T.cold || 0) + dt : 0; T.bare = bare ? (T.bare || 0) + dt : 0; const out = [];
  if (T.cold > TEND.cold) { T.cold = 0; out.push({ op: 'set', id: s.id, whole: true }); } if (T.bare > TEND.bare) { T.bare = 0; out.push(...kit(w, s.id)); } return out;
}
