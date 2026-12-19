// Optional per-soldier properties for server extras (server/extras.mjs). All three are off unless somebody sets them, and nothing in the rules changes while they are:
//   look   an opaque id (a-z, 0-9, up to 24) the client may draw the soldier by
//   scale  a drawing size factor, 0.1 to 12
//   hp     a pool of hits of its own (combat.freezePart): each hit that would freeze a part takes one instead, and the hit that empties it lands as any
// They ride in a snapshot's `xs` only for the soldiers that have one, and a mirror copies them back.
import { W, bind } from './ctx.js';
import { AMMO, LINE, GRAV, MINE } from './constants.js';
import { AMMO_KINDS, ammoOn, sparesOf } from './ammo.js';

export const LOOK_ID = /^[a-z0-9]{1,24}$/, EXTRA_SCALE = [0.1, 12];
export function setExtra(w, id, o) {
  const m = w.soldiers[id]; if (!m || !o || typeof o !== 'object') return false;
  if ('look' in o) m.look = typeof o.look === 'string' && LOOK_ID.test(o.look) ? o.look : undefined;
  if ('scale' in o) m.scale = Number.isFinite(o.scale) && o.scale > 0 && Math.abs(o.scale - 1) > 1e-6 ? Math.max(EXTRA_SCALE[0], Math.min(EXTRA_SCALE[1], o.scale)) : undefined;
  if ('hp' in o) m.hp = Number.isFinite(o.hp) && o.hp > 0 ? Math.min(100000, Math.round(o.hp)) : undefined;
  return true;
}
export const extraOf = (w, id) => { const m = w.soldiers[id]; return m ? { look: m.look, scale: m.scale, hp: m.hp } : null; };
// everything a suit is issued, put back to full: ropes and their gas, magazines, grenades, mines
export function resupply(w, id) {
  const m = w.soldiers[id]; if (!m || m.zombie) return false; bind(w);
  m.lines = LINE.budget; m.gas = GRAV.gas; if (m.grenades > 0 || w.grenadesOn) m.grenades = Math.max(m.grenades, 4); if (w.minesOn) m.mines = MINE.carry;
  if (ammoOn(w) && m.am) for (const k of AMMO_KINDS) { const A = m.am[k]; if (A) { A.in = AMMO[k].mag; A.no = false; A.sp = Array(sparesOf(w, k)).fill(AMMO[k].mag); } }
  return true;
}
