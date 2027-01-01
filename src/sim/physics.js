// Zero-g movement: drift, collisions with the room, gate corridors and stars, grabbing, crawling,
// pushing off, body-body collisions that trade momentum (and spin a frozen suit), carrying a frozen body,
// and the ray queries the flash gun and the AI use.
import * as THREE from 'three';
import { PUSH_MIN, PUSH_MAX, H, HX, HY, GRAV, GATE_HALF, GATE_R, SPHERE_R, CORRIDOR, R, BODY_R, REACH, V3, INERTIA, ABSORB, LEGS, LINE, SWING, SPIN, HOLD, LEGS_DRIFT, GRID, dexp, sq, qAxisAngle, qSlerp, STEP } from './constants.js';
import { W, emit } from './ctx.js';
import { dsin, dcos, dacos, datan2 } from './dmath.js';
import { gridOf, gridOfList, near, alongRay, coversAll } from './grid.js';
import { freeHanded } from './twohand.js';
import { blockStep, noteHit, noteBump, contactInvMass } from './formation.js';
import { landing, settleImpacts, ropePull, ropeLength, payLanding, refillRate, anchorOf, fixedRope } from './gravity.js';
import { towed } from './tow.js';
import { edgeMove } from './ledge.js';
import { gloveMove } from './gloves.js';
import { inJump } from './jump.js';
import { BRINK, overEdge, onRock } from './brink.js';
import { GREAT } from './greattree.js';

const half = a => a === 1 ? HY : (a === 0 ? HX : H) + (W.brink ? BRINK.far : 0); // (past the edge of the Open City the sides are far out: brink.js)
const top = a => a === 1 && W.great ? GREAT.top : half(a); // (over the land of the Great Tree, and so over the whole city with it, the sky is open: greattree.js)
// a box room's half size along an axis: the same on all three everywhere but a room with a ground
let tickDt = 0; // the tick being stepped, for what a surface takes from a body lying on it
const _hn = V3(), _hL = V3(), _hm = V3(), _hw = V3(), _hx = V3(), _hv = V3(), _hrs = V3(), _hro = V3(), _hp = V3(), _hq = V3(), _hz = V3();
let _bx = new Float64Array(0), _by = _bx, _bz = _bx; // the bodies' places for one pass of body against body
const _bp = V3(), tmpN = V3(), _v = V3(), _v2 = V3(), _t = V3(), _j = V3(), _r = V3(), _w = V3(), _c = V3(), _a = V3(), _dq = new THREE.Quaternion();

// a body holding a surface is anchored to the room: it takes any impulse and does not move
export const anchored = s => s.grab && !!s.contact && !s.full;
const invMass = s => anchored(s) ? 0 : 1 / s.mass;
// a box room's walls, for a place only: a body another has just pushed is put back inside them (no speed changes: the next tick's collision does that), so no tick ends with a suit in a wall
function keepInRoom(p) { if (W.round) return; const open = Math.abs(p.x) < gateHalf() - R * 0.5 && Math.abs(p.y) < gateHalf() - R * 0.5; for (let a = 0; a < 3; a++) { if (a === 2 && open) continue; const h = half(a) - R, v = p.getComponent(a), t = top(a) - R; if (v > t) p.setComponent(a, t); else if (v < -h && !(a === 1 && overEdge(p))) p.setComponent(a, -h); } }
// an impulse J (N s, world) at offset r from a body's centre: a frozen suit starts to tumble; a live one rights itself
export function applyImpulse(s, J, r) {
  const im = invMass(s); if (!im) return;
  s.vel.addScaledVector(J, im);
  if (r) addSpin(s, r, J);
}
// torque from an impulse J at offset r. A frozen suit is a rigid lump; a live one has limbs, and takes it scaled down (see SPIN)
function addSpin(s, r, J) {
  if (s.orb) return;
  _r.crossVectors(r, J);
  s.spin.addScaledVector(_r, s.full ? 1 / (s.mass * INERTIA) : SPIN.torque / s.I); capSpin(s);
}
// every body's spin has a ceiling: a live suit's SPIN.max, a frozen one's SPIN.frozen, which a hand closing on it can still stop (grabBody)
export const capSpin = s => { const m = s.full ? SPIN.frozen : SPIN.max; if (s.spin.lengthSq() > m * m) s.spin.setLength(m); };
// a frozen suit keeps whatever spin it was given, up to SPIN.frozen: nothing in the room damps it but what it hits
function tumble(s, dt) {
  const w = s.spin.length(); if (w < 1e-4) return;
  qAxisAngle(_dq, _v.copy(s.spin).divideScalar(w), w * dt); s.q.premultiply(_dq).normalize();
  s.up.set(0, 1, 0).applyQuaternion(s.q); s.fwd.set(0, 0, 1).applyQuaternion(s.q);
}
// a live body's angular momentum is constant in the air: tucking speeds it up, arms out slows it. The look does not turn with it:
// s.tq is the body's attitude on top of where the pilot (or the AI) faces, so aim stays steady and only the suit tumbles
export const poseInertia = s => s.tucked ? SPIN.tuck : s.wantGrab && !s.contact ? SPIN.spread : SPIN.normal;
// ownTurn: a pilot held turns his own look with the pair, so the tumble is already in where he faces. It stays out of his picture (render.js) and out of where he is hit (combat.drawnQ) until he is let go and upright again
export const turnOwn = s => { if (s.heldBy && s.pilot != null) s.ownTurn = true; else if (s.ownTurn && (!s.tq || Math.abs(s.tq.w) >= 0.9999)) s.ownTurn = false; };
function liveSpin(s, dt) {
  const I = poseInertia(s); if (I !== s.I) { s.spin.multiplyScalar(s.I / I); s.I = I; }
  turnOwn(s); const w = s.spin.length();
  // in a grip the one held turns with the pair and keeps the turn; the holder's body is his look, which is what the pair follows, so his suit rights itself to it
  if (s.hold) { if (s.tq.w < 0.9999) qSlerp(s.tq, _dq.identity(), Math.min(1, 8 * dt)); return; }
  if (w < 1e-4) { if (s.tq.w < 0) s.tq.set(-s.tq.x, -s.tq.y, -s.tq.z, -s.tq.w); if (!s.heldBy && s.tq.w < 0.9999) qSlerp(s.tq, _dq.identity(), Math.min(1, 8 * dt)); return; }
  qAxisAngle(_dq, _v.copy(s.spin).divideScalar(w), w * dt); s.tq.premultiply(_dq).normalize();
  // the suit steadies itself (SPIN.settle), but not in somebody's hand, nor as one of a block, which turns as one
  if (s.heldBy || s.block) return;
  s.spin.multiplyScalar(dexp(-SPIN.settle * dt)); if (w < SPIN.level) levelOut(s.tq, dt); if (w < 0.1) stopSpin(s);
}
// a suit nearly done tumbling turns upright to where it faces (the mirror does the same, net/protocol.js: it works the tumble out from the spin it is sent)
const levelOut = (tq, dt) => { if (tq.w < 0) tq.set(-tq.x, -tq.y, -tq.z, -tq.w); qSlerp(tq, _dq.identity(), Math.min(1, SPIN.right * dt)); }; // (a turn past half way round is the same turn the other way: upright is w = 1)
const stopSpin = s => { s.spin.set(0, 0, 0); };

// half the side of a box room's gate opening: none at all in a room without gates (the City: its walls are the edge of the map), so nothing is ever over one
const gateHalf = () => W.noGates ? -Infinity : GATE_HALF;
// is a point over the gate opening (in x, y)? Square in the steel room, round in the sphere
export const overGate = (x, y, margin = 0) => W.round ? x * x + y * y < sq(GATE_R - margin) : Math.abs(x) < gateHalf() - margin && Math.abs(y) < gateHalf() - margin;

/* an octahedral star: |x| + |y| + |z| <= s about its centre. Signed distance from p (negative inside), with the outward
   normal at the nearest point written to outN. By the regions of the shape's faces and edges; the vertices come with the edges */
const OCT_K = 1 / Math.sqrt(3);
function octaDist(p, st, outN) {
  const rx = p.x - st.c.x, ry = p.y - st.c.y, rz = p.z - st.c.z, s = st.s;
  const sx = rx < 0 ? -1 : 1, sy = ry < 0 ? -1 : 1, sz = rz < 0 ? -1 : 1;
  const x = rx * sx, y = ry * sy, z = rz * sz, m = x + y + z - s;
  let q0, q1, q2, which;
  if (3 * x < m) { q0 = x; q1 = y; q2 = z; which = 0; } else if (3 * y < m) { q0 = y; q1 = z; q2 = x; which = 1; } else if (3 * z < m) { q0 = z; q1 = x; q2 = y; which = 2; }
  else { if (outN) outN.set(sx * OCT_K, sy * OCT_K, sz * OCT_K); return m * OCT_K; }
  const k = Math.max(0, Math.min(s, 0.5 * (q2 - q1 + s))), d0 = q0, d1 = q1 - s + k, d2 = q2 - k, d = Math.sqrt(d0 * d0 + d1 * d1 + d2 * d2);
  if (outN) {
    if (d < 1e-9) outN.set(sx * OCT_K, sy * OCT_K, sz * OCT_K);
    else if (which === 0) outN.set(sx * d0 / d, sy * d1 / d, sz * d2 / d);
    else if (which === 1) outN.set(sx * d2 / d, sy * d0 / d, sz * d1 / d);
    else outN.set(sx * d1 / d, sy * d2 / d, sz * d0 / d);
  }
  return d;
}
// a box star in a round room (the hull's pieces): the distance from p, 0 inside, and the outward normal, as nearestSurface finds them in a box room
function boxDist(p, s, outN) {
  const dx = Math.max(s.min.x - p.x, 0, p.x - s.max.x), dy = Math.max(s.min.y - p.y, 0, p.y - s.max.y), dz = Math.max(s.min.z - p.z, 0, p.z - s.max.z), d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (d > 0) { outN.set(p.x < s.min.x ? -dx : p.x > s.max.x ? dx : 0, p.y < s.min.y ? -dy : p.y > s.max.y ? dy : 0, p.z < s.min.z ? -dz : p.z > s.max.z ? dz : 0).normalize(); return d; }
  const px = s.h.x - Math.abs(p.x - s.c.x), py = s.h.y - Math.abs(p.y - s.c.y), pz = s.h.z - Math.abs(p.z - s.c.z);
  if (px <= py && px <= pz) outN.set(Math.sign(p.x - s.c.x) || 1, 0, 0); else if (py <= pz) outN.set(0, Math.sign(p.y - s.c.y) || 1, 0); else outN.set(0, 0, Math.sign(p.z - s.c.z) || 1);
  return 0;
}
// the sphere room's surfaces: glass, the two flat hubs, the round gates and their tunnels, then the stars
function nearestSurfaceSphere(p, outN, radius) {
  let best = Infinity, kind = null, star = null;
  const rho = Math.hypot(p.x, p.y), inOpening = rho < GATE_R, az = Math.abs(p.z), sz = Math.sign(p.z) || 1;
  if (inOpening && az >= H) { // (in front of the mouth the rim below is the nearest of the tunnel: the two agree at its plane)
    const dr = GATE_R - rho, dz = (H + CORRIDOR) - az;
    if (dr < dz) { best = dr; if (rho > 1e-6) outN.set(-p.x / rho, -p.y / rho, 0); else outN.set(1, 0, 0); } else { best = dz; outN.set(0, 0, -sz); }
    return { d: best, kind: 'gate', star };
  }
  if (inOpening) { // the hub's rim around the hole
    const dr = GATE_R - rho, dz = H - az, d = Math.hypot(dr, dz);
    if (d > 1e-6) { best = d; const f = rho > 1e-6 ? -dr / rho : 0; outN.set(p.x * f, p.y * f, -sz * dz).divideScalar(d); kind = 'gate'; }
  } else if (H - az < best) { best = H - az; outN.set(0, 0, -sz); kind = 'wall'; }
  const len = p.length(), dg = SPHERE_R - len;
  if (dg < best) { best = dg; if (len > 1e-6) outN.copy(p).divideScalar(-len); kind = 'wall'; }
  // the stars, out of a square that grows until nothing outside it can be nearer (nearSquare), in the order of the list
  const stars = W.stars, wb = best, wk = kind; _wn.copy(outN);
  for (let r = Math.min(wb, GRID.cell); ; r *= 2) {
    const list = nearSquare(p, r); best = wb; kind = wk; star = null; outN.copy(_wn);
    for (let j = 0; j < list.length; j++) { const st = stars[list[j]];
      if (!st.s) { const d = boxDist(p, st, _oN); if (d < best) { best = d; outN.copy(_oN); kind = 'star'; star = st; } continue; }
      // the distance to a face's plane never exceeds the true distance: a cheap way past most of them
      if ((Math.abs(p.x - st.c.x) + Math.abs(p.y - st.c.y) + Math.abs(p.z - st.c.z) - st.s) * OCT_K >= best) continue;
      const d = octaDist(p, st, _oN);
      if (d < best) { best = d; outN.copy(_oN); kind = 'star'; star = st; }
    }
    if (best < r || r >= wb || _all) break;
  }
  return { d: best, kind, star };
}
// the stars that meet a square 2r across round p over the ground, in the order of the list. A star outside it is more than r from p, so once the nearest found is nearer than r
// (or than the walls) the search is over; until then the square doubles. _all: the square held every star
const PAD = 0.01, _ns = [], _wn = V3(); let _all = false;
function nearSquare(p, r) { const g = gridOf(W), ax = p.x - r - PAD, az = p.z - r - PAD, bx = p.x + r + PAD, bz = p.z + r + PAD; _all = GRID.off || g.small || coversAll(g, ax, az, bx, bz); return near(g, ax, az, bx, bz, _ns); }
const _oN = V3();

