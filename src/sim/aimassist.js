// Unified sight-fix aim assist: shared by players, teammates, and enemy bots.
// Never bends shots away from the crosshair; instead nudges the shooter's own sight line
// onto a visible enemy inside the configured reach cone, holds briefly while the hand is still,
// breaks immediately on manual movement or fast target cross-speed, and won't re-lock until
// leaving sights and entering again. Hip-fire uses a much tighter, gentler inner nudge.
// No DOM, no WebGL, deterministic math only.
import { V3, RANGE, PRONE, clamp, dcos, dacos, dexp } from './constants.js';
import { bind } from './ctx.js';
import { los } from './physics.js';
import { isActive } from './combat.js';

export const AIM_ASSIST = { reach: 6, hold: 50, maxReach: 9, maxHold: 100 };
const FIREARMS = { gun: 1, pistol: 1, shotgun: 1, m24: 1 };
const _tp = V3(), _to = V3(), _rv = V3(), _pt = V3(), _des = V3(), _r = V3();

// Clamp and validate aim assist settings; returns null when disabled (reach <= 0).
export function cleanAimAssist(v) {
  if (!v || typeof v !== 'object') return null;
  const reach = Number(v.reach), hold = Number(v.hold);
  if (!Number.isFinite(reach) || reach <= 0) return null;
  return {
    reach: clamp(reach, 0, AIM_ASSIST.maxReach),
    hold: Number.isFinite(hold) ? clamp(hold, 0, AIM_ASSIST.maxHold) : AIM_ASSIST.hold,
  };
}

// Convert the two Battle sliders (reach in degrees, hold in 0..100%) into tuning numbers.
export function aimAssistConfig(reach, hold) {
  const r = Number.isFinite(reach) ? clamp(reach, 0, AIM_ASSIST.maxReach) : 0;
  const h = Number.isFinite(hold) ? clamp(hold, 0, AIM_ASSIST.maxHold) / 100 : AIM_ASSIST.hold / 100;
  const maxAngSpeed = 0.06 + 1.04 * h; // ~3.4 deg/s at 0% up to ~63 deg/s at 100%
  return {
    on: r > 0,
    adsDeg: r,
    snapDur: 0.10,
    holdTime: 0.85 * h,
    snapRate: 18,
    followRate: 4 + 12 * h,
    maxAngSpeed,
    hipDeg: r * 0.35,
    hipSnapDur: 0.08,
    hipHoldTime: 0.30 * h,
    hipRate: 5.5,
    hipPullCap: 0.55,
    hipMaxAngSpeed: maxAngSpeed * 0.5,
  };
}

export const aimAssistHand = s => !!(s && !s.full && !s.fr.arms && !s.stowed && !s.carry && !s.zombie && s.mount == null && FIREARMS[s.hand]);

export const newAimAssistState = () => ({
  wasSight: false,
  id: -1,
  mode: '',
  t: 0,
  dur: 0,
  spentSight: false,
  hipBlockedId: -1,
  hipNearId: -1,
  hipNearAng: Infinity,
});

function targetPointOf(m, out) {
  return m.prone ? out.copy(m.pos).addScaledVector(m.up, -PRONE.drop) : out.copy(m.pos).addScaledVector(m.up, 0.25);
}

// Angular cross-speed (rad/s) of target relative to shooter's eye and velocity.
export function targetCrossSpeed(eye, pt, sVel, tVel) {
  _r.subVectors(pt, eye);
  const dist = _r.length();
  if (dist < 0.5) return Infinity;
  _r.divideScalar(dist);
  _rv.subVectors(tVel, sVel);
  _rv.addScaledVector(_r, -_rv.dot(_r));
  return _rv.length() / dist;
}

export function pickAimTarget(w, s, eye, aim, maxDeg, maxRange, outPt = null, losEye = eye) {
  bind(w);
  if (!(maxDeg > 0)) return null;
  const checkBoth = losEye !== eye;
  let best = null, bc = dcos(maxDeg * Math.PI / 180), bDist = 0, bPtX = 0, bPtY = 0, bPtZ = 0;
  for (const m of w.soldiers) {
    if (m === s || m.army.side === s.army.side || m.dormant || !isActive(m)) continue;
    targetPointOf(m, _tp);
    const rangeD = checkBoth ? _to.subVectors(_tp, losEye).length() : 0;
    if (checkBoth && (rangeD < 0.5 || rangeD > maxRange)) continue;
    _to.subVectors(_tp, eye);
    const d = _to.length();
    if (d < 0.5 || (!checkBoth && d > maxRange)) continue;
    const c = _to.dot(aim) / d;
    if (c < bc) continue;
    if (!los(losEye, _tp)) continue;
    if (checkBoth && !los(eye, _tp)) continue;
    bc = c; best = m; bDist = checkBoth ? rangeD : d; bPtX = _tp.x; bPtY = _tp.y; bPtZ = _tp.z;
  }
  if (!best) return null;
  if (outPt) outPt.set(bPtX, bPtY, bPtZ);
  return { target: best, angle: dacos(clamp(bc, -1, 1)), dist: bDist };
}

