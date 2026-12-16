// Soldier AI (targeting, movement through the star field), toon orders from a commander, and the
// enemy commander that assigns toon roles, chases what it sees and can be fooled.
// A bot's brain does one thing to the world: it fills in a command, the same one a pilot sends, and world.js applies it the same way. It reads what it likes and touches nothing.
import * as THREE from 'three';
import { H, GATE_Z, enemyGateZ, GATE_HALF, CORRIDOR, CORNERS, R, EYE, PUSH_MIN, PUSH_MAX, CHARGE_TIME, PILOT_CRAWL, KICK_POWER, TRIM, TUNE, BLADE, swordOf, ropeRangeOf, trimAccOf, whipOf, ARC, stylesOf, WHIP, LINE, STEP, SWING, HOLD, STAR, GRENADE, MG, CRATE, LOOSE, V3, clamp, quatFromUpFwd, dsin, dcos, sq } from './constants.js';
import { WAIST_GAPS } from './battles.js';
import { W, rand, gauss, log } from './ctx.js';
import { canLine } from './line.js';
import { pushExit, nearestSurface, los, blockingStar, nearestStar, bodyInReach, crawlAxes, sweepEnv, BODY_REACH, CATCH_SPEED } from './physics.js';
import { isActive, aiAim } from './combat.js';
import { canMount, gunOnFriend } from './mg.js';
import { armedBody, chainOpen, chopSign, arcTicks } from './blade.js';
import { firearmOf, armsOf, carries, kitOf, botsThrow, LOADOUTS, MIXED } from './weapons.js';
import { dryOf, magNear, AMMO_KINDS } from './ammo.js';
import { crateAt, atCrate, isBare } from './crate.js';
import { looseNear, lootNear } from './loose.js';
import { join, blockOf, dissolve } from './formation.js';
import { REVIVE_REACH } from './modes.js';
import { forestThink } from './forestbot.js';
import { gridOf, near } from './grid.js';
const _lineNear = [];

const _v = V3(), _v2 = V3(), _wp = V3(), _wd = V3(), _k = V3(), _kd = V3(), _kn = V3();
const LOOT_SEEK = 14, LOOT_SEEK_DRILL = 5; // how far a bot with no blade will go out of its way for a frozen body's; in a drill it has orders to keep
// a bot of a toon a player commands (toonGoal): its order comes before what it would do for itself
const underOrders = s => s.army.commander === 'human' && !W.arena && W.star !== s.id && !!s.army.orders;
// the room against the 120 m one these ranges were tuned in. A gun does not reach further in a bigger room: what scales is how far a commander and its toons look and travel
const roomK = () => H / 60;

/* ---- what a brain writes: one command per soldier, reused, so a tick allocates nothing for it ---- */
// (s.q is the command's q times a half turn about Y: this is that half turn, the other way)
const FLIP_BACK = new THREE.Quaternion(0, -1, 0, 0), _cq = new THREE.Quaternion();
export const botCommand = () => ({ q: [0, 1, 0, 0], aim: [0, 0, -1], move: [0, 0], grab: false, fire: false, tuck: false, charge: 0, autoCatch: false, trim: true, push: null, takeover: false, order: null, slash: false, throw: false, swap: false, stow: false, use: false, line: 0, guard: false });
const setAim = (c, v) => { c.aim[0] = v.x; c.aim[1] = v.y; c.aim[2] = v.z; };
const setPose = (c, q) => { _cq.copy(q).multiply(FLIP_BACK); c.q[0] = _cq.x; c.q[1] = _cq.y; c.q[2] = _cq.z; c.q[3] = _cq.w; };
const noMove = c => { c.move[0] = c.move[1] = 0; };
// why a soldier does what it does: one short code, kept beside its goal for whoever looks in (src/lab/). No rule reads it, so it changes nothing and is in no hash. what: 'why' (its goal), 'aimWhy' (its target)
const because = (s, code, what = 'why') => { s.ai[what] = code; return true; };
// a move made by chance, for want of a better one: counted, and which kind
const chance = (s, code) => { s.ai.odd = (s.ai.odd || 0) + 1; s.ai.oddWhy = code; };
// keep the attitude something else just gave the body
export function holdPose(s) { setPose(s.ai.cmd, s.q); }
// a player gone: the brain takes the seat as they left it, looking where they looked, with no button down (a line lets go on the next tick, as it would for them)
export function handBack(s, from) {
  const c = s.ai.cmd; c.q[0] = from.q[0]; c.q[1] = from.q[1]; c.q[2] = from.q[2]; c.q[3] = from.q[3]; c.aim[0] = from.aim[0]; c.aim[1] = from.aim[1]; c.aim[2] = from.aim[2];
  noMove(c); c.grab = c.fire = c.slash = c.throw = c.swap = c.stow = c.use = c.guard = false; c.push = null; c.line = 0; c.charge = 0; s.wasGrab = false; s.ai.coil = null;
}
const powerOf = speed => clamp((speed - PUSH_MIN) / (PUSH_MAX - PUSH_MIN), 0, 1);
function sendPush(s, dir, power, kick = false) { const c = s.ai.cmd; c.push = { dir: [dir.x, dir.y, dir.z], power, kick }; c.grab = false; noMove(c); return true; }
// the move that crawls along dir on the surface in hand, from where this command looks
function crawlOn(s, dir) {
  const c = s.ai.cmd; crawlAxes(c.q, c.aim, s.contact.n, _cw, _cd); const x = dir.dot(_cd), y = dir.dot(_cw), l = Math.hypot(x, y) || 1;
  const k = s.zombie ? (s.fr.legs ? DRIFT_HANDS.legs : DRIFT_HANDS.free) : 1; c.move[0] = k * x / l; c.move[1] = k * y / l; c.grab = false;
}
const _cw = V3(), _cd = V3();
// how hard a bot pushes: a tap for a hop, harder for a long way, and never all it has (a full charge takes half a second it would rather be shooting in)
const HOP = { far: 80, least: 0.1, most: 0.5, nearby: 5 };
const hopSpeed = d => PUSH_MIN + (PUSH_MAX - PUSH_MIN) * (d < HOP.nearby ? 0 : clamp(d / HOP.far, HOP.least, HOP.most));
const DRIFT_COIL = 0.25; // the Drift's legs bunch before they go, whatever the push
const DRIFT_HANDS = { free: 0.7, legs: 0.5 }; // and it drags itself along, slower than a soldier's hands can: a part push on the same keys

function enemyList(army) {
  let out = W.enemyCache.get(army.id);
  if (!out) { out = []; for (const a of W.armies) if (a.side !== army.side) out.push(...a.soldiers.filter(s => !s.orb)); W.enemyCache.set(army.id, out); }
  return out;
}

function acquireTarget(s) {
  // someone shooting at this toon from beyond the usual range gets an answer, as long as they can be seen
  const th = s.ai.threat;
  if (th && isActive(th) && W.time - s.ai.threatT < 8 && th.pos.distanceToSquared(s.pos) < sq(120 * roomK()) && los(s.pos, th.pos)) { because(s, 'shot-at-us', 'aimWhy'); return th; }
  const list = enemyList(s.army); let best = null; const cands = [];
  // an AI army defends its own gate before anything else: an enemy on it is the one to shoot
  if (s.army.commander === 'ai') { const gz = GATE_Z[s.army.side]; for (const e of list) if (isActive(e) && Math.abs(e.pos.z - gz) < 12 && Math.abs(e.pos.x) < 14 && Math.abs(e.pos.y) < 14 && e.pos.distanceToSquared(s.pos) < sq(80 * roomK()) && los(s.pos, e.pos)) { because(s, 'at-our-gate', 'aimWhy'); return e; } }
  // normal engagement range is 60 m; in the mop-up, when few enemies remain, they are hunted anywhere in the room
  let alive = 0; for (const e of list) if (isActive(e)) alive++;
  const maxD2 = alive <= 8 ? sq(200 * roomK()) : 60 * 60;
  for (const e of list) { if (e.full) continue; const d2 = e.pos.distanceToSquared(s.pos); if (d2 < maxD2) cands.push([d2 + (e.disabled ? 900 : 0), e]); }
  cands.sort((a, b) => a[0] - b[0]);
  let checks = 0;
  for (const [, e] of cands) { if (checks++ > 6) break; if (los(s.pos, e.pos)) { best = e; break; } }
  if (best) because(s, alive <= 8 ? 'few-left' : 'nearest', 'aimWhy');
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
  if (found) out.copy(_v); else { chance(s, 'no-way-round'); out.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); }
  return out;
}

function moveToward(s, goal) {
  if (!s.contact || s.pushCd > 0 || s.ai.coil || W.time < (s.ai.waitT || 0)) return false;
  const d = s.pos.distanceTo(goal); if (d < 0.01) return false;
  // stuck detection: pushing repeatedly without getting closer (a pocket between stars) -> break out somewhere clear
  if (s.ai.lastD !== undefined && d > s.ai.lastD - 0.5) s.ai.stuck = (s.ai.stuck || 0) + 1; else s.ai.stuck = 0;
  s.ai.lastD = d;
  if (s.ai.stuck >= 4) { chance(s, 'stuck'); s.ai.stuck = 0; s.ai.lastD = undefined; _v2.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); return coil(s, _v2, PUSH_MIN); }
  pathDir(s, goal, _v2);
  const speed = s.ai.pushSpeed || hopSpeed(d);
  if (flows(s) && (s.absorb || s.swing || s.vel.lengthSq() > 1)) { if (flowKick(s, _v2, speed)) return true; if (s.absorb || s.swing) return false; } // no kick gets there from here: land first, then a clean push
  s.ai.chain = 0; // a push from rest starts a new string of flights
  return coil(s, _v2, speed);
}
// a bot charges a push as a player does: the legs bend for as long as that much power takes, for all to see, and it goes when the coil is done, if there is still footing to push off. go: what its brain does then
function coil(s, dir, speed, go = null) { const power = powerOf(speed); s.ai.coil = { dir: dir.clone(), power, T: s.zombie ? DRIFT_COIL : CHARGE_TIME * power, go, t: 0 }; noMove(s.ai.cmd); return true; }
function coilStep(s, dt) {
  const k = s.ai.coil, c = s.ai.cmd; k.t += dt;
  if (s.full || s.fr.legs || !s.contact || s.heldBy || !!s.block !== !!k.go) { s.ai.coil = null; c.charge = 0; return; }
  if (k.t < k.T) { c.charge = s.zombie ? k.t / k.T : k.t / CHARGE_TIME; return; }
  s.ai.coil = null; c.charge = 0; sendPush(s, k.dir, k.power); if (k.go) k.go();
}

