// A body with weight on its feet (the rooms whose row has a run: src/sim/moves.js, run): how he stands, runs, sprints, brakes, turns and jumps. The bones are posed from the ground up:
// a foot that comes down is put on a place of the street and stays on it, whatever he does over it, until it leaves; its heel comes up as the leg runs out behind; the other swings through. How fast the feet follow each
// other goes with the ground he covers. The trunk leans by what pushes him: forward as he gathers speed and in a sprint, back as he brakes, into a turn. groundpose.js asks for all of it, and main.js reads
// the same steps for the eye's bob and for the sounds, so what he sees, hears and shows is one body. No renderer: a test can run it.
//   lengths in m, angles in rad, speeds in m/s. A foot is known by its ball, which is what stands; the ankle is worked out from it. Places are in the room; what goes to the bones is in the body's frame (X side, Y head, Z chest)
import * as THREE from 'three';

// cycle: [speed, the way of two steps]. ahead, back: how far before and behind the hips the ball of a foot comes down and leaves; brake: what a hard stop adds to the first and takes from the second. share: at most this much of a cycle a foot is down
// swing: the ankle's way through the air at a sprint, [share, ahead of the hips, height]; size: [speed, how much of its length, how much of its height]. pitch: [share, how far the toes point down]
// ball: from the ankle to the ball. sole: the ankle's height over the street. leg: the longest a leg gets, and heel the most a foot tips up on its ball for it. track: half the feet's distance apart, standing and running
// low: how far the hips are under a straight stand: standing, running, more in a sprint, more as he brakes; bob: how far they go up and down with each step. settle: a foot farther than this from where it stands takes a step home, in time s, high m
export const GAIT_W = { still: 0.3, cycle: [[0, 0.7], [3.5, 2.5], [7, 4.4], [11, 5.5]], ahead: 0.36, back: 0.44, brake: [0.16, 0.24], share: 0.62,
  swing: [[0, -0.54, 0.12], [0.13, -0.66, 0.33], [0.27, -0.46, 0.54], [0.42, -0.04, 0.53], [0.56, 0.3, 0.47], [0.7, 0.52, 0.39], [0.82, 0.58, 0.25], [0.92, 0.44, 0.08], [1, 0.21, 0]],
  size: [[0, 0.3, 0.14], [2, 0.5, 0.22], [3.5, 0.62, 0.34], [7, 0.84, 0.72], [11, 1, 1]], pitch: [[0, 0.9], [0.2, 1.25], [0.42, 0.9], [0.62, 0.35], [0.8, -0.15], [0.92, -0.2], [1, 0]],
  ball: 0.14, sole: 0.1, leg: 0.832, heel: 1.15, track: [0.14, 0.075], low: [0.05, 0.05, 0.025, 0.07], bob: 0.03, settle: [0.12, 0.2, 0.06],
  // tilt: the whole body, by the push he feels (a share of it over gravity's 20) and by the pace, at most; lean: the trunk over the hips, standing, running, more in a sprint, less as he brakes. hips: how much of the way to where he goes they turn
  tilt: { push: 0.45, run: 0.02, sprint: 0.09, most: 0.3 }, lean: [0.04, 0.05, 0.26, -0.18], hips: 0.7,
  // a jump: the ankles in the body's frame [out, up, ahead], [the leg that pushed, the one that leads], as he leaves, near the top, and before the ground; with no speed both legs do the same. rise: the speed up a jump leaves with
  rise: 6.5, off: [[0.1, -0.87, -0.36], [0.12, -0.52, 0.32]], top: [[0.13, -0.5, -0.24], [0.13, -0.4, 0.36]], reach: [[0.13, -0.66, -0.1], [0.11, -0.82, 0.42]], still2: { off: [0.12, -0.9, -0.05], top: [0.15, -0.55, 0.16], reach: [0.15, -0.88, 0.07] }, fall: [0.14, -0.74, 0.08],
  // the hands [out, up, ahead]: ahead and behind at a run and at a sprint, and how far they come down between. held: with a sword or a pistol in it. cross: a long gun in a sprint, low across the body, and the way its muzzle points
  hand: { run: [[0.25, 0.3, 0.3], [0.35, 0.1, -0.2]], sprint: [[0.17, 0.47, 0.38], [0.37, 0.12, -0.34]], dip: 0.1, hang: [0.35, -0.07, 0.06], held: 0.7, brake: [0.46, 0.14, 0.24], air: [0.42, 0.1, 0.2], close: [0.22, 0.14, 0.3] },
  cross: { at: [0.17, 0.09, 0.26], way: [-0.72, -0.3, 0.62], sway: [0.025, 0.02] },
  // the slide: faster over the ground than anyone runs (from, all of it by to: m/s; he has let go of a rope low) no foot steps. Both skid on ahead of him, one before the other [out, ahead], the hips down (low, m) and back (tilt), until he has the speed to run it out
  skid: { from: 18, to: 22, feet: [[0.14, 0.2], [0.13, 0.56]], low: 0.17, tilt: 0.34, toe: -0.12 },
  // the eye: [up and down, roll] at a run, and more in a sprint; a landing: the dip a m/s of fall over from, at most, the time down and the time back; wide: [m/s, degrees the view widens in a sprint]
  eye: { bob: [0.013, 0.007], roll: [0.0035, 0.0035], dip: { from: 3, per: 0.012, most: 0.15, down: 0.07, back: 0.18 }, wide: [[9, 4], [16, 9]] } };

