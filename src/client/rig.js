// The legs: where each foot wants to be this frame, in the body's own frame (X right, Y head, Z chest), from nothing but what a client can
// see of a soldier: its state, velocity, the coil of its legs, and the events it has heard. No renderer, so a test can pose them too.
//   flight     relaxed, trailing behind the way the body is going
//   contact    feet on the surface under the body, knees taking up the crouch: a charge, a fold, an arrival
//   arriving   the limb nearest the surface reaches for it before the body gets there, and the torso goes on folding after it has
//   a push     the legs drive straight out behind the new line
//   a kick     the knee comes up toward what is being kicked, and the shin snaps out past it
import { R, V3, clamp, nearestSurface, sweepEnv } from '../sim/index.js';
import * as THREE from 'three';
import { flightSpread, landDepth, landTime, strideStep, strideAmp, strideFoot, springVec, STRIDE } from './motion.js';
import { climbGap, climbLimb, climbPole, climbToBody } from './climbpose.js';
import { groundLegs } from './groundpose.js'; import { weightLegs } from './weightgait.js';

// two-bone IK in the body's own frame: joint S reaching for target T, the middle joint bent toward `pole`
const _u = V3(), _pp = V3(), _dd = V3();
export function solveArm(S, T, pole, a, b, outE, outH) {
  _dd.subVectors(T, S); let d = _dd.length();
  if (d < 0.08) { _dd.set(0, 0, 0.08); d = 0.08; }
  if (d > a + b - 0.002) { _dd.multiplyScalar((a + b - 0.002) / d); d = a + b - 0.002; }
  outH.copy(S).add(_dd); _u.copy(_dd).divideScalar(d);
  const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
  _pp.copy(pole).addScaledVector(_u, -pole.dot(_u)); if (_pp.lengthSq() < 1e-6) _pp.set(0, -1, 0); _pp.normalize();
  outE.copy(S).addScaledVector(_u, a * cosA).addScaledVector(_pp, a * sinA);
}

// The sword the rig holds, read off the soldier as the rules keep it: one sword, in arm 0 (-X, the soldier's own right: a body faces its own +Z).
// s0: the sword out in that hand; arc: the arm on a swing (0, or -1 for none). The answer is one reused object: read it before the next call
const _sw = { s0: false, arc: -1 };
export function swordHands(s) {
  const out = !s.zombie && !!s.blade && s.hand === 'blade' && !s.carry, swinging = !!s.arc && !!s.blade && !s.zombie;
  _sw.s0 = out; _sw.arc = swinging ? 0 : -1; return _sw;
}

