// Arena rules: Duel, Team Deathmatch, Capture the Flag and Dead Orbit (survival against the Drift).
// Respawns at your own gate, scores, flags that drift, bounce and can be thrown, and waves that crawl out of the
// walls. Everything here runs inside step(), like the rest of the sim: seeded, no DOM.
import { GATE_Z, H, HY, SPHERE_R, R, V3, FLAG, LINE, GRAV, DUEL_START, clamp, quatFromUpFwd, dsin, dcos, sq } from './constants.js';
import { OUR_ARMY, RIVAL_ARMY, HORDE_ARMY, RANGE, TARGETS_ARMY, COMMAND_RANGE } from './battles.js';
import { W, emit, log, rand } from './ctx.js';
import { nearestSurface, anchored, releaseBody } from './physics.js';
import { isActive, pilotStats, thawLegs } from './combat.js';
import { makeArmy, makeSoldier, placeAtGateWall, finish } from './world.js';
import { initOrders, faceBody, onOcta, holdPose, coverPointForStar } from './ai.js';
import { issueLoadout } from './weapons.js';
import { outOfHand, raiseGiant } from './giants.js';
import { releaseLine } from './line.js';
import { setupComet, cometStep, dropBall, throwBall } from './comet.js';

const _n = V3();
export const HORDE_POOL = 48;      // Drifters that exist at once (player Drifters included); waves wake them, shattered ones go back to sleep
export const WAVE_BREAK = 8;       // seconds between waves
export const REVIVE_TIME = 1.5;    // seconds a teammate must hold on to thaw a frozen survivor
export const REVIVE_REACH = 2.8;
const SHATTER_AFTER = 1.2;         // a frozen Drifter hangs there this long, then breaks apart
export const LIMB_THAW = 12;       // seconds until frozen legs work again (arena; the drills take LEGS_THAW)

