// The moves that run into one another where a rope is to swing on (src/sim/moves.js, the row 'swing'): the run along a wall, the kick off it, and the swing. What the body does in each, with no renderer in it, so node --test can run it.
// render.js asks once a frame: flowMode says which of them he is in, stepFlow moves it on, flowTrunk turns the body, flowLegs places the feet, flowHand the hands that hold nothing.
// A move is driven by the way covered and by how he flies, never by the clock (but the kick, which is one blow): a foot that is down on the wall stays on its place while the body goes past it.
// From one move into the next nothing is snapped and nothing trails: what was drawn last is kept as an offset from the new pose, and the offset dies away. The pose under it is exact from then on.
import * as THREE from 'three';
import { groundHand } from './groundpose.js';
import { newLedgePose, stepLedge, restLedge, ledgeUp, ledgeBend, ledgeFoot, ledgeHand, ledgeHold, ledgeShoulder } from './ledgepose.js';

// run.  gap: the hips' distance from the wall (own, sink: through his own eyes, where it comes in less, and lower, so that it is his feet he sees and not his chest). sole: from the ankle to the sole. below: how far down the wall from the hips the feet go. reach: how far ahead of them a foot is put down, and how far behind it leaves.
//       cycle: the way of two steps, base and more a m/s, at most (m). off, high: how far off the wall and up it a foot swings, the leg nearer the wall and the other. lean, along: the body out from the wall, and forward (the tangent of each). bend: the trunk over the run (rad)
//       hand: where the near hand brushes the wall: up from the hips, ahead, and the wrist off it
// kick. time: how long it has the body (s). drive: until here the leg that pushes is straight to the wall. open: from here to the next he opens along his flight. tilt: how far over the body goes along it
// side: 1, or -1 for a left-hander, whose legs on a rope are a right-hander's in a mirror
// swing. slack: a rope looser than this carries nobody (m). most: how far from upright a rope turns him (rad). trail, fore: the legs behind him going down and before him coming up (rad), at `fast` m/s. split: one leg ahead of the other (rad). leg: how long the legs are held, trailing and coming up. late: how the legs follow (1/s)
// up.   on a rope with a wall under his feet: the same run, facing the wall. lean: out from it, hung from the rope. apart: a foot to each side. from: slower than this (m/s) and off the rope he only slides. coast: from one rope to the next (s)
export const FLOW = {
  up: { lean: 0.5, apart: 0.12, from: 1.5, coast: 0.45 },
  run: { gap: 0.46, own: 0.78, sink: 0.25, sole: 0.1, below: 0.68, reach: 0.34, cycle: [1.1, 0.3, 5], off: [0.12, 0.2], high: [0.12, 0.05], lean: 0.34, along: 0.2, bend: 0.12, hand: [0.5, 0.3, 0.1, 0.2], most: 3, skim: 0.36 },
  kick: { time: 0.5, drive: 0.12, open: 0.26, tilt: 0.75 },
  swing: { slack: 0.7, most: 1.3, trail: -0.75, fore: 0.95, fast: 9, split: 0.2, leg: [0.8, 0.68], late: 7, bend: 0.16 },
  // the same where a body has weight (the row's run): he hangs on a loose rope too, and after one is let go for `coast` s. rise: this share of his speed, going up or down, is all the way up or down; ahead: how much what he hangs from, before or behind him, has to say
  // trail, fore, leg: as above, but the knees come up before him; omega, zeta: the legs are a weight on a spring, a little late and a little too far; pitch: how far the whole body goes against them (rad); loose: from and to this much spare rope (m) it is a fall
  heavy: { rise: 0.24, ahead: 0.55, trail: -0.85, fore: 1.15, fast: 7, split: 0.22, leg: [0.78, 0.82, 0.5], omega: 9, zeta: 0.55, pitch: 0.24, bend: 0.3, coast: 0.45, loose: [0.7, 4] },
  ease: 8, in: 14, fade: 13, blow: 30, turn: 12,
};
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x), frac = x => x - Math.floor(x), to = (dt, r) => 1 - Math.exp(-dt * r);
const _h = V(), _a = V(), _b = V(), _c = V(), _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), UP = V(0, 1, 0);
export const newFlow = () => ({ mode: null, k: 0, t: 0, in: 0, q: new THREE.Quaternion(), n: V(1, 0, 0), along: V(0, 0, -1), up: V(0, 1, 0), wall: -1e9, kickAt: 0, at: 0, phase: 0, speed: 0, last: V(), has: false, near: 0, leg: 0, dir: V(0, 0, 1), rope: V(0, 1, 0), swing: 0, sv: 0, heavy: false, slack: 0, loose: 0, offT: -1e9, bend: 0, gap: 1,
  feet: [V(), V()], shown: [V(), V()], off: [V(), V()], put: [V(), V()], left: 0, held: false, poles: [V(0, 0, 1), V(0, 0, 1)], toe: [V(0, 0, 1), V(0, 0, 1)], sole: [V(0, 1, 0), V(0, 1, 0)], flat: [0, 0],
  gait: { phase: 0, speed: 0, mv: 1, air: 0, rise: 0, crouch: 0 }, edge: null, E: newLedgePose(), hands: null, lead: 0, reached: false, let: false, climb: false, side: 1, low: false, wn: V(1, 0, 0), face: 0 });

