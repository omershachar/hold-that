// Up an edge and over it (src/sim/ledge.js, s.ledge): what the body does while the rules carry him up. No renderer in it, so node --test can run it.
// The rules know him as a ball that goes round the edge an arm's length out. A person goes up close: the hips come in to the wall, the free hand (both, with nothing in them) is put on the edge and stays on that place while he goes over it,
// the chest folds over the hand, one knee comes up and its foot is set on the top, and the other leg pushes off the wall and trails. All of it is read off where the rules have him, not off a clock, so it is as quick as he is.
//   lengths in m, angles in rad. x: how far in over the top from the edge (outside it is less than nothing); y: how high over the top. flowpose.js asks for all of it, as one of its moves
import * as THREE from 'three';

// by the height y the rules have him at: [y, how far in the hips are drawn, how far lower than the rules have them, how far he folds over]. in: the share of the climb in which he comes in to the wall.
// vault: a low edge (up to low[0] m) is a step over one hand, higher and less folded; from low[1] it is all a pull and a push
// hand: where a wrist is on the edge: to its side, in from the edge, up. arm: how far from the shoulder it holds. time: the reach for it (s). ahead: so long before he is at it (s) the hand sets out, and ready: this much of the way there before the climb begins. neck: the shoulders over the hips, and to the side
// foot: where the ankle of the leading foot is set on the top: in, up, to its side; from, to: the hips' height as it leaves and as it is there. hang: a leg's length under him; wall: the ankle of a foot on the wall
export const LEDGE = {
  path: [[-1.2, -0.46, 0, 0.1], [-0.6, -0.46, 0.04, 0.2], [0, -0.44, 0.14, 0.6], [0.35, -0.34, 0.24, 0.95], [0.65, -0.16, 0.3, 1.0], [0.9, 0.02, 0.16, 0.6], [1.07, 0.12, 0.05, 0.3]],
  in: 0.55, low: [0.8, 1.5], vault: { dip: 0.55, fold: 0.65 }, hand: [0.24, 0.09, 0.1], arm: 0.62, time: 0.2, ahead: 0.26, ready: 0.55, neck: [0.47, 0.2], body: 0.42,
  foot: [0.24, 0.11, 0.1], from: -0.62, to: 0.12, hang: 0.74, wall: -0.12, gun: [0.24, 0.32, 0.22], sword: [0.44, 0.36, 0.06], blade: [0.5, 0.86, 0.02] };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const UP = V(0, 1, 0), _s = V(), _a = V();
const along = (K, x, c) => { let j = 0; while (j < K.length - 2 && x > K[j + 1][0]) j++; const A = K[j], B = K[j + 1]; return A[c] + (B[c] - A[c]) * sm((x - A[0]) / (B[0] - A[0])); };
export const newLedgePose = () => ({ at: V(), n: V(1, 0, 0), side: V(), x: 0, y: 0, w: 0, t: 0, fold: 0, vault: 0, shift: V(), from: V(), rel: [V(), V()], has: false, hold: [0, 0], lead: 0, hips: V(), arms: 0, off: [false, false], far: [9, 9], set: false });
// an edge he runs or jumps at: the hand is on its way before the rules have him on it. k: how far on its way
export const newReach = () => ({ k: 0, at: V(), n: V(1, 0, 0), side: V() });
export function stepReach(P, on, dt) { if (on) P.side.crossVectors(UP, _a.copy(P.n).negate()); P.k = on ? Math.min(LEDGE.ready, P.k + dt * 4.5) : P.k * Math.exp(-dt * 9); if (P.k < 0.01) P.k = 0; return P.k; }

/* one frame. e: s.ledge; pos: where the rules have him; fresh: it begins (another edge, with no frame between the two, is a new one too); hands: where his two hands were drawn last, in the room, or null; lead: which foot is set on the top */
export function stepLedge(E, e, pos, fresh, hands, lead, dt, reached = false) {
  const L = LEDGE; if (E.at.distanceToSquared(e.at) > 0.01 || E.n.dot(e.n) < 0.9) fresh = true; E.at.copy(e.at); E.n.copy(e.n); E.side.crossVectors(UP, _a.copy(e.n).negate()); // (the side of the body's +X as he faces the wall)
  if (fresh) { E.t = 0; E.set = reached; E.from.copy(E.shift); E.lead = lead; E.has = !!hands; E.hold[0] = E.hold[1] = 0; E.off[0] = E.off[1] = false; E.far[0] = E.far[1] = 9; if (hands) for (let i = 0; i < 2; i++) E.rel[i].subVectors(hands[i], pos); }
  E.t += dt; _a.subVectors(pos, e.at); E.x = -_a.dot(e.n); E.y = _a.y; E.vault = 1 - sm((e.h - L.low[0]) / (L.low[1] - L.low[0])); E.w = sm(E.t / (L.in * e.T));
  const x = along(L.path, E.y, 1), dip = along(L.path, E.y, 2) * (1 - (1 - L.vault.dip) * E.vault); E.fold = along(L.path, E.y, 3) * (1 - (1 - L.vault.fold) * E.vault) * E.w;
  _a.copy(e.n).multiplyScalar(-clamp(x - E.x, -0.3, 1.5)); _a.y -= dip; E.shift.lerpVectors(E.from, _a, E.w); E.arms += (1 - E.arms) * (1 - Math.exp(-dt * 16)); return E;
}
// over: what is left of it goes, and he is where the rules have him again
export function restLedge(E, dt) { E.shift.multiplyScalar(Math.exp(-dt * 9)); E.arms *= Math.exp(-dt * 9); if (E.shift.lengthSq() < 1e-6) E.shift.set(0, 0, 0); if (E.arms < 0.01) E.arms = 0; E.hold[0] *= Math.exp(-dt * 14); E.hold[1] *= Math.exp(-dt * 14); return E.arms > 0 || E.shift.lengthSq() > 0; }
// the way his head points: over the edge, and a little to the hand that carries him in a vault
export const ledgeUp = (E, out) => { const a = E.fold * LEDGE.body; return out.copy(UP).multiplyScalar(Math.cos(a)).addScaledVector(E.n, -Math.sin(a)).addScaledVector(E.side, (E.lead ? -1 : 1) * 0.22 * E.vault * E.w * sm((E.y + 0.4) / 0.6) * sm((1.07 - E.y) / 0.4)).normalize(); };
export const ledgeBend = E => E.fold * (1 - LEDGE.body);
// a gun goes up across him, off the wall: how much of that there is, and where its grip is in the chest's frame (the gun's arm on +X)
export const ledgeGun = (E, out) => { out.fromArray(LEDGE.gun); return E.arms; };

