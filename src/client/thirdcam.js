// The third-person camera: where it stands behind you, how it gets there and what the crosshair in the middle of its picture means for the aim. Plain numbers and vectors ({ x, y, z }), no DOM and
// no renderer: node --test runs it against the real rooms (test/thirdcam.test.mjs). main.js feeds it the eye, the look and the rules' own distance to the nearest surface, and moves the camera.
// What it does is what shipped games do: one arm from the head to over the shoulder, swept with a ball (Unreal's spring arm, Cinemachine's Third Person Follow); feelers beside it, so it is on its way in
// before a wall arrives; in fast and out slowly; the crosshair stays in the middle, and it is the aim that is turned to what lies under it

/* the arm: from close over the shoulder (s = 0) to all the way out (s = 1), in the view's own frame, metres from the eye (below 0 it goes on into the eye): right (or left, by the lean), up and back. Short of room it slides in along that line, so your
   head and shoulders stay in the picture at the side of it even with a wall at your back. room: how near a surface the camera may come (its near plane's corners are 0.16 m away on a wide screen).
   tight: less of the arm than this and the view is your own eyes, until there is `free` of it; level: how much more it takes at the height of your shoulders, where a short arm ends inside them */
export const ARM = { near: [0.32, 0.42, 0.3], far: [1.05, 0.78, 3.05], room: 0.2, tight: 0.13, free: 0.18, level: 0.25, swap: 0.75, gain: 0.25, home: 0.5 };
// how fast, per second (every one of them as 1 - e^-rt, the same at 30, 60 and 144 fps): in toward a wall, out again, over to the other shoulder; blend: seconds between your own eyes and the arm
export const PACE = { in: 14, out: 3, lean: 6, blend: 0.3, wait: 0.25 };
// the feelers: turns of the arm (yaw, pitch in radians) and how much of what they find counts; ahead: the arm where you will be so many seconds from now, and how much of that counts
const FEEL = [[0.13, 0, 0.9], [-0.13, 0, 0.9], [0, 0.13, 0.9], [0, -0.13, 0.9], [0.3, 0, 0.6], [-0.3, 0, 0.6], [0, 0.3, 0.5], [0, -0.3, 0.5], [0.55, 0, 0.3], [-0.55, 0, 0.3]], AHEAD = [[0.14, 0.9], [0.32, 0.7]];
export const ease = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
export const damp = (was, to, rate, dt) => to + (was - to) * Math.exp(-rate * dt);

export const newThird = () => ({ s: -1, fresh: true, k: 0, side: 1, lean: 1, up: 1, rise: 1, tight: false, waitS: 0, waitT: 0, off: { x: 0, y: 0, z: 0 } });

