// How a rope looks: a chain of points from the hand to what it holds. Drawing only: the rules (sim/line.js, sim/gravity.js) know a rope as a length and a straight line, catch at once and let go at once,
// and nothing here is read back by them. A rope is thrown (it flies out with a loose wave behind its end), then held (taut: straight, with a shiver as it snaps tight; slack: a chain that hangs, or floats
// where there is no gravity), then let go (it whips back, falls or drifts, and thins away). No DOM and no renderer, so node --test runs it. Numbers in flat arrays: nothing is made in a frame.
export const ROPE = {
  n: 18, step: 1 / 120, most: 12, // points of a chain; the fixed step; at most this many steps a frame (a stalled page catches up no further)
  fly: 240, flyMin: 0.12, flyMax: 0.2, // the throw: metres a second, and the least and most seconds it takes
  wave: 0.028, waveMost: 0.75, turns: 1.7, // the wave behind the end: its height as a share of the length, metres at most, and how many turns of it
  omega: 58, zeta: 0.16, // a taut rope's shiver
  slackIn: 0.12, slackOut: 0.05, // metres to spare before it hangs, and under which it is taut again
  gone: 1.05, thin: 0.35, whip: 5.5, curl: 2.4, drag: 0.8, carry: 0.2, fall: 2, // let go: seconds until it is gone, the last of them it thins over, the recoil and the loose curl (m/s), the air, how much of the hand's speed it keeps, and how many times heavier than the room it falls (it has a second to be seen falling in)
};
const N = ROPE.n;
export const newRope = () => ({ mode: 'off', p: new Float64Array(N * 3), q: new Float64Array(N * 3), o: new Float64Array(N * 3), w: new Float64Array(N * 3), len: 0, t: 0, T: 0, acc: 0, slack: false, g: 0, h: [0, 0, 0], e: [0, 0, 0], s: [1, 0, 0], u: [0, 1, 0], pin: 0, thick: 1, c: new Float64Array(N * 4), look: 0 });
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const put = (to, a) => { to[0] = a[0]; to[1] = a[1]; to[2] = a[2]; };
// two directions square to the way from a to b, into r.s (sideways) and r.u (the upward one)
function across(r, a, b) {
  let x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2]; const l = Math.hypot(x, y, z); if (l < 1e-6) { x = 0; y = 1; z = 0; } else { x /= l; y /= l; z /= l; }
  let sx = z, sy = 0, sz = -x, m = Math.hypot(sx, sz); if (m < 0.05) { sx = 1; sy = -x * y; sz = 0; sx -= x * x; sz -= x * z; m = Math.hypot(sx, sy, sz); } sx /= m; sy /= m; sz /= m;
  r.s[0] = sx; r.s[1] = sy; r.s[2] = sz; r.u[0] = y * sz - z * sy; r.u[1] = z * sx - x * sz; r.u[2] = x * sy - y * sx; if (r.u[1] < 0) for (let k = 0; k < 3; k++) r.u[k] = -r.u[k];
}
// every point on the straight way from the hand to the end, plus its own offset
function lay(r) { for (let i = 0; i < N; i++) { const f = i / (N - 1); for (let k = 0; k < 3; k++) r.p[i * 3 + k] = r.h[k] + (r.e[k] - r.h[k]) * f + r.o[i * 3 + k]; } ends(r, true, true); }
// a rope leaves the hand (thrown) or is simply there, taut (one first seen when it was already out)
export function startRope(r, hand, end, thrown = true) {
  put(r.h, hand); put(r.e, end); r.len = dist(hand, end); r.t = r.acc = 0; r.T = Math.max(ROPE.flyMin, Math.min(ROPE.flyMax, r.len / ROPE.fly)); r.slack = false; r.thick = 1; r.o.fill(0); r.w.fill(0); across(r, hand, end);
  if (thrown) { r.mode = 'throw'; throwPose(r); } else { r.mode = 'held'; lay(r); } r.q.set(r.p); return r;
}
// where the thrown rope is: its end x of the way there, fast at first, and behind it a wave that runs down the rope and dies as the rope pulls out
function throwPose(r) {
  const x = Math.min(1, r.t / r.T), out = 1 - (1 - x) ** 1.5, a = Math.min(ROPE.waveMost, r.len * ROPE.wave) * (1 - 0.72 * x * x);
  for (let i = 0; i < N; i++) { const f = i / (N - 1), e = Math.sin(Math.PI * f) * (0.3 + 0.9 * f) * a, ph = Math.PI * 2 * (f * ROPE.turns - x * 1.4), c = Math.sin(ph) * e, d = Math.cos(ph) * e * 0.55;
    for (let k = 0; k < 3; k++) { const j = i * 3 + k, v = i && i < N - 1 ? c * r.u[k] + d * r.s[k] : 0; r.o[j] = v; r.p[j] = r.h[k] + (r.e[k] - r.h[k]) * f * out + v; } }
}
/* one frame of a rope in the hand. hand, end: where its two ends are now (the end: what it holds, or the nearest bend); spare: metres of rope more than the way between them; g: gravity, m/s2 down */
export function stepRope(r, dt, hand, end, spare = 0, g = 0) {
  if (!(dt > 0)) dt = 0; const moved = dist(end, r.e), hx = hand[0] - r.h[0], hy = hand[1] - r.h[1], hz = hand[2] - r.h[2], jump = moved > 1.5 || Math.hypot(hx, hy, hz) > 4 + dt * 80; r.t += dt; r.g = g;
  put(r.h, hand); put(r.e, end); const d = dist(hand, end); r.len = d + Math.max(0, spare);
  if (r.mode === 'throw') { across(r, hand, end); throwPose(r); if (r.t < r.T) return r; r.mode = 'held'; r.w.fill(0); }
  if (jump) { r.o.fill(0); r.w.fill(0); r.slack = false; } // (it bent round a corner, or its owner was put somewhere else: the straight run starts afresh)
  const was = r.slack; r.slack = spare > (was ? ROPE.slackOut : ROPE.slackIn);
  r.acc = Math.min(r.acc + dt, ROPE.most * ROPE.step); 
  if (!r.slack) { // taut: each point swings about its own place on the straight way, and settles
    if (was) for (let i = 1; i < N - 1; i++) { const f = i / (N - 1); for (let k = 0; k < 3; k++) { const j = i * 3 + k; r.o[j] = r.p[j] - (r.h[k] + (r.e[k] - r.h[k]) * f); r.w[j] = 0; } }
    const K = ROPE.omega * ROPE.omega, C = 2 * ROPE.zeta * ROPE.omega; while (r.acc >= ROPE.step) { r.acc -= ROPE.step; for (let j = 3; j < N * 3 - 3; j++) { r.w[j] += (-K * r.o[j] - C * r.w[j]) * ROPE.step; r.o[j] += r.w[j] * ROPE.step; } }
    lay(r); r.q.set(r.p); return r; }
  if (!was) { lay(r); const s = ROPE.step / Math.max(dt, ROPE.step); for (let i = 0; i < N; i++) { const f = 1 - i / (N - 1); // it goes on the way it was carried, and a rope with nothing to pull it down is given a first bow to float into
      r.q[i * 3] = r.p[i * 3] - hx * f * s; r.q[i * 3 + 1] = r.p[i * 3 + 1] - hy * f * s; r.q[i * 3 + 2] = r.p[i * 3 + 2] - hz * f * s; const b = Math.sin(Math.PI * f) * 0.6 * ROPE.step; for (let k = 0; k < 3; k++) r.q[i * 3 + k] -= (r.s[k] * 0.7 + r.u[k] * 0.4) * b * (g > 0 ? 0.3 : 1); } }
  while (r.acc >= ROPE.step) { r.acc -= ROPE.step; chain(r, true, true, 0.8); } ends(r, true, true); return r;
}
function ends(r, a, b) { const m = N * 3 - 3; for (let k = 0; k < 3; k++) { if (a) r.p[k] = r.q[k] = r.h[k]; if (b) r.p[m + k] = r.q[m + k] = r.e[k]; } }
// one step of the free chain. a, b: is the hand's end held, is the far one
function chain(r, a, b, drag) {
  const p = r.p, q = r.q, keep = 1 - drag * ROPE.step, fall = r.g * ROPE.step * ROPE.step, rest = r.len / (N - 1);
  for (let j = 0; j < N * 3; j++) { const v = p[j]; p[j] += (v - q[j]) * keep - (j % 3 === 1 ? fall : 0); q[j] = v; }
  for (let n = 0; n < 10; n++) { ends(r, a, b);
    for (let s = 0; s < N - 1; s++) { const i = (n & 1 ? N - 2 - s : s) * 3, x = p[i + 3] - p[i], y = p[i + 4] - p[i + 1], z = p[i + 5] - p[i + 2], l = Math.hypot(x, y, z); if (l < 1e-9) continue;
      const c = (l - rest) / l * (l > rest ? 0.5 : 0.04); p[i] += x * c; p[i + 1] += y * c; p[i + 2] += z * c; p[i + 3] -= x * c; p[i + 4] -= y * c; p[i + 5] -= z * c; } } ends(r, a, b); // (it pulls when stretched and hardly pushes when bunched, as a rope does)
}
/* let go: the whole of it, from the hand past every bend (path: the points of its straight runs, hand first), becomes one loose chain. vel: the hand's speed. rnd: the drawing's dice.
   Under gravity the far end stays where it caught and the rope drops from it; with none it comes away too, and the curl it is left with carries it off */
