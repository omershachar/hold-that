// What a soldier can carry and what the hand does with it. A battle's `arms` picks a loadout; `s.hand` is the weapon
// drawn, and only that weapon works. To add a weapon: an entry in WEAPONS, and name it in the loadouts that carry it.
import { W, emit } from './ctx.js';
import { V3, M24, GRENADE, STAR } from './constants.js';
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
  // every soldier a loadout of its own (MIXED): `s.arms` names it, and what this entry carries is only what a reader that asks no soldier is told
  mixed: { name: 'Mixed', mixed: true, carries: ['gun', 'blade'], hand: 'gun' },
};
// a mixed battle. pick: the loadouts a pilot can pick with the command's `arm`, and the order they are numbered in on the wire. deal: what a suit with no pilot is issued, by its place in its toon, over and over.
// swapFor: seconds after a suit is issued in which its pilot's pick is put in its hands at once; after that the pick waits for the next suit
export const MIXED = { pick: ['standard', 'guns', 'blades', 'sniper', 'grenadier'], deal: ['standard', 'sniper', 'standard', 'grenadier'], unpicked: 'standard', swapFor: 5 };
export const isMixed = w => !!(LOADOUTS[w.arms] && LOADOUTS[w.arms].mixed);
export const DEFAULT_ARMS = 'standard';
// loadouts no menu offers (those read LOADOUTS). 'twin' is what a room with gravity issues: a sword in each hand and no gun. The right hand's is `blade`, as everywhere; the left's is `blade2`,
// and it is the one that is thrown, lost or taken first, so a suit with one sword is a suit with a blade as the rest of the rules know it
export const DEV_LOADOUTS = { twin: { name: 'Two swords', carries: ['blade'], hand: 'blade', twin: true } };
export const GRAVITY_ARMS = 'twin';
// what only the star of a star world carries (createWorld's `star`, constants.STAR): the rifle, the gun, the blade and grenades. No menu, command or world's `arms` can ask for it
export const STAR_LOADOUTS = { star: { name: 'Star', carries: ['m24', 'gun', 'blade', 'grenade'], hand: 'm24', grenades: 3 } };
// the loadout a soldier fights with: its own in a mixed battle (`s.arms`), the world's anywhere else, and the world's when no soldier is named
export const armsOf = (w, s) => (s && s.arms) || w.arms;
export const loadoutOf = (w, s) => { const id = armsOf(w, s); return LOADOUTS[id] || DEV_LOADOUTS[id] || (s && w.star === s.id && STAR_LOADOUTS[id]) || LOADOUTS[DEFAULT_ARMS]; };
export const isTwin = w => !!loadoutOf(w).twin;
export const carries = (w, weapon, s) => loadoutOf(w, s).carries.includes(weapon);
// the firearm a soldier's loadout carries (WEAPONS' `gun: true`: the flash gun or the M24), or null: what a bot shoots with and goes back to when a fight opens up
export const firearmOf = (w, s) => loadoutOf(w, s).carries.find(k => WEAPONS[k].gun) || null;
// how many grenades a soldier's loadout issues its suit (0: none). With no soldier named: the most any suit in this world is issued, and where that is none nothing of them is in the hash or on the wire
export const grenadesOf = (w, s) => s || !isMixed(w) ? loadoutOf(w, s).grenades || 0 : Math.max(...MIXED.pick.map(k => LOADOUTS[k].grenades || 0));
// what a suit in a mixed battle is issued next: its pilot's pick (MIXED.unpicked until there is one), or with no pilot the table's by its place in its toon
export const dealOf = (w, s) => { const p = s.pilot != null ? w.pilots[s.pilot] : null; return p ? p.arms || MIXED.unpicked : MIXED.deal[s.idx % MIXED.deal.length]; };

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
      // (the star's rifle is steadier in flight: constants.STAR)
      spreadDir(_a.copy(aim), m24Spread(W, s) * (W.star === s.id ? STAR.steady : 1), _d); fireRay(s, eyeOf(s, _o), _d, null, false, true);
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

// a fresh suit: what the battle's loadout issues (in a mixed battle, the soldier's own, chosen here), with its main weapon in hand and the blade, if any, on the back
export function issueLoadout(s, w = W) {
  if (w.star === s.id) s.arms = w.starArms; // (the star keeps its own arms through every issue)
  else if (isMixed(w)) { s.arms = dealOf(w, s); s.armsT = w.time; }
  const L = loadoutOf(w, s);
  s.blade = !s.zombie && L.carries.includes('blade'); s.blade2 = s.blade && !!L.twin;
  s.hand = s.zombie ? null : L.hand === 'blade' && !s.blade ? null : L.hand; s.stowed = false;
  s.grenades = s.zombie ? 0 : L.grenades || 0;
}
export function draw(s, weapon) {
  if (s.hand === weapon || !WEAPONS[weapon] || !carries(W, weapon, s) || !WEAPONS[weapon].has(s)) return false;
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
  const list = loadoutOf(W, s).carries.filter(k => WEAPONS[k].has(s) && (s.pilot != null || !WEAPONS[k].pilots || W.star != null)); if (list.length < 2) return null; // (a world with a star: its bots throw grenades, ai.js lob)
  return list[(list.indexOf(s.hand) + 1) % list.length];
}
// a suit with no pilot never holds a weapon that is a pilot's alone (a grenade: its pilot took another suit, or left): the firearm goes back in its hand, or whatever it has, before its command is read
export function botHand(s) {
  const of = k => k && WEAPONS[k] && WEAPONS[k].pilots; if (s.pilot != null || W.star != null || !(of(s.hand) || (s.stowed && of(s.handWas)))) return;
  const list = loadoutOf(W, s).carries.filter(k => WEAPONS[k].has(s) && !WEAPONS[k].pilots), to = list.find(k => WEAPONS[k].gun) || list[0] || null;
  if (s.stowed) { s.handWas = to; return; }
  if (!to || !draw(s, to)) s.hand = null;
}
// a suit that still has all it was issued: its blade where its loadout has one, and every grenade
export const asIssued = (s, w = W) => { const L = loadoutOf(w, s); return s.blade === L.carries.includes('blade') && s.grenades === (L.grenades || 0); };
// the hand is empty when its weapon is gone: fall back to whatever is left
// (stowed: the hand stays empty, and what comes back out is the first weapon still carried, where the one put away is the one that went)
export function afterLosing(s) { const list = loadoutOf(W, s).carries.filter(k => WEAPONS[k].has(s)); if (s.stowed) { if (s.handWas && !WEAPONS[s.handWas].has(s)) s.handWas = list[0] || 'gun'; return; } s.hand = list[0] || null; }
