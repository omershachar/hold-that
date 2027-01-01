// Hands and feet at an edge, in a room whose row has it (moves.js, ledge). With no key but the way he goes, a top up to ledge.high over his feet is caught and he goes up and over it in one motion: s.ledge, while it lasts.
// A step under ledge.low is walked up: s.kerb, while his feet go up it, and it is a walk all the way (s.crawl and s.contact stay). Both begin before he meets the wall, so the wall has nothing to take.
// The way up is one curve in time (climb), from the speed up or down he had to none at the top; the way in is as fast as that curve leaves room for, so his round body never goes into the box.
import { GRAV, R, STEP, V3 } from './constants.js';
import { W, emit } from './ctx.js';
import { gridOf, near } from './grid.js';
import { outOfRoll } from './gravity.js';
import { inJump } from './jump.js';
import { releaseLine } from './line.js';
import { collide, nearestSurface, kickThrough, rayEnv } from './physics.js';

const OVER = R + 0.02, CLEAR = R + 0.005, _l = [], _q = V3(), _n = V3(), _h = V3(), _w = V3(), _down = V3(0, -1, 0), _found = { st: null, h: V3(), x: 0, top: 0, up: 0, end: 0 };
const able = s => !s.full && !s.orb && !s.zombie && !s.heldBy && !s.hold && !s.block && s.mount == null && W.tick >= s.stunT, live = s => able(s) && !s.line;
// wound up by a rope to the very edge it holds (ledge.rope, m), the way there still held: he lets go of it and goes over
const hauled = s => s.reel > 0 && able(s) && !(s.contact && s.contact.n.y >= GRAV.footing) && [s.line, s.line2].every(l => !l || !l.body && s.pos.distanceTo(l.at) < W.mv.ledge.rope);
const lerp = ([a, b], k) => a + (b - a) * Math.max(0, Math.min(1, k));
// how far in (x, from the edge, minus outside) his middle may be when it is y over the top
const most = y => y >= CLEAR ? Infinity : y > 0 ? -Math.sqrt(CLEAR * CLEAR - y * y) : -CLEAR;
// the height t seconds into a climb of T that began at y with v and ends at rest at OVER
function climb(y, v, T, t) { const k = Math.min(1, t / T), a = 1 - k; return y * a * a * (1 + 2 * k) + v * T * k * a * a + OVER * k * k * (3 - 2 * k); }
// the time it takes: T, or as much longer as he needs to turn a fall round with no tick over ledge.turn and never faster up than ledge.fast
function timeFor(y, v, T) {
  const L = W.mv.ledge;
  for (; T < 2; T += STEP) { let ok = true, was = v, h = y; for (let t = STEP; ok && t < T + STEP; t += STEP) { const to = climb(y, v, T, t), u = (to - h) / STEP; ok = Math.abs(u - was) <= L.turn * STEP && (u <= L.fast || u <= was); was = u; h = to; } if (ok) return T; }
  return T;
}
// room for a whole body at x in from the edge and y over the top, beside where he is now
const room = (p, f, x, y) => nearestSurface(_q.copy(p).addScaledVector(f.h, x - f.x).setY(f.top + y), _n, R).d >= R - 0.02;
// the farthest in he can stand there, up to ledge.over, or null: a narrow ledge under a wall holds him on its edge
function standsAt(p, f) {
  if (f.x < -R && f.top > p.y && !room(p, f, -OVER, 0) || !room(p, f, -0.72 * OVER, 0.72 * OVER)) return null;
  for (let x = W.mv.ledge.over; x > -0.4; x -= 0.15) if (room(p, f, x, x < 0 ? Math.sqrt(OVER * OVER - x * x) : OVER)) return x;
  return null;
}
/* the edge he goes to along the level unit way d: the nearest box with a top from least to high over `floor`, whose side he would meet within `reach` of his body. look: the way he faces, or null for feet. Into _found, or null */
function edgeAhead(s, d, look, floor, least, high, reach) {
  const p = s.pos, m = R + reach + 0.1, keys = W.mv.ledge.keys, wide = R * 0.6, f = _found, list = near(gridOf(W), p.x - m, p.z - m, p.x + m, p.z + m, _l); let past = -9;
  for (let tries = 0; tries < 4; tries++) { // (the nearest with room on it; of two as near, the higher)
    let first = Infinity; f.st = null;
    for (let j = 0; j < list.length; j++) { const st = W.stars[list[j]], up = st.max.y - floor; if (st.s || up < least || up > high || st.piece && !inJump(s)) continue; // (the penthouse's furniture is walked round, not over: only a jump takes him up on it)
      // the side the way d meets, seen from above, the box taken a little longer than it is
      let t0 = -1, axis = 0, sg = 0;
      for (let a = 0; a < 3; a += 2) { const da = a ? d.z : d.x, db = a ? d.x : d.z; if (Math.abs(da) < 1e-6) continue; const t = ((a ? (da > 0 ? st.min.z : st.max.z) - p.z : (da > 0 ? st.min.x : st.max.x) - p.x)) / da, q = (a ? p.x : p.z) + db * t;
        if (t > t0 && t >= 0 && q > (a ? st.min.x : st.min.z) - wide && q < (a ? st.max.x : st.max.z) + wide) { t0 = t; axis = a; sg = Math.sign(da); } }
      const key = t0 - up * 0.01; if (t0 < 0 || key <= past || key >= first) continue;
      const x = axis ? (sg > 0 ? p.z - st.min.z : st.max.z - p.z) : sg > 0 ? p.x - st.min.x : st.max.x - p.x;
      if (-x > R + reach || look && ((axis ? d.z : d.x) * sg < keys || (axis ? look.z : look.x) * sg < keys)) continue;
      first = key; f.st = st; f.h.set(axis ? 0 : sg, 0, axis ? sg : 0); f.x = x; f.top = st.max.y; f.up = up; }
    if (!f.st) return null; past = first; const end = standsAt(p, f); if (end !== null) { f.end = end; return f; }
  }
  return null;
}
// as he flies now, does he come over the edge by himself, or down on to it with his feet?
function flies(s, f, u) { let x = f.x, y = s.pos.y - f.top, v = s.vel.y; for (let i = 0; i < 40 && x < 0; i++) { v -= W.gravity * STEP; y += v * STEP; x += u * STEP; if (x > most(y)) return y >= GRAV.footing * R; } return x >= 0; }
// the fastest even way in, up to `go`, that a climb leaves room for from x on, t0 seconds into it
function wayIn(go, x, y, v, T, t0) { let u = go; for (let t = t0, k = 1; t < T; t += STEP, k++) u = Math.min(u, (most(climb(y, v, T, t)) - x) / (k * STEP)); return u; }

