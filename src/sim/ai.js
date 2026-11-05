// Soldier AI (targeting, movement through the star field), toon orders from a commander, and the
// enemy commander that assigns toon roles, chases what it sees and can be fooled.
import { H, GATE_Z, enemyGateZ, GATE_HALF, CORRIDOR, CORNERS, R, EYE, AI_PUSH, AI_COIL, PUSH_MIN, PUSH_MAX, KICK_POWER, CRAWL, TRIM, TUNE, BLADE, ABSORB, SWING, HOLD, V3, quatFromUpFwd } from './constants.js';
import { WAIST_GAPS } from './battles.js';
import { W, rand, log } from './ctx.js';
import { push, kickThrough, nearestSurface, pushDir, pushShare, los, blockingStar, nearestStar, grabBody, releaseBody, pushOffBody, sweepEnv, BODY_REACH, CATCH_SPEED } from './physics.js';
import { isActive, aiShoot } from './combat.js';
import { slash, throwBlade, armedBody } from './blade.js';
import { draw, carries } from './weapons.js';
import { join, launch, blockOf, dissolve } from './formation.js';

const _v = V3(), _v2 = V3(), _wp = V3(), _wd = V3(), _k = V3(), _kd = V3(), _kn = V3();
const LOOT_SEEK = 14, LOOT_SEEK_DRILL = 5; // how far a bot with no blade will go out of its way for a frozen body's; in a drill it has orders to keep
// the room against the 120 m one these ranges were tuned in. A gun does not reach further in a bigger room: what scales is how far a commander and its toons look and travel
const roomK = () => H / 60;

export function enemyList(army) {
  let out = W.enemyCache.get(army.id);
  if (!out) { out = []; for (const a of W.armies) if (a.side !== army.side) out.push(...a.soldiers.filter(s => !s.orb)); W.enemyCache.set(army.id, out); }
  return out;
}

function acquireTarget(s) {
  // someone shooting at this toon from beyond the usual range gets an answer, as long as they can be seen
  const th = s.ai.threat;
  if (th && isActive(th) && W.time - s.ai.threatT < 8 && th.pos.distanceToSquared(s.pos) < (120 * roomK()) ** 2 && los(s.pos, th.pos)) return th;
  const list = enemyList(s.army); let best = null; const cands = [];
  // an AI army defends its own gate before anything else: an enemy on it is the one to shoot
  if (s.army.commander === 'ai') { const gz = GATE_Z[s.army.side]; for (const e of list) if (isActive(e) && Math.abs(e.pos.z - gz) < 12 && Math.abs(e.pos.x) < 14 && Math.abs(e.pos.y) < 14 && e.pos.distanceToSquared(s.pos) < (80 * roomK()) ** 2 && los(s.pos, e.pos)) return e; }
  // normal engagement range is 60 m; in the mop-up, when few enemies remain, they are hunted anywhere in the room
  let alive = 0; for (const e of list) if (isActive(e)) alive++;
  const maxD2 = alive <= 8 ? (200 * roomK()) ** 2 : 60 * 60;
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
  if (!s.contact || s.pushCd > 0 || s.ai.coil) return false;
  const d = s.pos.distanceTo(goal); if (d < 0.01) return false;
  // stuck detection: pushing repeatedly without getting closer (a pocket between stars) -> break out somewhere clear
  if (s.ai.lastD !== undefined && d > s.ai.lastD - 0.5) s.ai.stuck = (s.ai.stuck || 0) + 1; else s.ai.stuck = 0;
  s.ai.lastD = d;
  if (s.ai.stuck >= 4) { s.ai.stuck = 0; s.ai.lastD = undefined; _v2.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); return coil(s, _v2, AI_PUSH); }
  pathDir(s, goal, _v2);
  speed = s.zombie ? speed : Math.min(speed, 2.5 + d * 0.5); // the Drift does not slow down to arrive
  if (flows(s) && (s.absorb || s.swing || s.vel.lengthSq() > 1)) { if (flowKick(s, _v2, speed)) return true; if (s.absorb || s.swing) return false; } // no kick gets there from here: land first, then a clean push
  s.ai.chain = 0; // a push from rest starts a new string of flights
  return coil(s, _v2, speed);
}
// a bot's legs bend before they drive, the way a player's do on a charge: the push goes when the coil is done, if there is still footing to push off
function coil(s, dir, speed, go = null) { s.ai.coil = { dir: dir.clone(), speed, go, t: 0 }; s.crawl = null; return true; }
function coilStep(s, dt) {
  const c = s.ai.coil; c.t += dt; s.charge = Math.min(1, c.t / AI_COIL);
  if (s.full || s.fr.legs || !s.contact || s.heldBy || !!s.block !== !!c.go) { s.ai.coil = null; s.charge = 0; return; }
  if (c.t < AI_COIL) return;
  s.ai.coil = null; s.charge = 0; if (c.go) c.go(c.dir, c.speed); else push(s, c.dir, c.speed);
}