/* ---- a bot's flight, the way a pilot flies: it does not stop on what is not its goal. A landing short of the goal is kicked through, a star going by is
   reached for and swung round until the run points the right way. A string of them ends in a real landing, so nobody flies forever ---- */
// into: how far ahead (m) a swing round an ordered star looks for the star on its line, to let go and land on it
const FLOW = { chain: 4, far: 7, near: 2.5, react: 0.08, top: 13, gain: 0.6, onLine: 0.92, whip: 0.94, swingFor: 0.8, bodyGain: 0.12, kickLine: 0.85, handOff: 0.25, into: 4 };
// a point on a star or within a hand's reach of its surface
const inReach = (p, st) => p.x > st.min.x - 1 && p.x < st.max.x + 1 && p.y > st.min.y - 1 && p.y < st.max.y + 1 && p.z > st.min.z - 1 && p.z < st.max.z + 1;
const KICK_LEGS = PUSH_MIN + (PUSH_MAX - PUSH_MIN) * KICK_POWER;
// not the Drift, not a body gathering on a block or in one, nor anyone with their hands full of another
const flows = s => !s.zombie && !s.block && !s.ai.lockLead && (s.ai.lockHold || 0) <= W.time && !s.hold && !s.heldBy && !s.fr.legs;
const canChain = s => (s.ai.chain || 0) < FLOW.chain;
// a kick aimed so that what is left of the old flight and the legs add up to a line along dir. The same legs as a pilot's kick, and no more
function flowKick(s, dir, speed) {
  _kn.copy(s.absorb ? s.absorb.n : s.contact.n); _k.copy(s.vel); const vn = _k.dot(_kn); if (vn < 0) _k.addScaledVector(_kn, -vn); const kept = _k.length();
  _kd.copy(dir).multiplyScalar(Math.min(FLOW.top, Math.max(speed, kept + speed * FLOW.gain))).sub(_k);
  const legs = clamp(_kd.length(), PUSH_MIN, KICK_LEGS);
  // legs cannot push into a surface, and a turn can be more than they have: not every line can be had
  pushExit(s, dir, legs, _kn, null, _wp); if (_wp.dot(dir) < FLOW.kickLine * _wp.length()) return false;
  s.ai.chain = (s.ai.chain || 0) + 1;
  return sendPush(s, dir, powerOf(legs), true);
}
// in the fold: kick through unless this is where it was going. (A swing is watched every tick: swingStep)
function foldOrKick(s, goal, d, arrive) {
  if (s.swing) return;
  if (flows(s) && canChain(s) && s.pushCd <= 0 && d > Math.max(arrive, arrive < 1 ? FLOW.near : FLOW.far)) moveToward(s, goal);
}
// thinking is too slow for a hand on a star at speed: let go the moment the run points the right way
function swingStep(s) {
  const c0 = s.ai.cmd, sw = s.swing, g = s.ai.goal;
  // swung round the star it was sent to: it holds on until the run leads into the star, and lets go there, to land on it. (Let go anywhere else, or held to the end, a swing flings it off on the tangent)
  const st = s.ai.on; if (st && inReach(sw.at, st)) { const sp = s.vel.length(), hit = sp > 1e-3 && blockingStar(s.pos, _kn.copy(s.vel).divideScalar(sp), FLOW.into); c0.grab = !(hit && hit.star === st); return; }
  if (!sw.seen) { sw.seen = true; sw.best = -1; sw.close = Infinity; s.ai.chain = (s.ai.chain || 0) + 1; }
  if (!g || !flows(s) || s.pos.distanceTo(g) <= Math.max(s.ai.arrive || 0, FLOW.near)) { c0.grab = false; return; }
  const sp = s.vel.length(); if (sp < 1e-3) return;
  const c = pathDir(s, g, _kn).dot(s.vel) / sp, off = nearestSurface(s.pos, _wp, R).d; if (c > sw.best) sw.best = c; if (off < sw.close) sw.close = off;
  if (c > FLOW.whip) { c0.grab = false; return; }
  // the run has given all the turn it will, or the star is running out from under the hand: a kick for the rest of the way, if there is one to be had
  if ((sw.best > 0.5 && c < sw.best - 0.02) || W.time - sw.t > FLOW.swingFor || off > sw.close + FLOW.handOff) { c0.grab = false; if (c < FLOW.onLine && canChain(s) && s.pushCd <= 0) moveToward(s, g); }
}
// in the air: reach for what goes by if this line misses, and kick off a body in passing if that puts us on a better one
function flyOn(s, goal, d) {
  const cmd = s.ai.cmd, sp = s.vel.length(), chain = canChain(s), held = cmd.grab; cmd.grab = false;
  if (!flows(s) || d <= FLOW.far || !(chain || sp < STALL)) return; // out of chain is no reason to stay adrift: the cap is on flying fast, not on getting going again
  pathDir(s, goal, _kn); const c = sp > 1e-3 ? _kn.dot(s.vel) / sp : -1;
  // a rush steers on its jets. (A fresh grab closes on a teammate in reach, for anyone: it waits until none is)
  cmd.grab = chain && !s.fr.arms && !rushing(s) && c < FLOW.onLine && sp > SWING.min && sp < SWING.max && (held || !bodyInReach(s));
  if (s.pushCd <= 0 && c < FLOW.onLine) kickBody(s, sp, c);
}
// a bot flying at someone, or stalled far from where it is going, corrects the flight on the suit's trim jets, as a pilot would: the same budget, and only touching something refills it
const RUSH = { reach: 8, lead: 9, onLine: 0.995, reserve: 2 }, STALL = 4.5; // a rush leaves some in the tanks: it may end in a stall
const rushing = s => W.arena && !s.zombie && !!s.ai.target && W.time - (s.ai.rushT ?? -9) < RUSH.reach;
function botTrim(s, dt) {
  const c = s.ai.cmd;
  if (s.contact) { s.ai.jet = false; if (s.ai.jetting) { s.ai.jetting = false; noMove(c); } return; } // (jets off, or the same keys crawl)
  noMove(c); s.ai.jetting = false;
  if (s.trim <= 0 || s.hold || s.heldBy || s.block || s.line || s.whip || c.fire || c.slash || c.throw || c.push) return; // (a shot's aim is not the jets')
  const t = s.ai.target; let sp = s.vel.length();
  if (rushing(s) && isActive(t)) {
    if (s.trim <= RUSH.reserve) return; sp = Math.max(sp, 4); _k.subVectors(t.pos, s.pos); const d = _k.length(); if (d < BODY_REACH) return;
    _k.addScaledVector(t.vel, d / sp).normalize(); if (_k.dot(s.vel) >= RUSH.onLine * sp) return;
    _k.multiplyScalar(sp);
  } else if ((W.swing || TUNE.swing > 0) && backIn(s, t)) _k.multiplyScalar(BOT_SWING.approach).add(t.vel); // (backIn leaves the way to them in _k)
  else if (s.ai.jet && sp < STALL && (sp < 1.5 || s.ai.jetDir.dot(s.vel) >= 0)) _k.copy(s.ai.jetDir).multiplyScalar(STALL); // speeds up a slow flight; it does not spend the tanks braking one that went past
  else if (s.ai.jet && s.ai.on && sp < STALL) _k.copy(s.ai.jetDir).multiplyScalar(STALL); // unless a player sent it to a star: then a slow drift past it is turned back toward it, on what the tanks have. (A fast flight kicks round by the stars it meets: flyOn)
  else return;
  _k.sub(s.vel); const need = _k.length(); if (need < 1e-3) return;
  // jets fire along the look and across it, so a bot looks the way it wants to go
  _k.divideScalar(need); setAim(c, _k); c.move[1] = Math.min(1, need / (trimAccOf(W) * dt)); s.ai.jetting = true;
}
function kickBody(s, sp, c) {
  // (a kick in the air goes off whoever is nearest, for anyone: this one is worth it or there is none to be had)
  const best = bodyInReach(s); if (!best || best.orb || best.block || best.hold || best.heldBy || best === s.ai.target && W.time - (s.ai.rushT ?? -9) < 5) return false;
  if (best.army.side === s.army.side && !best.full && !(best.grab && best.contact)) return false; // a free teammate is not a stepping stone: it would throw their flight off
  _k.subVectors(s.pos, best.pos).normalize(); pushExit(s, _kn, PUSH_MIN, _k, best, _wp); _k.copy(_wp); const v = _k.length(), c2 = v > 1e-3 ? _k.dot(_kn) / v : -1;
  if (c2 < c + FLOW.bodyGain && !(sp < SWING.min && c2 > 0.3)) return false;
  s.ai.chain = (s.ai.chain || 0) + 1;
  return sendPush(s, _kn, 0, true);
}

