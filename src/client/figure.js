// The figure: the one body under every outfit, and how it bends. Its bones are worked out from the joints the battle already poses (rig.js, render.js poseHands), so there is one set of movements
// whatever is worn. A point of the body is tied to its bones once, in the bind pose (arms out and down, legs a little apart: bindJoints), by tools/figure-make.mjs, which imports this file for the same numbers.
// Three things keep the joints closed and thick: a bone at half the angle in every bend (HALF), so a knee folded to the chest does not go flat; a twist that is spread along the upper arm, the thigh and the
// forearm instead of wrung at one ring; and a shoulder that goes a little way with the hand (shoulderAt), as a collarbone does. Metres, in the body's own frame (X its left, Y head, Z chest). No DOM and no WebGL here
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), { sin, cos, max, min, abs, PI } = Math, clamp = (x, a, b) => max(a, min(b, x));

export const FIG = { hip: V(0.1, -0.06, 0), shoulder: V(0.213, 0.478, -0.005), neck: V(0, 0.55, -0.01), head: V(0, 0.62, 0), upper: 0.31, fore: 0.3, thigh: 0.42, shin: 0.42, knuckle: 0.092, finger: 0.04, thumb: 0.03, thumbOut: 0.026, collar: 0.075,
  armDown: V(0.64, -0.768, 0).normalize(), legDown: V(0.075, -1, 0).normalize() };
// where the sword lies in its scabbard, on the back with the handle over the right shoulder, in the chest's frame: the middle of its handle, the way it points, and the way its width lies
export const SHEATH = (() => { const d = V(0.2, -0.95, -0.12).normalize(), w = V(1, 0, 0); w.addScaledVector(d, -w.dot(d)).normalize(); return { at: V(-0.21, 0.66, -0.235), d, w }; })();
const side3 = (v, s) => V(s ? v.x : -v.x, v.y, v.z);
export const HIPJ = [side3(FIG.hip, 0), side3(FIG.hip, 1)], SHOULDERJ = [side3(FIG.shoulder, 0), side3(FIG.shoulder, 1)];
// the bones, by name. L is side 0 (-X, the soldier's own right), R side 1, as everywhere in render.js
const ARMB = ['shoulder', 'upperA', 'upperB', 'elbow', 'foreA', 'foreB', 'hand', 'fingA', 'fingB', 'thumb'], LEGB = ['hip', 'thighA', 'thighB', 'knee', 'shin', 'foot'];
export const BONES = ['pelvis', 'spine', 'chest', 'neck', 'head', ...[0, 1].flatMap(s => ARMB.map(b => b + s)), ...[0, 1].flatMap(s => LEGB.map(b => b + s))], BONE = Object.fromEntries(BONES.map((b, i) => [b, i]));
const ARM0 = [BONE.shoulder0, BONE.shoulder1], LEG0 = [BONE.hip0, BONE.hip1];

// what a pose is made of: the root, the turns of the hips, the chest and the head in the room, and the joints, each leg's in the hips' frame and each arm's in the chest's.
// kp, ep: the way a knee and an elbow bend; toe: the way the foot points and its sole's up; hy, ht: the hand's own two lines, wrist to knuckles and across it to the thumb; curl: 0 an open hand, 1 a fist
export const newJoints = () => ({ p: V(), s: 1, qH: Q(), qU: Q(), qN: Q(), kn: [V(), V()], an: [V(), V()], kp: [V(0, 0, 1), V(0, 0, 1)], toe: [V(0, 0, 1), V(0, 0, 1)], up: [V(0, 1, 0), V(0, 1, 0)],
  sh: [V(), V()], el: [V(), V()], hd: [V(), V()], ep: [V(0, 0, -1), V(0, 0, -1)], hy: [V(), V()], ht: [V(0, 0, 1), V(0, 0, 1)], curl: [0, 0] });
