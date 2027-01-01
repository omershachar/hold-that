// What a soldier can carry and what the hand does with it. A battle's `arms` picks a loadout; `s.hand` is the weapon
// drawn, and only that weapon works. To add a weapon: an entry in WEAPONS, and name it in the loadouts that carry it.
import { W, emit, rand } from './ctx.js';
import { V3, gunReady, gunWait, M24, PISTOL, SHOTGUN, GRENADE, STAR, LOOSE, MINE, BRACE } from './constants.js';
import { braceK } from './brace.js';
import { fireRay, pilotStats, eyeOf, pilotSpread, m24Spread, spreadDir } from './combat.js';
import { slash } from './blade.js';
import { throwGrenade } from './grenade.js';
import { anchored } from './physics.js';
import { issueAmmo, spend, dryOf } from './ammo.js';

const _o = V3(), _d = V3(), _a = V3(), _so = V3(), _sa = V3();
export const LOADOUTS = {
  standard: { name: 'Gun and sword', carries: ['gun', 'blade'], hand: 'gun' },
  guns: { name: 'Guns only', carries: ['gun'], hand: 'gun' },
  blades: { name: 'Swords only', carries: ['blade'], hand: 'blade' },
  sniper: { name: 'Sniper', carries: ['m24', 'blade'], hand: 'm24' },
  grenadier: { name: 'Grenadier', carries: ['gun', 'blade', 'grenade'], hand: 'gun', grenades: 2 },
  // every weapon the game has, in the order of SLOTS: the command's `slot` puts one in the hand by its number, and `last` the one held before (a world made without `handgun` or `shotgun` issues it without them: allOf)
  all: { name: 'All weapons', carries: ['gun', 'blade', 'm24', 'grenade', 'pistol', 'shotgun'], hand: 'gun', grenades: 2 },
  // every soldier a loadout of its own (MIXED): `s.arms` names it, and what this entry carries is only what a reader that asks no soldier is told
  mixed: { name: 'Mixed', mixed: true, carries: ['gun', 'blade'], hand: 'gun' },
  // the handgun: last in the list, so the loadouts before it keep their numbers (world.js ARMS_KEYS)
  sidearm: { name: 'Handgun and sword', carries: ['pistol', 'blade'], hand: 'pistol' },
};
// All weapons as it was before the handgun and before the shotgun: what a world made without `handgun` or `shotgun` issues (createWorld), so every battle recorded in one replays as it was
const without = (...no) => ({ ...LOADOUTS.all, carries: LOADOUTS.all.carries.filter(k => !no.includes(k)) }), ALL_BEFORE = without('pistol', 'shotgun'), ALL_NO_SHOTGUN = without('shotgun'), ALL_NO_HANDGUN = without('pistol');
const allOf = w => (w.handgun ? w.shotgun ? LOADOUTS.all : ALL_NO_SHOTGUN : w.shotgun ? ALL_NO_HANDGUN : ALL_BEFORE);
// the weapons by number, the same for every soldier and on every client: the command's `slot` is a place in this list, counted from 1
export const SLOTS = ['gun', 'blade', 'm24', 'grenade', 'pistol', 'shotgun'];
// a mixed battle: every suit, a pilot's too, is dealt one of `deal` by the world's dice each time it is issued (dealOf; `sidearm` only in a world made with `handgun`). pick: the loadouts by number in a world's hash; a new one goes last.
// place: what a world made with a star (the showreel's recorded battles, `w.byPlace`) issues instead, by a suit's place in its toon, over and over, as those battles were recorded.
// unpicked and swapFor are no rule any more (a pilot picked a loadout once): they stay only until the screens that read them are changed
export const MIXED = { pick: ['standard', 'guns', 'blades', 'sniper', 'grenadier', 'sidearm'], deal: ['standard', 'guns', 'blades', 'sniper', 'grenadier', 'sidearm'], place: ['standard', 'sniper', 'standard', 'grenadier'], unpicked: 'standard', swapFor: 5 };
export const isMixed = w => !!(LOADOUTS[w.arms] && LOADOUTS[w.arms].mixed);
export const DEFAULT_ARMS = 'standard';
// what a room with gravity issues when it is not told its arms: one sword, no gun
export const GRAVITY_ARMS = 'blades';
// what only the star of a star world carries (createWorld's `star`, constants.STAR): the rifle, the gun, the blade and grenades. No menu, command or world's `arms` can ask for it
export const STAR_LOADOUTS = { star: { name: 'Star', carries: ['m24', 'gun', 'blade', 'grenade'], hand: 'm24', grenades: 3 } };
// what a suit carries after frozen arms took his weapons off him (combat.freezePart): nothing, until his side's crate (crate.js) or a respawn issues him a loadout. No menu, command or world can ask for it
export const BARE = 'bare';
const BARE_LOADOUT = { name: 'Nothing', carries: [], hand: null };
// the loadout a soldier fights with: its own in a mixed battle (`s.arms`), the world's anywhere else, and the world's when no soldier is named
export const armsOf = (w, s) => (s && s.arms) || w.arms;
export const loadoutOf = (w, s) => { const id = armsOf(w, s); if (id === BARE && s) return s.kitL || BARE_LOADOUT; const L = id === 'all' ? allOf(w) : LOADOUTS[id] || (s && w.star === s.id && STAR_LOADOUTS[id]) || LOADOUTS[DEFAULT_ARMS]; return w.grenadesOn ? withGrenades(L) : L; };
// a battle's `grenades` setting (createWorld: w.grenadesOn): every loadout carries grenades as well, the grenadier's count where it had none, issued, refilled and thrown as his are
const plusGrenades = new Map();
function withGrenades(L) { if (L.carries.includes('grenade')) return L; let G = plusGrenades.get(L); if (!G) plusGrenades.set(L, G = { ...L, carries: [...L.carries, 'grenade'], grenades: LOADOUTS.grenadier.grenades }); return G; }
// who throws grenades without a pilot: every bot in a world with a star (mind/hands.js lob) or with grenades for everyone; elsewhere a grenade is a pilot's alone (WEAPONS.grenade.pilots)
export const botsThrow = w => w.star != null || w.grenadesOn === true;
export const carries = (w, weapon, s) => loadoutOf(w, s).carries.includes(weapon);
// the firearm a soldier's loadout carries (WEAPONS' `gun: true`: the flash gun, the M24 or the handgun, the first it carries), or null: what a bot shoots with and goes back to when a fight opens up
// (in a world with magazines, one he has rounds for: with none left anywhere on him a bot fights as if it had no firearm)
export const firearmOf = (w, s) => loadoutOf(w, s).carries.find(k => WEAPONS[k].gun && !(s && dryOf(w, s, k))) || null;
// how many grenades a soldier's loadout issues its suit (0: none). With no soldier named: the most any suit in this world is issued, and where that is none nothing of them is in the hash or on the wire
export const grenadesOf = (w, s) => s || !isMixed(w) ? loadoutOf(w, s).grenades || 0 : Math.max(...MIXED.pick.map(k => LOADOUTS[k].grenades || 0));
// what a suit in a mixed battle is issued next: one of MIXED.deal by the world's dice, and never the one it had while there is another. `w` is the world being stepped or made
export const dealOf = (w, s) => { if (w.byPlace) return MIXED.place[s.idx % MIXED.place.length]; const set = MIXED.deal.filter(k => k !== s.arms && (w.handgun || k !== 'sidearm')); return set.length ? set[Math.floor(rand(set.length))] : s.arms; };