/* the real swing, an experiment (TUNE.swing): none of this runs with it off. A bot times its swing instead of cutting on contact: it presses when the target will be inside the fast part of the blade
   about the middle of the arc, picks the way the blade sweeps, and may answer a swing coming at it with its guard or with a swing of its own. Three numbers in a row are by level, easiest first: the level is
   the bot's own (ai.level) or, with none, the world's difficulty. The middle level is the reference, measured by hand as an even fight for the owner: the other two are set against it (bot against bot in
   the dojo, the easy one takes about a quarter of the freezes and the hard one about two thirds), and its numbers do not move.
   lead: the share of its swing's time it looks ahead. near, far: metres from the hand to the target's centre it likes to cut between. misjudge: metres its eye is off by. crowd, crowdVar: seconds it waits
   at bumping distance before cutting anyway (base + random). chain: the chance it presses again late in a swing, for the next to follow with no wait, when the target will still be within `far` + `pad`.
   drift: metres a second across the look that make the sweep follow the target; slower, its dice pick one of `sweeps` ways. open: metres inside which it
   unfolds from its tuck to fight (tucked, knees take the cuts that land on them: constants.TUCK). pad, facing: how far past the blade's reach, and how squarely (a cosine) a swing must point at it, to count as coming.
   follow: the chance it presses again in the moment after its swing lands (ARC.grace), for the same. react: seconds before it does anything about a swing that is coming (base, then + random).
   guard, answer: the chance it raises its guard in time to parry, or cuts back into the swing. hold: the chance that, its own swing over and the one it fights in reach with a blade ready, it simply raises its guard
   and keeps it up for holdFor seconds, and for as long again after any swing that comes at it (a chain may follow), looking where it looked as it went up; then it lowers it and fights on.
   (Raised then and not once the blade is in the air, because a guard raised at a blade in the air is inside the parry's window: that is the timed parry, which it has.) back, approach, slack: in a duel, drifting further
   than `far` and nearer than `back`, the jets bring it in at `approach` m/s unless it is closing at `slack` of that already */
export const BOT_SWING = { lead: 0.5, near: [1.5, 1.5, 0.5], far: [2, 2.3, 2.9], misjudge: [1.4, 0.5, 0.05], crowd: [0.35, 0.35, 0], crowdVar: 0.3, drift: 1, sweeps: 8, open: 4, pad: 0.5, facing: 0.3,
  react: [0.12, 0.05, 0.02], reactVar: [0.16, 0.09, 0.04], guard: [0.3, 0.5, 0.75], answer: [0.1, 0.2, 0.25], chain: [0.15, 0.4, 1], follow: [0.15, 0.4, 1], hold: [0.2, 0.4, 0.6], holdFor: [0.6, 0.6, 0.6], back: 10, approach: 3, slack: 0.5 };
const _sg = V3(), _sp = V3(), _sd = V3(), _su = V3(), _st = V3(), _sq = new THREE.Quaternion();
export const swingLevel = s => BOT_SWING.react[s.ai.level] != null ? s.ai.level : W.diffIdx; // a bot's own level (ai.level: 0, 1 or 2) when it has one, or the world's difficulty
const swingTicks = s => { const t = stylesOf(W), y = t[s.style] || t.medium; return (y.wind || 0) + y.ticks; }; // how long the swing it would start takes: its own style's, in this room (the wind-up and the sweep under gravity)
const swingHand = s => !s.zombie && s.blade && !s.carry && !s.fr.arms; // (on its back or in its hand: a cut or a guard draws it)
function backIn(s, t) {
  if (W.arena !== 'duel' || !t || !isActive(t) || !swingHand(s) || s.hand !== 'blade' || s.trim <= RUSH.reserve) return false;
  _k.subVectors(t.pos, s.pos); const d = _k.length(); if (d < BOT_SWING.far[swingLevel(s)] || d > BOT_SWING.back) return false;
  _k.divideScalar(d); return _sd.subVectors(s.vel, t.vel).dot(_k) < BOT_SWING.approach * BOT_SWING.slack;
}
// the movement keys that make the blade sweep along `dir` across `aim`, worked out as blade.startArc will read them off this command; with no dir, one of its dice's choosing. The keys go back the tick after (think)
export function sweepKeys(s, aim, dir) {
  const c = s.ai.cmd, a = s.ai; if (s.contact && s.pushCd <= 0 && (s.crawl || s.vel.lengthSq() <= PILOT_CRAWL * PILOT_CRAWL)) return; // hands on a surface would read these keys as a crawl: the blade goes its plain way
  _sq.fromArray(c.q); _su.set(0, 1, 0).applyQuaternion(_sq); _su.addScaledVector(aim, -_su.dot(aim));
  if (_su.lengthSq() < 1e-6) { _su.set(0, 0, -1).applyQuaternion(_sq); _su.addScaledVector(aim, -_su.dot(aim)); } _su.normalize(); _st.crossVectors(aim, _su);
  let x, y; if (dir) { x = dir.dot(_st); y = dir.dot(_su) * chopSign(); /* (under gravity forward sweeps down) */ } else { const g = Math.floor(rand(BOT_SWING.sweeps)) * 2 * Math.PI / BOT_SWING.sweeps; x = dcos(g); y = dsin(g); }
  const l = Math.hypot(x, y); if (l < 1e-3) { x = -1; y = 0; } else { x /= l; y /= l; }
  (a.keys || (a.keys = [0, 0]))[0] = c.move[0]; a.keys[1] = c.move[1]; a.keysOut = true; c.move[0] = x; c.move[1] = y;
}
// the swing of the one it is fighting, on its way and going to reach `s`: within the blade's reach, and the arc was pointed this way. (It watches its target and nobody else: a bot with no target, staged or asleep, answers nothing)
function swingComing(s) {
  const e = s.ai.target, a = e && e.arc; if (!a || e.full || e.dormant) return null;
  _sd.subVectors(s.pos, e.pos); const d = _sd.length(); if (d > R + swordOf(W) + BOT_SWING.pad) return null;
  return _sd.x * a.a[0] + _sd.y * a.a[1] + _sd.z * a.a[2] >= BOT_SWING.facing * d ? e : null;
}
export function swingFight(s) {
  const c = s.ai.cmd, a = s.ai, k = swingLevel(s), sk = swordOf(W) / BLADE.reach; // sk: a sword tuned longer (GRAV.sword, a room with gravity) is fought from further off, in proportion; 1 at the normal length
  if (!swingHand(s)) { if (a.guardUp) { a.guardUp = false; c.guard = false; } a.parry = null; a.holding = false; return; }
  _sg.copy(s.pos).addScaledVector(s.up, EYE - ARC.drop); // the hand
  // defence: one roll for each swing that comes, and nothing until the bot has had time to see it. A bot that is swinging has no blade to spare
  const e = s.arc ? null : swingComing(s);
  // a held guard stays up while their blade is in the air and a moment after. It is aimed once, as it goes up: after that it turns only as the bot's own thinking turns it. A stagger (a strong swing broke it) ends it
  if (a.holding) { if (e) a.holdT = W.time + BOT_SWING.holdFor[k]; if (W.time < a.holdT && s.staggerT <= W.time) { c.guard = true; return; } a.holding = a.guardUp = false; c.guard = false; }
  // it goes up on one roll after each swing of its own (or chain of them, once the moment to go on from a landed one has passed), if the one it fights could cut it from where they are
  if (s.arc) a.swungT0 = s.arc.t0; else if (a.swungT0 != null && a.heldT0 !== a.swungT0 && !chainOpen(s)) { a.heldT0 = a.swungT0; const o = a.target;
    if (BOT_SWING.hold[k] > 0 && s.staggerT <= W.time && o && isActive(o) && !o.dormant && o.blade && o.hand === 'blade' && o.staggerT <= W.time && o.pos.distanceToSquared(s.pos) < sq(R + swordOf(W) + BOT_SWING.pad) && rand() < BOT_SWING.hold[k]) {
      setAim(c, _sp.subVectors(o.pos, _sg).normalize()); c.guard = true; a.guardUp = a.holding = true; a.holdT = W.time + BOT_SWING.holdFor[k]; a.parry = null; return; } }
  if (!e) { a.parry = null; if (a.guardUp) { a.guardUp = false; c.guard = false; } }
  else {
    if (!a.parry || a.parry.id !== e.id || a.parry.t0 !== e.arc.t0) { const r = rand(); a.parry = { id: e.id, t0: e.arc.t0, at: W.time + BOT_SWING.react[k] + rand(BOT_SWING.reactVar[k]), what: r < BOT_SWING.answer[k] ? 'cut' : r < BOT_SWING.answer[k] + BOT_SWING.guard[k] ? 'guard' : null }; }
    const p = a.parry; if (p.what && W.time < p.at) return; // it has made up its mind, and its blade waits for that
    if (p.what) {
      _sp.subVectors(e.pos, _sg).normalize();
      if (p.what === 'guard') { setAim(c, _sp); c.guard = true; a.guardUp = true; return; }
      // blade into blade: it sweeps the way theirs does, from the same side of the room, so the two cross
      p.what = null; if (s.slashCd <= 0 && s.staggerT <= W.time) { setAim(c, _sp); sweepKeys(s, _sp, _sd.fromArray(e.arc.d)); c.slash = true; a.reach = null; return; }
    }
  }
  // attack: where they will be against the hand, half a swing from now
  const t = a.target; if (!t || !isActive(t) || t.dormant) return;
  _sd.subVectors(t.vel, s.vel); _sp.subVectors(t.pos, _sg); if (_sp.lengthSq() < BOT_SWING.open * BOT_SWING.open) c.tuck = false;
  const g = s.hold ? s.holdS : s.heldBy ? s.heldBy.holdS : null;
  const ar = s.arc; if (ar && BOT_SWING.chain[k] > 0 && !ar.q && W.tick - ar.t0 >= ARC.chainFrom * arcTicks(ar)) {
    if (a.chainT0 !== ar.t0) { a.chainT0 = ar.t0; a.chainGo = rand() < BOT_SWING.chain[k]; }
    if (a.chainGo) { _sp.addScaledVector(_sd, BOT_SWING.lead * swingTicks(s) * STEP); const d = _sp.length(); if (d > 1e-6 && d < BOT_SWING.far[k] * sk + BOT_SWING.pad) { a.chainGo = false; _sp.divideScalar(d); setAim(c, _sp); c.slash = true; } }
    return;
  }
  // its swing landed before the late part: the moment after is as good, on a roll of its own
  if (!ar && BOT_SWING.follow[k] > 0 && chainOpen(s)) { const t0 = s.arcEnd.a.t0;
    if (a.followT0 !== t0) { a.followT0 = t0; a.followGo = rand() < BOT_SWING.follow[k]; }
    if (a.followGo) { _sp.addScaledVector(_sd, BOT_SWING.lead * swingTicks(s) * STEP); const d = _sp.length(); if (d > 1e-6 && d < BOT_SWING.far[k] * sk + BOT_SWING.pad) { a.followGo = false; _sp.divideScalar(d); setAim(c, _sp); c.slash = true; } return; }
  }
  if (s.arc || s.slashCd > 0 || s.staggerT > W.time || a.guardUp || (g && !(s.hold || s.heldBy).full && W.time - g.t < 1.5)) return;
  _sp.addScaledVector(_sd, BOT_SWING.lead * swingTicks(s) * STEP); const d = _sp.length(); if (d < 1e-6) return;
  if (a.reach == null) a.reach = BOT_SWING.far[k] * sk + rand(-1, 1) * BOT_SWING.misjudge[k];
  if (d > a.reach) { a.crowdT = null; return; }
  if (d < BOT_SWING.near[k] * sk) { if (a.crowdT == null) a.crowdT = W.time + BOT_SWING.crowd[k] + rand(BOT_SWING.crowdVar); if (W.time < a.crowdT) return; }
  _sp.divideScalar(d); _sd.addScaledVector(_sp, -_sd.dot(_sp)); // what is left is their drift across the look
  setAim(c, _sp); sweepKeys(s, _sp, _sd.lengthSq() > BOT_SWING.drift * BOT_SWING.drift ? _sd : null); c.slash = true; a.reach = null; a.crowdT = null;
}