function dropLock(st) {
  if (st.mode === 'ads') st.spentSight = true;
  else if (st.mode === 'hip') st.hipBlockedId = st.id;
  st.id = -1;
  st.mode = '';
}

// Advance sight-fix state by dt seconds. Writes the adjusted unit aim direction into outDir
// and returns true when the sight should move, or false to leave the shooter's aim untouched.
export function stepAimAssist(st, { w, s, eye, losEye = eye, aim, inSight, moved, dt, cfg }, outDir) {
  bind(w);
  if (!cfg || !cfg.on || !aimAssistHand(s)) {
    st.id = -1; st.mode = ''; st.wasSight = !!inSight; st.spentSight = false;
    st.hipBlockedId = -1; st.hipNearId = -1; st.hipNearAng = Infinity;
    return false;
  }
  const maxRange = w.ranges && RANGE[s.hand] ? RANGE[s.hand] : 90;
  const checkBoth = losEye !== eye;

  // ADS edge transitions: acquire only on fresh entry; leave to re-arm.
  let enteredSight = false;
  if (inSight && !st.wasSight) {
    enteredSight = true;
    st.id = -1; st.mode = ''; st.spentSight = false; st.hipBlockedId = -1;
    st.hipNearId = -1; st.hipNearAng = Infinity;
    const hit = pickAimTarget(w, s, eye, aim, cfg.adsDeg, maxRange, _pt, losEye);
    if (hit) {
      st.id = hit.target.id; st.mode = 'ads'; st.t = 0; st.dur = cfg.snapDur + cfg.holdTime;
    } else {
      st.spentSight = true;
    }
  } else if (!inSight && st.wasSight) {
    st.spentSight = false;
    if (st.mode === 'ads') { st.id = -1; st.mode = ''; }
  }
  st.wasSight = !!inSight;

  // Moving mouse/stick while in ADS immediately drops the lock and won't re-lock until ADS is re-entered.
  if (st.mode === 'ads' && moved && !enteredSight) {
    st.id = -1; st.mode = ''; st.spentSight = true;
    return false;
  }

  // Out of sight (hip-fire): subtle nudge only when moving aim close onto an enemy.
  if (!inSight) {
    if (st.mode === 'hip') {
      if (moved && st.t > 0.04) {
        st.hipBlockedId = st.id; st.id = -1; st.mode = '';
        return false;
      }
    } else if (st.mode === '') {
      const hit = pickAimTarget(w, s, eye, aim, cfg.hipDeg, maxRange, _pt, losEye);
      if (!hit) {
        st.hipBlockedId = -1; st.hipNearId = -1; st.hipNearAng = Infinity;
      } else if (hit.target.id !== st.hipBlockedId) {
        const closing = hit.target.id === st.hipNearId && hit.angle < st.hipNearAng - 0.0005;
        const steady = !moved && st.hipNearId === hit.target.id;
        if (closing || steady) {
          st.id = hit.target.id; st.mode = 'hip'; st.t = 0; st.dur = cfg.hipSnapDur + cfg.hipHoldTime;
        }
        st.hipNearId = hit.target.id; st.hipNearAng = hit.angle;
      }
    }
  }

  if (st.id < 0) return false;

  const m = w.soldiers[st.id];
  if (!m || m.id !== st.id || m.dormant || !isActive(m) || m.army.side === s.army.side) {
    dropLock(st);
    return false;
  }

  targetPointOf(m, _pt);
  const rangeD = checkBoth ? _to.subVectors(_pt, losEye).length() : 0;
  _to.subVectors(_pt, eye);
  const dist = _to.length();
  if ((checkBoth ? rangeD < 0.5 || rangeD > maxRange : dist > maxRange) || dist < 0.5 || !los(losEye, _pt) || (checkBoth && !los(eye, _pt))) {
    dropLock(st);
    return false;
  }
  _des.copy(_to).divideScalar(dist);

  st.t += dt;
  if (st.t > st.dur) {
    dropLock(st);
    return false;
  }

  const ang = dacos(clamp(aim.dot(_des), -1, 1));
  const maxBreakDeg = (st.mode === 'ads' ? cfg.adsDeg : cfg.hipDeg) * 1.45;
  if (ang > maxBreakDeg * Math.PI / 180) {
    dropLock(st);
    return false;
  }

  const snapDur = st.mode === 'ads' ? cfg.snapDur : cfg.hipSnapDur;
  if (st.t > snapDur) {
    const angSpd = targetCrossSpeed(eye, _pt, s.vel, m.vel);
    const limit = st.mode === 'ads' ? cfg.maxAngSpeed : cfg.hipMaxAngSpeed;
    if (angSpd > limit) {
      dropLock(st);
      return false;
    }
  }

  const rate = st.mode === 'hip' ? cfg.hipRate : (st.t <= cfg.snapDur ? cfg.snapRate : cfg.followRate);
  let k = 1 - dexp(-dt * rate);
  if (st.mode === 'hip') k = Math.min(k, cfg.hipPullCap * dt * 10);
  outDir.copy(aim).lerp(_des, clamp(k, 0, 1)).normalize();
  return true;
}
