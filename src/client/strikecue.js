// The strike cue: whether a swing started now could decide, in a room with gravity, so the crosshair can say so before you swing. No DOM and no renderer, so tests can run it.
// It reads the world as blade.js would when the blade goes in (arcHit, arcLands), one rule in every room (the dojo's).
//   A foe: what decides is the whip's band, the flight of the two suits against each other (ARC.strong or more): it freezes the whole suit and goes through a guard, and no swing made standing reaches it.
//   close is the closing speed (your velocity against theirs, less any part that draws the two apart along the line between you), as ARC.fly reads it.
//   A giant's nape (only its weak spot: an arm or the body never drops one): the blade's best speed against it (the swing at the point plus your own flight, no weight) against napeNeed.
// In reach: a foe whose body, where its flight against yours carries it while the blade is out (after the wind-up, ARC.wind, at the sweep's start, middle and end), is within the knife's length (BLADE.knife, shoulder to point) of the grip and in front;
// a nape's box within the blade's length now, or within what the closing speed covers until the sweep is at its fastest (the wind-up and then about half the sweep).
// In front: within half the swing's sweep of the look (no more than square to it), since a swing sweeps round the aim.
import { GIANT, STEP, ARC, EYE, TUNE, BLADE, hitR, napeNeed, bind, arcAngle, arcTicks, lookTicks } from '../sim/index.js';

// cue.on: a swing now could decide; kind 'foe' or 'nape' (null: nothing in reach); close: m/s as above; bite: for a foe the two suits' speed against each other, for a nape the blade's speed; need: what it needs; d: metres to it
const cue = { on: false, kind: null, close: 0, bite: 0, need: 0, d: 0, who: null };
const off = () => { cue.on = false; cue.kind = null; cue.close = cue.bite = cue.need = cue.d = 0; cue.who = null; return cue; };
// whether a press now would start a swing: a sword in hand, its arms free, nothing carried, the swing on in this world, and none of startArc's refusals (blade.js):
// a swing already going, the wait after one (unless the grace of a landed one is open: chainOpen), a stagger
export const canStrike = (w, s) => !!(s && w && w.gravity > 0 && (w.swing || TUNE.swing > 0) && s.blade && s.hand === 'blade' && !s.full && !s.fr.arms && !s.carry && !s.dormant && !s.inHand && !s.zombie
  && !s.arc && w.time >= s.staggerT && (s.slashCd <= 0 || (!!s.arcEnd && w.time - s.arcEnd.t <= ARC.grace + 1e-9)));
// the speed of the swing's point, m/s, for the swing (ARC): its sweep over its ticks, at the blade's length (the mean: an even swing's only pace)
export const pointSpeed = (st, len) => st.angle * Math.PI / 180 / (st.ticks * STEP) * len;
// a fresh swing of `st` (ARC) as startArc builds one (no plane: the speeds and timings read only the arc's shape), so the sim's own arcAngle answers for it and a change to the curve reaches the cue
const freshArc = st => ({ t0: 0, th: 0, th0: 0, ticks: st.ticks, ang: st.angle * Math.PI / 180, wt: st.weight });
let sweep = null; // { ticks, angle, top, look } of the one swing (ARC), worked out again only when ARC is tuned
function sweepOf(st) {
  let r = sweep; if (r && r.ticks === st.ticks && r.angle === st.angle) return r; const a = freshArc(st), n = arcTicks(a); let top = 0, look = n / 2;
  // the sim turns the blade tick by tick (arcsStep) and bites with what it turned since the last tick (rateOf): the fastest such tick is the sweep's fastest part, and where it ends is when the point gets there
  const d = []; for (let e = 1; e <= n; e++) { d[e] = arcAngle(a, e) - arcAngle(a, e - 1); if (d[e] > top) top = d[e]; }
  let lo = 0, hi = 0; for (let e = 1; e <= n; e++) if (d[e] >= top - 1e-9) { if (!lo) lo = e; hi = e; } look = (lo + hi) / 2; // (an even swing ties every tick: its middle)
  sweep = r = { ticks: st.ticks, angle: st.angle, top: top / STEP, look }; return r;
}
// the speed of the swing's point at the fastest part of its sweep, m/s: what the rules bite with at best, across the look (an even swing: its mean)
export const sweepSpeed = (st, len) => sweepOf(st).top * len;
// ticks from the blade leaving until its point is along the look (the release is a cosine, fastest across the look, so that is about the middle of the 6-tick cut): when it reaches what is in front of you
export const sweepTicks = st => (st === ARC ? lookTicks() : sweepOf(st).look);