/* a bot running someone down with a blade takes a line off whichever shoulder has the best of it, the way a pilot does: the same budget, the same reel, the same tell. It lets go when the
   flight points at them, and cuts as they come in reach. Only in an arena: an army in a drill holds its stars and its formation, and a line there would only throw that away */
const BOT_LINE = { cutIn: 0.35, offLine: 0.94, far: 28, near: 9, least: 8, onLine: 0.93, most: 1.1, every: 2.5 };
function botLine(s) {
  const t = s.ai.target, cmd = s.ai.cmd; if (cmd.line && !s.line) cmd.line = 0; // it has gone, or never caught: the key comes up
  if (s.zombie) return;
  // a rope on you: a blade cuts it, a moment after it bites
  const by = s.hookedBy; if (by && s.blade && !s.fr.arms && !s.carry) { if (s.ai.cutAt == null) s.ai.cutAt = W.time + BOT_LINE.cutIn + rand(BOT_LINE.cutIn); else if (W.time >= s.ai.cutAt) { s.ai.cutAt = null; _k.subVectors(by.pos, s.pos).normalize(); setAim(cmd, _k); cmd.slash = true; return; } } else s.ai.cutAt = null;
  if (!W.arena) return;
  if (s.whip && t && isActive(t)) { _k.subVectors(t.pos, s.pos); if (_k.length() < whipOf(W) + R) { _k.normalize(); setAim(cmd, _k); cmd.slash = true; } return; }
  const l = s.line;
  if (l) { const sp = s.vel.length(), far = t && isActive(t); s.ai.lineFor -= STEP; if (!far || s.ai.lineFor <= 0 || (l.t > WHIP.after && sp > WHIP.min && _k.subVectors(t.pos, s.pos).normalize().dot(s.vel) > BOT_LINE.onLine * sp)) cmd.line = 0; return; }
  if (!t || !isActive(t) || !s.blade || (s.hand !== 'blade' && W.star !== s.id) || s.contact || s.hold || s.heldBy || !canLine(s) || W.time < (s.ai.lineT || 0)) return;
  const d = s.pos.distanceTo(t.pos), sp = s.vel.length(); if (d > BOT_LINE.far || d < BOT_LINE.near || sp < BOT_LINE.least) return; s.ai.lineT = W.time + BOT_LINE.every;
  // the star nearest them that is off this flight: a line straight ahead would only go slack. It looks there and presses, as anyone has to
  // (the stars whose middle is within a rope's range: those of the grid's square round it, in order, grid.js)
  const range = ropeRangeOf(W), list = near(gridOf(W), s.pos.x - range - 0.01, s.pos.z - range - 0.01, s.pos.x + range + 0.01, s.pos.z + range + 0.01, _lineNear);
  let best = null, bd = Infinity; for (let j = 0; j < list.length; j++) { const st = W.stars[list[j]]; _k.subVectors(st.c, s.pos); const r = _k.length(); if (r > range || r < BOT_LINE.near || _k.dot(s.vel) > BOT_LINE.offLine * r * sp) continue; const m = st.c.distanceToSquared(t.pos); if (m < bd) { bd = m; best = st; } }
  if (best) { _k.subVectors(best.c, s.pos).normalize(); setAim(cmd, _k); cmd.line = rand() < 0.5 ? -1 : 1; s.ai.lineFor = BOT_LINE.most; }
}

// how a soldier holds its body. A human-commanded army fights the enemy's-gate-is-down way, feet
// toward the enemy gate; AI armies stand "upright" toward the room's +Y, or feet toward us in cover
export function faceBody(s) {
  const a = s.army, c = s.ai.cmd;
  if (a.commander === 'human') _fu.set(0, 0, -Math.sign(enemyGateZ(a.side)));
  // (the 120 m rooms are balanced on a cover army standing head first, where a frontal hit is a head hit)
  else { _fu.set(0, 1, 0); if (a.doctrine === 'cover') _fu.set(0, 0, (H > 60 ? -1 : 1) * Math.sign(enemyGateZ(a.side))); }
  if (W.gravity) _fu.set(0, 1, 0); // where there is a ground, heads are up
  const t = s.ai.target;
  if (t) _v.subVectors(t.pos, s.pos); else if (s.vel.lengthSq() > 0.5) _v.copy(s.vel); else _v.set(0, 0, Math.sign(enemyGateZ(a.side)));
  const l = _v.length(); if (l > 1e-6) { _v.divideScalar(l); setAim(c, _v); } // it looks the way it faces
  if (Math.abs(_v.dot(_fu)) > 0.95) _v.set(1, 0, 0);
  quatFromUpFwd(_fq, _fu, _v); setPose(c, _fq);
}
const _fu = V3(), _fq = new THREE.Quaternion();

// a toon on the star it was ordered to: the order is done, and nothing about the cover point is worth leaving the star for. It goes round it by hand, or stays
const onOrdered = s => !!(s.ai.on && s.contact && s.contact.star === s.ai.on);
function seek(s, goal, arrive = 2.4) {
  if (!goal || s.ai.coil) return;
  const d = s.pos.distanceTo(goal);
  if (s.absorb || s.swing) return onOrdered(s) ? undefined : foldOrKick(s, goal, d, arrive);
  const c = s.ai.cmd;
  if (s.contact) {
    if (d <= arrive) { noMove(c); return; } // (holding on: settle sees to it)
    _v2.subVectors(goal, s.pos).divideScalar(d); const along = _v2.dot(s.contact.n);
    if (onOrdered(s)) { if (s.fr.legs || along < 0.35) crawlOn(s, _v2); else noMove(c); return; }
    // flying past a surface: off this line, kick off it in passing; on it, leave it alone
    if (flows(s) && !s.grab && !s.crawl && s.vel.lengthSq() > CATCH_SPEED * CATCH_SPEED && d > (arrive < 1 ? FLOW.near : FLOW.far)) {
      if (_v2.dot(s.vel) / s.vel.length() >= FLOW.onLine) return;
      if (canChain(s)) { moveToward(s, goal); return; }
    }
    // a goal along the surface within reach: crawl to it hand over hand. Otherwise push off toward it (legs needed)
    if (d < 16 && along < 0.35) crawlOn(s, _v2);
    else if (!s.fr.legs) { noMove(c); moveToward(s, goal); }
    else crawlOn(s, _v2); // frozen legs: crawl is all that is left
    return;
  }
  flyOn(s, goal, d);
  s.ai.jet = !s.zombie && !s.ai.lockLead && d > FLOW.far; if (s.ai.jet) pathDir(s, goal, s.ai.jetDir || (s.ai.jetDir = V3()));
  if (s.vel.lengthSq() < 0.04) {
    // drifting with nothing to push against and truly stalled in the void: the jets toward the nearest wall, or, with none left, the blade the other way for what its recoil gives
    s.driftT += 0.3; if (s.driftT > 6) { s.driftT = 0; _v.copy(s.pos).normalize(); if (s.trim > 0) { s.ai.jet = true; (s.ai.jetDir || (s.ai.jetDir = V3())).copy(_v); } else if (s.blade && !s.fr.arms && !s.carry) { setAim(c, _v.negate()); c.throw = true; } }
  } else s.driftT = 0;
}