export function letGo(r, path, vel, g = 0, rnd = Math.random) {
  if (r.mode === 'throw' || path.length < 2) { r.len = Math.max(0.01, dist(r.h, [r.p[N * 3 - 3], r.p[N * 3 - 2], r.p[N * 3 - 1]])); put(r.e, [r.p[N * 3 - 3], r.p[N * 3 - 2], r.p[N * 3 - 1]]); }
  else if (path.length > 2) { let all = 0; for (let i = 1; i < path.length; i++) all += dist(path[i - 1], path[i]); let k = 1, gone = 0, run = dist(path[0], path[1]);
    for (let i = 0; i < N; i++) { const at = all * i / (N - 1); while (k < path.length - 1 && at > gone + run) { gone += run; k++; run = dist(path[k - 1], path[k]); } const f = run > 1e-9 ? Math.min(1, (at - gone) / run) : 0; for (let c = 0; c < 3; c++) r.p[i * 3 + c] = path[k - 1][c] + (path[k][c] - path[k - 1][c]) * f; }
    r.len = all; put(r.e, path[path.length - 1]); }
  put(r.h, [r.p[0], r.p[1], r.p[2]]); across(r, r.h, r.e); const L = Math.max(dist(r.h, r.e), 1e-6), dx = (r.e[0] - r.h[0]) / L, dy = (r.e[1] - r.h[1]) / L, dz = (r.e[2] - r.h[2]) / L, S = ROPE.step, turn = rnd() * 6.283, side = rnd() < 0.5 ? -1 : 1;
  const back = ROPE.whip * Math.min(1, L / 12); // (a short one has little to spring back with)
  for (let i = 0; i < N; i++) { const f = 1 - i / (N - 1), f2 = f * f, w = ROPE.curl * (0.35 + 0.65 * f) * Math.min(1, L / 8), ph = turn + side * f * 7.5, a = Math.sin(ph) * w * (i === N - 1 ? 0 : 1), b = Math.cos(ph) * w * 0.8 * (i === N - 1 ? 0 : 1), j = i * 3;
    r.q[j] = r.p[j] - (dx * back * f2 + vel[0] * ROPE.carry * f + r.s[0] * a + r.u[0] * b) * S; r.q[j + 1] = r.p[j + 1] - (dy * back * f2 + vel[1] * ROPE.carry * f + r.s[1] * a + r.u[1] * b) * S; r.q[j + 2] = r.p[j + 2] - (dz * back * f2 + vel[2] * ROPE.carry * f + r.s[2] * a + r.u[2] * b) * S; }
  r.c.fill(0); r.look = 0; r.mode = 'free'; r.t = r.acc = 0; r.g = g * ROPE.fall; r.pin = g > 0 ? 9 : 0.12; r.thick = 1; return r;
}
/* what a falling rope meets. near(x, y, z, n): metres from a point to the nearest surface, less than nothing inside one, and the way out of it into n. Asking is the dear part, so a frame asks for one point in
   LIE.every and keeps the answer as a flat piece of wall (r.c: its normal, and how far along it) until that point's next turn, a twentieth of a second later */
