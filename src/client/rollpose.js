// The landing roll as it is drawn. The rule is the sim's (gravity.landRoll: Tuck held at a fast landing under gravity, GRAV.rollLand ticks of it, progress rollOf 0 to 1);
// here is only what a body does over that progress, with no renderer in it, so node --test can run it. As the parkour games draw it (Mirror's Edge, Dying Light):
// he tucks, goes once round over a shoulder the way he is travelling, and comes up on his feet. Through his own eyes nothing turns: the eye dips toward the ground and comes back.
import * as THREE from 'three';
import { rollOf, GRAV } from '../sim/index.js';
import { mirX } from './gunside.js';

// dip: how far his own eye goes down at the middle of the roll (m). low: how far the drawn body comes down, a ball on the ground (m). lean: how much of the turn's axis is the way he goes
// (0 a somersault straight over the head, more: over a shoulder). in, out: the share of the roll by which he is fully tucked, and from which he opens again.
// leave: how long the drawing takes to let go of a roll he has left (ticks)
// press: a press of Tuck counts as held for this long (ms), so a tap a quarter of a second before the ground is a roll (300: the quarter second, and the frames the key and the contact each wait for)
export const ROLLPOSE = { dip: 0.5, low: 0.42, lean: 0.35, in: 0.16, out: 0.72, press: 300, leave: 9 };
const sm = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
// how far round he is (radians): 0 at the start, one whole turn at the end, never backwards; quick through the middle and settling as the feet come under him
export const rollTurn = p => { const x = Math.min(1, Math.max(0, p)); return 2 * Math.PI * (0.55 * x + 0.45 * sm(x)); };
// how tucked he is, 0 standing to 1 a ball: 0 at both ends
export const rollTuck = p => p <= 0 || p >= 1 ? 0 : sm(p / ROLLPOSE.in) * (1 - sm((p - ROLLPOSE.out) / (1 - ROLLPOSE.out)));
// how far his own eye is below where it stands (m): 0 at both ends, ROLLPOSE.dip in the middle. Nothing else of his view changes in a roll
export const rollEye = p => p <= 0 || p >= 1 ? 0 : ROLLPOSE.dip * Math.sin(Math.PI * p) ** 2;
// how far the drawn body is below where the rules have it (m)
export const rollLow = p => ROLLPOSE.low * rollTuck(p);
// how much of the roll is still drawn once he has left it by doing something else: 1 in the roll, then smoothly to 0. He is not carried on round: what he does now takes the body over by the nearest way
export const rollLeft = (w, s) => s.roll || !s.fxRolled || w.tick < s.fxRolled.at || rollNow(w, s) < 0 || w.tick >= s.fxRolled.from + GRAV.rollLand + ROLLPOSE.leave ? 1 : 1 - sm((w.tick - s.fxRolled.at) / ROLLPOSE.leave);
const _d = new THREE.Vector3(), _a = new THREE.Vector3();
// the way he rolls: his velocity along the surface of normal n, or the way he faces when he has none. False when neither gives one
export function rollWay(vel, fwd, n, out) { out.copy(vel).addScaledVector(n, -vel.dot(n)); if (out.lengthSq() < 0.25) out.copy(fwd).addScaledVector(n, -fwd.dot(n)); if (out.lengthSq() < 1e-6) return false; out.normalize(); return true; }
// the turn itself, in the world: about the axis across his way (the head goes forward and down first), leaned toward his way so that it is one shoulder that meets the ground
export function rollQuat(p, n, way, out) { _d.copy(way).addScaledVector(n, -way.dot(n)); if (_d.lengthSq() < 1e-8) return out.identity(); _d.normalize(); _a.crossVectors(n, _d).addScaledVector(_d, ROLLPOSE.lean).normalize(); return out.setFromAxisAngle(_a, rollTurn(p)); }
// how far through a landing roll he is, 0 to 1, or -1: the rules' own count, and on a mirror, which has no such state, GRAV.rollLand ticks counted from the roll event (s.fxRoll: the tick it came)
// A roll that came by itself (s.roll.own) ends the moment he does something else: how far he was round is kept (s.fxRolled), and the drawing lets go of it from there over ROLLPOSE.leave ticks (rollLeft)
export function rollNow(w, s) { const p = rollOf(w, s), K = s.fxRolled; if (p >= 0) { if (s.roll.own) { const k = K || (s.fxRolled = { p: 0, at: 0, from: 0 }); k.p = p; k.at = w.tick; k.from = s.roll.start; } return p; }
  if (K && !s.roll && w.tick >= K.at && w.tick < K.from + GRAV.rollLand + ROLLPOSE.leave) return K.p < 0.9 && w.tick - K.at < ROLLPOSE.leave ? K.p : -1;
  const t = s.fxRoll; if (t == null || s.roll) return -1; const d = w.tick - t; return d >= 0 && d < GRAV.rollLand ? d / GRAV.rollLand : -1; }

