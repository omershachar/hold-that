// Getting there: how a bot flies, pushes, kicks, swings round a star, crawls, trims and holds on. Given a goal it writes the command, the same one a pilot sends; it chooses nothing
import { H, enemyGateZ, R, PUSH_MIN, PUSH_MAX, CHARGE_TIME, PILOT_CRAWL, KICK_POWER, TUNE, ropeRangeOf, trimAccOf, whipOf, WHIP, STEP, SWING, V3, clamp, quatFromUpFwd, dsin, dcos } from '../constants.js';
import { W, rand } from '../ctx.js';
import { canLine } from '../line.js';
import { sweepEnv, pushExit, nearestSurface, blockingStar, bodyInReach, crawlAxes, BODY_REACH, CATCH_SPEED } from '../physics.js';
import { isActive } from '../combat.js';
import { gridOf, near } from '../grid.js';
import { _cq, FLIP_BACK, _cw, _cd, _wp, _wd, _v, _v2, _kn, _k, _kd, _lineNear, _fu, _fq } from './scratch.js';
import { chance, orderOf, CMD_FIRE } from './sense.js';
import { backIn, BOT_SWING } from './sword.js';
import { thinksNew } from './choose.js';
import { leadTime, meetBall, ballPath } from './lead.js';

export const botCommand = () => ({ q: [0, 1, 0, 0], aim: [0, 0, -1], move: [0, 0], grab: false, fire: false, tuck: false, charge: 0, autoCatch: false, trim: true, push: null, takeover: false, order: null, slash: false, throw: false, swap: false, stow: false, use: false, line: 0, guard: false });
export const setAim = (c, v) => { c.aim[0] = v.x; c.aim[1] = v.y; c.aim[2] = v.z; };
const setPose = (c, q) => { _cq.copy(q).multiply(FLIP_BACK); c.q[0] = _cq.x; c.q[1] = _cq.y; c.q[2] = _cq.z; c.q[3] = _cq.w; };
export const noMove = c => { c.move[0] = c.move[1] = 0; };
// keep the attitude something else just gave the body
export function holdPose(s) { setPose(s.ai.cmd, s.q); }
// a player gone: the brain takes the seat as they left it, looking where they looked, with no button down (a line lets go on the next tick, as it would for them)
export function handBack(s, from) {
  const c = s.ai.cmd; c.q[0] = from.q[0]; c.q[1] = from.q[1]; c.q[2] = from.q[2]; c.q[3] = from.q[3]; c.aim[0] = from.aim[0]; c.aim[1] = from.aim[1]; c.aim[2] = from.aim[2];
  noMove(c); c.grab = c.fire = c.slash = c.throw = c.swap = c.stow = c.use = c.guard = false; c.push = null; c.line = 0; c.charge = 0; s.wasGrab = false; s.ai.coil = null;
}
const powerOf = speed => clamp((speed - PUSH_MIN) / (PUSH_MAX - PUSH_MIN), 0, 1);
// (crouched by a player's order: a slower suit, every push weaker)
export function sendPush(s, dir, power, kick = false) { const c = s.ai.cmd, o = orderOf(s); if (o && o.crouch) power *= CMD_FIRE.crouchPush; c.push = { dir: [dir.x, dir.y, dir.z], power, kick }; c.grab = false; noMove(c); return true; }
// the move that crawls along dir on the surface in hand, from where this command looks
export function crawlOn(s, dir) {
  const c = s.ai.cmd; crawlAxes(c.q, c.aim, s.contact.n, _cw, _cd); const x = dir.dot(_cd), y = dir.dot(_cw), l = Math.hypot(x, y) || 1;
  const k = s.zombie ? (s.fr.legs ? DRIFT_HANDS.legs : DRIFT_HANDS.free) : 1; c.move[0] = k * x / l; c.move[1] = k * y / l; c.grab = false;
}
// how hard a bot pushes: a tap for a hop, harder for a long way, and never all it has (a full charge takes half a second it would rather be shooting in)
const HOP = { far: 80, least: 0.1, most: 0.5, nearby: 5 };
const hopSpeed = d => PUSH_MIN + (PUSH_MAX - PUSH_MIN) * (d < HOP.nearby ? 0 : clamp(d / HOP.far, HOP.least, HOP.most));
const DRIFT_COIL = 0.25; // the Drift's legs bunch before they go, whatever the push
const DRIFT_HANDS = { free: 0.7, legs: 0.5 }; // and it drags itself along, slower than a soldier's hands can: a part push on the same keys
// direction to push toward a goal, detouring around a star that blocks the straight line
function pathDir(s, goal, out) {
  out.subVectors(goal, s.pos); const d = out.length(); out.divideScalar(d);
  s.ai.looks = (s.ai.looks || 0) + 1; s.ai.blind = false; // (how often it looks for a way, and whether this look found none: for whoever measures, no rule reads them)
  const blk = blockingStar(s.pos, out, d - 0.6);
  if (!blk) { s.ai.way = null; return out; }
  if (thinksNew(s)) return wayRound(s, goal, d, out);
  // candidate waypoints just past the edges of the blocking star; pick the clear one that bends the flight the least
  const st = blk.star; let found = false, bestAng = Infinity;
  for (let a = 0; a < 3; a++) for (const sg of [-1, 1]) {
    _wp.copy(st.c); _wp.setComponent(a, st.c.getComponent(a) + sg * (st.h.getComponent(a) + R * 2.2));
    _wd.subVectors(_wp, s.pos); const wd = _wd.length(); if (wd < 1) continue; _wd.divideScalar(wd);
    if (blockingStar(s.pos, _wd, wd)) continue;
    const ang = 1 - _wd.dot(out); if (ang < bestAng) { bestAng = ang; _v.copy(_wd); found = true; }
  }
  if (found) out.copy(_v); else { s.ai.blind = true; s.ai.noWay = (s.ai.noWay || 0) + 1; out.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); }
  return out;
}
/* the new mind's way round: it looks in every direction, how far a body can fly there, and at what is left to the goal from places along that line. The shortest whole way wins, and it keeps to it for a moment instead of asking again every tick.
   hidden: metres a place is worth less when the goal cannot be flown to from it either. again: seconds it keeps a way. near: the first metres of a line that count for nothing (it has to get somewhere) */
