// Where a blade is drawn, so the blade a player sees is the blade the rules test. No DOM, no WebGL: render.js asks, node --test checks.
import { arcAngle } from '../sim/index.js';

// The angle a swinging blade is drawn at, `alpha` of a tick after the rules' last tick (`tick`, the world's). The rules tested the poses from a.th0 to a.th
// on that tick and will test a.th to the next tick's angle on the one after, so a frame between two ticks is drawn on the way to the next angle, never back
// between the last two: a hit never lands before the eye has seen the blade arrive. The next angle is the rules' own (arcAngle at a fraction of a tick) when
// it agrees with the angle they hold; otherwise (a mirror, whose angle comes from the server's clock, or a swing the rules reshaped) it goes on at this tick's
// pace, inside the arc. A blade that did not move this tick (a mirror between snapshots: th0 = th) is drawn where it is.
export function drawAngle(a, tick, alpha) {
  if (!(alpha > 0) || a.th === a.th0) return a.th;
  const e = tick - a.t0, lo = -(a.bk || 0), hi = a.ang != null ? a.ang : Infinity;
  if (Math.abs(arcAngle(a, e) - a.th) < 1e-9) return Math.min(hi, Math.max(lo, arcAngle(a, e + alpha)));
  return Math.min(hi, Math.max(lo, a.th + (a.th - a.th0) * alpha));
}

// How far along `d` (a unit vector) from `h` the point of a sword is, for a point exactly `len` from the rules' grip `g`: the far root of |h + t d - g| = len.
// A blade held is drawn from the glove (h) the way the arm points (d), and its point is where the rules would put it, the sword's length from their grip.
// Vectors are anything with x, y, z. null when the glove is already farther than `len` from the grip (no blade reaches back to it)
export function reachAlong(h, d, g, len) {
  const ox = h.x - g.x, oy = h.y - g.y, oz = h.z - g.z, b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - len * len, disc = b * b - c;
  if (disc < 0) return null; const t = -b + Math.sqrt(disc); return t > 0 ? t : null;
}