export const LEG = { thigh: 0.42, shin: 0.42, sole: 0.1, sinkMax: 0.4, kick: 340, push: 170, pushHold: 300, reach: 380, probe: 90, land: 560, landPeak: 0.34 };
// lying flat (the prone experiment): the body lies on its chest, legs trailing behind it along the floor (the frame is the lying body's own: Y toward the head, Z toward the floor). A low crawl bends one leg at a time, the knee out to the side and up
export const PRONE_LEGS = { y: -0.78, z: 0.06, side: 0.17, bend: 0.3, out: 0.12, sink: 0.78, turn: 1.5, still: 0.15 };
export const HIP = [V3(-0.13, -0.06, 0), V3(0.13, -0.06, 0)];
const LENGTH = LEG.thigh + LEG.shin;
// TUCK: a ball, the knees before the chest (where the rules' cover is, constants.TUCK) and the heels under the seat; TUCK_POLE turns the knees up there.
// FOOT: each foot is a weight on a spring in the air, the second a little later than the first, so they never move as one piece; drag: how far a shove leaves them behind (m for each m/s2)
export const FOOT = { omega: [20, 17], zeta: 0.88, down: 46, drag: 0.003, most: 0.1 };
// STAND: on a floor the knees are never locked and one foot is ahead; against a wall beside or behind, the hips come in to it and the feet stand below them
const STAND = { sink: 0.1, run: 0.05, wall: 0.36, below: 0.42, ahead: 0.07, deep: 0.2, lunge: 0.3 };
// RELAX: at rest in the air, and it is no rest: a stance with nothing under it, the left foot ahead with the knee up and the right one behind to push from, a shoulder's width apart. Both hanging side by side read as a puppet
const RELAX = [V3(-0.18, -0.6, 0.31), V3(0.19, -0.72, -0.1)], TUCK = [V3(-0.14, -0.27, 0.27), V3(0.13, -0.22, 0.31)], TUCK_POLE = [V3(-0.12, 0.75, 0.66), V3(0.12, 0.75, 0.66)], COILED = [V3(-0.17, -0.44, 0.26), V3(0.17, -0.44, 0.26)];
// The frozen-leg shield: legs of ice held out in front by a soldier who tucks (the rules give them what lands within a cone of the line they are held along, below the head: `zoneOf` and the sim's `TUCK`; a shot they stop shoves him), and he shoots through the gap between them.
// In the body's frame: the feet thrust further out than a tuck and wide apart, the knees up and a little out so they stay nearer than the feet, the gun hand reaching between the shins.
// fp: the same seen from his own eye, in the view model's frame (X right, Y up, -Z ahead): a knee either side of the crosshair and just below it, the gun low in the middle, nearer than they are.
// minGap: the least clear space between the two feet, a hand and a gun wide (the boots are `boot` wide).
export const SHIELD = { feet: [V3(-0.31, 0.2, 0.7), V3(0.31, 0.2, 0.7)], poles: [V3(-0.25, 1, 0), V3(0.25, 1, 0)], gun: V3(0.09, 0.27, 0.56), ease: 9, boot: 0.2, minGap: 0.3,
  fp: { knee: V3(0.21, -0.21, -0.72), gun: V3(0.06, -0.33, -0.5) } };
// is this soldier holding the shield? `tucked`: your own view passes what your key says, ahead of the rules' echo
export const shielding = (s, tucked = s.tucked) => !!tucked && !!s.fr.legs && !s.full;
const _pw = [V3(), V3()], _fw = V3(), _dn = V3(), _ac = V3(), _sf = { x: 0, lift: 0 };
const _qi = new THREE.Quaternion(), _nb = V3(), _vb = V3(), _t1 = V3(), _t2 = V3(), _a = V3(), _b = V3(), _kd = V3(), _f = [V3(), V3()], _wn = V3();
const ease = t => t * t * (3 - 2 * t);
// a knee bends forward of the leg, wherever the leg points: turn the hip-to-foot line a quarter turn in the body's side-on plane
function kneeForward(out, side, foot) { const dy = foot.y - HIP[side].y, dz = foot.z - HIP[side].z; return out.set(side ? 0.12 : -0.12, dz, -dy); }