export function bindJoints(J = newJoints()) {
  for (let s = 0; s < 2; s++) { const a = side3(FIG.armDown, s), l = side3(FIG.legDown, s);
    J.kn[s].copy(HIPJ[s]).addScaledVector(l, FIG.thigh); J.an[s].copy(HIPJ[s]).addScaledVector(l, FIG.thigh + FIG.shin); J.kp[s].set(0, 0, 1); J.toe[s].set(0, 0, 1); J.up[s].set(0, 1, 0);
    J.sh[s].copy(SHOULDERJ[s]); J.el[s].copy(J.sh[s]).addScaledVector(a, FIG.upper); J.hd[s].copy(J.el[s]).addScaledVector(a, FIG.fore); J.ep[s].set(0, 0, -1); J.hy[s].copy(a); J.ht[s].set(0, 0, 1); J.curl[s] = 0; }
  return J;
}
// where the shoulder is for a hand that wants to be at T: past half an arm's length it goes after it, up to FIG.collar
const _sd = V();
export function shoulderAt(s, T, out) { out.copy(SHOULDERJ[s]); _sd.subVectors(T, out); const d = _sd.length(), k = clamp((d - 0.4) / 0.27, 0, 1) * FIG.collar; if (d > 1e-3) { _sd.multiplyScalar(k / d); _sd.y *= _sd.y > 0 ? 0.9 : 0.4; _sd.x *= (s ? _sd.x < 0 : _sd.x > 0) ? 0.7 : 0.4; out.add(_sd); } return out; }
/* a hand on something: how it sits round a grip that lies along g (toward the thumb: a sword's point, a gun's top), on a forearm that comes along f. The fist takes the grip square across the palm if the wrist
   allows it, and slanted when it does not, so a blade held out in line with the arm is not a broken wrist. pole: which way the knuckles go when the two are in one line */
const _gp = V();
export function holdGrip(g, f, pole, hy, ht) { const c = clamp(g.dot(f), -1, 1), a = Math.acos(c), b = clamp(a, 0.95, 2.15); _gp.copy(f).addScaledVector(g, -c); if (_gp.lengthSq() < 0.01) _gp.copy(pole).addScaledVector(g, -pole.dot(g)); _gp.normalize();
  hy.copy(g).multiplyScalar(cos(b)).addScaledVector(_gp, sin(b)).normalize(); ht.copy(g).addScaledVector(hy, -g.dot(hy)).normalize(); }

