// Zero-g movement: drift, collisions with the room, gate corridors and stars, grabbing, crawling,
// pushing off, body-body collisions that trade momentum (and spin a frozen suit), carrying a frozen body,
// and the ray queries the flash gun and the AI use.
import * as THREE from 'three';
import { H, GATE_HALF, CORRIDOR, R, V3, INERTIA } from './constants.js';
import { W, emit } from './ctx.js';

const tmpN = V3(), _v = V3(), _v2 = V3(), _t = V3(), _j = V3(), _r = V3(), _dq = new THREE.Quaternion();

// a body holding a surface is anchored to the room: it takes any impulse and does not move
export const anchored = s => s.grab && !!s.contact && !s.full;
const invMass = s => anchored(s) ? 0 : 1 / s.mass;
// an impulse J (N s, world) at offset r from a body's centre: a frozen suit starts to tumble; a live one rights itself
export function applyImpulse(s, J, r) {
  const im = invMass(s); if (!im) return;
  s.vel.addScaledVector(J, im);
  if (r && s.full) s.spin.addScaledVector(_r.crossVectors(r, J), im / INERTIA);
}
// a frozen suit keeps whatever spin it was given: nothing in the room damps it but what it hits
function tumble(s, dt) {
  const w = s.spin.length(); if (w < 1e-4) return;
  _dq.setFromAxisAngle(_v.copy(s.spin).divideScalar(w), w * dt); s.q.premultiply(_dq).normalize();
  s.up.set(0, 1, 0).applyQuaternion(s.q); s.fwd.set(0, 0, 1).applyQuaternion(s.q);
}

// nearest surface to point p (walls incl. gate openings + corridors, and stars). writes the normal to outN
export function nearestSurface(p, outN, radius) {
  let best = Infinity, kind = null, star = null;
  const inOpening = Math.abs(p.x) < GATE_HALF && Math.abs(p.y) < GATE_HALF;
  const inCorridor = inOpening && Math.abs(p.z) > H - radius;
  if (inCorridor) {
    const sz = Math.sign(p.z);
    const dx = GATE_HALF - Math.abs(p.x), dy = GATE_HALF - Math.abs(p.y), dz = (H + CORRIDOR) - Math.abs(p.z);
    if (dx < best) { best = dx; outN.set(-Math.sign(p.x) || 1, 0, 0); kind = 'gate'; }
    if (dy < best) { best = dy; outN.set(0, -Math.sign(p.y) || 1, 0); kind = 'gate'; }
    if (dz < best) { best = dz; outN.set(0, 0, -sz); kind = 'gate'; }
    return { d: best, kind, star };
  }
  if (inOpening) {
    // over a gate opening, the nearest part of that z wall is the rim of the hole
    const sz = Math.sign(p.z) || 1, ex = GATE_HALF - Math.abs(p.x), ey = GATE_HALF - Math.abs(p.y), dz = H - Math.abs(p.z);
    const rx = ex < ey ? Math.sign(p.x) * GATE_HALF : p.x, ry = ex < ey ? p.y : Math.sign(p.y) * GATE_HALF;
    const d = Math.hypot(p.x - rx, p.y - ry, dz);
    if (d < best && d > 1e-6) { best = d; outN.set(p.x - rx, p.y - ry, -sz * dz).divideScalar(d); kind = 'gate'; }
  }
  for (let a = 0; a < 3; a++) {
    const v = a === 0 ? p.x : a === 1 ? p.y : p.z;
    if (a === 2 && inOpening) continue; // the gate openings are holes in the z walls
    const d1 = H - v, d2 = v + H;
    if (d1 < best) { best = d1; outN.set(0, 0, 0); outN.setComponent(a, -1); kind = 'wall'; }
    if (d2 < best) { best = d2; outN.set(0, 0, 0); outN.setComponent(a, 1); kind = 'wall'; }
  }
  for (const s of W.stars) {
    const dx = Math.max(s.min.x - p.x, 0, p.x - s.max.x), dy = Math.max(s.min.y - p.y, 0, p.y - s.max.y), dz = Math.max(s.min.z - p.z, 0, p.z - s.max.z);
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < best) {
      best = d; kind = 'star'; star = s;
      if (d > 0) outN.set(p.x < s.min.x ? -dx : p.x > s.max.x ? dx : 0, p.y < s.min.y ? -dy : p.y > s.max.y ? dy : 0, p.z < s.min.z ? -dz : p.z > s.max.z ? dz : 0).normalize();
      else { // inside: nearest face
        const px = s.h.x - Math.abs(p.x - s.c.x), py = s.h.y - Math.abs(p.y - s.c.y), pz = s.h.z - Math.abs(p.z - s.c.z);
        if (px <= py && px <= pz) outN.set(Math.sign(p.x - s.c.x) || 1, 0, 0); else if (py <= pz) outN.set(0, Math.sign(p.y - s.c.y) || 1, 0); else outN.set(0, 0, Math.sign(p.z - s.c.z) || 1);
      }
    }
  }
  return { d: best, kind, star };
}