/* ================= setup ================= */
// team sizes grow to fit the seats a room brings; every soldier nobody pilots is a bot
export function setupArena(w, def, seats, team) {
  const n = side => Math.max((Array.isArray(team) ? team[side] : team) ?? def.team, seats.filter(x => x === side).length); // one size for both sides, or [ours, theirs]
  w.score = [0, 0];
  if (def.arena === 'survival') return setupSurvival(w, def, n(0));
  if (def.arena === 'range') return setupRange(w, n(0));
  const sides = [makeArmy(w, OUR_ARMY, 0, 0, 'human'), makeArmy(w, RIVAL_ARMY, 1, 1, 'human')];
  const open = def.arena === 'duel' && DUEL_START[w.map]; // a room for trying a fight in starts the duel close, in the open; a thawed suit still comes back at its gate
  sides.forEach((a, side) => {
    for (let i = 0, k = def.arena === 'hunt' && side === 1 ? 0 : n(side); i < k; i++) { /* (the hunt's other side is the giants: nobody) */ const s = makeSoldier(w, a, 0, i); issueLoadout(s, w); a.soldiers.push(s); a.toons[0].push(s); w.soldiers.push(s); placeAtGateWall(s, GATE_Z[side], spawnSlot(s, 0));
      if (open) { s.pos.set((i - (k - 1) / 2) * open[1], 0, Math.sign(GATE_Z[side]) * open[0]); s.grab = false; } }
    initOrders(a); a.soldiers.forEach(s => { s.ai.think = 0.8 + rand(1.2); s.ai.cd = 1 + rand(1.5); faceBody(s); });
  });
  if (def.arena === 'ctf') w.flags = [0, 1].map(side => { const home = V3(0, 0, GATE_Z[side] - Math.sign(GATE_Z[side]) * 3.2);
    return { side, home, pos: home.clone(), vel: V3(), state: 'home', carrier: null, droppedT: 0, noCatch: -1, noCatchT: 0 }; });
  if (def.arena === 'comet') setupComet(w);
}
/* ---- the range (battles.RANGE): the pilots on a line at one end, targets that never fight, and everything frozen standing again ---- */
const floorY = () => -HY + R + 0.02;
function setupRange(w, pilots) {
  const ours = makeArmy(w, OUR_ARMY, 0, 0, 'human'), them = makeArmy(w, TARGETS_ARMY, 1, 1, 'ai'), T = RANGE;
  ours.inert = them.inert = true; // nobody here thinks: a pilot's suit left without its pilot stands where it is, as the targets do
  const add = (a, home, path) => rangeSuit(w, a, home, path, a === them);
  for (let i = 0; i < pilots; i++) add(ours, V3((i - (pilots - 1) / 2) * 2.8, floorY(), T.at));
  T.rows.forEach((d, j) => { for (let i = 0; i < T.per; i++) add(them, V3((i - (T.per - 1) / 2) * T.gap[j], floorY(), T.at - d)); });
  for (const m of T.movers) add(them, null, m);
  for (const a of [ours, them]) { initOrders(a); a.soldiers.forEach(s => faceBody(s)); }
  for (const g of w.giants || []) g.still = true; // the calm giant: it stands, and can be cut
}
// one more suit in the range: a pilot's (armed) or a target (empty-handed) standing at home, or a mover on its path (from where it is at the world's time: at the start, 0). The sandbox adds targets this way too
export function rangeSuit(w, a, home, path, target) {
  const s = makeSoldier(w, a, 0, a.soldiers.length); issueLoadout(s, w); a.soldiers.push(s); a.toons[0].push(s); w.soldiers.push(s); s.home = home; s.path = path || null; s.backAt = null; s.ai.think = 1e9; s.vel.set(0, 0, 0);
  if (target) { s.blade = false; s.hand = null; } if (path) drive(s, w.time); else { s.pos.copy(home); s.grab = true; } return s;
}
// a mover's place on its path at time t: back and forth across the room at a steady speed, a straight line each way (no trig: it replays to the bit)
function drive(s, t) {
  const [z, up, half, speed, phase] = s.path, k = phase + t * speed / (4 * half), u = k - Math.floor(k), out = u < 0.5;
  s.pos.set(half * (out ? 4 * u - 1 : 3 - 4 * u), floorY() + up, z); s.vel.set(out ? speed : -speed, 0, 0); s.grab = false;
}
// a suit with a part frozen stands again whole RANGE.back seconds later, where it stood: a target in its row, a mover on its path, a pilot on its start. A giant cut down stands again RANGE.giantBack seconds later
function rangeStep() {
  const t = W.time;
  for (const s of W.soldiers) {
    if (s.backAt == null && (s.fr.head || s.fr.torso || s.fr.arms || s.fr.legs)) s.backAt = t + RANGE.back;
    if (s.backAt != null && t >= s.backAt) standAgain(s);
    else if (s.path && s.backAt == null && !s.heldBy && !s.inHand) drive(s, t);
  }
  for (const g of W.giants || []) { if (g.gone) continue; if (g.down && g.backAt == null) g.backAt = t + RANGE.giantBack; if (g.backAt != null && t >= g.backAt) { g.backAt = null; raiseGiant(W, g); g.still = true; emit('targetBack', { giant: g.i }); } }
}
function standAgain(s) {
  thaw(s); s.shieldT = -99; s.backAt = null; s.spiked = false; s.ai.think = s.sbxBot && !s.pin ? 0 : 1e9; s.crawl = null; s.tucked = false; s.vel.set(0, 0, 0); s.contact = null; if (s.hold) releaseBody(s); // (a bot the sandbox put here thinks again, unless it is held still)
  if (s.army.side === 0 || s.sbxBot) issueLoadout(s); else { s.blade = false; s.hand = null; }
  if (s.path) drive(s, W.time); else { s.pos.copy(s.home); s.grab = true; }
  emit(s.army.side === 0 ? 'respawn' : 'targetBack', s.army.side === 0 ? { id: s.id, pilot: s.pilot } : { id: s.id });
}
/* ---- the Command Range (battles.COMMAND_RANGE): still target suits on stars across the room, for a player's squads to be sent against ---- */
// a's suits, one a star, on the stars at least COMMAND_RANGE.near m from our gate and not one of `taken` (our toons' opening stars), picked evenly from the nearest to the furthest.
// Each stands on the face of its star toward our gate, so it is seen from there. With more suits than stars, a star takes several
export function placeTargets(w, a, taken) {
  const T = COMMAND_RANGE, gate = V3(0, 0, GATE_Z[0]), d = st => st.c.distanceTo(gate), n = a.soldiers.length;
  let pool = w.cover.filter(st => !taken.has(st) && d(st) >= T.near); if (!pool.length) pool = w.cover.slice(); pool.sort((x, y) => d(x) - d(y));
  const on = new Map();
  a.soldiers.forEach((s, i) => { const st = pool[Math.min(pool.length - 1, Math.floor((i + 0.5) * pool.length / n))], k = on.get(st) || 0; on.set(st, k + 1);
    s.home = coverPointForStar(st, GATE_Z[1], k * 5); s.ai.star = st; s.backAt = null; poseTarget(s); faceBody(s); });
}
// a target as it always is: on its star, empty-handed, arms and legs frozen, and never thawing (their clocks start at infinity: combat.thawArms, thawLegs), so it never moves or shoots
function poseTarget(s) {
  s.pos.copy(s.home); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.grab = true; s.blade = false; s.hand = null; s.ai.think = 1e9;
  s.fr.arms = s.fr.legs = true; s.armsT0 = s.hitT = Infinity;
}
// a target shot Out floats where it went for COMMAND_RANGE.back seconds, then stands again on its star as before, with a targetBack event
export function targetsStep() {
  const t = W.time;
  for (const s of W.soldiers) {
    if (!s.home || s.army.side !== 1) continue;
    if (s.full && s.backAt == null) s.backAt = t + COMMAND_RANGE.back;
    if (s.backAt != null && t >= s.backAt) { thaw(s); s.shieldT = -99; s.backAt = null; s.contact = null; s.crawl = null; s.tucked = false; if (s.hold) releaseBody(s); poseTarget(s); emit('targetBack', { id: s.id }); }
  }
}
// spread respawns over two rows of the gate wall, so a team coming back does not land in one heap
const spawnSlot = (s, k) => (s.idx * 3 + k * 5) % 16;

