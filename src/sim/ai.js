// Soldier AI (targeting, movement through the star field), toon orders from a commander, and the
// enemy commander that assigns toon roles, chases what it sees and can be fooled.
import { GATE_Z, enemyGateZ, GATE_HALF, CORRIDOR, CORNERS, R, AI_PUSH, CRAWL, TUNE, V3, quatFromUpFwd } from './constants.js';
import { W, rand, log } from './ctx.js';
import { push, los, blockingStar, nearestStar } from './physics.js';
import { isActive, aiShoot } from './combat.js';

const _v = V3(), _v2 = V3(), _wp = V3(), _wd = V3();

export function enemyList(army) {
  let out = W.enemyCache.get(army.id);
  if (!out) { out = []; for (const a of W.armies) if (a.side !== army.side) out.push(...a.soldiers); W.enemyCache.set(army.id, out); }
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

function moveToward(s, goal, speed = AI_PUSH) {
  if (!s.contact || s.pushCd > 0) return false;
  const d = s.pos.distanceTo(goal); if (d < 0.01) return false;
  // stuck detection: pushing repeatedly without getting closer (a pocket between stars) -> break out somewhere clear
  if (s.ai.lastD !== undefined && d > s.ai.lastD - 0.5) s.ai.stuck = (s.ai.stuck || 0) + 1; else s.ai.stuck = 0;
  s.ai.lastD = d;
  if (s.ai.stuck >= 4) { s.ai.stuck = 0; s.ai.lastD = undefined; _v2.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); return push(s, _v2, AI_PUSH); }
  pathDir(s, goal, _v2);
  return push(s, _v2, Math.min(speed, 2.5 + d * 0.5));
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
  const spread = Math.max(star.h.x - R, 0.2), spreadY = Math.max(star.h.y - R, 0.2);
  const col = slotIdx % 4, row = Math.floor(slotIdx / 4);
  const x = star.c.x + ((col / 3) * 2 - 1) * spread, y = star.c.y + ((row % 2) * 2 - 1) * spreadY * 0.6;
  return V3(x, y, star.c.z + sign * (star.h.z + R + 0.05));
}

/* ---- human-commanded toons: orders ---- */
export const ORDER_NAMES = { follow: 'Follow me', hold: 'Hold that star', gate: 'Rush the gate', spread: 'Spread out' };
export function initOrders(army) {
  army.orders = [];
  const ownZ = GATE_Z[army.side];
  // opening posture: each toon takes a star on our half for cover, nearest our gate first
  const sorted = W.stars.filter(st => st.c.z * Math.sign(ownZ) > -10).sort((a, b) => Math.abs(a.c.z - ownZ) - Math.abs(b.c.z - ownZ));
  for (let t = 0; t < 5; t++) army.orders.push({ kind: 'hold', star: sorted[t % Math.max(sorted.length, 1)] || W.stars[0], stars: null, roles: null, t: 0 });
}
// `which` is a toon index or 'all'; `star` is the aimed star (for hold) or null; `by` the pilot giving it.
// "Follow me" follows whoever gave the order, so two players on one army can each lead their own toons
export function giveOrder(army, which, kind, star, by = null) {
  const lead = by ? by.soldier : army.lead;
  const from = lead ? lead.pos : V3(0, 0, GATE_Z[army.side]);
  const toons = which === 'all' ? [0, 1, 2, 3, 4] : [which];
  for (const t of toons) {
    const o = army.orders[t]; o.kind = kind; o.t = W.time; o.by = by ? by.id : null;
    if (kind === 'hold') o.star = star || nearestStar(from);
    if (kind === 'spread') o.stars = W.stars.slice().sort((a, b) => a.c.distanceTo(from) - b.c.distanceTo(from)).slice(0, 8);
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
  return { goal: coverPointForStar(o.star || W.stars[0], egz, s.idx), arrive: 2.2 };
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

/* ---- AI commander ---- */
export function commanderStep(a, dt) {
  const c = a.cmd; c.t += dt; if (c.t < 2.0) return; c.t = 0;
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
        const candidates = W.stars.filter(st => st !== cur && ((cur ? (st.c.z - cur.c.z) * f > 6 : true) || st.c.distanceTo(aim) < 30)).sort((x, y) => x.c.distanceTo(aim) - y.c.distanceTo(aim));
        starTarget = candidates[t % Math.min(3, Math.max(candidates.length, 1))] || nearestStar(aim); // toons spread over the three nearest stars
        if (a.doctrine === 'line' && stale) { // a line army crosses to a mid-room star, then pushes straight at the enemy gate
          const mid = W.stars.filter(st => st.c.z * f > -25 && st.c.z * f < 30).sort((x, y) => x.c.z * f - y.c.z * f);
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
  const st = s.ai.star, foeZ = enemyGateZ(s.army.side), f = Math.sign(foeZ);
  if (st) { s.tucked = false; return { goal: coverPointForStar(st, foeZ, s.idx), arrive: 2.2 }; }
  // no star assigned: drive straight toward the enemy gate wall in a line, which is what a conventional army does
  const k = s.idx; return { goal: V3((k % 4 - 1.5) * 3 + s.toon * 2, ((k >> 2) - 0.5) * 3 + (s.toon - 2) * 4, foeZ - f * (R + 0.5)), arrive: 3 };
}

export function soldierThink(s, dt) {
  if (s.full || s.pilot != null || s.army.inert) return;
  s.ai.cd -= dt;
  s.ai.think -= dt; if (s.ai.think > 0) return; s.ai.think = 0.28 + rand(0.14);
  // weapon
  if (!s.fr.arms) {
    const cur = s.ai.target;
    const keep = cur === s.ai.threat ? 120 : 65;
    const t = cur && !cur.full && cur.pos.distanceToSquared(s.pos) < keep * keep && los(s.pos, cur.pos) ? cur : acquireTarget(s);
    s.ai.target = t;
    if (t) {
      t.lastSeen = W.time;
      const urgent = s.army.commander === 'ai' && Math.abs(t.pos.z - GATE_Z[s.army.side]) < 12; // someone on our gate: fire as fast as aiming allows
      if (s.ai.cd <= 0 && aiShoot(s, t)) s.ai.cd = (s.army.side === 0 ? TUNE.ourCd[0] + rand(TUNE.ourCd[1]) : s.army.reaction * W.diff.enemyReact * (1.8 + rand(1.4))) * (urgent ? 0.45 : 1);
    }
  }
  // movement
  const g = s.army.commander === 'human' ? toonGoal(s) : aiArmyGoal(s);
  if (g) { s.ai.goal = g.goal; s.ai.arrive = g.arrive; seek(s, g.goal, g.arrive); } else s.ai.goal = null;
  faceBody(s);
}