// nearest surface to point p (walls incl. gate openings + corridors, and stars). writes the normal to outN
export function nearestSurface(p, outN, radius) {
  if (W.round) return nearestSurfaceSphere(p, outN, radius);
  let best = Infinity, kind = null, star = null;
  const inOpening = Math.abs(p.x) < gateHalf() && Math.abs(p.y) < gateHalf();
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
    const h = half(a), d1 = top(a) - v, d2 = v + h;
    if (d1 < best) { best = d1; outN.set(0, 0, 0); outN.setComponent(a, -1); kind = 'wall'; }
    if (d2 < best && !(a === 1 && overEdge(p))) { best = d2; outN.set(0, 0, 0); outN.setComponent(a, 1); kind = 'wall'; }
  }
  const stars = W.stars, wb = best, wk = kind; _wn.copy(outN);
  for (let r = Math.min(wb, GRID.cell); ; r *= 2) { // (as in the sphere: nearSquare)
    const list = nearSquare(p, r); best = wb; kind = wk; star = null; outN.copy(_wn);
    for (let j = 0; j < list.length; j++) { const s = stars[list[j]];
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
    if (best < r || r >= wb || _all) break;
  }
  return { d: best, kind, star };
}

// a live soldier who meets a surface either catches it (hands and knees) or ricochets off it
export const CATCH_SPEED = 1.5;   // arriving slower than this, anyone with working arms just catches
// everyone folds on arrival but the Drift, which just lands and comes on
const folds = s => !s.zombie;
// the command said `loose` and Grab is not held: no surface keeps him, however softly he meets it (under gravity the ground still does)
export const loose = s => !!s.loose && !s.wantGrab && !W.gravity;
function catches(s, speed) {
  if (s.full || s.orb || s.fr.arms) return false;         // no hands to catch with
  return s.wantGrab || !loose(s) && (s.autoCatch || speed < CATCH_SPEED);
}
// the fold: arrival stops over a distance. Into the surface the hands hold you off at once, and that speed is gone; along it you keep sliding
// while the body takes up the speed. Harder arrivals take longer, and Space inside the fold leaves with the slide you still have
function startAbsorb(s, n, speed) {
  s.vel.addScaledVector(n, -s.vel.dot(n));
  const v0 = s.vel.length(); s.absorb = { t: 0, T: Math.min(ABSORB.max, ABSORB.base + ABSORB.perSpeed * (speed + v0)), v0, vn: speed, n: n.clone() }; s.grab = false; s.crawl = null; s.run = null;
}
// a room whose walls are a floating room's (moves.js, wall): is this a wall, met in the air (wall.off of clear air under his feet)? Then it is a floating room's wall: he folds on it and kicks off it as he would there
const _down = V3(0, -1, 0);
const offWall = (s, n) => !!W.mv.wall && W.gravity > 0 && n.y < GRAV.footing && sweepEnv(s.pos, _down, R * 0.5) > R * 0.5 + W.mv.wall.off;
/* The run along a wall (moves.js, wall.run). A live body in the air that meets a wall fast along it loses only what went into it and runs on: s.run = { n: the wall's normal, t: seconds of it }. True: the wall has had its say.
   False: it is the fold (head-on), or the hands' (Grab held, but for a rope in hand while he is fast). Softly, or too near the ground to run, he only slides on; a ceiling is slid along and never run on */
export const runsWalls = () => W.gravity > 0 && W.mv.wall ? W.mv.wall.run : null;
const canRun = s => !s.full && !s.orb && !s.fr.legs && !s.hold && !s.heldBy && !s.block && W.tick >= s.stunT && !(s.wantGrab && !s.line && !s.fr.arms);
function meetWall(s, n, speed) {
  const G = runsWalls(), F = GRAV.footing; if (!G || n.y >= F || !canRun(s)) return false; const r = s.run, up = n.y <= -F;
  _t.copy(s.vel).addScaledVector(n, speed);
  if (r && !up && n.dot(r.n) < F) { _a.copy(r.n).addScaledVector(n, -r.n.dot(n)).normalize(); _t.addScaledVector(_a, speed * G.turn); } // (an inside corner: on along the new wall, away from the old)
  const along = _t.length(); if (speed >= W.mv.wall.from && along < (r ? G.stay : G.from)) { s.run = null; return false; }
  s.vel.copy(_t); if (up) return true;
  if (r) r.n.copy(n); else if (along >= G.from && offWall(s, n)) startRun(s, n, speed);
  return true;
}
/* A wall in a room whose walls give (moves.js, wall.give and wall.run.over). Nothing here takes or turns more than `give` in a tick: what is left of his speed into the wall stays in s.vel for the few ticks it needs, and the room keeps his body at the wall's face meanwhile.
   give: a tick's worth of what goes into the surface n is taken, from his legs' own way too */
const heavy = () => W.gravity > 0 && !!W.mv.land;
const afoot = s => (s.crawl || s.grab) && !!s.contact && s.contact.n.y >= GRAV.footing;
function give(s, n) {
  const most = W.mv.wall.give * tickDt, vn = s.vel.dot(n); if (vn < 0) s.vel.addScaledVector(n, Math.min(most, -vn));
  if (s.crawl) { const cn = s.crawl.dot(n); if (cn < 0) s.crawl.addScaledVector(n, Math.min(most, -cn)); }
}
// n over the ground, a unit, into _wlN. False: a ceiling or an edge, no wall to run on
const _wlN = V3(), _wt = V3(), EDGE = 0.35;
const wallWay = n => { _wlN.set(n.x, 0, n.z); const l = _wlN.length(); if (l < 1e-6) return false; _wlN.divideScalar(l); return Math.abs(n.y) <= EDGE; };
// a live body in the air meets a wall: at a slant it runs along it, squarer it is a hit (the fold, in which it falls), softly it slides
function hitWall(s, n, speed) {
  if (s.absorb || !wallWay(n)) return give(s, n);
  const G = runsWalls(), r = s.run, S = Math.sqrt(sq(s.vel.x) + sq(s.vel.z)), into = Math.max(0, -(s.vel.x * _wlN.x + s.vel.z * _wlN.z));
  if (r && n.dot(r.n) >= GRAV.footing) { r.n.copy(n); if (!r.left) give(s, n); return; }
  _wt.set(s.vel.x, 0, s.vel.z).addScaledVector(_wlN, into); const slant = into <= G.square * S;
  if (r) { _a.copy(r.n).addScaledVector(n, -r.n.dot(n)); _a.y = 0; if (_a.lengthSq() > 1e-6) _wt.addScaledVector(_a.normalize(), into * G.turn); } // (an inside corner: on along the new wall, away from the old)
  const along = _wt.length(), on = along >= G.from;
  if (r && on) { r.n.copy(n); r.way.copy(_wt).divideScalar(along); r.cut = slant ? 0 : Math.max(0, S - along); r.left = G.swing; return; }
  if (on && slant && !(s.ranOn && n.dot(s.ranOn) >= GRAV.footing) && offWall(s, n)) { runAlong(s, n, along, speed); return; }
  if (speed >= W.mv.wall.from && offWall(s, n)) { emit('bump', { id: s.id, speed, caught: true }); stopSpin(s); s.run = null; s.grab = false; s.crawl = null; s.absorb = { t: 0, T: Math.min(ABSORB.max, ABSORB.base + ABSORB.perSpeed * speed), v0: along, vn: speed, n: n.clone(), soft: true }; }
  give(s, n);
}
// (_wt: his way along the wall, over the ground, `along` long)
function runAlong(s, n, along, speed) { startRun(s, n, speed); const r = s.run; r.way = _wt.clone().divideScalar(along); r.cut = 0; r.left = runsWalls().swing; s.ranOn = null; }
// each tick of such a run, before the move: his speed over the ground swings on to the wall's way and a fall eases, and then he only tires. way: where it goes, left: seconds of the turn to come, cut: m/s a corner still costs him
function turnRun(s, dt) {
  const G = runsWalls(), r = s.run, v = s.vel, S = Math.sqrt(sq(v.x) + sq(v.z)); if (!G || !G.over || !r.way || S < 1e-6) return;
  if (!r.left) { const k = 1 - G.bleed * dt; v.x *= k; v.z *= k; return; }
  const c = Math.max(-1, Math.min(1, (v.x * r.way.x + v.z * r.way.z) / S)), a = dacos(c), down = Math.min(0, v.y), all = Math.sqrt(sq(S * a) + sq(r.cut) + sq(down)), most = W.mv.wall.give * dt;
  const part = 1 / Math.max(1, Math.round(r.left / dt)), k = all * part > most ? most / all : part, b = a * (1 - k), sn = dsin(a), to = S - r.cut * k;
  if (sn > 1e-6) { _wt.set(v.x / S - r.way.x * c, 0, v.z / S - r.way.z * c).divideScalar(sn).multiplyScalar(dsin(b)).addScaledVector(r.way, dcos(b)); v.x = _wt.x * to; v.z = _wt.z * to; } else { v.x *= to / S; v.z *= to / S; }
  v.y -= down * k; r.cut -= r.cut * k; r.left = k >= 1 ? 0 : Math.max(dt, r.left - dt);
}
// the kick off a wall of normal n (moves.js, wall.kick), into out
function kickExit(s, dir, n, out) {
  const K = W.mv.wall.kick, k = s.mass / (s.mass + s.load), v = s.vel, r = s.run; wallWay(n); out.set(v.x, 0, v.z);
  if (r && r.left) out.copy(r.way).multiplyScalar(Math.sqrt(sq(v.x) + sq(v.z))); else { const vn = out.dot(_wlN); if (vn < 0) out.addScaledVector(_wlN, -vn); }
  _ld.copy(dir).normalize(); _ld.y = Math.max(0, _ld.y); const dn = _ld.dot(_wlN); if (dn < 0) _ld.addScaledVector(_wlN, -dn);
  _wt.copy(out).addScaledVector(_wlN, -out.dot(_wlN)); const t = _wt.length(); if (t > 0.5) { const back = _ld.dot(_wt) / t; if (back < 0) _ld.addScaledVector(_wt, -back / t); }
  out.addScaledVector(_wlN, K.out * k).addScaledVector(_ld, K.look * k); out.y += (v.y > 0 ? v.y : Math.min(0, v.y + K.stop * k)) + (n.y <= -GRAV.footing ? 0 : K.up * k); return out;
}
const kicksOff = (s, n) => heavy() && !!W.mv.wall.kick && n.y < GRAV.footing && !s.grab && !s.crawl;
function startRun(s, n, speed) { stopSpin(s); s.run = { n: n.clone(), t: 0 }; if (speed > 1.5) emit('bump', { id: s.id, speed, caught: true }); }
// each tick after the move: does the run go on? The wall must still be beside his middle, or it has ended or turned away and he flies on. d: how far the nearest surface is
const LEAVE = 0.5, _rn = V3();
function runStep(s, d, dt) {
  const G = runsWalls(), r = s.run; if (!r && !G) return; const c = s.contact;
  const on = G && c && c.n.y < GRAV.footing && canRun(s) && !s.grab && !s.crawl && !s.absorb && !s.swing && !s.roll;
  if (G && G.over) {
    if (!c || c.n.y >= GRAV.footing) s.ranOn = null; const S2 = sq(s.vel.x) + sq(s.vel.z);
    if (r) { r.t += dt; if (r.t >= G.over) s.ranOn = r.n.clone(); if (!on || r.t >= G.over || s.vel.dot(r.n) > LEAVE || S2 < G.stay * G.stay || rayEnv(s.pos, _rn.copy(r.n).negate()) > R + 0.35) s.run = null; return; }
    if (on && d < R + 0.02 && !s.ranOn && Math.abs(s.vel.dot(c.n)) <= LEAVE && wallWay(c.n)) { _wt.set(s.vel.x, 0, s.vel.z).addScaledVector(_wlN, -(s.vel.x * _wlN.x + s.vel.z * _wlN.z)); const along = _wt.length(); if (along >= G.from && offWall(s, c.n)) runAlong(s, c.n, along, 0); }
    return;
  }
  if (r) { if (!on || s.vel.dot(r.n) > LEAVE || s.vel.lengthSq() < G.stay * G.stay || rayEnv(s.pos, _rn.copy(r.n).negate()) > R + 0.35) s.run = null; else r.t += dt; return; }
  // already against the wall as he gets the air for it (a jump beside it) or his speed over the ground: that is a meeting too. A fall down it is not
  if (on && d < R + 0.02 && c.n.y > -GRAV.footing && sq(s.vel.x) + sq(s.vel.z) >= G.from * G.from && Math.abs(s.vel.dot(c.n)) <= LEAVE && offWall(s, c.n)) startRun(s, c.n, 0);
}
// (moves.js, feet) is a rope being wound in carrying him up off the ground n? Then hands that do not have him yet take no hold of it, Grab or no Grab
export const lifted = (s, n) => W.gravity > 0 && !!W.mv.feet && !!s.line && s.reel > 0 && n.y >= GRAV.footing && s.vel.dot(n) > W.mv.feet.lift;
/* (moves.js, feet) has a body on its feet, with no Grab held, left the ground? A rope being wound in lifts him: his speed away from the ground n is more than feet.lift. Or he runs over an edge with nothing under his middle for feet.step:
   he turns round it only while his weight can bend him that much, u * u / R for his speed u over the edge; faster, he flies on as he was going. Read from where he is and how he moves alone, so the command after (world.js) finds the same */