// which of them this body is in, or null. rope: how loose the tighter of his ropes is (m), or null with none. Only a room whose row has the run has any of this
export function flowMode(s, row, F, now, rope) {
  if (!row || !row.wall || !row.wall.run || s.zombie || s.full || s.fr.legs || s.hold || s.heldBy || s.block || s.orb || s.prone || s.roll || s.swing || s.kp || s.inHand) return null;
  F.heavy = !!row.run; F.side = s.lefty ? -1 : 1; if (s.ledge && row.run) { F.edge = s.ledge; return 'ledge'; }
  const w = s.run || s.absorb; if (w && Math.abs(w.n.y) < 0.7) { if (!F.wallN) F.wallN = V(); F.wallN.copy(w.n); F.wall = now; }
  F.climb = false; if (s.run) { F.kickAt = s.fxKick || 0; F.wn.copy(s.run.n); return 'run'; }
  if (s.fxKick && s.fxKick !== F.kickAt && !s.fxKickO) { F.kickAt = s.fxKick; F.at = F.wallN && now - F.wall < 250 ? now : 0; }
  if (F.at && now - F.at < FLOW.kick.time * 1000 && !(s.contact && (s.contact.n.y > 0.7 || s.grab || s.crawl || s.absorb))) return 'kick';
  if (row.run && s.contact && Math.abs(s.contact.n.y) < 0.6 && !s.grab && !s.crawl && !s.tucked && !(F.low && s.vel.y < 1)) { if (rope != null) F.offT = now; if (rope != null && (rope < FLOW.heavy.loose[0] || F.mode === 'run' && s.vel.y > -3) || F.mode === 'run' && now - F.offT < FLOW.up.coast * 1000 && s.vel.y > FLOW.up.from) { F.climb = true; F.wn.copy(s.contact.n); return 'run'; } }
  if (s.contact) return null;
  if (row.run) { F.slack = rope ?? 9; F.let = rope == null; if (rope != null) F.offT = now; return !s.tucked && (rope != null || F.mode === 'swing' && now - F.offT < FLOW.heavy.coast * 1000) ? 'swing' : null; }
  return rope != null && (rope < FLOW.swing.slack || F.mode === 'swing' && rope < FLOW.swing.slack * 2) && !s.tucked ? 'swing' : null;
}
// in such a room, falling with a wall in reach and no hand or foot on it: he falls as he would anywhere (groundpose.js 'air')
export const besideWall = (s, w) => !!w.gravity && !!w.mv && !!w.mv.wall && !!w.mv.wall.run && !!s.contact && Math.abs(s.contact.n.y) < 0.6 && !s.run && !s.absorb && !s.grab && !s.crawl && !s.wantGrab && !s.line && !s.line2 && !s.tucked && !s.roll && !s.swing && !s.kp && !s.zombie && !s.full && !s.fr.legs && !s.hold && !s.heldBy && !s.prone;
// where a body has weight, a rope in his hand or a wall he comes against with neither hand nor foot on it is no reason to float: he falls as he would anywhere, and the rope or the wall is drawn over that
export const fallsAnyway = s => !s.zombie && !s.full && !s.fr.legs && !s.hold && !s.heldBy && !s.block && !s.orb && !s.prone && !s.roll && !s.swing && !s.kp && !s.tucked && (s.contact ? Math.abs(s.contact.n.y) < 0.6 && !s.run && !s.grab && !s.crawl : !!(s.line || s.line2));
// how loose a rope to `end` is
export const slackOf = (l, pos, end) => l.r === undefined || l.wraps && l.wraps.length ? 0 : l.r - pos.distanceTo(end);

