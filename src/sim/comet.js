// Comet (MODES.comet): one ball, the comet, floats in the room. Touch it to carry it, throw it (the throw key, or the cut while carrying), pass it; a carrier frozen lets it go.
// Each side has rings near its own end; the comet thrown through one of the other side's rings, from the side that faces the middle, scores COMET.ring.points. Now and then the firefly shows:
// small, quick, erratic, and worth COMET.fly.points to whoever touches it. Everything here runs inside step(): seeded, no DOM. The firefly's dice are its own stream from the world's seed,
// so nothing else in the world moves its path, and it moves nothing else's.
import { H, R, V3, COMET, mulberry, dsin, dcos } from './constants.js';
import { W, emit } from './ctx.js';
import { nearestSurface, anchored } from './physics.js';
import { isActive, pilotStats } from './combat.js';

const B = COMET.ball, RING = COMET.ring, FLY = COMET.fly;
const _n = V3(), _p = V3(), _q = V3(), _d = V3();

/* ---- where things are: found once, from the room, the same on every machine (a client's mirror builds them as the room does) ---- */
// a spot is clear when nothing (a wall, a star) is within `room` metres of it
const clearAt = (p, room) => nearestSurface(p, _n, room).d > room;
// the offsets a ring may take round the axis of the room, nearest the axis first: the middle, then rings of eight further out
const OFFSETS = [[0, 0]]; for (const rad of [9, 15, 21, 27]) for (let k = 0; k < 8; k++) OFFSETS.push([Math.round(dcos(k * Math.PI / 4) * rad), Math.round(dsin(k * Math.PI / 4) * rad)]);
// side 0's rings at +z, side 1's at -z, each the other's turned through the middle of the room (fair to both). A ring faces the middle: n points from it toward the far end.
// The first clear depths and offsets are taken, the rings at least 3 radii apart; a room too packed for that takes what it has, and in the end the axis itself
export function placeRings() {
  const out = [], need = RING.r + 1.6;
  for (const k of RING.z) { if (out.length >= RING.n) break;
    for (const [x, y] of OFFSETS) { if (out.length >= RING.n) break;
      const z = H * k, p = V3(x, y, z), q = V3(-x, -y, -z);
      if (!clearAt(p, need) || !clearAt(q, need) || out.some(o => o.distanceTo(p) < RING.r * 3)) continue;
      out.push(p); } }
  for (let i = out.length; i < RING.n; i++) out.push(V3((i - 1) * RING.r * 3, 0, H * RING.z[0]));
  const rings = [];
  out.forEach((c, i) => { rings.push({ i: rings.length, side: 0, c: c.clone(), n: V3(0, 0, -1) }); });
  out.forEach(c => { rings.push({ i: rings.length, side: 1, c: V3(-c.x, -c.y, -c.z), n: V3(0, 0, 1) }); });
  return rings;
}
// where the comet starts and comes back to: the clear spot nearest the middle on the plane halfway between the gates (as far from one side's rings as from the other's)
export function ballSpot() {
  for (let d = 0; d <= 40; d += 2) for (const [x, y] of [[0, d], [0, -d], [d, 0], [-d, 0], [d, d], [-d, -d], [d, -d], [-d, d]]) { const p = V3(x, y, 0); if (clearAt(p, B.r + 5)) return p; }
  return V3(0, 0, 0);
}
export function setupComet(w) {
  const spot = ballSpot();
  w.rings = placeRings();
  w.ball = { ball: true, side: -1, spot, pos: spot.clone(), vel: V3(), state: 'loose', carrier: null, touchT: 0, noCatch: -1, noCatchT: 0, by: -1, waitT: 0, dragT: 0 };
  // the firefly: its own dice (k: the state of its stream, a number, so a world can be hashed and sent), away until `next`
  w.fly = { k: (w.seed ^ 0x2f1a5c3) >>> 0, state: 'away', next: FLY.first, pos: V3(), vel: V3(), head: V3(0, 0, 1), speed: 0, turnT: 0, until: 0 };
}

/* ---- the firefly's dice: mulberry32, its state kept in fly.k ---- */
export function flyRand(f, a = 1, b) { const r = mulberry(f.k)(); f.k = (f.k + 0x6D2B79F5) >>> 0; return b === undefined ? r * a : a + r * (b - a); }
function flyHeading(f, out) { const z = flyRand(f, -1, 1), t = flyRand(f, 0, Math.PI * 2), c = Math.sqrt(1 - z * z); return out.set(dcos(t) * c, dsin(t) * c, z); }

