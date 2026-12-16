// Where your own holding hand goes, seen from your eye (render.js's view model): no DOM, no WebGL, so `node --test` runs it.
// gripPoint: the point in the room the hand is closed on. A suit held: the rules' own grip point on it (holdS.p, from its middle, which turns with the pair), or on a mirror,
// which is not sent holdS, HOLD.arm from the middle of the shoulders toward it, as the rules reach. The steel held: on a triangle star the point of the edge the rules hold nearest the shoulders; else the point of the surface across from the shoulders, a little
// along the look so the hand is in front of the eye and not under it. Nothing held (or a crawl, which has its own hand over hand): null.
// fpGrip: that point in the view model's frame (X right, Y up, -Z ahead, metres) kept where a hand can be seen: never behind the eye or off the bottom of the view, at most an arm out.
import { HOLD, R, V3, octaCorner } from '../sim/index.js';

const _s = { x: 0, y: 0, z: 0 }, _ea = V3(), _eb = V3();
const set = (o, x, y, z) => { o.x = x; o.y = y; o.z = z; return o; };
export function gripPoint(me, look, out, stars = null) {
  if (!me || me.full) return null;
  const at = me.rpos || me.pos, u = me.up;
  set(_s, at.x + u.x * HOLD.shoulder, at.y + u.y * HOLD.shoulder, at.z + u.z * HOLD.shoulder); // the middle of the shoulders
  if (me.hold) {
    const o = me.hold, op = o.rpos || o.pos;
    if (me.holdS) return set(out, op.x + me.holdS.p.x, op.y + me.holdS.p.y, op.z + me.holdS.p.z);
    let dx = op.x - _s.x, dy = op.y - _s.y, dz = op.z - _s.z; const d = Math.hypot(dx, dy, dz) || 1; dx /= d; dy /= d; dz /= d;
    return set(out, _s.x + dx * HOLD.arm, _s.y + dy * HOLD.arm, _s.z + dz * HOLD.arm);
  }
  if (me.grab && me.contact && me.contact.n && !me.crawl) {
    // a triangle star is held by an edge (the rules' s.edge, corners a and b): the hand closes on that edge, at its point nearest the shoulders
    const e = me.edge, st = e && stars && stars[e.star];
    if (st && st.s) { octaCorner(st, e.a, _ea); octaCorner(st, e.b, _eb); const dx = _eb.x - _ea.x, dy = _eb.y - _ea.y, dz = _eb.z - _ea.z, L = dx * dx + dy * dy + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((_s.x - _ea.x) * dx + (_s.y - _ea.y) * dy + (_s.z - _ea.z) * dz) / L)); return set(out, _ea.x + dx * t, _ea.y + dy * t, _ea.z + dz * t); }
    const n = me.contact.n, off = (_s.x - at.x) * n.x + (_s.y - at.y) * n.y + (_s.z - at.z) * n.z + R; // how far the shoulders stand off the surface (the body's middle is R off it)
    let lx = look.x, ly = look.y, lz = look.z; const ln = lx * n.x + ly * n.y + lz * n.z; lx -= n.x * ln; ly -= n.y * ln; lz -= n.z * ln; const l = Math.hypot(lx, ly, lz), k = l > 1e-3 ? 0.3 / l : 0;
    return set(out, _s.x - n.x * off + lx * k, _s.y - n.y * off + ly * k, _s.z - n.z * off + lz * k);
  }
  return null;
}
// p: the grip point already in the view model's frame, changed in place. side: the hand's, -1 the left and 1 the right. FP: the limits.
// What you hold beside you, over you or across you is not reached for in front of your face: the arm would lie over the middle of the view (a wall on your right, held with the left hand, took a third of it).
// The further out of the look the point is, or over on the other hand's side, the more the hand keeps to its low place (FP.rest, as on a wall with nothing to aim at)
export const FP = { near: 0.32, far: 0.95, x: 0.5, low: -0.42, high: 0.3, rest: { x: 0.27, y: -0.4, z: -0.72 }, seen: 0.76, gone: 0.5, over: 0.08, across: 0.3 };
const ease = t => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
export function fpGrip(p, side = -1) {
  const ahead = -p.z / (Math.hypot(p.x, p.y, p.z) || 1), w = Math.max(ease((FP.seen - ahead) / (FP.seen - FP.gone)), ease((-p.x * side - FP.over) / (FP.across - FP.over)));
  if (p.z > -FP.near) p.z = -FP.near; // in front of the eye
  p.x = Math.max(-FP.x, Math.min(FP.x, p.x)); p.y = Math.max(FP.low, Math.min(FP.high, p.y));
  p.x += (FP.rest.x * side - p.x) * w; p.y += (FP.rest.y - p.y) * w; p.z += (FP.rest.z - p.z) * w;
  const d = Math.hypot(p.x, p.y, p.z); if (d > FP.far) { p.x *= FP.far / d; p.y *= FP.far / d; p.z *= FP.far / d; } // no further than an arm
  return p;
}
