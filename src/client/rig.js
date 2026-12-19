// The legs: where each foot wants to be this frame, in the body's own frame (X right, Y head, Z chest), from nothing but what a client can
// see of a soldier: its state, velocity, the coil of its legs, and the events it has heard. No renderer, so a test can pose them too.
//   flight     relaxed, trailing behind the way the body is going
//   contact    feet on the surface under the body, knees taking up the crouch: a charge, a fold, an arrival
//   arriving   the limb nearest the surface reaches for it before the body gets there, and the torso goes on folding after it has
//   a push     the legs drive straight out behind the new line
//   a kick     the knee comes up toward what is being kicked, and the shin snaps out past it
import { R, V3, clamp, nearestSurface, sweepEnv } from '../sim/index.js';
import * as THREE from 'three';
import { flightSpread, landDepth, landTime, strideStep, strideAmp, STRIDE } from './motion.js';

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

// Two swords (the loadout `twin`, which a room with gravity issues): what each arm of the rig holds and which arm is on a swing, read off the soldier as the rules keep it.
// The rules number the hands: 1 is the right (`blade`), 0 the left (`blade2`); a throw takes the left's first, so one sword left is the right hand's.
// The rig's arms are numbered by the body's X, and a body faces its own +Z: arm 0 (-X) is the soldier's own right, the arm that has always held the one blade; arm 1 (+X) is its left.
// So: s0 a sword in arm 0, s1 one in arm 1, arc the arm on the swing (-1 none). In any other room s1 is never set. The answer is one reused object: read it before the next call
const _sw = { twin: false, s0: false, s1: false, arc: -1 };
export function swordHands(s, twin) {
  const out = !s.zombie && !!s.blade && s.hand === 'blade' && !s.carry, swinging = !!s.arc && !!s.blade && !s.zombie;
  _sw.twin = !!twin && out; // (with the swords put away or a flag in hand, a twin soldier is drawn as any other)
  _sw.s0 = out; _sw.s1 = _sw.twin && !!s.blade2; _sw.arc = !swinging ? -1 : _sw.twin && s.arc.hand === 0 ? (s.blade2 ? 1 : -1) : 0; return _sw;
}
// where two swords are carried and how they guard, in the body's frame, arm 0 then arm 1: low at the sides; in guard the hilts side by side in front of the chest and each blade leaning across the other, a cross
const mirrorX = v => V3(-v.x, v.y, v.z);
const TW_REST = V3(-0.34, 0.14, 0.36), TW_GUARD = V3(-0.17, 0.2, 0.56), TW_UP = V3(0.45, 0.88, 0.12).normalize();
export const TWIN = { rest: [TW_REST, mirrorX(TW_REST)], guard: [TW_GUARD, mirrorX(TW_GUARD).setZ(0.61)], up: [TW_UP, mirrorX(TW_UP)], len: 0.9 };

export const LEG = { thigh: 0.42, shin: 0.42, sole: 0.1, sinkMax: 0.4, kick: 340, push: 170, pushHold: 300, reach: 380, probe: 90, land: 560, landPeak: 0.34 };
// the tactical crouch (the sandbox's draft, s.crouched): a low combat stance, not the push-charge squat. The feet stand one ahead of the other (stagger, m) on the floor, a stance wide, the back leaning
// forward (lean, rad) with the head kept up, and moving is small steps (the stride's reach times step, lifted lift m): a low walk, never a slide
export const TACT = { lean: 0.3, stagger: 0.17, stance: 0.2, step: 0.45, reach: 0.2, lift: 0.05, still: 0.5 };
// the prone (the crouch draft): the body lies on its chest, legs trailing behind it along the floor (the frame is the lying body's own: Y toward the head, Z toward the floor). A low crawl bends one leg at a time, the knee out to the side and up
export const PRONE_LEGS = { y: -0.78, z: 0.06, side: 0.17, bend: 0.3, out: 0.12, sink: 0.78, turn: 1.5, still: 0.15 };
export const HIP = [V3(-0.13, -0.06, 0), V3(0.13, -0.06, 0)];
const LENGTH = LEG.thigh + LEG.shin;
const RELAX = [V3(-0.16, -0.76, 0.1), V3(0.16, -0.62, 0.24)], TUCK = [V3(-0.13, -0.1, 0.62), V3(0.13, -0.1, 0.62)], COILED = [V3(-0.17, -0.44, 0.26), V3(0.17, -0.44, 0.26)];
// The frozen-leg shield: legs of ice held out in front by a soldier who tucks (the rules give them what lands within a cone of the line they are held along, below the head: `zoneOf` and the sim's `TUCK`; a shot they stop shoves him), and he shoots through the gap between them.
// In the body's frame: the feet thrust further out than a tuck and wide apart, the knees up and a little out so they stay nearer than the feet, the gun hand reaching between the shins.
// fp: the same seen from his own eye, in the view model's frame (X right, Y up, -Z ahead): a knee either side of the crosshair and just below it, the gun low in the middle, nearer than they are.
// minGap: the least clear space between the two feet, a hand and a gun wide (the boots are `boot` wide).
export const SHIELD = { feet: [V3(-0.31, 0.2, 0.7), V3(0.31, 0.2, 0.7)], poles: [V3(-0.25, 1, 0), V3(0.25, 1, 0)], gun: V3(0.09, 0.27, 0.56), ease: 9, boot: 0.2, minGap: 0.3,
  fp: { knee: V3(0.21, -0.21, -0.72), gun: V3(0.06, -0.33, -0.5) } };
