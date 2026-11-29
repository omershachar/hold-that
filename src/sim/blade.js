// The ice blade: cut at arm's length, or throw it. A thrown blade sticks in the suit it bites or in the steel, and whoever
// has no blade picks it up by touching it, either side, or takes the one on a frozen body, or in it, the same way. The Drift's claws cut the same way, without the throw.
// One in your legs stays there: they do not thaw until the suit is issued again. Two free hands stop a throw they can see coming.
//
// Both trade momentum: a cut shoves the body it lands on and shoves the cutter back just as hard; a thrown
// blade carries 2 kg at 26 m/s away from you, so you drift back the other way.
import * as THREE from 'three';
import { R, V3, BLADE, WHIP, LINE, GUARD, TUNE } from './constants.js';
import { setStrike, cutRopes, ropeNear, ropeOn, _share } from './line.js';
import { afterLosing, carries } from './weapons.js';
import { W, emit, rand } from './ctx.js';
import { rayEnv, raySphere, nearestSurface, applyImpulse, anchored } from './physics.js';
import { zoneOf, freezePart, eyeOf, pilotStats, guards, guardStops } from './combat.js';

const _e = V3(), _d = V3(), _p = V3(), _J = V3(), _r = V3(), _n = V3(), _qi = new THREE.Quaternion();
const MAX_STUCK = 30;
const clawPart = () => { const r = rand(); return r < 0.45 ? 'legs' : r < 0.75 ? 'arms' : r < 0.93 ? 'torso' : 'head'; };

// who a cut along `aim` would land on: the body nearest the line of the swing, within reach and inside the cone
// a whip goes further and wider, and through anyone already frozen in the way, to the one it was meant for
export function cutTarget(s, aim, whip = false) {
  eyeOf(s, _e); let best = null, bs = Infinity; const reach = whip ? WHIP.reach : BLADE.reach, cone = whip ? WHIP.cone : BLADE.cone;
  for (const o of W.soldiers) {
    if (o === s || o.dormant || (o === s.hold && (o.full || o.orb || o.army.side === s.army.side)) || (s.zombie && o.army.side === s.army.side) || (whip && o.full)) continue;
    _d.subVectors(o.pos, _e); const len = _d.length(), gap = len - R; if (gap > reach) continue;
    const cos = len > 1e-6 ? _d.dot(aim) / len : 1; if (cos < cone && gap > 0.2) continue;
    const score = gap * (2 - cos); if (score < bs) { bs = score; best = o; }
  }
  return best;
}

// Blade on blade. Is `o` cutting back at `s` on this very tick? Its command says so before its turn comes, so who is stepped first does not decide a duel
const cmdOf = o => o.pilot != null ? W.pilots[o.pilot].cmd : o.ai.cmd;
function cutsBack(o, s, aim) {
  if (o.full || o.fr.arms || o.carry || o.guard || o.clashT === W.tick || (o.zombie ? s.zombie : !o.blade || o.hand !== 'blade')) return false;
  // the open decision (#108), both off unless TUNE says so: a cut on its way, or one made a moment ago, also counts as cutting back
  if (TUNE.cutWindup > 0 && o.windT >= 0 && o.aim.dot(aim) < -GUARD.cone) return true;
  if (TUNE.clashWindow > 0 && o.cutAim && W.tick - o.cutT <= TUNE.clashWindow && o.cutAim[0] * aim.x + o.cutAim[1] * aim.y + o.cutAim[2] * aim.z < -GUARD.cone) return true;
  if (o.slashCd > 0) return false;
  const c = cmdOf(o); if (!c.slash && !c.fire) return false;
  return c.aim[0] * aim.x + c.aim[1] * aim.y + c.aim[2] * aim.z < -GUARD.cone;
}
// the two are driven apart along the cut, as hard as a cut that lands drives them, and nobody freezes
function partBlades(s, o, aim) { _J.copy(aim).multiplyScalar(BLADE.shove * s.mass); applyImpulse(o, _J, null); if (!anchored(s)) applyImpulse(s, _J.negate(), null); }