const _X = V(), _Y = V(), _Z = V(), _m = new THREE.Matrix4(), _D = V(), _u = V(), _f = V(), _h = V(), _t = V(), _p = V(), _r = V();
const frameQ = (x, y, out) => { _Y.copy(y).normalize(); _X.copy(x).addScaledVector(_Y, -x.dot(_Y)).normalize(); _Z.crossVectors(_X, _Y); return out.setFromRotationMatrix(_m.makeBasis(_X, _Y, _Z)); };
// the turns of one figure's bones from the bind pose, each in the frame of the hips or the chest it hangs from, and where each one's own place in the body goes: q and p by bone
const N = BONES.length, q = Array.from({ length: N }, Q), p = Array.from({ length: N }, () => V()), I = Q(), _q = Q(), _q2 = Q();
const QB = Array.from({ length: N }, Q), PB = Array.from({ length: N }, () => V()), Zq = V(0, 0, 1), TH = [V(), V()];
function limb(b0, A, B, C, pole, swing0, at) { // A to B to C bending toward pole: the half bone at A, A's swing and its whole turn, the half bone at B, and B's
  _D.subVectors(C, A).normalize(); _p.copy(pole).addScaledVector(_D, -pole.dot(_D)); if (_p.lengthSq() < 1e-6) _p.set(0, 0, 1).addScaledVector(_D, -_D.z); _h.crossVectors(_p, _D).normalize(); _u.subVectors(B, A).normalize(); _f.subVectors(C, B).normalize();
  q[b0 + 1].setFromUnitVectors(swing0, _u); q[b0].copy(I).slerp(q[b0 + 1], 0.5); frameQ(_h, _u, q[b0 + 2]); frameQ(_h, _t.addVectors(_u, _f), q[b0 + 3]); frameQ(_h, _f, q[b0 + 4]);
  p[b0].copy(A); p[b0 + 1].copy(A); p[b0 + 2].copy(A); p[b0 + 3].copy(B); p[b0 + 4].copy(B);
}
let bound = false; const armD = [side3(FIG.armDown, 0), side3(FIG.armDown, 1)], legD = [side3(FIG.legDown, 0), side3(FIG.legDown, 1)], PIV = [0, 1].map(s => { const w = SHOULDERJ[s].clone().addScaledVector(armD[s], FIG.upper + FIG.fore), n = V(s ? -armD[s].y : armD[s].y, s ? armD[s].x : -armD[s].x, 0).multiplyScalar(-1); return { w, n, fingA: w.clone().addScaledVector(armD[s], FIG.knuckle), fingB: w.clone().addScaledVector(armD[s], FIG.knuckle + FIG.finger), thumb: w.clone().addScaledVector(armD[s], FIG.thumb).addScaledVector(Zq, FIG.thumbOut) }; });
export const HANDBIND = PIV; // (w: the wrist, n: the way the palm faces, and the fingers' pivots, in the bind pose)
// the handle a closed hand holds, from its wrist, along its own lines: knuckles, thumb, palm
export const GRIPAT = { y: 0.078, n: 0.03 };
function local(J) { // every bone's frame, in its own root's
  for (let s = 0; s < 2; s++) { const a = ARM0[s], l = LEG0[s];
    limb(l, HIPJ[s], J.kn[s], J.an[s], J.kp[s], legD[s]); _X.crossVectors(J.up[s], J.toe[s]); frameQ(_t.copy(_X), J.up[s], q[l + 5]); p[l + 5].copy(J.an[s]);
    limb(a, J.sh[s], J.el[s], J.hd[s], J.ep[s], armD[s]); frameQ(J.ht[s], J.hy[s], q[a + 6]); p[a + 6].copy(J.hd[s]); TH[s].copy(_f); }
}
function bind() { bound = true; local(bindJoints()); for (let i = 0; i < N; i++) { QB[i].copy(q[i]).invert(); PB[i].copy(p[i]); } for (let s = 0; s < 2; s++) { const a = ARM0[s], l = LEG0[s]; PB[a + 5].copy(PB[a + 4]); for (const k of [0, 1]) { QB[a + k].identity(); QB[l + k].identity(); } } PB[BONE.neck].copy(FIG.neck); PB[BONE.head].copy(FIG.head); }
const _axis = V();
/* the bones of a figure posed as J, as the texture the shader reads them from holds them: three lines of four numbers a bone (the turn and the place), from out[at] */
export function figureBones(J, out, at) {
  if (!bound) bind(); local(J);
  for (let s = 0; s < 2; s++) { const a = ARM0[s], l = LEG0[s], P = PIV[s];
    for (let k = 2; k < 6; k++) q[l + k].multiply(QB[l + k]); for (let k = 2; k < 5; k++) q[a + k].multiply(QB[a + k]); q[a + 6].multiply(QB[a + 6]);
    // the forearm's far half turns with the hand, the near half with the elbow
    _f.copy(TH[s]); _t.copy(Zq).applyQuaternion(q[a + 4]); _r.copy(J.ht[s]).addScaledVector(_f, -J.ht[s].dot(_f)); let w = 0; if (_r.lengthSq() > 0.02) { _r.normalize(); w = Math.atan2(_X.crossVectors(_t, _r).dot(_f), _t.dot(_r)); } q[a + 5].setFromAxisAngle(_f, clamp(w, -2, 2)).multiply(q[a + 4]); p[a + 5].copy(p[a + 4]); 
    // the fingers shut toward the palm in two bends, the thumb over them
    const c = J.curl[s], g = s ? -1 : 1; q[a + 7].copy(q[a + 6]).multiply(_q.setFromAxisAngle(Zq, g * c * 1.35)); q[a + 8].copy(q[a + 7]).multiply(_q.setFromAxisAngle(Zq, g * (0.12 + c * 1.7))); q[a + 9].copy(q[a + 6]).multiply(_q.setFromAxisAngle(_axis.copy(armD[s]), -g * (0.25 + c * 0.95))).multiply(_q2.setFromAxisAngle(Zq, g * c * 0.35));
    p[a + 7].subVectors(P.fingA, P.w).applyQuaternion(q[a + 6]).add(p[a + 6]); p[a + 8].subVectors(P.fingB, P.fingA).applyQuaternion(q[a + 7]).add(p[a + 7]); p[a + 9].subVectors(P.thumb, P.w).applyQuaternion(q[a + 6]).add(p[a + 6]);
    PB[a + 7].copy(P.fingA); PB[a + 8].copy(P.fingB); PB[a + 9].copy(P.thumb); }
  const put = (i, turn, place) => { // x goes to turn * (x - PB) * s + place
    const x = turn.x, y = turn.y, z = turn.z, w = turn.w, s = J.s, b = PB[i], o = at + i * 12; const m0 = (1 - 2 * (y * y + z * z)) * s, m1 = 2 * (x * y - z * w) * s, m2 = 2 * (x * z + y * w) * s, m4 = 2 * (x * y + z * w) * s, m5 = (1 - 2 * (x * x + z * z)) * s, m6 = 2 * (y * z - x * w) * s, m8 = 2 * (x * z - y * w) * s, m9 = 2 * (y * z + x * w) * s, m10 = (1 - 2 * (x * x + y * y)) * s;
    out[o] = m0; out[o + 1] = m1; out[o + 2] = m2; out[o + 3] = place.x - (m0 * b.x + m1 * b.y + m2 * b.z); out[o + 4] = m4; out[o + 5] = m5; out[o + 6] = m6; out[o + 7] = place.y - (m4 * b.x + m5 * b.y + m6 * b.z); out[o + 8] = m8; out[o + 9] = m9; out[o + 10] = m10; out[o + 11] = place.z - (m8 * b.x + m9 * b.y + m10 * b.z); };
  put(0, J.qH, J.p); put(1, _q.copy(J.qH).slerp(J.qU, 0.5), J.p); put(2, J.qU, J.p);
  put(3, _q.copy(J.qU).slerp(J.qN, 0.5), _t.copy(FIG.neck).multiplyScalar(J.s).applyQuaternion(J.qU).add(J.p)); put(4, J.qN, _t.copy(FIG.head).multiplyScalar(J.s).applyQuaternion(J.qU).add(J.p));
  for (let s = 0; s < 2; s++) { for (let k = 0; k < 6; k++) { const i = LEG0[s] + k; put(i, _q.multiplyQuaternions(J.qH, q[i]), _t.copy(p[i]).multiplyScalar(J.s).applyQuaternion(J.qH).add(J.p)); } for (let k = 0; k < 10; k++) { const i = ARM0[s] + k; put(i, _q.multiplyQuaternions(J.qU, q[i]), _t.copy(p[i]).multiplyScalar(J.s).applyQuaternion(J.qU).add(J.p)); } }
}
// an empty hand: straight on from the forearm, its thumb where an arm bent that way has it. on: flat against something that lies along `into` instead
export function restHand(J, s, into = null) { _D.subVectors(J.hd[s], J.sh[s]).normalize(); _p.copy(J.ep[s]).addScaledVector(_D, -J.ep[s].dot(_D)).normalize(); _h.crossVectors(_p, _D); _f.subVectors(J.hd[s], J.el[s]).normalize();
  if (into) { J.hy[s].copy(_f).addScaledVector(into, -_f.dot(into) * 0.85); if (J.hy[s].lengthSq() < 0.02) J.hy[s].set(0, 1, 0).addScaledVector(into, -into.y); J.hy[s].normalize(); J.ht[s].crossVectors(J.hy[s], into).multiplyScalar(s ? -1 : 1).normalize(); return; }
  J.hy[s].copy(_f); J.ht[s].crossVectors(_h, _f).normalize(); }