const WAY = { looks: 48, hidden: 18, again: 0.7, near: 2.5, cuts: [0.35, 0.65, 1], most: 45 };
const _way = V3(), _wq = V3(), _wb = V3();
function wayRound(s, goal, d, out) {
  const a = s.ai; if (a.way && W.time < a.wayT && a.wayTo.distanceToSquared(goal) < 9) { _way.subVectors(a.way, s.pos); const l = _way.length(); if (l > 2 && !blockingStar(s.pos, _way.divideScalar(l), l - 0.6)) return out.copy(_way); }
  let best = Infinity;
  for (let i = 0; i < WAY.looks; i++) { const y = 1 - 2 * (i + 0.5) / WAY.looks, r = Math.sqrt(1 - y * y), t = i * 2.399963; _way.set(dcos(t) * r, y, dsin(t) * r);
    const free = Math.min(sweepEnv(s.pos, _way, R), WAY.most); if (free < WAY.near) continue;
    for (const cut of WAY.cuts) { const go = free * cut; if (go < WAY.near) continue; _wq.copy(s.pos).addScaledVector(_way, go); let left = _wq.distanceTo(goal); if (go + left >= best) continue;
      _wb.subVectors(goal, _wq).divideScalar(Math.max(left, 1e-6)); if (left > 0.6 && blockingStar(_wq, _wb, left - 0.6)) left += WAY.hidden; if (go + left < best) { best = go + left; (a.way || (a.way = V3())).copy(_wq); } } }
  if (best === Infinity) { a.way = null; a.blind = true; a.noWay = (a.noWay || 0) + 1; return out.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); }
  (a.wayTo || (a.wayTo = V3())).copy(goal); a.wayT = W.time + WAY.again; return out.subVectors(a.way, s.pos).normalize();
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
  const blind = s.ai.blind; // a way picked at random: a jump by chance, if it jumps
  if (flows(s) && (s.absorb || s.swing || s.vel.lengthSq() > 1)) { if (flowKick(s, _v2, speed)) { if (blind) chance(s, 'no-way-round'); return true; } if (s.absorb || s.swing) return false; } // no kick gets there from here: land first, then a clean push
  s.ai.chain = 0; // a push from rest starts a new string of flights
  if (blind) chance(s, 'no-way-round');
  return coil(s, _v2, speed);
}
// a bot charges a push as a player does: the legs bend for as long as that much power takes, for all to see, and it goes when the coil is done, if there is still footing to push off. go: what its brain does then
export function coil(s, dir, speed, go = null) { const power = powerOf(speed); s.ai.coil = { dir: dir.clone(), power, T: s.zombie ? DRIFT_COIL : CHARGE_TIME * power, go, t: 0 }; noMove(s.ai.cmd); return true; }
export function coilStep(s, dt) {
  const k = s.ai.coil, c = s.ai.cmd; k.t += dt;
  if (s.full || s.fr.legs || !s.contact || s.heldBy || !!s.block !== !!k.go) { s.ai.coil = null; c.charge = 0; return; }
  if (k.t < k.T) { c.charge = s.zombie ? k.t / k.T : k.t / CHARGE_TIME; return; }
  s.ai.coil = null; c.charge = 0; sendPush(s, k.dir, k.power); if (k.go) k.go();
}
/* ---- a bot's flight, the way a pilot flies: it does not stop on what is not its goal. A landing short of the goal is kicked through, a star going by is
   reached for and swung round until the run points the right way. A string of them ends in a real landing, so nobody flies forever ---- */