export function leavesFeet(s, n) {
  const G = W.gravity > 0 ? W.mv.feet : null; if (!G || s.wantGrab || s.full || n.y < GRAV.footing) return false;
  if (lifted(s, n)) return true;
  const u = s.vel.x * n.x + s.vel.z * n.z, h2 = n.x * n.x + n.z * n.z; // (u is that speed times the tilt of n)
  return u > 0 && h2 > 1e-6 && u * u > W.gravity * R * h2 && rayEnv(s.pos, _down) > R + G.step;
}
function bounce(s, n) {
  const vn = s.vel.dot(n); if (vn < 0) {
    const speed = Math.abs(vn); if (s.ledge || s.glove) { if (n.y < GRAV.footing && heavy()) give(s, n); else s.vel.addScaledVector(n, -vn); return; } // (moves.js, ledge and grip: his hands have him)
    if (heavy() && n.y < GRAV.footing && !s.full && !s.orb) { if (s.roll || afoot(s)) { give(s, n); return; } if (canRun(s)) { if (s.swing) endSwing(s); hitWall(s, n, speed); return; } }
    if (W.gravity && landing(s, n, speed)) return; // the impact is read here; a body in a roll goes on along the surface
    // under gravity a body with no hands for it that meets footing slowly stays down: the ground takes what was going into it, a share of its weight from the slide, and its tumble
    if (W.gravity && n.y >= GRAV.footing && speed < GRAV.rest && !s.absorb && !s.swing && !s.orb && !catches(s, speed)) {
      s.vel.addScaledVector(n, -vn); const sl = s.vel.length(), cut = GRAV.friction * W.gravity * tickDt; if (sl <= cut) s.vel.set(0, 0, 0); else s.vel.multiplyScalar(1 - cut / sl);
      s.spin.multiplyScalar(dexp(-GRAV.roll * tickDt)); return;
    }
    if (s.absorb) { s.vel.addScaledVector(n, -vn); return; } // already folding onto this surface: it just holds you off it
    // swung into it: gently you fold on, hard and it takes everything the swing had
    if (s.swing) { endSwing(s); if (speed > SWING.land && !runsWalls()) { slam(s, n, speed); return; } }
    if (meetWall(s, n, speed)) return;
    // under gravity nothing steep holds you by itself: only a hand that was closing on it (Grab), and only on a soft arrival. An impact that staggers or worse holds nobody, then or while the stagger lasts
    // (moves.js, wall) arriving at a wall in the air he folds on it, Grab or no Grab, as in a floating room: the push that kicks through is the wall kick. Slower than wall.from, or with the ground under him, the wall is as it was
    if (W.mv.wall && !s.wantGrab && speed >= W.mv.wall.from && !s.full && !s.orb && !s.fr.legs && !(s.hit && s.hit.tier > 0) && W.tick >= s.stunT && offWall(s, n)) { emit('bump', { id: s.id, speed, caught: true }); stopSpin(s); startAbsorb(s, n, speed); return; }
    const sticks = !W.gravity || n.y >= GRAV.footing || (s.wantGrab && !(s.hit && s.hit.tier > 0) && W.tick >= s.stunT);
    if (sticks && catches(s, speed)) {
      if (speed > 1.5) emit('bump', { id: s.id, speed, caught: true });
      stopSpin(s); s.swing = null;
      _t.copy(s.vel).addScaledVector(n, -vn);
      if (folds(s) && (speed >= CATCH_SPEED || _t.length() >= CATCH_SPEED)) { startAbsorb(s, n, speed); return; }
      s.vel.set(0, 0, 0); s.grab = true; return;
    }
    // a frozen suit is a stiff ricochet; a live one that chose not to catch rolls with it and keeps some of its speed
    s.whip = null; const rest = s.orb ? 1 : s.full ? 0.45 : 0.3, tang = s.orb ? 1 : s.full ? 0.92 : 0.7;
    // the friction that slows a slide along the surface acts at the body's rim: it sets a frozen suit spinning, and tumbles a live one
    if (s.full) { _t.copy(s.vel).addScaledVector(n, -vn); s.spin.multiplyScalar(0.8).addScaledVector(_r.crossVectors(n, _t), (1 - tang) / (INERTIA / R)); capSpin(s); }
    else if (!s.orb) { _t.copy(s.vel).addScaledVector(n, -vn); _j.copy(_t).multiplyScalar(-(1 - tang) * s.mass); _a.copy(n).multiplyScalar(-R); addSpin(s, _a, _j); }
    s.vel.addScaledVector(n, -vn * (1 + rest)); // reflect normal component
    _v.copy(n).multiplyScalar(s.vel.dot(n)); s.vel.sub(_v).multiplyScalar(tang).add(_v); // damp tangential
    if (speed > 1.5) emit('bump', { id: s.id, speed });
  }
}

function hitStarSurface(s) { if (s.crawl && s.contact && heavy() && !s.full) { if (tmpN.y < GRAV.footing) give(s, tmpN); } else if (s.crawl && s.contact) { const vn = s.vel.dot(tmpN); if (vn < 0) s.vel.addScaledVector(tmpN, -vn); } else bounce(s, tmpN); }
function collideSphere(s) {
  const p = s.pos, rho = Math.hypot(p.x, p.y), az = Math.abs(p.z), sz = Math.sign(p.z) || 1;
  if (rho < GATE_R && az >= H) { // in a gate's tunnel: its round wall and its far end
    if (rho > GATE_R - R) { const k = (GATE_R - R) / rho; tmpN.set(-p.x / rho, -p.y / rho, 0); p.x *= k; p.y *= k; bounce(s, tmpN); }
    if (az > H + CORRIDOR - R) { p.z = sz * (H + CORRIDOR - R); tmpN.set(0, 0, -sz); bounce(s, tmpN); }
  } else if (rho < GATE_R && az > H - R) { // in front of a tunnel's mouth, within a body of it: what is near is the rim's edge, a circle, and a body goes round it (it used to meet the
    // tunnel's wall a body early, and a crawl coming out of the tunnel was put back into it, there and back for ever)
    const dr = GATE_R - rho, dz = H - az, d = Math.hypot(dr, dz);
    if (d < R && d > 1e-9) { const k = (R - d) / d, r2 = rho - dr * k; tmpN.set(-dr * p.x / rho, -dr * p.y / rho, -sz * dz).divideScalar(d); p.x *= r2 / rho; p.y *= r2 / rho; p.z = sz * (az - dz * k); bounce(s, tmpN); }
  } else {
    if (az > H - R) { p.z = sz * (H - R); tmpN.set(0, 0, -sz); bounce(s, tmpN); }
    const len = p.length(); if (len > SPHERE_R - R) { p.multiplyScalar((SPHERE_R - R) / len); tmpN.copy(p).normalize().negate(); bounce(s, tmpN); }
  }
  collideStars(s, hitStar);
}
// a round room can hold both shapes (the hull): a star with a size is an octahedron, one without is a box
function hitStar(s, p, st) { if (st.s) hitOcta(s, p, st); else hitBox(s, p, st); }
function hitOcta(s, p, st) {
  if (p.x <= st.min.x - R || p.x >= st.max.x + R || p.y <= st.min.y - R || p.y >= st.max.y + R || p.z <= st.min.z - R || p.z >= st.max.z + R) return;
  const d = octaDist(p, st, tmpN); if (d >= R) return;
  p.addScaledVector(tmpN, R - d); hitStarSurface(s);
}
// a body against the stars near it, in the order of the list, as if against every star: a body a star has pushed out of the square it was looked up in meets the rest of the list
const _cl = [];
function collideStars(s, hit) {
  const p = s.pos, stars = W.stars, g = gridOf(W), m = 2 * R, ax = p.x - m, az = p.z - m, bx = p.x + m, bz = p.z + m, list = near(g, ax, az, bx, bz, _cl);
  for (let j = 0; j < list.length; j++) { const k = list[j]; hit(s, p, stars[k]);
    if (p.x - R - PAD < ax || p.z - R - PAD < az || p.x + R + PAD > bx || p.z + R + PAD > bz) { for (let q = k + 1; q < stars.length; q++) hit(s, p, stars[q]); return; } }
}
export function collide(s) {
  if (W.round) return collideSphere(s);
  const p = s.pos, out = overEdge(p); if (out && onRock(p, R, tmpN)) { const vn = s.vel.dot(tmpN); if (vn < 0) s.vel.addScaledVector(tmpN, -vn * (1 + BRINK.back)); }
  const inOpening = Math.abs(p.x) < gateHalf() - R * 0.5 && Math.abs(p.y) < gateHalf() - R * 0.5;
  if (inOpening && Math.abs(p.z) > H - R) { // the soldier's centre is over the opening: it is in (or entering) the corridor
    // in a corridor: box |x|,|y| < GATE_HALF, |z| < H+CORRIDOR
    const sz = Math.sign(p.z);
    if (Math.abs(p.x) > GATE_HALF - R) { p.x = Math.sign(p.x) * (GATE_HALF - R); tmpN.set(-Math.sign(p.x), 0, 0); bounce(s, tmpN); }
    if (Math.abs(p.y) > GATE_HALF - R) { p.y = Math.sign(p.y) * (GATE_HALF - R); tmpN.set(0, -Math.sign(p.y), 0); bounce(s, tmpN); }
    if (Math.abs(p.z) > H + CORRIDOR - R) { p.z = sz * (H + CORRIDOR - R); tmpN.set(0, 0, -sz); bounce(s, tmpN); }
  } else {
    for (let a = 0; a < 3; a++) {
      const v = p.getComponent(a);
      if (a === 2 && inOpening || a === 1 && out && v < 0) continue;
      const h = half(a);
      if (v > top(a) - R) { p.setComponent(a, top(a) - R); tmpN.set(0, 0, 0); tmpN.setComponent(a, -1); bounce(s, tmpN); }
      else if (v < -h + R) { p.setComponent(a, -h + R); tmpN.set(0, 0, 0); tmpN.setComponent(a, 1); bounce(s, tmpN); }
    }
    if (Math.abs(p.z) > half(2) - R && !inOpening) p.z = Math.sign(p.z) * (half(2) - R); // squeezed at the rim of an opening: clamp onto the frame plane
  }
  collideStars(s, hitBox);
}
function hitBox(s, p, st) {
  if (p.x <= st.min.x - R || p.x >= st.max.x + R || p.y <= st.min.y - R || p.y >= st.max.y + R || p.z <= st.min.z - R || p.z >= st.max.z + R) return;
  // a sphere against a box: push out along the line from the nearest point of the box, so edges and corners
  // are rounded exactly as nearestSurface sees them (a crawl can wrap round an edge instead of snagging on it)
  const cx = Math.max(st.min.x, Math.min(p.x, st.max.x)), cy = Math.max(st.min.y, Math.min(p.y, st.max.y)), cz = Math.max(st.min.z, Math.min(p.z, st.max.z));
  const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (d >= R) return;
  if (d > 1e-6) { tmpN.set(dx / d, dy / d, dz / d); p.set(cx, cy, cz).addScaledVector(tmpN, R); }
  else { // the centre is inside the box: out through the nearest face
    const px = st.h.x - Math.abs(p.x - st.c.x), py = st.h.y - Math.abs(p.y - st.c.y), pz = st.h.z - Math.abs(p.z - st.c.z);
    if (px <= py && px <= pz) { const sg = Math.sign(p.x - st.c.x) || 1; p.x = sg > 0 ? st.max.x + R : st.min.x - R; tmpN.set(sg, 0, 0); }
    else if (py <= pz) { const sg = Math.sign(p.y - st.c.y) || 1; p.y = sg > 0 ? st.max.y + R : st.min.y - R; tmpN.set(0, sg, 0); }
    else { const sg = Math.sign(p.z - st.c.z) || 1; p.z = sg > 0 ? st.max.z + R : st.min.z - R; tmpN.set(0, 0, sg); }
  }
  // a crawling hand slides round the edge; only a body arriving through the air bounces or catches
  hitStarSurface(s);
}