export const TUCK_FEET = TUCK;
// is this soldier holding the shield? `tucked`: your own view passes what your key says, ahead of the rules' echo
export const shielding = (s, tucked = s.tucked) => !!tucked && !!s.fr.legs && !s.full;
const _qi = new THREE.Quaternion(), _nb = V3(), _vb = V3(), _t1 = V3(), _t2 = V3(), _a = V3(), _b = V3(), _kd = V3(), _f = [V3(), V3()], _wn = V3(), _t3 = V3();
const ease = t => t * t * (3 - 2 * t);
// a knee bends forward of the leg, wherever the leg points: turn the hip-to-foot line a quarter turn in the body's side-on plane
function kneeForward(out, side, foot) { const dy = foot.y - HIP[side].y, dz = foot.z - HIP[side].z; return out.set(side ? 0.12 : -0.12, dz, -dy); }

// limp: a suit that is down in a room with gravity (the forest). Its legs do not stay as they were: they ease into SLUMP, knees bent
export const SLUMP = [V3(-0.17, -0.58, -0.12), V3(0.17, -0.6, -0.06)];
// tuck: how far a roll has the knees up, 0 to 1 (render.js, from the roll's event)
export function poseLegs(s, q, now, dt, limp = false, tuck = 0, prone = 0) {
  const r = s.legs || (s.legs = { feet: [RELAX[0].clone(), RELAX[1].clone()], poles: [V3(0, 0, 1), V3(0, 0, 1)], init: false, phase: 0, crouch: 0, lean: 0, low: 0, prone: 0, sink: 0, n: V3(0, 1, 0), hasN: false, d: 0, vn: 0, landT: -1e9, landDepth: 0, landDur: LEG.land, arrT: -1e9, arrN: V3(), probeT: 0, handTo: null, kickAt: 0, kickDir: V3() });
  const k = r.init ? 1 - Math.exp(-dt * 14) : 1;
  // the surface in hand's reach (the arms read this too: one query a soldier a frame)
  r.hasN = !!s.contact; if (r.hasN) r.d = nearestSurface(s.pos, r.n, R).d;
  _qi.copy(q).invert(); r.handTo = null;
  // a stop against a surface: from here the torso folds on down toward legs that have already arrived
  const vn = r.hasN ? -s.vel.dot(r.n) : 0; if (r.hasN && r.vn > 1.5 && r.vn - vn > 1.5) { r.landT = now; r.landDepth = landDepth(r.vn); r.landDur = landTime(r.vn); } // the harder it lands, the deeper the knees fold and the longer they take to come back
  r.vn = r.hasN ? vn : s.vel.length();
  const lu = (now - r.landT) / r.landDur, land = lu >= 1 ? 0 : r.landDepth * (lu < LEG.landPeak ? Math.sin(lu / LEG.landPeak * Math.PI / 2) : ease((1 - lu) / (1 - LEG.landPeak)));
  r.land = land; // (the upper body folds over it: render.js)
  const pushed = now - (s.fxPush || -1e9), kicked = now - (s.fxKick || -1e9), planted = r.hasN && pushed > LEG.pushHold && kicked > LEG.kick && (s.grab || s.crawl || s.absorb || s.charge > 0 || land > 0 || s.crouched);
  const want = planted ? Math.max(s.charge, s.absorb ? 0.75 : 0, land, s.crouched ? 1 : 0) : s.charge; // (the crouch draft: all the way down, held)
  r.crouch += (want - r.crouch) * (want > r.crouch ? 1 - Math.exp(-dt * 30) : k);
  _nb.copy(r.n).applyQuaternion(_qi); const under = planted && _nb.y > -0.3; // a surface over the head is for the hands
  r.prone = prone; const sinkTo = under ? Math.max(r.crouch * LEG.sinkMax, prone * PRONE_LEGS.sink) : 0; r.sink += (sinkTo - r.sink) * (sinkTo > r.sink ? 1 - Math.exp(-dt * 40) : k);
  const crouchedHere = !!s.crouched && under; r.lean += ((crouchedHere ? TACT.lean : 0) - r.lean) * (1 - Math.exp(-dt * 9)); // (the back leans forward as the body goes low: render.js folds the torso over it)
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
  r.init = true; r.rest = null;
  _vb.copy(s.vel).applyQuaternion(_qi); const sp = _vb.length(); if (sp > 1e-3) _vb.divideScalar(sp);
  const outright = [false, false]; // legs posed exactly this frame, not eased toward
  r.poles[0].set(0, 0, 0); r.poles[1].set(0, 0, 0);
  if (s.tucked && !s.crouched) { _f[0].copy(TUCK[0]); _f[1].copy(TUCK[1]); }
  else if (under) {
    // on the plane under the body, in the frame of a torso that has sunk toward it
    const dist = r.d - r.sink - LEG.sole; _a.copy(_nb).multiplyScalar(-dist);
    _t1.set(1, 0, 0).addScaledVector(_nb, -_nb.x); if (_t1.lengthSq() < 0.05) _t1.set(0, 0, 1).addScaledVector(_nb, -_nb.z); _t1.normalize();
    const w = (s.crouched ? TACT.stance : 0.16 + r.crouch * 0.08); _f[0].copy(_a).addScaledVector(_t1, -w); _f[1].copy(_a).addScaledVector(_t1, w);
    if (s.crouched) { // the tactical crouch: feet staggered along the way the body faces, and when it moves, small alternate steps with the body held level
      _t3.set(0, 0, 1).addScaledVector(_nb, -_nb.z); if (_t3.lengthSq() < 0.05) _t3.set(0, 1, 0).addScaledVector(_nb, -_nb.y); _t3.normalize();
      _t2.copy(_vb).addScaledVector(_nb, -_vb.dot(_nb)); const ws = sp * _t2.length(), mv = ws > TACT.still ? 1 : 0; r.low += (mv - r.low) * (1 - Math.exp(-dt * 8));
      const dir = _t2.lengthSq() > 1e-6 ? _t2.dot(_t3) < 0 ? -1 : 1 : 1; r.phase = mv ? strideStep(r.phase, Math.max(ws, 0.8) * TACT.step * 2, dt) : r.phase + (Math.round(r.phase / Math.PI) * Math.PI - r.phase) * (1 - Math.exp(-dt * 6)); // (a stop settles the feet where the stride left them, nearest a flat stance)
      const am = Math.min(TACT.reach, strideAmp(ws) * TACT.step * 1.6) * r.low * dir, a = Math.sin(r.phase) * am, hold = (1 - r.low) * TACT.stagger;
      _f[0].addScaledVector(_t3, hold - a).addScaledVector(_nb, Math.max(0, Math.cos(r.phase)) * TACT.lift * r.low); _f[1].addScaledVector(_t3, -hold + a).addScaledVector(_nb, Math.max(0, -Math.cos(r.phase)) * TACT.lift * r.low);
    } else if (s.crawl) { // the legs follow the hands along the surface
      // a stride that moves with the ground covered, so a foot on the ground stays where it is put: the longer the step the faster the walk, the foot lifted as it swings through
      _t2.copy(_vb).addScaledVector(_nb, -_vb.dot(_nb)); const ws = sp * _t2.length(); r.phase = strideStep(r.phase, Math.max(ws, 0.8), dt); const am = strideAmp(ws), a = Math.sin(r.phase) * am; if (_t2.lengthSq() > 1e-6) _t2.normalize();
      _f[0].addScaledVector(_t2, -a - 0.06).addScaledVector(_nb, Math.max(0, Math.cos(r.phase)) * STRIDE.lift); _f[1].addScaledVector(_t2, a - 0.06).addScaledVector(_nb, Math.max(0, -Math.cos(r.phase)) * STRIDE.lift);
    }
  } else {
    // in the air: relaxed, trailing the line of flight. Nothing moves a block's limbs: it flies as one thing
    // fast, they trail further and spread, and scissor slowly against the air
    const fs = s.block ? 0 : flightSpread(sp), tr = s.block ? 0 : Math.min(sp / 10, 1) * 0.3 + fs * 0.12, t = now / 1000;
    for (let i = 0; i < 2; i++) {
      _f[i].copy(RELAX[i]).lerp(COILED[i], s.block ? 0 : r.crouch);
      _f[i].x -= _vb.x * tr * 0.5; _f[i].z -= _vb.z * tr; _f[i].y = Math.min(_f[i].y - _vb.y * tr * 0.5, -0.3);
      if (!s.block) { _f[i].y += Math.sin(t * 1.3 + s.id + i * 2.1) * 0.025; _f[i].z += Math.cos(t * 1.1 + s.id + i) * 0.025 + (i ? 1 : -1) * Math.sin(t * 2.3 + s.id) * 0.07 * fs; _f[i].x += (i ? 1 : -1) * 0.17 * fs; }
      if (tuck > 0) _f[i].lerp(TUCK[i], tuck); // a roll: the knees come up
    }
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
    for (let i = 0; i < 2; i++) { const b = r.low * (0.5 + 0.5 * Math.sin(r.phase + i * Math.PI)), sd = i ? 1 : -1;
      _a.set(sd * (PRONE_LEGS.side + PRONE_LEGS.out * b), PRONE_LEGS.y + PRONE_LEGS.bend * b, PRONE_LEGS.z - 0.05 * b); _f[i].lerp(_a, prone); outright[i] = prone > 0.9; r.poles[i].set(sd * 1, 0, -0.7 * b - 0.05).multiplyScalar(prone); }
  }
  // a push: straight out behind the new line, from however coiled they were, faster than easing
  if (pushed < LEG.pushHold && sp > 0.5 && !s.tucked) { const u = clamp(pushed / LEG.push, 0, 1), L = LENGTH * (0.55 + 0.45 * ease(u)); for (let i = 0; i < 2; i++) { _f[i].copy(HIP[i]).addScaledVector(_vb, -L * (i ? 0.97 : 1)); outright[i] = true; } }
  // a kick: knee first, then the shin past it, then back to whatever else the leg was doing
  if (kicked < LEG.kick) {
    if (r.kickAt !== s.fxKick) { r.kickAt = s.fxKick; const o = s.fxKickO; if (o) r.kickDir.subVectors(o.pos, s.pos).normalize(); else if (r.hasN) r.kickDir.copy(r.n).negate(); else r.kickDir.copy(s.vel).negate().normalize(); }
    _kd.copy(r.kickDir).applyQuaternion(_qi); if (_kd.y > 0.6) { _kd.y = 0.6; _kd.normalize(); } // not over your own head
    const i = _kd.x >= 0 ? 1 : 0, u = kicked / LEG.kick;
    _t2.set(0, -1, 0).addScaledVector(_kd, _kd.y); if (_t2.lengthSq() < 0.02) _t2.set(0, 0, -1).addScaledVector(_kd, _kd.z); _t2.normalize();
    _a.copy(HIP[i]).addScaledVector(_kd, 0.22).addScaledVector(_t2, 0.22); _b.copy(HIP[i]).addScaledVector(_kd, LENGTH);
    if (u < 0.25) _f[i].copy(r.feet[i]).lerp(_a, 1 - Math.exp(-dt * 60)); else if (u < 0.5) _f[i].lerpVectors(_a, _b, ease((u - 0.25) / 0.25)); else if (u < 0.78) _f[i].copy(_b); else _f[i].copy(_b).lerp(RELAX[i], ease((u - 0.78) / 0.22));
    outright[i] = true; r.poles[i].copy(_kd);
  }
  for (let i = 0; i < 2; i++) {
    if (outright[i]) r.feet[i].copy(_f[i]); else r.feet[i].lerp(_f[i], k);
    if (r.poles[i].lengthSq() < 1e-6) kneeForward(r.poles[i], i, r.feet[i]);
  }
  return r;
}