// nothing to shoot at from the back of a star for a while: round to its rim, a slot of its own, to see what there is
const PEEK_AFTER = 5;
const peeking = s => !s.ai.target && W.time - (s.ai.sawT ?? 0) > PEEK_AFTER;
function rimOf(star, i) {
  const a = i * 2.399963, x = dcos(a), y = dsin(a), ax = Math.abs(x), ay = Math.abs(y);
  if (star.s) { const k = (star.s + (R + 0.05) * Math.sqrt(3)) / (ax + ay); return V3(star.c.x + x * k, star.c.y + y * k, star.c.z); }
  const k = Math.min((star.h.x + R + 0.05) / (ax || 1e-6), (star.h.y + R + 0.05) / (ay || 1e-6)); return V3(star.c.x + x * k, star.c.y + y * k, star.c.z);
}
const holdStar = (s, star, fromZ, slot) => peeking(s) ? rimOf(star, slot + s.toon * 3) : coverPointForStar(star, fromZ, slot);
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
    const o = army.orders[t]; o.kind = kind; o.t = W.time; o.by = by ? by.id : null; o.given = true; o.lost = null;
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
  }
  if (a.mopUp && !o.given) { because(s, 'mop-up'); return mopUpGoal(s); } // a player's own order outranks the hunt: only the toons he has not ordered go looking
  s.ai.cmd.tuck = true;
  // (star: the one it was sent to, where it then stays: seek. Only for an order a player gave: the opening posture flies as it always has)
  if (o.kind === 'spread' && o.stars && o.stars.length) { const st = o.stars[(s.idx + s.toon) % o.stars.length]; return { goal: coverPointForStar(st, egz, s.idx * 2), arrive: 2.2, star: o.given ? st : null }; }
  const st = o.star || W.cover[0]; return { goal: holdStar(s, st, egz, s.idx), arrive: 2.2, star: o.given ? st : null };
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
  for (let i = 0; i < 9; i++) { const a = i === 0 ? 0 : (i - 1) / 8 * Math.PI * 2 + 0.4, k = i === 0 ? 0 : 0.2 + (i % 2) * 0.2; _e.copy(_wd).addScaledVector(_wp, dcos(a) * k).addScaledVector(_v2, dsin(a) * k).normalize();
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
    let starTarget = T.star; T.why = mayAdvance ? 'stay' : 'settling';
    if (role === 'guard') {
      // guards leave the gate when a big threat is seen far away and nothing is near the gate
      if (nearGate) c.guardsOut = false;
      else if (!stale && c.intelN >= 5 && c.intel.distanceTo(ownGate) > 45 * k && c.intel.distanceTo(ownGate) < 85 * k && W.time > 20) { if (!c.guardsOut) { c.guardsOut = true; if (W.time - c.guardsLogT > 20) { log(`${a.name} guards leave their gate`, 'enemy'); c.guardsLogT = W.time; } } }
      T.why = c.guardsOut ? 'guards-chase' : 'guard-gate'; starTarget = c.guardsOut ? nearestStar(c.intel, st => Math.abs(st.c.z - c.intel.z) < 40 * k) : nearestStar(V3(0, 0, ownZ + f * 14));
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

function aiArmyGoal(s) {
  if (s.ai.lockLead) return because(s, 'join-block') && { goal: s.ai.lockLead.pos.clone(), arrive: 3 }; // gathering on the block's leader
  if ((s.ai.lockHold || 0) > W.time) return because(s, 'lead-block') && { goal: s.pos.clone(), arrive: 99 }; // and the leader stays put for them
  const st = s.ai.star, foeZ = enemyGateZ(s.army.side), f = Math.sign(foeZ);
  if (st) { because(s, 'squad-star'); s.ai.cmd.tuck = false; return { goal: holdStar(s, st, foeZ, s.idx), arrive: 2.2 }; }
  // no star assigned: drive straight toward the enemy gate wall in a line, which is what a conventional army does
  because(s, 'straight-at-gate'); const k = s.idx; return { goal: V3((k % 4 - 1.5) * 3 + s.toon * 2, ((k >> 2) - 0.5) * 3 + (s.toon - 2) * 4, foeZ - f * (R + 0.5)), arrive: 3 };
}

/* ---- arena bots and the Drift ---- */
// the point on an octahedron's surface along direction (x, y, z) from its centre, a body's radius off the face
export function onOcta(st, x, y, z) { const k = st.s / (Math.abs(x) + Math.abs(y) + Math.abs(z)) + (R + 0.05) * Math.sqrt(3) / (Math.abs(x) + Math.abs(y) + Math.abs(z)); return V3(st.c.x + x * k, st.c.y + y * k, st.c.z + z * k); }
const _e = V3(), _a = V3();
// close enough to cut: cut. A blade in hand and a target at throwing range: sometimes, throw it, leading the target
function bladeWork(s, t) {
  _e.copy(s.pos).addScaledVector(s.up, EYE); const d = t.pos.distanceTo(_e);
  // a bot draws when it is close, and goes back to the gun when the fight opens up again
  const c = s.ai.cmd;
  // (the star's hands are starHands')
  const gun = firearmOf(W, s); if (!gun && !s.zombie && s.blade && s.hand && s.hand !== 'blade' && W.ammo != null && W.star !== s.id) c.swap = true; // (magazines: nothing left for it, so the blade)
  if (!s.zombie && s.blade && gun && W.star !== s.id) { if (d < R + swordOf(W) + 0.5 ? s.hand !== 'blade' : d > R + swordOf(W) + 2 && s.hand !== gun) c.swap = true; }
  const real = (W.swing || TUNE.swing > 0) && !s.zombie; // the real swing: swingFight times the cut and the guard, every tick
  if (!real && d < R + (s.zombie ? BLADE.reach : swordOf(W)) - 0.2 && s.slashCd <= 0 && (s.blade || s.zombie) && !s.carry) { setAim(c, _a.subVectors(t.pos, _e).normalize()); c.slash = true; return true; }
  // a bot with its blade out keeps it up at whoever is close enough to cut it: between its own cuts, and as someone with a blade or claws comes in
  if (s.blade && !s.zombie && !s.carry && s.hand === 'blade' && d < R + swordOf(W) + 1.5 && (real ? t.zombie : s.slashCd > 0 || t.zombie || (t.blade && t.hand === 'blade'))) { setAim(c, _a.subVectors(t.pos, _e).normalize()); c.guard = true; return true; }
  if (s.blade && !s.zombie && !s.carry && W.star !== s.id && d > 6 && d < 22 && rand() < (W.arena ? 0.05 : 0.006) && los(_e, t.pos)) { // (the star keeps its blade for cuts)
    setAim(c, _a.copy(t.pos).addScaledVector(t.vel, d / BLADE.speed).sub(_e).normalize()); c.throw = true; s.ai.cd = Math.max(s.ai.cd, 0.6); return true;
  }
  return false;
}
// in a world with a star (constants.STAR) or grenades for everyone (weapons.botsThrow) a suit with grenades and no pilot throws its grenades as a pilot does: the swap key until one is in its hand, a think at a time, then the trigger where the target will be
function lob(s, t) {
  const a = s.ai, c = a.cmd, star = W.star === s.id; if (!botsThrow(W) || !(s.grenades > 0) || s.carry || s.zombie) { a.lob = false; return false; }
  if (star) { if (!a.lob) { if (W.time < (a.lobT || 0)) return false; a.lobOn = bunch(s); if (!a.lobOn) return false; a.lob = true; } t = isActive(a.lobOn) ? a.lobOn : t; }
  const d = t.pos.distanceTo(s.pos);
  if (!star && !a.lob) { if (W.time < (a.lobT || 0) || d < STAR.lob[0] || d > STAR.lob[1] || rand() >= STAR.lobChance || !los(s.pos, t.pos)) return false; a.lob = true; }
  if (s.hand !== 'grenade') { c.swap = true; return true; }
  _e.copy(s.pos).addScaledVector(s.up, EYE); setAim(c, _a.copy(t.pos).addScaledVector(t.vel, d / GRENADE.speed).addScaledVector(s.vel, -d / GRENADE.speed).sub(_e).normalize()); c.fire = true; a.lob = false; a.lobT = W.time + (star ? STAR.lobWait : STAR.lobEvery); return true;
}
// two of the other side close together, in sight and in a throw's range of the star: the nearer to it of the nearest such pair, or null
function bunch(s) {
  const list = enemyList(s.army); let best = null, bd = Infinity;
  for (const e of list) { if (!isActive(e)) continue; const d = e.pos.distanceTo(s.pos); if (d < STAR.lobAt[0] || d > STAR.lobAt[1] || d >= bd) continue;
    if (list.some(o => o !== e && isActive(o) && o.pos.distanceToSquared(e.pos) < STAR.bunch * STAR.bunch) && los(s.pos, e.pos)) { bd = d; best = e; } }
  return best;
}
/* the star's hands, every tick (constants.STAR): a cut at whoever of the other side is inside the blade's reach as it passes, and the weapon for the moment put in its hand by the swap key, a press a tick */
function starHands(s) {
  const c = s.ai.cmd, t = s.ai.target; if (s.fr.arms || s.carry || s.full) return;
  _e.copy(s.pos).addScaledVector(s.up, EYE); const reach = R + swordOf(W) - 0.2;
  if (s.blade && s.slashCd <= 0) { let o = null, bd = reach * reach; for (const e of enemyList(s.army)) { if (!isActive(e)) continue; const d2 = e.pos.distanceToSquared(_e); if (d2 < bd) { bd = d2; o = e; } }
    if (o) { setAim(c, _a.subVectors(o.pos, _e).normalize()); c.slash = true; c.fire = false; return; } }
  const d = t && isActive(t) ? t.pos.distanceTo(_e) : Infinity;
  let want = s.ai.lob && s.grenades > 0 ? 'grenade' : s.blade && d < reach + STAR.draw ? 'blade' : d < STAR.gunIn ? 'gun' : 'm24';
  if (!carries(W, want, s)) want = firearmOf(W, s) || s.hand; // (a star given other arms: the firearm it has)
  if (s.hand !== want && !s.stowed && !c.fire) c.swap = true; // (a trigger already pressed this tick is pulled first: the swap waits a tick)
}
/* where the star goes (constants.STAR): from perch to perch, a shot or two from each, and now and then a launch straight past an enemy that carries the blade by it; shot at, it leaves at once */
const _tg = V3(), _tn = V3(), _tv = V3();
function starGoal(s) {
  const a = s.ai, shot = W.time - (a.shotT ?? -9) < STAR.flinch, here = s.contact && s.contact.star;
  // wherever a flight sets it down is its perch, as long as that is not their gate: a rifle's kick and a rope take it off the line it left on
  if (!s.contact) a.flew = true; else if (a.flew && s.grab && a.hunt && !a.passing && s.pos.distanceToSquared(_tg.set(0, 0, GATE_Z[1 - s.army.side])) > STAR.gateOff * STAR.gateOff) { a.flew = false; a.hunt = s.pos.clone(); }
  const on = !!a.hunt && !a.passing && !!s.contact && s.pos.distanceToSquared(a.hunt) < STAR.onPerch * STAR.onPerch;
  if (on && a.perchT == null) { a.perchT = W.time; a.perchShots = 0; }
  // on its perch: it stays for a shot or two, unless it is fired at
  // (its hand stays closed on it: a rifle fired from an open hand kicks the shooter off)
  if (on) { if (!(a.shotT > a.perchT && W.time - a.perchT >= STAR.nerve) && a.perchShots < STAR.shots && W.time - a.perchT < a.stay) { if (!bodyInReach(s)) a.press = true; return { goal: s.pos.clone(), arrive: 99 }; } }
  else if (a.hunt && W.time <= a.huntT) return { goal: a.hunt, arrive: 2.4 };
  const foes = enemyList(s.army).filter(isActive); if (!foes.length) return null;
  const gate = _tg.set(0, 0, GATE_Z[1 - s.army.side]), off2 = STAR.gateOff * STAR.gateOff, edge = !shot && !s.fr.legs && !s.fr.head && !s.fr.torso; a.perchT = null; a.passing = false; a.flew = false;
  // the pass, now and then: straight at where the nearest will be, a blade's length to one side, and on beyond it; never into their gate
  if (edge && s.contact && s.blade && rand() < STAR.passChance) { const e = nearestFoe(s), d = e.pos.distanceTo(s.pos);
    if (d < STAR.passIn && d > STAR.pass && e.pos.distanceToSquared(gate) > off2 && los(s.pos, e.pos)) { const p = _tv.copy(e.pos).addScaledVector(e.vel, d / PUSH_MAX); _tn.subVectors(p, s.pos).normalize(); const side = V3().crossVectors(_tn, s.up); if (side.lengthSq() < 0.01) side.set(1, 0, 0);
      const goal = p.clone().addScaledVector(_tn, STAR.beyond).addScaledVector(side.normalize(), STAR.aside); if (goal.distanceToSquared(gate) > off2) { a.hunt = goal; a.huntT = W.time + STAR.passFor; a.passing = true; return { goal, arrive: 2.4 }; } } }
  // the next perch: the rim of a star a launch away, off their gate, no enemy inside the rifle's distance of it and as many in its sight as can be
  // (the face of the star that looks at them: coverPointForStar's is the one away from the z it is given, so it is given theirs mirrored)
  let best = null, bs = -Infinity, fz = 0; for (const e of foes) fz += e.pos.z / foes.length;
  for (const st of W.cover) { if (st === here) continue; const p = coverPointForStar(st, 2 * st.c.z - fz, s.idx + st.i), L = p.distanceTo(s.pos); if (L < STAR.hopLen[0] || L > STAR.hopLen[1] || p.distanceToSquared(gate) < off2) continue;
    let dn = Infinity, see = 0; for (const e of foes) { const d = e.pos.distanceTo(p); if (d < dn) dn = d; if (see < STAR.see && d >= STAR.stand[0] && d <= STAR.stand[2] && los(p, e.pos)) see++; } if (dn < STAR.stand[0]) continue;
    const sc = see * STAR.seeW - Math.max(0, dn - STAR.stand[1]) * STAR.farW - (los(s.pos, p) ? 0 : STAR.blindW) + rand() * STAR.whim; if (sc > bs) { bs = sc; best = p; } }
  if (!best) { const e = nearestFoe(s), st = nearestStar(_v.lerpVectors(s.pos, e.pos, STAR.back), x => x !== here); best = st ? coverPointForStar(st, e.pos.z, s.idx) : s.pos.clone(); }
  a.hunt = best; a.huntT = W.time + STAR.fly; a.stay = STAR.hop[0] + rand(STAR.hop[1]); return { goal: best, arrive: 2.4 };
}
// the Drift smells the living: the nearest survivor anywhere in the room, no line of sight needed
function nearestFoe(s, maxD = Infinity) {
  let best = null, bd = maxD * maxD; for (const e of enemyList(s.army)) { if (!isActive(e)) continue; const d2 = e.pos.distanceToSquared(s.pos); if (d2 < bd) { bd = d2; best = e; } }
  return best;
}
function arenaGoal(s) {
  if (s.zombie) { const t = s.ai.target; because(s, 'smells-you'); return t ? { goal: _v.copy(t.pos).addScaledVector(t.vel, 0.5).clone(), arrive: 0.3 } : { goal: V3(0, 0, 0), arrive: 6 }; }
  if (W.star === s.id && !s.carry) { s.ai.cmd.tuck = true; return starGoal(s); } // the star hunts whatever the mode; with a flag in its hands it takes it home as anyone does
  if (W.arena === 'ctf') return ctfGoal(s);
  if (W.arena === 'survival') return survivorGoal(s);
  return huntGoal(s);
}
function huntGoal(s) {
  const t = s.ai.target; s.ai.cmd.tuck = true;
  if (t && s.contact) {
    const d = t.pos.distanceTo(s.pos);
    // sometimes a bot with its blade charges a close target instead of trading shots
    if (W.time > (s.ai.rushT || 0) + 5 && d < 50) { if (rand() < 0.7) s.ai.rushT = W.time; else s.ai.rushT = W.time - 4; }
    if (W.time - (s.ai.rushT || -9) < 5 && d < 55) return because(s, 'rush') && { goal: t.pos.clone().addScaledVector(t.vel, d / RUSH.lead), arrive: 0.3 };
    if (d < 22) return because(s, 'firefight') && { goal: s.pos.clone(), arrive: 99 }; // in a firefight: hold on and shoot
  }
  if (!s.ai.hunt || W.time > s.ai.huntT || s.pos.distanceTo(s.ai.hunt) < (s.absorb ? FLOW.far : 2.6)) { // landing by the star it was after: the next one, without stopping
    const e = nearestFoe(s); if (!e) return null;
    const st = nearestStar(_v.lerpVectors(s.pos, e.pos, 0.6), x => x !== (s.contact && s.contact.star));
    s.ai.hunt = st ? coverPointForStar(st, e.pos.z, s.idx) : e.pos.clone(); s.ai.huntT = W.time + 5 + rand(3);
  }
  because(s, 'star-toward-them'); return { goal: s.ai.hunt, arrive: 2.4 };
}
function ctfGoal(s) {
  const side = s.army.side, mine = W.flags[side], theirs = W.flags[1 - side]; s.ai.cmd.tuck = true;
  if (theirs.carrier === s) return because(s, 'flag-home') && { goal: mine.home, arrive: 0.3 };
  const defender = s.idx % 3 === 2;
  if (mine.state === 'carried' && (defender || mine.carrier.pos.distanceTo(s.pos) < 30)) { const c = mine.carrier; because(s, 'stop-thief'); return { goal: c.pos.clone().addScaledVector(c.vel, 0.6), arrive: 0.3 }; }
  if (mine.state === 'loose' && (defender || mine.pos.distanceTo(s.pos) < 40)) return because(s, 'our-flag-loose') && { goal: mine.pos.clone(), arrive: 0.2 };
  if (!defender) {
    if (theirs.state === 'carried') { const c = theirs.carrier, k = s.idx; because(s, 'escort'); return { goal: c.pos.clone().add(V3((k % 2 ? 1 : -1) * 4, (k % 3 - 1) * 4, 0)), arrive: 3 }; } // escort
    if (s.ai.target && s.contact && s.ai.target.pos.distanceTo(s.pos) < 20 && rand() < 0.5) return because(s, 'firefight') && { goal: s.pos.clone(), arrive: 99 };
    because(s, 'take-flag'); return { goal: theirs.pos.clone(), arrive: 0.2 };
  }
  because(s, 'guard-flag'); const st = nearestStar(_v.copy(mine.home).setZ(mine.home.z * 0.7)) || W.cover[0];
  return { goal: coverPointForStar(st, enemyGateZ(side), s.idx), arrive: 2.2 };
}
// the six faces of the fort, a slot each; a frozen teammate close by and no Drifter on top of them: go thaw them
function fortPoint(st, i) {
  if (st.s) { const a = i * 2.399963, y = 1 - 2 * ((i % 8) + 0.5) / 8; return onOcta(st, dcos(a) * Math.sqrt(1 - y * y), y, dsin(a) * Math.sqrt(1 - y * y)); } // a point on the fort, round it by the golden angle
  const face = (i + 1) % 6, axis = face >> 1, sg = face % 2 ? 1 : -1, p = st.c.clone();
  p.setComponent(axis, st.c.getComponent(axis) + sg * (st.h.getComponent(axis) + R + 0.05)); return p;
}
function survivorGoal(s) {
  s.ai.cmd.tuck = true;
  let mate = null, md = 35 * 35; for (const m of s.army.soldiers) if (m !== s && m.outT != null) { const d2 = m.pos.distanceToSquared(s.pos); if (d2 < md) { md = d2; mate = m; } }
  if (mate) {
    if (md < REVIVE_REACH * REVIVE_REACH) { const o = bodyInReach(s); if (s.ai.cmd.grab || !o || o.full) s.ai.helpT = W.time + 0.5; } // holding on beside them is what thaws them
    const z = nearestFoe(mate, 10); if (!z) return because(s, 'thaw-mate') && { goal: mate.pos.clone(), arrive: 1.6 };
  }
  because(s, 'hold-fort'); return { goal: fortPoint(W.stars[0], s.idx), arrive: 2.2 };
}

// a bot's clinch on a live enemy. Weightless, a cut from a grip only reels the body it holds (blade.js, ARC.fly): the cut that once ended a clinch no longer does, and a held enemy that shoves off is caught again by the hand still closed.
// So the bot lets go once the body has reeled in its grip (its mind may look only after the reel is over), or once it has held that enemy `most` seconds all told (grips of the same body less than `gap` seconds apart are one clinch), and takes no new one for `after` seconds
const CLINCH = { most: HOLD.clinch, gap: 0.5, after: 3 };
// out of a grip with a shove off the other body, toward where this one was going if it can
function shoveOff(s, o) {
  const d = _kn.subVectors(s.pos, o.pos).normalize(); if (s.ai.goal) { _k.subVectors(s.ai.goal, s.pos); if (_k.lengthSq() > 1) d.copy(_k).normalize(); }
  if (s.fr.legs) return false;
  if (s.hold && s.contact) s.ai.letGo = true; // (with a surface underfoot a push goes off that: the hands have to open)
  return sendPush(s, d, KICK_POWER, true);
}
/* hands on: a bot in reach of an enemy may clinch it, one fighting near a frozen body may take it for a shield, and one
   in somebody's grip fights its way out. Clinches are short and have a cooldown, so a fight cannot turn into a tumbling heap */
function handToHand(s) {
  if (s.heldBy) { const by = s.heldBy; if (W.time - by.holdS.t > 1.2 && rand() < 0.4) shoveOff(s, by); return true; }
  if (s.fr.arms || s.carry || s.block) return false;
  const t = s.ai.target, helping = W.time < (s.ai.helpT || 0);
  if (s.hold) {
    if (helping) return false;
    if (!s.hold.full && !s.hold.orb && s.hold.army.side !== s.army.side) { const o = s.hold;
      if (s.ai.clinchOn !== o.id || W.time - s.ai.clinchSeen > CLINCH.gap) { s.ai.clinchOn = o.id; s.ai.clinchFrom = W.time; } s.ai.clinchSeen = W.time;
      if (o.staggerT > s.holdS.t || W.time - s.ai.clinchFrom > CLINCH.most) { s.ai.letGo = true; s.ai.clinchT = Math.max(s.ai.clinchT || 0, W.time + CLINCH.after); return false; } }
    if (!t || s.hold.army.side === s.army.side && !s.hold.full || (s.hold.full && (W.time - s.holdS.t > 8 || t.pos.distanceTo(s.pos) >= 40))) s.ai.letGo = true;
    else if (!s.hold.full && !s.hold.orb && !s.fr.legs && s.holdS.until - W.time < 0.25) shoveOff(s, s.hold); // the grip is about to give: leave on your own terms, not adrift
    return false;
  }
  if (W.time < (s.ai.clinchT || 0)) return false;
  // (a grab closes on whoever is nearest, for anyone: this is a press only if that is who it wants)
  if (t && isActive(t) && !t.heldBy && !t.hold && t.pos.distanceTo(s.pos) < BODY_REACH && rand() < (W.arena ? 0.5 : 0.3)) { if (bodyInReach(s) === t) s.ai.press = true; s.ai.clinchT = W.time + (W.arena ? 6 : 10); return false; }
  if (t && t.pos.distanceTo(s.pos) < 40) { const o = bodyInReach(s); if (o && o.full && !o.heldBy) { s.ai.press = true; s.ai.clinchT = W.time + 3; } }
  return false;
}
// blades only: there is nothing to do but close, and the unarmed go for the nearest blade first, loose or on a frozen body
function meleeGoal(s) {
  s.ai.cmd.tuck = true;
  if (!s.blade) { let best = null, bd = Infinity; for (const b of W.blades) { if (b.state === 'fly') continue; const d = b.pos.distanceToSquared(s.pos); if (d < bd) { bd = d; best = b; } } const o = armedBody(s, best ? Math.sqrt(bd) : Infinity); if (o) best = o; if (best) return because(s, 'find-blade') && { goal: best.pos.clone(), arrive: 0.5 }; }
  const t = nearestFoe(s); if (!t) return null; const d = t.pos.distanceTo(s.pos);
  because(s, 'close-in'); return { goal: t.pos.clone().addScaledVector(t.vel, d / 9), arrive: 0.3 };
}
// anywhere else, only an armed body close by and in sight is worth the detour
function lootGoal(s) {
  if (s.blade || (armsOf(W, s) === 'blades' && W.arena !== 'ctf')) return null;
  const o = armedBody(s, W.arena ? LOOT_SEEK : LOOT_SEEK_DRILL); return o && los(s.pos, o.pos) ? { goal: o.pos.clone(), arrive: 0.5 } : null;
}

/* hands: what a body does between thoughts, every tick */
// a surface in hand within reach of the goal: stop on it. A crawl stopped is a hold, and takes no grab: a grab beside a teammate would close on them
function settle(s) {
  const c = s.ai.cmd, g = s.ai.goal;
  if (s.ai.nudge) { s.ai.nudge = false; c.move[1] = 0; return; }
  if (!g || !s.contact || s.grab || s.crawl || c.move[0] || c.move[1] || c.push || s.fr.legs || s.pushCd > 0 || s.absorb || s.swing || s.heldBy || s.block || s.hold || s.ai.coil) return;
  const r = Math.max(s.ai.arrive || 2.4, 4); if (s.pos.distanceToSquared(g) >= r * r || s.vel.lengthSq() > PILOT_CRAWL * PILOT_CRAWL) return;
  c.move[1] = 0.2; s.ai.nudge = true;
}
// a fold is braked with the hands out, unless that would close on someone. They come in just before it ends: the fold hands the surface over, and a button let go after that would let it go
function foldHands(s) {
  const c = s.ai.cmd, a = s.absorb;
  if (!a) { s.ai.folding = false; return; }
  if (!s.ai.folding) { s.ai.folding = true; s.ai.think = Math.min(s.ai.think, FLOW.react + rand(0.06)); s.ai.brake = !bodyInReach(s); } // a landing is worth a thought right away: the fold is over before the next one would come round
  c.grab = s.ai.brake && a.t + 1.5 * STEP < a.T;
}
/* a bot and the machine gun (constants.MG.bot), a think at a time. On it: a burst at the enemy the gun has (gunTarget: anywhere round it), from the muzzle and a little off, the same way off for the whole burst,
   which follows him (gunHands), and held while one of its own side is in the line; the gun is left to cool before it jams; and with nobody to shoot at for a while it gets off, and stays off for a while.
   Off it: the nearest free bot of its side within MG.bot.seek of a free gun's seat goes there and takes it with the action. True: the gun has this think, and nothing else moves the bot */
const _g1 = V3();
// the enemy a gun is put on: the nearest that can fight (one just thawed back in is left alone) within MG.bot.range of its muzzle, at any bearing round it, not under its mount, with nothing between them
function gunTarget(s, g) {
  let best = null, bd = sq(MG.bot.range);
  for (const e of enemyList(s.army)) { if (!isActive(e) || e.dormant || e.shieldT > W.time) continue; const d2 = e.pos.distanceToSquared(g.muzzle);
    if (d2 < bd && _g1.subVectors(e.pos, g.muzzle).dot(g.up) > MG.low * Math.sqrt(d2) && los(g.muzzle, e.pos)) { bd = d2; best = e; } }
  return best;
}
// where the gun points at him: at his body, the burst's error added (metres at his distance)
const gunAimAt = (s, g, t, out) => out.copy(t.pos).add(s.ai.gunErr).sub(g.muzzle).normalize();
function gunner(s) {
  const c = s.ai.cmd, B = MG.bot;
  if (s.mount != null) {
    const g = W.guns[s.mount], t = gunTarget(s, g); noMove(c); s.ai.goal = null; s.ai.coil = null; s.ai.gunAt = null; if (s.ai.gunOn == null) s.ai.gunOn = W.time;
    // its turn at the gun is over, or a player has given its toon an order since it sat down: off it, whoever is in its sights, and not back for a while (the gun is one soldier's work in a fight, not the fight)
    if (W.time - s.ai.gunOn > B.stint || (underOrders(s) && s.army.orders[s.toon].given && s.army.orders[s.toon].t >= s.ai.gunOn)) { c.use = true; s.ai.gunOn = null; s.ai.gunCd = W.time + B.again; return true; }
    if (t) { s.ai.gunT = W.time;
      if (g.jam <= 0 && g.heat < B.hot) { const k = t.pos.distanceTo(g.muzzle) * (B.err + B.perSpeed * t.vel.length()) * Math.PI / 180; (s.ai.gunErr || (s.ai.gunErr = V3())).set(gauss() * k, gauss() * k, gauss() * k);
        setAim(c, gunAimAt(s, g, t, _g1)); if (!gunOnFriend(s, g, _g1)) { s.ai.gunAt = t; s.ai.burstT = W.time + B.burst; } } }
    else if (W.time - (s.ai.gunT ?? -1e9) > B.leave) { c.use = true; s.ai.gunOn = null; s.ai.gunCd = W.time + B.again; }
    return true;
  }
  if (W.time < (s.ai.gunCd || 0) || !canMount(s)) return false;
  // (an order of a player's is not left for a gun across the room)
  const reach = underOrders(s) && s.army.orders[s.toon].given ? B.ordered : B.seek;
  for (const g of W.guns) { if (g.by != null) continue; const d = s.pos.distanceTo(g.seat); if (d > reach) continue;
    if (s.army.soldiers.some(m => m !== s && m.pilot == null && isActive(m) && !m.carry && !(W.time < (m.ai.gunCd || 0)) && m.pos.distanceTo(g.seat) < d)) continue; // one of a side goes for it: the nearest that may (one whose turn is just over does not keep the others off it)
    if (d <= MG.reach) { c.use = true; s.ai.gunT = s.ai.gunOn = W.time; noMove(c); return true; }
    s.ai.goal = (s.ai.gunGoal || (s.ai.gunGoal = V3())).copy(g.seat); s.ai.arrive = MG.reach - 1; seek(s, s.ai.goal, s.ai.arrive); return true; }
  return false;
}
// a gunner's hands, every tick: the trigger stays down through its burst and the gun follows the one it is on, but not while one of its own side is in the line, and nothing it was coiling pushes it off the gun
function gunHands(s) {
  const c = s.ai.cmd, g = W.guns[s.mount], t = s.ai.gunAt; c.push = null; s.ai.coil = null;
  if (!t || !(W.time < (s.ai.burstT || 0)) || g.heat >= MG.bot.hot) return; if (!isActive(t) || !los(g.muzzle, t.pos)) { s.ai.gunAt = null; return; } // (Out, or gone behind something: the burst is over)
  setAim(c, gunAimAt(s, g, t, _g1)); if (!gunOnFriend(s, g, _g1)) c.fire = true;
}
/* a bot with nothing to fight with (frozen arms took it all: combat.freezePart) goes back to its own crate (crate.js) and takes what it was issued, then goes on with the fight.
   On its own gate wall it goes hand over hand to the crate, from anywhere else it flies there. True: the crate has this think. Its arms frozen, it is already on its way: its legs still push */
const _cr = V3(), _cg = V3();
// every tick, not a think at a time: one flying past its crate takes from it as it goes by, as a pilot pressing the action would
// (a bot with nothing but grenades picked up is unarmed too: it throws none where bots throw none)
const unarmed = s => isBare(s) || !!(s.kit && s.kit.every(k => k === 'grenade'));
function crateHands(s) { if (unarmed(s) && !s.fr.arms && !s.zombie && !s.orb && atCrate(W, s)) s.ai.cmd.use = true;
  else if (unarmed(s) && W.star !== s.id && !s.fr.arms && !s.zombie && !s.orb && (looseNear(s, LOOSE.reach) || lootNear(s, BODY_REACH))) s.ai.press = true;
  else if (W.mags.length && !s.fr.arms && !s.zombie && !s.orb && !s.hold && AMMO_KINDS.some(k => kitOf(s).includes(k) && dryOf(W, s, k)) && magNear(s, LOOSE.reach, kitOf(s))) s.ai.press = true; } // (a weapon loose in reach, a body to take one off, or a magazine for a gun with no rounds: Grab, as a pilot does)
// an unarmed bot goes for the nearest weapon loose in the room, or a frozen body carrying one, where it is nearer than its crate (loose.js)
function spoils(s, crate) {
  const d = crate ? s.pos.distanceTo(crate) : Infinity, l = looseNear(s, d), o = lootNear(s, d), lp = l && los(s.pos, l.pos) ? l.pos : null, op = o && los(s.pos, o.pos) ? o.pos : null;
  return lp && op ? (s.pos.distanceToSquared(lp) <= s.pos.distanceToSquared(op) ? lp : op) : lp || op;
}
function toCrate(s) {
  if (!unarmed(s) || s.zombie || s.orb) return false; const at = crateAt(W, s.army.side, _cr);
  // (the star goes back for its own arms, the rifle: constants.STAR)
  const near = !W.gravity && W.star !== s.id && spoils(s, at); if (near) { s.ai.goal = (s.ai.spoil || (s.ai.spoil = V3())).copy(near); s.ai.arrive = 1; seek(s, s.ai.goal, 1); return true; }
  if (!at) return false; const c = s.ai.cmd, z = GATE_Z[s.army.side], f = Math.sign(z);
  const goal = (s.ai.crate || (s.ai.crate = V3())).set(at.x, at.y, z - f * (R + 0.05)); s.ai.goal = goal; s.ai.arrive = CRATE.reach - 1;
  if (s.contact && s.contact.n.z * -f > 0.9 && Math.abs(s.pos.z - goal.z) < 1) { const d = s.pos.distanceTo(goal); if (d <= s.ai.arrive) noMove(c); else crawlOn(s, _cg.subVectors(goal, s.pos).divideScalar(d)); return true; } // on its own gate wall: along it
  seek(s, goal, s.ai.arrive); return true;
}
// how much slower or quicker an army shoots for a level of its own (createWorld's minds); one with none shoots as it always has
const paceOf = a => (a.level ? a.level.enemyReact : 1);
function brain(s, dt) {
  const c = s.ai.cmd;
  s.ai.cd -= dt;
  // thinking is too slow for this: a bot flying at someone reaches out the moment they are in reach
  if (W.arena && !s.hold && !s.heldBy && !s.fr.arms && !s.carry && !s.zombie && W.time - (s.ai.rushT ?? -9) < RUSH.reach && W.time >= (s.ai.clinchT || 0)) {
    const t = s.ai.target; if (t && isActive(t) && !t.heldBy && !t.hold && t.pos.distanceToSquared(s.pos) < BODY_REACH * BODY_REACH) { if (bodyInReach(s) === t) s.ai.press = true; s.ai.clinchT = W.time + 6; }
  }
  botLine(s);
  if (s.swing && !s.zombie) swingStep(s);
  foldHands(s);
  s.ai.think -= dt; if (s.ai.think > 0) return; s.ai.think = 0.28 + rand(0.14);
  s.ai.cmd.guard = false; // held only for as long as a think goes on asking for it
  s.ai.on = null; // (the star of an order, while this think's goal is that order's: toonGoal)
  if (s.zombie) {
    // no gun: find the nearest of the living and go for it, claws first
    const t = s.ai.target && isActive(s.ai.target) && W.time < (s.ai.retarget || 0) ? s.ai.target : nearestFoe(s); s.ai.target = t; s.ai.retarget = W.time + 2;
    faceBody(s);
    if (t && !s.fr.arms) bladeWork(s, t);
    const g = arenaGoal(s); s.ai.goal = g.goal; s.ai.arrive = g.arrive; seek(s, g.goal, g.arrive);
    return;
  }
  // weapon (a grapple is a struggle first: nobody gets a clean cut or shot in the first moment of one)
  const grappling = s.hold ? s.holdS : s.heldBy ? s.heldBy.holdS : null, armed = !s.fr.arms && !(grappling && !(s.hold || s.heldBy).full && W.time - grappling.t < 1.5);
  if (armed) {
    const cur = s.ai.target;
    const keep = cur === s.ai.threat ? 120 * roomK() : 65;
    s.ai.target = cur && !cur.full && cur.pos.distanceToSquared(s.pos) < keep * keep && los(s.pos, cur.pos) ? cur : acquireTarget(s);
  }
  if (s.ai.target) s.ai.sawT = W.time;
  faceBody(s); // (first: a crawl below goes by where this looks)
  const t = armed && s.ai.target;
  if (s.mount == null && toCrate(s)) { because(s, 'rearm'); return; }
  if (W.guns && gunner(s)) { because(s, 'machine-gun'); return; }
  if (t) {
    t.lastSeen = W.time;
    const urgent = s.army.commander === 'ai' && Math.abs(t.pos.z - GATE_Z[s.army.side]) < 12; // someone on our gate: fire as fast as aiming allows
    if (lob(s, t)) { /* a grenade is on its way to the hand, or out of it */ }
    else if (!bladeWork(s, t) && s.ai.cd <= 0 && s.hand && (s.hand === firearmOf(W, s) || (W.star === s.id && s.hand === 'gun')) && !c.swap && s.staggerT <= W.time && aiAim(s, t, c))
      s.ai.cd = W.star === s.id ? (s.hand === 'gun' ? 0 : (s.ai.perchShots = (s.ai.perchShots || 0) + 1, STAR.cd[0] + rand(STAR.cd[1]))) : (W.arena ? (TUNE.arenaCd[0] + rand(TUNE.arenaCd[1])) * (W.sv ? 0.55 : 1) * paceOf(s.army) : s.army.side === 0 && s.army.commander !== 'ai' ? (TUNE.ourCd[0] + rand(TUNE.ourCd[1])) * paceOf(s.army) : s.army.reaction * (s.army.level ? s.army.level.enemyReact : W.diff.enemyReact) * (1.8 + rand(1.4))) * (urgent ? 0.45 : 1);
  }
  if (handToHand(s) || s.block) { because(s, s.block ? 'in-block' : 'held'); if (!s.grab) c.grab = false; return; }
  const spoil = lootGoal(s); if (spoil) { because(s, 'fetch-blade'); s.ai.goal = spoil.goal; s.ai.arrive = spoil.arrive; seek(s, spoil.goal, spoil.arrive); return; }
  // movement
  const g = armsOf(W, s) === 'blades' && W.arena !== 'ctf' ? meleeGoal(s) : W.arena ? arenaGoal(s) : W.star === s.id ? (because(s, 'the-star'), starGoal(s)) : s.army.commander === 'human' ? toonGoal(s) : aiArmyGoal(s);
  if (g) { const via = W.arena ? null : viaGap(s.pos, g.goal, s.toon, s.army.commander === 'ai' ? s.army : null); if (via) { g.goal = via.clone(); g.arrive = 0; } s.ai.goal = g.goal; s.ai.arrive = g.arrive; s.ai.on = g.star || null; seek(s, g.goal, g.arrive); } else { because(s, 'nothing'); s.ai.goal = null; if (!s.grab) c.grab = false; }
}
function think(s, dt) {
  const c = s.ai.cmd;
  if (s.ai.keysOut) { s.ai.keysOut = false; c.move[0] = s.ai.keys[0]; c.move[1] = s.ai.keys[1]; } // the keys that picked a sweep were for that tick only
  brain(s, dt);
  crateHands(s);
  if (W.star === s.id) starHands(s);
  if (s.ai.coil) coilStep(s, dt);
  // knees up cannot push (world.applyCommand): a bot unfolds for the coil and the push, and folds again the tick after
  if (!W.gravity) { if (s.ai.coil || c.push) { if (c.tuck) s.ai.refold = true; c.tuck = false; } else if (s.ai.refold) { s.ai.refold = false; c.tuck = true; } }
  botTrim(s, dt); settle(s);
  // sliding along the star it was sent to, too fast to crawl: the hand closes on it, to stop or swing round it (swingStep), every tick, not a think at a time: a think late is off the star
  if (onOrdered(s) && !s.swing && !s.absorb && s.vel.lengthSq() > CATCH_SPEED * CATCH_SPEED && !bodyInReach(s)) c.grab = true; // (not with a body in reach: a grab closes on the nearest)
  if (W.swing || TUNE.swing > 0) swingFight(s);
  // a grip stays closed for as long as the button is down; a bot that means to hold on keeps it down
  if (s.ai.press || W.time < (s.ai.helpT || 0) || (s.hold && !s.ai.letGo)) c.grab = true; else if (s.ai.letGo) c.grab = false;
  s.ai.press = s.ai.letGo = false;
  c.autoCatch = !!s.ai.goal && !s.fr.legs; // it catches whatever it lands on when it is going somewhere, and pushes on from there
  if (s.mount != null) gunHands(s);
}
// a tick of a bot's mind. Its dice are its own, so whoever else is thinking, or whether anyone is, changes nothing for it, and nothing for the rules' dice
export function soldierThink(s, dt) {
  if (s.pilot != null || s.army.inert || s.puppet) return; // (a sandbox puppet does only what its ops say: sandbox.js)
  const c = s.ai.cmd;
  if (s.full || (W.gravity && s.dormant)) { s.ai.coil = null; c.charge = 0; c.grab = false; c.line = 0; noMove(c); return; }
  const dice = W.rng; W.rng = s.ai.rng; if (W.gravity) forestThink(s, dt); else think(s, dt); W.rng = dice; // a room with gravity has a brain of its own: forestbot.js
  if (s.heldBy) noMove(c); // held, the move keys would twist against the grip: bots do not twist (yet), and the keys they were flying with mean nothing there
}