/* The body in the roll, as others see it (render.js draws it over the run, groundpose.js, or over whatever he did before). A parkour roll: he comes down on his feet and sinks into a crouch over them, goes over one shoulder as a
   tight ball (knees at the chest, chin in, back round, hands and gun held in), and comes up out of the crouch into his run. The ball is never put at a height by a number: what of it is lowest is worked out and stands on the ground.
   turn: [share of the roll, degrees round]. w: the share over which it takes the body from what it did, and from which it gives it back. ball: the share by which he is folded into the ball and from which he unfolds. bank: how far he
   lies over to the shoulder he goes over (rad), all of it by the second number (degrees round) and until the third, gone by the fourth. bend: the trunk over the knees, landing on his feet, in the ball and coming up (rad). chin, side: the head down after it, and over to the other shoulder (rad). crouch: how high the middle of him is over his feet, landing
   and coming up (m). step: where in the run's cycle he comes up into it (one foot down under him: he pushes off it). plant: half the feet's distance apart, and how far apart along his way. foot, knee: a leg in the ball, and the way its knee points; hand, elbow: the hands in it, round the shins, and the elbows down at the ribs; gun, blade: what he holds, across him (in the chest's frame) */
export const ROLLBODY = { turn: [[0, 0], [0.2, 40], [0.74, 304], [1, 360]], w: [0.09, 0.86], ball: [0.04, 0.19, 0.76, 0.9], bank: [-1.45, 55, 180, 300], bend: [0.7, 1.2, 0.6], chin: 0.9, side: 0.8, crouch: [0.52, 0.56], step: 0.04, plant: [0.12, 0.1],
  foot: [[-0.1, -0.32, 0.17], [0.1, -0.29, 0.2]], toe: 0.35, knee: [[-0.12, 0.75, 0.66], [0.12, 0.75, 0.66]], hand: [[-0.13, 0.12, 0.3], [0.15, 0.16, 0.24]], elbow: [0.35, -1, -0.25], gun: { at: [0.17, 0.1, 0.21], to: [-0.75, 0.62, 0.1] }, blade: [1, 0.1, 0.1], sole: 0.11 };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp1 = x => x < 0 ? 0 : x > 1 ? 1 : x;
