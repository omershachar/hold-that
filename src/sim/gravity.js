// A room with gravity (world.gravity > 0), and nowhere else: the rope that pulls, the tank it burns, what a surface does to a body that meets it fast, and the roll.
// Every number is GRAV's. The rope here is one on the room, or on a body that holds it; a rope on a body adrift is line.js's shared pull, as in any room.
//
// The rope is a length that only ever shortens (a ratchet), and a powered pull along it while the hand holds it: a kick toward the anchor as it catches, then GRAV.pull,
// no more than GRAV.power over the speed along the rope. Two ropes add. The pull stalls where the turn is LINE.maxG, as the reel always has, and a taut rope breaks at GRAV.breakG.
// Letting go changes nothing: you leave with the speed you have. Pulling burns the tank, and only footing fills it.
import * as THREE from 'three';
import { V3, GRAV, LINE, STEP, R, IMPACT_TIERS } from './constants.js';
import { W, emit } from './ctx.js';
import { tether, anchored, crawlAxes, sweepEnv } from './physics.js';
import { freezePart } from './combat.js';
import { releaseLine } from './line.js';

const _e = V3(), _t = V3(), _acc = V3(), _w = V3(), _d = V3(), _q = new THREE.Quaternion();
const anchorOf = l => l.body ? l.body.pos : l.at;
export const fixedRope = l => { const b = l.body; return !b || anchored(b) || !!b.block || !!b.heldBy || !!b.hold; };
const held = s => (s.grab || s.crawl) && !!s.contact && !s.full;
// footing: standing on something, or holding or climbing it. It is what fills the tank
export const hasFooting = s => !!s.contact && !s.full && (!!s.grab || !!s.crawl || (s.contact.n.y >= GRAV.footing && s.vel.lengthSq() < GRAV.rest * GRAV.rest));

