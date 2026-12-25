// Optional per-soldier properties for server extras (server/extras.mjs). All four are off unless somebody sets them, and nothing in the rules changes while they are:
//   look   an opaque id (a-z, 0-9, up to 24) the client may draw the soldier by
//   scale  a drawing size factor, 0.1 to 12
//   shape  a hit capsule for a figure a ball fits badly (a tall or oddly proportioned look): { a: [x, y, z], b: [x, y, z], r } in the soldier's own frame (X right, Y head, Z chest) and the figure's units,
//          sized with him as the ball is; shots and thrown blades are tested against it instead of the ball (combat.js rayHits). Server only: the server decides hits, and it is in no snapshot
//   hp     a pool of hits of its own (combat.freezePart): each hit that would freeze a part takes one instead, and the hit that empties it lands as any
//   shy    r m (up to SHY_MAX) that giants keep from him: they never take him as a target and never walk nearer him than r (giants.js keepOff). Rules only, in no snapshot: the world that steps decides
// look, scale and hp ride in a snapshot's `xs` only for the soldiers that have one, and a mirror copies them back.
import { W, bind } from './ctx.js';
import { AMMO, LINE, GRAV, MINE } from './constants.js';
import { AMMO_KINDS, ammoOn, sparesOf } from './ammo.js';

export const LOOK_ID = /^[a-z0-9]{1,24}$/, EXTRA_SCALE = [0.1, 12], SHAPE_MAX = 4, SHY_MAX = 1000;
const point = p => Array.isArray(p) && p.length === 3 && p.every(v => Number.isFinite(v) && Math.abs(v) <= SHAPE_MAX);
const shapeOf = o => o && typeof o === 'object' && point(o.a) && point(o.b) && Number.isFinite(o.r) && o.r > 0 && o.r <= SHAPE_MAX ? Object.freeze({ a: Object.freeze([...o.a]), b: Object.freeze([...o.b]), r: o.r }) : undefined;
// (tidy: keep setExtra: a host's plug-in calls it through api.sim, server/extras.mjs)
export function setExtra(w, id, o) {
  const m = w.soldiers[id]; if (!m || !o || typeof o !== 'object') return false;
  if ('look' in o) m.look = typeof o.look === 'string' && LOOK_ID.test(o.look) ? o.look : undefined;
  if ('scale' in o) m.scale = Number.isFinite(o.scale) && o.scale > 0 && Math.abs(o.scale - 1) > 1e-6 ? Math.max(EXTRA_SCALE[0], Math.min(EXTRA_SCALE[1], o.scale)) : undefined;
  if ('shape' in o) m.shape = shapeOf(o.shape);
  if ('hp' in o) m.hp = Number.isFinite(o.hp) && o.hp > 0 ? Math.min(100000, Math.round(o.hp)) : undefined;
  // (W.shy says some soldier has one, so a world where none does reads one field a giant a tick and steps as it always did)
  if ('shy' in o) { m.shy = Number.isFinite(o.shy) && o.shy > 0 ? Math.min(SHY_MAX, o.shy) : undefined; if (w.soldiers.some(s => s.shy)) w.shy = true; else delete w.shy; }
  return true;
}
// (tidy: keep extraOf: a host's plug-in calls it through api.sim, server/extras.mjs)
export const extraOf = (w, id) => { const m = w.soldiers[id]; return m ? { look: m.look, scale: m.scale, shape: m.shape, hp: m.hp, shy: m.shy } : null; };
// everything a suit is issued, put back to full: ropes and their gas, magazines, grenades, mines
export function resupply(w, id) {
  const m = w.soldiers[id]; if (!m || m.zombie) return false; bind(w);
  m.lines = LINE.budget; m.gas = GRAV.gas; if (m.grenades > 0 || w.grenadesOn) m.grenades = Math.max(m.grenades, 4); if (w.minesOn) m.mines = MINE.carry;
  if (ammoOn(w) && m.am) for (const k of AMMO_KINDS) { const A = m.am[k]; if (A) { A.in = AMMO[k].mag; A.no = false; A.sp = Array(sparesOf(w, k)).fill(AMMO[k].mag); } }
  return true;
}
