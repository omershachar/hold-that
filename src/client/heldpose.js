// Held (the chase, src/sim/chase.js): how the player's own body is drawn, seen from outside, on the way to his cell: a man three policemen have. He is turned the way they take him, his upper
// arms out to the two who walk at his sides, his trunk and his head down, hanging a little from their hands while his legs walk under him (groundpose.js walks them, by the ground covered);
// when he pulls against them he rears up. Each of the two at his sides has his free near hand on that arm. It reads the chase and changes nothing in it. No renderer: a test can pose it.
//   the body's frame: X to his side, Y to his head, Z to his chest (rig.js, groundpose.js). Arm 0 is the one at -X
import * as THREE from 'three';

// stages: where he is on his feet between them (not in the car: load, fly; not thrown). bend: how far the trunk is folded forward (rad), rear: the share of it his pulling takes back. head: the head's nod (rad).
// sag: how far he hangs (m). hand, pole: where a held arm's hand is and where its elbow points, for arm 1 (arm 0 is its mirror): the upper arm out to the side, the forearm hanging from it.
// grip: how far from the shoulder to the elbow a holder's hand is. skin: the hand's middle from the arm's (m). reach: how far from his own shoulder a holder's hand goes (m). ease: how fast it comes and goes (1/s)
export const HELD = { stages: ['hold', 'march', 'out', 'walk', 'open'], bend: 0.46, rear: 0.8, head: 0.5, sag: 0.05, hand: [0.56, 0.1, 0.12], pole: [0.75, 0.35, -0.55], grip: 0.62, skin: 0.07, reach: 0.72, ease: 8, shoulder: [0.33, 0.47, 0.02] };
const _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
// what this soldier is in it: 1 the man held, 2 one of the two at his arms (the third walks behind and holds nothing), 0 neither
export const heldRole = (C, s, me) => !C || C.phase !== 'caught' || !HELD.stages.includes(C.stage) || !s ? 0 : s === me ? 1 : C.holders[0] === s || C.holders[1] === s ? 2 : 0;
// man, cop: how much of each this body is, 0 to 1. reach: the arm a holder has on him this frame (-1: none). strain: how hard the man pulls
export const newHeld = () => ({ man: 0, cop: 0, reach: -1, strain: 0 });
// one frame. Returns H, or null when nothing of it is left to draw
export function stepHeld(H, role, dt) { const e = 1 - Math.exp(-dt * HELD.ease); H.man += ((role === 1 ? 1 : 0) - H.man) * e; H.cop += ((role === 2 ? 1 : 0) - H.cop) * e; H.reach = -1; return !role && H.man < 0.01 && H.cop < 0.01 ? null : H; }
// upright, his chest the way they walk
export const heldFace = (dir, out) => out.setFromAxisAngle(Y, Math.atan2(dir.x, dir.z));
export const heldBend = strain => HELD.bend * (1 - HELD.rear * Math.max(0, Math.min(1, strain || 0)));
export const heldHand = (arm, out) => out.set((arm ? 1 : -1) * HELD.hand[0], HELD.hand[1], HELD.hand[2]);
export const heldPole = (arm, out) => out.set((arm ? 1 : -1) * HELD.pole[0], HELD.pole[1], HELD.pole[2]);
// where on his upper arm a hand has him: between his shoulder and his elbow, in whatever frame those two are given
export const heldGrip = (shoulder, elbow, out) => out.copy(shoulder).lerp(elbow, HELD.grip);
// a holder: the arm that goes to a place given in his own frame, the one on that side of him, or -1 when it is further than his hand goes
export function holderArm(p) { const arm = p.x >= 0 ? 1 : 0; return _s.set((arm ? 1 : -1) * HELD.shoulder[0], HELD.shoulder[1], HELD.shoulder[2]).distanceTo(p) <= HELD.reach ? arm : -1; }
// and where his hand is for it: on the man's arm, on the side the holder's own shoulder is
export function holderHand(p, arm, out) { _s.set((arm ? 1 : -1) * HELD.shoulder[0], HELD.shoulder[1], HELD.shoulder[2]).sub(p); const l = _s.length(); return out.copy(p).addScaledVector(_s, l > 1e-6 ? HELD.skin / l : 0); }