/* ---- a bot's flight, the way a pilot flies: it does not stop on what is not its goal. A landing short of the goal is kicked through, a star going by is
   reached for and swung round until the run points the right way. A string of them ends in a real landing, so nobody flies forever ---- */
const FLOW = { chain: 4, far: 7, near: 2.5, react: 0.08, top: 13, gain: 0.6, onLine: 0.92, whip: 0.94, swingFor: 0.8, bodyGain: 0.12, kickLine: 0.85, handOff: 0.25 };
const KICK_LEGS = PUSH_MIN + (PUSH_MAX - PUSH_MIN) * KICK_POWER;
// not the Drift, not a body gathering on a block or in one, nor anyone with their hands full of another
const flows = s => !s.zombie && !s.block && !s.ai.lockLead && (s.ai.lockHold || 0) <= W.time && !s.hold && !s.heldBy && !s.fr.legs;
const canChain = s => (s.ai.chain || 0) < FLOW.chain;
// a kick aimed so that what is left of the old flight and the legs add up to a line along dir. The same legs as a pilot's kick, and no more
function flowKick(s, dir, speed) {
  const a = s.absorb; _kn.copy(a ? a.n : s.contact.n); _k.copy(a ? a.vin : s.vel); const vn = _k.dot(_kn); if (vn < 0) _k.addScaledVector(_kn, -2 * vn);
  _k.multiplyScalar(a ? ABSORB.keep * (1 - 0.5 * a.t / a.T) : ABSORB.keep); const kept = _k.length();
  _kd.copy(dir).multiplyScalar(Math.min(FLOW.top, Math.max(speed, kept + speed * FLOW.gain))).sub(_k);
  let legs = _kd.length(); if (legs < 0.5) _kd.copy(dir); else _kd.divideScalar(legs); legs = Math.min(KICK_LEGS, Math.max(legs, 0.5));
  // what is left of a head-on arrival comes back off the surface, and legs cannot push into it: not every line can be had
  _k.addScaledVector(pushDir(_kn, _kd, _wp), legs); if (_k.dot(dir) < FLOW.kickLine * _k.length()) return false;
  s.ai.chain = (s.ai.chain || 0) + 1;
  return kickThrough(s, _kd, legs, _kn);
}
// in the fold: kick through unless this is where it was going. (A swing is watched every tick: swingStep)
function foldOrKick(s, goal, d, arrive) {
  if (s.swing) return;
  if (flows(s) && canChain(s) && s.pushCd <= 0 && d > Math.max(arrive, arrive < 1 ? FLOW.near : FLOW.far)) moveToward(s, goal);
}
// thinking is too slow for a hand on a star at speed: let go the moment the run points the right way
function swingStep(s) {
  const sw = s.swing, g = s.ai.goal; if (!sw.seen) { sw.seen = true; sw.best = -1; sw.close = Infinity; s.ai.chain = (s.ai.chain || 0) + 1; }
  if (!g || !flows(s) || s.pos.distanceTo(g) <= Math.max(s.ai.arrive || 0, FLOW.near)) { s.wantGrab = false; return; }
  const sp = s.vel.length(); if (sp < 1e-3) return;
  const c = pathDir(s, g, _kn).dot(s.vel) / sp, off = nearestSurface(s.pos, _wp, R).d; if (c > sw.best) sw.best = c; if (off < sw.close) sw.close = off;
  if (c > FLOW.whip) { s.wantGrab = false; return; }
  // the run has given all the turn it will, or the star is running out from under the hand: a kick for the rest of the way, if there is one to be had
  if ((sw.best > 0.5 && c < sw.best - 0.02) || W.time - sw.t > FLOW.swingFor || off > sw.close + FLOW.handOff) { s.wantGrab = false; if (c < FLOW.onLine && canChain(s) && s.pushCd <= 0) moveToward(s, g); }
}
// in the air: reach for what goes by if this line misses, and kick off a body in passing if that puts us on a better one
function flyOn(s, goal, d) {
  const sp = s.vel.length(), chain = canChain(s); s.wantGrab = false;
  if (!flows(s) || d <= FLOW.far || !(chain || sp < STALL)) return; // out of chain is no reason to stay adrift: the cap is on flying fast, not on getting going again
  pathDir(s, goal, _kn); const c = sp > 1e-3 ? _kn.dot(s.vel) / sp : -1;
  s.wantGrab = chain && !s.fr.arms && !rushing(s) && c < FLOW.onLine && sp > SWING.min && sp < SWING.max; // a rush steers on its jets
  if (s.pushCd <= 0 && c < FLOW.onLine) kickBody(s, sp, c);
}
// a bot flying at someone, or stalled far from where it is going, corrects the flight on the suit's trim jets, as a pilot would: the same budget, and only touching something refills it
const RUSH = { reach: 8, lead: 9, onLine: 0.995, reserve: 2 }, STALL = 4.5; // a rush leaves some in the tanks: it may end in a stall
const rushing = s => W.arena && !s.zombie && !!s.ai.target && W.time - (s.ai.rushT ?? -9) < RUSH.reach;
function botTrim(s, dt) {
  s.trimming = false; if (s.contact) { s.trim = TRIM.budget; s.ai.jet = false; return; }
  if (s.trim <= 0 || s.hold || s.heldBy || s.block) return;
  const t = s.ai.target; let sp = s.vel.length();
  if (rushing(s) && isActive(t)) {
    if (s.trim <= RUSH.reserve) return; sp = Math.max(sp, 4); _k.subVectors(t.pos, s.pos); const d = _k.length(); if (d < BODY_REACH) return;
    _k.addScaledVector(t.vel, d / sp).normalize(); if (_k.dot(s.vel) >= RUSH.onLine * sp) return;
    _k.multiplyScalar(sp);
  } else if (s.ai.jet && sp < STALL && (sp < 1.5 || s.ai.jetDir.dot(s.vel) >= 0)) _k.copy(s.ai.jetDir).multiplyScalar(STALL); // speeds up a slow flight; it does not spend the tanks braking one that went past
  else return;
  _k.sub(s.vel); const need = _k.length(); if (need < 1e-3) return;
  const dv = Math.min(s.trim, TRIM.acc * dt, need); s.vel.addScaledVector(_k, dv / need); s.trim -= dv; s.trimming = true;
}
function kickBody(s, sp, c) {
  let best = null, bd = BODY_REACH * BODY_REACH;
  for (const o of W.soldiers) {
    if (o === s || o.dormant || o.orb || o.block || o.hold || o.heldBy || o === s.ai.target && W.time - (s.ai.rushT ?? -9) < 5) continue;
    if (o.army.side === s.army.side && !o.full && !(o.grab && o.contact)) continue; // a free teammate is not a stepping stone: it would throw their flight off
    const d2 = o.pos.distanceToSquared(s.pos); if (d2 < bd && d2 > 1e-6) { bd = d2; best = o; }
  }
  if (!best) return false;
  const share = pushShare(s, best); _wd.copy(_kn); _k.subVectors(s.pos, best.pos).normalize(); pushDir(_k, _wd, _wp);
  _k.copy(s.vel).addScaledVector(_wp, AI_PUSH * share); const v = _k.length(), c2 = v > 1e-3 ? _k.dot(_kn) / v : -1;
  if (c2 < c + FLOW.bodyGain && !(sp < SWING.min && c2 > 0.3)) return false;
  s.wantGrab = false; s.ai.chain = (s.ai.chain || 0) + 1;
  return pushOffBody(s, best, _kn, AI_PUSH);
}