/* ---- the comet in hands ---- */
function takeBall(b, s) {
  b.state = 'carried'; b.carrier = s; s.carry = b; s.load = B.mass; b.by = s.id; b.side = s.army.side;
  emit('ball', { what: 'taken', by: s.id, side: s.army.side });
}
export function dropBall(s) {
  const b = s.carry; if (!b || !b.ball) return; s.carry = null; s.load = 0;
  b.state = 'loose'; b.carrier = null; b.touchT = W.time; b.dragT = 0; b.vel.copy(s.vel); b.noCatch = s.id; b.noCatchT = W.time + B.noCatch;
  emit('ball', { what: 'dropped', by: s.id, side: s.army.side });
}
// two kilos thrown at 18 m/s: the comet goes one way, the thrower drifts back a little the other
export function throwBall(s, aim) {
  const b = s.carry; if (!b || !b.ball || s.full || s.fr.arms) return false;
  s.carry = null; s.load = 0; b.state = 'loose'; b.carrier = null; b.touchT = W.time; b.noCatch = s.id; b.noCatchT = W.time + B.noCatch; b.by = s.id; b.side = s.army.side; b.dragT = W.time + B.grace;
  b.pos.copy(s.pos).addScaledVector(aim, R + B.r + 0.1);
  b.vel.copy(s.vel).addScaledVector(aim, B.throwSpeed);
  if (!anchored(s)) s.vel.addScaledVector(aim, -B.throwSpeed * B.mass / s.mass);
  emit('ball', { what: 'thrown', by: s.id, side: s.army.side });
  return true;
}
// where the comet comes back to after a goal: nearer the side that conceded (its rings are at its own end), B.restart of the room's half-length from the middle, the nearest clear spot toward it
export function restartSpot(b, conceded, out) {
  out.copy(b.spot); const dir = conceded === 0 ? 1 : -1;
  for (let f = B.restart; f > 0.02; f *= 0.7) { _d.copy(b.spot); _d.z += dir * H * f; if (clearAt(_d, B.r + 5)) return out.copy(_d); }
  return out;
}
function homeBall(b, what, conceded = -1) {
  if (b.carrier) { b.carrier.carry = null; b.carrier.load = 0; }
  b.state = what === 'scored' ? 'wait' : 'loose'; b.carrier = null; if (what === 'scored' && conceded >= 0) restartSpot(b, conceded, b.pos); else b.pos.copy(b.spot); b.dragT = 0; b.vel.set(0, 0, 0); b.touchT = W.time; b.waitT = W.time + B.wait; b.noCatch = -1;
}

/* ---- through a ring ---- */
// the comet's way this tick, p0 to p1, through ring r: it crossed the ring's plane from the face that looks at the middle to the back, inside the hoop (less the comet's own radius, so a
// comet that clips the hoop does not count). From behind, or past the hoop, it does not
export function throughRing(r, p0, p1, rad = RING.r - B.r) {
  const d0 = _d.subVectors(p0, r.c).dot(r.n), d1 = _q.subVectors(p1, r.c).dot(r.n);
  if (!(d0 > 0 && d1 <= 0)) return false;
  const t = d0 / (d0 - d1); _p.lerpVectors(p0, p1, t).sub(r.c); _p.addScaledVector(r.n, -_p.dot(r.n));
  return _p.lengthSq() < rad * rad;
}

// the comet at p moving at v, pushed out of the steel it is in and bounced off it with a little loss (n is scratch for the surface's normal). Returns the speed it hit at, 0 when it did not bounce. The bots' forecast (mind/lead.js ballPath) flies it by this too
export function bounceOff(p, v, n) {
  const res = nearestSurface(p, n, B.r); if (res.d >= B.r) return 0;
  p.addScaledVector(n, B.r - res.d); const vn = v.dot(n); if (vn >= 0) return 0;
  v.addScaledVector(n, -vn * (1 + B.bounce)); return -vn;
}

