// The strike cue: whether a swing started now could decide, in a room with gravity, so the crosshair can say so before you swing. No DOM and no renderer, so tests can run it.
// It reads the world as blade.js would when the blade goes in (arcHit, arcLands), at the best the swing could do: the edge square on, the sweep the way you fly, the point the part that goes in.
//   A foe: the closing speed (your velocity against theirs, less any part that draws the two apart along the line between you) must be STRIKE.fly or more, and the best bite
//   (the style's swing at the point plus that relative flight, times the style's weight) STRIKE.decide or more, and the two of you not both on your feet (blade.js: two on footing never decide).
//   A giant's nape (only its weak spot: an arm or the body never drops one): the blade's best speed against it (the swing at the point plus your own flight, no weight) against napeNeed.
// In reach: the body (or the nape's box) within the blade's length of the grip now, or within what the closing speed covers in the first half of the swing, which is about when the point gets there.
// In front: within half the style's sweep of the look (no more than square to it), since a swing sweeps round the aim.
import { STRIKE, GIANT, stylesOf, STEP, ARC, EYE, TUNE, GRAV, swordOf, hitR, napeNeed, bind } from '../sim/index.js';
const onFeet = b => !!b.contact && b.contact.n.y >= GRAV.footing; // as blade.js reads it

// cue.on: a swing now could decide; kind 'foe' or 'nape' (null: nothing in reach); close, bite: m/s as above (for a nape, bite is the blade's speed); need: the bite it needs; d: metres to it
const cue = { on: false, kind: null, close: 0, bite: 0, need: 0, d: 0, who: null };
const off = () => { cue.on = false; cue.kind = null; cue.close = cue.bite = cue.need = cue.d = 0; cue.who = null; return cue; };
// whether a press now would start a swing: a sword in hand, its arms free, nothing carried, the swing on in this world, and none of startArc's refusals (blade.js):
// a swing already going, the wait after one (unless the grace of a landed one is open: chainOpen), a stagger
export const canStrike = (w, s) => !!(s && w && w.gravity > 0 && (w.swing || TUNE.swing > 0) && s.blade && s.hand === 'blade' && !s.full && !s.fr.arms && !s.carry && !s.dormant && !s.inHand && !s.zombie
  && !s.arc && w.time >= s.staggerT && (s.slashCd <= 0 || (!!s.arcEnd && w.time - s.arcEnd.t <= ARC.grace + 1e-9)));
// the speed of the swing's point, m/s, for a style: its sweep over its ticks, at the blade's length
export const pointSpeed = (st, len) => st.angle * Math.PI / 180 / (st.ticks * STEP) * len;

// what a swing started now could do. Allocates nothing: the answer is the same object every call, filled afresh
export function strikeCue(w, s) {
  off(); if (!canStrike(w, s)) return cue;
  const S = stylesOf(w), st = S[s.style] || S.medium, // (a room with gravity has its own long swings: GRAV_STYLES)
    len = swordOf(w), tip = pointSpeed(st, len), lead = st.ticks * STEP / 2, front = Math.cos(Math.min(Math.PI / 2, st.angle * Math.PI / 360));
  const gu = EYE - ARC.drop, gx = s.pos.x + s.up.x * gu, gy = s.pos.y + s.up.y * gu, gz = s.pos.z + s.up.z * gu, /* the grip as blade.js poseAt puts it (no exported helper for a suit not swinging) */ ax = s.aim.x, ay = s.aim.y, az = s.aim.z;
  let best = null, bd = Infinity, bc = 0, braw = 0;
  for (const o of w.soldiers) {
    if (o === s || o.dormant || o.full || o.orb || o.army.side === s.army.side) continue;
    const dx = o.pos.x - gx, dy = o.pos.y - gy, dz = o.pos.z - gz, dl = Math.hypot(dx, dy, dz); if (dl < 1e-6) continue;
    if ((dx * ax + dy * ay + dz * az) / dl < front) continue;
    // the closing speed, as arcHit reads it (between the bodies' centres)
    const cx = o.pos.x - s.pos.x, cy = o.pos.y - s.pos.y, cz = o.pos.z - s.pos.z, cl = Math.hypot(cx, cy, cz) || 1;
    const rx = s.vel.x - o.vel.x, ry = s.vel.y - o.vel.y, rz = s.vel.z - o.vel.z, raw = Math.hypot(rx, ry, rz), along = (rx * cx + ry * cy + rz * cz) / cl;
    const close = Math.sqrt(Math.max(0, raw * raw - (along < 0 ? along * along : 0))), gap = dl - hitR(w, o);
    if (gap > len + Math.max(0, along) * lead || gap >= bd) continue;
    best = o; bd = gap; bc = close; braw = raw;
  }
  if (best) { const bite = (tip + braw) * st.weight; cue.kind = 'foe'; cue.who = best; cue.close = bc; cue.bite = bite; cue.need = STRIKE.decide; cue.d = Math.max(0, bd); cue.on = bc >= STRIKE.fly && bite >= STRIKE.decide && !(onFeet(s) && onFeet(best)); return cue; }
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
