// Sitting (src/sim/seat.js): how the body sits, and how it gets there. No renderer: a test can pose it.
//   the body's frame: X to his side, Y to his head, Z to his chest, from the middle of the body (rig.js HIP, render.js SHOULDER)
import * as THREE from 'three';

// foot: how far to its side, under his middle and ahead a sole's ankle is (the floor is 0.72 under his middle on a couch), one a little further out than the other. hand: an empty one on its thigh, and grip, blade: where a hand with the sword in it lies and which way the blade points, its tip down by his feet.
// back: how far he leans back from the hips (rad). ease: how fast the pose comes and goes (1/s). glide: seconds from where he stood to the seat, and back. level: the pitch his view comes to (rad)
export const SEATED = { foot: [[-0.15, -0.61, 0.43], [0.17, -0.61, 0.36]], knee: 0.1, hand: [0.17, 0.05, 0.33], grip: [0.2, 0.09, 0.27], blade: [-0.16, -0.6, 0.78], elbow: [0.5, -0.6, -0.6], back: -0.14, ease: 9, glide: 0.4, level: -0.08 };
const _a = new THREE.Vector3();
// how much of the pose there is, a frame on: k as it was, on: he sits
export const seatEase = (k, on, dt) => { const n = k + ((on ? 1 : 0) - k) * (1 - Math.exp(-dt * SEATED.ease)); return !on && n < 0.01 ? 0 : n; };
// the legs, written over what rig.js posed: r is its legs (feet, vel, poles, stride)
export function seatLegs(k, r) { for (let i = 0; i < 2; i++) { r.feet[i].lerp(_a.fromArray(SEATED.foot[i]), k); r.vel[i].multiplyScalar(1 - k); r.poles[i].lerp(_a.set((i ? 1 : -1) * SEATED.knee, 0.75, 0.66), k); } r.stride *= 1 - k; }
// where hand i is, which way its elbow bends, and which way the sword in it points
export function seatHand(i, held, out) { out.fromArray(held ? SEATED.grip : SEATED.hand); out.x *= i ? 1 : -1; return out; }
export const seatElbow = (i, out) => { out.fromArray(SEATED.elbow); out.x *= i ? 1 : -1; return out; };
export const seatBlade = (i, out) => { out.fromArray(SEATED.blade); out.x *= i ? 1 : -1; return out.normalize(); };
/* the way to the seat and up from it: the rules put him there in a tick, and he is drawn on his way for SEATED.glide seconds. s: the soldier, whose place (s.rpos) and turn (s.rturn) for this frame are written over; dt: seconds since the last frame; moves: false, he is simply there */
export function seatGlide(s, dt, moves) {
  seatGo(s, moves); const at = s.sits ?? null, G = s.glide; if (!G) return;
  G.t += dt; const u = Math.min(1, G.t / SEATED.glide); if (u < 1) { const k = u * u * (3 - 2 * u); s.rpos.lerpVectors(G.from, at == null ? G.to.copy(s.rpos) : s.pos, k); if (at != null) s.rpos.y += 0.12 * Math.sin(Math.PI * u); if (s.rturn) { if (at != null) s.rturn.copy(s.q); s.rturn.slerp(G.q, 1 - k); } }
  else if (at != null) { s.rpos.copy(s.pos); if (s.rturn) s.rturn.copy(s.q); }
  G.last.copy(s.rpos); G.lastQ.copy(s.rturn || s.q); if (at == null && u >= 1) s.glide = null;
}
// told right after the tick that sat him down or got him up, while where he was a tick before is still known (s.ppos, s.pturn): a slow display has two ticks in a frame, and the second would have him there already
export function seatGo(s, moves) {
  const at = s.sits ?? null, old = s.glide; if ((old ? old.at : null) === at) return; const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), G = old || (s.glide = { at: null, t: 9, from: V(), to: V(), last: V(), q: Q(), lastQ: Q() }), mid = old && old.t < SEATED.glide;
  G.at = at; G.from.copy(mid ? G.last : s.ppos || s.pos); G.q.copy(mid ? G.lastQ : s.pturn || s.q); G.t = moves && G.from.distanceToSquared(s.pos) < 9 ? 0 : 9;
}
// the turn of a player's own view as he sits down: from the way he looked to the way the seat faces, in the same time. V: kept by the page ({ left, pitch }), returns the yaw to turn this frame (rad)
export function seatTurn(V, dt) { if (!V || !(V.t > 0)) return 0; const was = V.t; V.t = Math.max(0, V.t - dt); const at = t => { const u = 1 - t / SEATED.glide; return u * u * (3 - 2 * u); }; return V.turn * (at(V.t) - at(was)); }
export const yawTo = (from, to) => { let d = (to - from) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI; return d; };