// what a swing started now could do. Allocates nothing: the answer is the same object every call, filled afresh
export function strikeCue(w, s) {
  off(); if (!canStrike(w, s)) return cue;
  const st = ARC, // the one swing, everyone's
    len = BLADE.knife, tip = sweepSpeed(st, len), lead = ((ARC.wind || 0) + sweepTicks(st)) * STEP, front = Math.cos(Math.min(Math.PI / 2, st.angle * Math.PI / 360));
  const ax = s.aim.x, ay = s.aim.y, az = s.aim.z, gu = EYE - ARC.drop;
  // the grip as blade.js poseAt puts it, the pivot of the swing: the sword shoulder, ARC.drop under the eye and ARC.side to the right of the look (aim x up) (no exported helper for a suit not swinging)
  let rx0 = ay * s.up.z - az * s.up.y, ry0 = az * s.up.x - ax * s.up.z, rz0 = ax * s.up.y - ay * s.up.x, rl = Math.hypot(rx0, ry0, rz0);
  if (rl < 1e-3) { rx0 = s.fwd.y * s.up.z - s.fwd.z * s.up.y; ry0 = s.fwd.z * s.up.x - s.fwd.x * s.up.z; rz0 = s.fwd.x * s.up.y - s.fwd.y * s.up.x; rl = Math.hypot(rx0, ry0, rz0) || 1; }
  const gx = s.pos.x + s.up.x * gu + rx0 / rl * ARC.side, gy = s.pos.y + s.up.y * gu + ry0 / rl * ARC.side, gz = s.pos.z + s.up.z * gu + rz0 / rl * ARC.side;
  let best = null, bd = Infinity, bc = 0, braw = 0;
  for (const o of w.soldiers) {
    if (o === s || o.dormant || o.full || o.orb || o.army.side === s.army.side) continue;
    const dx = o.pos.x - gx, dy = o.pos.y - gy, dz = o.pos.z - gz; if (Math.hypot(dx, dy, dz) < 1e-6) continue;
    // the closing speed, as arcHit reads it (between the bodies' centres)
    const cx = o.pos.x - s.pos.x, cy = o.pos.y - s.pos.y, cz = o.pos.z - s.pos.z, cl = Math.hypot(cx, cy, cz) || 1;
    const rx = s.vel.x - o.vel.x, ry = s.vel.y - o.vel.y, rz = s.vel.z - o.vel.z, raw = Math.hypot(rx, ry, rz), along = (rx * cx + ry * cy + rz * cz) / cl;
    const close = Math.sqrt(Math.max(0, raw * raw - (along < 0 ? along * along : 0))), hr = hitR(w, o);
    // where it will be against the grip while the blade is out (the wind-up first: a foe passed before the blade leaves is not in reach), at the sweep's start, middle and end
    let gap = Infinity; for (const k of [0, 0.5, 1]) { const T = ((ARC.wind || 0) + k * st.ticks) * STEP, px = dx - rx * T, py = dy - ry * T, pz = dz - rz * T, pl = Math.hypot(px, py, pz) || 1e-6;
      if ((px * ax + py * ay + pz * az) / pl >= front) gap = Math.min(gap, pl - hr); }
    if (gap > len || gap >= bd) continue;
    best = o; bd = gap; bc = close; braw = raw;
  }
  if (best) { cue.kind = 'foe'; cue.who = best; cue.close = bc; cue.bite = braw; cue.need = ARC.strong; cue.d = Math.max(0, bd); cue.on = braw >= ARC.strong; return cue; }
  // no foe: a giant's nape. Its box's nearest point to the grip, and the flight towards it
  const sp = Math.hypot(s.vel.x, s.vel.y, s.vel.z);
  for (const g of w.giants || []) {
    if (g.down || g.dead) continue; const b = g.weak;
    if ((gx - g.pos.x) * g.face[0] + (gz - g.pos.z) * g.face[1] > -GIANT.napeFrom * g.sc) continue; // only from behind the middle of its body, as blade.js cuts it: from in front the nape never drops
    const nx = Math.max(b.min.x, Math.min(b.max.x, gx)) - gx, ny = Math.max(b.min.y, Math.min(b.max.y, gy)) - gy, nz = Math.max(b.min.z, Math.min(b.max.z, gz)) - gz, nl = Math.hypot(nx, ny, nz);
    const mx = (b.min.x + b.max.x) / 2 - gx, my = (b.min.y + b.max.y) / 2 - gy, mz = (b.min.z + b.max.z) / 2 - gz, ml = Math.hypot(mx, my, mz) || 1;
    if ((mx * ax + my * ay + mz * az) / ml < front) continue;
    const toward = Math.max(0, (s.vel.x * mx + s.vel.y * my + s.vel.z * mz) / ml);
    if (nl > len + toward * lead || nl >= bd) continue;
    bind(w); const need = napeNeed(g, s), bite = tip + sp; // (napeNeed reads the world's fury: bind first)
    bd = nl; cue.kind = 'nape'; cue.who = g; cue.close = toward; cue.bite = bite; cue.need = need; cue.d = nl; cue.on = bite >= need;
  }
  return cue;
}