// a live soldier who meets a surface either catches it (hands and knees) or ricochets off it
export const CATCH_SPEED = 1.5;   // arriving slower than this, anyone with working arms just catches
function catches(s, speed) {
  if (s.full) return false;
  if (s.pilot == null) return !!s.ai.goal && !s.fr.legs; // the AI catches whatever it lands on and pushes on from there
  if (s.fr.arms) return false;                            // no hands to catch with
  return s.wantGrab || s.autoCatch || speed < CATCH_SPEED;
}
function bounce(s, n) {
  const vn = s.vel.dot(n); if (vn < 0) {
    const speed = Math.abs(vn);
    if (catches(s, speed)) { s.vel.set(0, 0, 0); s.grab = true; if (speed > 1.5) emit('bump', { id: s.id, speed, caught: true }); return; }
    // a frozen suit is a stiff ricochet; a live one that chose not to catch rolls with it and keeps some of its speed
    const rest = s.full ? 0.45 : 0.3, tang = s.full ? 0.92 : 0.7;
    // the friction that slows a frozen suit's slide along the surface acts at its rim: it sets it spinning
    if (s.full) { _t.copy(s.vel).addScaledVector(n, -vn); s.spin.multiplyScalar(0.8).addScaledVector(_r.crossVectors(n, _t), (1 - tang) / (INERTIA / R)); }
    s.vel.addScaledVector(n, -vn * (1 + rest)); // reflect normal component
    _v.copy(n).multiplyScalar(s.vel.dot(n)); s.vel.sub(_v).multiplyScalar(tang).add(_v); // damp tangential
    if (speed > 1.5) emit('bump', { id: s.id, speed });
  }
}

function collide(s) {
  const p = s.pos;
  const inOpening = Math.abs(p.x) < GATE_HALF - R * 0.5 && Math.abs(p.y) < GATE_HALF - R * 0.5;
  if (inOpening && Math.abs(p.z) > H - R) { // the soldier's centre is over the opening: it is in (or entering) the corridor
    // in a corridor: box |x|,|y| < GATE_HALF, |z| < H+CORRIDOR
    const sz = Math.sign(p.z);
    if (Math.abs(p.x) > GATE_HALF - R) { p.x = Math.sign(p.x) * (GATE_HALF - R); tmpN.set(-Math.sign(p.x), 0, 0); bounce(s, tmpN); }
    if (Math.abs(p.y) > GATE_HALF - R) { p.y = Math.sign(p.y) * (GATE_HALF - R); tmpN.set(0, -Math.sign(p.y), 0); bounce(s, tmpN); }
    if (Math.abs(p.z) > H + CORRIDOR - R) { p.z = sz * (H + CORRIDOR - R); tmpN.set(0, 0, -sz); bounce(s, tmpN); }
  } else {
    for (let a = 0; a < 3; a++) {
      const v = p.getComponent(a);
      if (a === 2 && inOpening) continue;
      if (v > H - R) { p.setComponent(a, H - R); tmpN.set(0, 0, 0); tmpN.setComponent(a, -1); bounce(s, tmpN); }
      else if (v < -H + R) { p.setComponent(a, -H + R); tmpN.set(0, 0, 0); tmpN.setComponent(a, 1); bounce(s, tmpN); }
    }
    if (Math.abs(p.z) > H - R && !inOpening) p.z = Math.sign(p.z) * (H - R); // squeezed at the rim of an opening: clamp onto the frame plane
  }
  for (const st of W.stars) {
    if (p.x <= st.min.x - R || p.x >= st.max.x + R || p.y <= st.min.y - R || p.y >= st.max.y + R || p.z <= st.min.z - R || p.z >= st.max.z + R) continue;
    // a sphere against a box: push out along the line from the nearest point of the box, so edges and corners
    // are rounded exactly as nearestSurface sees them (a crawl can wrap round an edge instead of snagging on it)
    const cx = Math.max(st.min.x, Math.min(p.x, st.max.x)), cy = Math.max(st.min.y, Math.min(p.y, st.max.y)), cz = Math.max(st.min.z, Math.min(p.z, st.max.z));
    const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d >= R) continue;
    if (d > 1e-6) { tmpN.set(dx / d, dy / d, dz / d); p.set(cx, cy, cz).addScaledVector(tmpN, R); }
    else { // the centre is inside the box: out through the nearest face
      const px = st.h.x - Math.abs(p.x - st.c.x), py = st.h.y - Math.abs(p.y - st.c.y), pz = st.h.z - Math.abs(p.z - st.c.z);
      if (px <= py && px <= pz) { const sg = Math.sign(p.x - st.c.x) || 1; p.x = sg > 0 ? st.max.x + R : st.min.x - R; tmpN.set(sg, 0, 0); }
      else if (py <= pz) { const sg = Math.sign(p.y - st.c.y) || 1; p.y = sg > 0 ? st.max.y + R : st.min.y - R; tmpN.set(0, sg, 0); }
      else { const sg = Math.sign(p.z - st.c.z) || 1; p.z = sg > 0 ? st.max.z + R : st.min.z - R; tmpN.set(0, 0, sg); }
    }
    // a crawling hand slides round the edge; only a body arriving through the air bounces or catches
    if (s.crawl && s.contact) { const vn = s.vel.dot(tmpN); if (vn < 0) s.vel.addScaledVector(tmpN, -vn); } else bounce(s, tmpN);
  }
}