// how wide a pull of the shotgun goes, in degrees, with its sight `aim` of the way to the eye (0 to 1): wider on the move, tighter braced. Read by the rules and by the crosshair
export const shotgunSpread = (w, s, aim) => { const mv = Math.min(1, s.vel.length() / 4), hip = SHOTGUN.spread + 1.8 * mv, eye = SHOTGUN.aimSpread + 1.2 * mv; return (hip + (eye - hip) * aim) * (1 - 0.15 * braceK(w, s)); };
export const WEAPONS = {
  gun: {
    gun: true,
    has: () => true,
    // a pilot's trigger: returns true when a shot left the barrel
    trigger(s, aim) { if (!gunReady(W, s) || !spend(s, 'gun')) return false; s.fireCd = gunWait(W, s, 'gun'); fireRay(s, eyeOf(s, _o), spreadDir(_a.copy(aim), pilotSpread(s) * (s.sight ? 0.5 : 1), _d)); return true; },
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
      if (!gunReady(W, s) || !spend(s, 'm24')) return false; s.fireCd = gunWait(W, s, 'm24');
      // (the star's rifle is steadier in flight: constants.STAR)
      spreadDir(_a.copy(aim), m24Spread(W, s) * (W.star === s.id ? STAR.steady : 1), _d); fireRay(s, eyeOf(s, _o), _d, null, false, true);
      if (!anchored(s)) s.vel.addScaledVector(_d, -M24.recoil * (W.brace ? 1 - (1 - BRACE.recoil) * braceK(W, s) : 1)); // (the brace draft: held steady in both hands it kicks less)
      return true;
    },
  },
  // freeze grenades: the trigger throws one (grenade.js). pilots: a bot's swap passes it by
  grenade: {
    pilots: true,
    has: s => s.grenades > 0,
    trigger(s, aim, soft) { if (s.fireCd > 0) return false; if (!throwGrenade(s, _a.copy(aim), !!soft)) return false; s.fireCd = Math.max(s.fireCd, GRENADE.cd); return true; },
  },
  // the handgun (constants.PISTOL): the flash gun's shot in bursts. The pull fires the first round and burstStep the rest, along the aim of the pull. Its shots say so (`weapon: 'pistol'`)
  pistol: {
    gun: true,
    has: () => true,
    trigger(s, aim) {
      if (s.burst > 0 || !gunReady(W, s) || !spend(s, 'pistol')) return false; s.fireCd = gunWait(W, s, 'pistol');
      s.burst = PISTOL.burst - 1; s.burstT = PISTOL.gap; (s.burstAim || (s.burstAim = V3())).copy(aim); pistolRound(s, 0); return true;
    },
  },
  // the shotgun (constants.SHOTGUN): two barrels, nine pellets a pull, each a flash shot of its own that stops at RANGE. One pull is one shot, and at most one hit, in the count of a pilot's shots
  shotgun: {
    gun: true,
    has: () => true,
    trigger(s, aim) {
      if (!gunReady(W, s) || !spend(s, 'shotgun')) return false;
      s.fireCd = gunWait(W, s, 'shotgun'); eyeOf(s, _o); const k = braceK(W, s), sp = shotgunSpread(W, s, s.sight ? 1 : 0);
      const ps = pilotStats(s), was = ps && [ps.hits, ps.friendly, ps.absorbed], from = _so.copy(_o), blast = new Map(), way = _sa.copy(aim);
      for (let i = 0; i < SHOTGUN.pellets; i++) fireRay(s, from, spreadDir(_a.copy(way), sp, _d), null, false, false, 'shotgun', i === 0, blast);
      if (ps) { ps.hits = Math.min(ps.hits, was[0] + 1); ps.friendly = Math.min(ps.friendly, was[1] + 1); ps.absorbed = Math.min(ps.absorbed, was[2] + 1); }
      if (!anchored(s)) s.vel.addScaledVector(aim, -SHOTGUN.recoil * (1 - (1 - BRACE.recoil) * k));
      return true;
    },
  },
};

