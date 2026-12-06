// What a soldier can carry and what the hand does with it. A battle's `arms` picks a loadout; `s.hand` is the weapon
// drawn, and only that weapon works. To add a weapon: an entry in WEAPONS, and name it in the loadouts that carry it.
import { W, emit } from './ctx.js';
import { V3, M24, GRENADE } from './constants.js';
import { fireRay, eyeOf, pilotSpread, m24Spread, spreadDir } from './combat.js';
import { slash } from './blade.js';
import { throwGrenade } from './grenade.js';
import { anchored } from './physics.js';
import { FIRE_CD } from './constants.js';

const _o = V3(), _d = V3(), _a = V3();
export const LOADOUTS = {
  standard: { name: 'Gun and blade', carries: ['gun', 'blade'], hand: 'gun' },
  guns: { name: 'Guns only', carries: ['gun'], hand: 'gun' },
  blades: { name: 'Blades only', carries: ['blade'], hand: 'blade' },
  sniper: { name: 'Sniper', carries: ['m24', 'blade'], hand: 'm24' },
  grenadier: { name: 'Grenadier', carries: ['gun', 'blade', 'grenade'], hand: 'gun', grenades: 2 },
};
export const DEFAULT_ARMS = 'standard';
// loadouts no menu offers (those read LOADOUTS). 'twin' is what a room with gravity issues: a sword in each hand and no gun. The right hand's is `blade`, as everywhere; the left's is `blade2`,
// and it is the one that is thrown, lost or taken first, so a suit with one sword is a suit with a blade as the rest of the rules know it
export const DEV_LOADOUTS = { twin: { name: 'Two swords', carries: ['blade'], hand: 'blade', twin: true } };
export const GRAVITY_ARMS = 'twin';
const loadoutOf = w => LOADOUTS[w.arms] || DEV_LOADOUTS[w.arms] || LOADOUTS[DEFAULT_ARMS];
export const isTwin = w => !!loadoutOf(w).twin;
export const carries = (w, weapon) => loadoutOf(w).carries.includes(weapon);
// the firearm a world's loadout carries (WEAPONS' `gun: true`: the flash gun or the M24), or null: what a bot shoots with and goes back to when a fight opens up
export const firearmOf = w => loadoutOf(w).carries.find(k => WEAPONS[k].gun) || null;
// how many grenades the world's loadout issues a suit (0: none, and nothing of them is in the hash or on the wire)
export const grenadesOf = w => loadoutOf(w).grenades || 0;

export const WEAPONS = {
  gun: {
    gun: true,
    has: () => true,
    // a pilot's trigger: returns true when a shot left the barrel
    trigger(s, aim) { if (s.fireCd > 0) return false; s.fireCd = FIRE_CD; fireRay(s, eyeOf(s, _o), spreadDir(_a.copy(aim), pilotSpread(s), _d)); return true; },
  },
  blade: {
    has: s => s.blade,
    trigger(s, aim) { return !!slash(s, _a.copy(aim)); },
  },
  // the M24: a bolt to work between shots, a beam through frozen suits that locks the first live one whole (combat.fireRay), and a kick for a shooter holding nothing
  m24: {
    gun: true,
    has: () => true,
    trigger(s, aim) {
      if (s.fireCd > 0) return false; s.fireCd = M24.cd;
      spreadDir(_a.copy(aim), m24Spread(W, s), _d); fireRay(s, eyeOf(s, _o), _d, null, false, true);
      if (!anchored(s)) s.vel.addScaledVector(_d, -M24.recoil);
      return true;
    },
  },
  // freeze grenades: the trigger throws one (grenade.js). pilots: a bot's swap passes it by
  grenade: {
    pilots: true,
    has: s => s.grenades > 0,
    trigger(s, aim) { if (s.fireCd > 0) return false; if (!throwGrenade(s, _a.copy(aim))) return false; s.fireCd = Math.max(s.fireCd, GRENADE.cd); return true; },
  },
};

// a fresh suit: what the battle's loadout issues, with its main weapon in hand and the blade, if any, on the back
export function issueLoadout(s, w = W) {
  const L = loadoutOf(w);
  s.blade = !s.zombie && L.carries.includes('blade'); s.blade2 = s.blade && !!L.twin;
  s.hand = s.zombie ? null : L.hand === 'blade' && !s.blade ? null : L.hand; s.stowed = false;
  s.grenades = s.zombie ? 0 : L.grenades || 0;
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
// the next weapon this soldier can actually put in hand, for the swap key. A soldier with no pilot passes by a weapon that is a pilot's alone (grenades)
export function nextWeapon(s) {
  const list = loadoutOf(W).carries.filter(k => WEAPONS[k].has(s) && (s.pilot != null || !WEAPONS[k].pilots)); if (list.length < 2) return null;
  return list[(list.indexOf(s.hand) + 1) % list.length];
}
// a suit with no pilot never holds a weapon that is a pilot's alone (a grenade: its pilot took another suit, or left): the firearm goes back in its hand, or whatever it has, before its command is read
export function botHand(s) {
  const of = k => k && WEAPONS[k] && WEAPONS[k].pilots; if (s.pilot != null || !(of(s.hand) || (s.stowed && of(s.handWas)))) return;
  const list = loadoutOf(W).carries.filter(k => WEAPONS[k].has(s) && !WEAPONS[k].pilots), to = list.find(k => WEAPONS[k].gun) || list[0] || null;
  if (s.stowed) { s.handWas = to; return; }
  if (!to || !draw(s, to)) s.hand = null;
}
// the hand is empty when its weapon is gone: fall back to whatever is left
// (stowed: the hand stays empty, and what comes back out is the first weapon still carried, where the one put away is the one that went)
export function afterLosing(s) { const list = loadoutOf(W).carries.filter(k => WEAPONS[k].has(s)); if (s.stowed) { if (s.handWas && !WEAPONS[s.handWas].has(s)) s.handWas = list[0] || 'gun'; return; } s.hand = list[0] || null; }