export function physicsStep(dt) {
  const list = W.soldiers, n = list.length;
  for (let i = 0; i < n; i++) {
    const s = list[i];
    if (s.dormant) continue;
    if (s.full) tumble(s, dt);
    if (s.grab && s.contact && !s.full) s.vel.set(0, 0, 0);
    // crawling: hand over hand along the surface being touched, glued to it
    if (s.crawl && s.contact && !s.full) {
      const cn = s.contact.n; _v.copy(s.crawl).addScaledVector(cn, -s.crawl.dot(cn)); s.vel.copy(_v); s.grab = false;
    } else if (s.crawl && !s.contact) s.crawl = null;
    s.pos.addScaledVector(s.vel, dt);
    collide(s);
    const res = nearestSurface(s.pos, tmpN, R);
    // a hand that is holding or crawling keeps hold over an edge: it wraps round a star's corner or onto a gate rim
    // instead of letting go and drifting off into the room at crawl speed
    const holding = (s.grab || s.crawl) && s.contact && !s.full;
    if (res.d < R + 0.35 || (holding && res.d < R + 1.2)) {
      if (s.contact) { s.contact.n.copy(tmpN); s.contact.kind = res.kind; s.contact.star = res.star; } else s.contact = { n: tmpN.clone(), kind: res.kind, star: res.star };
      s.contactT += dt;
      // AI arrival: grab the surface the moment it is within reach of the goal (thinking is too slow for this)
      if (s.pilot == null && !s.full && !s.fr.legs && s.ai.goal && s.pushCd <= 0 && s.pos.distanceTo(s.ai.goal) < Math.max(s.ai.arrive || 2.4, 4)) s.grab = true;
      if (s.pilot != null && s.wantGrab && !s.full && !s.fr.arms && !s.crawl && s.pushCd <= 0) s.grab = true;
    } else { s.contact = null; s.contactT = 0; if (s.grab) s.grab = false; }
    if (s.pushCd > 0) s.pushCd -= dt;
    // a grabbed or crawling soldier is glued to the surface it holds
    if ((s.grab || s.crawl) && s.contact) { const want = R + 0.02; if (res.d > want) s.pos.addScaledVector(tmpN, -(res.d - want)); }
  }
  // body against body: an impulse along the line of centres, weighted by mass (a body holding a surface is
  // anchored and takes it all), plus friction at the contact point, which is what sets a frozen suit tumbling.
  // Momentum is conserved in every collision between two free bodies
  const d2max = (2 * R) * (2 * R);
  for (let i = 0; i < n; i++) { const a = list[i]; if (a.dormant) continue; for (let j = i + 1; j < n; j++) { const b = list[j];
    if (b.dormant || a.hold === b || b.hold === a) continue;
    const dx = b.pos.x - a.pos.x, dy = b.pos.y - a.pos.y, dz = b.pos.z - a.pos.z; const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= d2max || d2 < 1e-6) continue;
    const ia = invMass(a), ib = invMass(b), it = ia + ib; if (!it) continue;
    const d = Math.sqrt(d2), pen = 2 * R - d; tmpN.set(dx / d, dy / d, dz / d);
    a.pos.addScaledVector(tmpN, -pen * ia / it); b.pos.addScaledVector(tmpN, pen * ib / it);
    _v.subVectors(b.vel, a.vel); const rv = _v.dot(tmpN); if (rv >= 0) continue;
    const e = a.full || b.full ? 0.5 : 0.15, jn = -(1 + e) * rv / it;
    _j.copy(tmpN).multiplyScalar(jn);
    _t.copy(_v).addScaledVector(tmpN, -rv); const vt = _t.length();
    if (vt > 1e-3) _j.addScaledVector(_t, -Math.min(0.3 * jn, vt / it) / vt); // friction opposes the slide
    applyImpulse(b, _j, _v2.copy(tmpN).multiplyScalar(-R)); applyImpulse(a, _j.negate(), _v2.negate());
    if (-rv > 3) { emit('bump', { id: a.id, speed: -rv, body: b.id }); emit('bump', { id: b.id, speed: -rv, body: a.id }); }
  } }
  holdStep();
}

