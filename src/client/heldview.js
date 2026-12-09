// The view of a pilot held by another suit: it turns with the pair, so the one holding stays where he was on the screen; and which edge of the screen he holds from.
// Quaternions are plain { x, y, z, w } (three's have those fields too). No DOM and no renderer: node --test runs it (test/heldview.test.mjs).

// the turn from `was` to `now`, both turns of the same body in the room's frame (the held suit's tumble, sim's s.tq): out = now * was⁻¹, the short way round
export function turnSince(out, now, was) {
  const ax = -was.x, ay = -was.y, az = -was.z, aw = was.w; // was⁻¹ (a unit quaternion)
  let x = now.w * ax + now.x * aw + now.y * az - now.z * ay, y = now.w * ay - now.x * az + now.y * aw + now.z * ax,
    z = now.w * az + now.x * ay - now.y * ax + now.z * aw, w = now.w * aw - now.x * ax - now.y * ay - now.z * az;
  if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  out.x = x; out.y = y; out.z = z; out.w = w; return out;
}
// the same turn with its roll about `fwd` (the way you look, a unit vector) taken out, for the Motion setting turned down: the view still swings with the pair, so the
// one holding stays in sight, but the horizon does not spin round the crosshair. A turn of half a circle square across fwd has no roll to take: it is kept whole
export function withoutRoll(out, q, fwd) {
  const p = q.x * fwd.x + q.y * fwd.y + q.z * fwd.z, tw = Math.hypot(p, q.w);
  if (tw < 1e-9) { out.x = q.x; out.y = q.y; out.z = q.z; out.w = q.w; return out; }
  // the twist about fwd is (fwd p, w)/tw; what is left is q * twist⁻¹
  const bx = -fwd.x * p / tw, by = -fwd.y * p / tw, bz = -fwd.z * p / tw, bw = q.w / tw;
  out.x = q.w * bx + q.x * bw + q.y * bz - q.z * by; out.y = q.w * by - q.x * bz + q.y * bw + q.z * bx;
  out.z = q.w * bz + q.x * by - q.y * bx + q.z * bw; out.w = q.w * bw - q.x * bx - q.y * by - q.z * bz;
  const l = Math.hypot(out.x, out.y, out.z, out.w); out.x /= l; out.y /= l; out.z /= l; out.w /= l; return out;
}
/* In a grip the two suits touch (0.8 m centre to centre), and from the eye the other suit's chest is the whole screen. GRIP_VIEW is where the view goes instead, in metres
   from the eye in its own frame: back, up and to the right. Straight back down the aim, with your own suit not drawn as ever, shows the other one whole; over the shoulder
   (tried: 1.5 back, 0.9 up, 0.55 right, your suit drawn) put your own back in front of him, as the grip holds him on your line of aim. The view looks at the point `ahead`
   along your aim (the other suit's distance, kept between near and far), so the crosshair is still on the line the aim and the cut follow. `ease`: how fast it goes out and
   comes back, per second (the Motion setting down: slower). `clear`: after the grip it stays out until the other suit is this far, centre to centre */
export const GRIP_VIEW = { back: 1.3, up: 0.15, right: 0, near: 1, far: 4, ease: 5, calm: 3, margin: 0.3, clear: 1.6, side: -0.4 };
// how far the view may go along the unit `dir` from `eye`, up to `want`, and stay `margin` clear of every box (stars: { min, max }) and of the room (a box of half size
// `half` about the middle, or with `ball` a ball of that radius). A box the eye is already inside is not counted (you cannot see out of it either way)
export function clearAlong(eye, dir, want, boxes, half, ball = 0, margin = GRIP_VIEW.margin) {
  let t = want; const e = [eye.x, eye.y, eye.z], d = [dir.x, dir.y, dir.z];
  for (let a = 0; a < 3; a++) if (Math.abs(d[a]) > 1e-9) { const wall = (half - margin) * Math.sign(d[a]); t = Math.min(t, Math.max(0, (wall - e[a]) / d[a])); }
  if (ball > 0) { const r = ball - margin, b = e[0] * d[0] + e[1] * d[1] + e[2] * d[2], c = e[0] * e[0] + e[1] * e[1] + e[2] * e[2] - r * r, q = b * b - c; if (q >= 0) t = Math.min(t, Math.max(0, -b + Math.sqrt(q))); }
  for (const bx of boxes || []) {
    const lo = [bx.min.x - margin, bx.min.y - margin, bx.min.z - margin], hi = [bx.max.x + margin, bx.max.y + margin, bx.max.z + margin];
    if (e[0] > lo[0] && e[0] < hi[0] && e[1] > lo[1] && e[1] < hi[1] && e[2] > lo[2] && e[2] < hi[2]) continue;
    let t0 = 0, t1 = t, hit = true;
    for (let a = 0; a < 3 && hit; a++) {
      if (Math.abs(d[a]) < 1e-9) { if (e[a] < lo[a] || e[a] > hi[a]) hit = false; continue; }
      let u = (lo[a] - e[a]) / d[a], v = (hi[a] - e[a]) / d[a]; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) hit = false;
    }
    if (hit) t = Math.min(t, t0);
  }
  return Math.max(0, t);
}
// how far out the view is (0 at the eye, 1 all the way back) after dt: toward `to` (0 to 1; true is 1) while in a grip, held or holding, and back to 0 after
export const gripEase = (k, to, dt, motion = true) => { const r = motion ? GRIP_VIEW.ease : GRIP_VIEW.calm; return k + (Number(to) - k) * Math.min(1, dt * r); };
// how far back the view should go for the other suit at `cos` (the cosine between your aim and the way to him from the eye): all the way while he is in front, part way
// while he is beside you (he is then at the edge of the view), none once he is behind you (GRIP_VIEW.side and past), where stepping back would put the view in him
export const gripFront = cos => { const t = Math.min(1, Math.max(0, (cos - GRIP_VIEW.side) / (1 - GRIP_VIEW.side) * 2)); return t * t * (3 - 2 * t); };
// which edge of the screen the hand comes from: x, y the way to it in the view's frame (x right, y up; how far in front does not matter, so one behind you
// still names a side). Straight ahead or behind with nothing to the side: the bottom, where a body in front of you is held
export function heldSide(x, y) {
  if (Math.abs(x) < 1e-6 && Math.abs(y) < 1e-6) return 'bottom';
  return Math.abs(x) >= Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'top' : 'bottom');
}
