// Flash guns: hit zones, per-part freezing, shots for pilots and the AI.
import * as THREE from 'three';
import { R, V3, EYE, TUNE } from './constants.js';
import { W, emit, gauss } from './ctx.js';
import { rayEnv, raySphere } from './physics.js';

const _v = V3(), _l = V3(), _q = new THREE.Quaternion(), _d = V3(), _o = V3(), _aim = V3();

export const isActive = s => !s.full && !s.disabled; // can still fight; also what the win check counts

// which body part does a world hit point correspond to
export function zoneOf(s, hitPoint) {
  _l.subVectors(hitPoint, s.pos); _q.copy(s.q).invert(); _l.applyQuaternion(_q); // local: X right, Y head, Z chest
  if (s.tucked && _l.z > 0.1 && _l.y < 0.55) return 'legs';     // knees drawn up in front of the body
  if (_l.y > 0.55) return 'head';
  if (_l.y < -0.15) return 'legs';
  if (Math.abs(_l.x) > 0.33) return 'arms';
  return 'torso';
}

// nearest soldier along a ray before the environment
export function castShot(shooter, origin, d) {
  let t = rayEnv(origin, d), hit = null;
  for (const s of W.soldiers) { if (s === shooter) continue; const ts = raySphere(origin, d, s.pos, R); if (ts > 0 && ts < t) { t = ts; hit = s; } }
  return { hit, t };
}

export const eyeOf = (s, out) => out.copy(s.pos).addScaledVector(s.up, EYE);

function pilotStats(s) { return s && s.pilot != null ? W.pilots[s.pilot].stats : null; }

// resolve a shot along dir (unit). `cast` may be passed in when the caller already traced it
export function fireRay(shooter, origin, dir, cast) {
  const d = _d.copy(dir).normalize();
  const c = cast || castShot(shooter, origin, d);
  const end = origin.clone().addScaledVector(d, Math.min(c.t, 400));
  shooter.shots++;
  const ps = pilotStats(shooter); if (ps) ps.shots++;
  const result = { hit: null, part: null, absorbed: false, full: false, end };
  if (c.hit) {
    const part = zoneOf(c.hit, end); result.hit = c.hit; result.part = part;
    result.absorbed = !freezePart(c.hit, part, shooter); result.full = c.hit.full;
    if (ps) { ps.hits++; if (c.hit.army === shooter.army) ps.friendly++; if (!result.absorbed) ps.parts[part]++; else ps.absorbed++; }
  }
  emit('shot', { id: shooter.id, army: shooter.army.id, from: origin.toArray(), to: end.toArray(), hit: c.hit ? c.hit.id : -1, part: result.part, absorbed: result.absorbed, full: result.full });
  return result;
}

// returns true if a new part froze
export function freezePart(s, part, shooter) {
  if (s.fr[part] || s.full) { emit('absorb', { id: s.id, part, at: s.pos.toArray() }); return false; } // already frozen: absorbed, the whole point of a frozen-leg shield
  s.fr[part] = true; s.hitT = W.time; W.lastFreezeT = W.time;
  if (part === 'head' || part === 'torso') {
    s.full = true; s.fr.head = s.fr.torso = s.fr.arms = s.fr.legs = true; s.grab = false; s.crawl = null; s.tucked = false;
    if (shooter && shooter !== s) { shooter.kills++; const ps = pilotStats(shooter); if (ps) ps.kills++; }
  }
  if (s.fr.arms) s.disabled = true; // cannot aim the gun any more
  if (s.fr.legs) s.grab = s.grab && !!s.contact;
  const wasOut = s.outT != null; if ((s.full || s.disabled) && !wasOut) s.outT = W.time;
  emit('freeze', { id: s.id, part, full: s.full, by: shooter ? shooter.id : -1, at: s.pos.toArray() });
  if (s.outT != null && !wasOut) emit('out', { id: s.id, by: shooter ? shooter.id : -1, full: s.full }); // once, when it stops counting
  return true;
}

// AI aim: error grows with distance and target speed; returns false if it held fire
export function aiShoot(s, target) {
  const dist = s.pos.distanceTo(target.pos);
  const DF = W.diff; const acc = s.army.side === 0 ? TUNE.ourAcc * DF.ourAcc : s.army.accuracy * DF.enemyAcc;
  const sigma = (1 - acc) * 2.4 * (0.3 + dist / 30) + target.vel.length() * 0.07;
  _aim.copy(target.pos).addScaledVector(target.vel, dist / 300); // slight lead
  _aim.x += gauss() * sigma; _aim.y += gauss() * sigma; _aim.z += gauss() * sigma;
  const origin = _o.copy(s.pos).addScaledVector(s.fwd, 0.6).addScaledVector(s.up, 0.3).clone();
  _v.subVectors(_aim, origin).normalize();
  // hold fire when a friend is in the line of the shot
  const c = castShot(s, origin, _v); if (c.hit && c.hit.army === s.army) { s.ai.cd = 0.35; return false; }
  fireRay(s, origin, _v, c); return true;
}
