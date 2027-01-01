// How a firearm sits on a soldier the others see, and how a weapon changes hands. The gun is placed first and the hands are put on it: its butt in the pocket of the shoulder, its barrel along the aim (gunaim.js),
// one hand on the grip and the other under the fore end. Put away, a gun goes round the outside of the body to its place on the pack, in the hand all the way, and the next one comes the same way back.
// Metres, in the chest's own frame (X his left, Y head, Z chest). No DOM and no renderer: node --test reads it (test/gunhold.test.mjs)
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
// the two guns as the others see them, from the middle of the grip: the butt, where the second hand goes, the muzzle, the middle of the model, the mouth of the magazine's well. Barrel along +Z, top +Y
export const GUN = {
  gun: { butt: V(0, 0.092, -0.204), fore: V(0, 0.05, 0.275), muzzle: V(0, 0.1, 0.53), at: V(0, 0.096, 0.092), well: V(0, -0.04, 0.2) },
  m24: { butt: V(0, 0.032, -0.24), fore: V(0, 0.045, 0.27), muzzle: V(0, 0.07, 0.92), at: V(0, 0.08, 0.12), well: V(0, -0.02, 0.2) },
  // the handgun: held out in both hands in front of the chin. It has no butt: its `butt` is a point behind the grip, and `pocket` where that point goes instead of the shoulder's pocket; `fore`: the second hand, cupped round the front of the grip
  pistol: { butt: V(0, 0.09, -0.3), fore: V(0, -0.02, 0.065), muzzle: V(0, 0.1, 0.34), at: V(0, 0.096, 0.092), well: V(0, 0.06, 0.185), pocket: V(0.03, 0.5, 0.2) },
  shotgun: { butt: V(0, 0.09, -0.22), fore: V(0, 0.05, 0.25), muzzle: V(0, 0.1, 0.56), at: V(0, 0.096, 0.09), well: V(0, -0.02, 0.22) },
};
export const POCKET = V(0.17, 0.43, 0.165), STANCE = 0.38; // the shoulder's pocket, on the suit; how far the chest is turned side on to the gun (radians)
// where each hangs: the grip, and the turn. From the hand to there it goes by way of `by`, outside the arm: the short one muzzle down, the long one muzzle up past the shoulder
const basis = (x, z) => { z = z.clone().normalize(); x = x.clone().addScaledVector(z, -x.dot(z)).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, V().crossVectors(z, x), z)); }, turnX = a => Q().setFromAxisAngle(V(1, 0, 0), a);
export const SLUNG = {
  gun: { p: V(0.235, 0.2, -0.235), q: basis(V(0, 0, 1), V(-0.3, -0.95, 0.02)), by: V(0.43, 0.2, 0.02), byQ: turnX(1.35) },
  m24: { p: V(0.12, 0.1, -0.288), q: basis(V(0, 0, 1), V(0.17, 0.98, -0.04)), by: V(0.45, 0.24, 0), byQ: turnX(-1.35) },
  // (the handgun: on the hip under his own hand, muzzle down. That hand draws it, so it is the pose's X like the gun in the hand, not his left: gunside.js)
  pistol: { p: V(0.305, 0, -0.01), q: basis(V(0, 0, 1), V(0.05, -0.99, 0.03)), by: V(0.4, 0.12, 0.12), byQ: turnX(1.2) },
  shotgun: { p: V(0.235, 0.2, -0.235), q: basis(V(0, 0, 1), V(-0.3, -0.95, 0.02)), by: V(0.43, 0.2, 0.02), byQ: turnX(1.35) },
};
export const BELT = V(0.19, 0.03, 0.2); // where a grenade comes from
// seconds: putting one away, and taking one out
export const SWAP = { gun: { away: 0.3, out: 0.36 }, m24: { away: 0.36, out: 0.44 }, grenade: { away: 0.2, out: 0.26 }, pistol: { away: 0.2, out: 0.24 } , shotgun: { away: 0.34, out: 0.42 }};
// the sword goes to the back in the hand that draws the handgun: that one stays on the hip until the hand is free (s)
export const SHEATHE = 0.38, awayOf = (from, hand) => SWAP[from] ? SWAP[from].away : from === 'blade' && hand === 'pistol' ? SHEATHE : 0;
// from a gun on the pack to the handgun on the hip, or back: two hands, so neither goes from one place to the other
const crosses = (from, hand) => !!SLUNG[from] && !!SLUNG[hand] && (from === 'pistol') !== (hand === 'pistol');
/* the hand that carries the guns, through a change. S: { hand, from, t } kept by the caller, hand the weapon the rules have in it now. Into out: kind, the one drawn on its way or in the hand; w: how far it is
   toward its place (0 in the hand, 1 there); on: how far the hand is on it; reach: with two guns, how far the empty hand is from the one just put away to the next */