// a foot in the air: its toes pointed `a` past square to the shin; or flat on a floor whose up is n
export function restFoot(J, s, a, n = null) { _D.subVectors(J.an[s], HIPJ[s]).normalize(); _p.copy(J.kp[s]).addScaledVector(_D, -J.kp[s].dot(_D)).normalize(); _h.crossVectors(_p, _D); _f.subVectors(J.an[s], J.kn[s]).normalize(); _t.crossVectors(_f, _h).normalize();
  if (n) { J.up[s].copy(n); J.toe[s].copy(_t).addScaledVector(n, -_t.dot(n)); if (J.toe[s].lengthSq() < 0.05) J.toe[s].copy(_f).negate().addScaledVector(n, _f.dot(n)); J.toe[s].normalize(); return; }
  J.toe[s].copy(_t).multiplyScalar(cos(a)).addScaledVector(_f, sin(a)); J.up[s].copy(_f).multiplyScalar(-cos(a)).addScaledVector(_t, sin(a)); }
// the middle of the handle in a closed hand of J, in the chest's frame
export const gripAt = (J, s, out) => { _X.crossVectors(J.ht[s], J.hy[s]).multiplyScalar(s ? -1 : 1); return out.copy(J.hd[s]).addScaledVector(J.hy[s], GRIPAT.y).addScaledVector(_X, GRIPAT.n); };
