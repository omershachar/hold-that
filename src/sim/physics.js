// Zero-g movement: drift, collisions with the room, gate corridors and stars, grabbing, crawling,
// pushing off, body-body separation, and the ray queries the flash gun and the AI use.
import { H, GATE_HALF, CORRIDOR, R, V3 } from './constants.js';
import { W, emit } from './ctx.js';

const tmpN = V3(), _v = V3(), _v2 = V3();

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

function bounce(s, n) {
  const vn = s.vel.dot(n); if (vn < 0) {
    const speed = Math.abs(vn);
    // a live soldier catches the surface with hands and knees; a frozen one just ricochets
    const rest = s.full ? 0.45 : 0.08, tang = s.full ? 0.92 : 0.45;
    s.vel.addScaledVector(n, -vn * (1 + rest)); // reflect normal component
    _v.copy(n).multiplyScalar(s.vel.dot(n)); s.vel.sub(_v).multiplyScalar(tang).add(_v); // damp tangential
    // an AI soldier with somewhere to go catches the surface it lands on and pushes off again from there.
    // A pilot holding grab does the same: landing with Shift held is a catch, not a bounce
    if (!s.full && !s.fr.legs && ((s.pilot == null && s.ai.goal) || (s.pilot != null && s.wantGrab))) { s.vel.set(0, 0, 0); s.grab = true; }
    if (speed > 1.5) emit('bump', { id: s.id, speed });
  }
}

function collide(s) {
  const p = s.pos;
  const inOpening = Math.abs(p.x) < GATE_HALF - R * 0.5 && Math.abs(p.y) < GATE_HALF - R * 0.5;
  if (inOpening && Math.abs(p.z) > H - R) {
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
    if (p.x > st.min.x - R && p.x < st.max.x + R && p.y > st.min.y - R && p.y < st.max.y + R && p.z > st.min.z - R && p.z < st.max.z + R) {
      // penetration per axis against the R-expanded box
      const px = p.x > st.c.x ? st.max.x + R - p.x : p.x - (st.min.x - R);
      const py = p.y > st.c.y ? st.max.y + R - p.y : p.y - (st.min.y - R);
      const pz = p.z > st.c.z ? st.max.z + R - p.z : p.z - (st.min.z - R);
      if (px <= py && px <= pz) { const sg = Math.sign(p.x - st.c.x) || 1; p.x = sg > 0 ? st.max.x + R : st.min.x - R; tmpN.set(sg, 0, 0); }
      else if (py <= pz) { const sg = Math.sign(p.y - st.c.y) || 1; p.y = sg > 0 ? st.max.y + R : st.min.y - R; tmpN.set(0, sg, 0); }
      else { const sg = Math.sign(p.z - st.c.z) || 1; p.z = sg > 0 ? st.max.z + R : st.min.z - R; tmpN.set(0, 0, sg); }
      bounce(s, tmpN);
    }
  }
}