export function swapStep(S, hand, now, out) {
  if (S.hand !== hand) { if (S.hand === undefined) S.t = -1e9; else { S.from = S.hand; S.t = now; } S.hand = hand; }
  const from = SWAP[S.from], to = SWAP[hand], e = (now - S.t) / 1000, a = awayOf(S.from, hand), two = crosses(S.from, hand); out.kind = null; out.w = 0; out.on = 0; out.reach = 1; out.from = null;
  if (e < a) { if (!from) return out; const u = e / a; out.kind = S.from; out.w = smooth(u / 0.72); out.on = to && !two ? 1 : 1 - smooth((u - 0.72) / 0.28); return out; }
  if (!to) return out;
  const u = (e - a) / to.out; out.kind = hand; if (u >= 1) { out.on = 1; return out; }
  out.w = 1 - smooth((u - 0.3) / 0.7); out.on = from && !two ? 1 : smooth(u / 0.3); if (from && !two) { out.from = S.from; out.reach = smooth(u / 0.3); } return out;
}
const _q = Q(), _q2 = Q(), _p = V(), _d = V(), _x = V(1, 0, 0), UPRIGHT = 1.25;
// the gun at the shoulder. rel: the aim's turn in the chest's frame. up: how far the barrel is lifted out of the way of something in front (0 to 1). Into p, the grip, and q
export function shouldered(kind, rel, up, p, q) {
  q.copy(rel); if (up > 0) q.multiply(_q.setFromAxisAngle(_x, -UPRIGHT * up));
  _d.set(0, 0, 1).applyQuaternion(rel); p.copy(GUN[kind].pocket || POCKET); p.z += 0.42 * clamp(0.35 - _d.z, 0, 1); p.x += 0.1 * clamp(0.35 - _d.z, 0, 1) + 0.11 * up; p.y -= 0.05 * up; // (aimed far round or behind, it comes out of the shoulder rather than through the chest; lifted, it stands clear of the helmet)
  return p.sub(_p.copy(GUN[kind].butt).applyQuaternion(q));
}
// from there toward its place on the pack, w of the way
export function toSling(kind, w, p, q) {
  if (w <= 0) return; const S = SLUNG[kind], a = (1 - w) * (1 - w), b = 2 * w * (1 - w), c = w * w; p.multiplyScalar(a).addScaledVector(S.by, b).addScaledVector(S.p, c);
  _q.copy(q).slerp(S.byQ, w); _q2.copy(S.byQ).slerp(S.q, w); q.copy(_q).slerp(_q2, w);
}
// how far a barrel must come up: free, the metres from the butt to what is in front of it along the aim; len, from the butt to the muzzle
export const liftFor = (free, len) => clamp((len + 0.06 - free) / (len * 0.45), 0, 1);
// how far along a line (from, dir: unit, up to len) a body stands in the way: its middle, its up, and how round it is. Infinity when it does not
export function bodyInWay(from, dir, len, at, up, r = 0.27) {
  for (let i = 1; i <= 8; i++) { const t = len * i / 8; _p.copy(from).addScaledVector(dir, t).sub(at); const h = clamp(_p.dot(up), -0.85, 0.7); if (_p.addScaledVector(up, -h).lengthSq() < r * r) return t - len / 16; } return Infinity;
}