// how far round the drawn body is (rad): a smooth line through ROLLBODY.turn, never backwards
export function bodyTurn(p) { const K = ROLLBODY.turn, x = clamp1(p); let j = 0; while (j < K.length - 2 && x > K[j + 1][0]) j++; const A = K[j], B = K[j + 1], P = K[j - 1] || A, N = K[j + 2] || B, h = B[0] - A[0], t = (x - A[0]) / h, t2 = t * t, t3 = t2 * t, m0 = (B[1] - P[1]) / (B[0] - P[0]) * h, m1 = (N[1] - A[1]) / (N[0] - A[0]) * h;
  return ((2 * t3 - 3 * t2 + 1) * A[1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * B[1] + (t3 - t2) * m1) * Math.PI / 180; }
// how much of a ball he is, 0 on his feet to 1; and how much of his body the roll has, 0 to 1 (0 at both ends)
export const bodyBall = p => { const B = ROLLBODY.ball; return sm((p - B[0]) / (B[1] - B[0])) * (1 - sm((p - B[2]) / (B[3] - B[2]))); };
export const bodyWeight = p => p <= 0 || p >= 1 ? 0 : sm(p / ROLLBODY.w[0]) * (1 - sm((p - ROLLBODY.w[1]) / (1 - ROLLBODY.w[1])));
export const newRoll = () => ({ w: 0, ball: 0, bend: 0, h: 0, q: new THREE.Quaternion(), feet: [V3(), V3()], toe: [V3(), V3()], up: [V3(), V3()], poles: [V3(), V3()], neck: new THREE.Quaternion(), hands: [V3(), V3()] });
// the round parts of him, for what is lowest: [the part it is on (0 the hips, 1 the chest, 2 the head), its middle, its radius (m)]
const ROUND = [[0, [0, -0.09, -0.03], 0.15], [1, [0, 0.2, -0.05], 0.17], [1, [-0.2, 0.46, -0.03], 0.13], [1, [0.2, 0.46, -0.03], 0.13], [1, [0, 0.42, -0.08], 0.14], [1, [-0.37, 0.25, -0.04], 0.035], [1, [0.37, 0.25, -0.04], 0.035], [2, [0, 0.12, 0], 0.17]];
const FOOTED = [[-0.06, 0.05], [0.17, 0.04]], _nb = V3(), _w = V3(), _s = V3(), _qi = new THREE.Quaternion(), _qt = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _k = V3(), _an = V3(), _x = V3(1, 0, 0), _z = V3(0, 0, 1), _t = V3(), _f = V3(), _g = V3();
// one frame of it, p of the way through. q: the way he faces, upright; n: the ground's up; way: the way he rolls; solve: rig.js solveArm; hip: where the legs hang from, in the body's frame; leg: how long a thigh and a shin are.
// hd: 1, or -1 for a left-hander, who goes over his other shoulder: all of it in a mirror (gunside.js), so what is in his hand lies along the ground as it does for a right-hander, and does not stand up out of the ball
// R.q is his turn; R.h how high the middle of him is over the ground; feet, poles, in the hips' frame, hands in the chest's
export function rollBody(p, q, n, way, R, solve, hip, leg, hd = 1) {
  const B = ROLLBODY, end = p > 0.5 ? 1 : 0, b = R.ball = bodyBall(p); R.w = bodyWeight(p); _w.copy(way).addScaledVector(n, -way.dot(n)).normalize(); _s.crossVectors(n, _w);
  _a.copy(_s).addScaledVector(_w, ROLLPOSE.lean * hd).normalize(); { const d = bodyTurn(p) * 180 / Math.PI, K = B.bank; R.q.setFromAxisAngle(_w, K[0] * hd * b * sm(d / K[1]) * (1 - sm((d - K[2]) / (K[3] - K[2])))); } R.q.multiply(_qt.setFromAxisAngle(_a, bodyTurn(p))).multiply(q); _qi.copy(R.q).invert();
  R.bend = B.bend[end * 2] + (B.bend[1] - B.bend[end * 2]) * b; R.neck.setFromAxisAngle(_x, B.chin * b).multiply(_qt.setFromAxisAngle(_z, B.side * hd * b)); const c = B.crouch[end];
  for (let i = 0; i < 2; i++) { const j = hd < 0 ? 1 - i : i; _g.set(i ? 1 : -1, 0, 0).applyQuaternion(q); _d.copy(n).multiplyScalar(B.sole - c).addScaledVector(_g, B.plant[0]).addScaledVector(_w, (j ? 1 : -1) * B.plant[1] + 0.04).applyQuaternion(_qi); R.feet[i].copy(_d).lerp(mirX(_g.fromArray(B.foot[j]), hd < 0), b);
    _d.copy(_w).applyQuaternion(_qi); R.poles[i].copy(_d).lerp(mirX(_g.fromArray(B.knee[j]), hd < 0), b).normalize(); R.hands[i].fromArray(B.hand[i]); }
  // what is lowest of him stands on the ground
  let low = 0; const at = (v, r) => { low = Math.min(low, v.applyQuaternion(R.q).dot(n) - r); }; _qc.setFromAxisAngle(_x, R.bend);  for (const [k, o, r] of ROUND) { _g.fromArray(o); if (k === 2) { _g.applyQuaternion(R.neck); _g.y += 0.62; } if (k) _g.applyQuaternion(_qc); at(_g, r); }
  for (let i = 0; i < 2; i++) { solve(hip[i], R.feet[i], R.poles[i], leg, leg, _k, _an); 
    // the foot: flat on the ground, or its toes pointed a little past square to the shin
    _f.subVectors(_an, _k).normalize(); _t.copy(R.poles[i]).addScaledVector(_f, -R.poles[i].dot(_f)).normalize(); _nb.copy(n).applyQuaternion(_qi); const T = R.toe[i], U = R.up[i], cs = Math.cos(B.toe), sn = Math.sin(B.toe);
    _g.copy(_t).multiplyScalar(cs).addScaledVector(_f, sn); T.copy(_t).addScaledVector(_nb, -_t.dot(_nb)).normalize().lerp(_g, b).normalize(); _g.copy(_f).multiplyScalar(-cs).addScaledVector(_t, sn); U.copy(_nb).lerp(_g, b); U.addScaledVector(T, -U.dot(T)).normalize();
    at(_k, 0.08); for (const [o, r] of FOOTED) { _g.copy(_an).addScaledVector(U, -B.sole + r).addScaledVector(T, o); at(_g, r); } }
  R.h = -low; return R;
}
// a press of Tuck made at `at` (ms) still counts as held at `now`
export const pressCounts = (now, at) => now - at < ROLLPOSE.press;