export const LIE = { every: 3, far: 1.6, off: 0.025, slide: 0.93 }, _ln = [0, 0, 0]; // (far: a surface no point can come to before it is asked again; off: how high it lies; slide: what is left of its speed along the surface, a step)
function feel(r, near) { for (let i = r.look; i < N; i += LIE.every) { const j = i * 3, c = i * 4, d = near(r.p[j], r.p[j + 1], r.p[j + 2], _ln); if (!(d < LIE.far)) { r.c[c] = r.c[c + 1] = r.c[c + 2] = 0; continue; }
  r.c[c] = _ln[0]; r.c[c + 1] = _ln[1]; r.c[c + 2] = _ln[2]; r.c[c + 3] = _ln[0] * r.p[j] + _ln[1] * r.p[j + 1] + _ln[2] * r.p[j + 2] - d; } r.look = (r.look + 1) % LIE.every; }
function rest(r, held) { for (let i = 0; i < (held ? N - 1 : N); i++) { const j = i * 3, c = i * 4, x = r.c[c], y = r.c[c + 1], z = r.c[c + 2]; if (!x && !y && !z) continue; const p = r.p, q = r.q, in_ = r.c[c + 3] + LIE.off - (x * p[j] + y * p[j + 1] + z * p[j + 2]); if (in_ <= 0) continue;
  const vx = p[j] - q[j], vy = p[j + 1] - q[j + 1], vz = p[j + 2] - q[j + 2], v = vx * x + vy * y + vz * z; p[j] += x * in_; p[j + 1] += y * in_; p[j + 2] += z * in_; // (out of it, and what it had going in is gone: it lies down, or slides on along it)
  q[j] = p[j] - (vx - x * v) * LIE.slide; q[j + 1] = p[j + 1] - (vy - y * v) * LIE.slide; q[j + 2] = p[j + 2] - (vz - z * v) * LIE.slide; } }
