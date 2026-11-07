// The ice blade: cut at arm's length, or throw it. A thrown blade glances off a suit or sticks in the steel, and whoever
// has no blade picks it up by touching it, either side, or takes the one on a frozen body the same way. The Drift's claws cut the same way, without the throw.
//
// Both trade momentum: a cut shoves the body it lands on and shoves the cutter back just as hard; a thrown
// blade carries 2 kg at 26 m/s away from you, so you drift back the other way.
import { R, V3, BLADE, WHIP } from './constants.js';
import { setStrike } from './line.js';
import { afterLosing, carries } from './weapons.js';
import { W, emit, rand } from './ctx.js';
import { rayEnv, raySphere, nearestSurface, applyImpulse, anchored } from './physics.js';
import { zoneOf, freezePart, eyeOf, pilotStats } from './combat.js';

const _e = V3(), _d = V3(), _p = V3(), _J = V3(), _r = V3(), _n = V3();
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

// returns null when the cut could not be made at all, else { hit, part, froze }
export function slash(s, aim) {
  const whip = !!s.whip && s.blade && !s.zombie && !s.carry;
  if (!whip && (s.full || s.fr.arms || s.slashCd > 0 || s.carry || (!s.zombie && !s.blade))) return null;
  s.slashCd = s.zombie ? s.clawCd : BLADE.cd; s.whip = null;
  const o = cutTarget(s, aim, whip);
  emit('slash', { id: s.id, hit: o ? o.id : -1, claw: !!s.zombie, whip, aim: [aim.x, aim.y, aim.z] });
  if (!o) return { hit: null };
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
export function bladesStep(dt) {
  lootBodies();
  for (let i = W.blades.length - 1; i >= 0; i--) {
    const b = W.blades[i];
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
    if (hit) {
      const owner = W.soldiers[b.owner], part = zoneOf(hit, b.pos), froze = freezePart(hit, part, owner);
      const ps = pilotStats(owner); if (ps) { ps.bladeHits++; if (froze) ps.parts[part]++; }
      _J.subVectors(b.vel, hit.vel).multiplyScalar(BLADE.mass); applyImpulse(hit, _J, _r.subVectors(b.pos, hit.pos));
      emit('bladehit', { b: b.id, id: hit.id, by: b.owner, part, froze, at: b.pos.toArray() });
      // it glances off the suit and drifts, for anyone to take
      _d.copy(b.vel).multiplyScalar(-0.08).add(hit.vel); b.vel.copy(_d); b.state = 'loose'; b.t = W.time;
    } else {
      b.state = 'stuck'; b.vel.set(0, 0, 0); nearestSurface(b.pos, _n, 0); b.pos.addScaledVector(_d, 0.25); // driven in
      emit('stick', { b: b.id, at: b.pos.toArray(), dir: _d.toArray() });
    }
  }
  // the oldest blades stuck in the walls melt away so the room does not fill with ice
  let stuck = 0; for (let i = W.blades.length - 1; i >= 0; i--) if (W.blades[i].state === 'stuck' && ++stuck > MAX_STUCK) W.blades.splice(i, 1);
}