/* holding grab near a surface: the hand closes on the nearest point. Slow enough, the arm just stops you. Coming in steeply you land, and the hands brake the fold. Otherwise that point is a pivot,
   and you go round it at arm's length with the angular momentum you came with: the same rule as a line, without the reel. How far you get depends on where you grabbed: a corner leaves a long way round,
   a flat wall turns you into itself. Let go and you fly off on the tangent. Hold on too long and you slam into it. Too fast for the hand and it comes off, and you go on spinning */
// (moves.js, run) the ground is his legs': no hand reaches for it or stops him on it
const legsOwn = n => W.gravity > 0 && !!W.mv.run && n.y >= GRAV.footing;
function reachFor(s, n, d) {
  if (W.time < s.swingT || legsOwn(n)) return;
  const sp = s.vel.length();
  if (handsBrake(s, n, d, sp)) return;
  if (sp <= SWING.min) { if (!s.grab) { s.grab = true; stopSpin(s); } return; }
  if (s.grab || -s.vel.dot(n) > SWING.headOn * sp) return;
  if (sp > (freeHanded(s) ? SWING.maxFree : SWING.max)) { _a.copy(n).multiplyScalar(-d); _j.copy(s.vel).multiplyScalar(-0.1 * s.mass); s.vel.multiplyScalar(0.9); addSpin(s, _a, _j); s.pushCd = 0.4; emit('slip', { id: s.id, speed: sp }); return; }
  startSwing(s, sp, n, d);
}
// (moves.js, wall.run) hands on a wall that goes on ahead of him take his speed off as they do in the fold, over a moment: no stop at once, and no pivot that would turn him into it. With a rope in hand he is the rope's until he is slow. True: nothing more to do
export function handsBrake(s, n, d, sp) {
  if (!runsWalls() || n.y >= GRAV.footing || s.grab || sp <= CATCH_SPEED) return false;
  if (sp > SWING.min) { _rp.copy(s.vel).addScaledVector(n, -s.vel.dot(n)); const l = _rp.length(); if (l < 1e-6) return false; _rp.multiplyScalar(AHEAD / l).add(s.pos); if (rayEnv(_rp, _rn.copy(n).negate()) > d + 0.5) return false; if (s.line) return true; }
  startAbsorb(s, n, Math.max(0, -s.vel.dot(n))); return true;
}
const AHEAD = 2, _rp = V3();
function startSwing(s, sp, n, d) {
  s.swing = { at: s.pos.clone().addScaledVector(n, -d), r: Math.max(d, R + SWING.arm), t: W.time }; stopSpin(s); s.grab = false; s.crawl = null; s.absorb = null; s.run = null;
  const p = W.pilots[s.pilot]; if (p) p.stats.swings++;
  emit('swing', { id: s.id, speed: sp });
}
function endSwing(s) { s.swing = null; s.swingT = W.time + (freeHanded(s) ? SWING.againFree : SWING.again); }
function swingStep(s) {
  const sw = s.swing;
  if (!s.wantGrab || s.full || s.fr.arms || W.time - sw.t > SWING.life) { endSwing(s); return; }
  tether(s, sw.at, sw.r, 0);
}
// a slam: the surface takes the swing. What is left is a slow tumble, with no hold on anything for a moment
function slam(s, n, speed) {
  _t.copy(s.vel).addScaledVector(n, speed); _j.copy(_t).multiplyScalar(-(1 - SWING.keep) * s.mass); _a.copy(n).multiplyScalar(-R); addSpin(s, _a, _j);
  s.vel.copy(_t).multiplyScalar(SWING.keep).addScaledVector(n, speed * SWING.back);
  s.swingT = W.time + SWING.cd; s.pushCd = Math.max(s.pushCd, SWING.cd); s.staggerT = W.time + SWING.cd;
  const p = s.pilot != null ? W.pilots[s.pilot] : null; if (p) p.stats.slams++;
  emit('slam', { id: s.id, speed });
}
/* a body held at most r from a point by something that only pulls: an arm, or a line. It pulls along itself and nothing else, so the angular momentum about the point stays what it was, exactly: shortening r speeds
   you up as 1/r, the radial correction is put back into the tangent, and whatever was going outwards is gone. reel: the speed the far end is being wound in. held: another tether holds you too, so there is no one point for the momentum to be about.
   most: under gravity, the energy (J/kg, speed and height) the body may leave with: a rope that winds nothing does no work, so the put-back never lifts it past what the tick began with */
const TETHER_MOST = 1.1;
export function tether(s, at, r, reel, held = false, most = Infinity, back = TETHER_MOST) {
  _a.subVectors(s.pos, at); const len = _a.length(); if (len < 1e-6) return; _a.divideScalar(len);
  if (len > r) {
    const vr = s.vel.dot(_a); _t.copy(s.vel).addScaledVector(_a, -vr); const out = Math.min(vr, -reel), t2 = _t.lengthSq();
    s.pos.copy(at).addScaledVector(_a, r);
    // under gravity the momentum about the point is not kept (gravity turns it) but the energy is: the put-back is what the tick began with, less what lifting the body back to the length cost
    let k = most < Infinity ? (t2 > 1e-12 ? Math.sqrt(Math.max(0, 2 * (most - W.gravity * s.pos.y) - out * out) / t2) : 1) : len / r;
    k = Math.min(k, held ? 1 : back); if (back === TETHER_MOST && Math.sqrt(t2) * k > LINE.top * 1.1) k = Math.min(k, 1); // (only ever a tick's worth: an anchor that jumped, or a body knocked off the end, is no reason to gain speed)
    s.vel.copy(_t).multiplyScalar(k).addScaledVector(_a, out);
  }
}

/* (moves.js, rope.swing) a rope being wound in while a hand closes on a surface it does not touch yet: the hand draws him in no faster than he is moving, never all the way at once. How much of the way `gap` against n he may go this tick,
   for the whole tick's move from where it began (_from) to be no longer than his speed makes it. What the rope lifted him off the surface in this very tick is taken back whole */
