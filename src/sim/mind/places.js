// Places to be: the points round a star, the fort's faces, the gaps in The Deep's wall
import { R, V3, dsin, dcos } from '../constants.js';
import { WAIST_GAPS } from '../battles.js';
import { W } from '../ctx.js';
import { peeking } from './sense.js';
import { _wg, _wh } from './scratch.js';

function rimOf(star, i) {
  const a = i * 2.399963, x = dcos(a), y = dsin(a), ax = Math.abs(x), ay = Math.abs(y);
  if (star.s) { const k = (star.s + (R + 0.05) * Math.sqrt(3)) / (ax + ay); return V3(star.c.x + x * k, star.c.y + y * k, star.c.z); }
  const k = Math.min((star.h.x + R + 0.05) / (ax || 1e-6), (star.h.y + R + 0.05) / (ay || 1e-6)); return V3(star.c.x + x * k, star.c.y + y * k, star.c.z);
}
export const holdStar = (s, star, fromZ, slot) => peeking(s) ? rimOf(star, slot + s.toon * 3) : coverPointForStar(star, fromZ, slot);
export function coverPointForStar(star, fromZ, slotIdx) {
  // a point on the face of the star that faces away from the threat (threat is at fromZ side)
  const sign = fromZ < star.c.z ? 1 : -1;
  if (star.s) { // an octahedron: on the sloped faces of its back, a body's radius off them
    const col = slotIdx % 4, row = Math.floor(slotIdx / 4), reach = star.s * 0.34;
    const ox = ((col / 3) * 2 - 1) * reach, oy = ((row % 2) * 2 - 1) * reach * 0.8;
    return V3(star.c.x + ox, star.c.y + oy, star.c.z + sign * (star.s - Math.abs(ox) - Math.abs(oy) + (R + 0.05) * Math.sqrt(3)));
  }
  const spread = Math.max(star.h.x - R, 0.2), spreadY = Math.max(star.h.y - R, 0.2);
  const col = slotIdx % 4, row = Math.floor(slotIdx / 4);
  const x = star.c.x + ((col / 3) * 2 - 1) * spread, y = star.c.y + ((row % 2) * 2 - 1) * spreadY * 0.6;
  return V3(x, y, star.c.z + sign * (star.h.z + R + 0.05));
}
/* ---- the waist: The Deep's wall can only be flown through its gaps ---- */
// the point in the gap a body should push for when `goal` is on the far side of the wall from `from`, or null when the way is open. A commander's toon uses the gap it was given; anyone else the shortest way round
export function viaGap(from, goal, toon, a) {
  if (W.map !== 'deep' || W.arena || from.z * goal.z >= 0) return null;
  const T = a && a.cmd && a.cmd.toons[toon];
  if (T && T.gap != null) return _wg.set(WAIST_GAPS[T.gap][0], WAIST_GAPS[T.gap][1], 0);
  let bd = Infinity; for (const [x, y] of WAIST_GAPS) { _wh.set(x, y, 0); const d = _wh.distanceTo(from) + _wh.distanceTo(goal); if (d < bd) { bd = d; _wg.copy(_wh); } }
  return _wg;
}
/* ---- arena bots and the Drift ---- */
// the point on an octahedron's surface along direction (x, y, z) from its centre, a body's radius off the face
export function onOcta(st, x, y, z) { const k = st.s / (Math.abs(x) + Math.abs(y) + Math.abs(z)) + (R + 0.05) * Math.sqrt(3) / (Math.abs(x) + Math.abs(y) + Math.abs(z)); return V3(st.c.x + x * k, st.c.y + y * k, st.c.z + z * k); }
// the six faces of the fort, a slot each; a frozen teammate close by and no Drifter on top of them: go thaw them
export function fortPoint(st, i) {
  if (st.s) { const a = i * 2.399963, y = 1 - 2 * ((i % 8) + 0.5) / 8; return onOcta(st, dcos(a) * Math.sqrt(1 - y * y), y, dsin(a) * Math.sqrt(1 - y * y)); } // a point on the fort, round it by the golden angle
  const face = (i + 1) % 6, axis = face >> 1, sg = face % 2 ? 1 : -1, p = st.c.clone();
  p.setComponent(axis, st.c.getComponent(axis) + sg * (st.h.getComponent(axis) + R + 0.05)); return p;
}