function setupSurvival(w, def, survivors) {
  const ours = makeArmy(w, OUR_ARMY, 0, 0, 'human'), fort = w.stars[0];
  for (let i = 0; i < survivors; i++) { const s = makeSoldier(w, ours, 0, i); issueLoadout(s, w); ours.soldiers.push(s); ours.toons[0].push(s); w.soldiers.push(s); placeOnFort(s, fort, i); }
  initOrders(ours); ours.soldiers.forEach(s => { s.ai.think = rand(1); faceBody(s); });
  const horde = makeArmy(w, HORDE_ARMY, 1, 1, 'human'); horde.horde = true; initOrders(horde);
  for (let i = 0; i < HORDE_POOL; i++) { // a fixed pool, so a client's mirror has the same soldier ids
    const s = makeSoldier(w, horde, 0, i); s.zombie = true; s.blade = false; horde.soldiers.push(s); horde.toons[0].push(s); w.soldiers.push(s); sleep(s);
  }
  // vents: hatches in the walls the Drift crawls out of (never in a gate)
  const r = w.rng; w.vents = [];
  if (w.round) { // through the glass, anywhere clear of the hubs
    for (let i = 0; i < 10; i++) { const a = i * 2.399963 + r(), z = (r() - 0.5) * 1.3, c = Math.sqrt(1 - z * z), n = V3(-dcos(a) * c, -dsin(a) * c, -z); w.vents.push({ pos: n.clone().multiplyScalar(-SPHERE_R), n }); }
  } else for (let i = 0; i < 10; i++) {
    const axis = i % 3, sg = (i >> 1) % 2 ? 1 : -1, n = V3(); n.setComponent(axis, -sg);
    const p = V3((r() - 0.5) * 90, (r() - 0.5) * 90, (r() - 0.5) * 90); p.setComponent(axis, sg * H);
    if (axis === 2 && Math.abs(p.x) < 10 && Math.abs(p.y) < 10) p.x += 20;
    w.vents.push({ pos: p, n });
  }
  w.sv = { wave: 0, phase: 'break', next: 5, queue: 0, brutes: 0, spawnT: 0, waveStart: 0, kills: 0, waves: def.waves };
}
// the six faces of the fort, a few soldiers to a face
function placeOnFort(s, st, i) {
  if (st.s) { const a = i * 2.399963, y = 1 - 2 * ((i % 6) + 0.5) / 6, c = Math.sqrt(1 - y * y); s.pos.copy(onOcta(st, dcos(a) * c, y, dsin(a) * c)); s.vel.set(0, 0, 0); s.grab = true; return; }
  const face = i % 6, axis = face >> 1, sg = face % 2 ? 1 : -1, row = Math.floor(i / 6);
  s.pos.copy(st.c); s.pos.setComponent(axis, st.c.getComponent(axis) + sg * (st.h.getComponent(axis) + R + 0.05));
  const a2 = (axis + 1) % 3; s.pos.setComponent(a2, st.c.getComponent(a2) + (row % 2 ? 1 : -1) * Math.min(2 + row, st.h.getComponent(a2) - 0.5));
  s.vel.set(0, 0, 0); s.grab = true;
}
export function sleep(s) {
  s.dormant = true; s.full = true; s.outT = null; s.respawnAt = null; s.shatterAt = null; s.ai.target = null; s.ai.goal = null;
  s.pos.set(0, 0, 0); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.grab = false; s.contact = null; s.crawl = null;
  if (s.heldBy) releaseBody(s.heldBy); if (s.inHand) outOfHand(s);
}
export function thaw(s) {
  s.lives = (s.lives || 0) + 1; // thawed whole, at the gate or where it floats: a blade that was in the ice comes out of it and stays where it was
  s.fr.head = s.fr.torso = s.fr.arms = s.fr.legs = false; s.full = s.disabled = false; s.outT = null; s.respawnAt = null; s.shatterAt = null;
  for (const l of [s.line, s.line2]) if (l) releaseLine(s, false, l); // through releaseLine, so a suit the rope was on is no longer hookedBy this one
  s.spin.set(0, 0, 0); s.tq.identity(); s.absorb = null; s.run = null; s.swing = null; s.kickBuf = null; s.hop = undefined; s.hookedBy = null; s.whip = null; s.windT = -1; s.windup = null; s.arc = null; s.cutT = -1; s.cutAim = null; s.lines = LINE.budget; s.gas = GRAV.gas; s.handT[0] = s.handT[1] = 0; s.stunT = -1; s.hit = null; s.roll = null; s.rollTry = -1e9; s.rollCd = 0; s.smallT = -1; s.reviveT = 0; s.byGiant = false; outOfHand(s); s.shieldT = W.time + 1.5; s.ai.goal = null; s.ai.target = null; s.ai.think = rand(0.3);
  if (s.heldBy) releaseBody(s.heldBy);
}
function wakeAtVent(s, brute = false) {
  const v = W.vents[Math.floor(rand(W.vents.length))];
  s.dormant = false; thaw(s); s.shieldT = -99;
  const ax = Math.abs(v.n.x) > 0.5 ? 0 : Math.abs(v.n.y) > 0.5 ? 1 : 2; // out of the hatch, a little to one side
  s.pos.copy(v.pos).addScaledVector(v.n, R + 0.05);
  for (let a = 0; a < 3; a++) if (a !== ax) s.pos.setComponent(a, clamp(s.pos.getComponent(a) + rand(-2.5, 2.5), -H + R + 0.1, H - R - 0.1));
  s.vel.set(0, 0, 0); s.grab = true;
  const wave = W.sv.wave;
  s.brute = brute; s.armor = brute ? 1 : 0; s.mass = brute ? 130 : 80;
  s.ai.pushSpeed = Math.min(6 + wave * 0.4, 10.5) * (brute ? 0.8 : 1); s.clawCd = Math.max(1.3 - wave * 0.06, 0.7);
  s.up.copy(v.n); s.fwd.set(0, 0, 0).setComponent(ax === 0 ? 2 : 0, 1); quatFromUpFwd(s.q, s.up, s.fwd); holdPose(s);
  s.ai.think = rand(0.6, 1.6); // it takes a moment to unfold
  emit('vent', { id: s.id, at: v.pos.toArray(), n: v.n.toArray(), brute });
}
// a player who joins the Drift gets a body of their own out of the pool
export function wakeForPilot(army) {
  if (!army.horde) return null;
  const s = army.soldiers.find(m => m.dormant && m.pilot == null); if (!s) return null;
  wakeAtVent(s); s.ai.pushSpeed = 9; s.clawCd = 0.8; return s;
}