const _from = V3(), _way = V3();
function drawIn(s, n, gap, dt) {
  const most = (W.mv.rope.give ? Math.max(s.vel.length(), W.mv.rope.give.hand) : s.vel.length()) * dt + W.mv.rope.swing.draw; _way.subVectors(s.pos, _from); const b = _way.dot(n), c = _way.lengthSq() - most * most, q = b * b - c; return q <= 0 ? Math.max(0, Math.min(gap, b)) : Math.max(0, Math.min(gap, b + Math.sqrt(q)));
}
const capSpeed = s => { const v2 = s.vel.lengthSq(); if (v2 > GRAV.hard * GRAV.hard) s.vel.multiplyScalar(GRAV.hard / Math.sqrt(v2)); };
// (moves.js, rope.give) with a rope in hand, a soft hold on what he has over give.fast
const ropeDrag = (s, dt) => { const G = W.mv.rope.give; if (!G) return; const v = s.vel.length(); if (v > G.fast) s.vel.multiplyScalar(1 - (v - G.fast) * G.drag * dt / v); };
export function physicsStep(dt) {
  const list = W.soldiers, n = list.length; tickDt = dt;
  blockStep(dt);
  for (let i = 0; i < n; i++) {
    const s = list[i];
    if (s.dormant || s.drives || s.sits != null || s.rest) continue; // (at the wheel, the car says where he is: car.js; on a seat, the seat: seat.js)
    _from.copy(s.pos);
    if (W.gravity) settleImpacts(s);
    if (s.full) { if (!s.heldBy) tumble(s, dt); } else liveSpin(s, dt);
    if (s.heldBy) { s.grab = false; s.crawl = null; s.absorb = null; s.run = null; s.swing = null; }
    if ((s.ledge || s.kerb || s.glove) && (edgeMove(s, dt) || gloveMove(s, dt))) { if (s.pushCd > 0) s.pushCd -= dt; if (s.gas < GRAV.gas) s.gas = Math.min(GRAV.gas, s.gas + refillRate(s) * dt); continue; } // (moves.js, ledge and grip)
    if (s.grab && s.contact && !s.full) s.vel.set(0, 0, 0);
    if (s.absorb && loose(s)) s.absorb = null; // (Grab let go inside the fold: he goes on with the slide he still has)
    if (s.run) turnRun(s, dt);
    if (s.pay) payLanding(s);
    // (moves.js, land and wall.give) the fold of a body with weight is only his knees: what the ground or the wall takes is taken elsewhere. On the ground he ends it on his feet, at a wall he goes on falling
    if (s.absorb && s.absorb.soft) { const a = s.absorb; a.t += dt; if (s.full || !s.contact && a.t > dt * 2) s.absorb = null; else if (a.t >= a.T) { s.absorb = null; if (a.n.y >= GRAV.footing && !s.crawl && s.vel.lengthSq() < GRAV.rest * GRAV.rest) { s.vel.set(0, 0, 0); s.grab = true; } } }
    else if (s.absorb) { const a = s.absorb; a.t += dt; if (s.full || !s.contact && a.t > dt * 2) s.absorb = null; else if (a.t >= a.T) { s.absorb = null; if (!(W.mv.wall && W.gravity && !s.wantGrab && a.n.y < GRAV.footing)) { s.vel.set(0, 0, 0); s.grab = true; } } /* (moves.js, wall: a fold on a wall with no Grab held ends in the air, and he falls away) */ else if (s.wantGrab) s.vel.multiplyScalar(dexp(-5 * dt / a.T)); else { const sp = s.vel.length(), x = a.t / a.T, y = (a.t - dt) / a.T, was = a.v0 * (1 - y * y * y); if (W.gravity && sp < was * (1 - 1e-9)) a.v0 *= sp / was; if (sp > 1e-6) s.vel.multiplyScalar(a.v0 * (1 - x * x * x) / sp); } } // under gravity the slide only ever runs down: what a surface met since took off (a second face, a corner) is gone from the fold too, not handed back. (A weightless room keeps the old fold, whose hashes are pinned)
    // crawling: hand over hand along the surface being touched, glued to it
    if (s.crawl && s.contact && !s.full) {
      const cn = s.contact.n; if (heavy() && cn.y >= GRAV.footing) { s.crawl.y = 0; _v.copy(s.crawl); } else _v.copy(s.crawl).addScaledVector(cn, -s.crawl.dot(cn)); s.vel.copy(_v); /* (a body with weight steps over an edge: the room lifts him, and his speed is as it was) */ s.grab = false;
    } else if (s.crawl && !s.contact) s.crawl = null;
    // gravity, on every body nothing holds: not one whose hands hold or crawl a surface or are folding onto it, and not a block's. The speed first and then the place, so that a swing neither gains nor loses
    // e: the energy the tick began with, and what the pull paid for: all a rope may leave this body with
    let e = W.gravity ? s.vel.lengthSq() / 2 + W.gravity * s.pos.y : Infinity;
    if (W.gravity && s.adrift == null && !s.block && !(s.absorb && !(s.absorb.soft && s.absorb.n.y < GRAV.footing)) && !((s.grab || s.crawl) && s.contact && !s.full)) { const G = s.run && runsWalls(); s.vel.y -= (G && s.run.t < G.time ? W.gravity * (G.over ? G.light + (1 - G.light) * s.run.t / G.time : G.light) : W.gravity) * dt; if (s.vel.y < -GRAV.terminal) s.vel.y = -GRAV.terminal; }
    // under gravity the rope comes before the room: its pull with gravity, its length after the move, and once more after the collision, where it may no longer move a body the room has just put back
    if (W.gravity) { const v2 = s.vel.lengthSq(); if (s.line) { ropePull(s, dt); ropeDrag(s, dt); } else s.pulling = 0; capSpeed(s); e += (s.vel.lengthSq() - v2) / 2; }
    const V = W.car && !W.still && towed(s) ? W.car.vel : null, ec = V ? e - s.vel.dot(V) - W.gravity * dt * V.y + V.lengthSq() / 2 + W.gravity * dt * V.y : e; // (the same energy as the car sees it, for a rope on it: against its speed, with the height it gains in the tick)
    s.pos.addScaledVector(s.vel, dt);
    if (s.swing) swingStep(s);
    if (W.gravity && s.line) ropeLength(s, false, e, ec);
    _c.copy(s.pos); collide(s);
    if (W.gravity) { if (s.line) ropeLength(s, _c.distanceToSquared(s.pos) > 1e-12, e, ec); capSpeed(s); }
    if (s.swing && s.line && W.gravity && W.mv.rope.swing && s.pos.distanceTo(s.swing.at) > s.swing.r + W.mv.rope.swing.slack) endSwing(s); // (a rope to swing on that has carried him out of the arm's reach has won: the hand opens there, or it would snatch him back all the way once the rope ran out)
    noteHit(s);
    let res = nearestSurface(s.pos, tmpN, R);
    // a crawl pressed into a second surface, a concave corner (a gate tunnel's far wall and its ceiling): the hands go onto that surface, and the next command finds the way along it
    if (s.crawl && s.contact && !s.full && res.d < R + 0.35) { const cl = s.crawl.length(); if (cl > 1e-6) { _crp.copy(s.pos).addScaledVector(s.crawl, CORNER_PROBE / cl); const r2 = nearestSurface(_crp, _crn, R); if (r2.d < R + 0.35 && _crn.dot(s.crawl) < -0.5 * cl && _crn.dot(tmpN) < 0.5) { tmpN.copy(_crn); res = r2; } } }
    // (moves.js, land.feet) with the ground under him and a wall beside him it is the ground he is on, whichever is nearer by a hair: looked for from a step off the wall
    if (heavy() && !s.full && !s.run && tmpN.y < GRAV.footing && res.d < R + 0.35 && s.vel.y < 1 && wallWay(tmpN)) { _crp.copy(s.pos).addScaledVector(_wlN, 2 * W.mv.land.feet); const r2 = nearestSurface(_crp, _crn, R); if (_crn.y >= GRAV.footing && r2.d < R + W.mv.land.feet) { tmpN.copy(_crn); res = _crn.y > 0.999 ? r2 : { ...r2, d: Math.min(r2.d, R + 0.02) }; } } // (on a narrow ledge's edge that step off is no measure of how far he is over it)
    if ((s.grab || s.crawl) && s.contact && (leavesFeet(s, s.contact.n) || leavesFeet(s, tmpN))) { s.crawl = null; s.grab = false; }
    // (moves.js, ledge: down) feet that walk over a box's edge go on level and come down with the ground, and do not turn round the edge with it
    const lean = tmpN.y; if (s.crawl && s.contact && W.gravity && W.mv.ledge && lean >= GRAV.footing && res.star && !res.star.s) tmpN.set(0, 1, 0);
    // a hand that is holding or crawling keeps hold over an edge: it wraps round a star's corner or onto a gate rim
    // instead of letting go and drifting off into the room at crawl speed
    const holding = (s.grab || s.crawl) && s.contact && !s.full;
    // holding grab, a hand reaches further than the body: a flight that just misses a star can still catch it
    const reaching = s.wantGrab && !s.full && !s.fr.arms && s.pushCd <= 0 && res.d < R + REACH && !legsOwn(tmpN);
    // (moves.js, land) ground he still falls to is not under him yet: he lands first, and then his legs have him
    const falls = heavy() && !s.full && !holding && !reaching && !s.swing && tmpN.y >= GRAV.footing && res.d > R + 0.03 && s.vel.y < -GRAV.rest;
    // (moves.js, jump) nor is a top he only jumps close over: he is in the air till he comes down on it
    const over = heavy() && !s.full && !holding && !reaching && !s.swing && tmpN.y >= GRAV.footing && (res.d > R + 0.03 || s.vel.y > 0) && inJump(s);
    // (moves.js, ledge) and the edge of a box he goes past or walks off is neither a wall nor the ground: he is in the air till he meets one of them
    const past = heavy() && !!W.mv.ledge && !s.full && !s.grab && !s.run && !s.absorb && !reaching && !s.swing && tmpN.y > EDGE && tmpN.y < GRAV.footing && !!res.star && !res.star.s;
    if (!falls && !over && !past && res.d < R + 0.35 || reaching || s.swing || (holding && !past && res.d < R + 1.2)) {
      if (s.contact) { s.contact.n.copy(tmpN); s.contact.kind = res.kind; s.contact.star = res.star; } else s.contact = { n: tmpN.clone(), kind: res.kind, star: res.star };
      s.contactT += dt;
      if (s.wantGrab && !s.full && !s.fr.arms && !s.crawl && s.pushCd <= 0 && !s.absorb && !s.swing && !s.block) reachFor(s, tmpN, res.d);
    } else { s.contact = null; s.contactT = 0; if (s.grab) s.grab = false; }
    runStep(s, res.d, dt);
    if (s.pushCd > 0) s.pushCd -= dt;
    if (W.gravity && s.gas < GRAV.gas) s.gas = Math.min(GRAV.gas, s.gas + refillRate(s) * dt);
    // a grabbed or crawling soldier is glued to the surface it holds
    // (a long reach pulls you in over a moment instead of snapping)
    if ((s.grab || s.crawl) && s.contact) { const want = R + 0.02; if (res.d > want) s.pos.addScaledVector(tmpN, -Math.min(tmpN.y === lean ? res.d - want : res.d * lean - Math.sqrt(Math.max(0, want * want - res.d * res.d * (1 - lean * lean))), s.crawl ? W.gravity && W.mv.ledge ? W.mv.ledge.down * dt : Infinity : Math.max(0.35, 9 * dt), W.gravity && W.mv.rope.swing && s.line && (s.reel > 0 || W.mv.rope.give) ? drawIn(s, tmpN, res.d - want, dt) : Infinity)); }
    // (moves.js, rope.swing) what holds him back, hands or the surface itself, holds the rope too: wound in against it, it would owe him the length and snatch him that far as it won
    if (W.gravity && W.mv.rope.swing && s.line && s.contact) for (const l of [s.line, s.line2]) if (l && fixedRope(l)) { const r = s.pos.distanceTo(anchorOf(l)); if (r > l.r + W.mv.rope.swing.draw) l.r = r; }
  }
  // body against body: an impulse along the line of centres, weighted by mass (a body holding a surface is
  // anchored and takes it all), plus friction at the contact point, which is what sets a frozen suit tumbling.
  // Momentum is conserved in every collision between two free bodies
  // (the places are read from a flat copy first: 80 suits are 3160 pairs a tick, and all but a few are far apart. A pair let past is worked out from the bodies themselves, and what it moved is copied back)
  if (_bx.length < n) { _bx = new Float64Array(n); _by = new Float64Array(n); _bz = new Float64Array(n); } const near2 = 4 * BODY_R * BODY_R; let parted = false;
  for (let i = 0; i < n; i++) { const s = list[i], p = s.pos; _bx[i] = p.x; _by[i] = p.y; _bz[i] = p.z; if (s.clearOf) parted = true; }
  for (let i = 0; i < n; i++) { const a = list[i]; if (a.dormant || a.drives || a.sits != null) continue; let ax = _bx[i], ay = _by[i], az = _bz[i]; for (let j = i + 1; j < n; j++) {
    if (!parted) { const x = _bx[j] - ax, y = _by[j] - ay, z = _bz[j] - az; if (x * x + y * y + z * z >= near2) continue; }
    const b = list[j]; if (b.dormant || b.drives || b.sits != null || a.rest && b.rest || a.hold === b || b.hold === a || (a.block && a.block === b.block)) continue;
    const dx = b.pos.x - a.pos.x, dy = b.pos.y - a.pos.y, dz = b.pos.z - a.pos.z; const d2 = dx * dx + dy * dy + dz * dz;
    // two just out of a grip are closer than the bump's round size (a hand's reach, the drawn suits clear of each other): they are not thrown apart for it, only once clear of it do they bump again
    if (a.clearOf === b || b.clearOf === a) { if (d2 >= 4 * BODY_R * BODY_R) { if (a.clearOf === b) a.clearOf = null; if (b.clearOf === a) b.clearOf = null; } else if (W.crouch) { clinchApart(a, b); _bx[i] = ax = a.pos.x; _by[i] = ay = a.pos.y; _bz[i] = az = a.pos.z; _bx[j] = b.pos.x; _by[j] = b.pos.y; _bz[j] = b.pos.z; } continue; }
    if (d2 >= 4 * BODY_R * BODY_R || d2 < 1e-6) continue; if (W.chase && (a.cop && a.cop.downT || b.cop && b.cop.downT)) continue; // (a policeman thrown on the ground is run over, not run into: chase.js breakFree)
    const d = Math.sqrt(d2), pen = 2 * BODY_R - d; tmpN.set(dx / d, dy / d, dz / d);
    const ia = contactInvMass(a, tmpN, invMass(a)), ib = contactInvMass(b, tmpN, invMass(b)), it = ia + ib; if (!it) continue;
    a.pos.addScaledVector(tmpN, -pen * ia / it); b.pos.addScaledVector(tmpN, pen * ib / it); keepInRoom(a.pos); keepInRoom(b.pos); _bx[i] = ax = a.pos.x; _by[i] = ay = a.pos.y; _bz[i] = az = a.pos.z; _bx[j] = b.pos.x; _by[j] = b.pos.y; _bz[j] = b.pos.z;
    _v.subVectors(b.vel, a.vel); const rv = _v.dot(tmpN); if (rv >= 0) continue;
    const e = a.full || b.full ? 0.5 : 0.15, jn = -(1 + e) * rv / it;
    _j.copy(tmpN).multiplyScalar(jn);
    _t.copy(_v).addScaledVector(tmpN, -rv); const vt = _t.length();
    if (vt > 1e-3) _j.addScaledVector(_t, -Math.min(0.3 * jn, vt / it) / vt); // friction opposes the slide
    applyImpulse(b, _j, _v2.copy(tmpN).multiplyScalar(-BODY_R)); applyImpulse(a, _j.negate(), _v2.negate()); noteBump(a); noteBump(b);
    if (-rv > 3) { emit('bump', { id: a.id, speed: -rv, body: b.id }); emit('bump', { id: b.id, speed: -rv, body: a.id }); }
  } }
  holdStep(dt);
}

/* a grip on another body, frozen or live: carrying a shield, or a clinch. The holder's hand closes on a point of the other suit, and from then the two are one rigid
   body joined there: one velocity and one turn (w) for the pair, both bodies turning with it. The pair's angular momentum about its middle is read each tick off the
   bodies themselves (how they move about the middle, and their own spin), so whatever pushed either body since (a shot, a reel, a wall, a third body) moves and
   turns the pair by where it landed. The pilots turn it with their muscles: the holder toward his look (or climbing round), the one held twisting with the move keys.
   Each is a torque against the pair's inertia, and its reaction stays in the two bodies (Lr), so what the catch and the hits gave the pair is kept.
   Holding a surface takes the pair's motion into the room instead */