// one round of a handgun's burst, the n-th after the first: wider each time
function pistolRound(s, n) {
  const P = W.sights ? PISTOL.sights : PISTOL, k = braceK(W, s), steady = W.brace ? 1 : 1 - (1 - BRACE.spread) * k; // (in a world with the brace draft pilotSpread has it already)
  fireRay(s, eyeOf(s, _o), spreadDir(_a.copy(s.burstAim), pilotSpread(s) * (s.sight ? PISTOL.sights.down : 1) * steady * (P.spread + P.climb * n * (1 - P.hold * k)), _d), null, false, false, 'pistol');
}
// the rest of a burst, once a tick for every soldier (world.applyCommand): the next round when its time has come. The handgun out of the hand, frozen arms or an empty magazine end it
export function burstStep(s, dt) {
  if (!(s.burst > 0)) return; if (s.hand !== 'pistol' || s.fr.arms || s.full || s.zombie) { s.burst = 0; return; }
  s.burstT -= dt; if (s.burstT > 1e-9) return;
  if (!spend(s, 'pistol')) { s.burst = 0; return; } pistolRound(s, PISTOL.burst - s.burst); s.burst--; s.burstT += PISTOL.gap;
}

// a fresh suit: what the battle's loadout issues (in a mixed battle, the soldier's own, chosen here), with its main weapon in hand and the blade, if any, on the back.
// `id`: the loadout he took at his crate (crate.js) instead, his own until he is issued again; anywhere else a suit of an unmixed battle goes back to the battle's
export function issueLoadout(s, w = W, id = null) {
  s.kit = s.kitL = null;
  if (w.star === s.id) s.arms = w.starArms; // (the star keeps its own arms through every issue)
  else if (w.ownArms && w.ownArms[s.id]) { s.arms = w.ownArms[s.id].arms; s.armsT = w.time; } // (a sandbox's `own`: one suit's loadout and what is in its hand, at every issue)
  else if (id) { s.arms = id; s.armsT = w.time; }
  else if (isMixed(w)) { s.arms = dealOf(w, s); s.armsT = w.time; }
  else if (s.arms) s.arms = null;
  const L = loadoutOf(w, s);
  s.blade = !s.zombie && L.carries.includes('blade'); if (w.items) s.item = s.mine || null; // (the sword that is his: items.js)
  s.hand = s.zombie ? null : L.hand === 'blade' && !s.blade ? null : L.hand; s.stowed = false; s.prev = null;
  { const h = w.ownArms && w.ownArms[s.id] && w.ownArms[s.id].hand; if (h && !s.zombie && L.carries.includes(h)) s.hand = h; }
  s.grenades = s.zombie ? 0 : L.grenades || 0; if (s.zombie) s.am = null; else issueAmmo(s, L.carries, w);
  // mines (a battle's `mines`, mine.js): MINE.carry, less the ones he laid that are still in the room
  s.mines = w.minesOn && !s.zombie ? Math.max(0, MINE.carry - (w.mines || []).reduce((k, m) => k + (m.owner === s.id), 0)) : 0;
  if (isMixed(w) && w.time > 0 && !w.byPlace) emit('arms', { id: s.id, pilot: s.pilot ?? -1, arms: s.arms, hand: s.hand }); // a suit that came back says what it was dealt
}
// the weapon goes in the hand, and the one that was there is remembered (s.prev) for the command's `last`
export function draw(s, weapon) {
  if (s.hand === weapon || !WEAPONS[weapon] || !carries(W, weapon, s) || !WEAPONS[weapon].has(s)) return false;
  const was = s.hand || (s.stowed ? s.handWas : null); if (was && was !== weapon) s.prev = was;
  s.hand = weapon; s.stowed = false; emit('draw', { id: s.id, weapon }); return true;
}
// the weapon held before this one, for the command's `last`; where there is none, or it is gone, the next one, as the swap key gives
export const lastWeapon = s => s.prev && s.prev !== s.hand && carries(W, s.prev, s) && WEAPONS[s.prev].has(s) ? s.prev : nextWeapon(s);
// both hands free: the weapon goes on its clip, and comes back at the next trigger, swap or cut. A press with it stowed takes it back out
export function stow(s) {
  if (s.stowed) return draw(s, s.handWas) || (s.stowed = false);
  if (!s.hand || s.carry) return false;
  s.handWas = s.hand; s.hand = null; s.stowed = true; emit('stow', { id: s.id }); return true;
}
// the next weapon this soldier can actually put in hand, for the swap key. A soldier with no pilot passes by a weapon that is a pilot's alone (grenades), and, where All weapons has the handgun, a firearm that is not the one it shoots with: it goes between that and the blade
export function nextWeapon(s) {
  const spare = W.handgun && s.pilot == null && W.star !== s.id ? firearmOf(W, s) : null;
  const list = loadoutOf(W, s).carries.filter(k => WEAPONS[k].has(s) && (s.pilot != null || ((!WEAPONS[k].pilots || botsThrow(W)) && (!spare || !WEAPONS[k].gun || k === spare)))); if (list.length < 2) return null; // (a world with a star, or grenades for everyone: its bots throw grenades, ai.js lob)
  return list[(list.indexOf(s.hand) + 1) % list.length];
}
// a suit with no pilot never holds a weapon that is a pilot's alone (a grenade: its pilot took another suit, or left): the firearm goes back in its hand, or whatever it has, before its command is read
export function botHand(s) {
  const of = k => k && WEAPONS[k] && WEAPONS[k].pilots; if (s.pilot != null || botsThrow(W) || !(of(s.hand) || (s.stowed && of(s.handWas)))) return;
  const list = loadoutOf(W, s).carries.filter(k => WEAPONS[k].has(s) && !WEAPONS[k].pilots), to = list.find(k => WEAPONS[k].gun) || list[0] || null;
  if (s.stowed) { s.handWas = to; return; }
  if (!to || !draw(s, to)) s.hand = null;
}
// the hand is empty when its weapon is gone: fall back to whatever is left
// (stowed: the hand stays empty, and what comes back out is the first weapon still carried, where the one put away is the one that went)
// frozen arms in a weightless room: every weapon he carries is gone, nothing is left in the hand, and he carries nothing (BARE) until he is issued again. What he was issued is kept (armsWas), for a bot's way back to its crate
export function disarm(s, w = W) {
  if (s.arms !== BARE) s.armsWas = armsOf(w, s); s.arms = BARE;
  s.hand = null; s.blade = false; s.grenades = 0; s.stowed = false; s.handWas = null; s.prev = null; s.kit = s.kitL = null;
}
/* Weapons as things (loose.js): what a soldier carries is his loadout until he gains or loses one weapon of it; from then on it is his kit, the weapons he has, in SLOTS order,
   under arms BARE (which keeps what he was issued in armsWas, for a bot's crate). A crate or a respawn issues him a loadout again */
