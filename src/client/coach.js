// The gravity rooms' lessons: a line on the hint line the first time in a battle a moment needs it, for LESSON_MS from when it can first be seen or until its moment
// has passed, and never again once the player has done the move (kept in the browser by main.js). No DOM here, so node --test runs it.
//   rush: your rope is carrying you into a trunk faster than a landing stays harmless (GRAV.hurt), and Grab held now would brake it to a catch (gravity.js ropePull).
//         Learned when a rope landing with Grab held ends hanging on the trunk (a hurt landing holds nobody: physics.js)
//   hard: a landing that only staggered you and was not rolled: Tuck rolls the next one a step softer (gravity.js settle). Not after a worse one: those freeze the legs,
//         and Tuck with frozen legs does nothing (rollPress). Learned by a roll that works
//   hang: the first time you hang on a trunk: how to climb, jump off, drop. Learned by reading it once
import { GRAV } from '../sim/index.js';

export const LESSON_MS = 4500;
// the rope's warning comes this many seconds out at the speed you close on the trunk, so there is time to read it before the brake's GRAV.landFrom
export const RUSH_LEAD = 2;
const NEAR = 0.3; // a rope's point within this of a trunk's box is on it

export const makeCoach = (learned = {}) => ({ learned: { ...learned }, shown: {}, cur: null, until: null, braking: false });
// a new battle: every lesson not yet learned may be shown once more
export const coachBattle = c => { c.shown = {}; c.cur = null; c.until = null; c.braking = false; };
// the player did the move: never shown again, and off now unless keepOn (a lesson learned by reading it stays for its time). True when that is news (main.js then keeps it)
export const coachLearn = (c, key, keepOn = false) => { if (c.cur === key && !keepOn) { c.cur = null; c.until = null; } if (c.learned[key]) return false; c.learned[key] = 1; return true; };
// a moment that needs a lesson: taken if nothing else is on, it was not shown this battle and is not learned
export const coachOffer = (c, key) => { if (c.cur || c.learned[key] || c.shown[key]) return false; c.cur = key; c.until = null; c.shown[key] = 1; return true; };
// a landing hurt: a rope landing braked so far did not end in a catch
export const coachHurt = c => { c.braking = false; };
// each frame, what the pilot is doing: rush (ropeRush: 'brake' or null), grab (Grab held), rope (ropeToTrunk: a rope on a trunk out, the trunk not reached), hang (hangingOnTrunk).
// Offers the lessons it is the moment for, ends the one whose moment has passed, and returns the key learned this frame, or null
export function coachTrack(c, v) {
  let learned = null;
  if (v.rush === 'brake') { if (v.grab) c.braking = true; else coachOffer(c, 'rush'); }
  if (v.hang) { if (c.braking) learned = 'rush'; c.braking = false; coachOffer(c, 'hang'); }
  else if (!v.rope) c.braking = false;
  if ((c.cur === 'rush' && (!v.rope || v.hang)) || (c.cur === 'hang' && !v.hang)) { c.cur = null; c.until = null; }
  return learned;
}
// the lesson to show now, or null. visible: the hint line could show it now (hints on, the pilot active and free); its clock starts the first time it is
export function coachNow(c, now, visible) {
  if (!c.cur) return null;
  if (visible && c.until === null) c.until = now + LESSON_MS;
  if (c.until !== null && now >= c.until) { c.cur = null; c.until = null; return null; }
  return visible ? c.cur : null;
}
// the fastest a pilot d metres from the anchor can close on it and still be braked to GRAV.landSpeed by Grab (the brake works within landFrom, taking off up to
// pull a second; further out the rope winds nobody past what it can take off). Gravity is counted against the brake (GRAV.g), as on a rope down to its anchor
export const brakeMost = d => Math.sqrt(GRAV.landSpeed * GRAV.landSpeed + 2 * (GRAV.pull - GRAV.g) * Math.min(d, GRAV.landFrom));

// is the rope l anchored on a trunk? Looked up once a rope (the anchor of a fixed rope does not move), in cache
const onTrunk = (l, stars, cache) => {
  let v = cache.get(l); if (v !== undefined) return v; v = false; const p = l.at;
  for (const st of stars) if (st.part === 'trunk' && !st.felled && st.min && p.x >= st.min.x - NEAR && p.x <= st.max.x + NEAR && p.y >= st.min.y - NEAR && p.y <= st.max.y + NEAR && p.z >= st.min.z - NEAR && p.z <= st.max.z + NEAR) { v = true; break; }
  cache.set(l, v); return v;
};
const trunkRopes = (s, stars, cache) => [s.line, s.line2].filter(l => l && !l.body && !(l.wraps && l.wraps.length) && onTrunk(l, stars, cache));
// a rope on a trunk still out and the trunk not yet reached: the rush lesson's moment lasts this long
export const ropeToTrunk = (s, stars, cache) => !s.contact && trunkRopes(s, stars, cache).length > 0;
// a rope carrying s straight into a trunk (no bend round another), closing at GRAV.hurt or more, within RUSH_LEAD seconds of it: 'brake' when Grab held now would
// bring it to a catch (gas in the tank, under brakeMost, arms free, not staggered), and null otherwise: faster than that, the lesson would promise what the rule does not do
export function ropeRush(s, stars, cache, stunned) {
  if (s.contact || s.full || s.fr.arms || stunned || !(s.gas > 0)) return null;
  for (const l of trunkRopes(s, stars, cache)) {
    const dx = l.at.x - s.pos.x, dy = l.at.y - s.pos.y, dz = l.at.z - s.pos.z, d = Math.hypot(dx, dy, dz); if (d < 1e-6) continue;
    const closing = (s.vel.x * dx + s.vel.y * dy + s.vel.z * dz) / d;
    if (closing >= GRAV.hurt && d <= closing * RUSH_LEAD && closing <= brakeMost(d)) return 'brake';
  }
  return null;
}
// hanging on a trunk by Grab (the hint line's 'hold' state on a trunk)
export const hangingOnTrunk = s => !!s.contact && !!s.grab && !s.crawl && s.contact.n.y < GRAV.footing && s.contact.kind === 'star' && !!s.contact.star && s.contact.star.part === 'trunk';