const ownI = b => b.full ? b.mass * INERTIA : b.I;
// the pair's inertia applied to v, or its inverse: along the line between the centres only the bodies' own; across it the line's mu d^2 as well. out may be v
function pairApply(h, Is, v, inv, out) {
  const d2 = h.d.lengthSq(); _hn.copy(h.d).divideScalar(Math.sqrt(d2)); const al = v.dot(_hn), Iq = h.mu * d2 + Is;
  return out.copy(v).addScaledVector(_hn, -al).multiplyScalar(inv ? 1 / Iq : Iq).addScaledVector(_hn, inv ? al / Is : al * Is);
}
// the turn the holder asks for: climbing, if he climbs; otherwise his hand round to where he looks, no faster than HOLD.turn, and slowing in time to stop there with the torque he has (a)
function holdAsk(s, h, a, dt, out) {
  if (h.climb.lengthSq() > 1e-6) return out.copy(h.climb);
  _hn.copy(h.u); _a.copy(s.aim).normalize(); out.crossVectors(_hn, _a); const sn = out.length(), ang = datan2(sn, _hn.dot(_a));
  const rate = Math.min(HOLD.turn, Math.sqrt(2 * a * ang), ang / dt);
  if (sn > 1e-6) return out.multiplyScalar(rate / sn);
  if (ang > 3) return out.copy(s.up).addScaledVector(_hn, -s.up.dot(_hn)).setLength(HOLD.turn);
  return out.set(0, 0, 0);
}
// the held suit as the hand finds it (HOLD.body, the suit as drawn: a capsule along its up), and how far a point x is from its axis, the axis's nearest point into q
const _ca = V3(), _cb = V3(), _cx = V3(), _cp = V3(), _cq = V3(), _cs = V3(), _cqq = new THREE.Quaternion();
function suitAxis(o) { _cx.set(0, 1, 0).applyQuaternion(_cqq.copy(o.q).multiply(o.tq)); _ca.copy(o.pos).addScaledVector(_cx, HOLD.body[0]); _cb.copy(o.pos).addScaledVector(_cx, HOLD.body[1]); }
const offAxis = (x, q) => { _cx.subVectors(_cb, _ca); const t = Math.max(0, Math.min(1, _cx.dot(_cp.subVectors(x, _ca)) / _cx.lengthSq())); q.copy(_ca).addScaledVector(_cx, t); return x.distanceTo(q); };
const onSuit = (x, out) => { offAxis(x, _cq); _cs.subVectors(x, _cq); if (_cs.lengthSq() < 1e-12) _cs.set(1, 0, 0); return out.copy(_cq).addScaledVector(_cs.normalize(), HOLD.waist); };
// where a look from c along a (unit) first meets the suit, or the point of the suit nearest that look (world, into out). How far the look is from the axis is convex along it,
// so a ternary search finds its nearest pass and a bisection the first point inside before it
function gripPoint(o, c, a, out) {
  suitAxis(o); const at = t => offAxis(_cs.copy(c).addScaledVector(a, t), _cq);
  if (at(0) <= HOLD.waist) return onSuit(c, out); // (a hand already inside the suit takes its nearest side)
  let lo = 0, hi = c.distanceTo(o.pos) + 2; for (let i = 0; i < 40; i++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (at(m1) < at(m2)) hi = m2; else lo = m1; }
  let t = (lo + hi) / 2; if (at(t) <= HOLD.waist) { let a0 = 0; for (let i = 0; i < 40; i++) { const m = (a0 + t) / 2; if (at(m) > HOLD.waist) a0 = m; else t = m; } }
  return onSuit(_v.copy(c).addScaledVector(a, t), out);
}
// what a hand closing on o would have to hold on the catch's tick, as holdStep reads a grip's load (N m): o's swing round the pair's middle and its own spin, each changed in one tick to make
// the two one body, the pull apart it must stop (at HOLD.palm of lever), and the share of o's twist (the move keys of one who would be held) the pair's other end must take.
// r: o from s, mu: the pair's reduced mass, L0: the pair's angular momentum about its middle
const _k1 = V3(), _k2 = V3(), _k3 = V3(), _k4 = V3();
function catchLoad(s, o, r, mu, L0) {
  const fixedS = anchored(s), M = s.mass + o.mass, Is = ownI(s) + ownI(o), w = fixedS ? _k1.set(0, 0, 0) : pairApply({ d: r, mu }, Is, L0, true, _k1);
  const vm = fixedS ? _k2.set(0, 0, 0) : _k2.copy(s.vel).multiplyScalar(s.mass).addScaledVector(o.vel, o.mass).divideScalar(M), ro = _k3.copy(r); if (!fixedS) ro.multiplyScalar(s.mass / M);
  const after = _k4.crossVectors(w, ro).add(vm).sub(o.vel); // o's velocity once caught, against what it has
  const pull = Math.max(0, -o.mass * after.dot(_hn.copy(r).normalize()));
  // the hand swings o round the middle and stops its own spin at once, two separate holds: a body orbiting one way and spinning the other is not an easy catch because the two cancel
  const orbit = _hq.crossVectors(ro, after).multiplyScalar(o.mass).length(), spin = _hz.subVectors(w, o.spin).length() * ownI(o);
  let twist = 0; const c = o.full || o.orb ? null : o.pilot != null ? W.pilots[o.pilot] && W.pilots[o.pilot].cmd : o.ai && o.ai.cmd;
  if (c && c.move) { const len = Math.min(1, Math.hypot(c.move[0], c.move[1])); if (len >= 0.05) { const Io = o.mass * ro.lengthSq() + ownI(o), Ip = fixedS ? Io : mu * r.lengthSq() + Is; twist = HOLD.twist * len * Math.max(0, 1 - Io / Ip); } }
  return (orbit + spin + pull * HOLD.palm) / STEP + twist;
}
export function grabBody(s, o) {
  if (!o || o.mount != null || s.mount != null) return false; // (a gunner is the gun's: nobody takes hold of him at it, and he takes hold of nobody)
  if (s.hold || !o || o.dormant || o.heldBy || o.hold === s || s.heldBy) return false;
  // a hand cannot close on a live body leaving faster than it reaches; a frozen one in reach in a weightless room it always closes on, however it drifts (bodies are things to take hold of)
  _t.subVectors(o.vel, s.vel); if (!(o.full && !W.gravity) && _t.dot(_r.subVectors(o.pos, s.pos)) > 0 && _t.lengthSq() > HOLD.chase * HOLD.chase) return false;
  const live = !o.full && !o.orb, M = s.mass + o.mass, mu = s.mass * o.mass / M;
  // where the hand closes: the first point of the drawn suit on the holder's look from his shoulders, or the point of it nearest that look (p, from the held one's middle). His hand is
  // HOLD.arm out from his shoulders toward it (u), so the joint (d, centre to centre) is his shoulders, his arm and the point; a grip caught further out is drawn in (lag) at HOLD.pull
  const c = V3().copy(s.up).multiplyScalar(HOLD.shoulder); _t.copy(s.pos).add(c); _a.copy(s.aim).normalize(); const P = gripPoint(o, _t, _a, V3()), p = V3().subVectors(P, o.pos);
  const u = V3().subVectors(P, _t); if (u.lengthSq() < 1e-9) u.copy(_a); u.normalize();
  _r.subVectors(o.pos, s.pos); const lag = V3().copy(_r).sub(c).addScaledVector(u, -HOLD.arm).add(p);
  if (_r.lengthSq() < 0.01) { u.copy(_a); p.copy(c).addScaledVector(_a, -HOLD.waist); lag.set(0, 0, 0); _r.copy(c).addScaledVector(u, HOLD.arm).sub(p); } // (two bodies in one place, put there by hand: held square on along the look at the joint's own length, or there is no line between them to turn about)
  // the catch: L = mu x (separation x closing velocity) about the shared middle, and the two bodies' own spin. Only if neither holds the room
  const fixed = anchored(s) || anchored(o); _t.subVectors(o.vel, s.vel); const L0 = fixed ? V3() : _r.clone().cross(_t).multiplyScalar(mu).addScaledVector(s.spin, ownI(s)).addScaledVector(o.spin, ownI(o));
  // a hand in reach closes: the catch shares the two bodies' momentum (below) and the pair turns together; what the grip cannot hold afterwards it lets go of in holdStep, as any grip
  s.hold = o; o.heldBy = s; s.crawl = null; s.swing = null; s.absorb = null; s.run = null; o.crawl = null; o.grab = false; o.swing = null; o.absorb = null; o.run = null;
  const h = s.holdS = { d: _r.clone(), c, u, p, lag, mu, L0: L0.clone(), L: L0, Lr: V3(), w: V3(), qb: o.q.clone(), until: live && o.army.side !== s.army.side ? W.time + HOLD.clinch : Infinity, t: W.time, climb: V3(), twist: V3(), load: 0 };
  // from the catch on, both move as one body: the pair's velocity, and the turn the catch's L gives it, round its middle
  pairApply(h, ownI(s) + ownI(o), L0, true, h.w);
  _v.copy(s.vel).multiplyScalar(s.mass).addScaledVector(o.vel, o.mass).divideScalar(M);
  if (!fixed) { s.vel.copy(_v).add(_w.crossVectors(h.w, _a.copy(h.d).multiplyScalar(-o.mass / M))); o.vel.copy(_v).add(_w.crossVectors(h.w, _a.copy(h.d).multiplyScalar(s.mass / M))); s.spin.copy(h.w); o.spin.copy(h.w); }
  else o.spin.set(0, 0, 0);
  emit('hold', { id: s.id, body: o.id, live });
  return true;
}
// what the grip is carrying around its middle right now, the pair's turn and what the muscles hold against it: for the tests, and for what a release hands back
// (tidy: keep holdAngular: the tests weigh a grip with it)
export const holdAngular = s => { const h = s.holdS; return h ? V3().copy(h.L).add(h.Lr) : V3(); };
export function releaseBody(s) {
  const o = s.hold; if (!o) return; const h = s.holdS; s.hold = null; o.heldBy = null; s.holdS = null; s.clearOf = o;
  if (h && !anchored(s) && !anchored(o)) {
    // both leave as they are moving (their velocities carry the pair's turn), with no push of their own: the muscles are inside the pair, so its angular momentum about
    // its middle, what the catch and the hits gave it (h.L + h.Lr), leaves whole: what the two velocities do not carry round the middle, the two bodies keep as an even spin.
    // No cap on it: a cap would take angular momentum out of the room, and it is bounded anyway by what the pair carried
    const M = s.mass + o.mass, Is = ownI(s) + ownI(o); _hv.copy(s.vel).multiplyScalar(s.mass).addScaledVector(o.vel, o.mass).divideScalar(M); _c.copy(s.pos).multiplyScalar(s.mass).addScaledVector(o.pos, o.mass).divideScalar(M);
    _hL.copy(h.L).add(h.Lr);
    for (const b of [s, o]) _hL.sub(_hx.crossVectors(_hp.subVectors(b.pos, _c), _hq.subVectors(b.vel, _hv)).multiplyScalar(b.mass));
    _hL.divideScalar(Is); s.spin.copy(_hL); o.spin.copy(_hL);
  }
  emit('release', { id: s.id, body: o.id });
}
// a muscle's torque t (in place) at the pair's turn w: whole against the turn or across it, nothing once the pair already turns its way at HOLD.turn, as legs fade with speed
function fadeTorque(t, w) { const n = t.length(); if (n < 1e-9) return t; const along = w.dot(t) / n; return along > 0 ? t.multiplyScalar(Math.max(0, 1 - along / HOLD.turn)) : t; }
function holdStep(dt) {
  for (const s of W.soldiers) {
    const o = s.hold; if (!o) continue; const h = s.holdS;
    if (s.full || s.fr.arms || s.dormant || o.dormant || s.pos.distanceToSquared(o.pos) > 36 || W.time > h.until) {
      const timedOut = W.time > h.until && !s.full; releaseBody(s);
      // a clinch that runs out opens the hand and nothing more: the two leave as the joint was moving them (no shove apart from nowhere), and the hand waits before it closes again
      if (timedOut) { s.gripT = W.time + 2; emit('breakaway', { id: s.id, body: o.id }); }
      continue;
    }
    const fixedS = anchored(s), fixedO = anchored(o), M = s.mass + o.mass, Is = ownI(s) + ownI(o);
    _hrs.copy(h.d).multiplyScalar(-o.mass / M); _hro.copy(h.d).multiplyScalar(s.mass / M); // each centre from the pair's middle
    // the pair's angular momentum: with a hand on the room, what its turn is (the room takes the rest); a holder crawling along a surface, what it was (the hands on the
    // surface move the pair, they do not turn it); otherwise off the bodies, which have moved as one since the last tick but for what pushed them
    if (fixedS || fixedO) pairApply(h, Is, h.w, false, _hL);
    else { _hv.copy(s.vel).multiplyScalar(s.mass).addScaledVector(o.vel, o.mass).divideScalar(M); if (s.crawl && s.contact) _hL.copy(h.L); else
      _hL.crossVectors(_hrs, _t.subVectors(s.vel, _hv)).multiplyScalar(s.mass).addScaledVector(_j.crossVectors(_hro, _t.subVectors(o.vel, _hv)), o.mass).addScaledVector(s.spin, ownI(s)).addScaledVector(o.spin, ownI(o)); }
    // the muscles, two torques on the pair that add: the one held twists with his (HOLD.twist), the holder steers toward what he asks with his (HOLD.torque, catching up over
    // HOLD.react), each fading as the pair already turns its way. Neither knows what the other does this tick, so the pair turns by what is left between them
    pairApply(h, Is, _hL, true, _hw); fadeTorque(_hm.copy(h.twist), _hw);
    holdAsk(s, h, HOLD.torque / (h.mu * h.d.lengthSq() + Is), dt, _hx).sub(_hw); pairApply(h, Is, _hx, false, _hx).divideScalar(HOLD.react);
    if (_hx.lengthSq() > HOLD.torque * HOLD.torque) _hx.setLength(HOLD.torque);
    _hx.add(_hm).multiplyScalar(dt); h.L.copy(_hL).add(_hx); pairApply(h, Is, h.L, true, h.w); h.twist.set(0, 0, 0);
    if (fixedS || fixedO) h.Lr.set(0, 0, 0); else h.Lr.sub(_hx);
    // the held body's share of the turn before the joint moves it, for what the hand must hold (below)
    _hp.copy(fixedS ? h.d : _hro); const vm = fixedS ? _hz.set(0, 0, 0) : _hv; _hq.crossVectors(_hp, _t.subVectors(o.vel, vm)).multiplyScalar(o.mass).addScaledVector(o.spin, ownI(o)).addScaledVector(_hm, dt);
    const w = h.w.length();
    if (w > 1e-9) { qAxisAngle(_dq, _a.copy(h.w).divideScalar(w), w * dt); for (const v of [h.c, h.u, h.p, h.lag]) v.applyQuaternion(_dq); h.qb.premultiply(_dq).normalize(); if (o.full) { o.q.premultiply(_dq).normalize(); o.up.set(0, 1, 0).applyQuaternion(o.q); o.fwd.set(0, 0, 1).applyQuaternion(o.q); } }
    // the arms draw a body caught further out in to the grip
    const lag = h.lag.length(); if (lag > 1e-9) h.lag.multiplyScalar(Math.max(0, lag - HOLD.pull * dt) / lag);
    h.d.copy(h.c).addScaledVector(h.u, HOLD.arm).sub(h.p).add(h.lag); if (W.crouch) { const l = h.d.length(), least = apartOf(s, o); if (l < least && l > 1e-6) h.d.multiplyScalar(least / l); } if (lag > 1e-9 && !fixedS && !fixedO) pairApply(h, Is, h.L, true, h.w); // (drawn in, the pair turns faster with the same angular momentum)
    _hrs.copy(h.d).multiplyScalar(-o.mass / M); _hro.copy(h.d).multiplyScalar(s.mass / M);
    // what the hand holds: the torque it hands the held body about the pair's middle, and the force pulling the two apart (at HOLD.palm of lever). More than HOLD.gripMax and
    // it slips: both go on as they were before the joint took this tick, each with its share of the turn. Whatever asked it (a twist against a holder who fights it, a cut, a push)
    if (!fixedO) {
      _hp.copy(fixedS ? h.d : _hro); _t.crossVectors(h.w, _hp); _j.crossVectors(_hp, _t).multiplyScalar(o.mass).addScaledVector(h.w, ownI(o)).sub(_hq);
      _a.copy(h.d).normalize(); const pull = Math.max(0, -o.mass * _t.add(vm).sub(o.vel).dot(_a)), load = (_j.length() + pull * HOLD.palm) / dt;
      // weightless, a frozen body never slips out: it is held for as long as Grab is down, whatever the pair meets (a wall, a cut, a push), until the holder's arms freeze or he lets go
      if (load > HOLD.gripMax && !(o.full && !W.gravity)) { emit('slip', { id: s.id, body: o.id, load: Math.round(load) }); releaseBody(s); collide(o); collide(s); continue; }
      // a hand tires: what it holds over HOLD.endure runs its clinch out faster, by HOLD.tire N m for each extra second a second. A body twisting against it is let go sooner
      h.load = load; if (load > HOLD.endure) h.until -= dt * (load - HOLD.endure) / HOLD.tire;
    }
    // the bodies where the joint puts them, moving and turning as the pair does
    if (fixedS) { o.pos.copy(s.pos).add(h.d); s.vel.set(0, 0, 0); o.vel.crossVectors(h.w, h.d); s.spin.set(0, 0, 0); o.spin.copy(h.w); }
    else if (fixedO) { s.pos.copy(o.pos).sub(h.d); o.vel.set(0, 0, 0); s.vel.crossVectors(h.d, h.w); o.spin.set(0, 0, 0); s.spin.copy(h.w); }
    else { _c.copy(s.pos).multiplyScalar(s.mass).addScaledVector(o.pos, o.mass).divideScalar(M); s.pos.copy(_c).add(_hrs); o.pos.copy(_c).add(_hro);
      s.vel.copy(_hv).add(_w.crossVectors(h.w, _hrs)); o.vel.copy(_hv).add(_w.crossVectors(h.w, _hro)); s.spin.copy(h.w); o.spin.copy(h.w); }
    collide(o); collide(s); // neither can pass through a wall or a star
    if (W.crouch) clinchApart(s, o);
  }
}
// Two suits in a grip, or just out of one, are nearer than two that bump, but never inside each other: the hand's joint may ask for less than HOLD.apart between their middles, and a wall behind the one held
// would press them through each other, where no guard covers and every cut lands. Each gives way by its weight, one with a hand on the room not at all (both on it: both slide)
const apartOf = (a, b) => HOLD.apart * ((a.scale || 1) + (b.scale || 1)) / 2;
function clinchApart(a, b) {
  const least = apartOf(a, b); let ia = invMass(a), ib = invMass(b); if (!(ia + ib)) ia = ib = 1;
  for (let k = 0; k < 3; k++) { // (again where a wall put one of them back)
    tmpN.subVectors(b.pos, a.pos); const d = tmpN.length(); if (d >= least - 1e-6) return;
    if (d > 0.05) tmpN.divideScalar(d); else { const n = a.contact ? a.contact.n : b.contact ? b.contact.n : null; tmpN.copy(a.fwd); if (n) tmpN.addScaledVector(n, -tmpN.dot(n)); if (tmpN.lengthSq() < 0.01) tmpN.crossVectors(a.up, a.fwd); tmpN.normalize(); } // (one on top of the other: apart the way he faces, along the wall)
    const gap = (least - d) / (ia + ib); a.pos.addScaledVector(tmpN, -gap * ia); b.pos.addScaledVector(tmpN, gap * ib); keepInRoom(a.pos); keepInRoom(b.pos);
    if (!k) { _v.subVectors(b.vel, a.vel); const rv = _v.dot(tmpN); if (rv < 0) { a.vel.addScaledVector(tmpN, rv * ia / (ia + ib)); b.vel.addScaledVector(tmpN, -rv * ib / (ia + ib)); } }
  }
}