export const kitOf = (s, w = W) => loadoutOf(w, s).carries.filter(k => WEAPONS[k].has(s));
export function setKit(s, list, w = W) {
  if (s.arms !== BARE) s.armsWas = armsOf(w, s); s.arms = BARE;
  const kit = SLOTS.filter(k => list.includes(k)); s.kit = kit.length ? kit : null; s.kitL = s.kit ? { name: 'Picked up', carries: s.kit, hand: kit.find(k => WEAPONS[k].gun) || kit[0] } : null;
}
// one weapon more: one of each kind, grenades up to LOOSE.grenades. n: grenades offered. Returns how many it took (0: nothing, he has it or no room for more)
export function gainWeapon(s, kind, n = 1, w = W) {
  const has = kitOf(s, w); let took = 1;
  if (kind === 'grenade') { took = Math.min(n, LOOSE.grenades - s.grenades); if (took <= 0) return 0; s.grenades += took; }
  else if (has.includes(kind)) return 0;
  if (kind === 'blade') { s.blade = true; if (w.items) s.item = null; }
  setKit(s, has.includes(kind) ? has : [...has, kind], w);
  if (!s.hand && !s.stowed && !(kind === 'grenade' && s.pilot == null && !botsThrow(w))) s.hand = kind; // (an empty hand takes it: a bot's hand takes no grenade it would not throw)
  return took;
}
// a weapon taken off a frozen body (n grenades of his, the rest stay): what is left of what he had is his kit
export function loseWeapon(s, kind, n = 1, w = W) {
  const has = kitOf(s, w); if (!has.includes(kind) || n <= 0) return;
  if (kind === 'blade') s.blade = false; if (kind === 'grenade') s.grenades = Math.max(0, s.grenades - n);
  const gone = kind !== 'grenade' || s.grenades === 0; setKit(s, gone ? has.filter(k => k !== kind) : has, w);
  if (gone) { if (s.hand === kind) s.hand = null; if (s.handWas === kind) s.handWas = null; if (s.prev === kind) s.prev = null; }
  // (what he has left is in his hand, or on the clip where the one taken was: thawed with a weapon still on him he does not stand there empty-handed)
  if (gone && w.freeHands && !s.hand) { const left = kitOf(s, w)[0] || null; if (s.stowed && left) s.handWas ||= left; else { s.stowed = false; s.hand = left; } }
}
export function afterLosing(s) { const list = loadoutOf(W, s).carries.filter(k => WEAPONS[k].has(s)); if (s.stowed && (list.length || !W.freeHands)) { if (s.handWas && !WEAPONS[s.handWas].has(s)) s.handWas = list[0] || 'gun'; return; } s.stowed = false; s.hand = list[0] || null; } // (nothing left on the clip is nothing stowed: the next weapon he takes comes into his hand)