// the kick as a rope catches: toward the anchor, at once. It is the pull's first fifth of a second and is paid for as that; an empty tank kicks nobody
export function ropeKick(s, l) {
  if (!fixedRope(l) || s.gas <= 0) return;
  _e.subVectors(anchorOf(l), s.pos); const r = _e.length(); if (r <= GRAV.near) return;
  s.vel.addScaledVector(_e, GRAV.kick / r); s.gas = Math.max(0, s.gas - GRAV.kick / GRAV.pull);
}
// the pull of every rope in hand, for this tick, before the move. s.pulling: how many pulled
export function ropePull(s, dt) {
  const G = GRAV; s.pulling = 0; if (s.gas <= 0 || held(s) || dt <= 0) return;
  let n = 0; _acc.set(0, 0, 0);
  // coming in to land: Grab held on a rope. Within GRAV.landFrom of the anchor, or of whatever the flight is about to meet, the suit takes its speed down to one a hand can catch (landSpeed) at up to the pull,
  // and further out the rope does not wind it past what that brake could take off again. Without Grab it arrives as fast as it is going, and the impact decides
  if (s.wantGrab) { const sp = s.vel.length(); let zone = false, fixed = false;
    for (const l of [s.line, s.line2]) if (l && fixedRope(l)) { fixed = true; if (anchorOf(l).distanceToSquared(s.pos) < G.landFrom * G.landFrom) zone = true; }
    if (fixed) {
      if (!zone && sp > G.landSpeed) zone = sweepEnv(s.pos, _d.copy(s.vel).divideScalar(sp), R) < G.landFrom;
      if (zone && sp > G.landSpeed) { s.vel.multiplyScalar((sp - Math.min(G.pull * dt, sp - G.landSpeed)) / sp); s.gas = Math.max(0, s.gas - dt); s.pulling = 1; return; }
      if (zone ? sp > G.landSpeed - G.pull * dt : sp * sp >= G.landSpeed * G.landSpeed + 2 * G.pull * G.landFrom) return; } }
  for (const l of [s.line, s.line2]) { if (!l || !fixedRope(l)) continue;
    _e.subVectors(anchorOf(l), s.pos); const r = _e.length(); if (r <= LINE.min) continue; _e.divideScalar(r);
    const vr = s.vel.dot(_e); _t.copy(s.vel).addScaledVector(_e, -vr); if (_t.lengthSq() / r >= LINE.maxG) continue; // the turn is all the body can take: it holds, and winds nothing
    if (r < G.near) continue; // this near, a rope only holds
    _acc.addScaledVector(_e, vr > 0 ? Math.min(G.pull, G.power / vr) : G.pull); n++;
  }
  if (!n) return;
  let a = _acc.length(); if (a > G.pullMost) { _acc.multiplyScalar(G.pullMost / a); a = G.pullMost; }
  if (_acc.dot(s.vel) > 0) { const sp = s.vel.length(); if (sp > G.soft) _acc.multiplyScalar(Math.max(0, (G.hard - sp) / (G.hard - G.soft))); } // a pull that would add speed fades out toward the top
  s.vel.addScaledVector(_acc, dt); s.gas = Math.max(0, s.gas - n * dt); s.pulling = n;
}
// the length, after the move. Closer than the rope is long, the rope is that much shorter from now on; at its end the body is held, as an arm holds it (physics.tether).
// hit: the room has just put this body back where it may be, so only its speed is the rope's to change this time
const SLACK = 1e-4;
export function ropeLength(s, hit) {
  const two = !!s.line2;
  for (const l of [s.line, s.line2]) { if (!l || !fixedRope(l)) continue;
    const at = anchorOf(l); _e.subVectors(s.pos, at); const r = _e.length(); if (r < 1e-6) continue;
    if (r > l.r + LINE.snap) { releaseLine(s, false, l); continue; } // what it was on jumped, or you did
    if (r < l.r - SLACK) { l.r = Math.max(LINE.min, r); continue; }
    if (r <= l.r) continue;
    _e.divideScalar(r); const vr = s.vel.dot(_e); _t.copy(s.vel).addScaledVector(_e, -vr); const g = _t.lengthSq() / l.r;
    if (g > GRAV.breakG) { const side = l.side; releaseLine(s, false, l); emit('ropebreak', { id: s.id, side, g }); continue; }
    if (hit) { if (vr > 0) s.vel.addScaledVector(_e, -vr); } else tether(s, at, l.r, 0, two);
  }
}

/* The impact. Any surface, one rule: the speed into it at contact picks a tier (IMPACT_TIERS), and the same speed always picks the same one.
   It is settled GRAV.rollAfter ticks later, so that a roll pressed a moment late still counts; nothing else can happen in between. */