// returns null when the cut could not be made at all, else { hit, part, froze }
export function slash(s, aim) {
  if (s.clashT === W.tick) { s.slashCd = s.zombie ? s.clawCd : BLADE.cd; emit('slash', { id: s.id, hit: -1, ropes: 0, claw: !!s.zombie, whip: false, aim: [aim.x, aim.y, aim.z] }); return { hit: null, clash: true }; } // this tick's cut already met the other's
  const whip = !!s.whip && s.blade && !s.zombie && !s.carry;
  if (!whip && (s.full || s.fr.arms || s.slashCd > 0 || s.carry || (!s.zombie && !s.blade))) return null;
  s.slashCd = s.zombie ? s.clawCd : BLADE.cd; s.whip = null;
  if (TUNE.clashWindow > 0) { s.cutT = W.tick; s.cutAim = [aim.x, aim.y, aim.z]; }
  const ropes = s.zombie ? 0 : cutRopes(s, aim, whip ? WHIP.reach + R : BLADE.reach + R), o = cutTarget(s, aim, whip);
  const stopped = !!o && !whip && guards(o, aim), met = !!o && !whip && !stopped && cutsBack(o, s, aim); // a blade in the way: nothing lands
  emit('slash', { id: s.id, hit: o && !stopped && !met ? o.id : -1, ropes, claw: !!s.zombie, whip, aim: [aim.x, aim.y, aim.z] });
  if (!o) return { hit: null };
  if (stopped || met) {
    eyeOf(s, _e); _p.copy(_e).add(o.pos).multiplyScalar(0.5); partBlades(s, o, aim);
    if (stopped) { if (guardStops(o, s, 'cut', _p)) { s.staggerT = W.time + GUARD.stagger; s.slashCd = Math.max(s.slashCd, GUARD.stagger); } return { hit: null, guarded: true }; }
    if (TUNE.cutWindup > 0 && o.windT >= 0) { o.windT = -1; o.slashCd = BLADE.cd; emit('slash', { id: o.id, hit: -1, ropes: 0, claw: false, whip: false, aim: [-aim.x, -aim.y, -aim.z] }); } // its cut was on its way: it is spent here
    o.clashT = W.tick; emit('clash', { a: s.id, b: o.id, at: _p.toArray() }); return { hit: null, clash: true };
  }
  // the edge lands where the swing passes closest to the body's centre, pulled onto the body
  eyeOf(s, _e); const t = Math.max(0, _p.subVectors(o.pos, _e).dot(aim)); _p.copy(_e).addScaledVector(aim, t);
  _d.subVectors(_p, o.pos); if (_d.length() > R * 0.9) _d.setLength(R * 0.9); _p.copy(o.pos).add(_d);
  // claws rake rather than aim: mostly limbs, sometimes the chest
  if (whip) o.armor = 0; // nothing absorbs it: not a plate, a limb or a knee. Only the moment's grace after a thaw is out of its reach
  const part = whip ? 'torso' : s.zombie ? clawPart() : zoneOf(o, _p), froze = freezePart(o, part, s);
  const ps = pilotStats(s); if (ps) { ps.cuts++; if (froze) ps.parts[part]++; if (whip) ps.whipCuts++; }
  // the arm drives the body it cuts; the cutter is driven back just as hard, unless it is holding the room. A whip hands over a share of the speed it arrived with
  if (whip) _J.subVectors(s.vel, o.vel).multiplyScalar(WHIP.shove * s.mass); else _J.copy(aim).multiplyScalar(BLADE.shove * s.mass); _r.subVectors(_p, o.pos);
  applyImpulse(o, _J, _r); if (!anchored(s)) applyImpulse(s, _J.negate(), null);
  emit('cut', { id: o.id, by: s.id, part, froze, claw: !!s.zombie, whip, at: _p.toArray() });
  return { hit: o, part, froze };
}