export const HIPS = [new THREE.Vector3(-0.1, -0.06, 0), new THREE.Vector3(0.1, -0.06, 0)];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, frac = x => x - Math.floor(x), to = (dt, r) => 1 - Math.exp(-dt * r), UP = V(0, 1, 0), TAU = Math.PI * 2;
const _a = V(), _b = V(), _c = V(), _h = V(), _f = V(), _s = V(), _u = V(), _t = V(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _out = [0, 0];
// a line through points [x, y, ...], straight between them
function along(K, x, c = 1) { let j = 0; while (j < K.length - 2 && x > K[j + 1][0]) j++; const A = K[j], B = K[j + 1]; return A[c] + (B[c] - A[c]) * clamp((x - A[0]) / (B[0] - A[0]), 0, 1); }
// the swing at share v, a smooth line through its points
function swingAt(v) { const K = GAIT_W.swing; let j = 0; while (j < K.length - 2 && v > K[j + 1][0]) j++; const A = K[j], B = K[j + 1], P = K[j - 1] || A, N = K[j + 2] || B, h = B[0] - A[0], t = clamp((v - A[0]) / h, 0, 1), t2 = t * t, t3 = t2 * t;
  for (let c = 1; c < 3; c++) { const m0 = (B[c] - P[c]) / (B[0] - P[0]) * h, m1 = (N[c] - A[c]) / (N[0] - A[0]) * h; _out[c - 1] = (2 * t3 - 3 * t2 + 1) * A[c] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * B[c] + (t3 - t2) * m1; } return _out; }
export const weightCycle = speed => along(GAIT_W.cycle, speed);
const foot = () => ({ down: false, P: V(), T: V(0, 0, 1), rel: V(), from: V(), v0: 0, step: -1, pitch: 0, pitch0: 0, tip: 0, at: V() });
export const newWeight = () => ({ on: false, was: null, has: false, pos: V(), vel: V(), acc: V(), dir: V(0, 0, 1), speed: 0, pacing: 0, phase: 0, C: 1, st: 0.6, ah: GAIT_W.ahead, bk: GAIT_W.back, mv: 0, idle: 0, run: 0, drive: 0, brake: 0, skid: 0, crouch: 0, air: 0, airT: 0, hop: 0, lead: 1, vy: 0, tilt: V(), lean: GAIT_W.lean[0], hip: 0, low: GAIT_W.low[0], feet: [foot(), foot()], go: false, steps: [], scuffed: false, flat: 1,
  toe: [V(0, 0, 1), V(0, 0, 1)], sole: [V(0, 1, 0), V(0, 1, 0)] });
const u = (W, i) => frac(W.phase + i / 2);

// one frame of it. o: { pos, vel (the room's), q (the way he faces), mode ('ground', 'air' or null), pace (s.pace), crouch (0 to 1) }. What a foot does is told in W.steps: { k: 'step', how hard } and { k: 'scuff' }, for whoever plays the sounds (they take them out)
export function stepWeight(W, o, dt) {
  const G = GAIT_W, on = o.mode === 'ground'; if (!o.mode || !(dt > 0)) { if (!o.mode) { W.on = false; W.idle += dt; if (W.idle > 0.15) { W.has = false; W.was = null; } } return W; } W.idle = 0;
  _a.set(0, 0, 0); if (W.has) { _a.subVectors(o.pos, W.pos); _a.y = 0; if (_a.lengthSq() > 4) W.has = false; } const fresh = !W.has; if (fresh) { W.vel.copy(o.vel); W.acc.set(0, 0, 0); _a.set(0, 0, 0); for (const f of W.feet) f.down = false; }
  const ds = _a.length(); W.has = true; W.pos.copy(o.pos); W.on = on;
  _b.subVectors(o.vel, W.vel).divideScalar(dt); _b.y = 0; if (!on) _b.set(0, 0, 0); else if (_b.lengthSq() > 1600) _b.setLength(40); W.vel.copy(o.vel); W.acc.lerp(_b, to(dt, 13));
  _b.copy(o.vel); _b.y = 0; const v = W.speed = _b.length(); W.pacing = fresh ? v : W.pacing + (v - W.pacing) * to(dt, 22); /* (a wall stops him in a frame, his legs in a few) */ if (v > G.still) { _b.divideScalar(v); if (W.mv < 0.2) W.dir.copy(_b); else W.dir.applyAxisAngle(UP, clamp(Math.atan2(W.dir.z * _b.x - W.dir.x * _b.z, W.dir.dot(_b)) * to(dt, 20), -10 * dt, 10 * dt)); }
  const moving = on && v > G.still; W.go = moving; W.mv += ((moving ? 1 : 0) - W.mv) * to(dt, 12); W.run += (clamp((v - 1) / 5, 0, 1) * (on ? 1 : 0.6) - W.run) * to(dt, 12); W.crouch += ((on ? o.crouch : 0) - W.crouch) * to(dt, 12);
  W.drive += ((o.pace === 2 && on || !on && W.drive > 0.4 && v > 7.5 ? clamp((v - 5) / 4, 0.3, 1) : 0) - W.drive) * to(dt, 7);
  const back = -W.acc.dot(W.dir); W.brake += ((on ? clamp((back - 6) / 14, 0, 1) * clamp(v / 2.5, 0, 1) : 0) - W.brake) * to(dt, 14);
  if (W.brake > 0.5 && v > 4.5) { if (!W.scuffed) { W.scuffed = true; W.steps.push({ k: 'scuff', hard: clamp(v / 11, 0, 1) }); } } else if (W.brake < 0.2) W.scuffed = false;
  { const K = G.skid, want = on ? sm((v - K.from) / (K.to - K.from)) : 0; W.skid = on && W.was !== 'ground' ? want : W.skid + (want - W.skid) * to(dt, 12); if (W.skid < 0.005) W.skid = 0; }
  // the hips turn some of the way to where he goes; going back they turn the other way, and he runs backward
  { _c.set(0, 0, 1).applyQuaternion(o.q); const a = Math.atan2(_c.z * W.dir.x - _c.x * W.dir.z, _c.x * W.dir.x + _c.z * W.dir.z), b = Math.abs(a) > 1.9 ? a - Math.sign(a) * Math.PI : a; W.hip += ((v > G.still ? b * G.hips * W.mv : 0) - W.hip) * to(dt, 9); }
  // the trunk: over the feet by what pushes him, and by the pace
  _t.copy(W.acc).multiplyScalar(G.tilt.push / 20).addScaledVector(W.dir, G.tilt.run * W.run + G.tilt.sprint * W.drive); { const l = _t.length(); if (l > G.tilt.most) _t.multiplyScalar(G.tilt.most / l); if (W.skid) _t.multiplyScalar(1 - W.skid).addScaledVector(W.dir, -G.skid.tilt * W.skid); } W.tilt.lerp(_t, to(dt, 9));
  { const L = G.lean, ahead = (_c.x * W.dir.x + _c.z * W.dir.z) > -0.3 ? 1 : -0.3; W.lean += (L[0] + (L[1] * W.run + L[2] * W.drive) * ahead + L[3] * W.brake + (on ? 0 : 0.08 * clamp(o.vel.y / 5, 0, 1)) - W.lean) * to(dt, 9); }
  W.low += (G.low[0] + G.low[1] * W.run + G.low[2] * W.drive + G.low[3] * W.brake + G.skid.low * W.skid - W.low) * to(dt, 14);
  W.C = weightCycle(W.pacing) * (1 - 0.1 * W.crouch); W.ah = G.ahead + G.brake[0] * W.brake; W.bk = G.back - G.brake[1] * W.brake - 0.2 * W.crouch; W.ah += 0.06 * W.crouch; W.st = Math.min((W.ah + W.bk) / W.C, G.share); { const k = W.st * W.C / (W.ah + W.bk); W.ah *= k; W.bk *= k; }
  const F = W.feet, land = on && W.was === 'air', leave = !on && W.was === 'ground';
  if (leave) { W.hop = o.vel.y > 2 ? 1 : 0; W.airT = 0; const a0 = F[0].rel.dot(W.dir), a1 = F[1].rel.dot(W.dir); W.lead = F[0].down !== F[1].down ? F[0].down ? 1 : 0 : a0 > a1 ? 0 : 1; for (const f of F) { f.from.copy(f.at); f.pitch0 = f.pitch; f.down = false; f.step = -1; } }
  else if (!on && W.was === null) { W.hop = 0; W.airT = 1; }
  if (!on) { W.airT += dt; W.vy = o.vel.y; } W.air += ((on ? 0 : 1) - W.air) * to(dt, 14);
  if (on && (fresh || land || W.was !== 'ground')) { // he comes down: running, on the leg that leads, and the run goes on from there; standing, on both
    if (moving) { const l = land ? W.lead : 1, x = land ? clamp(F[l].rel.dot(W.dir) + G.ball, 0, W.ah) : W.ah; W.phase = (W.ah - x) / W.C + l / 2; put(W, l, o, x); if (u(W, 1 - l) < W.st) put(W, 1 - l, o, null, true); else lift(W, 1 - l); } else for (let i = 0; i < 2; i++) { put(W, i, o, null, land); } W.moved = moving; }
  else if (on) {
    if (moving && !W.moved) { // from a stand: the foot that is farther back steps out first
      const l = F[0].rel.dot(W.dir) > F[1].rel.dot(W.dir) ? 0 : 1, x = F[l].rel.dot(W.dir) + G.ball; if (!F[l].down) put(W, l, o, x, true); F[l].step = -1; W.phase = clamp((W.ah - x) / W.C, 0, W.st * 0.9) + l / 2; if (!F[1 - l].down) { if (u(W, 1 - l) < W.st) put(W, 1 - l, o, null, true); else lift(W, 1 - l); } W.moved = true; }
    else if (moving) W.phase += ds / W.C * (F[0].down || F[1].down ? 1 : 1 + 1.2 * W.brake); /* (braking, the next foot comes down at once) */
    else if (W.moved) { W.moved = false; for (const f of F) if (!f.down) { f.step = 0; f.from.copy(f.rel); f.pitch0 = f.pitch; } }
    if (moving) for (let i = 0; i < 2; i++) { const p = u(W, i), f = F[i]; if (p < W.st) { if (!f.down && f.up) { put(W, i, o, W.ah - p * W.C); if (W.skid < 0.5) W.steps.push({ k: 'step', hard: (0.25 + 0.3 * W.run + 0.45 * W.drive) * (1 - 0.7 * W.crouch) }); } } else if (f.down) lift(W, i); else f.up = true; }
    else settle(W, o, dt);
  }
  W.was = o.mode; if (W.steps.length > 8) W.steps.splice(0, W.steps.length - 8); return W;
}
// the way his toes point and the way to his side, over the ground
const facing = (W, q) => { _f.set(0, 0, 1).applyQuaternion(q); _f.y = 0; if (_f.lengthSq() < 1e-6) _f.set(0, 0, 1); _f.normalize().applyAxisAngle(UP, W.hip); return _s.set(_f.z, 0, -_f.x); };
const trackOf = W => GAIT_W.track[0] + (GAIT_W.track[1] - GAIT_W.track[0]) * W.run + 0.04 * W.crouch;
// foot i comes down with its ball x ahead of the hips; x null: where a stand has it; here: where it is now
function put(W, i, o, x, here = false) { const f = W.feet[i]; facing(W, o.q); f.T.copy(_f); f.P.copy(o.pos); if (here && f.has) f.P.add(f.rel).addScaledVector(_f, GAIT_W.ball); else if (x == null) home(W, i, f.P); else f.P.addScaledVector(W.dir, x).addScaledVector(_s, (i ? 1 : -1) * trackOf(W)); f.P.y = 0; f.down = true; f.up = false; f.step = -1; f.has = true; }
const home = (W, i, out) => out.addScaledVector(_s, (i ? 1 : -1) * trackOf(W)).addScaledVector(_f, GAIT_W.ball * 0.6 + (i ? -0.05 : 0.05) + 0.12 * W.crouch * (i ? -1 : 1));
function lift(W, i) { const f = W.feet[i]; f.down = false; f.up = true; f.v0 = clamp((u(W, i) - W.st) / (1 - W.st), 0, 0.9); f.from.copy(f.rel); f.pitch0 = f.pitch; f.step = -1; }
// standing: a foot that is not where he stands takes a short step there, one at a time
function settle(W, o, dt) { const S = GAIT_W.settle; facing(W, o.q); for (let i = 0; i < 2; i++) { const f = W.feet[i], other = W.feet[1 - i];
  if (f.step >= 0) { f.step += dt / S[1]; if (f.step >= 1) { put(W, i, o, null); W.steps.push({ k: 'step', hard: 0.12 }); } }
  else if (f.down && other.down) { home(W, i, _a.copy(o.pos)); _a.sub(f.P); _a.y = 0; if (_a.length() > S[0] || f.T.dot(_f) < 0.86) { f.down = false; f.step = 0; f.from.copy(f.rel); f.pitch0 = f.pitch; break; } } } }

// the body's own turn: upright, and leaning by W.tilt. k: how much of it there is
export function weightTrunk(W, q, k, out) { _a.set(0, 1, 0).applyQuaternion(q); _b.copy(UP).add(W.tilt).normalize(); return out.copy(q).slerp(_q.setFromUnitVectors(_a, _b).multiply(q), k); }
// how far the hips are down now, with the step's own rise and fall
const midOf = W => W.ah / W.C;
const dipOf = W => Math.cos(2 * TAU * (W.phase - midOf(W)));
export const weightLow = (W, crouched = 0) => Math.max(W.low + (W.go ? GAIT_W.bob * dipOf(W) * W.run : 0), crouched);

/* the legs, for the bones. r: rig.js's legs (feet, poles, vel, sink, stride); q: the hips' turn; d: how far under the body's middle the ground is, or 0 in the air; k: how much of it there is; crouched: how far a crouch or a landing has him down (m) */
export function weightLegs(W, r, q, pos, d, k, crouched = 0) {
  const G = GAIT_W; _qi.copy(q).invert(); _f.set(0, 0, 1).applyQuaternion(q); _f.y = 0; _f.normalize(); _s.set(_f.z, 0, -_f.x);
  if (W.on && d) r.sink += (weightLow(W, crouched) - r.sink) * k; const sink = W.on && d ? r.sink : 0;
  for (let i = 0; i < 2; i++) { const f = W.feet[i], sx = i ? 1 : -1; if (W.idle) { r.feet[i].lerp(f.at, k); r.vel[i].multiplyScalar(1 - k); r.poles[i].lerp(_b.set(sx * 0.12, 0.15, 1), k); continue; } /* (something else has his legs from here: they go to it from where they were) */ _h.copy(HIPS[i]).applyQuaternion(q); // the hip, from the body's middle
    if (W.on && d) { const floor = sink - d; let pitch = 0;
      if (f.down) { _b.subVectors(f.P, pos); _b.y = 0; const y0 = floor + G.sole; let lo = 0, hi = G.heel; const far = a => { const c = Math.cos(a) * G.ball, s = Math.sin(a) * G.ball; _c.copy(_b).addScaledVector(f.T, -c); _c.y = y0 + s; return _c.distanceTo(_h) > G.leg; };
        if (W.crouch > 0.01) lo = W.crouch * 1.15 * sm((0.18 - _b.dot(W.dir)) / 0.4) * W.mv; /* (low, the heel comes up as soon as the foot is behind him, or the knee is on the street) */ if (far(lo)) { if (far(hi)) lo = hi; else for (let n = 0; n < 14; n++) { const m = (lo + hi) / 2; if (far(m)) lo = m; else hi = m; } } pitch = lo; far(pitch); f.rel.copy(_c); f.rel.y = 0; f.tip = _c.y - y0; _toe(W, i, f.T, pitch); }
      else { const track = trackOf(W);
        if (f.step >= 0) { const w = sm(f.step); _b.set(0, 0, 0); home(W, i, _b); _b.addScaledVector(_f, -G.ball); _c.copy(f.from); const h0 = f.tip0 ?? 0; _c.y = 0; _c.lerp(_b, w); f.rel.copy(_c); f.tip = h0 * (1 - w) + G.settle[2] * Math.sin(Math.PI * clamp(f.step, 0, 1)); pitch = f.pitch0 * (1 - w); }
        else { const p = clamp((u(W, i) - W.st) / (1 - W.st), 0, 1), v = u(W, i) < W.st ? 1 : p, sl = along(G.size, W.pacing, 1), sh = along(G.size, W.pacing, 2) * (1 - 0.4 * W.crouch), S = swingAt(v), x = S[0] * sl, y = S[1] * sh, S0 = swingAt(f.v0), x0 = S0[0] * sl, y0 = S0[1] * sh, w = 1 - sm((v - f.v0) / (1 - f.v0) / 0.45), e = sm((v - 0.5) / 0.5);
          // from where it left the ground, on to the swing, and down to where it will stand
          _c.copy(f.from).addScaledVector(W.dir, -x0).addScaledVector(_s, -sx * track); _c.y = 0; f.rel.copy(W.dir).multiplyScalar(x + (W.ah - G.ball - G.swing[8][1] * sl) * e).addScaledVector(_s, sx * track).addScaledVector(_c, w); f.tip = Math.max(0, y + ((f.tip0 ?? 0) - y0) * w); pitch = along(G.pitch, v) * (0.4 + 0.6 * sh); pitch += (f.pitch0 - pitch) * (1 - sm((v - f.v0) / 0.25)); }
        _c.copy(f.rel); _c.y = floor + G.sole + f.tip; _toe(W, i, _f, pitch); }
      if (W.skid) { const K = G.skid, A = K.feet[i === W.lead ? 1 : 0], w = W.skid; _a.copy(W.dir).multiplyScalar(A[1]).addScaledVector(_s, sx * A[0]); _a.y = floor + G.sole; _c.lerp(_a, w); f.rel.lerp(_a, w).setY(0); f.tip *= 1 - w; pitch += ((i === W.lead ? K.toe : 0) - pitch) * w; _toe(W, i, _f, pitch); }
      f.pitch = pitch; if (f.down) f.tip0 = f.tip; f.has = true; _a.copy(_c).applyQuaternion(_qi); }
    else { const push = i !== W.lead, n = push ? 0 : 1, m = clamp(W.speed / 7, 0, 1), p = clamp(W.vy / G.rise, -1, 1), key = (K, L, o) => o.set(L[0] + (K[n][0] - L[0]) * m, L[1] + (K[n][1] - L[1]) * m, L[2] + (K[n][2] - L[2]) * m); // in the air
      key(G.top, G.still2.top, _a); if (!W.hop) _a.lerp(_b.fromArray(G.fall), 0.8); if (p > 0) _a.lerp(key(G.off, G.still2.off, _b), W.hop * sm((p - 0.25) / 0.7)); else _a.lerp(key(G.reach, G.still2.reach, _b), sm((-p - 0.15) / 0.65)); _a.x *= sx;
      const w = sm(W.airT / 0.13); if (w < 1) _a.lerpVectors(f.from, _a, w); f.rel.copy(_a).applyQuaternion(q); f.rel.y = 0; const pitch = (p > 0 ? (push ? 1.0 : 0.35) * sm(p / 0.8) : 0) + 0.3 * (1 - Math.abs(p)); f.pitch = f.pitch0 + (pitch - f.pitch0) * w; f.tip = f.tip0 = 0.1; _toe(W, i, _f, f.pitch); f.has = true; }
    f.at.copy(_a); r.feet[i].lerp(_a, k); r.vel[i].multiplyScalar(1 - k); r.poles[i].lerp(_b.set(sx * (0.12 + 0.3 * W.crouch), 0.15 + 0.25 * W.crouch, 1), k); W.toe[i].applyQuaternion(_qi); W.sole[i].applyQuaternion(_qi); }
  W.flat = k; const amp = W.on ? W.mv * clamp(W.speed / 7, 0, 1) * (1 + 0.5 * W.drive) : 0; r.stride = r.stride * (1 - k) + Math.cos(TAU * (u(W, 0) + 0.17 * W.run)) * amp * k;
}
// a foot's own frame, in the room: its toes along T, pointed down by a
function _toe(W, i, T, a) { const c = Math.cos(a), s = Math.sin(a); W.toe[i].copy(T).multiplyScalar(c).addScaledVector(UP, -s); W.sole[i].copy(UP).multiplyScalar(c).addScaledVector(T, s); }

// where hand i is: it goes with the other side's leg. held: a sword or a gun is in it
export function weightHand(W, i, held, out) {
  const H = GAIT_W.hand, sx = i ? 1 : -1, s = -Math.cos(TAU * (u(W, i) + 0.17 * W.run)), f = s * 0.5 + 0.5, amp = W.run * W.mv * (held ? H.held : 1), mix = (o, A, B) => o.set(B[0] + (A[0] - B[0]) * f, B[1] + (A[1] - B[1]) * f - H.dip * (1 - s * s), B[2] + (A[2] - B[2]) * f);
  mix(_a, H.run[0], H.run[1]); mix(_b, H.sprint[0], H.sprint[1]); _a.lerp(_b, W.drive); out.fromArray(H.hang); if (W.mv > 0) out.z += 0.12 * s * W.mv * clamp(W.speed / 5, 0, 1); out.lerp(_a, amp);
  if (held) { out.y -= 0.06 * amp; } out.lerp(_a.fromArray(H.close), W.crouch * 0.8); out.lerp(_a.fromArray(H.brake), W.brake * (held ? 0.4 : 0.75)); _a.fromArray(H.air); _a.z += (i === W.lead ? -0.2 : 0.12) * clamp(W.speed / 7, 0, 1); _a.y += 0.08 * clamp(-W.vy / 6, 0, 1) - (held ? 0.1 : 0); if (held) { _a.x -= 0.12; _a.z = Math.max(_a.z, 0.1) + 0.08; } /* (a weapon comes in before him, and is not held out to the side at the end of a straight arm) */ out.lerp(_a, W.air); out.x *= sx; return out;
}
// how much of the long gun's carry across the body there is, and where it is: out the grip, in the frame where the gun's arm is on +X
export const weightCross = W => sm(W.drive * 1.3) * (1 - W.brake) * (1 - W.air * 0.3);
export function weightGun(W, out) { const C = GAIT_W.cross, a = TAU * W.phase; return out.fromArray(C.at).add(_a.set(C.sway[0] * Math.sin(a), C.sway[1] * Math.sin(2 * a), 0)); }
export const CROSS_Q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(...GAIT_W.cross.way).normalize());

// what his own eyes get of it: y, up and down (m), and roll (rad). Nothing of it turns or tips the view
export function weightEye(W, out = { y: 0, roll: 0 }) { const E = GAIT_W.eye, k = W && W.on ? W.run * W.mv * (1 - W.crouch * 0.6) : 0; if (!k) { out.y = out.roll = 0; return out; } out.y = -(E.bob[0] + E.bob[1] * W.drive) * dipOf(W) * k; out.roll = (E.roll[0] + E.roll[1] * W.drive) * Math.sin(TAU * (W.phase - midOf(W))) * k * -1; return out; }
// how many degrees wider the view is: more the faster he sprints
export const weightWide = W => W.drive * along(GAIT_W.eye.wide, W.speed);
// a landing in his own eyes: how far down the eye is t seconds after he came down at v m/s
export function landingDip(v, t) { const D = GAIT_W.eye.dip, m = clamp((v - D.from) * D.per, 0, D.most); if (!(t >= 0) || t >= D.down + D.back) return 0; return m * (t < D.down ? Math.sin(Math.PI / 2 * t / D.down) : 1 - sm((t - D.down) / D.back)); }