/* ================= someone stopped counting ================= */
// called once, the moment a soldier is frozen or disabled (combat.freezePart)
export function arenaOut(s, by) {
  const def = W.def, side = s.army.side;
  if (W.arena === 'range') return; // nobody scores, and rangeStep stands it up again
  if (s.carry) dropFlag(s);
  if (W.arena === 'survival') {
    if (s.zombie) {
      if (s.pilot != null) s.respawnAt = W.time + 5; else s.shatterAt = W.time + SHATTER_AFTER;
      W.sv.kills++; W.score[1] = W.sv.kills;
      if (by && by.pilot != null && by.army.side === 0) { const ps = pilotStats(by); if (ps) ps.drifters++; }
    }
    return; // survivors stay frozen until a teammate thaws them or the wave ends
  }
  s.respawnAt = W.time + def.respawn;
  // a bot's suit stays out longer (the battle's botRespawn, or BOT_RESPAWN.out), floating as something to hold; a pilot who takes it over meanwhile still comes back after the mode's respawn (pilotBackAt)
  if (W.botOut != null) { s.pilotBackAt = s.respawnAt; if (s.pilot == null) s.respawnAt = W.time + W.botOut; }
  if (W.arena !== 'ctf' && W.arena !== 'comet' && !(s.byGiant && W.arena !== 'hunt')) W.score[1 - side]++; // a giant is nobody's in a duel or a team fight: what it puts Down scores for no side
}

