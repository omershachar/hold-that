// Soldier AI (targeting, movement through the star field), toon orders from a commander, and the
// enemy commander that assigns toon roles, chases what it sees and can be fooled.
import { GATE_Z, enemyGateZ, GATE_HALF, CORRIDOR, CORNERS, R, EYE, AI_PUSH, CRAWL, TUNE, BLADE, HOLD, V3, quatFromUpFwd } from './constants.js';
import { W, rand, log } from './ctx.js';
import { push, los, blockingStar, nearestStar, grabBody, releaseBody, pushOffBody, sweepEnv, BODY_REACH } from './physics.js';
import { isActive, aiShoot } from './combat.js';
import { slash, throwBlade } from './blade.js';
import { draw, carries } from './weapons.js';
import { join, launch, blockOf } from './formation.js';

const _v = V3(), _v2 = V3(), _wp = V3(), _wd = V3();

export function enemyList(army) {
  let out = W.enemyCache.get(army.id);
  if (!out) { out = []; for (const a of W.armies) if (a.side !== army.side) out.push(...a.soldiers.filter(s => !s.orb)); W.enemyCache.set(army.id, out); }
  return out;
}

function acquireTarget(s) {
  // someone shooting at this toon from beyond the usual range gets an answer, as long as they can be seen
  const th = s.ai.threat;
  if (th && isActive(th) && W.time - s.ai.threatT < 8 && th.pos.distanceToSquared(s.pos) < 120 * 120 && los(s.pos, th.pos)) return th;
  const list = enemyList(s.army); let best = null; const cands = [];
  // an AI army defends its own gate before anything else: an enemy on it is the one to shoot
  if (s.army.commander === 'ai') { const gz = GATE_Z[s.army.side]; for (const e of list) if (isActive(e) && Math.abs(e.pos.z - gz) < 12 && Math.abs(e.pos.x) < 14 && Math.abs(e.pos.y) < 14 && e.pos.distanceToSquared(s.pos) < 80 * 80 && los(s.pos, e.pos)) return e; }
  // normal engagement range is 60 m; in the mop-up, when few enemies remain, they are hunted anywhere in the room
  let alive = 0; for (const e of list) if (isActive(e)) alive++;
  const maxD2 = alive <= 8 ? 200 * 200 : 60 * 60;
  for (const e of list) { if (e.full) continue; const d2 = e.pos.distanceToSquared(s.pos); if (d2 < maxD2) cands.push([d2 + (e.disabled ? 900 : 0), e]); }
  cands.sort((a, b) => a[0] - b[0]);
  let checks = 0;
  for (const [, e] of cands) { if (checks++ > 6) break; if (los(s.pos, e.pos)) { best = e; break; } }
  return best;
}

// direction to push toward a goal, detouring around a star that blocks the straight line
function pathDir(s, goal, out) {
  out.subVectors(goal, s.pos); const d = out.length(); out.divideScalar(d);
  const blk = blockingStar(s.pos, out, d - 0.6);
  if (!blk) return out;
  // candidate waypoints just past the edges of the blocking star; pick the clear one that bends the flight the least
  const st = blk.star; let found = false, bestAng = Infinity;
  for (let a = 0; a < 3; a++) for (const sg of [-1, 1]) {
    _wp.copy(st.c); _wp.setComponent(a, st.c.getComponent(a) + sg * (st.h.getComponent(a) + R * 2.2));
    _wd.subVectors(_wp, s.pos); const wd = _wd.length(); if (wd < 1) continue; _wd.divideScalar(wd);
    if (blockingStar(s.pos, _wd, wd)) continue;
    const ang = 1 - _wd.dot(out); if (ang < bestAng) { bestAng = ang; _v.copy(_wd); found = true; }
  }
  if (found) out.copy(_v); else out.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
  return out;
}