// one frame of a rope nobody holds. false once it is gone. near: what is round it (none: it falls through everything)
export function stepFree(r, dt, near = null) {
  if (r.mode !== 'free') return false; r.t += Math.max(0, dt || 0); if (r.t >= ROPE.gone) { r.mode = 'off'; return false; } if (near) feel(r, near);
  r.acc = Math.min(r.acc + Math.max(0, dt || 0), ROPE.most * ROPE.step); while (r.acc >= ROPE.step) { r.acc -= ROPE.step; chain(r, false, r.t < r.pin, ROPE.drag); if (near) rest(r, r.t < r.pin); }
  r.thick = Math.min(1, (ROPE.gone - r.t) / ROPE.thin); return true;
}
/* the tail under the fist: a short end that hangs from the hand (or trails, with no gravity), a point on a string. T: { p, q, on }. Its tip into T.p */
export const TAIL = { len: 0.42 }, newTail = () => ({ p: [0, 0, 0], q: [0, 0, 0], h: [0, 0, 0], on: false, acc: 0 });
export function stepTail(T, dt, hand, dir, g = 0) {
  if (!T.on || dist(hand, T.h) > 4 + 80 * dt) { T.on = true; T.acc = 0; for (let k = 0; k < 3; k++) T.p[k] = T.q[k] = hand[k] - dir[k] * TAIL.len * 0.7 - (g > 0 && k === 1 ? TAIL.len * 0.7 : 0); hang(T, hand); put(T.q, T.p); put(T.h, hand); return T; }
  // (stepped in the hand's own frame, and pushed only a little by the hand's speed: at 30 m/s a tail that trailed as the air would have it would stand straight out behind him)
  const vx = dt > 0 ? (hand[0] - T.h[0]) / dt : 0, vy = dt > 0 ? (hand[1] - T.h[1]) / dt : 0, vz = dt > 0 ? (hand[2] - T.h[2]) / dt : 0; for (let k = 0; k < 3; k++) { const m = hand[k] - T.h[k]; T.p[k] += m; T.q[k] += m; } put(T.h, hand); T.acc = Math.min(T.acc + Math.max(0, dt), ROPE.most * ROPE.step);
  const S = ROPE.step, S2 = S * S, ax = -vx * 0.35 - (g > 0 ? 0 : dir[0] * 6), ay = -vy * 0.35 - (g > 0 ? 9.8 : dir[1] * 6), az = -vz * 0.35 - (g > 0 ? 0 : dir[2] * 6);
  while (T.acc >= S) { T.acc -= S; const a = [ax, ay, az]; for (let k = 0; k < 3; k++) { const v = T.p[k]; T.p[k] += (v - T.q[k]) * 0.975 + a[k] * S2; T.q[k] = v; } hang(T, hand); } hang(T, hand); return T;
}
function hang(T, hand) { const l = dist(T.p, hand); if (l < 1e-6) { T.p[1] = hand[1] - TAIL.len; return; } const k = TAIL.len / l; for (let c = 0; c < 3; c++) T.p[c] = hand[c] + (T.p[c] - hand[c]) * k; }

