// The weapons crate (constants.CRATE): one on each side's gate wall, inside its own base, in every weightless room with gates. A suit whose frozen arms lost him his weapons (combat.freezePart)
// comes back to his own and takes a loadout out of it: hands that work, beside it, holding Grab, and the command's `take` naming one of LOADOUTS. Nothing about it is sent: both ends make it from the map
import { W, bind, emit } from './ctx.js';
import { V3, GATE_Z, CRATE, mapGates } from './constants.js';
import { LOADOUTS, issueLoadout, armsOf, asIssued, BARE } from './weapons.js';
import { lowerGuard } from './combat.js';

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
// what `take` may name: a loadout one suit can carry (a mixed battle is a way of dealing them, not one); the star of a star world takes its own arms
export const takeable = (w, s, id) => typeof id === 'string' && (Object.hasOwn(LOADOUTS, id) && !LOADOUTS[id].mixed || (w.star === s.id && id === w.starArms));
/* a soldier's `take`: the loadout issued at his own crate, whole, grenades and all. Returns false when he is refused: no crate here, hands frozen or the whole suit, not holding Grab,
   not in reach of his own crate, or a name that is not a loadout. Taking what he already has, as issued, is nothing and says nothing */
export function take(s, id, grab) {
  if (!hasCrates(W) || s.full || s.fr.arms || s.zombie || s.orb || !grab || !takeable(W, s, id) || !atCrate(W, s)) return false;
  if (!isBare(s) && armsOf(W, s) === id && asIssued(s) && !s.stowed) return true;
  lowerGuard(s); s.arc = null; s.windT = -1; s.cutT = -1; s.cutAim = null; s.guardN = 0; s.tapped = false; s.fireCd = 0;
  issueLoadout(s, W, id); emit('rearm', { id: s.id, loadout: id, hand: s.hand }); return true;
}