function moveToward(s, goal, speed = s.ai.pushSpeed || AI_PUSH) {
  if (!s.contact || s.pushCd > 0) return false;
  const d = s.pos.distanceTo(goal); if (d < 0.01) return false;
  // stuck detection: pushing repeatedly without getting closer (a pocket between stars) -> break out somewhere clear
  if (s.ai.lastD !== undefined && d > s.ai.lastD - 0.5) s.ai.stuck = (s.ai.stuck || 0) + 1; else s.ai.stuck = 0;
  s.ai.lastD = d;
  if (s.ai.stuck >= 4) { s.ai.stuck = 0; s.ai.lastD = undefined; _v2.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); return push(s, _v2, AI_PUSH); }
  pathDir(s, goal, _v2);
  return push(s, _v2, s.zombie ? speed : Math.min(speed, 2.5 + d * 0.5)); // the Drift does not slow down to arrive
}

// how a soldier holds its body. A human-commanded army fights the enemy's-gate-is-down way, feet
// toward the enemy gate; AI armies stand "upright" toward the room's +Y, or feet toward us in cover
export function faceBody(s) {
  const a = s.army;
  if (a.commander === 'human') s.up.set(0, 0, -Math.sign(enemyGateZ(a.side)));
  else { s.up.set(0, 1, 0); if (a.doctrine === 'cover') s.up.set(0, 0, Math.sign(enemyGateZ(a.side))); }
  const t = s.ai.target;
  if (t) _v.subVectors(t.pos, s.pos); else if (s.vel.lengthSq() > 0.5) _v.copy(s.vel); else _v.set(0, 0, Math.sign(enemyGateZ(a.side)));
  if (Math.abs(_v.dot(s.up)) / (_v.length() || 1) > 0.95) _v.set(1, 0, 0);
  s.fwd.copy(_v).normalize();
  quatFromUpFwd(s.q, s.up, s.fwd);
}

function seek(s, goal, arrive = 2.4) {
  if (!goal) return;
  const d = s.pos.distanceTo(goal);
  if (s.contact) {
    if (d <= arrive) { s.crawl = null; s.grab = true; return; }
    _v2.subVectors(goal, s.pos).divideScalar(d); const along = _v2.dot(s.contact.n);
    // a goal along the surface within reach: crawl to it hand over hand. Otherwise push off toward it (legs needed)
    if (d < 16 && along < 0.35) { s.crawl = _v2.clone().multiplyScalar(s.fr.legs ? CRAWL * 0.6 : CRAWL); s.grab = false; }
    else if (!s.fr.legs) { s.crawl = null; moveToward(s, goal); }
    else { s.crawl = _v2.clone().multiplyScalar(CRAWL * 0.6); s.grab = false; } // frozen legs: crawl is all that is left
  } else if (s.vel.lengthSq() < 0.04) {
    // drifting with nothing to push against and truly stalled in the void: a small flail toward the nearest wall
    s.driftT += 0.3; if (s.driftT > 6) { s.driftT = 0; _v.copy(s.pos).normalize(); s.vel.addScaledVector(_v, 1.2); }
  } else s.driftT = 0;
}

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

/* ---- human-commanded toons: orders ---- */
export const ORDER_NAMES = { follow: 'Follow me', hold: 'Hold that star', gate: 'Rush the gate', spread: 'Spread out', lock: 'Lock on me' };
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
    const o = army.orders[t]; o.kind = kind; o.t = W.time; o.by = by ? by.id : null;
    if (kind === 'hold') o.star = star && !star.minor ? star : nearestStar(star ? star.c : from); // a handhold is no place for a toon: the nearest real star
    if (kind === 'spread') o.stars = W.cover.slice().sort((a, b) => a.c.distanceTo(from) - b.c.distanceTo(from)).slice(0, 8);
    if (kind === 'gate') o.roles = null;
  }
  log(`${which === 'all' ? 'All toons' : 'Toon ' + (which + 1)}: ${ORDER_NAMES[kind].toLowerCase()}`, 'ours', army.side);
}