/* ================= the tick ================= */
export function arenaStep(dt) {
  for (const s of W.soldiers) {
    if (s.held) continue; // (stopped, stop.js)
    // arena suits thaw a frozen limb in time: legs locked behind a star should not end a duel by stalemate
    thawLegs(s, LIMB_THAW);
    if (s.respawnAt != null && (W.time >= s.respawnAt || s.pilot != null && s.pilotBackAt != null && W.time >= s.pilotBackAt)) respawn(s);
    else if (s.shatterAt != null && W.time >= s.shatterAt) { emit('shatter', { id: s.id, at: s.pos.toArray(), brute: !!s.brute }); sleep(s); }
  }
  if (W.flags) ctfStep(dt);
  if (W.ball) cometStep(dt);
  if (W.sv && !W.still) survivalStep(dt);
  if (W.arena === 'range') rangeStep();
}

// an ambush (giants.js): the giants come into the start strips, so a suit comes back at the place of its start's sixteen furthest from every giant still up; in a hunt in a room with a strip at each end
// (nobody starts at the other), at either end's
function awayFromGiants(s) {
  const up = W.giants.filter(g => !g.down), z0 = GATE_Z[s.army.side], ends = W.arena === 'hunt' && !W.starts ? [z0, -z0] : [z0]; let best = null, bd = -1; if (!up.length) return;
  for (const z of ends) for (let k = 0; k < 16; k++) { placeAtGateWall(s, z, k); const d = Math.min(...up.map(g => Math.hypot(g.pos.x - s.pos.x, g.pos.z - s.pos.z))); if (d > bd) { bd = d; best = [z, k]; } }
  placeAtGateWall(s, best[0], best[1]);
}
function respawn(s) {
  thaw(s); issueLoadout(s); s.crawl = null; s.tucked = false; s.vel.set(0, 0, 0); s.contact = null;
  if (s.hold) releaseBody(s);
  if (s.zombie) wakeAtVent(s); else { s.respawns = (s.respawns || 0) + 1; placeAtGateWall(s, GATE_Z[s.army.side], spawnSlot(s, s.respawns)); if (W.ambush) awayFromGiants(s); }
  faceBody(s);
  emit('respawn', { id: s.id, pilot: s.pilot });
}

