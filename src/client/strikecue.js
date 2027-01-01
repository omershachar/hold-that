// The strike cue: whether a swing started now could decide, in a room with gravity, so the crosshair can say so before you swing. No DOM and no renderer, so tests can run it.
// It reads the world as blade.js would when the blade goes in (arcHit, arcLands), one rule in every room (the dojo's).
//   A foe: what decides is the whip's band, the flight of the two suits against each other (ARC.strong or more): it freezes the whole suit and goes through a guard, and no swing made standing reaches it.
//   close is the closing speed (your velocity against theirs, less any part that draws the two apart along the line between you), as ARC.fly reads it.
// In reach: a foe whose body, where its flight against yours carries it while the blade is out (after the wind-up, ARC.wind, at the sweep's start, middle and end), is within the knife's length (BLADE.knife, shoulder to point) of the grip and in front.
// In front: within half the swing's sweep of the look (no more than square to it), since a swing sweeps round the aim.
import { swordFor, slowness, STEP, ARC, LONG, EYE, TUNE, BLADE, hitR, mainHand } from '../sim/index.js';

// cue.on: a swing now could decide; kind 'foe' (null: nothing in reach); close: m/s as above; bite: the two suits' speed against each other; need: what it needs; d: metres to it
const cue = { on: false, kind: null, close: 0, bite: 0, need: 0, d: 0, who: null };
const off = () => { cue.on = false; cue.kind = null; cue.close = cue.bite = cue.need = cue.d = 0; cue.who = null; return cue; };
// whether a press now would start a swing: a sword in hand, its arms free, nothing carried, the swing on in this world, and none of startArc's refusals (blade.js):
// a swing already going, the wait after one (unless the grace of a landed one is open: chainOpen), a stagger
export const canStrike = (w, s) => !!(s && w && w.gravity > 0 && s.blade && s.hand === 'blade' && !s.full && !s.fr.arms && !s.carry && !s.dormant && !s.zombie
  && !s.arc && w.time >= s.staggerT && (s.slashCd <= 0 || (!!s.arcEnd && w.time - s.arcEnd.t <= (s.arcEnd.a && s.arcEnd.a.long ? LONG.grace : ARC.grace) + 1e-9)));
// what a swing started now could do. Allocates nothing: the answer is the same object every call, filled afresh
export function strikeCue(w, s) {
  off(); if (!canStrike(w, s)) return cue;
  const st = w.longsword && !s.cop ? { wind: LONG.fresh[0], ticks: LONG.fresh[1], angle: LONG.angle } : ARC, // the one swing, everyone's
    len = swordFor(w, s), slow = slowness(w, s), front = Math.cos(Math.min(Math.PI / 2, st.angle * Math.PI / 360));
  const ax = s.aim.x, ay = s.aim.y, az = s.aim.z, gu = EYE - ARC.drop;
  // the grip as blade.js poseAt puts it, the pivot of the swing: the sword shoulder, ARC.drop under the eye and ARC.side to the right of the look (aim x up), to the left for a left-hander (no exported helper for a suit not swinging)
  let rx0 = ay * s.up.z - az * s.up.y, ry0 = az * s.up.x - ax * s.up.z, rz0 = ax * s.up.y - ay * s.up.x, rl = Math.hypot(rx0, ry0, rz0);
  if (rl < 1e-3) { rx0 = s.fwd.y * s.up.z - s.fwd.z * s.up.y; ry0 = s.fwd.z * s.up.x - s.fwd.x * s.up.z; rz0 = s.fwd.x * s.up.y - s.fwd.y * s.up.x; rl = Math.hypot(rx0, ry0, rz0) || 1; }
  const side = ARC.side * mainHand(s), gx = s.pos.x + s.up.x * gu + rx0 / rl * side, gy = s.pos.y + s.up.y * gu + ry0 / rl * side, gz = s.pos.z + s.up.z * gu + rz0 / rl * side;
  let best = null, bd = Infinity, bc = 0, braw = 0;
  for (const o of w.soldiers) {
    if (o === s || o.dormant || o.full || o.orb || o.army.side === s.army.side) continue;
    const dx = o.pos.x - gx, dy = o.pos.y - gy, dz = o.pos.z - gz; if (Math.hypot(dx, dy, dz) < 1e-6) continue;
    // the closing speed, as arcHit reads it (between the bodies' centres)
    const cx = o.pos.x - s.pos.x, cy = o.pos.y - s.pos.y, cz = o.pos.z - s.pos.z, cl = Math.hypot(cx, cy, cz) || 1;
    const rx = s.vel.x - o.vel.x, ry = s.vel.y - o.vel.y, rz = s.vel.z - o.vel.z, raw = Math.hypot(rx, ry, rz), along = (rx * cx + ry * cy + rz * cz) / cl;
    const close = Math.sqrt(Math.max(0, raw * raw - (along < 0 ? along * along : 0))), hr = hitR(w, o);
    // where it will be against the grip while the blade is out (the wind-up first: a foe passed before the blade leaves is not in reach), at the sweep's start, middle and end
    let gap = Infinity; for (const k of [0, 0.5, 1]) { const T = ((st.wind || 0) + k * st.ticks) * slow * STEP, px = dx - rx * T, py = dy - ry * T, pz = dz - rz * T, pl = Math.hypot(px, py, pz) || 1e-6;
      if ((px * ax + py * ay + pz * az) / pl >= front) gap = Math.min(gap, pl - hr); }
    if (gap > len || gap >= bd) continue;
    best = o; bd = gap; bc = close; braw = raw;
  }
  if (best) { cue.kind = 'foe'; cue.who = best; cue.close = bc; cue.bite = braw; cue.need = ARC.strong; cue.d = Math.max(0, bd); cue.on = braw >= ARC.strong; return cue; }
  return cue;
}