/* carrying a frozen body: grab one within reach while drifting and it comes with you. The two share one velocity
   from the moment of the catch (momentum conserved: catch a fast drifter and you are carried off), it sits at arm's
   length where you look, and it takes the shots meant for you */
export function grabBody(s, o) {
  if (s.hold || !o || !o.full || o.dormant || o.heldBy) return false;
  s.hold = o; o.heldBy = s; s.crawl = null;
  o.holdQ = s.q.clone().invert().multiply(o.q); // keep the body's attitude, relative to yours
  o.spin.set(0, 0, 0);
  emit('hold', { id: s.id, body: o.id });
  return true;
}
export function releaseBody(s) { const o = s.hold; if (!o) return; s.hold = null; o.heldBy = null; emit('release', { id: s.id, body: o.id }); }
function holdStep() {
  for (const s of W.soldiers) {
    const o = s.hold; if (!o) continue;
    if (s.full || s.fr.arms || s.dormant || !o.full || o.dormant || s.pos.distanceToSquared(o.pos) > 16) { releaseBody(s); continue; }
    if (anchored(s)) o.vel.set(0, 0, 0);
    else { _v.copy(s.vel).multiplyScalar(s.mass).addScaledVector(o.vel, o.mass).divideScalar(s.mass + o.mass); s.vel.copy(_v); o.vel.copy(_v); }
    o.pos.copy(s.pos).addScaledVector(s.aim, 2 * R + 0.1);
    o.q.copy(s.q).multiply(o.holdQ); o.up.set(0, 1, 0).applyQuaternion(o.q); o.fwd.set(0, 0, 1).applyQuaternion(o.q);
    collide(o); // the carried body still cannot pass through a wall or a star
  }
}

// the direction a push actually takes: never into the surface, at least a little away from it
export function pushDir(n, dir, out) {
  out.copy(dir).normalize(); const along = out.dot(n);
  if (along < 0.2) out.addScaledVector(n, 0.2 - along).normalize();
  return out;
}
// push off the surface currently touched. dir is world; returns false if not possible
export function push(s, dir, speed) {
  if (!s.contact || s.full || s.fr.legs) return false;
  pushDir(s.contact.n, dir, _v2);
  speed *= s.mass / (s.mass + s.load); // the same legs drive whatever you carry: a flag in hand slows the push
  s.vel.multiplyScalar(0.15).addScaledVector(_v2, speed); s.grab = false; s.crawl = null; s.pushCd = 0.35; s.pushes++;
  emit('push', { id: s.id, speed });
  return true;
}

// another soldier within reach of your feet, when there is no surface: the nearest one, or null
export const BODY_REACH = 2 * R + 0.5;
export function bodyInReach(s) {
  let best = null, bd = BODY_REACH * BODY_REACH;
  for (const o of W.soldiers) { if (o === s || o.dormant) continue; const d2 = o.pos.distanceToSquared(s.pos); if (d2 < bd) { bd = d2; best = o; } }
  return best;
}
// push off another body. The push is a separation speed the two bodies share in inverse proportion to their
// masses (equal masses: half each; a heavy brute gives you most of it), unless the other one is holding a
// surface, which anchors it and gives you the whole push
export const pushShare = (s, other) => anchored(other) ? 1 : other.mass / (s.mass + other.mass);
export function pushOffBody(s, other, dir, speed) {
  if (s.full || s.fr.legs) return false;
  if (s.hold === other) releaseBody(s);
  _v.subVectors(s.pos, other.pos); const d = _v.length(); if (d < 1e-6) _v.set(0, 0, 1); else _v.divideScalar(d);
  pushDir(_v, dir, _v2);
  const share = pushShare(s, other); speed *= s.mass / (s.mass + s.load);
  s.vel.addScaledVector(_v2, speed * share); s.grab = false; s.crawl = null; s.pushCd = 0.35; s.pushes++;
  if (share < 1) { other.vel.addScaledVector(_v2, -speed * (1 - share)); other.grab = false; other.crawl = null; }
  emit('push', { id: s.id, speed: speed * share, off: other.id });
  return true;
}

