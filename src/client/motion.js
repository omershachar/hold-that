// How a body, a sword and the camera move with weight: springs, curves over time and the leans read off what a client can see of a soldier
// (its velocity, its ropes, the events it has heard). Drawing only: nothing here changes a rule, where a body is, or when a swing lands.
// No DOM and no renderer, so a test can run every curve; render.js and main.js call it, and nothing here allocates in a frame.
import { clamp } from '../sim/constants.js';

const smooth = t => t * t * (3 - 2 * t);

/* ---------- springs ---------- */
// one value pulled toward a target: { x, v }. zeta 1 is critically damped (it arrives without passing the target, solved exactly), under 1 it overshoots and settles
// (stepped in pieces of at most 1/120 s, so a slow frame does not blow it up)
export const spring = (x = 0) => ({ x, v: 0 });
export function springTo(s, target, omega, dt, zeta = 1) {
  if (zeta === 1) { const h = Math.min(dt, 0.1), y = s.x - target, e = Math.exp(-omega * h), m = (s.v + omega * y) * h; s.x = target + (y + m) * e; s.v = (s.v - omega * m) * e; return s.x; } // critically damped: exact, in one step
  let left = Math.min(dt, 0.1);
  while (left > 1e-6) { const h = Math.min(left, 1 / 120); s.v += (-2 * zeta * omega * s.v - omega * omega * (s.x - target)) * h; s.x += s.v * h; left -= h; }
  return s.x;
}
// the same for a vector (three's Vector3, or anything with x, y, z): pos and vel are kept by the caller
export function springVec(pos, vel, target, omega, dt, zeta = 1) {
  if (zeta === 1) { const h = Math.min(dt, 0.1), e = Math.exp(-omega * h);
    let y = pos.x - target.x, m = (vel.x + omega * y) * h; pos.x = target.x + (y + m) * e; vel.x = (vel.x - omega * m) * e;
    y = pos.y - target.y; m = (vel.y + omega * y) * h; pos.y = target.y + (y + m) * e; vel.y = (vel.y - omega * m) * e;
    y = pos.z - target.z; m = (vel.z + omega * y) * h; pos.z = target.z + (y + m) * e; vel.z = (vel.z - omega * m) * e; return pos; }
  let left = Math.min(dt, 0.1);
  while (left > 1e-6) { const h = Math.min(left, 1 / 120), k = omega * omega, c = 2 * zeta * omega;
    vel.x += (-c * vel.x - k * (pos.x - target.x)) * h; vel.y += (-c * vel.y - k * (pos.y - target.y)) * h; vel.z += (-c * vel.z - k * (pos.z - target.z)) * h;
    pos.x += vel.x * h; pos.y += vel.y * h; pos.z += vel.z * h; left -= h; }
  return pos;
}

/* ---------- the body in flight ---------- */
// the lean of a body in the air: its up tips toward the force it feels (what moves it, less gravity, which is felt by nobody falling), as a pilot
// in a harness hangs toward the rope that pulls it. felt: that force a kilogram (m/s²), world; up: the body's up. Writes into `out` the way
// the up tips (world, at right angles to up) times the angle (radians), at most `most`
export const LEAN = { most: 0.5, half: 14, omega: 7 };
export function leanOf(out, felt, up, most = LEAN.most) {
  const d = felt.x * up.x + felt.y * up.y + felt.z * up.z; out.x = felt.x - up.x * d; out.y = felt.y - up.y * d; out.z = felt.z - up.z * d;
  const side = Math.hypot(out.x, out.y, out.z); if (side < 1e-4) { out.x = out.y = out.z = 0; return out; }
  const ang = most * side / (side + LEAN.half), k = ang / side; out.x *= k; out.y *= k; out.z *= k; return out;
}
// legs in flight: how far they trail and spread with speed (m/s), 0 to 1
export const flightSpread = speed => smooth(clamp((speed - 3) / 22, 0, 1));

/* ---------- the roll ---------- */
// u: how far through the roll, 0 to 1. A landing or ground roll is a tuck and a full turn heels over head; an air roll a twist, a full turn round the line of flight.
// spin: the angle of the turn (radians); tuck: how far the knees come up, 0 to 1
export const ROLL = { land: 0.3, air: 0.3, dash: 0.3, ground: 0.67 }; // dash: the air sidestep bought with gas, drawn the same
export function rollPose(u, out = { spin: 0, tuck: 0 }) {
  u = clamp(u, 0, 1); out.spin = Math.PI * 2 * (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u)); out.tuck = Math.sin(Math.PI * Math.min(1, u * 1.15)); return out;
}

