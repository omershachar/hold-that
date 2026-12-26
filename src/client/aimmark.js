// The rope's mark: the size, in metres, of the ring drawn where a rope fired now would catch, and whether it is shown. No renderer, so tests can run it.
// The ring keeps about the same size on screen (a share of its distance: a little over twice the crosshair, which it rings when the rope would catch straight ahead) between a floor and a ceiling
export const MARK = { share: 0.04, min: 0.12, max: 1.6 };
export const markSize = dist => Math.min(MARK.max, Math.max(MARK.min, dist * MARK.share));
// the rope's lookup is throttled for its cost (the room's geometry), but looked up again at once when the aim has turned or the eye moved enough that the mark would trail the crosshair.
// last keeps the eye and the aim of the last lookup as plain numbers, so the frame allocates nothing
export const RELOOK = { turn: Math.cos(1.5 * Math.PI / 180), move: 0.5 };
export const aimMoved = (last, pos, aim) => !last.set || (pos.x - last.px) ** 2 + (pos.y - last.py) ** 2 + (pos.z - last.pz) ** 2 > RELOOK.move * RELOOK.move || aim.x * last.ax + aim.y * last.ay + aim.z * last.az < RELOOK.turn;
export function keepAim(last, pos, aim) { last.set = true; last.px = pos.x; last.py = pos.y; last.pz = pos.z; last.ax = aim.x; last.ay = aim.y; last.az = aim.z; return last; }
// shown only to a pilot in a battle that is running, with the hint on and an anchor to show
export const markShown = ({ playing, watching, paused, hint, aim }) => !!(playing && !watching && !paused && hint && aim);
// where a rope to swing on is what the room has (src/sim/moves.js, rope.swing), each hand takes a hold on its own side, so the mark is asked for hand by hand, and only for a hand with no rope in it.
// pick(side): where that hand's rope would catch, or null. held(side): it has one already. Into out: the places, one when both hands go to the same (nearer each other than MARK.same, as a share of the distance), and none when no hand is free
MARK.same = 0.04; MARK.pair = 0.62; // (pair: the size of each mark there, of the one mark elsewhere: small and quiet)
export function handMarks(pick, held, out) {
  out.length = 0; for (const side of [-1, 1]) { const a = held(side) ? null : pick(side); if (a && !out.some(b => a.body ? b.body === a.body : !b.body && b.at.distanceTo(a.at) < Math.max(0.5, a.dist * MARK.same))) out.push(a); } return out;
}
// a rope up a wall in his face catches far over the top of the screen: its mark is on the same wall, straight under that place, as high as the picture goes (top: the angle of its upper edge, radians). The place itself once that is in the picture
MARK.edge = 6 * Math.PI / 180;
export function lowered(at, eye, top, out) { const far = Math.hypot(at.x - eye.x, at.z - eye.z), up = Math.min(1.5, top - MARK.edge); out.x = at.x; out.y = Math.min(at.y, eye.y + far * Math.tan(up)); out.z = at.z; return out; }
// The push's mark: how big its ring is drawn, as a share of its full size, by how far it is from the eye. Its full size from about 19 m on; nearer it shrinks with the distance,
// so its edge is never more than `angle` (radians) from its middle, at the top of its pulse too, and it stays a mark round the crosshair where the wall is at arm's length
export const RING = { r: 1.15, hole: 0.9, dot: 0.18, pulse: 0.15, angle: 4 * Math.PI / 180 };
export const ringScale = dist => Math.min(1, dist * Math.tan(RING.angle) / (RING.r * (1 + RING.pulse)));
// how hard a push is that is shown before it is made: the kick off a wall has all of the legs, whatever the press (wall: the rules' own wallKick), and any other the share it is given
export const pushLegs = (wall, share, min, max) => wall ? max : min + (max - min) * share;