const tierOf = v => v >= GRAV.hurtFull ? 3 : v >= GRAV.hurtLegs ? 2 : v >= GRAV.hurt ? 1 : 0;
// from physics.bounce, as a body meets a surface of normal n at `speed` into it. True: the body is in a roll and goes on along the surface, and the surface has nothing more to say
export function landing(s, n, speed) {
  if (s.full || s.orb) return false; const G = GRAV;
  if (speed >= G.rest && !(s.hit && s.hit.speed >= speed)) {
    const tier = tierOf(speed); s.hit = { tick: W.tick, tier, speed, vt: V3().copy(s.vel).addScaledVector(n, speed) };
    if (s.roll && s.roll.kind === 'air') s.roll = null;
    if (W.tick - s.rollTry <= G.rollBefore) { settle(s, true); if (s.roll) return true; return false; }
    if (tier > 1) s.pushCd = Math.max(s.pushCd, G.stagger * STEP); // too hard for hands: nothing is caught on the way off it
  }
  if (s.roll && s.roll.kind !== 'air') { const vn = s.vel.dot(n); if (vn < 0) s.vel.addScaledVector(n, -vn); return true; }
  return false;
}
function settle(s, rolled) {
  const h = s.hit, G = GRAV; s.hit = null; if (s.full) return;
  const works = rolled && h.speed < G.rollMost; let tier = h.tier;
  if (rolled) { s.rollTry = -1e9; emit('roll', { id: s.id, kind: 'land', speed: h.speed }); }
  if (works) { tier = Math.max(0, tier - 1); s.vel.copy(h.vt).multiplyScalar(G.rollKeep); s.grab = false; s.crawl = null; s.absorb = null; s.swing = null; s.roll = { end: W.tick + G.rollTicks, kind: 'land' }; }
  if (h.tier > 0) emit('impact', { id: s.id, speed: h.speed, tier: IMPACT_TIERS[tier], rolled: works, at: s.pos.toArray() });
  if (tier > 0) { s.stunT = W.tick + G.stagger; s.staggerT = Math.max(s.staggerT, W.time + G.stagger * STEP); for (const l of [s.line, s.line2]) if (l) releaseLine(s, false, l); }
  if (tier === 2) freezePart(s, 'legs', null); else if (tier === 3) freezePart(s, 'torso', null);
}
// each tick, before a body moves: an impact whose moment for a late roll has passed is settled as it was, and a roll that has run its ticks ends (on the ground, standing)
export function settleImpacts(s) {
  if (s.hit && W.tick - s.hit.tick >= GRAV.rollAfter) settle(s, false);
  if (s.roll && W.tick >= s.roll.end) { if (s.roll.kind === 'ground' && s.contact && s.contact.n.y >= GRAV.footing && !s.full && !s.line && !s.line2) { s.vel.set(0, 0, 0); s.grab = true; } s.roll = null; }
}

/* The roll: Tuck's press (world.applyCommand sees the rising edge; held, it is the pose it always was). A press is first an attempt at a landing roll: an impact that
   came up to GRAV.rollAfter ticks ago, or comes within GRAV.rollBefore, is rolled. A press that meets nothing is the only one for GRAV.rollLock ticks, so hammering the key fails.
   With a move key down it is also a burst that way: in the air a sidestep with a smaller body for a moment, on footing a roll along the ground. No press makes anyone safe from a hit */
export function rollPress(s, c) {
  const G = GRAV; if (s.full || s.fr.legs || W.tick < s.stunT || W.tick < s.rollTry + G.rollLock) return;
  if (s.hit) { settle(s, true); return; }
  s.rollTry = W.tick;
  const mx = c.move[0], my = c.move[1]; if (Math.hypot(mx, my) < 0.05 || W.time < s.rollCd || s.roll || s.block || s.heldBy || s.hold) return;
  if (!s.contact) {
    _d.set(1, 0, 0).applyQuaternion(_q.fromArray(c.q)); // as the trim jets: W along the look, D to the body's right
    _t.fromArray(c.aim).multiplyScalar(my).addScaledVector(_d, mx).normalize();
    s.vel.addScaledVector(_t, G.rollBurst); s.roll = { end: W.tick + G.rollTicks, kind: 'air' }; s.smallT = W.tick + G.rollSmall; s.rollCd = W.time + G.rollTicks * STEP + G.rollCd;
    emit('roll', { id: s.id, kind: 'air' });
  } else if (s.contact.n.y >= G.footing && !s.absorb && !s.swing) {
    crawlAxes(c.q, c.aim, s.contact.n, _w, _d); _t.copy(_w).multiplyScalar(my).addScaledVector(_d, mx).normalize();
    const ticks = Math.max(1, Math.round(G.rollGround / G.rollBurst / STEP));
    s.vel.copy(_t).multiplyScalar(G.rollBurst); s.grab = false; s.crawl = null; s.roll = { end: W.tick + ticks, kind: 'ground' }; s.rollCd = W.time + ticks * STEP + G.rollCd; s.rollTry = -1e9;
    emit('roll', { id: s.id, kind: 'ground' });
  }
}