/* ---- capture the flag ---- */
const flagOf = side => W.flags[side];
// the same line to both sides, coloured as good news for one and bad for the other
function news(text, goodFor) { log(text, 'ours', goodFor); log(text, 'enemy', 1 - goodFor); }
function takeFlag(f, s) {
  f.state = 'carried'; f.carrier = s; s.carry = f; s.load = FLAG.mass; s.hold && releaseBody(s);
  emit('flag', { side: f.side, what: 'taken', by: s.id });
  news(`${s.army.short} has the ${W.armies[f.side].short} flag`, s.army.side);
}
function homeFlag(f, what, by) {
  if (f.carrier) { f.carrier.carry = null; f.carrier.load = 0; }
  f.state = 'home'; f.carrier = null; f.pos.copy(f.home); f.vel.set(0, 0, 0);
  emit('flag', { side: f.side, what, by: by ? by.id : -1 });
}
export function dropFlag(s) {
  const f = s.carry; if (!f) return; if (f.ball) return dropBall(s); /* (Comet's ball is carried as a flag is: comet.js) */ s.carry = null; s.load = 0;
  f.state = 'loose'; f.carrier = null; f.droppedT = W.time; f.vel.copy(s.vel); f.noCatch = s.id; f.noCatchT = W.time + 0.8;
  emit('flag', { side: f.side, what: 'dropped', by: s.id });
}
// eight kilos thrown at 14 m/s: the flag goes one way, the thrower drifts back the other
export function throwFlag(s, aim) {
  if (s.carry && s.carry.ball) return throwBall(s, aim);
  const f = s.carry; if (!f || s.full || s.fr.arms) return false;
  dropFlag(s);
  f.pos.copy(s.pos).addScaledVector(aim, R + FLAG.r + 0.1);
  f.vel.copy(s.vel).addScaledVector(aim, FLAG.throwSpeed);
  if (!anchored(s)) s.vel.addScaledVector(aim, -FLAG.throwSpeed * FLAG.mass / s.mass);
  emit('flag', { side: f.side, what: 'thrown', by: s.id });
  return true;
}
function ctfStep(dt) {
  for (const f of W.flags) {
    if (f.state === 'carried') {
      const c = f.carrier; f.pos.copy(c.pos).addScaledVector(c.up, 0.9); f.vel.copy(c.vel);
      // a capture: the carrier reaches its own flag while that flag is home
      const own = flagOf(c.army.side);
      if (own.state === 'home' && c.pos.distanceTo(own.home) < FLAG.touch + R) {
        W.score[c.army.side]++; const ps = pilotStats(c); if (ps) ps.captures++;
        emit('flag', { side: f.side, what: 'captured', by: c.id }); news(`${c.army.short} captures! ${W.score[0]} to ${W.score[1]}`, c.army.side);
        homeFlag(f, 'reset', null);
      }
      continue;
    }
    if (f.state === 'loose') {
      // drifting: straight lines, bouncing off the steel with some loss
      f.pos.addScaledVector(f.vel, dt);
      const res = nearestSurface(f.pos, _n, FLAG.r);
      if (res.d < FLAG.r) { f.pos.addScaledVector(_n, FLAG.r - res.d); const vn = f.vel.dot(_n); if (vn < 0) { f.vel.addScaledVector(_n, -vn * 1.5); f.vel.multiplyScalar(0.8); if (-vn > 1.5) emit('flagbump', { side: f.side, speed: -vn }); } }
      if (W.time - f.droppedT > FLAG.returnAfter) { homeFlag(f, 'returned', null); log(`The ${W.armies[f.side].short} flag drifted home`, '', null); continue; }
    }
    // touch: the owners send a loose flag home; anyone else picks it up. An owner beside a flag at home does nothing, and does not stand in a taker's way
    // (it used to end the loop, so a defender guarded his flag only when his side came first in W.soldiers: side 0's did, side 1's did not)
    for (const s of W.soldiers) {
      if (!isActive(s) || s.carry || s.mount != null || s.pos.distanceToSquared(f.pos) > sq(FLAG.touch + 0.3)) continue;
      if (s.army.side === f.side) { if (f.state !== 'loose') continue; homeFlag(f, 'returned', s); const ps = pilotStats(s); if (ps) ps.returns++; break; }
      if (s.id === f.noCatch && W.time < f.noCatchT) continue;
      takeFlag(f, s); break;
    }
  }
}