/* ---- the tick ---- */
export function cometStep(dt) {
  const b = W.ball, fly = W.fly;
  if (b.state === 'wait') { if (W.time >= b.waitT) { b.state = 'loose'; b.touchT = W.time; emit('ball', { what: 'back' }); } }
  else if (b.state === 'carried') { const c = b.carrier; b.pos.copy(c.pos).addScaledVector(c.up, 0.9); b.vel.copy(c.vel); }
  else {
    // loose: straight lines, bouncing off the steel with a little loss, and through a ring scores
    // a loose comet slows a little, once its throw's grace is over (a throw at a ring flies true); a bounce ends the grace
    if (W.time >= b.dragT && B.drag) b.vel.multiplyScalar(1 / (1 + B.drag * dt));
    _p.copy(b.pos); b.pos.addScaledVector(b.vel, dt);
    for (const r of W.rings) if (throughRing(r, _p, b.pos)) { const side = 1 - r.side; W.score[side] += RING.points; const by = W.soldiers[b.by], ps = by && by.army.side === side ? pilotStats(by) : null; if (ps) ps.captures++;
      emit('ball', { what: 'scored', ring: r.i, side, by: b.by, at: r.c.toArray(), points: RING.points }); homeBall(b, 'scored', r.side); return flyStep(fly, dt); }
    const hit = bounceOff(b.pos, b.vel, _n);
    if (hit) { b.dragT = 0; if (hit > 2) emit('ballbump', { speed: hit }); }
    if (W.time - b.touchT > B.back) { homeBall(b, 'back'); emit('ball', { what: 'back' }); }
    else for (const s of W.soldiers) {
      if (!isActive(s) || s.carry || s.fr.arms || s.mount != null || s.dormant || s.pos.distanceToSquared(b.pos) > B.touch * B.touch) continue;
      if (s.id === b.noCatch && W.time < b.noCatchT) continue;
      takeBall(b, s); break;
    }
  }
  flyStep(fly, dt);
}
// the firefly: away for a while, then somewhere near the middle, flitting; flying from the nearest suit when one comes close; caught by a touch
function flyStep(f, dt) {
  if (f.state === 'away') {
    if (W.time < f.next) return;
    let p = null; for (let k = 0; k < 8 && !p; k++) { _p.set(flyRand(f, -18, 18), flyRand(f, -18, 18), flyRand(f, -H * 0.35, H * 0.35)); if (clearAt(_p, 2)) p = _p; }
    f.pos.copy(p || W.ball.spot); f.vel.set(0, 0, 0); flyHeading(f, f.head); f.speed = flyRand(f, FLY.speed[0], FLY.speed[1]); f.turnT = W.time + flyRand(f, FLY.turn[0], FLY.turn[1]);
    f.state = 'live'; f.until = W.time + FLY.life; emit('fly', { what: 'up', at: f.pos.toArray() }); return;
  }
  if (W.time >= f.until) { f.state = 'away'; f.next = W.time + flyRand(f, FLY.away[0], FLY.away[1]); emit('fly', { what: 'gone', at: f.pos.toArray() }); return; }
  if (W.time >= f.turnT) { flyHeading(f, f.head); f.speed = flyRand(f, FLY.speed[0], FLY.speed[1]); f.turnT = W.time + flyRand(f, FLY.turn[0], FLY.turn[1]); }
  // shy: the nearest suit inside FLY.shy turns it away from him, half its heading
  let near = null, nd = FLY.shy * FLY.shy; for (const s of W.soldiers) { if (!isActive(s) || s.dormant) continue; const d2 = s.pos.distanceToSquared(f.pos); if (d2 < nd) { nd = d2; near = s; } }
  _q.copy(f.head); if (near) { _d.subVectors(f.pos, near.pos).normalize(); _q.multiplyScalar(0.5).addScaledVector(_d, 0.5); if (_q.lengthSq() < 1e-6) _q.copy(_d); _q.normalize(); }
  // it turns quickly, never at once: a soldier can read where it is going, a moment ahead
  _q.multiplyScalar(f.speed); f.vel.lerp(_q, Math.min(1, dt * 6));
  f.pos.addScaledVector(f.vel, dt);
  // it stays in the middle of the room, between the rings, and off the steel
  const zl = H * 0.5; if (Math.abs(f.pos.z) > zl) { f.pos.z = Math.sign(f.pos.z) * zl; f.vel.z *= -1; f.head.z = -Math.abs(f.head.z) * Math.sign(f.pos.z); }
  const res = nearestSurface(f.pos, _n, FLY.r + 0.5);
  if (res.d < FLY.r + 0.5) { f.pos.addScaledVector(_n, FLY.r + 0.5 - res.d); const vn = f.vel.dot(_n); if (vn < 0) f.vel.addScaledVector(_n, -2 * vn); const hn = f.head.dot(_n); if (hn < 0) f.head.addScaledVector(_n, -2 * hn); }
  for (const s of W.soldiers) {
    if (!isActive(s) || s.dormant || s.pos.distanceToSquared(f.pos) > FLY.touch * FLY.touch) continue;
    W.score[s.army.side] += FLY.points; f.state = 'away'; f.next = W.time + flyRand(f, FLY.away[0], FLY.away[1]);
    emit('fly', { what: 'caught', by: s.id, side: s.army.side, at: f.pos.toArray(), points: FLY.points }); return;
  }
}
// what a world's comet and firefly add to its hash: only a world that has them
export function cometHash(w, mix) {
  const b = w.ball; if (!b) return; mix(['loose', 'carried', 'wait'].indexOf(b.state)); mix(b.carrier ? b.carrier.id : -1); mix(b.pos.x); mix(b.pos.y); mix(b.pos.z); mix(b.vel.x); mix(b.vel.y); mix(b.vel.z);
  const f = w.fly; mix(f.state === 'live' ? 1 : 0); mix(f.pos.x); mix(f.pos.y); mix(f.pos.z); mix(f.k % 100000);
}
