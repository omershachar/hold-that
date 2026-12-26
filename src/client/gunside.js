// Which hand a soldier the others see has his gun in, and how his hands get from one place to another. No renderer in it: node --test runs it (test/gunside.test.mjs).
// Through his own eyes the gun is in the right hand and a rope is in the left. The body is posed with the gun in arm 1, which is its LEFT (a body faces its own +Z, so its right is -X), and the rope went to the other:
// from outside both were the wrong way round. So a body with its gun in the right hand is posed as ever, in a mirror: what comes from the room is turned over on the way in (mirX, mirQ), and the arms, the gun and the
// ropes on the way out. Arm k of the pose is then arm 1 - k of the body.
import * as THREE from 'three';
import { ropeArm, inFist } from './ropelook.js';
import { SWAP } from './gunhold.js';

// the arm (0 his right, 1 his left) that has the gun. held: a gun or a grenade is in his hand. rope: he is on a rope. runs: a room where walls are run along and ropes swung on one after another, where it stays there, or it
// would change hands at every rope. busy: it is on its way to or from his back, or a body, a flag or ice has his hands. Anywhere else it is where it always was
export const gunArm = (held, rope, runs, busy) => held && !busy && (rope || runs) ? 0 : 1;
// the change of weapon (gunhold.js swapStep, S its state) is over and `hand` is what he has: anything, or nothing
export const swapDone = (S, hand, now) => !!S && S.hand === hand && now - S.t >= 1000 * ((SWAP[S.from] ? SWAP[S.from].away : 0) + (SWAP[hand] ? SWAP[hand].out : 0));
// the hand with nothing in it, as ropeArm takes it (1 the right, -1 the left), when the gun is in arm g
export const freeOf = g => g ? 1 : -1;
// the arm rope l is on, and whether its fist is round it (or it is made fast to the wrist). other: his second rope. free: 0 with both hands empty
export function ropeSeat(l, other, free, out = {}) { const at = ropeArm(l, other, free); out.arm = at > 0 ? 0 : 1; out.fist = inFist(at, free); return out; }
export const mirX = (v, on) => { if (on) v.x = -v.x; return v; };
export const mirQ = (q, on) => on ? q.set(q.x, -q.y, -q.z, q.w) : q;

// step: the most a hand moves over his chest in a sixtieth of a second (m). soft: how much of what is left it does at first, a sixtieth; more: and how fast that grows (1/s). time: the least it takes (s)
export const EASE = { step: 0.15, soft: 0.45, more: 4, time: 0.1 };
// the hands and the gun, over the chest, as drawn last
export const newEase = () => ({ on: false, t: 0, far: false, has: false, at: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] });
export const startEase = E => { if (E.has) { E.on = true; E.t = 0; } };
// once a frame, before the hands. drawn: it was drawn in the frame before this one too
export function stepEase(E, dt, drawn) { if (!drawn) E.on = E.has = false; if (E.on) { if (E.t > EASE.time && !E.far) E.on = false; E.t += dt; } E.far = false; E.dt = dt; }
// thing i (0 and 1 the hands, 2 the gun) is to be at `to`: moved to where it is drawn. True when that is somewhere else
export function easeTo(E, i, to) {
  const P = E.at[i]; let off = false; if (E.on) { const d = P.distanceTo(to), n = E.dt * 60, k = 1 - (1 - Math.min(1, EASE.soft + EASE.more * E.t)) ** n, m = Math.min(d * k, EASE.step * n); if (d - m > 0.004) { to.sub(P).multiplyScalar(m / d).add(P); off = E.far = true; } }
  P.copy(to); if (i === 1) E.has = true; return off; }
