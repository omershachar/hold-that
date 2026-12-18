// The orders a squad is given by a player, and where they send each of its soldiers
import { GATE_Z, enemyGateZ, GATE_HALF, CORRIDOR, CORNERS, R, V3, dsin, dcos } from '../constants.js';
import { W, log } from '../ctx.js';
import { nearestStar } from '../physics.js';
import { isActive } from '../combat.js';
import { because, enemyList } from './sense.js';
import { holdStar, coverPointForStar } from './places.js';
import { thinksNew } from './choose.js';
import { chooseSpot, duckSpot } from './squad.js';

// its place on the star it holds: the new mind looks for one it can shoot from, and goes behind the star while its gun is cold
function placeOn(s, st, egz, star) {
  if (thinksNew(s)) { const hide = duckSpot(s, st); if (hide) return because(s, 'duck') && { goal: hide, arrive: 0.8, star }; const p = chooseSpot(s, st); if (p) return { goal: p, arrive: 2.2, star }; }
  return { goal: holdStar(s, st, egz, s.idx), arrive: 2.2, star };
}

/* ---- human-commanded toons: orders ---- */
export const ORDER_NAMES = { follow: 'Follow me', hold: 'Hold that star', gate: 'Rush the gate', spread: 'Spread out', lock: 'Lock on me' };
// Command Mode's own (Hagai's concept, stage 1): the commander's basic set beside the quick five. Hold is the quick one; storm, cover and retreat are these. Voice and the squad keys know only the five
export const MORE_ORDERS = { storm: 'Storm', cover: 'Take cover', retreat: 'Retreat' };
export const orderName = k => ORDER_NAMES[k] || MORE_ORDERS[k] || '';
export function initOrders(army) {
  army.orders = [];
  const ownZ = GATE_Z[army.side];
  // opening posture: each toon takes a star on our half for cover, nearest our gate first
  const sorted = W.cover.filter(st => st.c.z * Math.sign(ownZ) > -10).sort((a, b) => Math.abs(a.c.z - ownZ) - Math.abs(b.c.z - ownZ));
  for (let t = 0; t < 5; t++) army.orders.push({ kind: 'hold', star: sorted[t % Math.max(sorted.length, 1)] || W.cover[0], stars: null, roles: null, t: 0 });
}
// `which` is a toon index or 'all'; `star` is the aimed star (for hold) or null; `by` the pilot giving it.
// "Follow me" follows whoever gave the order, so two players on one army can each lead their own toons
export function giveOrder(army, which, kind, star, by = null) {
  const lead = by ? by.soldier : army.lead;
  const from = lead ? lead.pos : V3(0, 0, GATE_Z[army.side]);
  const toons = which === 'all' ? [0, 1, 2, 3, 4] : [which];
  for (const t of toons) {
    const o = army.orders[t]; o.kind = kind; o.t = W.time; o.by = by ? by.id : null; o.given = true; o.lost = null;
    if (kind === 'hold') o.star = star && !star.minor ? star : nearestStar(star ? star.c : from); // a handhold is no place for a toon: the nearest real star
    if (kind === 'spread') o.stars = W.cover.slice().sort((a, b) => a.c.distanceTo(from) - b.c.distanceTo(from)).slice(0, 8);
    if (kind === 'gate') o.roles = null;
    if (kind === 'storm') o.star = star && !star.minor ? star : nearestStar(star ? star.c : from);
    // cover: the star nearest where the squad is now, picked once. Retreat: the star nearest its own gate
    if (kind === 'cover') { const live = army.toons[t].filter(isActive), mid = V3(); for (const m of live) mid.add(m.pos); o.star = nearestStar(live.length ? mid.divideScalar(live.length) : from) || W.cover[0] || null; }
    if (kind === 'retreat') o.star = nearestStar(V3(0, 0, GATE_Z[army.side])) || W.cover[0] || null;
  }
  log(`${which === 'all' ? 'All toons' : 'Toon ' + (which + 1)}: ${orderName(kind).toLowerCase()}`, 'ours', army.side);
}
export function toonGoal(s) {
  const a = s.army, o = a.orders[s.toon], members = a.toons[s.toon], egz = enemyGateZ(a.side), sg = Math.sign(egz);
  const by = o.by != null ? W.pilots[o.by] : null;
  const leader = by && by.connected ? by.soldier : a.lead;
  const lead = leader && leader !== s && !leader.full ? leader : null;
  // follow or lock with nobody to follow (he is Out, or gone): the toon holds the star nearest where it is, picked once, until he is back. Not the star of some older order
  if ((o.kind === 'follow' || o.kind === 'lock') && o.given) {
    if (lead) o.lost = null;
    else { if (!o.lost) { const live = members.filter(isActive), mid = V3(); for (const m of live) mid.add(m.pos); o.lost = nearestStar(live.length ? mid.divideScalar(live.length) : s.pos) || W.cover[0] || null; }
      because(s, 'leader-lost'); s.ai.cmd.tuck = true; return o.lost ? { goal: holdStar(s, o.lost, egz, s.idx), arrive: 2.2, star: o.lost } : { goal: s.pos.clone(), arrive: 99 }; } // (a room with no stars: it stays where it is)
  }
  because(s, o.given ? 'order-' + o.kind : 'opening');
  switch (o.kind) {
    case 'follow': {
      if (!lead) break;
      // ring around the leader, in the leader's frame
      // each toon following the same leader has a ring of its own, one outside the other: on one ring, five toons land on each other and bounce off into the room
      let ring = 0; for (let t = 0; t < s.toon; t++) { const q = a.orders[t]; if (q.kind === 'follow' && q.by === o.by && a.toons[t].length) ring++; }
      const r = 4.6 + ring * 2.4, ang = (s.idx / 8) * Math.PI * 2; const off = V3(dcos(ang) * r, dsin(ang) * r, 2.5 + (s.idx % 3) * 1.2);
      off.applyQuaternion(lead.q); s.ai.cmd.tuck = true;
      // a leader holding a surface: the ring lies along it, beside him, where they can hold on too. (In his frame, half of it would be inside the wall behind him, and nobody can stop in the air in front of it)
      if (lead.contact) { const n = lead.contact.n; off.addScaledVector(n, -off.dot(n)); if (off.lengthSq() > 1e-6) off.setLength(r); }
      return { goal: lead.pos.clone().add(off), arrive: 3.5 };
    }
    case 'lock': {
      // fly to the leader and grip on: the block gathers them when they are close (formation.js)
      if (!lead) break; s.ai.cmd.tuck = true; const ang = (s.idx / 8) * Math.PI * 2; return { goal: lead.pos.clone().add(V3(dcos(ang) * 2.4, dsin(ang) * 2.4, 0)), arrive: 3 };
    }
    case 'gate': {
      // four able soldiers take the corners (inside the gate's throat, helmets on the corner), the rest go through
      if (!o.roles) o.roles = new Map();
      for (const [id] of [...o.roles]) { const m = members.find(x => x.id === id); if (!m || m.full || m.fr.legs || m.pilot != null) o.roles.delete(id); }
      if (o.roles.size < 4) { const taken = new Set(o.roles.values()); for (const m of members) { if (o.roles.size >= 4) break; if (m.full || m.fr.legs || m.pilot != null || o.roles.has(m.id)) continue; for (let ci = 0; ci < 4; ci++) if (!taken.has(ci)) { o.roles.set(m.id, ci); taken.add(ci); break; } } }
      const ci = o.roles.get(s.id);
      s.ai.cmd.tuck = true;
      if (ci !== undefined) { const [cx, cy] = CORNERS[ci]; return { goal: V3(cx - Math.sign(cx) * R, cy - Math.sign(cy) * R, egz + sg * R), arrive: 1.0 }; }
      // through-runners: stage beside the gate on the far wall, then go through when the corners light up
      if (W.gates[a.side].armed) return { goal: V3(0, 0, egz + sg * (CORRIDOR - 1.5)), arrive: 1.0 };
      const k = s.idx; return { goal: V3((k % 2 ? 1 : -1) * (GATE_HALF + 1.8 + (k % 3) * 1.2), ((k >> 1) % 2 ? 1 : -1) * (GATE_HALF + 1.8), egz - sg * (R + 0.02)), arrive: 1.8 };
    }
    // storm: straight onto the star, no ducking behind it on the way, shooting as it goes (its hands are its own: ai.js)
    case 'storm': { const st = o.star || W.cover[0]; if (!st) break; s.ai.cmd.tuck = true; return { goal: holdStar(s, st, egz, s.idx), arrive: 1.4, star: st }; }
    // cover: behind its star, on the side away from the nearest enemy it knows of (their gate when it knows of none)
    case 'cover': { const st = o.star || W.cover[0]; if (!st) break; s.ai.cmd.tuck = true; let fz = egz, bd = Infinity; for (const e of enemyList(a)) if (isActive(e) && W.time - e.lastSeen < 6) { const d = e.pos.distanceToSquared(st.c); if (d < bd) { bd = d; fz = e.pos.z; } }
      return { goal: coverPointForStar(st, fz, s.idx), arrive: 1.2, star: st }; }
    // retreat: back to the star by its own gate, on the far side of it from the enemy
    case 'retreat': { const st = o.star || W.cover[0]; if (!st) break; s.ai.cmd.tuck = true; return { goal: coverPointForStar(st, egz, s.idx), arrive: 2.2, star: st }; }
  }
  if (a.mopUp && !o.given) { because(s, 'mop-up'); return mopUpGoal(s); } // a player's own order outranks the hunt: only the toons he has not ordered go looking
  s.ai.cmd.tuck = true;
  // (star: the one it was sent to, where it then stays: seek. Only for an order a player gave: the opening posture flies as it always has)
  if (o.kind === 'spread' && o.stars && o.stars.length) { const st = o.stars[(s.idx + s.toon) % o.stars.length]; if (thinksNew(s)) return placeOn(s, st, egz, o.given ? st : null); return { goal: coverPointForStar(st, egz, s.idx * 2), arrive: 2.2, star: o.given ? st : null }; }
  const st = o.star || W.cover[0]; return placeOn(s, st, egz, o.given ? st : null);
}
// mop-up: few enemies left and nothing frozen for a while. Toons go hunting from star to star toward the nearest drifter
function mopUpGoal(s) {
  const m = s.army.mopUp; s.ai.cmd.tuck = true;
  if (!m.star) return { goal: m.enemy.pos.clone(), arrive: 6 };
  return { goal: coverPointForStar(m.star, m.enemy.pos.z, (s.idx + s.toon * 3) % 8), arrive: 2.4 };
}
export function updateMopUp(army) {
  const enemies = enemyList(army).filter(isActive);
  const lull = W.time - W.lastFreezeT;
  if (enemies.length === 0 || enemies.length > 8 || lull < 10) { if (army.mopUp) log('Mop-up over', 'ours', army.side); army.mopUp = null; return; }
  const ref = army.lead ? army.lead.pos : V3(0, 0, GATE_Z[army.side]);
  let best = null, bd = Infinity; for (const e of enemies) { const dd = e.pos.distanceTo(ref); if (dd < bd) { bd = dd; best = e; } }
  const st = nearestStar(best.pos, x => x.c.distanceTo(best.pos) > 4);
  if (!army.mopUp) log(`Mop-up: ${enemies.length} enemy drifter${enemies.length > 1 ? 's' : ''} left. Hunt them.`, 'ours', army.side);
  army.mopUp = { enemy: best, star: st };
}