// a suit that was frozen on the way in still arrives, blade first
const _s = V3();
setStrike(s => { if (!s.blade || s.carry) return; _s.copy(s.vel).normalize(); const o = cutTarget(s, _s, true); if (o && o.army.side !== s.army.side) slash(s, _s); });

export function throwBlade(s, aim) {
  if (s.full || s.fr.arms || !s.blade || s.zombie || s.carry) return null;
  s.blade = false; s.slashCd = 0.4; afterLosing(s);
  eyeOf(s, _e);
  const b = { id: W.bladeSeq++, owner: s.id, army: s.army.id, state: 'fly', t: W.time,
    pos: _e.clone().addScaledVector(aim, 0.6).addScaledVector(s.up, -0.25), vel: s.vel.clone().addScaledVector(aim, BLADE.speed), dir: aim.clone() };
  W.blades.push(b);
  if (!anchored(s)) s.vel.addScaledVector(aim, -BLADE.speed * BLADE.mass / s.mass); // recoil
  const ps = pilotStats(s); if (ps) ps.throws++;
  emit('throw', { id: s.id, b: b.id });
  return b;
}

// thrown blades fly dead straight (nothing pulls in here) until a suit or the steel stops them
// anyone who can use a blade and has none takes one by touching it (the one who just threw it gets a moment's grace)
const canTake = o => !(o.orb || o.blade || o.zombie || o.full || o.dormant || o.fr.arms || o.carry);
function pickUp(b) {
  for (const o of W.soldiers) {
    if (!canTake(o) || (o.id === b.owner && W.time - b.t < 0.5)) continue;
    if (o.pos.distanceToSquared(b.pos) > BLADE.pickup * BLADE.pickup) continue;
    o.blade = true; if (!o.hand && !o.stowed) o.hand = 'blade'; const ps = pilotStats(o); if (ps) ps.pickups++;
    emit('pickup', { id: o.id, b: b.id, at: b.pos.toArray() }); return true;
  }
  return false;
}
// the nearest frozen body within `range` whose blade `s` could take; `w` so the client can ask a mirror
export function armedBody(s, range, w = W) {
  if (s.orb || !canTake(s) || !carries(w, 'blade')) return null;
  let best = null, bd = range * range;
  for (const o of w.soldiers) { if (!o.full || !o.blade || o.dormant) continue; const d = o.pos.distanceToSquared(s.pos); if (d <= bd) { bd = d; best = o; } }
  return best;
}
// a frozen suit keeps its blade until someone with none touches it; a respawn issues a new one, a revive in place does not
function lootBodies() {
  for (const o of W.soldiers) {
    const d = armedBody(o, BLADE.pickup); if (!d) continue;
    d.blade = false; afterLosing(d); o.blade = true; if (!o.hand && !o.stowed) o.hand = 'blade'; const ps = pilotStats(o); if (ps) ps.pickups++;
    emit('pickup', { id: o.id, from: d.id, at: d.pos.toArray() });
  }
}
// a stray blade that a rope touches catches on it, and rides at that point on the rope: wherever the rope swings it, it goes. It is on the rope from then on: how far off it was is no speed
function snag(b) {
  for (const o of W.soldiers) for (const l of [o.line, o.line2]) { if (!l || (o.id === b.owner && W.time - b.t < 0.5)) continue;
    if (ropeNear(b.pos, o, l) > LINE.snag) continue;
    b.state = 'rope'; b.on = o; b.side = l.side; b.u = _share.u; b.owner = o.id; b.t = W.time; _p.subVectors(o.pos, l.body ? l.body.pos : l.at).multiplyScalar(b.u).add(l.body ? l.body.pos : l.at); b.pos.copy(_p); b.vel.set(0, 0, 0); const ps = pilotStats(o); if (ps) ps.snags++;
    emit('snag', { b: b.id, id: o.id, at: b.pos.toArray() }); return true; }
  return false;
}
// a blade on a rope is swung by it. What it meets at the right speed and angle it cuts: the speed that counts is the closing speed, straight at them. Off the rope it flies on, or just drifts if it was hardly moving
function onRope(b, i, dt) {
  const o = b.on, l = ropeOn(o, b.side); if (!l) { b.on = null; b.t = W.time; if (b.vel.length() >= LINE.flail) { b.state = 'fly'; b.dir.copy(b.vel).normalize(); } else b.state = 'loose'; return; }
  const at = l.body ? l.body.pos : l.at; _p.subVectors(o.pos, at).multiplyScalar(b.u).add(at); b.vel.subVectors(_p, b.pos).divideScalar(dt); b.pos.copy(_p); let sp = b.vel.length(); if (sp > LINE.top) { b.vel.multiplyScalar(LINE.top / sp); sp = LINE.top; } if (sp > 1e-3) b.dir.copy(b.vel).divideScalar(sp); // (what the rope hangs from may have jumped: that is no speed either)
  for (const t of W.soldiers) {
    if (t === o || t.dormant || t === l.body) continue; _d.subVectors(t.pos, b.pos); const d = _d.length(); if (d > R || d < 1e-6) continue;
    _d.divideScalar(d); _J.subVectors(b.vel, t.vel); if (_J.dot(_d) < LINE.flail || t.full) continue;
    const part = zoneOf(t, b.pos), froze = freezePart(t, part, o), ps = pilotStats(o); if (ps) { ps.bladeHits++; if (froze) ps.parts[part]++; }
    _J.multiplyScalar(BLADE.mass); applyImpulse(t, _J, _r.subVectors(b.pos, t.pos)); emit('bladehit', { b: b.id, id: t.id, by: o.id, part, froze, at: b.pos.toArray() });
    b.on = null; b.vel.multiplyScalar(-0.08).add(t.vel); b.state = 'loose'; b.t = W.time; return;
  }
  if (pickUp(b)) W.blades.splice(i, 1);
}
// a blade in a suit rides with it: where it went in and how it lies are kept in the body's own frame. `seatBlade` is the mirror's too
export function seatBlade(b) { const h = b.in; b.pos.copy(b.off).applyQuaternion(h.q).add(h.pos); b.dir.copy(b.ldir).applyQuaternion(h.q); b.vel.copy(h.vel); return b; }
function stickIn(b, h, part) {
  _qi.copy(h.q).invert(); _d.subVectors(b.pos, h.pos); if (_d.length() > R * 0.85) _d.setLength(R * 0.85);
  b.state = 'in'; b.in = h; b.part = part; b.life = h.lives || 0; b.t = W.time; b.off = _d.clone().applyQuaternion(_qi); b.ldir = b.dir.clone().applyQuaternion(_qi); seatBlade(b);
}
// it leaves the suit where the suit was: a respawn issues a new suit somewhere else, and the Drift's shatter
const dropOut = b => { b.in = null; b.state = 'loose'; b.vel.set(0, 0, 0); b.t = W.time; };
// in a living suit it is that suit's problem; in a frozen one it is anyone's who has none, by touching the body
function inBody(b, i) {
  const h = b.in; if (h.dormant || (h.lives || 0) !== b.life) return dropOut(b);
  seatBlade(b); if (b.part === 'legs' && !h.full) h.spiked = true;
  if (!h.full) return;
  for (const o of W.soldiers) {
    if (o === h || !canTake(o) || o.pos.distanceToSquared(h.pos) > BLADE.pickup * BLADE.pickup) continue;
    o.blade = true; if (!o.hand && !o.stowed) o.hand = 'blade'; const ps = pilotStats(o); if (ps) ps.pickups++;
    emit('pickup', { id: o.id, b: b.id, from: h.id, stuck: true, at: b.pos.toArray() }); W.blades.splice(i, 1); return;
  }
}
// two free hands and a throw coming from in front: it is stopped. With no blade of their own they keep it; with one, it is knocked aside
const canCatch = (o, dir) => o.stowed && !o.full && !o.fr.arms && !o.zombie && !o.orb && !o.carry && !o.hold && o.fwd.dot(dir) < -BLADE.catchCone;
export function bladesStep(dt) {
  lootBodies();
  for (const s of W.soldiers) s.spiked = false;
  for (let i = W.blades.length - 1; i >= 0; i--) {
    const b = W.blades[i];
    if (b.state === 'in') { inBody(b, i); continue; }
    if (b.state === 'rope') { onRope(b, i, dt); continue; }
    if (snag(b)) continue;
    if (b.state === 'loose') { b.pos.addScaledVector(b.vel, dt); if (nearestSurface(b.pos, _n, 0).d < 0.25) { b.state = 'stuck'; b.vel.set(0, 0, 0); b.dir.copy(_n).negate(); } }
    if (b.state !== 'fly') { if (pickUp(b)) W.blades.splice(i, 1); continue; }
    const sp = b.vel.length(); if (sp < 1e-3) { b.state = 'stuck'; continue; }
    const reach = sp * dt; _d.copy(b.vel).divideScalar(sp); b.dir.copy(_d);
    let t = rayEnv(b.pos, _d), hit = null;
    for (const o of W.soldiers) {
      if (o.dormant || (o.id === b.owner && W.time - b.t < 0.25)) continue;
      const ts = raySphere(b.pos, _d, o.pos, R); if (ts >= 0 && ts < t) { t = ts; hit = o; }
    }
    if (t > reach) { b.pos.addScaledVector(b.vel, dt); if (W.time - b.t > BLADE.life) W.blades.splice(i, 1); continue; }
    b.pos.addScaledVector(_d, t);
    if (hit && hit.id !== b.owner && canCatch(hit, _d)) {
      const keep = !hit.blade, ps = pilotStats(hit); if (ps) ps.catches++;
      emit('catch', { id: hit.id, b: b.id, by: b.owner, keep, at: b.pos.toArray() });
      if (keep) { hit.blade = true; W.blades.splice(i, 1); } else { b.vel.copy(hit.vel).addScaledVector(hit.up, 2); b.state = 'loose'; b.t = W.time; b.owner = hit.id; }
    } else if (hit && hit.id !== b.owner && guards(hit, _d)) {
      // a guard knocks it aside and takes its push; it drifts off for anyone to take
      _J.subVectors(b.vel, hit.vel).multiplyScalar(BLADE.mass); applyImpulse(hit, _J, null); guardStops(hit, W.soldiers[b.owner], 'blade', b.pos);
      b.vel.copy(hit.vel).addScaledVector(hit.up, 2); b.state = 'loose'; b.t = W.time; b.owner = hit.id;
    } else if (hit) {
      const owner = W.soldiers[b.owner], part = zoneOf(hit, b.pos), froze = freezePart(hit, part, owner);
      const ps = pilotStats(owner); if (ps) { ps.bladeHits++; if (froze) ps.parts[part]++; }
      _J.subVectors(b.vel, hit.vel).multiplyScalar(BLADE.mass); applyImpulse(hit, _J, _r.subVectors(b.pos, hit.pos));
      emit('bladehit', { b: b.id, id: hit.id, by: b.owner, part, froze, stuck: froze || hit.full, at: b.pos.toArray() });
      // where it bit, or in a suit already frozen through, it stays in. Off a plate, a frozen limb or a moment's grace it glances and drifts, for anyone to take
      if (froze || hit.full) stickIn(b, hit, part);
      else { _d.copy(b.vel).multiplyScalar(-0.08).add(hit.vel); b.vel.copy(_d); b.state = 'loose'; b.t = W.time; }
    } else {
      b.state = 'stuck'; b.vel.set(0, 0, 0); nearestSurface(b.pos, _n, 0); b.pos.addScaledVector(_d, 0.25); // driven in
      emit('stick', { b: b.id, at: b.pos.toArray(), dir: _d.toArray() });
    }
  }
  // the oldest blades stuck in the walls melt away so the room does not fill with ice
  let stuck = 0; for (let i = W.blades.length - 1; i >= 0; i--) if (W.blades[i].state === 'stuck' && ++stuck > MAX_STUCK) W.blades.splice(i, 1);
}
