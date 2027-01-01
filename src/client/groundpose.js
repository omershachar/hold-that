// On his feet where there is gravity (the City): how the regular soldier stands, walks, runs, jumps and comes down, as a person does it. The stride is driven by the ground covered, never by
// the clock: a foot that is down stays on its place while the body goes over it, the rear leg goes out behind and pushes, the front knee drives up. The arms swing against the legs with
// the elbows bent, the trunk leans into the run, and a weapon is carried low until he uses it. In the air the knees tuck on the way up and the legs reach down for the ground on the way
// down, the trunk upright. No renderer: a test can pose it.
//   the body's frame: X to his side, Y to his head, Z to his chest. Every place a limb is given is in it, from the middle of the body (rig.js HIP, render.js SHOULDER)
import { onHilt } from './gunside.js';
import * as THREE from 'three';
import { weightTrunk, weightHand } from './weightgait.js';

// fast: past this speed (m/s) he runs, and the way of two steps grows this much more a m/s: long bounds with both feet off the ground between them, under three steps a second at the street's speed.
// swing: the foot's way through the air at a run, [share of the swing, ahead of the hips in reaches, height in m]: it trails out long behind, the heel folds up close under the seat as the knee comes through, the knee is high as the other foot pushes off, and
// while that one folds the shin swings out ahead: long in front before it is put down. (The shin never hangs under a high knee while the other lies flat behind: that is kneeling in the air.) bob: the hips rise this far in flight and sink this far at each landing (m)
// off: at a run the foot is put down this share of its reach nearer the hips and leaves that much further behind. rise: how far the hips come up from rig.js's stance, standing and more at a run (m)
// cycle: the way of two steps is base + per * speed, at most longest (m); reach: how far ahead of the hips a foot is put down, and how far behind it leaves. lift: how high a foot swings
// through. track: half the feet's distance apart, standing and at a run. still: under this speed he stands. ease: how fast the pose comes and goes (1/s)
// lean: the trunk's lean a m/s, and its most (rad: 18 degrees). tilt: how far from upright the body may be, on its feet and in the air (rad). hold: a weapon stays up this long after it was used (ms)
// under: how far under the body's middle the street may be for him to be on his feet against a wall (m; he stands at 1.07)
export const GROUND = { under: 1.15, base: 0.5, per: 0.38, fast: [4, 0.44], longest: 9.2, reach: 0.51, bob: 0.05,
  swing: [[0, -1, 0], [0.06, -1.2, 0.1], [0.15, -1.18, 0.32], [0.22, -0.85, 0.54], [0.3, -0.33, 0.65], [0.4, 0.1, 0.62], [0.5, 0.55, 0.5], [0.6, 0.9, 0.42], [0.72, 1.35, 0.42], [0.84, 1.62, 0.36], [0.94, 1.35, 0.14], [1, 1, 0]], lift: [0.06, 0.04, 0.36], track: [0.13, 0.07], still: 0.25, ease: 10, lean: 0.025, leanMost: 0.31, tilt: [0.08, 0.2], hold: 1000, shoulder: 0.47, leg: 0.8,
  hang: [0.36, -0.08, 0.06], fore: [0.2, 0.4, 0.34], back: [0.33, 0.1, -0.3], carry: [0.4, -0.04, -0.05], cfore: [0.37, 0.1, 0.2], cback: [0.41, 0.02, -0.16], off: 0.2, rise: [0.05, 0.03], stand: 0.05, leap: [[0.28, 0.1], [-0.32, 0.05]], air: [0.5, 0.12, 0.14], close: [0.22, 0.14, 0.3], blade: [-0.14, -0.75, -0.65], elbow: [0.25, -0.45, -1],
  tuck: [[-0.12, -0.5, 0.22], [0.12, -0.62, 0.02]], down: [[-0.12, -0.8, 0.1], [0.12, -0.74, 0.2]] };