function toonGoal(s) {
  const a = s.army, o = a.orders[s.toon], members = a.toons[s.toon], egz = enemyGateZ(a.side), sg = Math.sign(egz);
  const by = o.by != null ? W.pilots[o.by] : null;
  const leader = by && by.connected ? by.soldier : a.lead;
  const lead = leader && leader !== s && !leader.full ? leader : null;
  switch (o.kind) {
    case 'follow': {
      if (!lead) break;
      // ring around the leader, in the leader's frame
      const ang = (s.idx / 8) * Math.PI * 2; const off = V3(Math.cos(ang) * 4.6, Math.sin(ang) * 4.6, 2.5 + (s.idx % 3) * 1.2);
      off.applyQuaternion(lead.q); s.tucked = true; return { goal: lead.pos.clone().add(off), arrive: 3.5 };
    }
    case 'lock': {
      // fly to the leader and grip on: the block gathers them when they are close (formation.js)
      if (!lead) break; s.tucked = true; const ang = (s.idx / 8) * Math.PI * 2; return { goal: lead.pos.clone().add(V3(Math.cos(ang) * 2.4, Math.sin(ang) * 2.4, 0)), arrive: 3 };
    }
    case 'gate': {
      // four able soldiers take the corners (inside the gate's throat, helmets on the corner), the rest go through
      if (!o.roles) o.roles = new Map();
      for (const [id] of [...o.roles]) { const m = members.find(x => x.id === id); if (!m || m.full || m.fr.legs || m.pilot != null) o.roles.delete(id); }
      if (o.roles.size < 4) { const taken = new Set(o.roles.values()); for (const m of members) { if (o.roles.size >= 4) break; if (m.full || m.fr.legs || m.pilot != null || o.roles.has(m.id)) continue; for (let ci = 0; ci < 4; ci++) if (!taken.has(ci)) { o.roles.set(m.id, ci); taken.add(ci); break; } } }
      const ci = o.roles.get(s.id);
      s.tucked = true;
      if (ci !== undefined) { const [cx, cy] = CORNERS[ci]; return { goal: V3(cx - Math.sign(cx) * R, cy - Math.sign(cy) * R, egz + sg * R), arrive: 1.0 }; }
      // through-runners: stage beside the gate on the far wall, then go through when the corners light up
      if (W.gates[a.side].armed) return { goal: V3(0, 0, egz + sg * (CORRIDOR - 1.5)), arrive: 1.0 };
      const k = s.idx; return { goal: V3((k % 2 ? 1 : -1) * (GATE_HALF + 1.8 + (k % 3) * 1.2), ((k >> 1) % 2 ? 1 : -1) * (GATE_HALF + 1.8), egz - sg * (R + 0.02)), arrive: 1.8 };
    }
  }
  if (a.mopUp) return mopUpGoal(s);
  s.tucked = true;
  if (o.kind === 'spread' && o.stars && o.stars.length) return { goal: coverPointForStar(o.stars[(s.idx + s.toon) % o.stars.length], egz, s.idx * 2), arrive: 2.2 };
  return { goal: coverPointForStar(o.star || W.cover[0], egz, s.idx), arrive: 2.2 };
}

