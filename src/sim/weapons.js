// What a soldier can carry and what the hand does with it. A battle's `arms` picks a loadout; `s.hand` is the weapon
// drawn, and only that weapon works. To add a weapon: an entry in WEAPONS, and name it in the loadouts that carry it.
import { W, emit } from './ctx.js';
import { V3 } from './constants.js';
import { fireRay, eyeOf, pilotSpread, spreadDir } from './combat.js';
import { slash } from './blade.js';
import { FIRE_CD } from './constants.js';

const _o = V3(), _d = V3(), _a = V3();
export const LOADOUTS = {
  standard: { name: 'Gun and blade', carries: ['gun', 'blade'], hand: 'gun' },
  guns: { name: 'Guns only', carries: ['gun'], hand: 'gun' },
  blades: { name: 'Blades only', carries: ['blade'], hand: 'blade' },
};
export const DEFAULT_ARMS = 'standard';
// loadouts no menu offers (those read LOADOUTS). 'twin' is what a room with gravity issues: a sword in each hand and no gun. The right hand's is `blade`, as everywhere; the left's is `blade2`,
// and it is the one that is thrown, lost or taken first, so a suit with one sword is a suit with a blade as the rest of the rules know it
export const DEV_LOADOUTS = { twin: { name: 'Two swords', carries: ['blade'], hand: 'blade', twin: true } };
export const GRAVITY_ARMS = 'twin';
const loadoutOf = w => LOADOUTS[w.arms] || DEV_LOADOUTS[w.arms] || LOADOUTS[DEFAULT_ARMS];
export const isTwin = w => !!loadoutOf(w).twin;
export const carries = (w, weapon) => loadoutOf(w).carries.includes(weapon);

export const WEAPONS = {
  gun: {
    has: () => true,
    // a pilot's trigger: returns true when a shot left the barrel
    trigger(s, aim) { if (s.fireCd > 0) return false; s.fireCd = FIRE_CD; fireRay(s, eyeOf(s, _o), spreadDir(_a.copy(aim), pilotSpread(s), _d)); return true; },
  },
  blade: {
    has: s => s.blade,
    trigger(s, aim) { return !!slash(s, _a.copy(aim)); },
  },
};

// a fresh suit: what the battle's loadout issues, with its main weapon in hand and the blade, if any, on the back
export function issueLoadout(s, w = W) {
  const L = loadoutOf(w);
  s.blade = !s.zombie && L.carries.includes('blade'); s.blade2 = s.blade && !!L.twin;
  s.hand = s.zombie ? null : L.hand === 'blade' && !s.blade ? null : L.hand; s.stowed = false;
}
export function draw(s, weapon) {
  if (s.hand === weapon || !WEAPONS[weapon] || !carries(W, weapon) || !WEAPONS[weapon].has(s)) return false;
  s.hand = weapon; s.stowed = false; emit('draw', { id: s.id, weapon }); return true;
}
// both hands free: the weapon goes on its clip, and comes back at the next trigger, swap or cut. A press with it stowed takes it back out
export function stow(s) {
  if (s.stowed) return draw(s, s.handWas) || (s.stowed = false);
  if (!s.hand || s.carry) return false;
  s.handWas = s.hand; s.hand = null; s.stowed = true; emit('stow', { id: s.id }); return true;
}
// the next weapon this soldier can actually put in hand, for the swap key
export function nextWeapon(s) {
  const list = loadoutOf(W).carries.filter(k => WEAPONS[k].has(s)); if (list.length < 2) return null;
  return list[(list.indexOf(s.hand) + 1) % list.length];
}
// the hand is empty when its weapon is gone: fall back to whatever is left
export function afterLosing(s) { if (s.stowed) { if (s.handWas === 'blade') s.handWas = 'gun'; return; } const list = loadoutOf(W).carries.filter(k => WEAPONS[k].has(s)); s.hand = list[0] || null; }