// a sword goes up and out to its side, off the wall, from the moment he reaches for the edge: where the hand is and the way the blade points, in the chest's frame. sx: the side it is on
export const ledgeSword = (sx, hand, way) => { if (hand) { hand.fromArray(LEDGE.sword); hand.x *= sx; } if (way) { way.fromArray(LEDGE.blade).normalize(); way.x *= sx; } };
// is a hand on an edge, or on its way to one? It is placed in the room then, and does not trail the body as an empty hand does
export const onEdge = A => !!(A.flow && A.flow.mode === 'ledge') || !!(A.reach && A.reach.k > 0);
export const ledgeArms = A => Math.min(1, Math.max(A.flow ? A.flow.E.arms : 0, A.reach ? A.reach.k * 1.6 : 0));

/* the ankle of foot i, from the drawn hips (E.hips, in the room), in the room, and the way its knee bends */
export function ledgeFoot(E, i, out, pole) {
  const L = LEDGE; _a.subVectors(E.hips, E.at); const x = -_a.dot(E.n), y = _a.y, sx = i ? 1 : -1; let fx, fy, side = sx * L.foot[2], flat = 0;
  if (i === E.lead) { // the knee comes up before him, close to the wall, the foot goes over the edge and is set down on the top
    const v = sm((y - L.from) / (L.to - L.from)), a = (1 - v) * (1 - v), b = 2 * v * (1 - v), c = v * v; fx = Math.min(x + 0.02, L.wall) * a - 0.3 * b + L.foot[0] * c; fy = (y - L.hang) * a + 0.36 * b + L.foot[1] * c; flat = sm((v - 0.6) / 0.4); const over = sm((v - 0.55) / 0.35); pole.copy(E.n).multiplyScalar(0.3 - 0.9 * over).addScaledVector(UP, 1).addScaledVector(E.side, sx * (0.6 - 0.35 * over)); } // (the knee goes up between him and the wall, and forward only once it is over the edge)
  else { // the other is on the wall and pushes, then hangs long behind him, and comes up over the edge last
    const u = sm((y - 0.62) / 0.4); fx = Math.min(x - 0.1 - 0.16 * sm((y + 0.3) / 0.6), L.wall); fy = y - L.hang + 0.1 * (1 - sm((y + 0.5) / 0.5)); fx += (x + 0.26 - fx) * sm(u * 1.4 - 0.4); fy += (Math.max(fy, L.foot[1] + 0.16 * Math.sin(Math.PI * u)) - fy) * sm(u * 2.2); pole.copy(E.n).multiplyScalar(-1).addScaledVector(UP, 0.1).addScaledVector(E.side, sx * 0.25); }
  out.copy(E.n).multiplyScalar(-(fx - x)).addScaledVector(UP, fy - y).addScaledVector(E.side, side); pole.normalize(); return flat;
}
// where the wrist of hand i is on the edge, in the room
export function ledgeHand(E, i, out) {
  const H = LEDGE.hand, sx = i ? 1 : -1; return out.copy(E.at).addScaledVector(E.n, -H[1]).addScaledVector(UP, H[2]).addScaledVector(E.side, sx * H[0]);
}
// where shoulder i is over the edge, in the room: hips: where the body is drawn, or would be (his own eyes do not come in to the wall, but his arm is as long there)
export function ledgeShoulder(E, i, hips, out) { const N = LEDGE.neck; return out.copy(hips).addScaledVector(UP, N[0] * Math.cos(E.fold)).addScaledVector(E.n, -N[0] * Math.sin(E.fold)).addScaledVector(E.side, (i ? 1 : -1) * N[1]); }
// one frame of what hand i does: 0 (its own) to 1 (on the edge). shoulder: where that shoulder is, in the room. A hand already on its way does not start again from rest. It lets go when the shoulder has gone too far past, not while it is still coming nearer (up a low edge it was let go before it was there, or not, by which tick a frame fell on)
export function ledgeHold(E, i, shoulder, dt) { ledgeHand(E, i, _s); const d = _s.distanceTo(shoulder); if (E.y > 0.3 && d > LEDGE.arm && d > E.far[i]) E.off[i] = true; E.far[i] = d; if (E.off[i]) E.hold[i] *= Math.exp(-dt * 14); else { const u = clamp(E.t / LEDGE.time, 0, 1); E.hold[i] = sm(u) + (E.set ? u * (1 - u) ** 2 : 0); } return E.hold[i]; }