/* ---------- landing, stumbling, falling down ---------- */
// how deep the knees fold for a landing at `speed` into the surface (m/s), 0 to 1, and for how long (ms): a hard one folds deeper and takes longer to come back
export const landDepth = speed => 0.3 + 0.7 * smooth(clamp((speed - 1.5) / 16, 0, 1));
export const landTime = speed => 420 + 380 * clamp(speed / 20, 0, 1);
// a stagger (an impact too fast for the legs, half a second): the torso pitches and sways and comes back. t: seconds since. Radians: pitch forward, sway to a side
export const STUMBLE = { dur: 0.6, pitch: 0.42, sway: 0.2 };
export function stumble(t, out = { pitch: 0, sway: 0, k: 0 }) {
  if (!(t >= 0) || t > STUMBLE.dur) { out.pitch = out.sway = out.k = 0; return out; }
  const env = Math.exp(-t * 5) * Math.min(1, t * 25); out.k = env;
  out.pitch = STUMBLE.pitch * env * Math.cos(t * 13); out.sway = STUMBLE.sway * env * Math.sin(t * 9); return out;
}
// down (a suit out, in a room with gravity): the body falls forward onto its knees under its own weight, lands, gives a little and lies still.
// t: seconds since it went down. 0 standing, 1 down; between, a fall that speeds up as a fall does, then a small rebound that dies
export const COLLAPSE = { fall: 0.42, lean: 0.8, drop: 0.24 };
export function collapse(t) {
  if (!(t > 0)) return 0; const T = COLLAPSE.fall;
  if (t < T) { const u = t / T; return u * u; }
  const a = t - T; return 1 - 0.09 * Math.exp(-a * 7) * Math.abs(Math.sin(a * 16));
}

/* ---------- the walk ---------- */
// the stride on footing: the phase moves with the distance walked, not the clock, so feet do not slide. amp: how far a foot goes forward and back (m)
export const STRIDE = { len: 1.1, most: 0.3, lift: 0.14, bob: 0.035 };
export const strideStep = (phase, speed, dt) => phase + Math.PI * speed * dt / (STRIDE.len / 2);
export const strideAmp = speed => Math.min(STRIDE.most, 0.06 + speed * 0.07);

/* ---------- swords ---------- */
// the body through a swing: u is how far through the arc (0 at the press, 1 at its end), after it the seconds since it ended.
// The shoulders are wound against the sweep as it starts (the anticipation), unwind through it and carry on past the end (the follow-through),
// then settle. Radians round the body's up; positive is the way the blade sweeps
export const SWING = { twist: 0.38, after: 0.26 };
export function swingTwist(u, since = -1) {
  if (since >= 0) { const v = since / SWING.after; return v >= 1 ? 0 : SWING.twist * 1.15 * (1 - smooth(v)); }
  u = clamp(u, 0, 1); return SWING.twist * (-1 + 2.15 * smooth(u));
}
// the blade after the swing: how much of the swing's last direction is left in it, from 1 at the end to 0; it goes a little past the hand's own line before it settles (a follow-through)
export function followBlade(since) { const v = since / SWING.after; if (!(v >= 0) || v >= 1) return 0; return (1 - v) * (1 - v) * (1 + 0.6 * Math.sin(v * Math.PI)); }
// a short kick that dies: a clash's recoil, a guard's brace, a hit in the hand. t: seconds since, dur: how long it lasts. 0 to 1 and back
export function kick(t, dur) { if (!(t >= 0) || t >= dur) return 0; const u = t / dur; return Math.sin(Math.min(1, u * 4) * Math.PI / 2) * (1 - u) * (1 - u); }

