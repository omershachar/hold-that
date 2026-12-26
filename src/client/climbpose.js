// The climb: how a body goes up a wall where there is gravity (the City), as a climber does it. One hand reaches above the head and holds, the body is pulled up to it while the
// opposite foot pushes, and then the other pair goes. The cycle is driven by the way covered along the wall, never by time: a hand or a foot that is down stays on its place on the wall
// until it is lifted, so nothing slides, and the pace is the speed's. No renderer: a test can pose it.
//   the wall's frame: X along the wall to the body's own +X, Y up the wall, Z into the wall. Everything a limb is given is in it, from the drawn hips
//   a pair: 0 is hand 0 with foot 1, 1 is hand 1 with foot 0 (opposite hand and foot work together)
import * as THREE from 'three';
import { nearestSurface, R } from '../sim/index.js';

// hip: the hips' distance from the wall. stance: how far the body goes past a limb that is down (m). gap, per, longest: the way of one whole cycle, longer the faster he goes
// (past walking pace the limbs are in the air most of it: he bounds up the wall). hand, foot: the middle of each one's reach. half: half the stance, the reach ahead of the middle
// lift: how far a hand and a foot come off the wall on the way up. still: under this speed he is holding on, not climbing. ease: how fast the pose comes and goes (1/s)
// lean: the shoulders stand off the wall a little (rad), look: the head goes up toward where he goes. top: an edge within this of the hips is in arm's reach
export const CLIMB = { hip: 0.27, stance: 0.52, gap: 0.3, per: 0.28, longest: 2.8, hand: [0.25, 0.72], foot: [0.19, -0.56], half: 0.26, lift: [0.13, 0.15], wrist: 0.07, sole: 0.1, gunOff: 0.24, still: 0.25, ease: 7, lean: 0.14, look: 0.45,
  breath: 0.014, top: 1.1, over: 0.12, most: 0.62 };
export const climbCycle = speed => Math.min(CLIMB.longest, CLIMB.stance + CLIMB.gap + CLIMB.per * speed);
// is this body climbing? Held to a wall (not a floor, not a ceiling) where there is gravity
export const climbs = (s, gravity) => !!gravity && !!s.contact && (!!s.crawl || !!s.grab) && !s.hold && !s.heldBy && !s.zombie && !s.full && !s.prone && Math.abs(s.contact.n.y) < 0.6 && !(s.up && s.up.dot(s.contact.n) >= 0.8); // (his up is the wall's: he stands on it and walks, wallview.js)
const V = () => new THREE.Vector3(), ease = t => t * t * (3 - 2 * t), frac = x => x - Math.floor(x);
export const newClimb = () => ({ k: 0, on: false, has: false, phase: 0, speed: 0, moving: false, last: V(), n: V(), x: V(1, 0, 0), y: V(0, 1, 0), z: V(0, 0, -1), q: new THREE.Quaternion(), dir: [0, 1], edge: null, t: 0,
  pair: [{ on: true, a: [0, 0.1], from: [0, 0], u: 1, lift: 0 }, { on: true, a: [0, -0.1], from: [0, 0], u: 1, lift: 0 }] });