/* after a command has moved his legs (world.applyCommand): is there an edge to go up? way: where the move keys point over the ground, look: where he faces (both unit, or null) */
export function edgeStep(s, way, look, tucked) {
  const L = W.mv.ledge; if (s.kerb && !(s.crawl && s.contact)) s.kerb = null; if (s.ledge || s.prone || !(live(s) || hauled(s))) return;
  // (a jump has left the ground, near as it still is: he comes to the edge with the speed up that it gave him)
  const ground = !!s.contact && s.contact.n.y >= GRAV.footing && !inJump(s);
  const rolls = !!s.roll && !!s.roll.own, c = s.roll ? rolls && s.vel : s.crawl;
  if (ground && c) { // his feet: any way he walks, forward or not, and out of a roll that came by itself
    const sp = Math.hypot(c.x, c.z), k = s.kerb, floor = k ? k.top : s.pos.y - R;
    if (sp > 0.3) { const f = edgeAhead(s, _w.set(c.x / sp, 0, c.z / sp), null, floor, 0.1, L.low, L.step.reach);
      if (f && !(k && f.top <= k.top)) { const u = c.dot(f.h), y = s.pos.y - f.top, v = k ? s.vel.y : Math.max(0, s.vel.y), T = timeFor(y, v, Math.max(L.step.time[0], Math.min(L.step.time[1], 0.9 / u)));
        // (as late as it can be: a tick more and he would meet the edge)
        let late = false; for (let t = STEP; !late && t < T; t += STEP) late = f.x + u * (t + STEP) > most(climb(y, v, T, t));
        if (late && rolls) outOfRoll(s);
        if (late) s.kerb = { t: 0, T, y, v, top: f.top, h: f.h.clone(), edge: f.st }; return; } }
    if (k) return;
  }
  if (!way || !look || s.fr.arms || tucked || s.crouched || s.roll && !s.roll.own || W.time < (s.ledgeT ?? -1)) return;
  // (a fall that his hands could not turn round over the ground is the ground's first, and he goes up from his feet)
  if (!ground && s.vel.y < 0 && rayEnv(s.pos, _down) - R < s.vel.y * s.vel.y / (2 * L.turn)) return;
  const f = edgeAhead(s, way, look, s.pos.y - R, ground ? 0.1 : 0.05 + Math.min(0, s.vel.y) * L.fall, s.line ? L.hauled : L.high + 0.03, L.early); if (!f || ground && f.up <= L.low) return; // (a step before it is his feet's)
  const u = s.vel.dot(f.h), gap = -f.x - R; if (u < -0.5 || gap > Math.max(s.vel.y < -1 && !ground ? L.reach : 0.12, Math.min(L.early, u * L.lead)) || !ground && flies(s, f, u)) return;
  const y = s.pos.y - f.top, v = ground ? 0 : s.vel.y, T = timeFor(y, v, lerp(L.time, (f.up - L.low) / (L.high - L.low)));
  const share = (f.up - L.low) / (L.high - L.low), at = _q.copy(s.pos).addScaledVector(f.h, -f.x).setY(f.top).clone(); at.x = Math.max(f.st.min.x, Math.min(f.st.max.x, at.x)); at.z = Math.max(f.st.min.z, Math.min(f.st.max.z, at.z));
  s.ledge = { t: 0, T, at, n: f.h.clone().negate(), from: s.pos.clone(), to: s.pos.clone().addScaledVector(f.h, f.end - f.x).setY(f.top + OVER), h: Math.max(0, f.up), y, v, end: f.end, go: Math.max(L.on, u * lerp(L.keep, share)), vel: s.vel.clone() };
  while (s.line) releaseLine(s, false, s.line);
  s.grab = false; s.crawl = null; s.absorb = null; s.run = null; s.swing = null; s.roll = null; s.glove = null; s.contact = null; s.pushCd = 0; s.spin.set(0, 0, 0); if (s.hop) s.hop.up = null;
  emit('ledge', { id: s.id, at: at.toArray(), h: s.ledge.h });
}
// a push in it (world.firePush): looking away from the wall he kicks off it, else (null) it is a jump
export function pushOffLedge(s, dir, speed) {
  const n = s.ledge.n; s.ledgeT = W.time + W.mv.ledge.again; if (dir.dot(n) <= 0.3 * dir.length()) return null;
  _w.copy(n); s.ledge = null; return kickThrough(s, dir, speed, _w);
}
// a tick of either, in place of the rest of physicsStep's. False: he is in none, or something has ended it
export function edgeMove(s, dt) {
  if (s.ledge) { const l = s.ledge; if (!live(s) || s.fr.arms || s.vel.distanceTo(l.vel) > 1) { s.ledge = null; return false; } overStep(s, l, dt); return true; }
  const k = s.kerb; if (!k) return false; if (!live(s) || !s.crawl || !s.contact) { s.kerb = null; return false; }
  k.t += dt; s.grab = false; s.vel.set(s.crawl.x, (k.top + climb(k.y, k.v, k.T, k.t) - s.pos.y) / dt, s.crawl.z); s.pos.addScaledVector(s.vel, dt); collide(s); goOn(s, k, k.top);
  s.contact.n.set(0, 1, 0); s.contact.star = k.edge; s.contact.kind = 'star'; s.contactT += dt;
  if (k.t >= k.T - 1e-9) { if (inside(s, k) >= -0.1) { s.kerb = null; s.vel.y = 0; } else if (s.crawl.dot(k.h) < 0.5 || k.t > k.T + 0.4) { s.kerb = null; s.crawl = null; s.contact = null; } } // (stopped or turned back halfway: his weight has him again)
  return true;
}
const inside = (s, { h, edge: { min, max } }) => h.x ? (s.pos.x - (h.x > 0 ? min.x : max.x)) * h.x : (s.pos.z - (h.z > 0 ? min.z : max.z)) * h.z;
// something has stopped his fall short of the curve, or put him up over it (the ground, an edge begun too near): the climb goes on from there, with what speed he has up. e: s.ledge or s.kerb
function goOn(s, e, top) { const y = s.pos.y - top; if (y - climb(e.y, e.v, e.T, e.t) < 0.005) return; e.y = y; e.v = Math.max(0, s.vel.y); e.T = timeFor(y, e.v, Math.max(W.mv.ledge.step.time[0], e.T - e.t)); e.t = 0; }
function overStep(s, l, dt) {
  const L = W.mv.ledge, n = l.n, x = -(_w.subVectors(s.pos, l.at).dot(n)), y0 = s.pos.y - l.at.y; l.t += dt;
  const had = -s.vel.dot(n); _h.set(s.vel.x, 0, s.vel.z).addScaledVector(n, had); // (_h: his way along the edge)
  let u = wayIn(l.go, x, l.y, l.v, l.T, l.t);
  if (l.end < L.over) u = Math.min(u, Math.sqrt(2 * L.turn * Math.max(0, l.end - x)) * 0.7);
  u = Math.max(had - L.turn * dt, Math.min(had + L.push * dt, u)); const w = _h.length(); if (w > L.along) _h.multiplyScalar(Math.max(L.along, w - L.push * dt) / w);
  s.vel.copy(_h).addScaledVector(n, -u).setY((climb(l.y, l.v, l.T, l.t) - y0) / dt); s.pos.addScaledVector(s.vel, dt); collide(s); goOn(s, l, l.at.y);
  // (his hands and the wall he comes at too fast slow him together, by no more in a tick than a wall gives: moves.js, wall.give)
  const least = had - W.mv.wall.give * dt, now = -s.vel.dot(n); if (now < least) s.vel.addScaledVector(n, now - least);
  s.contact = null; s.contactT = 0; l.vel.copy(s.vel);
  const in1 = -(_w.subVectors(s.pos, l.at).dot(n)); if (l.t < l.T - 1e-9 || in1 < Math.min(-0.1, l.end - 0.05) && l.t < l.T + 0.3 || u < l.go - 0.05 && l.end >= L.over && l.t < l.T + L.after) return;
  // up: his feet have him, at the speed he has
  s.ledge = null; s.vel.y = 0; const res = nearestSurface(s.pos, _n, R); if (res.d < R + 0.35 && _n.y >= GRAV.footing && !s.fr.legs) { s.contact = { n: _n.clone(), kind: res.kind, star: res.star }; s.crawl = V3(s.vel.x, 0, s.vel.z); }
}
// for the hash: in one, how far it is
export const edgeMix = (s, mix) => { for (const e of [s.ledge, s.kerb]) if (e) { mix(e.t); mix(e.T); mix(e.y); mix(e.v); } if (s.ledgeT > W.time) mix(s.ledgeT); if (s.glove) { mix(-7); mix(s.glove.rate); } };
