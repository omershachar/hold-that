// Your own body under your own eyes, kept out of their way. No DOM and no WebGL here, so node --test can read it.
// The body is drawn at a rest place set back under the eye (render.js ownBodyAt). A landing moves the two apart: the hips sink toward the surface, and with a wall ahead that is out in front of the eye,
// while the eye dips down past the collar. So the drawn body never stands ahead of its rest place under the eye, nor above it. Down, back and to the side it is free: on a floor the hips still sink under you

// pos: where the body would be drawn. rest: its rest place. eye: how far the eye has gone from its own place (the dip, the crouch). fwd, up: the body's, of length 1. All are { x, y, z }.
// Writes in out how far to move the body, and answers how many metres that is (0: it is clear)
export function clearOfEye(out, pos, rest, eye, fwd, up) {
  const x = pos.x - rest.x - eye.x, y = pos.y - rest.y - eye.y, z = pos.z - rest.z - eye.z;
  const a = Math.max(0, x * fwd.x + y * fwd.y + z * fwd.z), h = Math.max(0, x * up.x + y * up.y + z * up.z);
  out.x = -fwd.x * a - up.x * h; out.y = -fwd.y * a - up.y * h; out.z = -fwd.z * a - up.z * h; return Math.hypot(a, h);
}