/* one frame. pos, vel: the body in the world. q: how it would be drawn without this. n: the wall he runs on (run). rope: the unit way his ropes pull him (swing). Returns F, or null when nothing of it is left to draw */
export function stepFlow(F, mode, pos, vel, q, n, rope, dt) {
  const was = F.mode; if (mode !== was) { if (mode && F.k > 0) F.q.copy(_q.copy(q).slerp(F.q, F.k)); else if (mode) F.q.copy(q); if (mode) F.k = 1; F.t = 0; F.fresh = true; F.mode = mode; }
  F.t += dt; const more = mode !== 'ledge' && restLedge(F.E, dt); if (!mode) { F.k *= Math.exp(-dt * FLOW.ease); F.in *= Math.exp(-dt * FLOW.in); F.bend *= Math.exp(-dt * FLOW.ease); F.has = false; F.left *= Math.exp(-dt * FLOW.fade); if (F.k < 0.01 && F.in < 0.01 && F.left < 0.01 && !more) { F.k = F.left = 0; F.put[0].set(0, 0, 0); F.put[1].set(0, 0, 0); return null; } return F; }
  F.speed = vel.length(); let bend = 0;
  if (mode === 'run') { const R = FLOW.run; if (was === 'run' && F.n.dot(n) < 0.7) F.fresh = true; /* (round a corner on to the next wall) */ F.n.copy(n); F.up.copy(UP).addScaledVector(n, -n.y).normalize(); _a.copy(vel).addScaledVector(n, -vel.dot(n)); if (_a.lengthSq() > 1) F.along.copy(_a.normalize());
    _x.set(1, 0, 0).applyQuaternion(F.q); if (was !== 'run' && F.climb && _a.lengthSq() < 0.99) F.along.copy(F.up); if (was !== 'run') { _b.crossVectors(UP, F.along); F.near = _b.dot(n) < 0 ? 1 : 0; F.phase = F.near ? 0.5 : 0; } // (he comes to it on the foot nearer the wall)
    let ds = 0; if (F.has) { _b.subVectors(pos, F.last); if (_b.lengthSq() < 4) ds = _b.addScaledVector(n, -_b.dot(n)).length(); } F.last.copy(pos); F.has = true; F.phase += ds / flowCycle(F.speed, F.heavy);
    const rise = clamp(F.along.dot(F.up), -1, 1), f = Math.max(0, Math.abs(rise) - 0.5) * 2; F.face = f; _y.copy(F.up).addScaledVector(n, F.climb ? R.lean + (FLOW.up.lean - R.lean) * f : R.lean).addScaledVector(F.along, R.along * (1 - f)).normalize(); _z.copy(F.along).multiplyScalar(1 - f).addScaledVector(n, -f); bend = R.bend; F.gait.phase = F.phase; F.gait.speed = F.speed;
  } else { F.in *= Math.exp(-dt * FLOW.in); F.has = false; _z.set(0, 0, 1).applyQuaternion(q);
    if (mode === 'ledge') { stepLedge(F.E, F.edge, pos, was !== 'ledge', F.hands, F.lead, dt, F.reached); ledgeUp(F.E, _y); _z.lerp(_a.copy(F.E.n).negate(), 0.7); bend = ledgeBend(F.E); }
    else if (mode === 'kick') { if (was !== 'kick') { F.n.copy(F.wallN); _x.set(1, 0, 0).applyQuaternion(F.q); F.leg = was === 'run' ? flowDown(F, 1 - F.near) ? 1 - F.near : F.near : _x.dot(F.n) < 0 ? 1 : 0; F.dir.copy(vel).normalize(); } const u = sm(F.t / 0.12) * (1 - 0.6 * sm((F.t - FLOW.kick.open) / (FLOW.kick.time - FLOW.kick.open))); _y.copy(vel).normalize().multiplyScalar(FLOW.kick.tilt * u); _y.addScaledVector(UP, 1).normalize(); bend = -0.12 * sm((F.t - 0.08) / 0.15); }
    else if (F.heavy) { const S = FLOW.heavy; if (was !== 'swing') { F.rope.copy(rope || UP); if (F.speed > 1) F.dir.copy(vel).divideScalar(F.speed); F.sv = F.swing = 0; F.loose = rope ? sm((F.slack - S.loose[0]) / (S.loose[1] - S.loose[0])) : 1; }
      F.loose += ((rope ? sm((F.slack - S.loose[0]) / (S.loose[1] - S.loose[0])) : 1) - F.loose) * to(dt, 7); _c.copy(rope || UP).lerp(UP, F.loose).normalize(); F.rope.lerp(_c, to(dt, 12)).normalize(); _y.copy(F.rope); const c = clamp(_y.y, -1, 1); if (Math.acos(c) > FLOW.swing.most) { _a.copy(_y).addScaledVector(UP, -c); if (_a.lengthSq() > 1e-6) _y.copy(_a.normalize()).multiplyScalar(Math.sin(FLOW.swing.most)).addScaledVector(UP, Math.cos(FLOW.swing.most)); }
      // the legs: behind him on the way down, through under him at the bottom, and up before him with the knees bent as he rises. The way he flies says which, and where he hangs from: before him, he has the bottom still to come
      _a.copy(vel).addScaledVector(F.rope, -vel.dot(F.rope)); const v = _a.length(); if (v > 1) F.dir.lerp(_a.divideScalar(v), to(dt, 9)).normalize(); _b.set(vel.x, 0, vel.z); const h = _b.length(), before = h > 1 ? F.rope.dot(_b) / h : 0, u = clamp(clamp(vel.y / Math.max(2.5, S.rise * v), -1.2, 1.2) - S.ahead * before * (1 - F.loose), -1, 1), k = clamp(v / S.fast, 0, 1) * (1 - 0.45 * F.loose);
      const want = (S.trail + (S.fore - S.trail) * sm(u * 0.5 + 0.5)) * k, n = Math.max(1, Math.ceil(dt * 90)), st = dt / n; for (let i = 0; i < n; i++) { F.sv += ((want - F.swing) * S.omega * S.omega - 2 * S.zeta * S.omega * F.sv) * st; F.swing += F.sv * st; }
      _y.addScaledVector(F.dir, -S.pitch * F.swing).normalize(); bend = S.bend * F.swing; }
    else { const S = FLOW.swing; if (was !== 'swing') { F.rope.copy(rope); F.swing = 0; } F.rope.lerp(rope, to(dt, 14)).normalize(); _y.copy(F.rope); const c = clamp(_y.y, -1, 1), ang = Math.acos(c); if (ang > S.most) { _a.copy(_y).addScaledVector(UP, -c); if (_a.lengthSq() > 1e-6) _y.copy(_a.normalize()).multiplyScalar(Math.sin(S.most)).addScaledVector(UP, Math.cos(S.most)); }
      // the legs are a weight that comes after him: behind him as he goes down, before him as he comes up. dir: the way he flies, square to the rope
      _a.copy(vel).addScaledVector(F.rope, -vel.dot(F.rope)); const v = _a.length(); if (v > 1) F.dir.lerp(_a.divideScalar(v), to(dt, 9)).normalize(); const k = clamp(v / S.fast, 0, 1), up = clamp(vel.y / Math.max(4, 0.55 * v), -1, 1), want = (S.trail + (S.fore - S.trail) * sm(up * 0.5 + 0.5)) * k; F.swing += (want - F.swing) * to(dt, S.late); bend = S.bend * F.swing; } }
  F.bend += (bend - F.bend) * to(dt, mode === 'ledge' ? 24 : FLOW.ease);
  _z.addScaledVector(_y, -_z.dot(_y)); if (_z.lengthSq() < 1e-4) _z.set(0, 0, 1).applyQuaternion(F.q).addScaledVector(_y, -_y.dot(_z)); _z.normalize(); _x.crossVectors(_y, _z); F.q.slerp(_q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)), to(dt, (mode === 'ledge' ? 24 : FLOW.turn) * sm(F.t / 0.1 + 0.25)));
  if (mode === 'run') F.in += (1 - F.in) * to(dt, FLOW.in);
  return F;
}
export const flowTrunk = (F, q, out) => out.copy(q).slerp(F.q, F.k);
// the way of two steps along a wall, and the share of it a foot is down
// heavy: with a rope's speed on him (30 m/s and more) no legs keep up: they go no quicker than `most` times round a second, and the foot that is down skims along the wall for `skim` of it
export const flowCycle = (speed, heavy = false) => { const R = FLOW.run, c = Math.min(R.cycle[2], R.cycle[0] + R.cycle[1] * speed); return heavy ? Math.max(c, speed / R.most) : c; };
const downFor = F => Math.max(2 * FLOW.run.reach / flowCycle(F.speed, F.heavy), F.heavy ? FLOW.run.skim * sm((F.speed - 13) / 9) : 0), footAt = (F, i) => frac(F.phase + i / 2);
export const flowDown = (F, i) => F.mode === 'run' && footAt(F, i) < downFor(F);
// where the ankle of foot i is in a run, from the hips, in the room. gap: the hips' distance from the wall this frame. Down, it is on the wall and goes back as he goes on; up, it goes round off the wall, the knee high, and comes down ahead
function runFoot(F, i, gap, out) {
  const R = FLOW.run, st = downFor(F), u = footAt(F, i), a = R.reach, far = i === F.near ? 0 : 1, below = R.below - 0.25 * Math.abs(F.along.dot(F.up)); let x, lift = 0, high = 0;
  if (u < st) x = a - 2 * a * u / st; else { const v = (u - st) / (1 - st), v2 = v * v, v3 = v2 * v, m = -Math.min(2, 2 * a * (1 - st) / st), e = Math.sin(Math.PI * v); x = -a * (2 * v3 - 3 * v2 + 1) + a * (3 * v2 - 2 * v3) + m * (2 * v3 - 3 * v2 + v); lift = R.off[far] * e; high = R.high[far] * e * e; } // (it leaves and lands at the wall's own speed)
  F.flat[i] = u < st ? 1 : 1 - Math.sin(Math.PI * (u - st) / (1 - st)) ** 0.5; if (F.climb) { const k = Math.min(1, F.speed); lift *= k; high *= k; } // (hung still, both feet are on the wall)
  return out.copy(F.n).multiplyScalar(R.sole + lift - gap).addScaledVector(F.up, high - below + (far ? 0.03 : -0.03)).addScaledVector(F.along, x).addScaledVector(F.climb ? _x.set(i ? 1 : -1, 0, 0).applyQuaternion(F.q) : _x.set(0, 0, 0), FLOW.up.apart * F.face);
}
/* the feet, over what rig.js posed (r: its legs), in the hips' frame. qi: that frame's quaternion inverted; hip: where the legs hang from; gap: how far the drawn hips are from the wall; low: and how far below where they would be */
export function flowLegs(F, r, qi, hip, gap, dt, low = 0) {
  const M = F.mode, fade = Math.exp(-dt * (M === 'kick' ? FLOW.blow : FLOW.fade)); for (let i = 0; i < 2; i++) { const T = F.feet[i], P = F.poles[i], sx = i ? 1 : -1;
    if (!M) { if (F.fresh) F.off[i].subVectors(F.shown[i], r.feet[i]); else F.off[i].multiplyScalar(Math.exp(-dt * FLOW.fade)); F.put[i].copy(F.off[i]); r.feet[i].add(F.put[i]); F.shown[i].copy(r.feet[i]); F.flat[i] *= Math.exp(-dt * 20); continue; }
    if (M === 'ledge') { F.flat[i] = ledgeFoot(F.E, i, T, P); T.applyQuaternion(qi); P.applyQuaternion(qi); F.sole[i].copy(UP).applyQuaternion(qi); F.toe[i].copy(F.E.n).negate().applyQuaternion(qi); }
    else if (M === 'run') { runFoot(F, i, gap, T).addScaledVector(F.up, low).applyQuaternion(qi); const ahead = F.climb && F.along.dot(F.up) < -0.5 ? F.up : F.along; P.copy(ahead).addScaledVector(F.n, 0.75).addScaledVector(F.up, 0.35).normalize().applyQuaternion(qi); F.sole[i].copy(F.n).applyQuaternion(qi); F.toe[i].copy(ahead).multiplyScalar(0.85).addScaledVector(F.up, 0.5).normalize().applyQuaternion(qi); }
    else if (M === 'kick') { const K = FLOW.kick, u = F.t, open = sm((u - K.drive) / (K.open - K.drive)); _a.copy(F.dir).applyQuaternion(qi); _b.copy(F.n).applyQuaternion(qi); _c.copy(UP).applyQuaternion(qi);
      if (i === F.leg) { T.copy(_a).multiplyScalar(-0.55).addScaledVector(_b, -0.7).addScaledVector(_c, -0.25).normalize().multiplyScalar(0.62 + 0.21 * sm(u / 0.06)); _x.copy(_a).multiplyScalar(-0.75).addScaledVector(_c, -0.65).normalize().multiplyScalar(0.8); } // straight to the wall, then long behind him
      else { T.copy(_a).multiplyScalar(0.36).addScaledVector(_c, -0.24); _x.copy(_a).multiplyScalar(-0.35).addScaledVector(_c, -0.9).normalize().multiplyScalar(0.68); } // the other knee drives up along the flight, and then that leg opens too
      T.lerp(_x, open).add(hip[i]); P.set(sx * 0.15, 0.15, 1); F.flat[i] *= Math.exp(-dt * 20); }
    else if (F.heavy) { const S = FLOW.heavy, w = clamp(F.swing + (i ? 1 : -1) * F.side * S.split * (0.5 + 0.5 * Math.min(1, Math.abs(F.swing))), -1.1, 1.35), L = (w < 0 ? S.leg[1] + (S.leg[0] - S.leg[1]) * Math.min(1, -w) : S.leg[1] + (S.leg[2] - S.leg[1]) * sm(w / 1.2)) - 0.1 * F.loose; _a.copy(F.rope).negate().applyQuaternion(qi); _b.copy(F.dir).applyQuaternion(qi); T.copy(_a).multiplyScalar(Math.cos(w)).addScaledVector(_b, Math.sin(w)).multiplyScalar(L).add(hip[i]); P.copy(_b).addScaledVector(_a, -0.35); P.x += sx * 0.12; if (P.z < 0.1) P.z = 0.1; F.flat[i] *= Math.exp(-dt * 20); }
    else { const S = FLOW.swing, w = F.swing + (i ? 1 : -1) * F.side * S.split * (0.4 + 0.6 * Math.min(1, Math.abs(F.swing))), k = clamp((F.swing - S.trail) / (S.fore - S.trail), 0, 1), L = S.leg[0] + (S.leg[1] - S.leg[0]) * k - ((i ? 1 : -1) * F.side > 0 ? 0.05 : 0); _a.copy(F.rope).negate().applyQuaternion(qi); _b.copy(F.dir).applyQuaternion(qi); T.copy(_a).multiplyScalar(Math.cos(w)).addScaledVector(_b, Math.sin(w)).multiplyScalar(L).add(hip[i]); P.set(sx * 0.12, 0.2, 1); F.flat[i] *= Math.exp(-dt * 20); }
    if (F.fresh) { if (F.held) F.off[i].subVectors(F.shown[i], T); else F.off[i].subVectors(r.feet[i], T); } F.off[i].multiplyScalar(fade);
    r.feet[i].copy(T).add(F.off[i]); F.shown[i].copy(r.feet[i]); F.put[i].set(0, 0, 0); r.vel[i].set(0, 0, 0); r.stepWas[i].set(0, 0, 0); if (F.fresh && !F.held) r.poles[i].normalize(); r.poles[i].lerp(P, to(dt, 18)); }
  F.held = !!M; F.left = Math.max(F.off[0].length(), F.off[1].length()); F.fresh = false; r.stride = M ? 0 : r.stride;
}
// rig.js ends its own kick from one frame to the next: the feet go over to what comes after it from where they were (was: the two feet before this frame)
export function flowOver(F, was) { F.fresh = true; F.left = 1; for (let i = 0; i < 2; i++) F.shown[i].copy(was[i]); return F; }
// what the last frame's fading put on the feet is taken off before rig.js poses them again: its springs are its own
export function flowTake(F, r) { for (let i = 0; i < 2; i++) { r.feet[i].sub(F.put[i]); F.put[i].set(0, 0, 0); } }
// where hand i goes when it holds nothing, in the chest's frame (qi: that frame's inverse; gap: the hips' distance from the wall). false: this move leaves it as it is. held: something is in it, and it is carried
export function flowHand(F, i, qi, gap, held, out) {
  const sx = i ? 1 : -1, M = F.mode; if (!M) return false;
  if (M === 'run' && F.climb && !held) { out.set(sx * 0.52, 0.12 + 0.05 * Math.sin(F.phase * 2 * Math.PI), 0.12); return true; } // (the hand with no rope is out to the side)
  if (M === 'run') { const H = FLOW.run.hand; if (i === F.near && !held) { out.copy(F.n).multiplyScalar(H[2] - gap).addScaledVector(F.up, H[0]).addScaledVector(F.along, H[1] + 0.07 * Math.sin(F.phase * 2 * Math.PI)).applyQuaternion(qi); return true; } groundHand(F.gait, i, held, out); if (!held) { out.x += sx * 0.1; out.y += 0.08; } else if (i === F.near) { _h.copy(F.n).applyQuaternion(qi); const off = out.dot(_h) + gap; if (off < H[3]) out.addScaledVector(_h, H[3] - off); } return true; } // the near hand brushes the wall, the other swings against the legs
  if (held) return false;
  if (M === 'ledge') { const E = F.E, w = E.hold[i], H = ledgeHand(E, i, _a).sub(E.hips); if (E.off[i]) _b.set(sx * 0.36, 0.16, 0.2).applyQuaternion(_q.copy(qi).invert()); else if (E.has) _b.copy(E.rel[i]).sub(E.shift); else _b.set(sx * 0.36, 0.3, 0.3).applyQuaternion(_q.copy(qi).invert()); out.copy(_b).lerp(H, w).applyQuaternion(qi); return true; } // (from where it was, to the edge, and there it stays)
  if (M === 'kick') { const u = sm(F.t / 0.1), o = sm((F.t - FLOW.kick.drive) / 0.2); out.set(sx * (0.4 + 0.16 * o), 0.3 + 0.42 * u - 0.36 * o, 0.3 * u - 0.38 * o); return true; } // up with the drive, then out and back as he opens
  if (F.heavy && F.let) { out.set(sx * 0.42, 0.02 - 0.04 * F.swing, 0.16 - 0.14 * F.swing); return true; } // (the rope is let go: that hand comes down at once, ready for the next)
  out.set(sx * (0.62 - 0.06 * Math.abs(F.swing)), 0.36 + 0.1 * F.swing, -0.26 * F.swing + 0.06); return true; // out to the side, against the legs
}
/* up an edge: how far each hand is on it this frame. hips: where the body is drawn, or would be. Before the hands are posed */
export function flowEdge(F, hips, dt) { const E = F.E; E.hips.copy(hips); for (let i = 0; i < 2; i++) ledgeHold(E, i, ledgeShoulder(E, i, hips, _a), dt); }
// which way that arm's elbow bends
export const flowElbow = (F, i, out) => F.mode === 'ledge' ? out.set((i ? 1 : -1) * 0.9, -0.1, -0.6) : F.mode === 'run' ? out.set((i ? 1 : -1) * 0.35, -0.6, -0.8) : out.set((i ? 1 : -1) * 0.3, -0.9, -0.5);