export function physicsStep(dt) {
  const list = W.soldiers, n = list.length;
  for (let i = 0; i < n; i++) {
    const s = list[i];
    if (s.grab && s.contact && !s.full) s.vel.set(0, 0, 0);
    // crawling: hand over hand along the surface being touched, glued to it
    if (s.crawl && s.contact && !s.full) {
      const cn = s.contact.n; _v.copy(s.crawl).addScaledVector(cn, -s.crawl.dot(cn)); s.vel.copy(_v); s.grab = false;
    } else if (s.crawl && !s.contact) s.crawl = null;
    s.pos.addScaledVector(s.vel, dt);
    collide(s);
    const res = nearestSurface(s.pos, tmpN, R);
    if (res.d < R + 0.35) {
      if (s.contact) { s.contact.n.copy(tmpN); s.contact.kind = res.kind; s.contact.star = res.star; } else s.contact = { n: tmpN.clone(), kind: res.kind, star: res.star };
      s.contactT += dt;
      // AI arrival: grab the surface the moment it is within reach of the goal (thinking is too slow for this)
      if (s.pilot == null && !s.full && !s.fr.legs && s.ai.goal && s.pushCd <= 0 && s.pos.distanceTo(s.ai.goal) < Math.max(s.ai.arrive || 2.4, 4)) s.grab = true;
      if (s.pilot != null && s.wantGrab && !s.full && !s.crawl) s.grab = true;
    } else { s.contact = null; s.contactT = 0; if (s.grab) s.grab = false; }
    if (s.pushCd > 0) s.pushCd -= dt;
    // a grabbed or crawling soldier is glued to the surface it holds
    if ((s.grab || s.crawl) && s.contact) { const want = R + 0.02; if (res.d > want) s.pos.addScaledVector(tmpN, -(res.d - want)); }
  }
  // soft body-body repulsion so soldiers do not share a space. A pilot is never shoved by the AI
  const d2max = (2 * R) * (2 * R);
  for (let i = 0; i < n; i++) { const a = list[i]; for (let j = i + 1; j < n; j++) { const b = list[j];
    const dx = b.pos.x - a.pos.x, dy = b.pos.y - a.pos.y, dz = b.pos.z - a.pos.z; const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < d2max && d2 > 1e-6) { const d = Math.sqrt(d2), pen = (2 * R - d) * 0.5; const nx = dx / d, ny = dy / d, nz = dz / d;
      const ap = a.pilot != null, bp = b.pilot != null;
      const ma = (a.grab || (ap && !bp)) ? 0 : 1, mb = (b.grab || (bp && !ap)) ? 0 : 1, tot = ma + mb || 1;
      a.pos.x -= nx * pen * 2 * ma / tot; a.pos.y -= ny * pen * 2 * ma / tot; a.pos.z -= nz * pen * 2 * ma / tot;
      b.pos.x += nx * pen * 2 * mb / tot; b.pos.y += ny * pen * 2 * mb / tot; b.pos.z += nz * pen * 2 * mb / tot;
      const rv = (b.vel.x - a.vel.x) * nx + (b.vel.y - a.vel.y) * ny + (b.vel.z - a.vel.z) * nz;
      if (rv < 0) { const k = -rv * 0.5; if (ma) { a.vel.x -= nx * k; a.vel.y -= ny * k; a.vel.z -= nz * k; } if (mb) { b.vel.x += nx * k; b.vel.y += ny * k; b.vel.z += nz * k; } }
    } } }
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
  s.vel.multiplyScalar(0.15).addScaledVector(_v2, speed); s.grab = false; s.crawl = null; s.pushCd = 0.35; s.pushes++;
  emit('push', { id: s.id, speed });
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
export function rayAABB(o, d, s) { let t0 = -Infinity, t1 = Infinity; for (let a = 0; a < 3; a++) { const da = d.getComponent(a), oa = o.getComponent(a), mn = s.min.getComponent(a), mx = s.max.getComponent(a); if (Math.abs(da) < 1e-9) { if (oa < mn || oa > mx) return -1; continue; } let ta = (mn - oa) / da, tb = (mx - oa) / da; if (ta > tb) { const q = ta; ta = tb; tb = q; } t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return -1; } return t1 > 0 ? Math.max(t0, 0) : -1; }
export function raySphere(o, d, c, r) { _v.subVectors(o, c); const b = _v.dot(d), cc = _v.dot(_v) - r * r; const disc = b * b - cc; if (disc < 0) return -1; const sq = Math.sqrt(disc); let t = -b - sq; if (t < 0) t = -b + sq; return t; }

// line of sight between two points through the star field (bodies do not block sight)
export function los(a, b) { _v2.subVectors(b, a); const len = _v2.length(); if (len < 1e-6) return true; _v2.divideScalar(len); return rayEnv(a, _v2) > len - 0.5; }
// first star hit along a ray within maxT, or null
export function blockingStar(o, dir, maxT) { let best = null, bt = maxT; for (const st of W.stars) { const t = rayAABB(o, dir, st); if (t > 0 && t < bt) { bt = t; best = st; } } return best ? { star: best, t: bt } : null; }
export function nearestStar(p, filter) { let best = null, bd = Infinity; for (const st of W.stars) { if (filter && !filter(st)) continue; const d = st.c.distanceTo(p) - Math.max(st.h.x, st.h.y, st.h.z); if (d < bd) { bd = d; best = st; } } return best; }
