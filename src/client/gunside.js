// Which hand a soldier the others see has his gun in, and how his hands get from one place to another. No renderer in it: node --test runs it (test/gunside.test.mjs).
// Through his own eyes the gun is in the right hand and a rope is in the left. The body is posed with the gun in arm 1, which is its LEFT (a body faces its own +Z, so its right is -X), and the rope went to the other:
// from outside both were the wrong way round. So a body with its gun in the right hand is posed as ever, in a mirror: what comes from the room is turned over on the way in (mirX, mirQ), and the arms, the gun and the
// ropes on the way out. Arm k of the pose is then arm 1 - k of the body.
import * as THREE from 'three';
import { ropeArm, inFist } from './ropelook.js';
import { SWAP, awayOf } from './gunhold.js';
import { twoHands } from '../sim/index.js';

// the arm (0 his right, 1 his left) that arm 1 of the pose, the gun's, is this frame. held: a gun or a grenade is in his hand: then it is his own hand, the right, or a left-hander's left. busy: the gun is on its way to or from
// his back, where his other hand puts it, or a flag has his hands. With no gun the pose's arm 0 has the sword, and that one is his own. So a left-hander is a right-hander in a mirror, whatever he holds
export const gunArm = (held, busy, lefty = false) => (held && !busy) !== !!lefty ? 0 : 1;
// the change of weapon (gunhold.js swapStep, S its state) is over and `hand` is what he has: anything, or nothing
export const swapDone = (S, hand, now) => !!S && S.hand === hand && now - S.t >= 1000 * (awayOf(S.from, hand) + (SWAP[hand] ? SWAP[hand].out : 0));
// the gun is on its way to or from the pack. The handgun is on the hip and his own hand has it all the way: with it only the other gun's half of the change is one. A grenade comes from the belt, which his own hand reaches, and once it is thrown that hand is free for the gun. The change that begins this frame is not in S yet
export function handing(S, hand, now) { if (!S || S.hand === undefined || swapDone(S, hand, now)) return false; const same = S.hand === hand, from = same ? S.from : S.hand; const t = same ? now - S.t : 0; if (from === 'grenade') return false; if (hand === 'pistol') return from !== 'blade' && !!SWAP[from] && t < 1000 * SWAP[from].away; if (from === 'pistol') return hand !== 'grenade' && !!SWAP[hand] && t >= 1000 * SWAP.pistol.away; return hand !== 'grenade' || !!SWAP[from] && t < 1000 * SWAP[from].away; }
// his own hand is putting the handgun on his hip: the sword, or anything else, waits for it
export const hipping = (S, hand, now) => !!S && (S.hand === hand ? S.from === 'pistol' && now - S.t < 1000 * SWAP.pistol.away : S.hand === 'pistol');
// the hand with nothing in it, as ropeArm takes it (1 the right, -1 the left), when the gun is in arm g
export const freeOf = g => g ? 1 : -1;
// the arm rope l is on, and whether its fist is round it (or it is made fast to the wrist). other: his second rope. free: 0 with both hands empty
export function ropeSeat(l, other, free, out = {}) { const at = ropeArm(l, other, free); out.arm = at > 0 ? 0 : 1; out.fist = inFist(at, free); return out; }
// both hands closed on the sword: not while he goes up an edge, where one of them is on the edge (the key that asks for both is held there too: it is the sprint)
export const onHilt = s => twoHands(s) && !s.ledge;
// the arm (0 his right, 1 his left) he puts on an edge he goes up: the one with nothing in it. g: the arm a gun is in; sword: the arm the sword is in. With both hands empty it is the first of the two
export const edgeArm = (s, g, sword) => s.hand && s.hand !== 'blade' ? 1 - g : sword ? 0 : 1;
// the arm his own hand is on, which a gun is in through his own eyes; and the arm the sword is in. other: it has been passed to his other hand
export const ownArm = s => s.lefty ? 1 : 0, swordArm = (s, other) => other ? 1 - ownArm(s) : ownArm(s);
export const mirX = (v, on) => { if (on) v.x = -v.x; return v; };
export const mirQ = (q, on) => on ? q.set(q.x, -q.y, -q.z, q.w) : q;

// step: the most a hand moves over his chest in a sixtieth of a second (m). soft: how much of what is left it does at first, a sixtieth; more: and how fast that grows (1/s). time: the least it takes (s)
export const EASE = { step: 0.15, soft: 0.45, more: 4, time: 0.1 };
// the hands and the gun, over the chest, as drawn last
export const newEase = () => ({ on: false, t: 0, far: false, has: false, at: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] });
export const startEase = E => { if (E.has) { E.on = true; E.t = 0; } };
// once a frame, before the hands. drawn: it was drawn in the frame before this one too
export function stepEase(E, dt, drawn) { if (!drawn) E.on = E.has = false; if (E.on) { if (E.t > EASE.time && !E.far) E.on = false; E.t += dt; } E.far = false; E.dt = dt; }
// thing i (0 and 1 the hands, 2 the gun) is to be at `to`: moved to where it is drawn. True when that is somewhere else. exact: the rules say where it is this frame (limbcap.js, ruled), and there it is drawn
export function easeTo(E, i, to, exact = false) {
  const P = E.at[i]; let off = false; if (E.on && !exact) { const d = P.distanceTo(to), n = E.dt * 60, k = 1 - (1 - Math.min(1, EASE.soft + EASE.more * E.t)) ** n, m = Math.min(d * k, EASE.step * n); if (d - m > 0.004) { to.sub(P).multiplyScalar(m / d).add(P); off = E.far = true; } }
  P.copy(to); if (i === 1) E.has = true; return off; }