// ray vs room (inner walls, gate corridors) and stars: returns nearest t
export function rayEnv(o, d) {
  let t = Infinity;
  for (let a = 0; a < 3; a++) { const da = d.getComponent(a); if (Math.abs(da) < 1e-9) continue; const oa = o.getComponent(a);
    for (const w of [H, -H]) { const tt = (w - oa) / da; if (tt > 0 && tt < t) {
      if (a === 2) { const hx = o.x + d.x * tt, hy = o.y + d.y * tt; if (Math.abs(hx) < GATE_HALF && Math.abs(hy) < GATE_HALF) { t = Math.min(t, tt + CORRIDOR); continue; } } t = tt; } } }
  for (const s of W.stars) { const th = rayAABB(o, d, s); if (th >= 0 && th < t) t = th; }
  return t;
}
// where a body of radius r moving from o along d first touches something: walls pulled in by r (the gate
// openings stay open), stars grown by r. A swept sphere, so a flight that grazes a star is seen to hit it
const _grown = { min: V3(), max: V3() };
export function sweepEnv(o, d, r) {
  let t = Infinity;
  for (let a = 0; a < 3; a++) { const da = d.getComponent(a); if (Math.abs(da) < 1e-9) continue; const oa = o.getComponent(a);
    for (const w of [H - r, -(H - r)]) { const tt = (w - oa) / da; if (tt > 0 && tt < t) {
      if (a === 2) { const hx = o.x + d.x * tt, hy = o.y + d.y * tt; if (Math.abs(hx) < GATE_HALF - r && Math.abs(hy) < GATE_HALF - r) { t = Math.min(t, tt + CORRIDOR); continue; } } t = tt; } } }
  for (const s of W.stars) {
    _grown.min.copy(s.min).subScalar(r + 0.05); _grown.max.copy(s.max).addScalar(r + 0.05);
    if (o.x > _grown.min.x && o.x < _grown.max.x && o.y > _grown.min.y && o.y < _grown.max.y && o.z > _grown.min.z && o.z < _grown.max.z) continue; // the star you are on: a push leaves it
    _grown.min.addScalar(0.05); _grown.max.subScalar(0.05); const th = rayAABB(o, d, _grown); if (th >= 0 && th < t) t = th;
  }
  return t;
}
export function rayAABB(o, d, s) { let t0 = -Infinity, t1 = Infinity; for (let a = 0; a < 3; a++) { const da = d.getComponent(a), oa = o.getComponent(a), mn = s.min.getComponent(a), mx = s.max.getComponent(a); if (Math.abs(da) < 1e-9) { if (oa < mn || oa > mx) return -1; continue; } let ta = (mn - oa) / da, tb = (mx - oa) / da; if (ta > tb) { const q = ta; ta = tb; tb = q; } t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return -1; } return t1 > 0 ? Math.max(t0, 0) : -1; }
export function raySphere(o, d, c, r) { _v.subVectors(o, c); const b = _v.dot(d), cc = _v.dot(_v) - r * r; const disc = b * b - cc; if (disc < 0) return -1; const sq = Math.sqrt(disc); let t = -b - sq; if (t < 0) t = -b + sq; return t; }

// line of sight between two points through the star field (bodies do not block sight)
export function los(a, b) { _v2.subVectors(b, a); const len = _v2.length(); if (len < 1e-6) return true; _v2.divideScalar(len); return rayEnv(a, _v2) > len - 0.5; }
// first star hit along a ray within maxT, or null
export function blockingStar(o, dir, maxT) { let best = null, bt = maxT; for (const st of W.stars) { const t = rayAABB(o, dir, st); if (t > 0 && t < bt) { bt = t; best = st; } } return best ? { star: best, t: bt } : null; }
export function nearestStar(p, filter) { let best = null, bd = Infinity; for (const st of W.stars) { if (filter && !filter(st)) continue; const d = st.c.distanceTo(p) - Math.max(st.h.x, st.h.y, st.h.z); if (d < bd) { bd = d; best = st; } } return best; }