export const groundCycle = speed => Math.min(GROUND.longest, GROUND.base + GROUND.per * speed + GROUND.fast[1] * Math.max(0, speed - GROUND.fast[0]));
// how much of a run it is, 0 a walk to 1: the long swing and the hips' rise and fall come in with it
const running = speed => Math.max(0, Math.min(1, (speed - GROUND.fast[0]) / 3));
// the run's swing at share v of it: [ahead in reaches, height], a smooth line through GROUND.swing
const _sw = [0, 0];
function swingAt(v) {
  const K = GROUND.swing; let j = 0; while (j < K.length - 2 && v > K[j + 1][0]) j++; const A = K[j], B = K[j + 1], h = B[0] - A[0], t = Math.max(0, Math.min(1, (v - A[0]) / h)), t2 = t * t, t3 = t2 * t, P = K[j - 1] || A, N = K[j + 2] || B;
  for (let c = 1; c < 3; c++) { const m0 = (B[c] - P[c]) / (B[0] - P[0]) * h, m1 = (N[c] - A[c]) / (N[0] - A[0]) * h; _sw[c - 1] = (2 * t3 - 3 * t2 + 1) * A[c] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * B[c] + (t3 - t2) * m1; }
  return _sw;
}
export const groundReach = speed => Math.min(GROUND.reach, groundCycle(speed) / 4);
// pushing against a wall on his feet: the rules say the wall is what he touches, and his keys go nowhere, but the street is under his soles. below(): how far it is straight down from the body's middle. Then he stands, and the wall is only in his way
export const atWall = (s, gravity, below) => !!gravity && !!s.contact && s.contact.n.y < 0.6 && !!s.crawl && !s.grab && !s.hold && !s.heldBy && s.vel.lengthSq() < 0.25 && below() < GROUND.under;
// which of the two this body is in, or null for neither: 'ground' on its feet, 'air' falling or jumping free. A rope, a roll, a wall, a kick, a hold and a body that is down are somebody else's
// (runs: the room's row has a run, and G.W below is his body with weight, weightgait.js: there Grab held is the sprint, and a jump out of one is a jump)
export function groundMode(s, gravity, stands = false, runs = false) {
  if (!gravity || s.zombie || s.full || s.fr.legs || s.hold || s.heldBy || s.block || s.orb || s.sits != null || s.prone || s.roll || s.swing || s.kp) return null;
  if (s.contact) return s.contact.n.dot(s.up) > 0.6 || stands && s.up.y > 0.6 ? 'ground' : null;
  return s.line || s.line2 || s.tucked || s.wantGrab && !runs ? null : 'air';
}
// a policeman or a prisoner the chase itself walks (chase.js walkTo): the rules put him where he goes and he touches nothing, yet his soles are on the floor. Not in the air, then: he stands and walks. foot: the height of a standing body's middle there
export const ledOnFoot = (s, foot) => !!(s.cop || s.inmate) && !s.contact && !s.line && !s.line2 && Math.abs(s.pos.y - foot) < 0.1 && Math.abs(s.vel.y) < 0.5;
// is he using what is in his hands right now? A swing, a guard, a throw, a shot, an eye at the sights, a blow taken on the blade, both hands on the sword
export const groundBusy = (s, now) => !!s.arc || !!s.guard || onHilt(s) || s.braceT >= 0 || s.eyeing > 0 || s.rl > 0 || now - (s.fxSlash || -1e9) < 300 || now - (s.fxThrow || -1e9) < 400 || now - (s.fxNade || -1e9) < 450
  || (!!s.fxAim && now - s.fxAim.t < 300) || now - (s.fxClash || -1e9) < 300 || now - (s.fxGuard || -1e9) < 300 || now - (s.fxKnock || -1e9) < 500;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), smooth = t => t * t * (3 - 2 * t), frac = x => x - Math.floor(x), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), to = (dt, r) => 1 - Math.exp(-dt * r);