/* which arm a rope is on: 1 the right, -1 the left. free: the hand with nothing in it, or 0 when both are empty. Two empty hands have a rope each. With a weapon out the empty hand has the rope, whichever it was thrown as;
   of two it has its own side's, and the other is made fast round the wrist of the weapon's arm, so the weapon stays where it was and the two never cross before his eyes */
export const ropeArm = (l, other, free) => !free ? l.side : !other || l.side === free ? free : -free;
export const inFist = (arm, free) => !free || arm === free;
// a hand held up along its rope (T, in the body's frame) goes round the head, not into it: before the face, or past his own ear (side: which way that is) when the rope goes back
export const HEAD = { y: 0.74, r: 0.27 };
export function clearHead(T, side, back) { const x = T.x, y = T.y - HEAD.y, z = T.z, r2 = HEAD.r * HEAD.r; if (x * x + y * y + z * z >= r2) return T; if (back) T.x = side * Math.sqrt(Math.max(0, r2 - y * y - z * z)); else T.z = Math.sqrt(Math.max(0, r2 - x * x - y * y)); return T; }

/* the body on a rope hangs from its hand: its up tips toward the rope (dir: from the body to where the rope goes, unit). Into out, as motion.js leanOf has it: the way the up tips, square to it, times the angle.
   A rope that goes down (he has flown over what it holds) pulls nobody upside down: there the arm follows the rope and the body lets it */
export const HANG = { share: 0.82, most: 1.05, loose: 0.55, looseMost: 0.75, legs: 0.015, legsMost: 0.26, omega: 5.2, zeta: 0.34 };
export function hangLean(out, dir, up, g) {
  const c = Math.max(-1, Math.min(1, dir.x * up.x + dir.y * up.y + dir.z * up.z)); out.x = dir.x - up.x * c; out.y = dir.y - up.y * c; out.z = dir.z - up.z * c; const l = Math.hypot(out.x, out.y, out.z); if (l < 1e-4) { out.x = out.y = out.z = 0; return out; }
  const w = Math.max(0, Math.min(1, (c + 0.5) / 0.6)), a = Math.min(g > 0 ? HANG.most : HANG.looseMost, Math.acos(c) * (g > 0 ? HANG.share : HANG.loose)) * w; out.x *= a / l; out.y *= a / l; out.z *= a / l; return out;
}