const LEN = Math.hypot(ARM.far[0] - ARM.near[0], ARM.far[1] - ARM.near[1], ARM.far[2] - ARM.near[2]), _p = { x: 0, y: 0, z: 0 }, _e = { x: 0, y: 0, z: 0 }, _ax = { r: { x: 0, y: 0, z: 0 }, u: { x: 0, y: 0, z: 0 }, b: { x: 0, y: 0, z: 0 } };
const along = (a, i, s) => a.near[i] + (a.far[i] - a.near[i]) * s;
// what a narrow picture takes from the way right it gives to the way up, where a tall one has room: all of it close in, where your helmet was under the crosshair, and part of it far out, or your boots go under the buttons
const _h = { near: [0], far: [0], n: 0 }, HIGH = n => { if (_h.n !== n) { const up = (y, x, w) => Math.sqrt(y * y + x * x * (1 - n * n) * w); _h.near[0] = up(ARM.near[1], ARM.near[0], 1.4); _h.far[0] = up(ARM.far[1], ARM.far[0], 0.4); _h.n = n; } return _h; };
// (level with it there is no way up, and the hand that holds the ceiling was under the crosshair: more of the way right then)
// the arm's end at s, in the view's frame (x right, y up, z back). lean: 1 the right shoulder, -1 the left; rise: 1 over the shoulder, 0 level with it, under a ceiling; narrow: how much of the way right an upright phone has room for
export function armAt(out, s, lean, rise = 1, narrow = 1) { const k = s < 0 ? 1 + s : 1, t = Math.max(0, s); out.x = along(ARM, 0, t) * lean * (narrow + (1 - narrow) * 0.6 * (1 - rise)) * k; out.y = (narrow < 1 ? along(HIGH(narrow), 0, t) : along(ARM, 1, t)) * (0.12 + 0.88 * rise) * k; out.z = along(ARM, 2, t) * k; return out; }
// from the view's frame to the room: ax holds its right (r), up (u) and back (b), unit vectors
export function place(out, eye, ax, o) { out.x = eye.x + ax.r.x * o.x + ax.u.x * o.y + ax.b.x * o.z; out.y = eye.y + ax.r.y * o.x + ax.u.y * o.y + ax.b.y * o.z; out.z = eye.z + ax.r.z * o.x + ax.u.z * o.y + ax.b.z * o.z; return out; }
const _o = { x: 0, y: 0, z: 0 }, PLACES = [[1, 1], [-1, 1], [1, 0], [-1, 0]], LEFT_PLACES = [[-1, 1], [1, 1], [-1, 0], [1, 0]]; // (the shoulder, and over it or level with it, the one liked best first)
// how far out the arm can go: 0 to 1, and below 0 where not even its near end is clear: from there it runs in to the eye itself (-1). gap(p): metres from p to the nearest surface (negative or 0 inside one)
export function reach(eye, ax, lean, rise, gap, narrow = 1, most = 1) {
  let s = -1; for (let i = 0; i < 120; i++) { const d = gap(place(_p, eye, ax, armAt(_o, s, lean, rise, narrow))) - ARM.room; if (d < 0) return Math.max(-1, s - 0.02); if (s >= most) return most; s = Math.min(most, s < 0 ? Math.min(0, s + Math.max(0.02, d / 0.7)) : s + Math.max(0.01, d / LEN)); }
  return s;
}
// where the eye will be so many seconds from now: along the flight, and no further than the surface that ends it (at speed a third of a second is past the wall, and it is the wall the arm must be ready for). False: it is not going anywhere
const STOP = 0.95; // (how near a surface the eye comes as the body meets it side on)
function ahead(out, eye, vel, t, gap) {
  const v = Math.hypot(vel.x, vel.y, vel.z), far = v * t; let go = 0; out.x = eye.x; out.y = eye.y; out.z = eye.z; if (far < 0.05) return false;
  for (let i = 0; i < 12 && go < far; i++) { const g = gap(out) - STOP; if (g < 0.02) break; go = Math.min(far, go + g); out.x = eye.x + vel.x / v * go; out.y = eye.y + vel.y / v * go; out.z = eye.z + vel.z / v * go; }
  return go > 0.02;
}
function turned(ax, yaw, pitch) { // the look's frame turned a little: yaw about its up, then pitch about its right
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), R = _ax.r, U = _ax.u, B = _ax.b;
  for (const k of ['x', 'y', 'z']) { const r = ax.r[k] * cy - ax.b[k] * sy, b = ax.b[k] * cy + ax.r[k] * sy; R[k] = r; U[k] = ax.u[k] * cp + b * sp; B[k] = b * cp - ax.u[k] * sp; } return _ax;
}
/* one frame of the arm. eye, ax: your eye and the look's frame; vel: how fast you fly; want: third person is asked for and nothing takes the view (a scope, a machine gun). Leaves T.s (how far out), T.lean, T.tight and T.k: 0 your own
   eyes, 1 on the arm. Where the arm itself ends is never nearer a surface than reach() allows; everything softer than that is only on the way there */
