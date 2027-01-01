// What a swinging sword touches, and how hard. Two questions, never mixed (the owner, 2026-12-22):
//   what it meets is distance: the blade is a line from the hand to the point, and the first thing it comes within TOUCH.pad of is what it meets: a part of the body as it is drawn, a sword, a wall or a star
//   whether the blow is enough is Newton: the momentum at the place it touches (blow), the mass the arm puts behind that place times the speed the two close at
// Only a world with `crouch` (every one the game makes today) is played by it: a recording made before keeps the ball round each suit it was made with
import * as THREE from 'three';
import { R, V3, ARC, BLADE, TOUCH, PRONE, clamp } from './constants.js';
import { drawnQ, hitR, zoneOf } from './combat.js';
import { bladeFor, swordFor, swungMass, stabMass } from './items.js';
import { twoHands, bothOn, mainHand } from './twohand.js';
import { W } from './ctx.js';

// the suit as the page draws it, measured there (body frame: +x its left, y up, z ahead): capsules, each [part, end, end, radius]
const caps = Array.from({ length: 6 }, () => ({ part: '', a: V3(), b: V3(), r: 0 })), _q = new THREE.Quaternion();
const armed = s => !!s.blade && s.hand === 'blade' && !s.zombie && !s.carry && !s.stowed && !s.fr.arms && !s.full;
const sinkOf = s => s.crouched ? 0.38 : s.contact && W.gravity ? 0.1 : 0;
// the sword in a guard, as the page holds it (render.js guardFrame reads this): the hand, and the way the blade points, square to the side it faces. hd: his own hand (mainHand): it says which way the blade lies when the side is straight up or down
export function guardLine(g, hand, dir, hd = 1) { const gx = g[0], gy = g[1]; let bx = -gy, by = gx; if (by < -0.01 || (Math.abs(by) <= 0.01 && bx * hd > 0)) { bx = -bx; by = -by; } dir.set(-bx, by, 0.2).normalize(); return hand.set(-gx * 0.13 + bx * 0.3, 0.4 + gy * 0.14 - by * 0.3, 0.5); }
// the sword a man holds and is not swinging: hilt in `from`, the way it points in `dir`, in the room; false when there is none in his hand. TOUCH.sword long
const _h = V3(), _gd = V3();
export function heldSword(s, from, dir) {
  if (!armed(s) || s.arc) return false; const k = s.scale || 1, y = -sinkOf(s), hd = mainHand(s);
  if (s.guard) { guardLine(s.guardG, _h, dir, hd); _h.y += y; from.copy(_h).addScaledVector(dir, 0.14); } else if (twoHands(s) || bothOn(s)) { from.set(-0.13 * hd, 0.41 + y, 0.53); dir.set(-0.17 * hd, 0.87, 0.31).normalize(); } else { from.set(-0.25 * hd, 0.34 + y, 0.74); dir.set(0.1 * hd, 0.18, 0.93).normalize(); }
  drawnQ(s, _q); from.multiplyScalar(k).applyQuaternion(_q).add(s.pos); dir.applyQuaternion(_q); return true;
}
// a man lying flat (the prone experiment): on his chest on the floor, head the way he looks, arms ahead of it, legs behind
function flatCaps(s, k) {
  const y = -PRONE.drop, put = (i, part, ax, az, bx, bz, r) => { const c = caps[i]; c.part = part; c.a.set(ax, y, az); c.b.set(bx, y, bz); c.r = r * k; };
  put(0, 'torso', 0, 0, 0, 0.4, 0.23); put(1, 'head', 0, 0.72, 0, 0.78, 0.18); put(2, 'arms', -0.33, 0.47, -0.2, 0.95, 0.08); put(3, 'arms', 0.33, 0.47, 0.2, 0.95, 0.08); put(4, 'legs', -0.13, -0.08, -0.17, -0.78, 0.12); put(5, 'legs', 0.13, -0.08, 0.17, -0.78, 0.12);
  drawnQ(s, _q); for (const c of caps) { c.a.multiplyScalar(k).applyQuaternion(_q).add(s.pos); c.b.multiplyScalar(k).applyQuaternion(_q).add(s.pos); }
  return caps;
}
export function bodyCaps(s) {
  const y = -sinkOf(s), k = s.scale || 1, hd = mainHand(s), ball = s.tucked && !s.crouched, set = (i, part, ax, ay, az, bx, by, bz, r) => { const c = caps[i]; c.part = part; c.a.set(ax, ay + y, az); c.b.set(bx, by + y, bz); c.r = r * k; };
  if (s.prone) return flatCaps(s, k);
  set(0, 'torso', 0, 0, 0, 0, 0.4, 0, 0.23); set(1, 'head', 0, 0.72, 0, 0, 0.78, 0.02, 0.18);
  if (s.guard) { guardLine(s.guardG, _h, _gd, hd); set(2, 'arms', -0.33 * hd, 0.47, 0.02, _h.x, _h.y, _h.z, 0.08); } else set(2, 'arms', -0.33 * hd, 0.47, 0.02, -0.27 * hd, 0.33, 0.6, 0.08); // (the sword's arm, then the other)
  set(3, 'arms', 0.33 * hd, 0.47, 0.02, (s.contact ? 0.31 : 0.17) * hd, s.contact ? 0.02 : 0.36, s.contact ? 0.2 : 0.52, 0.08);
  const fy = ball ? -0.25 : s.crouched ? -0.55 : s.contact ? -0.84 : -0.7, fz = ball ? 0.32 : 0, x = s.crouched ? 0.24 : 0.16;
  set(4, 'legs', -0.13, -0.08, 0, -x, fy, fz, ball || s.crouched ? 0.16 : 0.12); set(5, 'legs', 0.13, -0.08, 0, x, fy, fz, ball || s.crouched ? 0.16 : 0.12);
  drawnQ(s, _q); for (const c of caps) { c.a.multiplyScalar(k).applyQuaternion(_q).add(s.pos); c.b.multiplyScalar(k).applyQuaternion(_q).add(s.pos); }
  return caps;
}
// metres of a held sword past its hilt, and metres from the shoulder to the point of the one `s` swings: a policeman's rod is as long as it always was
export const heldLen = s => TOUCH.sword + (s.cop ? 0 : bladeFor(W, s) - BLADE.len);
export const reachOf = s => s.cop && W.longsword ? BLADE.knife : swordFor(W, s);
// the gap between two segments (a to b, and from p along unit d for len); how far along the second in near[0], the nearest point of the first in `on`
export const near = [0], on = V3(); const _ab = V3(), _w = V3();
export function segGap(a, b, p, d, len) {
  _ab.subVectors(b, a); _w.subVectors(a, p); const A = _ab.lengthSq(), f = _ab.dot(d), c = _ab.dot(_w), e = d.dot(_w), den = A - f * f;
  let u = den > 1e-9 ? clamp((f * e - c) / den, 0, 1) : 0, t = clamp(e + u * f, 0, len); u = A > 1e-9 ? clamp((t * f - c) / A, 0, 1) : 0; t = clamp(e + u * f, 0, len);
  near[0] = t; on.copy(a).addScaledVector(_ab, u); _w.copy(p).addScaledVector(d, t); return on.distanceTo(_w);
}
// whether the blade (from the hand `p` along unit d, len long) is on `o`: how far along it, in t, and which part; null when it touches nothing. An orb is its ball
const hit = { t: 0, part: '' };
export function onBody(o, p, d, len) {
  if (o.orb) { const g = segGap(o.pos, o.pos, p, d, len); if (g > hitR(W, o)) return null; hit.t = near[0]; hit.part = 'torso'; return hit; }
  if (_w.subVectors(o.pos, p).length() > len + 1.4 * (o.scale || 1)) return null; let got = false; hit.t = Infinity;
  for (const c of bodyCaps(o)) if (segGap(c.a, c.b, p, d, len) <= c.r + TOUCH.pad && near[0] < hit.t) { hit.t = near[0]; hit.part = c.part; got = true; }
  return got ? hit : null;
}
// Which part a blow lands on: where he meant it. Of the parts this swing passes through (`path` calls back with each pose of the blade still to come), the one the line of the look (from `eye` along unit `look`) goes deepest into, or passes nearest.
// An arm in the way of a cut at the chest is cut through with it. `at` gets the point on that part. In the ball the knees cover the chest from the front, as they do from a shot (combat.zoneOf)
export function meant(o, eye, look, path, at) {
  if (o.orb) { segGap(o.pos, o.pos, eye, look, 9); at.copy(eye).addScaledVector(look, near[0]).sub(o.pos); if (at.length() > R * 0.5) at.setLength(R * 0.5); at.add(o.pos); return 'torso'; }
  const list = bodyCaps(o), seen = [0, 0, 0, 0, 0, 0]; path((p, d, len) => { for (let i = 0; i < 6; i++) if (!seen[i] && segGap(list[i].a, list[i].b, p, d, len) <= list[i].r + TOUCH.pad) seen[i] = 1; });
  let best = -1, bs = Infinity; for (let i = 0; i < 6; i++) { if (!seen[i]) continue; const c = list[i], g = segGap(c.a, c.b, eye, look, 9) - c.r; if (g < bs) { bs = g; best = i; } }
  const c = list[Math.max(0, best)]; segGap(c.a, c.b, eye, look, 9); _w.copy(eye).addScaledVector(look, near[0]).sub(on); if (_w.length() > c.r) _w.setLength(c.r); at.copy(on).add(_w).addScaledVector(look, -c.r * 0.7);
  return o.tucked && !o.crouched && c.part !== 'head' && zoneOf(o, at) === 'legs' ? 'legs' : c.part;
}
// the momentum (kg m/s) the blade of `s` carries into what it meets `r` metres from the shoulder, closing at `v` m/s square to its edge. A sweep is a rod turning about the shoulder: the mass it puts behind a place is I / r^2,
// so near the hand is slow and heavy and the point is fast and light. A stab has the arm behind it all the way. Both hands put twice as much there
export function blow(s, a, r, v) { const L = swordFor(W, s), two = a.heavy || a.two ? TOUCH.two : 1; return (a.stab ? stabMass(W, s) : swungMass(W, s) * L * L / 3 / Math.max(0.3, r * r)) * two * v * (a.left ?? 1); }