/* ---- Dead Orbit: waves ---- */
function survivalStep(dt) {
  const sv = W.sv, horde = W.armies[1], survivors = W.armies[0].soldiers;
  // reviving: a teammate holding on beside a frozen survivor thaws it
  for (const s of survivors) {
    if (s.outT == null) continue;
    let helper = null; for (const m of survivors) if (m !== s && isActive(m) && m.wantGrab && m.pos.distanceToSquared(s.pos) < sq(REVIVE_REACH)) { helper = m; break; }
    s.reviveT = helper ? s.reviveT + dt : Math.max(0, s.reviveT - dt * 0.5);
    if (s.reviveT >= REVIVE_TIME) { thaw(s); emit('revive', { id: s.id, by: helper.id }); const ps = pilotStats(helper); if (ps) ps.revives++; }
  }
  if (sv.phase === 'break') {
    if (W.time < sv.next) return;
    sv.wave++; sv.phase = 'wave'; sv.waveStart = W.time; sv.queue = Math.min(4 + sv.wave * 3, HORDE_POOL); sv.brutes = Math.floor(sv.wave / 3); sv.spawnT = 0;
    emit('wave', { n: sv.wave, phase: 'start', count: sv.queue }); log(`Wave ${sv.wave}: ${sv.queue} Drifters${sv.brutes ? `, ${sv.brutes} of them brutes` : ''}`, 'enemy');
    return;
  }
  sv.spawnT -= dt;
  if (sv.queue > 0 && sv.spawnT <= 0) {
    const s = horde.soldiers.find(m => m.dormant && m.pilot == null);
    if (s) { wakeAtVent(s, sv.brutes > 0 && sv.queue <= sv.brutes * 3 && sv.queue % 3 === 0); sv.queue--; }
    sv.spawnT = Math.max(0.25, 0.9 - sv.wave * 0.05);
  }
  const left = horde.soldiers.filter(m => !m.dormant && m.pilot == null && isActive(m));
  sv.left = left.length + sv.queue;
  // a wave that drags on (a legless Drifter crawling round the far wall) is called after two and a half minutes
  if (sv.queue === 0 && left.length && W.time - sv.waveStart > 150) for (const m of left) { emit('shatter', { id: m.id, at: m.pos.toArray() }); sleep(m); }
  if (sv.queue === 0 && !left.length) {
    emit('wave', { n: sv.wave, phase: 'clear' }); W.score[0] = sv.wave;
    if (sv.wave >= sv.waves) { finish(0, 'survived'); return; }
    // between waves: everyone thaws and gets a blade back
    for (const s of survivors) { if (s.outT != null) thaw(s); issueLoadout(s); }
    log(`Wave ${sv.wave} cleared. Everyone thaws. Blades restocked. ${WAVE_BREAK} seconds.`, 'gold');
    sv.phase = 'break'; sv.next = W.time + WAVE_BREAK;
  }
}

/* ================= who won ================= */
export function arenaCheckWin() {
  const def = W.def;
  if (W.arena === 'range') return; // it runs until it is left
  if (W.arena === 'survival') { if (!W.armies[0].soldiers.some(isActive)) finish(1, 'overrun'); return; }
  // the hunt: every giant dead (they stay dead) wins it for the hunters, and the time running out for the giants. A hunt tuned to no giants has none left standing: won at once
  if (W.arena === 'hunt') { if ((W.giants || []).every(g => g.dead)) finish(0, 'score'); else if (W.time - (W.stopT || 0) > def.timeLimit) finish(1, 'time'); return; }
  const [a, b] = W.score;
  // the score is read twice a second, so both sides can be past it by then: the side ahead wins, and level they play on, the next point taking it
  if ((a >= def.scoreTo || b >= def.scoreTo) && a !== b) return finish(a > b ? 0 : 1, W.arena === 'ctf' ? 'capture' : 'score');
  if (W.time - (W.stopT || 0) > def.timeLimit) finish(a > b ? 0 : b > a ? 1 : -1, 'time');
}