const _m = new THREE.Matrix4(), _p = V(), _pn = V();
// the wall's top edge above the hips, in metres up the wall, or null when the wall goes on past arm's reach. d: the body's distance from the wall
export function climbEdge(C, pos, d) {
  const at = h => { _p.copy(pos).addScaledVector(C.y, h).addScaledVector(C.n, 0.3 - d); return Math.abs(nearestSurface(_p, _pn, R).d - 0.3) < 0.12; };
  let lo = 0.1, hi = 0; for (const h of [0.4, 0.75, CLIMB.top]) { if (!at(h)) { hi = h; break; } lo = h; } if (!hi) return null;
  for (let i = 0; i < 3; i++) { const m = (lo + hi) / 2; if (at(m)) lo = m; else hi = m; } return (lo + hi) / 2;
}
// one frame. pos: where the body is (world), n: the wall's normal, or null when he is not climbing. edge: climbEdge's answer. Returns C, or null when there is nothing of a climb to draw
export function stepClimb(C, pos, n, dt, edge = null) {
  const on = !!n; C.k += ((on ? 1 : 0) - C.k) * (1 - Math.exp(-dt * CLIMB.ease)); if (!on) { C.has = false; C.on = false; if (C.k < 0.01) { C.k = 0; return null; } return C; }
  C.on = true; C.n.copy(n); C.z.copy(n).negate(); C.y.set(0, 1, 0).addScaledVector(n, -n.y); if (C.y.lengthSq() < 1e-4) return C; C.y.normalize(); C.x.crossVectors(C.y, C.z); C.q.setFromRotationMatrix(_m.makeBasis(C.x, C.y, C.z));
  C.edge = edge; C.t += dt;
  let dx = 0, dy = 0; if (C.has) { _p.subVectors(pos, C.last); if (_p.lengthSq() < 1) { dx = _p.dot(C.x); dy = _p.dot(C.y); } } C.last.copy(pos); C.has = true;
  const ds = Math.hypot(dx, dy), speed = dt > 0 ? ds / dt : 0; C.speed = speed; C.moving = speed > CLIMB.still; const L = climbCycle(speed), st = CLIMB.stance / L;
  if (C.moving) { C.phase += ds / L; C.dir[0] = dx / ds; C.dir[1] = dy / ds; }
  for (let k = 0; k < 2; k++) { const P = C.pair[k], p = frac(C.phase + k / 2), tx = C.dir[0] * CLIMB.half, ty = C.dir[1] * CLIMB.half;
    if (P.on) { P.a[0] -= dx; P.a[1] -= dy; P.lift = 0; // down: it stays where it is on the wall, and the body goes past it
      if ((C.moving && p >= st) || Math.hypot(P.a[0], P.a[1]) > CLIMB.most) { P.on = false; P.from[0] = P.a[0]; P.from[1] = P.a[1]; P.u = 0; P.own = !(C.moving && p >= st); } }
    if (!P.on) { // up: it goes on ahead to its next place, off the wall on the way
      if (C.moving && !P.own && p < st) { P.on = true; P.u = 1; P.lift = 0; P.a[0] = tx - C.dir[0] * p * L; P.a[1] = ty - C.dir[1] * p * L; continue; }
      P.u = C.moving && !P.own ? Math.max(P.u, (p - st) / (1 - st)) : Math.min(1, P.u + dt * 7); const e = ease(P.u); P.a[0] = P.from[0] + (tx - P.from[0]) * e; P.a[1] = P.from[1] + (ty - P.from[1]) * e; P.lift = Math.sin(Math.PI * P.u);
      if (P.u >= 1 && (!C.moving || P.own)) { P.on = true; P.own = false; P.lift = 0; } }
  }
  return C;
}
// how far the drawn hips stand from the wall: close, and holding still he breathes
export const climbGap = C => CLIMB.hip + (C.moving ? 0 : CLIMB.breath * Math.sin(C.t * 1.9));
// where a limb is, in the wall's frame from the drawn hips. kind: 'hand' or 'foot', i: 0 or 1 (the body's -X and +X), gap: the hips' distance from the wall. off: held this far off the wall (a hand with a gun in it)
// At the top both hands are on the edge and stay there while he pulls up over it, and a knee comes up on to it
export function climbLimb(C, kind, i, gap, out, off = 0) {
  const hand = kind === 'hand', P = C.pair[hand ? i : 1 - i], M = hand ? CLIMB.hand : CLIMB.foot, sx = i ? 1 : -1, e = C.edge;
  let x = sx * M[0] + P.a[0] * 0.6, y = M[1] + P.a[1], z = gap - (hand ? CLIMB.wrist : CLIMB.sole) - P.lift * CLIMB.lift[hand ? 0 : 1] - off;
  if (e != null) { if (hand) { if (y > e || e < 0.8) { y = e + 0.03; z = gap + 0.06 - off; } } else if (e < 0.25 && P.a[1] >= C.pair[i].a[1]) { y = Math.max(y, e - CLIMB.over); } else y = Math.min(y, e - 0.3); }
  return out.set(x, y, z);
}
// which way a knee and an elbow bend, in the wall's frame: out to the side and away from the wall (a frog on the wall, not a chair)
export const climbPole = (kind, i, out) => kind === 'hand' ? out.set(i ? 0.8 : -0.8, -0.5, -0.45) : out.set(i ? 0.95 : -0.95, 0.25, -0.35);
// a limb's place taken from the wall's frame into the frame the body is drawn in (qi: that frame's quaternion, inverted)
export const climbToBody = (C, v, qi) => v.applyQuaternion(C.q).applyQuaternion(qi);
