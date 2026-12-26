// The landing roll as it is drawn. The rule is the sim's (gravity.landRoll: Tuck held at a fast landing under gravity, GRAV.rollLand ticks of it, progress rollOf 0 to 1);
// here is only what a body does over that progress, with no renderer in it, so node --test can run it. As the parkour games draw it (Mirror's Edge, Dying Light):
// he tucks, goes once round over a shoulder the way he is travelling, and comes up on his feet. Through his own eyes nothing turns: the eye dips toward the ground and comes back.
import * as THREE from 'three';
import { rollOf, GRAV } from '../sim/index.js';

// dip: how far his own eye goes down at the middle of the roll (m). low: how far the drawn body comes down, a ball on the ground (m). lean: how much of the turn's axis is the way he goes
// (0 a somersault straight over the head, more: over a shoulder). in, out: the share of the roll by which he is fully tucked, and from which he opens again.
// press: a press of Tuck counts as held for this long (ms), so a tap a quarter of a second before the ground is a roll (300: the quarter second, and the frames the key and the contact each wait for)
export const ROLLPOSE = { dip: 0.5, low: 0.42, lean: 0.35, in: 0.16, out: 0.72, press: 300 };
const sm = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
// how far round he is (radians): 0 at the start, one whole turn at the end, never backwards; quick through the middle and settling as the feet come under him
export const rollTurn = p => { const x = Math.min(1, Math.max(0, p)); return 2 * Math.PI * (0.55 * x + 0.45 * sm(x)); };
// how tucked he is, 0 standing to 1 a ball: 0 at both ends
export const rollTuck = p => p <= 0 || p >= 1 ? 0 : sm(p / ROLLPOSE.in) * (1 - sm((p - ROLLPOSE.out) / (1 - ROLLPOSE.out)));
// how far his own eye is below where it stands (m): 0 at both ends, ROLLPOSE.dip in the middle. Nothing else of his view changes in a roll
export const rollEye = p => p <= 0 || p >= 1 ? 0 : ROLLPOSE.dip * Math.sin(Math.PI * p) ** 2;
// how far the drawn body is below where the rules have it (m)
export const rollLow = p => ROLLPOSE.low * rollTuck(p);
const _d = new THREE.Vector3(), _a = new THREE.Vector3();
// the way he rolls: his velocity along the surface of normal n, or the way he faces when he has none. False when neither gives one
export function rollWay(vel, fwd, n, out) { out.copy(vel).addScaledVector(n, -vel.dot(n)); if (out.lengthSq() < 0.25) out.copy(fwd).addScaledVector(n, -fwd.dot(n)); if (out.lengthSq() < 1e-6) return false; out.normalize(); return true; }
// the turn itself, in the world: about the axis across his way (the head goes forward and down first), leaned toward his way so that it is one shoulder that meets the ground
export function rollQuat(p, n, way, out) { _d.copy(way).addScaledVector(n, -way.dot(n)); if (_d.lengthSq() < 1e-8) return out.identity(); _d.normalize(); _a.crossVectors(n, _d).addScaledVector(_d, ROLLPOSE.lean).normalize(); return out.setFromAxisAngle(_a, rollTurn(p)); }
// how far through a landing roll he is, 0 to 1, or -1: the rules' own count, and on a mirror, which has no such state, GRAV.rollLand ticks counted from the roll event (s.fxRoll: the tick it came)
export function rollNow(w, s) { const p = rollOf(w, s); if (p >= 0) return p; const t = s.fxRoll; if (t == null || s.roll) return -1; const d = w.tick - t; return d >= 0 && d < GRAV.rollLand ? d / GRAV.rollLand : -1; }
// a press of Tuck made at `at` (ms) still counts as held at `now`
export const pressCounts = (now, at) => now - at < ROLLPOSE.press;
