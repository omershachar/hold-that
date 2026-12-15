// The weapons crate (constants.CRATE): one on each side's gate wall, inside its own base, in every weightless room with gates. A suit whose frozen arms lost him his weapons (combat.freezePart)
// comes back to his own and takes what he was issued out of it, and no other arms: hands that work, beside it, and the command's `use`. Nothing about it is sent: both ends make it from the map
import { W, bind, emit } from './ctx.js';
import { V3, GATE_Z, CRATE, mapGates } from './constants.js';
import { LOADOUTS, MIXED, issueLoadout, armsOf, loadoutOf, kitOf, gainWeapon, BARE } from './weapons.js';
import { lowerGuard } from './combat.js';
import { ammoShort } from './ammo.js';

// does this world have crates: weightless, with gates in its walls
export const hasCrates = w => !w.gravity && !w.noGates && mapGates(w.map);
// where a side's crate is, written into out (a new vector if none); null in a world with none
export function crateAt(w, side, out = V3()) {
  bind(w); if (!hasCrates(w)) return null; const z = GATE_Z[side];
  return out.set(CRATE.at[0], CRATE.at[1], z - Math.sign(z) * CRATE.off);
}
// is this soldier within reach of his own side's crate
const _c = V3();
export function atCrate(w, s) { const c = crateAt(w, s.army.side, _c); return !!c && s.pos.distanceTo(c) <= CRATE.reach; }
// a soldier with every weapon taken off him (frozen arms), until a crate or a respawn issues him some
export const isBare = s => s.arms === BARE && !s.kit; // (a kit of weapons he picked up is something to fight with: weapons.setKit)
// what he was issued: his own arms, or, with none left or a kit of weapons he picked up, the ones he had before he lost any. The star of a star world has its own
export function issuedTo(w, s) {
  const ok = id => typeof id === 'string' && (Object.hasOwn(LOADOUTS, id) && !LOADOUTS[id].mixed || (w.star === s.id && id === w.starArms)), id = s.arms === BARE ? s.armsWas : armsOf(w, s);
  return ok(id) ? id : ok(w.arms) ? w.arms : MIXED.deal[0];
}
// is something he was issued gone: a weapon, the second blade, a grenade (short), or rounds as well (missing)
export function short(w, s, has = kitOf(s, w)) {
  const L = loadoutOf(w, { id: s.id, arms: issuedTo(w, s) });
  return L.carries.some(k => k !== 'grenade' && !has.includes(k)) || s.grenades < (L.grenades || 0) || !!L.twin && !s.blade2;
}
export function missing(w, s) { const has = kitOf(s, w); return short(w, s, has) || ammoShort(w, s, has); }
// his hands can take from his own crate here and now
export const canReclaim = (w, s) => !!s && hasCrates(w) && !s.full && !s.fr.arms && !s.zombie && !s.orb && !s.dormant && s.mount == null && atCrate(w, s);
/* the command's `use` beside his own crate: everything he was issued, whole again, and nothing else. What he picked up besides stays his, and so does the weapon in his hand. False: not here, not now, or nothing is missing */
export function reclaim(s) {
  if (!canReclaim(W, s) || !missing(W, s)) return false;
  const id = issuedTo(W, s), hand = s.stowed ? null : s.hand, L = loadoutOf(W, { id: s.id, arms: id }), more = kitOf(s).filter(k => !L.carries.includes(k)), n = s.grenades;
  lowerGuard(s); s.arc = null; s.windT = -1; s.cutT = -1; s.cutAim = null; s.guardN = 0; s.tapped = false; s.fireCd = Math.max(s.fireCd, 0);
  issueLoadout(s, W, id); for (const k of more) gainWeapon(s, k, k === 'grenade' ? n : 1);
  if (L.carries.includes('grenade')) s.grenades = Math.max(s.grenades, n); if (hand && kitOf(s).includes(hand)) s.hand = hand;
  emit('rearm', { id: s.id, loadout: id, hand: s.hand }); return true;
}
