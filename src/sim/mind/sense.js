// What a bot knows: who the enemy is, whom it can see and shoot, who was seen lately. And the reason it keeps for what it does (src/lab/ reads it, no rule does)
import { H, GATE_Z, PRONE, sq } from '../constants.js';
import { W, rand } from '../ctx.js';
import { los } from '../physics.js';
import { isActive } from '../combat.js';

// a bot of a toon a player commands (toonGoal): its order comes before what it would do for itself
export const underOrders = s => s.army.commander === 'human' && !W.arena && W.star !== s.id && !!s.army.orders;
// what Command Mode's fire orders measure by (mind/orders.js orderedTarget): a lane watched is this many metres either side of its line; outside it a watcher answers only
// one nearer than `near`; a focus on a spot takes the enemy within `spot` of it; on my aim takes the enemy within acos(aimCos) of the leader's line of sight;
// suppressing fire shoots again this much sooner; crouched, a push has this much of its power
export const CMD_FIRE = { lane: 10, near: 18, spot: 15, aimCos: 0.97, suppress: 0.45, crouchPush: 0.55 };
// the half of its squad a soldier is in once the squad is split (Command Mode's fragments): the first half of the squad's list is A (0), the rest B (1)
// (the one place that rule is written: halfIdx for a place in a list, halfOf for a soldier, halfMembers for a whole half of a list)
export const halfIdx = (n, i) => i < Math.ceil(n / 2) ? 0 : 1;
export const halfOf = s => { const m = s.army.toons[s.toon]; return halfIdx(m.length, m.indexOf(s)); };
export const halfMembers = (m, h) => m.filter((x, i) => halfIdx(m.length, i) === h);
// the order this soldier is under: its squad's, or its half's while the squad is split. Null for a soldier no player commands
export const orderOf = s => { if (!underOrders(s)) return null; const o = s.army.orders[s.toon]; return o && o.halves ? o.halves[halfOf(s)] : o; };
// the room against the 120 m one these ranges were tuned in. A gun does not reach further in a bigger room: what scales is how far a commander and its toons look and travel
export const roomK = () => H / 60;
// why a soldier does what it does: one short code, kept beside its goal for whoever looks in (src/lab/). No rule reads it, so it changes nothing and is in no hash. what: 'why' (its goal), 'aimWhy' (its target)
export const because = (s, code, what = 'why') => { s.ai[what] = code; return true; };
// a move made by chance, for want of a better one: counted, and which kind
export const chance = (s, code) => { s.ai.odd = (s.ai.odd || 0) + 1; s.ai.oddWhy = code; };
export function enemyList(army) {
  let out = W.enemyCache.get(army.id);
  if (!out) { out = []; for (const a of W.armies) if (a.side !== army.side) out.push(...a.soldiers.filter(s => !s.orb)); W.enemyCache.set(army.id, out); }
  return out;
}
export function acquireTarget(s) {
  // someone shooting at this toon from beyond the usual range gets an answer, as long as they can be seen
  const th = s.ai.threat;
  if (th && isActive(th) && W.time - s.ai.threatT < 8 && th.pos.distanceToSquared(s.pos) < sq(120 * roomK()) && los(s.pos, th.pos)) { because(s, 'shot-at-us', 'aimWhy'); return th; }
  const list = enemyList(s.army); let best = null; const cands = [];
  // an AI army defends its own gate before anything else: an enemy on it is the one to shoot
  if (s.army.commander === 'ai') { const gz = GATE_Z[s.army.side]; for (const e of list) if (isActive(e) && Math.abs(e.pos.z - gz) < 12 && Math.abs(e.pos.x) < 14 && Math.abs(e.pos.y) < 14 && e.pos.distanceToSquared(s.pos) < sq(80 * roomK()) && los(s.pos, e.pos)) { because(s, 'at-our-gate', 'aimWhy'); return e; } }
  // normal engagement range is 60 m; in the mop-up, when few enemies remain, they are hunted anywhere in the room
  let alive = 0; for (const e of list) if (isActive(e)) alive++;
  const maxD2 = alive <= 8 ? sq(200 * roomK()) : 60 * 60;
  for (const e of list) { if (e.full) continue; const d2 = e.pos.distanceToSquared(s.pos); if (d2 < (e.prone ? maxD2 * PRONE.notice * PRONE.notice : maxD2)) cands.push([d2 + (e.disabled ? 900 : 0), e]); }
  cands.sort((a, b) => a[0] - b[0]);
  let checks = 0;
  for (const [, e] of cands) { if (checks++ > 6) break; if (los(s.pos, e.pos)) { best = e; break; } }
  if (best) because(s, alive <= 8 ? 'few-left' : 'nearest', 'aimWhy');
  return best;
}
// nothing to shoot at from the back of a star for a while: round to its rim, a slot of its own, to see what there is
const PEEK_AFTER = 5;
export const peeking = s => !s.ai.target && W.time - (s.ai.sawT ?? 0) > PEEK_AFTER;
export const between = ([lo, hi]) => lo + rand(hi - lo);
export const seenFoes = (a, within = 4) => enemyList(a).filter(e => !e.full && W.time - e.lastSeen < within);
// the Drift smells the living: the nearest survivor anywhere in the room, no line of sight needed
export function nearestFoe(s, maxD = Infinity) {
  let best = null, bd = maxD * maxD; for (const e of enemyList(s.army)) { if (!isActive(e)) continue; const d2 = e.pos.distanceToSquared(s.pos); if (d2 < bd) { bd = d2; best = e; } }
  return best;
}