export const newGround = () => ({ k: 0, mode: null, air: 0, rise: 0, mv: 0, phase: 0, speed: 0, dir: V(0, 0, 1), n: V(0, 1, 0), dist: GROUND.leg, has: false, last: V(), lean: 0, low: 1, usedT: -1e9, crouch: 0 });
const _d = V(), _u = V(), _qi = new THREE.Quaternion(), _a = V(), _b = V(), _t = V(), _q = new THREE.Quaternion();
// one frame. pos, vel, up: the body in the world; q: the way it faces; mode: groundMode's answer; busy: groundBusy's; crouch: 0 to 1. Returns G, or null when there is nothing of it left to draw
export function stepGround(G, pos, vel, q, up, mode, busy, crouch, dt, now) {
  G.mode = mode; G.k += ((mode ? 1 : 0) - G.k) * to(dt, GROUND.ease); if (!mode) { G.has = false; if (G.k < 0.01) { G.k = 0; return null; } return G; }
  _qi.copy(q).invert(); let ds = 0; if (G.has) { _d.subVectors(pos, G.last); if (_d.lengthSq() < 4) { _d.addScaledVector(up, -_d.dot(up)); ds = _d.length(); } } G.last.copy(pos); G.has = true;
  const on = mode === 'ground', speed = dt > 0 ? ds / dt : G.speed; G.speed = speed; const moving = on && speed > GROUND.still;
  G.mv += ((moving ? 1 : 0) - G.mv) * to(dt, GROUND.ease); if (G.mv > 0.999) G.mv = 1; G.air += ((on ? 0 : 1) - G.air) * to(dt, 14); G.rise += (clamp(vel.dot(up) / 4, -1, 1) - G.rise) * to(dt, 10); G.crouch += ((on ? crouch : 0) - G.crouch) * to(dt, 12);
  if (ds > 1e-6 && speed > GROUND.still) { _d.divideScalar(ds).applyQuaternion(_qi); _u.copy(up).applyQuaternion(_qi); _d.addScaledVector(_u, -_d.dot(_u)); if (_d.lengthSq() > 1e-4) G.dir.lerp(_d.normalize(), to(dt, 12)).normalize(); }
  if (moving) G.phase += ds / groundCycle(speed);
  const ahead = G.dir.z > 0 ? G.dir.z : G.dir.z * 0.4, lean = on ? Math.min(GROUND.leanMost, GROUND.lean * speed) * ahead * (moving ? 1 : 0) + GROUND.stand * (1 - G.mv) : 0.08 * Math.max(0, G.rise); G.lean += (lean - G.lean) * to(dt, 8);
  if (busy) G.usedT = now; const low = now - G.usedT > GROUND.hold ? 1 : 0; G.low += (low - G.low) * to(dt, low ? 7 : 25);
  return G;
}
// the body's turn with its lean taken out: never further from upright than a person on his feet is, or one who jumps (a jump is not a dive). Returns q itself when it is upright enough
export function groundTrunk(G, q, up, out) {
  if (G.W) return weightTrunk(G.W, q, G.k, out);
  _a.set(0, 1, 0).applyQuaternion(q); const ang = _a.angleTo(up), most = GROUND.tilt[0] + (GROUND.tilt[1] - GROUND.tilt[0]) * G.air, lim = most + (Math.PI - most) * (1 - G.k); if (ang <= lim) return q;
  _b.crossVectors(_a, up); if (_b.lengthSq() < 1e-10) _b.set(1, 0, 0).applyQuaternion(q); return out.copy(_q.setFromAxisAngle(_b.normalize(), ang - lim)).multiply(q);
}
// how far the trunk leans forward from the hips (rad)
export const groundLean = G => G.lean * G.k;
// how far foot i is through its cycle (0 as it is put down), and the share of the cycle it is down for
const footAt = (G, i) => frac(G.phase + i / 2), downFor = G => 2 * groundReach(G.speed) / groundCycle(G.speed);
// how far ahead of the hips foot i is, as a share of its reach: 1 put down ahead, -1 leaving the ground behind
export function groundSwing(G, i) { const u = footAt(G, i), st = downFor(G); return u < st ? 1 - 2 * u / st : -1 + 2 * smooth(((u - st) / (1 - st)) ** 1.4); }
// is foot i on the ground?
export const groundDown = (G, i) => G.mode === 'ground' && (G.mv < 0.5 || footAt(G, i) < downFor(G));
// where foot i is. nb: the ground's normal in the body's frame, dist: how far under the body's middle the soles stand (both kept from the last frame he stood, for the air)
export function groundFoot(G, i, nb, dist, out) {
  if (nb && G.mode === 'ground') { G.n.copy(nb); G.dist = dist; } const sx = i ? 1 : -1, u = footAt(G, i), st = downFor(G), a = groundReach(G.speed), run = clamp(G.speed / 8, 0, 1);
  let x, lift = 0; if (u < st) x = a - u * groundCycle(G.speed); else { const v = (u - st) / (1 - st); x = -a + 2 * a * smooth(v ** 1.4); lift = Math.sin(Math.PI * v ** 0.75) * Math.min(GROUND.lift[2], GROUND.lift[0] + GROUND.lift[1] * G.speed);
    const rf = running(G.speed); if (rf > 0) { const S = swingAt(v); x += (a * S[0] - x) * rf; lift = Math.max(0, lift + (S[1] - lift) * rf); } }
  const m = G.mv, w = GROUND.track[0] + (GROUND.track[1] - GROUND.track[0]) * run * m + 0.05 * G.crouch; _t.set(1, 0, 0).addScaledVector(G.n, -G.n.x).normalize();
  out.copy(G.n).multiplyScalar(lift * m - G.dist).addScaledVector(_t, sx * w).addScaledVector(G.dir, (x - a * GROUND.off * run) * m).addScaledVector(_a.set(0, 0, 1).addScaledVector(G.n, -G.n.z), sx * -0.05 * (1 - m) + 0.1 * G.crouch);
  if (G.air > 0.001) { const T = GROUND.tuck[i], D = GROUND.down[i], r = G.rise * 0.5 + 0.5; _a.set(D[0] + (T[0] - D[0]) * r, D[1] + (T[1] - D[1]) * r, D[2] + (T[2] - D[2]) * r); const leap = clamp(G.speed / 10, 0, 1) * (1 - 0.7 * Math.abs(G.rise)), E = GROUND.leap[i]; _a.z += E[0] * leap; _a.y += E[1] * leap; out.lerp(_a, G.air); }
  return out;
}
// which way knee i bends: on along the way he goes, and a little out
export const groundKnee = (G, i, out) => out.copy(G.dir).multiplyScalar(G.mv * (1 - G.air)).add(_a.set(i ? 0.12 : -0.12, 0.15, 1 - G.mv * (1 - G.air) * 0.7)).normalize();
// where hand i is. held: that hand carries the sword (lower, at his side, a shorter swing). The arm swings against the leg on its own side, which is with the other leg
export function groundHand(G, i, held, out) {
  if (G.W) return weightHand(G.W, i, held, out);
  const sx = i ? 1 : -1, P = GROUND, run = clamp((G.speed - 1) / 5, 0, 1) * G.mv, amp = clamp(G.speed / 7, 0.15, 1) * G.mv * (held ? 0.7 : 1), s = -Math.cos(Math.PI * 2 * footAt(G, i) + Math.PI * (0.5 - downFor(G))) * amp, f = s * 0.5 + 0.5;
  const H = held ? P.carry : P.hang, B = held ? P.cback : P.back, F = held ? P.cfore : P.fore; out.set(H[0], H[1], H[2] + 0.16 * s); _a.set(B[0] + (F[0] - B[0]) * f, B[1] + (F[1] - B[1]) * f, B[2] + (F[2] - B[2]) * f); out.lerp(_a, run);
  out.lerp(_a.fromArray(P.close), G.crouch * 0.8); _a.fromArray(P.air); if (held) _a.y -= 0.1; _a.y += 0.1 * Math.max(0, -G.rise); out.lerp(_a, G.air); out.x *= sx; return out;
}
// which way elbow i bends: back and down, in to the ribs, not out like wings
export const groundElbow = (G, i, out) => out.set((i ? 1 : -1) * GROUND.elbow[0], GROUND.elbow[1], GROUND.elbow[2]);
// which way the sword in hand i points while it is carried: back and down behind him, swinging a little with the arm
export function groundBlade(G, i, out) { const B = GROUND.blade; return out.set((i ? -1 : 1) * B[0], B[1] + 0.25 * G.air, B[2] + 0.2 * groundSwing(G, 1 - i) * G.mv).normalize(); }
// how far a weapon is down from its ready pose, 0 to 1
export const groundLow = G => G.k * G.low;
// the legs, written over what rig.js posed: r is its legs (feet, poles, vel, stride), nb and dist as groundFoot takes them
export function groundLegs(G, r, nb, dist) {
  if (nb && G.mode === 'ground') { const bob = -Math.cos(4 * Math.PI * (G.phase - downFor(G) / 2)) * GROUND.bob * running(G.speed) * G.mv, up = Math.min(r.sink, GROUND.rise[0] + GROUND.rise[1] * clamp(G.speed / 8, 0, 1) * G.mv + bob) * G.k; r.sink -= up; dist += up; } // (he stands and runs tall: the hips a little higher than the floating room's stance, up in each flight of a run and down at each landing)
  for (let i = 0; i < 2; i++) { r.feet[i].lerp(groundFoot(G, i, nb, dist, _d), G.k); r.vel[i].multiplyScalar(1 - G.k); r.poles[i].lerp(groundKnee(G, i, _u), G.k); }
  r.stride = r.stride * (1 - G.k) + groundSwing(G, 0) * G.mv * (1 - G.air) * G.k;
}