// limp: a suit that is down in a room with gravity. Its legs do not stay as they were: they ease into SLUMP, knees bent
export const SLUMP = [V3(-0.17, -0.58, -0.12), V3(0.17, -0.6, -0.06)];
// acc: what the body feels (m/s2, world), or null. step: how high the feet are lifted to come round after a turn (m)
// stand: how far under him the ground is when he stands pushing against a wall (atWall, groundpose.js), or 0: his legs are on the ground, not on the wall. A policeman the chase walks (ledOnFoot) stands the same way, with nothing he touches
// climb: the climb's state (climbpose.js) while he is on a wall where there is gravity, or null: the hips come in to the wall and the feet take its places on it
export function poseLegs(s, q, now, dt, limp = false, acc = null, step = 0, prone = 0, climb = null, stand = 0) {
  const r = s.legs || (s.legs = { feet: [RELAX[0].clone(), RELAX[1].clone()], vel: [V3(), V3()], set: 0, stride: 0, lunge: 0, gait: 0, went: false, step: [V3(), V3()], stepWas: [V3(), V3()], poles: [V3(0, 0, 1), V3(0, 0, 1)], init: false, phase: 0, low: 0, prone: 0, crouch: 0, sk: 0, sink: 0, n: V3(0, 1, 0), hasN: false, d: 0, vn: 0, landT: -1e9, landDepth: 0, landDur: LEG.land, arrT: -1e9, arrN: V3(), probeT: 0, handTo: null, kickAt: 0, kickDir: V3() });
  const k = r.init ? 1 - Math.exp(-dt * 14) : 1;
  // the surface in hand's reach (the arms read this too: one query a soldier a frame)
  r.hasN = !!s.contact || stand > 0; if (r.hasN) { if (stand) { r.n.set(0, 1, 0); r.d = stand; } else r.d = nearestSurface(s.pos, r.n, R).d; }
  _qi.copy(q).invert(); r.handTo = null;
  // a stop against a surface: from here the torso folds on down toward legs that have already arrived
  const vn = r.hasN ? -s.vel.dot(r.n) : 0; if (r.hasN && r.vn > 1.5 && r.vn - vn > 1.5) { r.landT = now; r.landDepth = landDepth(r.vn); r.landDur = landTime(r.vn); } // the harder it lands, the deeper the knees fold and the longer they take to come back
  r.vn = r.hasN ? vn : s.vel.length();
  const lu = (now - r.landT) / r.landDur, land = lu >= 1 ? 0 : r.landDepth * (lu < LEG.landPeak ? Math.sin(lu / LEG.landPeak * Math.PI / 2) : ease((1 - lu) / (1 - LEG.landPeak)));
  r.land = land; // (the upper body folds over it: render.js)
  const pushed = now - (s.fxPush || -1e9), kicked = now - (s.fxKick || -1e9), KP = s.kp || null, planted = r.hasN && !KP && pushed > LEG.pushHold && kicked > LEG.kick && (s.grab || s.crawl || s.absorb || s.charge > 0 || land > 0 || s.tucked) && !(s.fxRollK > 0.25); // (in a landing roll, render.js, the knees are up and no foot is on the ground)
  const want = planted ? Math.max(s.charge, s.absorb ? 0.75 : 0, land, s.tucked ? 1 : 0) : s.charge; // (knees up with something under them is a crouch: all the way down, held)
  r.crouch += (want - r.crouch) * (want > r.crouch ? 1 - Math.exp(-dt * 30) : k);
  // the legs fight too: behind a raised guard the sword's own foot is ahead, a cut steps into it, and a stab is a lunge, that foot out under it and the hips down; it comes back with the arm
  { const a = s.arc, to = a ? a.stab ? a.out ? 1 : 0.1 : 0.45 : s.guard ? 0.4 : 0; r.lunge += (to - r.lunge) * (1 - Math.exp(-dt * (to > r.lunge ? 24 : 9))); }
  _nb.copy(r.n).applyQuaternion(_qi); const under = planted && _nb.y > -0.3; // a surface over the head is for the hands
  const wall = under ? ease(clamp((0.75 - _nb.y) / 0.45, 0, 1)) : 0, pace = under && s.crawl ? s.vel.length() : 0;
  r.prone = prone; const sinkTo = under ? Math.max(r.crouch * LEG.sinkMax, s.slide ? 0.46 : 0, prone * PRONE_LEGS.sink, (STAND.sink + STAND.run * Math.min(1, pace / 6) + 0.12 * r.lunge) * (1 - wall) + STAND.wall * wall) : 0; r.sk += (sinkTo - r.sk) * (sinkTo > r.sk ? 1 - Math.exp(-dt * (s.tucked && !land ? 16 : climb && climb.on ? 7 : 40)) : k);
  r.sink = r.sk + (pace > 0.3 ? STRIDE.bob * Math.cos(2 * r.phase) * Math.min(1, pace / 3) * (1 - wall) : 0);
  if (climb && climb.k > 0 && r.hasN && !climb.own) r.sink += (r.d - climbGap(climb) - r.sink) * climb.k; // climbing, the hips are close to the wall (his own eyes stay where the view is) // (the hips rise and fall twice a cycle)
  if (limp) { const e = r.init ? 1 - Math.exp(-dt * 6) : 1; for (let i = 0; i < 2; i++) { r.feet[i].lerp(SLUMP[i], e); kneeForward(r.poles[i], i, r.feet[i]); } r.init = true; return r; }
  // the frozen-leg shield: ice does not sway, it is swung up from the hips as one piece and held; let go, it goes back to how it froze
  if (r.init && s.fr.legs && !s.full && (r.rest || s.tucked)) {
    if (!r.rest) r.rest = [r.feet[0].clone(), r.feet[1].clone()];
    const up = !!s.tucked, e = 1 - Math.exp(-dt * SHIELD.ease); let back = !up;
    for (let i = 0; i < 2; i++) { r.feet[i].lerp(up ? SHIELD.feet[i] : r.rest[i], e); r.poles[i].lerp(up ? SHIELD.poles[i] : kneeForward(_a, i, r.rest[i]), e); if (r.feet[i].distanceToSquared(r.rest[i]) > 1e-6) back = false; }
    if (back) r.rest = null;
    return r;
  }
  if ((s.fr.legs || s.full) && r.init) return r; // frozen legs stay as they were
  const first = !r.init; r.init = true; r.rest = null; _pw[0].copy(r.poles[0]); _pw[1].copy(r.poles[1]);
  _vb.copy(s.vel).applyQuaternion(_qi); const sp = _vb.length(); if (sp > 1e-3) _vb.divideScalar(sp);
  const outright = [false, false]; // legs posed exactly this frame, not eased toward
  r.poles[0].set(0, 0, 0); r.poles[1].set(0, 0, 0); r.went = false;
  if (s.slide && under) {
    // tactical crouch-slide: lead leg extended forward along the floor, trail knee tucked underneath
    const dist = r.d - r.sink - LEG.sole;
    _f[0].set(-0.22, -dist + 0.04, -0.18); r.poles[0].set(-0.7, 0.25, 0.65);
    _f[1].set(0.16, -dist + 0.06, 0.56); r.poles[1].set(0.1, 0.85, 0.5);
    r.stride = 0;
  } else if ((s.tucked || s.fxRollK > 0.25) && !under) for (let i = 0; i < 2; i++) { _f[i].copy(TUCK[i]); r.poles[i].copy(TUCK_POLE[i]); }
  else if (under) {
    // on the plane under the body, in the frame of a torso that has sunk toward it
    const dist = r.d - r.sink - LEG.sole; _a.copy(_nb).multiplyScalar(-dist);
    _t1.set(1, 0, 0).addScaledVector(_nb, -_nb.x); if (_t1.lengthSq() < 0.05) _t1.set(0, 0, 1).addScaledVector(_nb, -_nb.z); _t1.normalize();
    // ahead: along the chest, on the plane; below: toward the feet, on a wall
    _fw.set(0, 0, 1).addScaledVector(_nb, -_nb.z); if (_fw.lengthSq() > 1e-3) _fw.normalize(); _dn.set(0, -1, 0).addScaledVector(_nb, _nb.y); if (_dn.lengthSq() > 1e-3) _dn.normalize(); _a.addScaledVector(_dn, STAND.below * wall);
    const w = 0.19 + r.crouch * 0.06, lg = r.lunge * (1 - wall), ah = (s.crawl ? 0 : STAND.ahead) + r.crouch * STAND.deep * (1 - wall); _f[0].copy(_a).addScaledVector(_t1, -w); _f[1].copy(_a).addScaledVector(_t1, w); _f[0].addScaledVector(_fw, -ah); _f[1].addScaledVector(_fw, ah); if (lg > 0.01) { _f[0].addScaledVector(_fw, (STAND.lunge + ah) * lg); _f[1].addScaledVector(_fw, -(STAND.lunge * 0.7 + ah) * lg); } if (step > 0) { _f[0].addScaledVector(_nb, step); _f[1].addScaledVector(_nb, step * 0.35); }
    if (s.crawl) { // the legs follow the hands along the surface
      // a stride that moves with the ground covered, so a foot on the ground stays where it is put: the faster, the longer the step, the foot lifted as it swings through
      _t2.copy(_vb).addScaledVector(_nb, -_vb.dot(_nb)); const ws = sp * _t2.length(); r.phase = strideStep(r.phase, Math.max(ws, 0.8), dt); if (_t2.lengthSq() > 1e-6) _t2.normalize();
      const side = Math.abs(_t2.dot(_t1)), k2 = Math.min(1, ws / 0.8) * (1 - 0.35 * wall); // (sideways the feet close and part, and never cross)
      r.gait = Math.min(1, r.gait + dt * 8); const g = k2 * r.gait; for (let i = 0; i < 2; i++) { strideFoot(r.phase + i * Math.PI, ws, _sf, 1 - 0.55 * side); r.step[i].copy(_t2).multiplyScalar(_sf.x * g).addScaledVector(_t1, (i ? 1 : -1) * 0.08 * side * g).addScaledVector(_nb, _sf.lift * g); r.went = true; if (!i) r.stride = _sf.x / Math.max(strideAmp(ws), 0.01) * k2; }
      r.stride *= 1 - side;
    } else r.stride = 0;
  } else {
    // in the air: relaxed, trailing the line of flight. Nothing moves a block's limbs: it flies as one thing
    // fast, they trail further and spread, and scissor slowly against the air
    const fs = s.block ? 0 : flightSpread(sp), tr = s.block ? 0 : Math.min(sp / 7, 1) * 0.17 + fs * 0.1, t = now / 1000;
    for (let i = 0; i < 2; i++) {
      _f[i].copy(RELAX[i]).lerp(COILED[i], s.block ? 0 : r.crouch);
      _f[i].x -= _vb.x * tr * 0.5; _f[i].z -= _vb.z * tr; _f[i].y = Math.min(_f[i].y - _vb.y * tr * 0.5, -0.3);
      if (!s.block) { _f[i].y += Math.sin(t * 1.3 + s.id + i * 2.1) * 0.025; _f[i].z += Math.cos(t * 1.1 + s.id + i) * 0.025 + (i ? 1 : -1) * Math.sin(t * 2.3 + s.id) * 0.07 * fs; _f[i].x += (i ? 1 : -1) * 0.17 * fs; }
    }
    // in the air there is no floor to step on: the same foot comes forward with the knee up, the other trails out behind
    if (r.lunge > 0.01 && !s.block) { const l = r.lunge * (1 - r.crouch); _f[0].z += 0.34 * l; _f[0].y += 0.12 * l; _f[1].z -= 0.36 * l; _f[1].y -= 0.05 * l; }
    // arriving: every so often look along the line of flight for what it runs into. The limb nearest it goes first
    if (!r.hasN && !s.block && sp > 2 && now >= r.probeT) {
      r.probeT = now + LEG.probe; _a.copy(s.vel).divideScalar(sp); const dd = sweepEnv(s.pos, _a, R);
      if (dd < sp * 1.2) { r.arrT = now + dd / sp * 1000; _b.copy(s.pos).addScaledVector(_a, dd); nearestSurface(_b, r.arrN, R); } else r.arrT = -1e9;
    }
    const left = r.arrT - now;
    if (!r.hasN && left > -40 && left < LEG.reach) {
      const u = 1 - clamp(left / LEG.reach, 0, 1); _wn.copy(r.arrN).negate().applyQuaternion(_qi);
      if (_wn.y < 0.3) { const i = _wn.x >= 0 ? 1 : 0; _f[i].copy(HIP[i]).addScaledVector(_wn, LENGTH * (0.6 + 0.4 * u)); r.poles[i].copy(_wn); } // feet first
      else r.handTo = (r.handV || (r.handV = V3())).copy(_wn);  // head first: a hand goes out, see poseHands
    }
  }
  if (prone > 0.01) { // lying flat: both legs trail; moving, one knee comes up and out as the other leg pushes
    _t2.copy(_vb).addScaledVector(_nb, -_vb.dot(_nb)); const ws = sp * _t2.length(), mv = ws > PRONE_LEGS.still ? 1 : 0; r.low += (mv - r.low) * (1 - Math.exp(-dt * 6));
    r.phase = mv ? strideStep(r.phase, Math.max(ws, 0.3) * 2.2, dt) : r.phase;
    for (let i = 0; i < 2; i++) { const b = Math.max(s.noHands ? (i ? 0 : 0.7) * (1 - r.low) : 0, r.low * (0.5 + 0.5 * Math.sin(r.phase + i * Math.PI))), sd = i ? 1 : -1; /* (a man beaten in his cell, chase.js: one knee drawn up, the other leg trailing. Both at once was a frog) */
      _a.set(sd * (PRONE_LEGS.side + PRONE_LEGS.out * b), (s.noHands ? HIP[i].y - LENGTH * 0.98 : PRONE_LEGS.y) + PRONE_LEGS.bend * b, PRONE_LEGS.z - 0.05 * b); /* (his foot as far as the leg is long: any nearer and both knees go out to the sides, and from behind that is the frog again) */ _f[i].lerp(_a, prone); outright[i] = prone > 0.9; r.poles[i].set(sd * 1, 0, s.noHands ? 0.12 - 0.8 * b * r.low : -0.7 * b - 0.05).multiplyScalar(prone); /* (his knee lies on the floor beside him) */ }
  }
  // a push: straight out behind the new line, from however coiled they were, faster than easing
  if (pushed < LEG.pushHold && sp > 0.5 && !s.tucked) { const u = clamp(pushed / LEG.push, 0, 1), L = LENGTH * (0.55 + 0.45 * ease(u)); for (let i = 0; i < 2; i++) { _f[i].copy(HIP[i]).addScaledVector(_vb, -L * (i ? 0.97 : 1)); outright[i] = true; } }
  // a kick: knee first, then the shin past it, then back to whatever else the leg was doing
  if (KP) { // the kick of the rules (kickpose.js): one leg or both drawn up, then thrown straight out; with one, the other goes back under him, bent, as the weight against it
    _kd.fromArray(KP.dir).applyQuaternion(_qi); _t2.set(0, -1, 0).addScaledVector(_kd, _kd.y); if (_t2.lengthSq() < 0.02) _t2.set(0, 0, -1).addScaledVector(_kd, _kd.z); _t2.normalize();
    for (let i = 0; i < 2; i++) { const kicks = KP.both || i === KP.side;
      if (kicks) { _a.copy(HIP[i]).addScaledVector(_kd, 0.26).addScaledVector(_t2, 0.13); _b.copy(HIP[i]); if (KP.both) _b.x *= 0.62; _b.addScaledVector(_kd, KP.leg); _a.lerp(_b, KP.ex); _f[i].lerp(_a, KP.k); _wn.copy(_kd).multiplyScalar(0.5).addScaledVector(_t2, -0.85).normalize(); }
      else { _a.copy(HIP[i]).addScaledVector(_kd, -0.36).addScaledVector(_t2, 0.56); _f[i].lerp(_a, KP.k * 0.9); _wn.copy(_t2).multiplyScalar(0.5).addScaledVector(_kd, 0.7).normalize(); }
      if (r.poles[i].lengthSq() < 1e-6) kneeForward(r.poles[i], i, _f[i]); r.poles[i].normalize().lerp(_wn, KP.k); outright[i] = true; }
  } else if (kicked < LEG.kick) {
    if (r.kickAt !== s.fxKick) { r.kickAt = s.fxKick; const o = s.fxKickO; if (o) r.kickDir.subVectors(o.pos, s.pos).normalize(); else if (r.hasN) r.kickDir.copy(r.n).negate(); else r.kickDir.copy(s.vel).negate().normalize(); }
    _kd.copy(r.kickDir).applyQuaternion(_qi); if (_kd.y > 0.6) { _kd.y = 0.6; _kd.normalize(); } // not over your own head
    const i = _kd.x >= 0 ? 1 : 0, u = kicked / LEG.kick;
    _t2.set(0, -1, 0).addScaledVector(_kd, _kd.y); if (_t2.lengthSq() < 0.02) _t2.set(0, 0, -1).addScaledVector(_kd, _kd.z); _t2.normalize();
    _a.copy(HIP[i]).addScaledVector(_kd, 0.22).addScaledVector(_t2, 0.22); _b.copy(HIP[i]).addScaledVector(_kd, LENGTH);
    if (u < 0.25) _f[i].copy(r.feet[i]).lerp(_a, 1 - Math.exp(-dt * 60)); else if (u < 0.5) _f[i].lerpVectors(_a, _b, ease((u - 0.25) / 0.25)); else if (u < 0.78) _f[i].copy(_b); else _f[i].copy(_b).lerp(RELAX[i], ease((u - 0.78) / 0.22));
    outright[i] = true; r.poles[i].copy(_kd);
  }
  // the step is put on top of the stance exactly as it is, after the springs: a spring would round it off, and a boot that is down would slide. Stopping, the spring takes over from where the foot is
  if (r.went) for (let i = 0; i < 2; i++) r.feet[i].sub(r.stepWas[i]); else r.gait = 0;
  r.set = under ? Math.min(1, (r.set || 0) + dt * 5) : 0; if (!under) r.stride = 0;
  for (let i = 0; i < 2; i++) {
    if (outright[i] || first) { r.feet[i].copy(_f[i]); r.vel[i].set(0, 0, 0); }
    else if (under) springVec(r.feet[i], r.vel[i], _f[i], FOOT.down * (0.35 + 0.65 * r.set), dt); // down: it stands where it is put, once it is there
    else { if (acc) { _ac.copy(acc).applyQuaternion(_qi).multiplyScalar(-FOOT.drag); const l = _ac.length(); if (l > FOOT.most) _ac.multiplyScalar(FOOT.most / l); _f[i].add(_ac); } springVec(r.feet[i], r.vel[i], _f[i], FOOT.omega[i], dt, FOOT.zeta); }
    if (r.poles[i].lengthSq() < 1e-6) kneeForward(r.poles[i], i, r.feet[i]);
    if (!first && !outright[i] && _pw[i].lengthSq() > 1e-6) { r.poles[i].normalize(); _pw[i].normalize(); r.poles[i].lerpVectors(_pw[i], r.poles[i], 1 - Math.exp(-dt * 20)); } // (the knees come round, they do not jump)
  }
  for (let i = 0; i < 2; i++) if (r.went) { if (!outright[i]) { r.feet[i].add(r.step[i]); r.stepWas[i].copy(r.step[i]); } else r.stepWas[i].set(0, 0, 0); } else r.stepWas[i].set(0, 0, 0);
  // the climb: each foot on its place on the wall, kept there while the body goes past, the knees out to the sides (after everything else, so nothing eases it off its place)
  if (climb && climb.k > 0 && r.hasN && !KP && kicked > LEG.kick && pushed > LEG.pushHold) { const G = r.d - r.sink; for (let i = 0; i < 2; i++) { r.feet[i].lerp(climbToBody(climb, climbLimb(climb, 'foot', i, G, _a), _qi), climb.k); r.vel[i].multiplyScalar(1 - climb.k); r.poles[i].lerp(climbToBody(climb, climbPole('foot', i, _b), _qi), climb.k); } r.stride *= 1 - climb.k; }
  // on his feet or in the air where there is gravity (groundpose.js): the run, the stand, the jump and the fall, written over the rest in the same way
  { const GP = s.anim && s.anim.ground; if (GP && GP.k > 0 && !KP && kicked > LEG.kick) if (GP.W) weightLegs(GP.W, r, q, s.rpos || s.pos, r.hasN ? r.d : 0, GP.k, r.crouch * LEG.sinkMax); else groundLegs(GP, r, r.hasN ? _nb : null, r.d - r.sink - LEG.sole); }
  return r;
}