// how a soldier holds its body. A human-commanded army fights the enemy's-gate-is-down way, feet
// toward the enemy gate; AI armies stand "upright" toward the room's +Y, or feet toward us in cover
export function faceBody(s) {
  const a = s.army;
  if (a.commander === 'human') s.up.set(0, 0, -Math.sign(enemyGateZ(a.side)));
  // (the 120 m rooms are balanced on a cover army standing head first, where a frontal hit is a head hit)
  else { s.up.set(0, 1, 0); if (a.doctrine === 'cover') s.up.set(0, 0, (H > 60 ? -1 : 1) * Math.sign(enemyGateZ(a.side))); }
  const t = s.ai.target;
  if (t) _v.subVectors(t.pos, s.pos); else if (s.vel.lengthSq() > 0.5) _v.copy(s.vel); else _v.set(0, 0, Math.sign(enemyGateZ(a.side)));
  if (Math.abs(_v.dot(s.up)) / (_v.length() || 1) > 0.95) _v.set(1, 0, 0);
  s.fwd.copy(_v).normalize();
  quatFromUpFwd(s.q, s.up, s.fwd);
}

function seek(s, goal, arrive = 2.4) {
  if (!goal || s.ai.coil) return;
  const d = s.pos.distanceTo(goal);
  if (s.absorb || s.swing) return foldOrKick(s, goal, d, arrive);
  if (s.contact) {
    if (d <= arrive) { s.crawl = null; s.grab = true; return; }
    _v2.subVectors(goal, s.pos).divideScalar(d); const along = _v2.dot(s.contact.n);
    // flying past a surface: off this line, kick off it in passing; on it, leave it alone
    if (flows(s) && !s.grab && !s.crawl && s.vel.lengthSq() > CATCH_SPEED * CATCH_SPEED && d > (arrive < 1 ? FLOW.near : FLOW.far)) {
      if (_v2.dot(s.vel) / s.vel.length() >= FLOW.onLine) return;
      if (canChain(s)) { moveToward(s, goal); return; }
    }
    // a goal along the surface within reach: crawl to it hand over hand. Otherwise push off toward it (legs needed)
    if (d < 16 && along < 0.35) { s.crawl = _v2.clone().multiplyScalar(s.fr.legs ? CRAWL * 0.6 : CRAWL); s.grab = false; }
    else if (!s.fr.legs) { s.crawl = null; moveToward(s, goal); }
    else { s.crawl = _v2.clone().multiplyScalar(CRAWL * 0.6); s.grab = false; } // frozen legs: crawl is all that is left
    return;
  }
  flyOn(s, goal, d);
  s.ai.jet = !s.zombie && !s.ai.lockLead && d > FLOW.far; if (s.ai.jet) pathDir(s, goal, s.ai.jetDir || (s.ai.jetDir = V3()));
  if (s.vel.lengthSq() < 0.04) {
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

/* ---- an AI army's assault block: part of a toon gathers on a soldier holding a star, links up, and goes for the enemy as one body. A line army
   does this first because it can: nobody in a block can take cover. It comes apart on whatever it hits, and the commander may try again later.
   When, who, how many and at what are the commander's call: on a clock it keeps to itself, or at once when the enemy bunches up or a toon is losing its star ---- */
const ASSAULT = { from: [3, 18], gather: 9, again: [24, 60], react: [14, 30], least: 4, speed: [9.5, 13], bunched: 14, bunchN: 6, reach: 90, losing: 12, call: 32 };
const between = ([lo, hi]) => lo + rand(hi - lo);
// who could lead a block in this toon, and who can answer: the holder with the most toonmates on a surface in call (one already in flight is gone), if that is enough for a block
function assaultCrew(toon) {
  const able = toon.filter(m => isActive(m) && !m.fr.legs); let lead = null, crew = null;
  for (const m of able) { if (!m.grab || !m.contact || m.hold || m.heldBy) continue; const near = able.filter(o => o.contact && o.pos.distanceToSquared(m.pos) < ASSAULT.call * ASSAULT.call); if (!crew || near.length > crew.length) { lead = m; crew = near; } }
  return crew && crew.length > ASSAULT.least ? { lead, crew } : null;
}
// the line to the aim that a whole block can fly furthest down: straight at it, or a little to either side
function clearLine(lead, aim, out) {
  _wd.subVectors(aim, lead.pos).normalize(); _wp.set(_wd.z, 0, -_wd.x).normalize(); _v2.crossVectors(_wd, _wp); let best = -1;
  for (let i = 0; i < 9; i++) { const a = i === 0 ? 0 : (i - 1) / 8 * Math.PI * 2 + 0.4, k = i === 0 ? 0 : 0.2 + (i % 2) * 0.2; _e.copy(_wd).addScaledVector(_wp, Math.cos(a) * k).addScaledVector(_v2, Math.sin(a) * k).normalize();
    const t = sweepEnv(lead.pos, _e, 3) * (1 - k * 0.5); if (t > best) { best = t; out.copy(_e); } }
  return out;
}
const seenFoes = (a, within = 4) => enemyList(a).filter(e => !e.full && W.time - e.lastSeen < within);
// what the block flies at, worked out at the moment it goes: the enemy as last seen, the one furthest from help, a flank of them, whoever is on the star, or their gate
function assaultAim(a, c, A) {
  const seen = seenFoes(a), gate = V3(0, 0, enemyGateZ(a.side)); let aim = gate;
  if (A.at === 'star' && A.star) { let best = null, bd = Infinity; for (const e of seen) { const d = e.pos.distanceTo(A.star.c); if (d < bd) { bd = d; best = e; } } aim = best ? best.pos.clone() : A.star.c.clone(); }
  else if (seen.length && A.at !== 'gate') {
    const mid = V3(); for (const e of seen) mid.add(e.pos); mid.divideScalar(seen.length);
    if (A.at === 'loner') { let far = -1; for (const e of seen) { const d = e.pos.distanceTo(mid); if (d > far) { far = d; aim = e.pos.clone(); } } }
    else if (A.at === 'flank') aim = mid.clone().add(_v.set(mid.z - A.lead.pos.z, 0, A.lead.pos.x - mid.x).normalize().multiplyScalar(A.side * 16));
    else aim = mid;
  }
  return viaGap(A.lead.pos, aim, A.toon, a) ?? aim;
}
function endAssault(a, c) { const A = c.assault, b = blockOf(A.lead); if (b && !A.flown) dissolve(b); for (const m of a.toons[A.toon]) m.ai.lockLead = null; A.lead.ai.lockHold = 0; c.assault = null; c.nextAssault = W.time + between(ASSAULT.again); }
// the moment, if this is one: { toon, at, star }. Reacting needs nothing but the situation; the clock only says when to try unprompted
function assaultMoment(a, c, eligible) {
  if (W.time >= (c.nextReact ?? 0)) {
    const seen = seenFoes(a);
    // a toon on a star with more of them on it than it has left: everyone near comes off it together
    for (const t of eligible) { const st = c.toons[t].star; if (!st) continue; const near = seen.filter(e => e.pos.distanceTo(st.c) < st.s + ASSAULT.losing).length; if (near >= 2 && near >= a.toons[t].filter(isActive).length * 0.5) return { toon: t, at: 'star', star: st }; }
    if (seen.length >= ASSAULT.bunchN) {
      const mid = V3(); for (const e of seen) mid.add(e.pos); mid.divideScalar(seen.length); let spread = 0; for (const e of seen) spread += e.pos.distanceTo(mid); spread /= seen.length;
      if (spread < ASSAULT.bunched) { const near = eligible.filter(t => a.toons[t].some(m => m.pos.distanceTo(mid) < ASSAULT.reach)); if (near.length) return { toon: near[Math.floor(rand(near.length))], at: 'mass' }; }
    }
  }
  if (W.time < c.nextAssault) return null;
  const r = rand(), fresh = W.time - c.intelT < 8;
  return { toon: eligible[Math.floor(rand(eligible.length))], at: !fresh ? 'gate' : r < 0.4 ? 'mass' : r < 0.65 ? 'flank' : r < 0.85 ? 'loner' : 'gate' };
}
function assaultStep(a, c) {
  if (a.doctrine !== 'line' && H === 60) return; // in a room a gun reaches across, a cover army stays in cover
  c.nextAssault ??= between(ASSAULT.from) * roomK() + (a.doctrine === 'line' ? 0 : TUNE.setupHuntBigRoom); // a cover army stays on its stars until it goes looking
  if (c.assault) {
    const A = c.assault, lead = A.lead, b = blockOf(lead), crew = a.toons[A.toon].filter(m => A.crew.has(m) && isActive(m) && !m.fr.legs);
    if (!isActive(lead) || (A.flown && !b)) return endAssault(a, c);
    if (A.flown) { if (lead.contact || b.vel.lengthSq() < 0.25) { dissolve(b); endAssault(a, c); } return; } // landed: it comes apart on arrival, however gently it arrived
    for (const m of crew) if (m !== lead && !m.block && m.pos.distanceToSquared(lead.pos) < 81) join(lead, m, true);
    const ready = b && b.members.length >= ASSAULT.least && (b.members.length >= crew.length - 1 || W.time - A.t > ASSAULT.gather);
    if (ready && lead.grab && lead.contact && !lead.ai.coil && !lead.fr.legs) { clearLine(lead, assaultAim(a, c, A), _v); coil(lead, _v, A.speed, (dir, speed) => { launch(b, dir, speed); A.flown = true; for (const m of a.toons[A.toon]) m.ai.lockLead = null; }); }
    else if (W.time - A.t > ASSAULT.gather * 2 || crew.length < ASSAULT.least + 1 || lead.fr.legs) endAssault(a, c); // nothing left to make a block of: call it off, and nobody stays linked to it
    return;
  }
  // who could: toons with enough legs left and someone holding on. A gate guard stays a gate guard
  const eligible = []; for (let t = 0; t < 5; t++) if (a.toons[t].length && a.toons[t][0].ai.role !== 'guard' && assaultCrew(a.toons[t])) eligible.push(t);
  if (!eligible.length) return;
  const M = assaultMoment(a, c, eligible); if (!M) return;
  // the crew: anything from the fewest that are worth linking to all that can hear the call, the closest first. The rest carry on with the toon's star
  const { lead, crew: near } = assaultCrew(a.toons[M.toon]), n = ASSAULT.least + 1 + Math.floor(rand(near.length - ASSAULT.least)), crew = new Set(near.sort((x, y) => x.pos.distanceToSquared(lead.pos) - y.pos.distanceToSquared(lead.pos)).slice(0, n));
  c.assault = { toon: M.toon, lead, crew, t: W.time, flown: false, at: M.at, star: M.star, speed: between(ASSAULT.speed), side: rand() < 0.5 ? -1 : 1 };
  if (M.at !== 'gate' || W.time >= c.nextAssault) c.nextReact = W.time + between(ASSAULT.react);
  lead.aim.copy(_v.copy(assaultAim(a, c, c.assault)).sub(lead.pos).normalize());
  for (const m of crew) { m.ai.lockLead = m === lead ? null : lead; if (m !== lead) m.pushCd = 0; } lead.ai.lockHold = W.time + ASSAULT.gather * 2;
  log(`${a.name} is forming a block`, 'enemy');
}

/* ---- the waist: The Deep's wall can only be flown through its gaps ---- */
// the point in the gap a body should push for when `goal` is on the far side of the wall from `from`, or null when the way is open. A commander's toon uses the gap it was given; anyone else the shortest way round
function viaGap(from, goal, toon, a) {
  if (W.map !== 'deep' || W.arena || from.z * goal.z >= 0) return null;
  const T = a && a.cmd && a.cmd.toons[toon];
  if (T && T.gap != null) return _wg.set(WAIST_GAPS[T.gap][0], WAIST_GAPS[T.gap][1], 0);
  let bd = Infinity; for (const [x, y] of WAIST_GAPS) { _wh.set(x, y, 0); const d = _wh.distanceTo(from) + _wh.distanceTo(goal); if (d < bd) { bd = d; _wg.copy(_wh); } }
  return _wg;
}
const _wg = V3(), _wh = V3();

/* ---- AI commander ---- */
export function commanderStep(a, dt) {
  const c = a.cmd; c.t += dt; if (c.t < 2.0) return; c.t = 0; const k = roomK();
  if (!W.arena && W.arms !== 'blades') assaultStep(a, c);
  if (W.map === 'deep' && c.gapPhase == null) { c.gapPhase = Math.floor(rand(WAIST_GAPS.length)); c.toons.forEach((T, t) => { T.gap = a.doctrine === 'cover' ? c.gapPhase : (t + c.gapPhase) % WAIST_GAPS.length; }); } // a line army comes through all of them; a cover army through the one it picked, in strength
  const ownZ = GATE_Z[a.side], foeZ = enemyGateZ(a.side), f = Math.sign(foeZ); // f: the direction this army attacks along z
  const ownGate = V3(0, 0, ownZ);
  // intel: opposing soldiers any of its soldiers has seen in the last 4 s
  const foes = enemyList(a);
  let n = 0; _v.set(0, 0, 0);
  for (const e of foes) if (!e.full && W.time - e.lastSeen < 4) { n++; _v.add(e.pos); }
  if (n) { c.intel.copy(_v.divideScalar(n)); c.intelN = n; c.intelT = W.time; }
  const stale = W.time - c.intelT > 8;
  const hunting = W.time > (a.preset === 'setup' ? (k > 1 ? TUNE.setupHuntBigRoom : TUNE.setupHuntAfter) : TUNE.huntAfter) && (W.time - c.intelT > 15 || W.time - W.lastFreezeT > 20); // nothing seen or nothing hit for a while: everyone goes looking
  const nearGate = foes.some(e => !e.full && W.time - e.lastSeen < 3 && e.pos.distanceTo(ownGate) < 45 * k); // a rush in progress: guards do not chase a feint
  let able = 0; for (const tn of a.toons) if (tn.length && tn[0].ai.role !== 'guard') for (const m of tn) if (isActive(m) && !m.fr.legs) able++;
  const lastStand = able < 6;
  // a cover army in a big room presses only while it can afford to: well behind, it keeps what it holds, and an enemy that wants the win has to come and take it
  let ownSide = 0; for (const o of W.armies) if (o.side === a.side) for (const m of o.soldiers) if (isActive(m)) ownSide++;
  const spent = k > 1 && a.doctrine === 'cover' && ownSide < 0.75 * foes.filter(isActive).length;
  const tc = c.toons;
  // in a big room a cover army crosses as one front: arriving a toon at a time is how an attack dies
  const front = k > 1 && a.doctrine === 'cover' && hunting ? [0, 1, 2, 3, 4].filter(t => a.toons[t].length && a.toons[t][0].ai.role !== 'guard' && a.toons[t].some(m => isActive(m) && !m.fr.legs)) : null;
  for (let t = 0; t < 5; t++) {
    const toon = a.toons[t]; if (!toon.length) continue; const T = tc[t];
    // (in a big room guards go too once the attack has run out: an enemy that never comes to them would never have to fight them)
    // (and a toon sniping at the edge of what a gun can hit closes in: at that range a firefight outlasts the battle)
    const closing = k > 1 && !stale && W.time > TUNE.setupHuntBigRoom && T.star && c.intel.distanceTo(T.star.c) > 45;
    const role = (hunting || closing) && !spent && (toon[0].ai.role !== 'guard' || (k > 1 && lastStand)) ? 'advance' : toon[0].ai.role; // set at spawn: 'guard' | 'advance' | 'hold'
    // a toon only leaves its star once most of it has actually landed there and held for a few seconds
    const active = toon.filter(m => isActive(m) && !m.fr.legs); const holding = toon.filter(m => m.grab && m.contact && T.star && m.contact.star === T.star).length;
    const settled = T.star && holding >= Math.max(1, Math.ceil(active.length * 0.4)); if (settled && !T.settledT) T.settledT = W.time; if (!settled) T.settledT = 0;
    let mayAdvance = !T.star || T.straight || (T.settledT && W.time - T.settledT > 4) || W.time - (T.assignedT || 0) > 30 || active.length === 0;
    if (front && !front.every(n => n === t || tc[n].settledT || W.time - (tc[n].assignedT || 0) > 25)) mayAdvance = false; // nobody hops on until the rest have landed
    let starTarget = T.star;
    if (role === 'guard') {
      // guards leave the gate when a big threat is seen far away and nothing is near the gate
      if (nearGate) c.guardsOut = false;
      else if (!stale && c.intelN >= 5 && c.intel.distanceTo(ownGate) > 45 * k && c.intel.distanceTo(ownGate) < 85 * k && W.time > 20) { if (!c.guardsOut) { c.guardsOut = true; if (W.time - c.guardsLogT > 20) { log(`${a.name} guards leave their gate`, 'enemy'); c.guardsLogT = W.time; } } }
      starTarget = c.guardsOut ? nearestStar(c.intel, st => Math.abs(st.c.z - c.intel.z) < 40 * k) : nearestStar(V3(0, 0, ownZ + f * 14));
    } else if (role === 'advance') {
      if (mayAdvance) {
        // hop from star to star toward where the enemy was last seen, or toward their gate
        const aim = stale ? V3(0, 0, foeZ) : c.intel;
        const cur = T.star;
        // (in a room bigger than a gun reaches across, one hop at a time: a toon that lands 150 m from the rest fights alone)
        const hop = k > 1 ? 75 : Infinity, from = cur ? cur.c : toon[0].pos;
        // and a cover army that has seen them stops at a star it can shoot from rather than flying into the middle of them
        const stand = k > 1 && !stale && a.doctrine === 'cover' ? 28 : 0;
        const candidates = W.cover.filter(st => st !== cur && st.c.distanceTo(from) < hop && ((cur ? (st.c.z - cur.c.z) * f > 6 : true) || st.c.distanceTo(aim) < 30 * k)).sort((x, y) => Math.abs(x.c.distanceTo(aim) - stand) - Math.abs(y.c.distanceTo(aim) - stand));
        starTarget = candidates[t % Math.min(3, Math.max(candidates.length, 1))] || nearestStar(aim); // toons spread over the three nearest stars
        if (a.doctrine === 'line' && stale) { // a line army crosses to a mid-room star, then pushes straight at the enemy gate
          const mid = W.cover.filter(st => st.c.z * f > -25 * k && st.c.z * f < 30 * k).sort((x, y) => x.c.z * f - y.c.z * f);
          starTarget = (cur && cur.c.z * f > -25 * k) ? null : (mid[t % Math.max(mid.length, 1)] || null);
        }
      }
    } else { // hold: stays on its star but shifts toward sightings when they are close
      const cur = T.star || toon[0].ai.star || nearestStar(toon[0].pos);
      starTarget = (a.preset !== 'setup' && !stale && c.intel.distanceTo(cur.c) < 35 * k && mayAdvance) ? nearestStar(c.intel, st => st.c.distanceTo(c.intel) > 6) : cur;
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
    if (W.time - (s.ai.rushT || -9) < 5 && d < 55) return { goal: t.pos.clone().addScaledVector(t.vel, d / RUSH.lead), arrive: 0.3 };
    if (d < 22) return { goal: s.pos.clone(), arrive: 99 }; // in a firefight: hold on and shoot
  }
  if (!s.ai.hunt || W.time > s.ai.huntT || s.pos.distanceTo(s.ai.hunt) < (s.absorb ? FLOW.far : 2.6)) { // landing by the star it was after: the next one, without stopping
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

// out of a grip with a shove off the other body, toward where this one was going if it can
function shoveOff(s, o) {
  const d = _kn.subVectors(s.pos, o.pos).normalize(); if (s.ai.goal) { _k.subVectors(s.ai.goal, s.pos); if (_k.lengthSq() > 1) d.copy(_k).normalize(); }
  if (s.heldBy === o) releaseBody(o);
  return pushOffBody(s, o, d, KICK_LEGS);
}
/* hands on: a bot in reach of an enemy may clinch it, one fighting near a frozen body may take it for a shield, and one
   in somebody's grip fights its way out. Clinches are short and have a cooldown, so a fight cannot turn into a tumbling heap */
function handToHand(s) {
  if (s.heldBy) { const by = s.heldBy; if (W.time - by.holdS.t > 1.2 && rand() < 0.4) shoveOff(s, by); return true; }
  if (s.fr.arms || s.carry || s.block) return false;
  const t = s.ai.target;
  if (s.hold) {
    if (t) { s.aim.subVectors(t.pos, s.pos).normalize(); } if (!t || (s.hold.full && W.time - s.holdS.t > 8)) releaseBody(s);
    else if (!s.hold.full && !s.hold.orb && !s.fr.legs && W.time - s.holdS.t > HOLD.clinch - 0.25) shoveOff(s, s.hold); // the grip is about to give: leave on your own terms, not adrift
    return false;
  }
  if (W.time < (s.ai.clinchT || 0)) return false;
  if (t && isActive(t) && !t.heldBy && !t.hold && t.pos.distanceTo(s.pos) < BODY_REACH && rand() < (W.arena ? 0.5 : 0.3)) { s.aim.subVectors(t.pos, s.pos).normalize(); grabBody(s, t); s.ai.clinchT = W.time + (W.arena ? 6 : 10); return false; }
  if (t && t.pos.distanceTo(s.pos) < 40) for (const o of W.soldiers) if (o.full && !o.dormant && !o.heldBy && o !== s && o.pos.distanceTo(s.pos) < BODY_REACH) { s.aim.subVectors(t.pos, s.pos).normalize(); grabBody(s, o); s.ai.clinchT = W.time + 3; break; }
  return false;
}
// blades only: there is nothing to do but close, and the unarmed go for the nearest blade first, loose or on a frozen body
function meleeGoal(s) {
  s.tucked = true;
  if (!s.blade) { let best = null, bd = Infinity; for (const b of W.blades) { if (b.state === 'fly') continue; const d = b.pos.distanceToSquared(s.pos); if (d < bd) { bd = d; best = b; } } const o = armedBody(s, best ? Math.sqrt(bd) : Infinity); if (o) best = o; if (best) return { goal: best.pos.clone(), arrive: 0.5 }; }
  const t = nearestFoe(s); if (!t) return null; const d = t.pos.distanceTo(s.pos);
  return { goal: t.pos.clone().addScaledVector(t.vel, d / 9), arrive: 0.3 };
}
// anywhere else, only an armed body close by and in sight is worth the detour
function lootGoal(s) {
  if (s.blade || (W.arms === 'blades' && W.arena !== 'ctf')) return null;
  const o = armedBody(s, W.arena ? LOOT_SEEK : LOOT_SEEK_DRILL); return o && los(s.pos, o.pos) ? { goal: o.pos.clone(), arrive: 0.5 } : null;
}

export function soldierThink(s, dt) {
  if (s.full) s.wantGrab = false;
  if (s.ai.coil) coilStep(s, dt);
  if (s.full || s.pilot != null || s.army.inert) return;
  s.ai.cd -= dt;
  // thinking is too slow for this: a bot flying at someone reaches out the moment they are in reach
  if (W.arena && !s.hold && !s.heldBy && !s.fr.arms && !s.carry && !s.zombie && W.time - (s.ai.rushT ?? -9) < RUSH.reach && W.time >= (s.ai.clinchT || 0)) {
    const t = s.ai.target; if (t && isActive(t) && !t.heldBy && !t.hold && t.pos.distanceToSquared(s.pos) < BODY_REACH * BODY_REACH) { s.aim.subVectors(t.pos, s.pos).normalize(); grabBody(s, t); s.ai.clinchT = W.time + 6; }
  }
  botTrim(s, dt);
  if (s.swing && !s.zombie) swingStep(s);
  // a landing is worth a thought right away: the fold is over before the next one would come round
  if (s.absorb) { if (!s.ai.folding) { s.ai.folding = true; s.ai.think = Math.min(s.ai.think, FLOW.react + rand(0.06)); } } else s.ai.folding = false;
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
    const keep = cur === s.ai.threat ? 120 * roomK() : 65;
    const t = cur && !cur.full && cur.pos.distanceToSquared(s.pos) < keep * keep && los(s.pos, cur.pos) ? cur : acquireTarget(s);
    s.ai.target = t;
    if (t) {
      t.lastSeen = W.time;
      const urgent = s.army.commander === 'ai' && Math.abs(t.pos.z - GATE_Z[s.army.side]) < 12; // someone on our gate: fire as fast as aiming allows
      if (!bladeWork(s, t) && s.ai.cd <= 0 && s.hand === 'gun' && aiShoot(s, t))
        s.ai.cd = (W.arena ? (TUNE.arenaCd[0] + rand(TUNE.arenaCd[1])) * (W.sv ? 0.55 : 1) : s.army.side === 0 ? TUNE.ourCd[0] + rand(TUNE.ourCd[1]) : s.army.reaction * W.diff.enemyReact * (1.8 + rand(1.4))) * (urgent ? 0.45 : 1);
    }
  }
  if (handToHand(s) || s.block) { s.wantGrab = false; faceBody(s); return; }
  const spoil = lootGoal(s); if (spoil) { s.ai.goal = spoil.goal; s.ai.arrive = spoil.arrive; seek(s, spoil.goal, spoil.arrive); faceBody(s); return; }
  // movement
  const g = W.arms === 'blades' && W.arena !== 'ctf' ? meleeGoal(s) : W.arena ? arenaGoal(s) : s.army.commander === 'human' ? toonGoal(s) : aiArmyGoal(s);
  if (g) { const via = W.arena ? null : viaGap(s.pos, g.goal, s.toon, s.army.commander === 'ai' ? s.army : null); if (via) { g.goal = via.clone(); g.arrive = 0; } s.ai.goal = g.goal; s.ai.arrive = g.arrive; seek(s, g.goal, g.arrive); } else { s.ai.goal = null; s.wantGrab = false; }
  faceBody(s);
}