// into: how far ahead (m) a swing round an ordered star looks for the star on its line, to let go and land on it
export const FLOW = { chain: 4, far: 7, near: 2.5, react: 0.08, top: 13, gain: 0.6, onLine: 0.92, whip: 0.94, swingFor: 0.8, bodyGain: 0.12, kickLine: 0.85, handOff: 0.25, into: 4 };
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
export function swingStep(s) {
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
export const RUSH = { reach: 8, lead: 9, onLine: 0.995, reserve: 2 }, STALL = 4.5; // a rush leaves some in the tanks: it may end in a stall
const rushing = s => W.arena && !s.zombie && !!s.ai.target && W.time - (s.ai.rushT ?? -9) < RUSH.reach;
// what a bot is after that moves on its own (Comet's loose comet or the firefly), only while it is still to be had: s.ai.quarry, set by its goal (mind/comet.js)
function quarryOf(s) {
  const q = s.ai.quarry; if (!q) return null;
  if (q === 'ball') return W.ball && W.ball.state === 'loose' ? W.ball : null;
  return W.fly && W.fly.state === 'live' ? W.fly : null;
}
export function botTrim(s, dt) {
  const c = s.ai.cmd;
  if (s.contact) { s.ai.jet = false; if (s.ai.jetting) { s.ai.jetting = false; noMove(c); } return; } // (jets off, or the same keys crawl)
  noMove(c); s.ai.jetting = false;
  if (s.trim <= 0 || s.hold || s.heldBy || s.block || s.line || s.whip || c.fire || c.slash || c.throw || c.push) return; // (a shot's aim is not the jets')
  const t = s.ai.target; let sp = s.vel.length(); const qy = quarryOf(s);
  if (qy) { // (Comet: a bot after the loose comet or the firefly flies at where it will be, and puts the miss right on its jets while there is some in the tanks: mind/comet.js)
    if (s.trim <= s.ai.quarryKeep) return; sp = Math.max(sp, STALL); _k.subVectors(qy.pos, s.pos); if (_k.length() < 1.5) return;
    if (qy === W.ball) { const k = meetBall(s.pos, sp), path = ballPath(); _k.subVectors(path[k < 0 ? path.length - 1 : k], s.pos).normalize(); }
    else { const lt = leadTime(s.pos, sp, qy.pos, qy.vel, 3); _k.addScaledVector(qy.vel, lt < 0 ? 3 : lt).normalize(); }
    if (_k.dot(s.vel) >= RUSH.onLine * sp) return;
    _k.multiplyScalar(sp);
  } else if (rushing(s) && isActive(t)) {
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
/* a bot running someone down with a blade takes a line off whichever shoulder has the best of it, the way a pilot does: the same budget, the same reel, the same tell. It lets go when the
   flight points at them, and cuts as they come in reach. Only in an arena: an army in a drill holds its stars and its formation, and a line there would only throw that away */
const BOT_LINE = { cutIn: 0.35, offLine: 0.94, far: 28, near: 9, least: 8, onLine: 0.93, most: 1.1, every: 2.5 };
export function botLine(s) {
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
// a toon on the star it was ordered to: the order is done, and nothing about the cover point is worth leaving the star for. It goes round it by hand, or stays
export const onOrdered = s => !!(s.ai.on && s.contact && s.contact.star === s.ai.on);
export function seek(s, goal, arrive = 2.4) {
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
/* hands: what a body does between thoughts, every tick */
// a surface in hand within reach of the goal: stop on it. A crawl stopped is a hold, and takes no grab: a grab beside a teammate would close on them
export function settle(s) {
  const c = s.ai.cmd, g = s.ai.goal;
  if (s.ai.nudge) { s.ai.nudge = false; c.move[1] = 0; return; }
  if (!g || !s.contact || s.grab || s.crawl || c.move[0] || c.move[1] || c.push || s.fr.legs || s.pushCd > 0 || s.absorb || s.swing || s.heldBy || s.block || s.hold || s.ai.coil) return;
  const r = Math.max(s.ai.arrive || 2.4, 4); if (s.pos.distanceToSquared(g) >= r * r || s.vel.lengthSq() > PILOT_CRAWL * PILOT_CRAWL) return;
  c.move[1] = 0.2; s.ai.nudge = true;
}
// a fold is braked with the hands out, unless that would close on someone. They come in just before it ends: the fold hands the surface over, and a button let go after that would let it go
export function foldHands(s) {
  const c = s.ai.cmd, a = s.absorb;
  if (!a) { s.ai.folding = false; return; }
  if (!s.ai.folding) { s.ai.folding = true; s.ai.think = Math.min(s.ai.think, FLOW.react + rand(0.06)); s.ai.brake = !bodyInReach(s); } // a landing is worth a thought right away: the fold is over before the next one would come round
  c.grab = s.ai.brake && a.t + 1.5 * STEP < a.T;
}