// mop-up: few enemies left and nothing frozen for a while. Toons go hunting from star to star toward the nearest drifter
function mopUpGoal(s) {
  const m = s.army.mopUp; s.tucked = true;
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

/* ---- an AI army's assault block: a toon gathers on a soldier holding a star, links up, and goes for the enemy as one body. A line army
   does this first because it can: nobody in a block can take cover. It comes apart on whatever it hits, and the toon may try again later ---- */
const ASSAULT = { from: 4, gather: 9, again: 45, least: 4 };
// the line to the aim that a whole block can fly furthest down: straight at it, or a little to either side
function clearLine(lead, aim, out) {
  _wd.subVectors(aim, lead.pos).normalize(); _wp.set(_wd.z, 0, -_wd.x).normalize(); _v2.crossVectors(_wd, _wp); let best = -1;
  for (let i = 0; i < 9; i++) { const a = i === 0 ? 0 : (i - 1) / 8 * Math.PI * 2 + 0.4, k = i === 0 ? 0 : 0.2 + (i % 2) * 0.2; _e.copy(_wd).addScaledVector(_wp, Math.cos(a) * k).addScaledVector(_v2, Math.sin(a) * k).normalize();
    const t = sweepEnv(lead.pos, _e, 3) * (1 - k * 0.5); if (t > best) { best = t; out.copy(_e); } }
  return out;
}
function assaultStep(a, c) {
  const T = c.toons[1], toon = a.toons[1]; if (!T || !toon.length) return;
  const able = toon.filter(m => isActive(m) && !m.fr.legs);
  if (T.assault) {
    const lead = T.assault.lead, b = blockOf(lead);
    if (!isActive(lead) || (T.assault.flown && !b)) { T.assault = null; T.nextAssault = W.time + ASSAULT.again; for (const m of toon) m.ai.lockLead = null; return; }
    if (T.assault.flown) return;
    for (const m of able) if (m !== lead && !m.block && m.pos.distanceToSquared(lead.pos) < 81) join(lead, m, true);
    const ready = b && b.members.length >= ASSAULT.least && (b.members.length >= able.length - 1 || W.time - T.assault.t > ASSAULT.gather);
    if (ready && lead.grab && lead.contact) { const aim = W.time - c.intelT < 8 ? c.intel : V3(0, 0, enemyGateZ(a.side)); clearLine(lead, aim, _v); launch(b, _v, 11); T.assault.flown = true; for (const m of toon) m.ai.lockLead = null; }
    else if (W.time - T.assault.t > ASSAULT.gather * 2) { T.assault = null; T.nextAssault = W.time + ASSAULT.again; for (const m of toon) m.ai.lockLead = null; }
    return;
  }
  if (W.time < (T.nextAssault ?? ASSAULT.from) || able.length < ASSAULT.least + 1) return;
  const holding = able.filter(m => m.grab && m.contact && !m.hold && !m.heldBy), lead = holding[Math.floor(holding.length / 2)]; if (!lead) return; // from the middle of the toon, so they have the least far to come
  T.assault = { lead, t: W.time, flown: false }; _v.set(0, 0, enemyGateZ(a.side)).sub(lead.pos).normalize(); lead.aim.copy(_v);
  for (const m of toon) { m.ai.lockLead = m === lead ? null : lead; if (m !== lead) m.pushCd = 0; } lead.ai.lockHold = W.time + ASSAULT.gather * 2;
  log(`${a.name} is forming a block`, 'enemy');
}

/* ---- AI commander ---- */
export function commanderStep(a, dt) {
  const c = a.cmd; c.t += dt; if (c.t < 2.0) return; c.t = 0;
  if (a.doctrine === 'line' && !W.arena && W.arms !== 'blades') assaultStep(a, c);
  const ownZ = GATE_Z[a.side], foeZ = enemyGateZ(a.side), f = Math.sign(foeZ); // f: the direction this army attacks along z
  const ownGate = V3(0, 0, ownZ);
  // intel: opposing soldiers any of its soldiers has seen in the last 4 s
  const foes = enemyList(a);
  let n = 0; _v.set(0, 0, 0);
  for (const e of foes) if (!e.full && W.time - e.lastSeen < 4) { n++; _v.add(e.pos); }
  if (n) { c.intel.copy(_v.divideScalar(n)); c.intelN = n; c.intelT = W.time; }
  const stale = W.time - c.intelT > 8;
  const hunting = W.time > (a.preset === 'setup' ? TUNE.setupHuntAfter : TUNE.huntAfter) && (W.time - c.intelT > 15 || W.time - W.lastFreezeT > 20); // nothing seen or nothing hit for a while: everyone goes looking
  const nearGate = foes.some(e => !e.full && W.time - e.lastSeen < 3 && e.pos.distanceTo(ownGate) < 45); // a rush in progress: guards do not chase a feint
  const tc = c.toons;
  for (let t = 0; t < 5; t++) {
    const toon = a.toons[t]; if (!toon.length) continue; const T = tc[t];
    const role = hunting && toon[0].ai.role !== 'guard' ? 'advance' : toon[0].ai.role; // set at spawn: 'guard' | 'advance' | 'hold'
    // a toon only leaves its star once most of it has actually landed there and held for a few seconds
    const active = toon.filter(m => isActive(m) && !m.fr.legs); const holding = toon.filter(m => m.grab && m.contact && T.star && m.contact.star === T.star).length;
    const settled = T.star && holding >= Math.max(1, Math.ceil(active.length * 0.4)); if (settled && !T.settledT) T.settledT = W.time; if (!settled) T.settledT = 0;
    const mayAdvance = !T.star || T.straight || (T.settledT && W.time - T.settledT > 4) || W.time - (T.assignedT || 0) > 30 || active.length === 0;
    let starTarget = T.star;
    if (role === 'guard') {
      // guards leave the gate when a big threat is seen far away and nothing is near the gate
      if (nearGate) c.guardsOut = false;
      else if (!stale && c.intelN >= 5 && c.intel.distanceTo(ownGate) > 45 && c.intel.distanceTo(ownGate) < 85 && W.time > 20) { if (!c.guardsOut) { c.guardsOut = true; if (W.time - c.guardsLogT > 20) { log(`${a.name} guards leave their gate`, 'enemy'); c.guardsLogT = W.time; } } }
      starTarget = c.guardsOut ? nearestStar(c.intel, st => Math.abs(st.c.z - c.intel.z) < 40) : nearestStar(V3(0, 0, ownZ + f * 14));
    } else if (role === 'advance') {
      if (mayAdvance) {
        // hop from star to star toward where the enemy was last seen, or toward their gate
        const aim = stale ? V3(0, 0, foeZ) : c.intel;
        const cur = T.star;
        const candidates = W.cover.filter(st => st !== cur && ((cur ? (st.c.z - cur.c.z) * f > 6 : true) || st.c.distanceTo(aim) < 30)).sort((x, y) => x.c.distanceTo(aim) - y.c.distanceTo(aim));
        starTarget = candidates[t % Math.min(3, Math.max(candidates.length, 1))] || nearestStar(aim); // toons spread over the three nearest stars
        if (a.doctrine === 'line' && stale) { // a line army crosses to a mid-room star, then pushes straight at the enemy gate
          const mid = W.cover.filter(st => st.c.z * f > -25 && st.c.z * f < 30).sort((x, y) => x.c.z * f - y.c.z * f);
          starTarget = (cur && cur.c.z * f > -25) ? null : (mid[t % Math.max(mid.length, 1)] || null);
        }
      }
    } else { // hold: stays on its star but shifts toward sightings when they are close
      const cur = T.star || toon[0].ai.star || nearestStar(toon[0].pos);
      starTarget = (a.preset !== 'setup' && !stale && c.intel.distanceTo(cur.c) < 35 && mayAdvance) ? nearestStar(c.intel, st => st.c.distanceTo(c.intel) > 6) : cur;
    }
    if (starTarget !== T.star) { T.star = starTarget; T.assignedT = W.time; T.settledT = 0; }
    T.straight = !starTarget;
    for (const s of toon) s.ai.star = starTarget;
  }
}

function aiArmyGoal(s) {
  if (s.ai.lockLead) return { goal: s.ai.lockLead.pos.clone(), arrive: 3 }; // gathering on the block's leader
  if ((s.ai.lockHold || 0) > W.time) return { goal: s.pos.clone(), arrive: 99 }; // and the leader stays put for them
  const st = s.ai.star, foeZ = enemyGateZ(s.army.side), f = Math.sign(foeZ);
  if (st) { s.tucked = false; return { goal: coverPointForStar(st, foeZ, s.idx), arrive: 2.2 }; }
  // no star assigned: drive straight toward the enemy gate wall in a line, which is what a conventional army does
  const k = s.idx; return { goal: V3((k % 4 - 1.5) * 3 + s.toon * 2, ((k >> 2) - 0.5) * 3 + (s.toon - 2) * 4, foeZ - f * (R + 0.5)), arrive: 3 };
}

/* ---- arena bots and the Drift ---- */
// the point on an octahedron's surface along direction (x, y, z) from its centre, a body's radius off the face
export function onOcta(st, x, y, z) { const k = st.s / (Math.abs(x) + Math.abs(y) + Math.abs(z)) + (R + 0.05) * Math.sqrt(3) / (Math.abs(x) + Math.abs(y) + Math.abs(z)); return V3(st.c.x + x * k, st.c.y + y * k, st.c.z + z * k); }
const _e = V3(), _a = V3();
// close enough to cut: cut. A blade in hand and a target at throwing range: sometimes, throw it, leading the target
function bladeWork(s, t) {
  _e.copy(s.pos).addScaledVector(s.up, EYE); const d = t.pos.distanceTo(_e);
  // a bot draws when it is close, and goes back to the gun when the fight opens up again
  if (!s.zombie && s.blade && carries(W, 'gun')) { if (d < R + BLADE.reach + 0.5) draw(s, 'blade'); else if (d > R + BLADE.reach + 2) draw(s, 'gun'); }
  if (d < R + BLADE.reach - 0.2 && s.slashCd <= 0 && (s.blade || s.zombie)) { slash(s, _a.subVectors(t.pos, _e).normalize()); return true; }
  if (s.blade && !s.zombie && d > 6 && d < 22 && rand() < (W.arena ? 0.05 : 0.006) && los(_e, t.pos)) {
    _a.copy(t.pos).addScaledVector(t.vel, d / BLADE.speed).sub(_e).normalize(); throwBlade(s, _a); s.ai.cd = Math.max(s.ai.cd, 0.6); return true;
  }
  return false;
}
// the Drift smells the living: the nearest survivor anywhere in the room, no line of sight needed
function nearestFoe(s, maxD = Infinity) {
  let best = null, bd = maxD * maxD; for (const e of enemyList(s.army)) { if (!isActive(e)) continue; const d2 = e.pos.distanceToSquared(s.pos); if (d2 < bd) { bd = d2; best = e; } }
  return best;
}
export function arenaGoal(s) {
  if (s.zombie) { const t = s.ai.target; return t ? { goal: _v.copy(t.pos).addScaledVector(t.vel, 0.5).clone(), arrive: 0.3 } : { goal: V3(0, 0, 0), arrive: 6 }; }
  if (W.arena === 'ctf') return ctfGoal(s);
  if (W.arena === 'survival') return survivorGoal(s);
  return huntGoal(s);
}
function huntGoal(s) {
  const t = s.ai.target; s.tucked = true;
  if (t && s.contact) {
    const d = t.pos.distanceTo(s.pos);
    // sometimes a bot with its blade charges a close target instead of trading shots
    if (W.time > (s.ai.rushT || 0) + 5 && d < 50) { if (rand() < 0.7) s.ai.rushT = W.time; else s.ai.rushT = W.time - 4; }
    if (W.time - (s.ai.rushT || -9) < 5 && d < 55) return { goal: t.pos.clone().addScaledVector(t.vel, d / 7), arrive: 0.3 };
    if (d < 22) return { goal: s.pos.clone(), arrive: 99 }; // in a firefight: hold on and shoot
  }
  if (!s.ai.hunt || W.time > s.ai.huntT || s.pos.distanceTo(s.ai.hunt) < 2.6) {
    const e = nearestFoe(s); if (!e) return null;
    const st = nearestStar(_v.lerpVectors(s.pos, e.pos, 0.6), x => x !== (s.contact && s.contact.star));
    s.ai.hunt = st ? coverPointForStar(st, e.pos.z, s.idx) : e.pos.clone(); s.ai.huntT = W.time + 5 + rand(3);
  }
  return { goal: s.ai.hunt, arrive: 2.4 };
}
function ctfGoal(s) {
  const side = s.army.side, mine = W.flags[side], theirs = W.flags[1 - side]; s.tucked = true;
  if (theirs.carrier === s) return { goal: mine.home, arrive: 0.3 };
  const defender = s.idx % 3 === 2;
  if (mine.state === 'carried' && (defender || mine.carrier.pos.distanceTo(s.pos) < 30)) { const c = mine.carrier; return { goal: c.pos.clone().addScaledVector(c.vel, 0.6), arrive: 0.3 }; }
  if (mine.state === 'loose' && (defender || mine.pos.distanceTo(s.pos) < 40)) return { goal: mine.pos.clone(), arrive: 0.2 };
  if (!defender) {
    if (theirs.state === 'carried') { const c = theirs.carrier, k = s.idx; return { goal: c.pos.clone().add(V3((k % 2 ? 1 : -1) * 4, (k % 3 - 1) * 4, 0)), arrive: 3 }; } // escort
    if (s.ai.target && s.contact && s.ai.target.pos.distanceTo(s.pos) < 20 && rand() < 0.5) return { goal: s.pos.clone(), arrive: 99 };
    return { goal: theirs.pos.clone(), arrive: 0.2 };
  }
  const st = nearestStar(_v.copy(mine.home).setZ(mine.home.z * 0.7)) || W.cover[0];
  return { goal: coverPointForStar(st, enemyGateZ(side), s.idx), arrive: 2.2 };
}
// the six faces of the fort, a slot each; a frozen teammate close by and no Drifter on top of them: go thaw them
function fortPoint(st, i) {
  if (st.s) { const a = i * 2.399963, y = 1 - 2 * ((i % 8) + 0.5) / 8; return onOcta(st, Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y)); } // a point on the fort, round it by the golden angle
  const face = (i + 1) % 6, axis = face >> 1, sg = face % 2 ? 1 : -1, p = st.c.clone();
  p.setComponent(axis, st.c.getComponent(axis) + sg * (st.h.getComponent(axis) + R + 0.05)); return p;
}
function survivorGoal(s) {
  s.tucked = true;
  let mate = null, md = 35 * 35; for (const m of s.army.soldiers) if (m !== s && m.outT != null) { const d2 = m.pos.distanceToSquared(s.pos); if (d2 < md) { md = d2; mate = m; } }
  if (mate) { const z = nearestFoe(mate, 10); if (!z) return { goal: mate.pos.clone(), arrive: 1.6 }; }
  return { goal: fortPoint(W.stars[0], s.idx), arrive: 2.2 };
}

