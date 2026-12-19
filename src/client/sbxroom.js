// The sandbox's upkeep, no DOM: what keeps the cube a place to try things. The scene (src/sim/scenes.js 'sandbox') puts one player and two dummies in it; this says, tick by tick, which ops of the
// rules (sandbox.js) put things back: a dummy that was hit stands again where it was put, a bag that ran dry is filled, a player who was frozen is thawed on his start. Only ops, so it replays.
import { V3, isBare } from '../sim/index.js';

export const SBX_BACK = 2.5;   // seconds a hit dummy (or you) stays frozen before it stands again
export const SBX_STRAY = 3;    // metres a dummy may be pushed from where it stood before it is put back
export const SBX_FILL = 1.5;   // seconds between two refills of the bag

const frozenAny = s => !!s.full || !!(s.fr && (s.fr.head || s.fr.torso || s.fr.arms || s.fr.legs));
export const dummiesOf = w => w.soldiers.filter(s => !s.gone && s.pilot == null && s.army.side === 1);
export const upkeepState = () => ({ homes: new Map(), since: new Map(), filled: -1e9, mine: null, legsHeld: false });

// the ops that put the room right at world time w.time, and the state it keeps between calls. `mine` is the player's suit (null while he is out of it)
export function upkeep(w, st, mine) {
  const ops = [], t = w.time;
  for (const d of dummiesOf(w)) {
    if (!st.homes.has(d.id)) st.homes.set(d.id, { at: d.pos.toArray(), face: d.aim ? d.aim.toArray() : [0, 0, 1] });
    const home = st.homes.get(d.id), stray = d.pos.distanceTo(V3(...home.at)) > SBX_STRAY, hit = frozenAny(d);
    if (!(hit || stray)) { st.since.delete(d.id); continue; }
    if (!st.since.has(d.id)) st.since.set(d.id, t);
    if (t - st.since.get(d.id) >= SBX_BACK) { st.since.delete(d.id); ops.push({ op: 'set', id: d.id, whole: true, at: home.at, face: home.face, frozen: true }); }
  }
  if (mine) {
    // the ice switch: his legs stay frozen, and are frozen again where they stand when the rules' own clock thaws them; the thaw below does not take them
    const iced = !!st.legsHeld && !mine.full && mine.fr.legs && !mine.fr.arms && !mine.fr.head && !mine.fr.torso;
    if (st.legsHeld && !mine.full && !mine.fr.legs) ops.push({ op: 'set', id: mine.id, ice: 'legs' });
    if (frozenAny(mine) && !iced) { if (!st.since.has(mine.id)) st.since.set(mine.id, t); if (t - st.since.get(mine.id) >= SBX_BACK) { st.since.delete(mine.id); ops.push({ op: 'set', id: mine.id, whole: true, vel: [0, 0, 0] }); } }
    else st.since.delete(mine.id);
    // the bag: grenades and mines run out, and the ones laid count against it (mine.js). Everything is issued again, at most every SBX_FILL seconds (not to a suit with nothing: the Shift switch takes the weapons, and only his crate gives them back)
    if (t - st.filled >= SBX_FILL && !isBare(mine) && ((w.grenadesOn && mine.grenades === 0) || (w.minesOn && mine.mines === 0))) { st.filled = t; ops.push({ op: 'kit', grenades: true, mines: true }); }
  }
  return ops;
}