// the direction a push actually takes: never into the surface, at least a little away from it
export function pushDir(n, dir, out) {
  out.copy(dir).normalize(); const along = out.dot(n);
  if (along < 0.2) out.addScaledVector(n, 0.2 - along).normalize();
  return out;
}
/* the one rule for legs, off anything. A push leaves along d: the legs first take out what you have going sideways of d, and the rest goes along it. So you go where you
   look and pay for the turn, a kick along your line gains speed and a kick across it loses it, and when the turn is more than the legs have you come out short of the look.
   Legs cannot push faster than they extend, so what a push adds fades with the speed you are leaving at, along the way it pushes. out may not be v or d */
const fadeLegs = (legs, along) => { if (along <= 0) return legs; const k = 1 - along / LEGS.vmax; return k <= 0 ? 0 : legs * k * Math.sqrt(k); };
const legsSplit = (legs, side) => Math.min(side, legs * LEGS_SIDE);
const LEGS_SIDE = Math.sqrt(1 - LEGS.least * LEGS.least);
export function legsExit(v, d, legs, out) {
  const along = v.dot(d); _lp.copy(v).addScaledVector(d, -along); const p = _lp.length();
  let side = legsSplit(legs, p), fw = Math.sqrt(legs * legs - side * side);
  const L = fadeLegs(legs, (along * fw - p * side) / legs); // what the legs have, moving as you do along the way they are about to push
  side = legsSplit(L, p); fw = Math.sqrt(L * L - side * side);
  out.copy(v).addScaledVector(d, fw); if (p > 1e-9) out.addScaledVector(_lp, -side / p);
  return out;
}
const _lp = V3(), _lv = V3(), _ld = V3(), _lx = V3();
// (moves.js, wall.run) running along a wall or folded on one: a push now is the kick off it
export const wallKick = s => !!runsWalls() && (!!s.run || !!s.absorb && s.absorb.n.y < GRAV.footing || !!s.contact && kicksOff(s, s.contact.n));
// the speed up (m/s) that lifts a body h metres here, tick by tick: gravity is taken off before each tick's move
export const riseFor = h => { const g = W.gravity, a = g * STEP / 2; return h > 0 ? a + Math.sqrt(a * a + 2 * g * h) : 0; };
// (moves.js, jump) the jump: the legs give the way up and nothing else, by the push's power, and what he had over the ground is his still
function jumpExit(s, legs, out) {
  const J = W.mv.jump, p = Math.max(0, Math.min(1, (legs - PUSH_MIN) / (PUSH_MAX - PUSH_MIN))), up = riseFor(J.tap + (J.most - J.tap) * p) * s.mass / (s.mass + s.load); return out.set(s.vel.x, Math.max(s.vel.y, up), s.vel.z);
}
// the velocity a push right now would leave you with, along dir with these legs (m/s): off the surface of normal n, or off the body other. The sim and every preview of it ask this
export function pushExit(s, dir, legs, n, other, out) {
  if (!other && W.gravity && W.mv.jump && n.y >= GRAV.footing) return jumpExit(s, legs, out);
  if (!other && kicksOff(s, n)) return kickExit(s, dir, n, out);
  legs *= s.mass / (s.mass + s.load) * (!other && offWall(s, n) ? W.mv.wall.push : W.mv.push); // (off a wall met in the air, a floating room's push, whole)
  // the same legs drive whatever you carry: a flag in hand slows the push. Under gravity every push is GRAV.jump / PUSH_MAX of itself (moves.js, push)
  pushDir(n, dir, _ld);
  const jump = !other && W.gravity && n.y >= GRAV.footing; // under gravity a push off footing is a jump: at least GRAV.jumpUp of it goes up, and the rest where you look
  if (jump && _ld.y < GRAV.jumpUp) { const h = Math.hypot(_ld.x, _ld.z); if (h < 1e-9) _ld.set(0, 1, 0); else { const k = Math.sqrt(1 - GRAV.jumpUp * GRAV.jumpUp) / h; _ld.set(_ld.x * k, GRAV.jumpUp, _ld.z * k); } }
  if (other) { // both bodies move: the push works on how they are moving relative to each other, and each takes its share of what it changes
    const share = pushShare(s, other); _lv.subVectors(s.vel, anchored(other) ? _lx.set(0, 0, 0) : other.vel);
    legsExit(_lv, _ld, legs, out).sub(_lv); return out.multiplyScalar(share).add(s.vel);
  }
  // a hand holding or crawling takes its own motion with it; a body in flight or in the fold keeps its slide, and what was going into the surface is the surface's
  if (jump && s.crawl && !s.absorb) return out.copy(_ld).multiplyScalar(legs).add(_lx.set(s.vel.x, 0, s.vel.z)); // a jump from a walk keeps the walk: the legs push from it, not from rest
  if (s.grab || s.crawl && !s.absorb) _lv.set(0, 0, 0); else { _lv.copy(s.vel); const vn = _lv.dot(n); if (vn < 0) _lv.addScaledVector(n, -vn * (1 + ABSORB.spring)); } // (a foot put down early meets the surface as the fold would, spring and all)
  if (!other && wallKick(s)) { const L = fadeLegs(legs, _lv.dot(_ld)); if (s.absorb) _lv.addScaledVector(n, s.absorb.vn * ABSORB.spring * (1 - s.absorb.t / s.absorb.T)); return out.copy(_lv).addScaledVector(_ld, L); } // the kick off a wall: all of it along the look, and his speed along the wall is not the price of the turn
  if (s.grab && freeHanded(s)) legs *= SWING.pushFree; // both hands pulling on what they hold, as well as the legs: the hardest push there is, from rest
  if (s.absorb && s.absorb.vn) _lv.addScaledVector(n, s.absorb.vn * ABSORB.spring * (1 - s.absorb.t / s.absorb.T));
  return legsExit(_lv, _ld, legs, out);
}
// no solid footing to coil on: a push now is a kick, and goes on the press
export const isKick = s => !s.contact || wallKick(s) || !!s.run || !!s.absorb || !!s.swing || !!s.heldBy;
// (moves.js, jump) up off his feet, or off the edge he has just left: no surface need be in reach
export function jumpUp(s, speed) {
  jumpExit(s, speed, _v); s.vel.copy(_v); s.grab = false; s.crawl = null; s.absorb = null; s.run = null; s.swing = null; s.pushCd = 0.35; s.pushes++;
  emit('push', { id: s.id, speed: s.vel.length() }); return true;
}
// push off the surface currently touched. dir is world; returns false if not possible
export function push(s, dir, speed) {
  if (!s.contact || s.full || s.fr.legs) return false;
  pushExit(s, dir, speed, s.contact.n, null, _v); s.vel.copy(_v);
  s.grab = false; s.crawl = null; s.absorb = null; s.run = null; s.swing = null; s.pushCd = 0.35; s.pushes++;
  emit('push', { id: s.id, speed: s.vel.length() });
  return true;
}

// frozen legs cannot push, but hands can still let go of whatever is touched, a star, a wall or a gate: a slow drift off it where you aim. The speed is set here, so no command's power can make it more
export const canLetGo = s => s.fr.legs && !s.full && !s.fr.arms && !s.block && !s.heldBy && !!s.contact && (s.grab || s.crawl || s.absorb || s.vel.lengthSq() <= LEGS_DRIFT.speed * LEGS_DRIFT.speed); // a grip, or nothing to lose: flying past is no brake
export function letGo(s, dir) {
  if (!canLetGo(s)) return false;
  if (s.hold) releaseBody(s);
  s.vel.copy(pushDir(s.contact.n, dir, _v2)).multiplyScalar(LEGS_DRIFT.speed); s.grab = false; s.crawl = null; s.absorb = null; s.run = null; s.swing = null; s.pushCd = LEGS_DRIFT.clear;
  emit('push', { id: s.id, speed: LEGS_DRIFT.speed });
  return true;
}

// a kick on the way through: off the surface you are folding onto, swinging from, or just passing within reach of. The same legs and the same rule as any push,
// on the speed you still have along the surface. This is what strings flights together
export function kickThrough(s, dir, speed, n) {
  if (s.full || s.fr.legs) return false;
  pushExit(s, dir, speed, n, null, _v); s.vel.copy(_v);
  s.grab = false; s.crawl = null; s.absorb = null; s.run = null; s.swing = null; s.pushCd = 0.35; s.pushes++;
  const ps = s.pilot != null ? W.pilots[s.pilot] : null; if (ps) ps.stats.kicks++;
  emit('push', { id: s.id, speed: s.vel.length(), kick: true });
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
  pushExit(s, dir, speed, _v, other, _v2);
  const share = pushShare(s, other); _v2.sub(s.vel); const gain = _v2.length(); // what changed, and the same momentum the other way
  s.vel.add(_v2); s.grab = false; s.crawl = null; s.absorb = null; s.run = null; s.swing = null; s.pushCd = 0.35; s.pushes++;
  if (share < 1) {
    // the body takes the other half at the point your foot meets it: away from its centre, it turns as well as moves
    _j.copy(_v2).multiplyScalar(-s.mass);
    _lx.copy(_v2); if (gain > 1e-6) _lx.divideScalar(gain); _t.subVectors(other.pos, s.pos); _t.addScaledVector(_lx, -_t.dot(_lx)).negate(); if (_t.lengthSq() > 0.36) _t.setLength(0.6);
    other.vel.addScaledVector(_j, 1 / other.mass); addSpin(other, _t, _j); other.grab = false; other.crawl = null; other.absorb = null; other.run = null; other.swing = null;
    if (!other.full && !other.orb) other.staggerT = W.time + HOLD.stagger;
    noteBump(other);
  }
  const ps = s.pilot != null ? W.pilots[s.pilot] : null; if (ps) ps.stats.kicks++;
  emit('push', { id: s.id, speed: gain, off: other.id });
  return true;
}