/* hands on: a bot in reach of an enemy may clinch it, one fighting near a frozen body may take it for a shield, and one
   in somebody's grip fights its way out. Clinches are short and have a cooldown, so a fight cannot turn into a tumbling heap */
function handToHand(s) {
  if (s.heldBy) { const by = s.heldBy; if (W.time - by.holdS.t > 1.2 && rand() < 0.4) { const d = _v.subVectors(s.pos, by.pos).normalize().clone(); releaseBody(by); pushOffBody(s, by, d, AI_PUSH); } return true; }
  if (s.fr.arms || s.carry || s.block) return false;
  const t = s.ai.target;
  if (s.hold) { if (t) { s.aim.subVectors(t.pos, s.pos).normalize(); } if (!t || (s.hold.full && W.time - s.holdS.t > 8)) releaseBody(s); return false; }
  if (W.time < (s.ai.clinchT || 0)) return false;
  if (t && isActive(t) && !t.heldBy && !t.hold && t.pos.distanceTo(s.pos) < BODY_REACH && rand() < (W.arena ? 0.5 : 0.3)) { s.aim.subVectors(t.pos, s.pos).normalize(); grabBody(s, t); s.ai.clinchT = W.time + (W.arena ? 6 : 10); return false; }
  if (t && t.pos.distanceTo(s.pos) < 40) for (const o of W.soldiers) if (o.full && !o.dormant && !o.heldBy && o !== s && o.pos.distanceTo(s.pos) < BODY_REACH) { s.aim.subVectors(t.pos, s.pos).normalize(); grabBody(s, o); s.ai.clinchT = W.time + 3; break; }
  return false;
}
// blades only: there is nothing to do but close, and the unarmed go for the nearest blade first
function meleeGoal(s) {
  s.tucked = true;
  if (!s.blade) { let best = null, bd = Infinity; for (const b of W.blades) { if (b.state === 'fly') continue; const d = b.pos.distanceToSquared(s.pos); if (d < bd) { bd = d; best = b; } } if (best) return { goal: best.pos.clone(), arrive: 0.5 }; }
  const t = nearestFoe(s); if (!t) return null; const d = t.pos.distanceTo(s.pos);
  return { goal: t.pos.clone().addScaledVector(t.vel, d / 9), arrive: 0.3 };
}