export function stepThird(T, dt, eye, ax, vel, gap, want, narrow = 1, hand = 1) { // (hand: his own, 1 the right, -1 a left-hander's)
  const places = hand < 0 ? LEFT_PLACES : PLACES, first = places[0], at = (side, up) => reach(eye, ax, side, up, gap, narrow), here = at(T.side, T.up);
  // short of room here: the other shoulder, or down level with this one (a ceiling), whichever has clearly more. Home, to over the one on his own hand's side, where your sword is, once it has had its room for a moment
  let to = null, home = false; if (here < ARM.swap) { let best = here + ARM.gain; for (const p of places) { if (p[0] === T.side && p[1] === T.up) continue; const r = at(p[0], p[1]); if (r > best) { best = r; to = p; } } }
  else if (first[0] !== T.side || first[1] !== T.up) { if (at(first[0], first[1]) > 0.95) { to = first; home = true; } }
  const fresh = T.fresh; T.fresh = false; if (!to) T.waitS = 0; else { T.waitS += dt; if (!fresh && T.waitS < (home ? ARM.home : 0.12)) to = null; } if (to) { T.side = to[0]; T.up = to[1]; T.waitS = 0; }
  T.lean = fresh ? T.side : damp(T.lean, T.side, PACE.lean, dt); T.rise = fresh ? T.up : damp(T.rise, T.up, PACE.lean, dt);
  const hard = reach(eye, ax, T.lean, T.rise, gap, narrow), room = hard;
  // no room at either shoulder: your own eyes, until there is again, with a gap and a moment between the two so it never flickers
  const best = Math.max(hard, here) - (T.up ? 0 : ARM.level); if (T.tight ? best > ARM.free : best >= ARM.tight) T.waitT = T.tight ? T.waitT + dt : 0; else T.waitT = T.tight ? 0 : T.waitT + dt;
  if (T.waitT > (T.tight ? PACE.wait : 0.05) || fresh) { T.tight = best < (T.tight ? ARM.free : ARM.tight); T.waitT = 0; }
  let soft = room; {
    for (const [y, p, w] of FEEL) { const f = reach(eye, turned(ax, y, p), T.lean, T.rise, gap, narrow, soft); soft = Math.min(soft, room + (f - room) * w); }
    for (const [t, w] of AHEAD) { if (ahead(_e, eye, vel, t, gap)) { const f = reach(_e, ax, T.lean, T.rise, gap, narrow, soft); soft = Math.min(soft, room + (f - room) * w); } }
  }
  T.s = fresh ? soft : Math.min(room, damp(T.s, soft, soft < T.s ? PACE.in : PACE.out, dt));
  T.k = Math.max(0, Math.min(1, T.k + (want && !T.tight ? dt : -dt) / PACE.blend)); return T;
}
/* what is left of the arm while he aims: `aim`, the gun's sights (0 to 1): in close over the shoulder, his gun still in the picture; `scope`: on into his eye, where the ring is when it arrives */
export const zoomed = (aim, scope) => ({ s: 1 - 0.62 * ease(aim), k: 1 - ease(scope) });
// where the camera stands from the eye, in the view's frame, into T.off: the arm's end, as much of it as the way out from your own eyes (T.k) and the scope leave
export function thirdOff(T, aim = 0, scope = 0, narrow = 1) { const z = zoomed(aim, scope), k = ease(T.k) * z.k; armAt(T.off, T.s > 0 ? T.s * z.s : T.s, T.lean, T.rise, narrow); T.off.x *= k; T.off.y *= k; T.off.z *= k; return T.off; }

/* the aim. The crosshair is the middle of the picture; the shot leaves from the eye. So the aim goes from the eye to what is under the crosshair. d: metres from the plane through the eye to it, along the look (the ray begins there: nothing between
   the camera and you is aimed at). A body is aimed at where he is, however near. A surface counts as FLOOR away at least: beside a wall the aim would be turned half across you, and your hands with it */
export const FLOOR = 5, FARTHEST = 200, BODY = 0.7;
export const depthOf = (t, body) => body ? Math.max(BODY, t) : Math.max(FLOOR, Math.min(FARTHEST, Number.isFinite(t) ? t : FARTHEST));
// that aim in the view's frame (x right, y up, z back: ahead is -z), a unit vector
export function aimOff(out, off, d) { const l = Math.hypot(off.x, off.y, d); out.x = off.x / l; out.y = off.y / l; out.z = -d / l; return out; }
// as the view goes to your own eyes, or in for the sights, the camera moves sideways and the crosshair would slide off what it was on. This is the turn of the look that keeps it there: right and up, radians
export function keepOn(out, was, now, d) { out.right = Math.atan((was.x - now.x) / d); out.up = Math.atan((was.y - now.y) / d); return out; }
// the rails round a round room's gates stand off the wall and nobody touches them, but a camera in one sees nothing else: [their ring's radius, their own, metres off the wall] (sphere.js draws them), and how far p is from the nearest
export const railsOf = (hub, gate) => [[hub - 0.6, 0.7, 0.2], [hub * 0.74, 0.5, 0.3], [hub * 0.5, 0.6, 0.3], [gate + 1.3, 0.55, 0.35], [gate + 0.1, 0.2, 0.3]];
export function railGap(p, half, rails) { const rho = Math.hypot(p.x, p.y), z = half - Math.abs(p.z); let d = Infinity; for (const [r, t, off] of rails) d = Math.min(d, Math.hypot(rho - r, z - off) - t); return d + 0.12; } // (0.12: it may come nearer to one than to a wall)
// how much of the way to the shoulder an upright phone shows: its picture is narrow, and at full width you stood at its very edge
export const narrowOf = (fov, aspect) => Math.max(0.45, Math.min(1, Math.tan(fov * Math.PI / 360) * aspect / 1.15));
// is what the shot meets first (the hit point h) somewhere else in the picture than the crosshair? h in the view's frame from the camera; true past 2 degrees
export const strays = h => h.z < -0.05 && Math.hypot(h.x, h.y) > -h.z * 0.035;