// with a foot on something, the body in reach that a push along dir would go into: the legs meet him before they meet the air, so it is a kick at him and not a jump. Not the one in your own hands: a push carries him along
export const KICK_CONE = 0.8; // how nearly you must look at him: the cosine
export function kickTarget(s, dir) {
  if (!s.contact || s.hold || s.block || s.full || s.fr.legs) return null; const o = bodyInReach(s); if (!o) return null;
  _t.subVectors(o.pos, s.pos); const d = _t.length(), l = dir.length(); return d > 1e-6 && l > 1e-6 && _t.dot(dir) / (d * l) >= KICK_CONE ? o : null;
}
// that kick: the surface behind you takes your half, so all the legs have goes into him, along your look, and you stay where you are. It tears a hand off what it holds, and a live one reels
export function kickOff(s, other, dir, speed) {
  if (other.heldBy) releaseBody(other.heldBy);
  _ld.copy(dir).normalize(); legsExit(other.vel, _ld, speed * Math.min(1, s.mass / other.mass) * W.mv.push, _v2).sub(other.vel); const gain = _v2.length();
  other.grab = false; other.crawl = null; other.absorb = null; other.run = null; other.swing = null; other.contact = null; other.vel.add(_v2);
  _j.copy(_v2).multiplyScalar(other.mass); _t.subVectors(s.pos, other.pos); if (gain > 1e-6) _t.addScaledVector(_v2, -_t.dot(_v2) / (gain * gain)); if (_t.lengthSq() > 0.36) _t.setLength(0.6); addSpin(other, _t, _j);
  if (!other.full && !other.orb) other.staggerT = W.time + HOLD.stagger; noteBump(other);
  s.pushCd = 0.35; const ps = s.pilot != null ? W.pilots[s.pilot] : null; if (ps) ps.stats.kicks++;
  emit('push', { id: s.id, speed: gain, off: other.id }); return true;
}

// which way a move intent goes on a surface of normal n: the axes of W and of D, unit and along it. W goes where you look, projected onto the surface; looking (nearly) straight into or
// away from it, W goes toward the top of the screen instead (the view's up, pitch included), which is where a person expects "forward" to be. D agrees with the body's right
export const FACE_ON = 0.3;
// how far ahead of the body a crawl looks for a surface it is pressing into (m): short, so that it stays inside a gate tunnel
const CORNER_PROBE = 0.1, _crp = V3(), _crn = V3();
export function crawlAxes(qArr, aimArr, n, outW, outD) {
  _dq.fromArray(qArr); _r.set(1, 0, 0).applyQuaternion(_dq); _a.fromArray(aimArr); _t.copy(_a).negate().cross(_r).normalize(); // view up = back x right
  outW.copy(_a).addScaledVector(n, -_a.dot(n));
  if (outW.length() < FACE_ON) { outW.copy(_t).addScaledVector(n, -_t.dot(n)); if (outW.length() < FACE_ON) outW.copy(_r).cross(n); }
  outW.normalize();
  outD.crossVectors(outW, n); if (outD.dot(_r) < 0) outD.negate();
}

// ray vs the sphere room, for a surface pulled in by r: the glass, the hubs, and a gate opening's tunnel behind them
function rayRoomSphere(o, d, r) {
  const Rr = SPHERE_R - r, b = o.dot(d), disc = b * b - (o.dot(o) - Rr * Rr); let t = Infinity;
  if (disc >= 0) { const q = -b + Math.sqrt(disc); if (q > 0) t = q; }
  if (Math.abs(d.z) > 1e-9) for (const w of [H - r, -(H - r)]) {
    const tt = (w - o.z) / d.z; if (tt <= 0 || tt >= t) continue;
    t = overGate(o.x + d.x * tt, o.y + d.y * tt, r) ? tt + CORRIDOR : tt;
  }
  // from inside a tunnel: its far end and its round wall (the sphere's glass is behind you there)
  if (Math.abs(o.z) > H - r && overGate(o.x, o.y, r)) {
    if (Math.abs(d.z) > 1e-9) { const te = (Math.sign(o.z) * (H + CORRIDOR - r) - o.z) / d.z; if (te > 0 && te < t) t = te; }
    const a = d.x * d.x + d.y * d.y, bb = o.x * d.x + o.y * d.y, rr = GATE_R - r;
    if (a > 1e-12 && Math.abs(o.z) > H) { const tw = (-bb + Math.sqrt(Math.max(0, bb * bb - a * (o.x * o.x + o.y * o.y - rr * rr)))) / a; if (tw > 0 && tw < t) t = tw; }
  }
  return t;
}
// ray vs room (inner walls, gate corridors) and stars: returns nearest t
export function rayEnv(o, d) {
  if (W.round) { const t = rayRoomSphere(o, d, 0); _ro = o; _rd = d; return alongRay(gridOf(W), o, d, t, PAD, envHit); } // (rayAABB is rayOcta on a star with a size)
  let t = Infinity;
  for (let a = 0; a < 3; a++) { const da = d.getComponent(a); if (Math.abs(da) < 1e-9) continue; const oa = o.getComponent(a);
    for (const w of [top(a), -half(a)]) { const tt = (w - oa) / da; if (tt > 0 && tt < t) {
      if (a === 2) { const hx = o.x + d.x * tt, hy = o.y + d.y * tt; if (Math.abs(hx) < gateHalf() && Math.abs(hy) < gateHalf()) { t = Math.min(t, tt + CORRIDOR); continue; } } else if (a === 1 && W.brink && w < 0 && overEdge(_bp.set(o.x + d.x * tt, 0, o.z + d.z * tt))) continue; t = tt; } } }
  _ro = o; _rd = d; return alongRay(gridOf(W), o, d, t, PAD, envHit);
}
// the nearest of the stars along a ray, looked up along its track (grid.js): the least of the same numbers, in any order, is the same number
let _ro = null, _rd = null, _rr = 0, _bb = null, _bk = -1;
const envHit = (k, t) => { const th = rayAABB(_ro, _rd, W.stars[k]); return th >= 0 && th < t ? th : t; };
// where a body of radius r moving from o along d first touches something: walls pulled in by r (the gate
// openings stay open), stars grown by r. A swept sphere, so a flight that grazes a star is seen to hit it
const _grown = { min: V3(), max: V3() };
export function sweepEnv(o, d, r) {
  if (W.round) {
    const t = rayRoomSphere(o, d, r); _ro = o; _rd = d; _rr = r;
    return alongRay(gridOf(W), o, d, t, 2 * r + 0.1, sweepStar);
  }
  let t = Infinity;
  for (let a = 0; a < 3; a++) { const da = d.getComponent(a); if (Math.abs(da) < 1e-9) continue; const oa = o.getComponent(a);
    for (const w of [top(a) - r, -(half(a) - r)]) { const tt = (w - oa) / da; if (tt > 0 && tt < t) {
      if (a === 2) { const hx = o.x + d.x * tt, hy = o.y + d.y * tt; if (Math.abs(hx) < gateHalf() - r && Math.abs(hy) < gateHalf() - r) { t = Math.min(t, tt + CORRIDOR); continue; } } else if (a === 1 && W.brink && w < 0 && overEdge(_bp.set(o.x + d.x * tt, 0, o.z + d.z * tt))) continue; t = tt; } } }
  _ro = o; _rd = d; _rr = r; return alongRay(gridOf(W), o, d, t, 2 * r + 0.1, sweepBox);
}
const sweepStar = (k, t) => W.stars[k].s ? sweepOcta(k, t) : sweepBox(k, t);
function sweepOcta(k, t) { const s = W.stars[k], o = _ro, g = (_rr + 0.05) / OCT_K;
  if (Math.abs(o.x - s.c.x) + Math.abs(o.y - s.c.y) + Math.abs(o.z - s.c.z) < s.s + g) return t; // the star you are on: a push leaves it
  const th = rayOcta(o, _rd, s, s.s + _rr / OCT_K); return th >= 0 && th < t ? th : t; }
function sweepBox(k, t) { const s = W.stars[k], o = _ro, r = _rr;
  _grown.min.copy(s.min).subScalar(r + 0.05); _grown.max.copy(s.max).addScalar(r + 0.05);
  if (o.x > _grown.min.x && o.x < _grown.max.x && o.y > _grown.min.y && o.y < _grown.max.y && o.z > _grown.min.z && o.z < _grown.max.z) return t; // the star you are on: a push leaves it
  _grown.min.addScalar(0.05); _grown.max.subScalar(0.05); const th = rayAABB(o, _rd, _grown); return th >= 0 && th < t ? th : t; }
// a ray against an octahedron of half-diagonal size, as four slabs: |x +- y +- z| <= size
function rayOcta(o, d, st, size) {
  const ox = o.x - st.c.x, oy = o.y - st.c.y, oz = o.z - st.c.z; let t0 = -Infinity, t1 = Infinity;
  for (let k = 0; k < 4; k++) {
    const nx = k === 3 ? -1 : 1, ny = k === 2 ? -1 : 1, nz = k === 1 ? -1 : 1;
    const da = nx * d.x + ny * d.y + nz * d.z, oa = nx * ox + ny * oy + nz * oz;
    if (Math.abs(da) < 1e-9) { if (Math.abs(oa) > size) return -1; continue; }
    let ta = (-size - oa) / da, tb = (size - oa) / da; if (ta > tb) { const q = ta; ta = tb; tb = q; }
    if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return -1;
  }
  return t1 > 0 ? Math.max(t0, 0) : -1;
}
export function rayAABB(o, d, s) { if (s.s) return rayOcta(o, d, s, s.s); let t0 = -Infinity, t1 = Infinity; for (let a = 0; a < 3; a++) { const da = d.getComponent(a), oa = o.getComponent(a), mn = s.min.getComponent(a), mx = s.max.getComponent(a); if (Math.abs(da) < 1e-9) { if (oa < mn || oa > mx) return -1; continue; } let ta = (mn - oa) / da, tb = (mx - oa) / da; if (ta > tb) { const q = ta; ta = tb; tb = q; } t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return -1; } return t1 > 0 ? Math.max(t0, 0) : -1; }
export function raySphere(o, d, c, r) { _v.subVectors(o, c); const b = _v.dot(d), cc = _v.dot(_v) - r * r; const disc = b * b - cc; if (disc < 0) return -1; const sq = Math.sqrt(disc); let t = -b - sq; if (t < 0) t = -b + sq; return t; }

// line of sight between two points through the star field (bodies do not block sight)
export function los(a, b) { _v2.subVectors(b, a); const len = _v2.length(); if (len < 1e-6) return true; _v2.divideScalar(len); return rayEnv(a, _v2) > len - 0.5; }
// first star hit along a ray within maxT, or null
// (of two at the same distance, the first in the list, as a loop over every star in order finds it)
export function blockingStar(o, dir, maxT) { _ro = o; _rd = dir; _bb = null; _bk = -1; const bt = alongRay(gridOf(W), o, dir, maxT, PAD, blockHit); return _bb ? { star: _bb, t: bt } : null; }
const blockHit = (k, bt) => { const st = W.stars[k], t = rayAABB(_ro, _rd, st); if (t > 0 && (t < bt || t === bt && _bb && k < _bk)) { _bb = st; _bk = k; return t; } return bt; };
// the nearest surface within a foot's reach of p, or null. Writes its normal to outN
export function surfaceInReach(p, outN) { const res = nearestSurface(p, outN, R); return res.d < R + REACH ? res : null; }
// (out of a square of the cover's grid that grows until no star outside it can score better: one outside is more than r from p, less its largest half size, maxH)
const _nc = [];
export function nearestStar(p, filter) {
  const cover = W.cover, g = gridOfList(cover); let best = null, bd = Infinity;
  for (let r = GRID.cell; ; r *= 2) {
    const ax = p.x - r - PAD, az = p.z - r - PAD, bx = p.x + r + PAD, bz = p.z + r + PAD, list = near(g, ax, az, bx, bz, _nc); best = null; bd = Infinity;
    for (let j = 0; j < list.length; j++) { const st = cover[list[j]]; if (filter && !filter(st)) continue; const d = st.c.distanceTo(p) - Math.max(st.h.x, st.h.y, st.h.z); if (d < bd) { bd = d; best = st; } }
    if (bd <= r - g.maxH || GRID.off || g.small || coversAll(g, ax, az, bx, bz)) return best;
  }
}