export function soldierThink(s, dt) {
  if (s.full || s.pilot != null || s.army.inert) return;
  s.ai.cd -= dt;
  // thinking is too slow for this: a bot flying at someone reaches out the moment they are in reach
  if (W.arena && !s.hold && !s.heldBy && !s.fr.arms && !s.carry && !s.zombie && W.time - (s.ai.rushT ?? -9) < 4 && W.time >= (s.ai.clinchT || 0)) {
    const t = s.ai.target; if (t && isActive(t) && !t.heldBy && !t.hold && t.pos.distanceToSquared(s.pos) < BODY_REACH * BODY_REACH) { s.aim.subVectors(t.pos, s.pos).normalize(); grabBody(s, t); s.ai.clinchT = W.time + 6; }
  }
  s.ai.think -= dt; if (s.ai.think > 0) return; s.ai.think = 0.28 + rand(0.14);
  if (s.zombie) {
    // no gun: find the nearest of the living and go for it, claws first
    const t = s.ai.target && isActive(s.ai.target) && W.time < (s.ai.retarget || 0) ? s.ai.target : nearestFoe(s); s.ai.target = t; s.ai.retarget = W.time + 2;
    if (t && !s.fr.arms) bladeWork(s, t);
    const g = arenaGoal(s); s.ai.goal = g.goal; s.ai.arrive = g.arrive; seek(s, g.goal, g.arrive); faceBody(s);
    return;
  }
  // weapon (a grapple is a struggle first: nobody gets a clean cut or shot in the first moment of one)
  const grappling = s.hold ? s.holdS : s.heldBy ? s.heldBy.holdS : null;
  if (!s.fr.arms && !(grappling && !(s.hold || s.heldBy).full && W.time - grappling.t < 1.5)) {
    const cur = s.ai.target;
    const keep = cur === s.ai.threat ? 120 : 65;
    const t = cur && !cur.full && cur.pos.distanceToSquared(s.pos) < keep * keep && los(s.pos, cur.pos) ? cur : acquireTarget(s);
    s.ai.target = t;
    if (t) {
      t.lastSeen = W.time;
      const urgent = s.army.commander === 'ai' && Math.abs(t.pos.z - GATE_Z[s.army.side]) < 12; // someone on our gate: fire as fast as aiming allows
      if (!bladeWork(s, t) && s.ai.cd <= 0 && s.hand === 'gun' && aiShoot(s, t))
        s.ai.cd = (W.arena ? (TUNE.arenaCd[0] + rand(TUNE.arenaCd[1])) * (W.sv ? 0.55 : 1) : s.army.side === 0 ? TUNE.ourCd[0] + rand(TUNE.ourCd[1]) : s.army.reaction * W.diff.enemyReact * (1.8 + rand(1.4))) * (urgent ? 0.45 : 1);
    }
  }
  if (handToHand(s) || s.block) { faceBody(s); return; }
  // movement
  const g = W.arms === 'blades' && W.arena !== 'ctf' ? meleeGoal(s) : W.arena ? arenaGoal(s) : s.army.commander === 'human' ? toonGoal(s) : aiArmyGoal(s);
  if (g) { s.ai.goal = g.goal; s.ai.arrive = g.arrive; seek(s, g.goal, g.arrive); } else s.ai.goal = null;
  faceBody(s);
}
