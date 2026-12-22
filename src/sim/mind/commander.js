// The commander of an army nobody leads: which star each squad goes to, every two seconds, and the assault block
import { H, GATE_Z, enemyGateZ, TUNE, V3, dsin, dcos, mulberry } from '../constants.js';
import { WAIST_GAPS } from '../battles.js';
import { W, rand, log } from '../ctx.js';
import { nearestStar, sweepEnv } from '../physics.js';
import { isActive } from '../combat.js';
import { join, blockOf, dissolve } from '../formation.js';
import { near } from '../grid.js';
import { _wd, _wp, _v2, _e, _v } from './scratch.js';
import { seenFoes, between, roomK, enemyList } from './sense.js';
import { viaGap } from './places.js';
import { coil, setAim } from './steer.js';
import { chooseStar } from './squad.js';

/* ---- an AI army's assault block: part of a toon gathers on a soldier holding a star, links up, and goes for the enemy as one body. A line army
   does this first because it can: nobody in a block can take cover. It comes apart on whatever it hits, and the commander may try again later.
   When, who, how many and at what are the commander's call: on a clock it keeps to itself, or at once when the enemy bunches up or a toon is losing its star ---- */
const ASSAULT = { from: [3, 18], gather: 9, again: [24, 60], react: [14, 30], least: 4, speed: [9.5, 13], bunched: 14, bunchN: 6, reach: 90, losing: 12, call: 32 };
// who could lead a block in this toon, and who can answer: the holder with the most toonmates on a surface in call (one already in flight is gone), if that is enough for a block
function assaultCrew(toon) {
  const able = toon.filter(m => isActive(m) && !m.fr.legs); let lead = null, crew = null;
  for (const m of able) { if (!m.grab || !m.contact || m.hold || m.heldBy) continue; const near = able.filter(o => o.contact && o.pos.distanceToSquared(m.pos) < ASSAULT.call * ASSAULT.call); if (!crew || near.length > crew.length) { lead = m; crew = near; } }
  return crew && crew.length > ASSAULT.least ? { lead, crew } : null;
}
// the line to the aim that a whole block can fly furthest down: straight at it, or a little to either side
function clearLine(lead, aim, out) {
  _wd.subVectors(aim, lead.pos).normalize(); _wp.set(_wd.z, 0, -_wd.x).normalize(); _v2.crossVectors(_wd, _wp); let best = -1;
  for (let i = 0; i < 9; i++) { const a = i === 0 ? 0 : (i - 1) / 8 * Math.PI * 2 + 0.4, k = i === 0 ? 0 : 0.2 + (i % 2) * 0.2; _e.copy(_wd).addScaledVector(_wp, dcos(a) * k).addScaledVector(_v2, dsin(a) * k).normalize();
    const t = sweepEnv(lead.pos, _e, 3) * (1 - k * 0.5); if (t > best) { best = t; out.copy(_e); } }
  return out;
}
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
    if (A.flown) { // landed: it comes apart on arrival, however gently it arrived. (The push is a command, so it goes on the next tick; one that never went is called off)
      if (b.flown ? lead.contact || b.vel.lengthSq() < 0.25 : W.time - A.flown > 1) { dissolve(b); endAssault(a, c); }
      return;
    }
    for (const m of crew) if (m !== lead && !m.block && m.pos.distanceToSquared(lead.pos) < 81) join(lead, m, true);
    const ready = b && b.members.length >= ASSAULT.least && (b.members.length >= crew.length - 1 || W.time - A.t > ASSAULT.gather);
    if (ready && lead.grab && lead.contact && !lead.ai.coil && !lead.fr.legs) { clearLine(lead, assaultAim(a, c, A), _v); coil(lead, _v, A.speed, () => { A.flown = W.time; for (const m of a.toons[A.toon]) m.ai.lockLead = null; }); }
    else if (W.time - A.t > ASSAULT.gather * 2 || crew.length < ASSAULT.least + 1 || lead.fr.legs) endAssault(a, c); // nothing left to make a block of: call it off, and nobody stays linked to it
    return;
  }
  // who could: toons with enough legs left and someone holding on. A gate guard stays a gate guard
  const eligible = []; for (let t = 0; t < 5; t++) if (a.toons[t].length && a.toons[t][0].ai.role !== 'guard' && assaultCrew(a.toons[t])) eligible.push(t);
  if (!eligible.length) return;
  const M = assaultMoment(a, c, eligible); if (!M) return;
  // the crew: anything from the fewest that are worth linking to all that can hear the call, the closest first. The rest carry on with the toon's star
  const { lead, crew: near } = assaultCrew(a.toons[M.toon]), n = ASSAULT.least + 1 + Math.floor(rand(near.length - ASSAULT.least)), crew = new Set(near.sort((x, y) => x.pos.distanceToSquared(lead.pos) - y.pos.distanceToSquared(lead.pos)).slice(0, n));
  c.assault = { toon: M.toon, lead, crew, t: W.time, flown: 0, at: M.at, star: M.star, speed: between(ASSAULT.speed), side: rand() < 0.5 ? -1 : 1 };
  if (M.at !== 'gate' || W.time >= c.nextAssault) c.nextReact = W.time + between(ASSAULT.react);
  setAim(lead.ai.cmd, _v.copy(assaultAim(a, c, c.assault)).sub(lead.pos).normalize());
  for (const m of crew) { m.ai.lockLead = m === lead ? null : lead; if (m !== lead) m.ai.waitT = 0; } lead.ai.lockHold = W.time + ASSAULT.gather * 2;
  log(`${a.name} is forming a block`, 'enemy');
}
/* ---- AI commander ---- */
// the new mind's next star for a squad: every star a flight away gets a score (squad.starWorth) and one of the best is taken. A squad with people to shoot at from where it is stays for a while: nobody has cover on the way.
// home: how near its own gate a squad waits for its wave. step: how far ahead it looks when nobody has been seen. shooting: this share of it with a target is a fight worth staying for, for at most `stay` seconds. rush: a line army this much stronger goes straight at the gate
const NEXT = { step: 38, shooting: 0.4, stay: 16, rush: 1.5, home: 42 };
// the squad mind: squads that work together. cross: one crosses while another, landed and near enough to shoot (see metres), covers it and stays put for `cover` seconds; with nobody to cover it, it waits till it has been on its star `wait` seconds and goes anyway.
// (measured, 20 seeds from both gates against the new mind: waiting 11 s for cover loses 33 to 47, covering for 3 without waiting is even; falling back 70 m loses 33 to 46, 35 m is even; the pincer alone wins 94 to 65. All three as they stand, on 190 fresh battles: 95 to 93, so it is no stronger, only easier to see, and the game keeps the new mind)
// regroup: a squad of `few` or fewer left falls back on the nearest stronger one (within `join` metres) and fights on from its star. pincer: how much more a star is worth that looks at the enemy from another side than our others do (STARS.flank is the new mind's)
export const TEAM = { cross: 1, see: 60, cover: 3, wait: 0, gun: 3, regroup: 1, few: 2, join: 35, pincer: 1.6 };
const _aim = V3(), _from = V3();
const fit4 = toon => toon.filter(m => isActive(m) && !m.fr.arms).length;
// whether a squad is landed on its star this tick: as command() counts it, enough of those who can still fly holding on there
const settledNow = (toon, star) => { const active = toon.filter(m => isActive(m) && !m.fr.legs); return toon.filter(m => m.grab && m.contact && m.contact.star === star).length >= Math.max(1, Math.ceil(active.length * 0.4)); };
function nextStar(a, T, toon, active, env) {
  if (a.mind !== 'squad') return bestStar(a, T, toon, active, env); const cur = T.star, c = a.cmd, k = env.k, others = c.toons.map((o, i) => ({ o, i, n: a.toons[i].length ? fit4(a.toons[i]) : 0 })).filter(x => x.o !== T && x.o.star && x.n);
  const crossing = W.time >= (T.wave || 0);
  if (TEAM.regroup && cur && crossing && active.length <= TEAM.few) { let best = null, bd = TEAM.join * k; for (const { o, n } of others) { const d = o.star.c.distanceTo(cur.c); if (n > active.length && d < bd) { bd = d; best = o; } } if (best) { T.why = 'regroup'; return best.star; } }
  if (cur && W.time < (T.coverT || 0)) { T.why = 'covering'; return cur; }
  const st = bestStar(a, T, toon, active, env); if (!TEAM.cross || !cur || st === cur || !st || !crossing) return st;
  // (a cover is landed now, not when this commander last looked: a squad later in the list has not been looked at yet this step, and may have been knocked off its star since)
  const from = others.filter(x => x.o.settledT && settledNow(a.toons[x.i], x.o.star) && x.n >= TEAM.gun && Math.min(x.o.star.c.distanceTo(st.c), x.o.star.c.distanceTo(cur.c)) < TEAM.see * k).sort((x, y) => x.o.star.c.distanceTo(st.c) - y.o.star.c.distanceTo(st.c))[0];
  if (from) { from.o.coverT = W.time + TEAM.cover; T.why = 'cross-covered'; return st; }
  if (others.length && T.settledT && W.time - T.settledT < TEAM.wait) { T.why = 'wait-for-cover'; return cur; }
  return st;
}
function bestStar(a, T, toon, active, { held, stale, foeZ, f, k, seen }) {
  const cur = T.star, c = a.cmd; _from.copy(cur ? cur.c : toon[0].pos);
  if (W.time < (T.wave || 0)) { T.why = 'cover-first'; if (cur) return cur; _aim.set(0, 0, foeZ);
    const own = -foeZ, near = W.cover.filter(st => Math.abs(st.c.z - own) < NEXT.home * k); return chooseStar(near, _from, _aim, held, seen, Math.abs(foeZ - own) - NEXT.home * k * 0.7) || nearestStar(_from); }
  if (cur && W.time - (T.assignedT || 0) < NEXT.stay && active.filter(m => m.ai.target).length >= active.length * NEXT.shooting) { T.why = 'fighting-here'; return cur; }
  if (stale) { _aim.set(0, 0, foeZ).sub(_from); const d = _aim.length(); _aim.multiplyScalar(Math.min(1, NEXT.step * k / Math.max(d, 1))).add(_from); } else _aim.copy(c.intel);
  if (a.doctrine === 'line' && stale && cur && cur.c.z * f > -25 * k) { const n = W.armies.reduce((x, o) => x + (o.side === a.side ? 1 : -NEXT.rush) * o.soldiers.filter(isActive).length, 0); if (n > 0) { T.why = 'stay'; return null; } }
  T.why = stale ? 'toward-their-gate' : 'toward-seen';
  const hop = k > 1 ? 75 : 70, list = W.cover.filter(st => st !== cur && st.c.distanceTo(_from) < hop);
  return chooseStar(list, _from, _aim, held, seen, stale ? 0 : undefined, a.mind === 'squad' ? TEAM.pincer : undefined) || cur || nearestStar(_aim);
}
// (a commander of the new mind has dice of its own, as a soldier has: what it thinks changes nobody else's luck)
export function commanderStep(a, dt) {
  const c = a.cmd; c.t += dt; if (c.t < 2.0) return; c.t = 0;
  if (a.mind === 'old') return command(a, c); const dice = W.rng; W.rng = c.rng || (c.rng = mulberry(Math.imul((W.seed >>> 0) + a.id + 1, 0x85EBCA6B))); command(a, c); W.rng = dice;
}
function command(a, c) {
  const k = roomK(), smart = a.mind !== 'old';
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
    const held = smart ? tc.filter((o, i) => o !== T && o.star && a.toons[i].some(isActive)).map(o => o.star) : null; // the stars our other squads have
    let starTarget = T.star; T.why = mayAdvance ? 'stay' : 'settling';
    if (role === 'guard') {
      // guards leave the gate when a big threat is seen far away and nothing is near the gate
      if (nearGate) c.guardsOut = false;
      else if (!stale && c.intelN >= 5 && c.intel.distanceTo(ownGate) > 45 * k && c.intel.distanceTo(ownGate) < 85 * k && W.time > 20) { if (!c.guardsOut) { c.guardsOut = true; if (W.time - c.guardsLogT > 20) { log(`${a.name} guards leave their gate`, 'enemy'); c.guardsLogT = W.time; } } }
      T.why = c.guardsOut ? 'guards-chase' : 'guard-gate'; starTarget = c.guardsOut ? nearestStar(c.intel, st => Math.abs(st.c.z - c.intel.z) < 40 * k) : nearestStar(V3(0, 0, ownZ + f * 14));
    } else if (role === 'advance' && smart) {
      if (mayAdvance) starTarget = nextStar(a, T, toon, active, { held, stale, foeZ, f, k, seen: seenFoes(a) });
    } else if (role === 'advance') {
      if (mayAdvance) {
        // hop from star to star toward where the enemy was last seen, or toward their gate
        const aim = stale ? V3(0, 0, foeZ) : c.intel; T.why = stale ? 'toward-their-gate' : 'toward-seen';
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
      const cur = T.star || toon[0].ai.star || nearestStar(toon[0].pos); T.why = 'hold';
      starTarget = (a.preset !== 'setup' && !stale && c.intel.distanceTo(cur.c) < 35 * k && mayAdvance) ? nearestStar(c.intel, st => st.c.distanceTo(c.intel) > 6) : cur;
    }
    if (starTarget !== T.star) { T.star = starTarget; T.assignedT = W.time; T.settledT = 0; }
    T.straight = !starTarget;
    for (const s of toon) s.ai.star = starTarget;
  }
}
