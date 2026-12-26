// The wall as the floor: on a wall where there is gravity, a press of the player's own (the combo step View) turns his view until the wall is under his feet, and the same press turns it back.
// Leaving the wall turns it back too. Nothing else ever turns it: no setting, no surface, no time (the owner, 2026-12-26: a view that turned by itself on a wall made him dizzy).
// A ledge is passed without any turn: the view goes with the wall only once he has been on another surface for a while (WV.sure), and then the whole view goes round with it, once, so that ahead stays ahead (kept on what it looked at, it pointed back into the wall under a ledge).
// The turn he presses for keeps what he looks at in front of him: only the picture's up goes round his look, and his mouse is his all through it. Only a look that would end steeper than WV.keep, at his own feet or at the sky, is brought to it. No DOM and no renderer: test/wallview.test.mjs runs it.
import { Quaternion, Vector3 } from 'three';

// turn: seconds a turn takes, whatever its size. keep: the turn ends with the look no further than this above or below the new floor's level (radians): a man who faced the wall is not left staring at his feet, he looks up it. off: seconds in the air before the wall counts as left (the round of a corner is shorter). floor: seconds on something he can stand on before the press is over: until then its up is his, so the lip of a ledge half way up is walked over and the wall above is still his floor. low, high: the look's pitch, as the page keeps it
// sure: seconds on another surface before the view goes round with it (a ledge's underside, its edge and its top are each shorter). apart: seconds between two such turns at least. fast: a surface that turns quicker than this (rad/s) is a corner being passed. rest: seconds of one surface that end the following of one that bends
export const WV = { turn: 0.16, keep: 0.4, off: 0.08, floor: 0.25, low: -1.9, high: 1.45, sure: 0.35, apart: 1, fast: 4, rest: 0.25 };
const Y = new Vector3(0, 1, 0), _u = new Vector3(), _l = new Vector3(), _x = new Vector3(), _r = new Quaternion(), _p = new Quaternion(), _i = new Quaternion(), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// on: the press is in force. busy: the view is not level, or is on its way. up: the view's up now. to: where it goes. rate: radians a second. offT, floorT: seconds in the air, and on a floor
// first: the press has not turned it yet. round: this turn takes the look with it. chase: a surface that bends is being followed. newT: seconds on another surface. quiet: seconds since the view last went round with one. was: the surface of the frame before
export const newWallView = () => ({ on: false, busy: false, up: new Vector3(0, 1, 0), to: new Vector3(0, 1, 0), rate: 0, offT: 0, floorT: 0, first: false, round: false, chase: false, newT: 0, restT: 0, quiet: WV.apart, was: new Vector3() });
// a new battle, a new body: level, at once, and nothing is turned for it
export function resetWallView(S) { S.on = S.busy = false; S.up.copy(Y); S.to.copy(Y); S.rate = S.offT = S.floorT = S.newT = S.restT = 0; S.first = S.round = S.chase = false; S.quiet = WV.apart; S.was.set(0, 0, 0); }
// whether the press does anything now: on a wall, or with a turned view to give back
export const viewAble = (S, wall) => S.on || !!wall;
// the press: 'on', 'off' or null (no wall under his hands: nothing)
export function viewDown(S, { wall }) { if (S.on) { S.on = false; return 'off'; } if (!wall) return null; S.on = S.first = true; S.round = S.chase = false; S.offT = S.floorT = S.newT = 0; S.quiet = WV.apart; return 'on'; }
// on another surface than the one the view stands on: is it time to go round with it?
function follow(S, n, dt) {
  const fast = S.was.angleTo(n) > WV.fast * dt; S.was.copy(n); if (fast) { S.chase = false; S.newT = 0; }
  if (S.to.angleTo(n) < 1e-3) { S.newT = 0; if (S.chase && (S.restT += dt) > WV.rest) S.chase = false; return false; }
  S.newT += dt; S.restT = 0; if (S.chase) return true; if (S.newT < WV.sure || S.quiet < WV.apart) return false; S.quiet = 0; return S.chase = true;
}
/* one frame. q, pitch: the view (q's Y is its up), the look already in it. n: the wall he is on, or null. floor: he stands on something, and after WV.floor of it the view is level again. Returns the pitch; q is written over, and only while a turn he asked for is on or the view is on its way back */
export function viewStep(S, { q, pitch, n = null, floor = false, dt }) {
  if (S.on) { if (n) S.offT = S.floorT = 0; else if (floor ? (S.floorT += dt) >= WV.floor : (S.offT += dt) >= WV.off) S.on = false; }
  if (!S.on && !S.busy) return pitch;
  if (!S.busy) { S.busy = true; S.up.set(0, 1, 0).applyQuaternion(q); S.to.copy(S.up); }
  S.quiet += dt; if (!S.on) { S.to.copy(Y); S.round = false; } else if (n && S.first) { S.first = false; S.to.copy(n); S.was.copy(n); } else if (n && follow(S, n, dt)) { S.to.copy(n); S.round = true; }
  S.rate = Math.max(S.rate, S.up.angleTo(S.to) / WV.turn); // (a way up that moves is followed: never slower than the whole of what is left in one turn's time)
  const left = S.up.angleTo(S.to), step = Math.min(left, S.rate * dt);
  if (left - step < 1e-5) { S.up.copy(S.to); S.rate = 0; } else { _x.crossVectors(S.up, S.to); if (_x.lengthSq() < 1e-10) _x.set(1, 0, 0).applyQuaternion(q); S.up.applyQuaternion(_r.setFromAxisAngle(_x.normalize(), step)).normalize(); }
  _u.set(0, 1, 0).applyQuaternion(q);
  if (S.round) { if (_u.angleTo(S.up) > 1e-6) q.premultiply(_r.setFromUnitVectors(_u, S.up)).normalize(); return pitch; }
  if (_u.angleTo(S.up) > 1e-6) {
    // the look stays where it is: the body goes over to the new up, and the yaw and the pitch that keep the look are found again
    _l.set(0, 0, -1).applyQuaternion(_p.copy(q).multiply(_r.setFromAxisAngle(_x.set(1, 0, 0), pitch)));
    q.premultiply(_r.setFromUnitVectors(_u, S.up)).normalize(); _l.applyQuaternion(_i.copy(q).invert());
    if (Math.hypot(_l.x, _l.z) > 1e-4) q.multiply(_r.setFromAxisAngle(Y, Math.atan2(-_l.x, -_l.z))).normalize();
    pitch = clamp(Math.asin(clamp(_l.y, -1, 1)), WV.low, WV.high);
  }
  if (left > 1e-6) pitch += (clamp(pitch, -WV.keep, WV.keep) - pitch) * (step / left); // (and it comes to within keep of level as the turn goes, done when the turn is)
  if (!S.on && S.up.angleTo(Y) < 1e-5) { S.busy = false; S.rate = 0; }
  return pitch;
}
// which way is ahead for the keys while the wall is the floor: the body's own forward, which the pitch of the look has no say in
export const viewAhead = (q, out) => out.set(0, 0, -1).applyQuaternion(q);
// the way of W on the wall with the view turned: where he looks, along the wall, as on the street (the body's own forward, which is the look without its pitch). False when it says nothing: the rules' own way then
export function viewWay(q, n, out) { viewAhead(q, out); out.addScaledVector(n, -out.dot(n)); if (out.length() < 0.3) return false; out.normalize(); return true; }