/* ---------- the upper body's secondary motion ---------- */
// the torso through a cut: a small draw-back as it starts, a crunch forward into it at the bite, and a settle after. u: how far through the cut (0 to 1);
// since: seconds after it ended (-1 while it runs). Radians of pitch, + forward
export const CUTLEAN = { back: 0.1, into: 0.32, after: 0.4 };
export function cutLean(u, since = -1) {
  if (since >= 0) { const v = since / CUTLEAN.after; return v >= 1 ? 0 : CUTLEAN.into * (1 - smooth(v)) * (1 + 0.25 * Math.sin(v * Math.PI)); }
  u = clamp(u, 0, 1); return u < 0.25 ? -CUTLEAN.back * Math.sin(u / 0.25 * Math.PI / 2) : -CUTLEAN.back + (CUTLEAN.into + CUTLEAN.back) * smooth((u - 0.25) / 0.75);
}
// a push or a jump leans the whole body into its new line, head first and the legs trailing, and comes back. t: seconds since. Radians
export const PUSHLEAN = { most: 0.5, dur: 0.6 };
export const pushLean = t => PUSHLEAN.most * kick(t, PUSHLEAN.dur);
// a landing's weight in the upper body: it folds over the knees as they take it (the legs' fold, 0 to 1), radians of pitch
export const LANDFOLD = 0.36;
// a body at rest in the air is never quite still: a slow breath and a drift, different for each soldier. Radians of pitch and roll
export function idleFloat(t, seed, out = { pitch: 0, roll: 0 }) { out.pitch = 0.04 * Math.sin(t * 1.7 + seed * 1.3); out.roll = 0.03 * Math.sin(t * 0.9 + seed * 2.1); return out; }
// the hands are weights on the ends of the arms: they trail a turn or a shove and catch up a little past where they belong (an underdamped spring on each hand),
// and the force a body feels (m/s², without gravity) pushes them the other way, never more than `most` metres
export const HANDLAG = { omega: 15, zeta: 0.45, per: 0.006, most: 0.18 };
export function handDrag(out, acc) {
  out.x = -acc.x * HANDLAG.per; out.y = -acc.y * HANDLAG.per; out.z = -acc.z * HANDLAG.per;
  const l = Math.hypot(out.x, out.y, out.z); if (l > HANDLAG.most) { const k = HANDLAG.most / l; out.x *= k; out.y *= k; out.z *= k; } return out;
}
// the head: it turns toward what it looks at (a point in the body's frame: X right, Y up, Z ahead) before the body does, inside a neck's range. out: [yaw, pitch] radians,
// yaw + toward X, pitch + down (as a turn about X). Behind the shoulder it turns as far as it can and no further
export const LOOK = { yaw: 0.8, pitch: 0.5, omega: 11, zeta: 0.65, far: 22, lead: 0.12 };
export function lookAngles(d, out = [0, 0]) {
  const h = Math.hypot(d.x, d.z); if (h + Math.abs(d.y) < 1e-6) { out[0] = out[1] = 0; return out; }
  out[0] = clamp(Math.atan2(d.x, d.z), -LOOK.yaw, LOOK.yaw); out[1] = clamp(-Math.atan2(d.y, h), -LOOK.pitch, LOOK.pitch); return out;
}

/* ---------- the camera ---------- */
// a hit-pause: the camera holds still for a few frames when a blade bites (the sim does not stop). ms: how long
export const HITPAUSE = 42;
// a slight roll into a hard turn: lat is the sideways force felt (m/s², + to the right). Radians, + banks to the right, never past `most`
export const BANK = { most: 0.065, per: 0.0045, omega: 3.5 };
export const bankOf = lat => clamp(lat * BANK.per, -BANK.most, BANK.most);
// the hands in first person: they lag behind a fast turn and settle. rate: how fast the view turns (rad/s) about its up and its right. Metres, never past `most`
export const SWAY = { per: 0.014, most: 0.05, omega: 11, zeta: 0.6 };
export const swayOf = rate => clamp(-rate * SWAY.per, -SWAY.most, SWAY.most);
// the walk's bob in first person: sideways and up (m) at a phase of the stride
export function bob(phase, k, out = { x: 0, y: 0 }) { out.x = Math.sin(phase) * 0.012 * k; out.y = -Math.abs(Math.cos(phase)) * 0.016 * k; return out; }

/* ---------- giants ---------- */
// a giant going down: it tips over its feet like a tree, slowly and then fast, lands at 1 with a jolt, gives a little and lies still. t: seconds since. 0 standing, 1 flat
export const GFALL = { T: 1.25 };
export function giantFall(t) {
  if (!(t > 0)) return 0; const T = GFALL.T; if (t < T) { const u = t / T; return u * u * u; }
  const a = t - T; return 1 - 0.05 * Math.exp(-a * 6) * Math.abs(Math.sin(a * 14));
}
// a twitch: a small snap of the head, [roll-ish, pitch] radians, as big as `amount` (0 to 1) says; `seed` picks it (the client's own: never the rules' random)
export function twitchAt(seed, amount, out) { const r1 = Math.sin(seed * 12.9898) * 43758.5453, r2 = Math.sin(seed * 78.233) * 12543.1, a = r1 - Math.floor(r1) - 0.5, b = r2 - Math.floor(r2) - 0.5;
  out[0] = a * 0.7 * amount; out[1] = b * 0.4 * amount; return out; }
