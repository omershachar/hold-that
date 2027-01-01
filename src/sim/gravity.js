// A room with gravity (world.gravity > 0), and nowhere else: the rope that pulls, the tank it burns, what a surface does to a body that meets it fast, and the roll.
// Every number is GRAV's. The rope here is one on the room, or on a body that holds it; a rope on a body adrift is line.js's shared pull, as in any room.
//
// The rope is a length that only ever shortens (a ratchet), and a powered pull along it while the hand holds it: a kick toward the anchor as it catches, then GRAV.pull,
// no more than GRAV.power over the speed along the rope. Two ropes add. The pull stalls where the turn is LINE.maxG, as the reel always has, and a taut rope breaks at GRAV.breakG.
// Letting go changes nothing: you leave with the speed you have. Pulling burns the tank, and only footing fills it.
import * as THREE from 'three';
import { V3, EYE, GRAV, LINE, STEP, R, ABSORB, IMPACT_TIERS, DIVE, sq, ropeRangeOf } from './constants.js';
import { W, emit } from './ctx.js';
import { tether, anchored, crawlAxes, sweepEnv } from './physics.js';
import { freezePart } from './combat.js';
import { releaseLine } from './line.js';
import { gridOf, near } from './grid.js';
import { dsin, dcos, dexp, dlog } from './dmath.js';
import { TOW, towSpeed } from './tow.js';
import { VINE, vineLong } from './greattree.js';

const _e = V3(), _t = V3(), _acc = V3(), _w = V3(), _d = V3(), _o = V3(), _q = new THREE.Quaternion();
// where the free part of a rope starts: the last thing it bends round, or what it is on
export const anchorOf = l => l.body ? l.body.pos : l.wraps && l.wraps.length ? l.wraps[l.wraps.length - 1].at : l.at;
// every point of a rope from its owner's end to its anchor, for what must see the whole of it (a blade, the renderer)
export const ropePoints = (o, l) => { const p = [o.pos]; if (l.wraps) for (let i = l.wraps.length - 1; i >= 0; i--) p.push(l.wraps[i].at); p.push(l.body ? l.body.pos : l.at); return p; };
export const fixedRope = l => { const b = l.body; return !b || anchored(b) || !!b.block || !!b.heldBy || !!b.hold; };
const held = s => (s.grab || s.crawl) && !!s.contact && !s.full;
// footing: standing on something, or holding or climbing it. It is what fills the tank
export const hasFooting = s => !!s.contact && !s.full && (!!s.grab || !!s.crawl || (s.contact.n.y >= GRAV.footing && s.vel.lengthSq() < GRAV.rest * GRAV.rest));
// perched: footing up a tower or on a roof (GRAV.perchOn), where the tank fills at GRAV.perch, so a pilot can drop on somebody and be back up again; the ground fills it at GRAV.refill
export const perched = s => !!s.contact && s.contact.kind === 'star' && !!s.contact.star && GRAV.perchOn.includes(s.contact.star.part) && hasFooting(s);
// seconds of pull a second the tank gets back now (0 with no footing)
export const refillRate = s => !hasFooting(s) ? 0 : perched(s) ? GRAV.perch : GRAV.refill;

// the kick as a rope catches: toward the anchor, at once. It is the pull's first fifth of a second and is paid for as that; an empty tank kicks nobody
export function ropeKick(s, l) {
  if (!fixedRope(l) || s.gas <= 0) return; const G = W.mv.rope, burn = G.burn;
  _e.subVectors(anchorOf(l), s.pos); const r = _e.length(); if (r <= GRAV.near) return;
  s.vel.addScaledVector(_e, G.kick / r); s.gas = Math.max(0, s.gas - burn * G.kick / G.pull);
}
// the pull of every rope in hand, for this tick, before the move. s.pulling: how many pulled
export function ropePull(s, dt) {
  const G = W.mv.rope, burn = G.burn; s.pulling = 0; if (G.reel || s.gas <= 0 || held(s) || dt <= 0) return; // (a rope that winds has no pull of this kind, no tank and no brake: reelRope)
  let n = 0; _acc.set(0, 0, 0);
  // coming in to land: Grab held on a rope. Within GRAV.landFrom of the anchor, or of whatever the flight is about to meet, the suit takes its speed down to one a hand can catch (landSpeed) at up to the pull,
  // and further out the rope does not wind it past what that brake could take off again. Without Grab it arrives as fast as it is going, and the impact decides
  if (s.wantGrab && !(W.mv.wall && s.swing)) { const sp = s.vel.length(); let zone = false, fixed = false; // (a floating room's walls: a hand going round a corner is no landing, and brakes nothing)
    for (const l of [s.line, s.line2]) if (l && fixedRope(l)) { fixed = true; if (anchorOf(l).distanceToSquared(s.pos) < G.landFrom * G.landFrom) zone = true; }
    if (fixed) {
      if (!zone && sp > G.landSpeed) zone = sweepEnv(s.pos, _d.copy(s.vel).divideScalar(sp), R) < G.landFrom;
      if (zone && sp > G.landSpeed) { s.vel.multiplyScalar((sp - Math.min(G.pull * dt, sp - G.landSpeed)) / sp); s.gas = Math.max(0, s.gas - burn * dt); s.pulling = 1; return; }
      if (zone ? sp > G.landSpeed - G.pull * dt : sp * sp >= G.landSpeed * G.landSpeed + 2 * G.pull * G.landFrom) return; } }
  // the reel, with Grab up (held, the keys are the brake's and change nothing), and whether or not the trim jets fire too: S, the rope only holds its length and the tank keeps its gas; W, a harder pull, paid for at the same rate
  const reel = s.wantGrab ? 0 : s.reel; if (reel < 0) return; const hard = reel > 0 ? G.reelHard : 1;
  for (const l of [s.line, s.line2]) { if (!l || !fixedRope(l)) continue;
    _e.subVectors(anchorOf(l), s.pos); const r = _e.length(); if (r <= LINE.min) continue; _e.divideScalar(r);
    const vr = s.vel.dot(_e); _t.copy(s.vel).addScaledVector(_e, -vr); if (_t.lengthSq() / r >= LINE.maxG) continue; // the turn is all the body can take: it holds, and winds nothing
    if (r < G.near) continue; // this near, a rope only holds
    _acc.addScaledVector(_e, hard * (vr > 0 ? Math.min(G.pull, G.power / vr) : G.pull)); n++;
  }
  if (!n) return;
  let a = _acc.length(); if (a > hard * G.pullMost) { _acc.multiplyScalar(hard * G.pullMost / a); a = hard * G.pullMost; }
  if (_acc.dot(s.vel) > 0) { const sp = s.vel.length(); if (sp > G.soft) _acc.multiplyScalar(Math.max(0, (G.hard - sp) / (G.hard - G.soft))); } // a pull that would add speed fades out toward the top
  s.vel.addScaledVector(_acc, dt); s.gas = Math.max(0, s.gas - burn * n * hard * dt); s.pulling = n;
}
/* The rope that winds, in every room that has it (moves.js, rope.reel): weightless it is line.pull's, under gravity ropeLength's. The reel takes it in at the row's speed for the keys held, reached at LINE.accel, and stalls where the turn
   is LINE.maxG or the speed LINE.top; two ropes on one point wind LINE.twin times as fast, and on two points each winds its share until the other holds you. It only sets the length and the reel's speed (l.r, l.u):
   the body is held to it after, keeping the angular momentum about the anchor (physics.tether), so the speed rises as the rope shortens, and gravity, where there is any, is the only other thing that turns it. Round a corner it is the free part that winds.
   On a body adrift every speed is against that body's.
   A rope to swing on (moves.js, rope.swing) is wound by the keys alone, and by itself only for the ground's sake (clearOf) */
const _down = V3(0, -1, 0), onFeet = s => !!s.contact && !s.full && s.contact.n.y >= GRAV.footing;
// the length from which the lowest point of the swing just clears what is under him. On something too low to clear it from, any
const clearOf = (s, l, G) => { const most = anchorOf(l).y - s.pos.y + sweepEnv(s.pos, _down, R) - G.clear; return most < LINE.min ? Infinity : most; };
// how long the free part of a rope may be: its range, less what lies round corners. A rope with some give (moves.js, rope.give) is as long as the longest throw there is (line.pickAnchor: the reach, a late press's grace, from the eye), or one thrown farther than its range would be let go as it catches
// A vine (greattree.js) is as long as it is, and the arm of who took it by its end
const rangeOf = l => { let far = l.vine !== undefined ? vineLong(W, l.vine) + VINE.reach : W.mv.rope.give ? ropeRangeOf(W) + LINE.grace + EYE : LINE.range; if (l.wraps) for (const b of l.wraps) far -= b.span; return far; };
// (moves.js, rope.give) he runs along a wall and what the rope is on is behind him: W is his legs' there, and no rope holds him back. e: the way from the anchor to him
const ranPast = (s, e) => !!s.run && !!W.mv.rope.give && s.vel.x * e.x + s.vel.z * e.z > 0.1 * Math.sqrt(s.vel.x * s.vel.x + s.vel.z * s.vel.z);
// (tow.js) a rope on the car winds shorter, and one on a car that goes pulls him off his feet instead of running out
const _cv = V3(), _cu = V3(), leastOf = l => l.car ? TOW.min : LINE.min, dragged = l => !!l.car && towSpeed(l, _cv).lengthSq() > TOW.drag * TOW.drag;
// what he is held against at the end of the free part: the car's speed, or, where the rope to it is bent, how fast the car draws the rope round the bend
export const bent = l => !!l.wraps && l.wraps.length > 0;
function endSpeed(s, l, to) { towSpeed(l, to); if (!bent(l)) return to; const k = to.dot(_cu.subVectors(l.at, l.wraps[0].at).normalize()); return k > 0 ? to.subVectors(anchorOf(l), s.pos).normalize().multiplyScalar(k) : to.set(0, 0, 0); }
export function reelRope(s, l, dt, other) {
  _e.subVectors(s.pos, anchorOf(l)); const r = _e.length(); if (r < 1e-6) return; _e.divideScalar(r); if (!l.body && ranPast(s, _e)) { l.u = 0; l.r = Math.max(l.r, Math.min(r, rangeOf(l))); return; } const V = W.mv.rope.reel, o = fixedRope(l) ? null : l.body;
  _o.copy(s.vel); if (o) _o.sub(o.vel); else if (l.car) _o.sub(endSpeed(s, l, _cv)); const vr = _o.dot(_e); _t.copy(_o).addScaledVector(_e, -vr); const vt = _t.length(), ac = vt * vt / Math.max(r, 1);
  // the reel winds up, and stalls against the turn it is making: its power is the pull times its speed, and the pull has a limit
  // two reels on one point wind faster. On two points they work against each other as much as with: taut against the other rope, this one has nothing to wind, and you hang between them
  // and at an angle each winds only its share, so that together they are no faster than one
  const c = other ? _d.subVectors(s.pos, anchorOf(other)).normalize().dot(_e) : 1, twin = other && c > 0.9, fought = other && !twin && r > l.r + 0.2;
  const G = W.mv.rope.swing, least = l.wraps && l.wraps.length ? WRAP.least : leastOf(l); let far = Infinity, wind = 0;
  if (G) { far = Math.max(rangeOf(l) - (l.vine !== undefined ? VINE.reach : 0), l.r); // S gives it out to its range and no farther, and goes down a vine to its end
    const low = () => { const most = clearOf(s, l, G); if (l.r > r) l.r = Math.max(Math.min(l.r, most), r); return Math.max(0, Math.min(G.most, (l.r - most) * G.rise)); }; // for the ground's sake: slack goes at once, for nobody feels it, and the rest is wound smoothly
    if (s.reel > 0) { l.r = Math.min(l.r, Math.max(least, r)); if (!o && G.lift) { if (onFeet(s)) { if (!s.wantGrab && r > l.r - 0.3 && _e.y < -0.1 && s.vel.y < G.lift) { s.vel.y = G.lift; s.crawl = null; s.contact = null; } } else { wind = low(); if (wind <= V.in) wind = 0; } } } // (W takes the slack in at once: it pulls nobody. lift: where the ground is too near for the swing, W winds as fast as no key does, or he would be dragged along it)
    else if (!o && onFeet(s) && !dragged(l)) { l.r = Math.max(l.r, Math.min(r, far)); l.u = 0; return; } // on his feet it runs out as he walks
    else if (!o && !s.reel) wind = low(); }
  const v = wind ? wind : G && !o && !s.reel ? 0 : !V || o && !W.mv.rope.drift ? 0 : W.gravity && s.reel > 0 ? V.in : W.gravity && s.reel < 0 ? V.out : V.idle;
  const want = fought || !v || ac >= LINE.maxG ? 0 : wind ? v /* (the reel's power and its top speed are the keys') */ : _o.length() >= LINE.top ? 0 : Math.min(twin ? v * LINE.twin : other ? v * Math.sqrt(Math.max(0, (1 + c) / 2)) : v, LINE.power * (twin ? 2 : 1) / Math.max(ac, 1));
  const quick = (W.gravity && W.mv.rope.give && !wind ? V.in / W.mv.rope.give.ease : wind && G.haul || LINE.accel) * dt; l.u += Math.max(-quick, Math.min(quick, want - l.u)); l.r = Math.max(least, l.r - l.u * dt); if (l.r > far) { l.r = far; l.u = 0; }
  if (W.gravity && !o && l.r <= least) l.u = 0; // (wound all the way in, the reel is still: here a body hangs from its rope, and a reel that went on would shake it)
  const wide = vt * vt / (LINE.maxG * 1.25); l.r = Math.max(l.r, G ? Math.min(wide, r + ac * dt * dt / 4) : wide); // come on too fast for this radius: it pays out rather than breaking you (a rope to swing on no faster than half of what he would fly out by himself: any slack, and the next tick would catch him with twice the turn)
}
/* A rope meets a trunk by bending round it: a stack of points on box edges (l.wraps, the nearest to the owner last), each where the rope is the shortest it can be. The rope's length is
   one length, so a bend takes its straight run (span) out of the free part (l.r), and undoing the bend gives it back. Only + - * / and square roots and the signs of them, so it replays. */
const WRAP = { most: 6, least: 0.5, shrink: 0.05, out: 0.02, off: 0.02 }; // shrink: a rope only touches a box this far inside its skin, or its own anchor would count. out: the bend is this far off the edge. off: metres past the edge's plane before a bend comes off
const _m = V3(), _eu = V3(), _through = [];
// the box a segment a to b goes through, deepest first met: { st, inAx, inSg, outAx, outSg } or null
function through(a, b) {
  let best = null, bt = 1; const list = near(gridOf(W), Math.min(a.x, b.x) - 0.01, Math.min(a.z, b.z) - 0.01, Math.max(a.x, b.x) + 0.01, Math.max(a.z, b.z) + 0.01, _through); // (the boxes that meet the segment's square over the ground, in order: grid.js)
  for (let j = 0; j < list.length; j++) { const st = W.stars[list[j]]; if (st.s) continue;
    let t0 = 0, t1 = 1, inAx = -1, outAx = -1, inSg = 0, outSg = 0, hit = true;
    for (let k = 0; k < 3; k++) { const o = a.getComponent(k), d = b.getComponent(k) - o, lo = st.min.getComponent(k) + WRAP.shrink, hi = st.max.getComponent(k) - WRAP.shrink;
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { hit = false; break; } continue; }
      let ta = (lo - o) / d, tb = (hi - o) / d, sa = -1, sb = 1; if (ta > tb) { const q = ta; ta = tb; tb = q; sa = 1; sb = -1; }
      if (ta > t0) { t0 = ta; inAx = k; inSg = sa; } if (tb < t1) { t1 = tb; outAx = k; outSg = sb; } if (t0 >= t1) { hit = false; break; } }
    if (hit && inAx >= 0 && outAx >= 0 && t0 < bt) { bt = t0; best = { st, inAx, inSg, outAx, outSg }; }
  }
  return best;
}
// the point on box st's edge (faces inAx/inSg and outAx/outSg) where a rope from a to p is shortest, into out
function edgePoint(st, f, a, p, out) {
  const c = 3 - f.inAx - f.outAx, e1 = (f.inSg > 0 ? st.max : st.min).getComponent(f.inAx) + f.inSg * WRAP.out, e2 = (f.outSg > 0 ? st.max : st.min).getComponent(f.outAx) + f.outSg * WRAP.out;
  const da = Math.sqrt(sq(a.getComponent(f.inAx) - e1) + sq(a.getComponent(f.outAx) - e2)), dp = Math.sqrt(sq(p.getComponent(f.inAx) - e1) + sq(p.getComponent(f.outAx) - e2));
  const za = a.getComponent(c), z = za + (p.getComponent(c) - za) * (da + dp > 1e-9 ? da / (da + dp) : 0);
  out.setComponent(f.inAx, e1); out.setComponent(f.outAx, e2); out.setComponent(c, Math.max(st.min.getComponent(c), Math.min(st.max.getComponent(c), z))); return out;
}
// the free part is this long now. A rope on the car (tow.js) whose free part is used up, and the car flies on: past LINE.snap more it lets him go
function freeIs(l, r) { if (l.car && r < WRAP.least) l.short = (l.short || 0) + WRAP.least - r; else if (r > WRAP.least) l.short = 0; l.r = Math.max(WRAP.least, r); }
function snaps(s, l) { const side = l.side; releaseLine(s, false, l); emit('ropebreak', { id: s.id, side, g: 0 }); return false; }
// is a rope from a to p still bent at w? And a new bend of it at the box h it goes through
function holds(w, a, p) { _m.set(0, 0, 0).setComponent(3 - w.f.inAx - w.f.outAx, 1); _e.subVectors(w.at, a); _m.cross(_e); const len = _m.length(); return !(len > 1e-6 && _m.dot(_eu.subVectors(p, w.at)) * w.sg / len < -WRAP.off); }
function bendAt(h, a, p) {
  const w = { st: h.st, f: { inAx: h.inAx, inSg: h.inSg, outAx: h.outAx, outSg: h.outSg }, at: V3(), sg: 1, span: 0 }; edgePoint(h.st, w.f, a, p, w.at); w.span = w.at.distanceTo(a);
  _m.set(0, 0, 0).setComponent(3 - h.inAx - h.outAx, 1); _e.subVectors(w.at, a); _m.cross(_e); w.sg = _m.dot(_eu.subVectors(h.st.c, w.at)) < 0 ? -1 : 1; return w; // the box is on one side of the plane through the anchor and the edge: the rope bends while its owner is on that side
}
// the same rule at the other end, for a rope on the car, whose end moves: the bend nearest the car slides, comes off, or gets another before it. The nearest to him is wrapRope's
function farEnd(s, l) {
  const ws = l.wraps; if (!ws || !ws.length) return true;
  while (ws.length > 1) { const w = ws[0], n = ws[1], had = l.r + w.span + n.span; if (!holds(w, l.at, n.at)) { ws.shift(); n.span = n.at.distanceTo(l.at); freeIs(l, had - n.span); continue; } edgePoint(w.st, w.f, l.at, n.at, w.at); w.span = w.at.distanceTo(l.at); n.span = n.at.distanceTo(w.at); freeIs(l, had - w.span - n.span); break; }
  for (let k = 0; k < 4; k++) { const n = ws[0], h = through(l.at, n.at); if (!h) break; if (h.inAx === h.outAx || ws.length >= WRAP.most) return snaps(s, l); const w = bendAt(h, l.at, n.at); if (w.span < 1e-4) break; const had = l.r + n.span; n.span = n.at.distanceTo(w.at); ws.unshift(w); freeIs(l, had - w.span - n.span); }
  return true;
}
// false: the rope is gone
function wrapRope(s, l) {
  if (l.body) return true; if (l.car && !farEnd(s, l)) return false; const ws = l.wraps || (l.car ? [] : l.wraps = []); // (on the car: none until it bends)
  for (let n = 0; n < WRAP.most && ws.length; n++) { // undo first
    const w = ws[ws.length - 1], q = ws.length > 1 ? ws[ws.length - 2].at : l.at;
    if (!holds(w, q, s.pos)) { ws.pop(); l.r += w.span; continue; }
    edgePoint(w.st, w.f, q, s.pos, _t); const span = _t.distanceTo(q); freeIs(l, l.r + w.span - span); w.at.copy(_t); w.span = span; break; // the rope slides along the edge
  }
  for (let n = 0; n < 4; n++) {
    const a = anchorOf(l), h = through(a, s.pos); if (!h) break;
    if (h.inAx === h.outAx || ws.length >= WRAP.most) { if (W.mv.rope.through) break; return snaps(s, l); }
    // the edge is where the rope goes in on its way from the anchor and where it comes out
    const w = bendAt(h, a, s.pos); if (w.span < 1e-4) break;
    ws.push(w); l.wraps = ws; freeIs(l, l.r - w.span);
  }
  return !(l.short > LINE.snap) || snaps(s, l);
}
// the length, after the move. Closer than the rope is long, the rope is that much shorter from now on; at its end the body is held, as an arm holds it (physics.tether).
// hit: the room has just put this body back where it may be, so only its speed is the rope's to change this time. most: the energy the body may leave with (physics.tether)
const SLACK = 1e-4;
/* A rope to swing on that runs out behind him (moves.js, rope.swing.pay). Where he has some speed along the swing the catch turns all he has along it (ropeLength, back). Flying straight away from the anchor there is next to none, and he would hang there dead: the rope runs out after him instead, and turns his
   flight along the swing, slowly at first and then faster, always across it and never against it, so his speed keeps its size and no energy comes or goes. It holds him, at the length it has by then, when most of his speed is along the swing (l.pay: the last tick it ran out). With none along it at all, it turns him the way he looks.
   In a run, and on his feet (but with W, which pulls), it only runs out, and at the end of its range it lets him go. e: the unit way from the anchor, vr: his speed along it, _t the rest of it. True: it held nothing back */
function payOut(s, l, r, e, vr, hit, two) {
  const G = W.mv.rope.swing.pay, sp = s.vel.length(), feet = onFeet(s); if (feet ? s.reel > 0 : vr < G.from || vr < (W.tick - l.pay <= 1 ? G.near : two ? G.two : G.share) * sp) return false;
  if (r >= rangeOf(l)) { if (vr <= G.from - W.mv.rope.reel.out) return false; releaseLine(s, false, l); return true; } // (let out with S to its end, it holds him)
  l.r = r; l.u = 0; l.pay = W.tick; if (hit || feet || s.run) return true;
  const a = (G.turn + G.more * _t.length() / sp) * STEP; _t.add(s.aim).addScaledVector(e, -s.aim.dot(e)); _t.addScaledVector(s.vel, -_t.dot(s.vel) / (sp * sp)); const across = _t.length(); if (across < 1e-6) return true;
  s.vel.multiplyScalar(dcos(a)).addScaledVector(_t, dsin(a) * sp / across); return true;
}
/* A rope that goes taut with some give (moves.js, rope.give). What the swing itself needs of it, the turn and his weight, it always takes; what is more than that it takes off over give.take seconds, and never with more than give.pull altogether. Until then the rope runs out with him.
   Where he moves across it, it only turns him, and his speed goes into the swing; the straighter he moves against it the more of it is taken off along the rope, as a real one does. vr: his speed along the rope, _t the rest of it. False: the rope only has to hold him (physics.tether) */
function takeUp(s, l, r, e, vr, hit, two) {
  const G = W.mv.rope.give, feet = onFeet(s), most = G.pull * (two ? G.two : 1) * STEP;
  if ((s.reel <= 0 && (feet || s.run) || ranPast(s, e)) && !dragged(l)) { if (r >= rangeOf(l) && vr > 0) { releaseLine(s, false, l); return true; } l.r = r; l.u = 0; return true; }
  const t2 = _t.lengthSq(), need = vr + l.u, swing = Math.max(0, t2 / r - W.gravity * e.y) * STEP, over = need - swing;
  if (hit) { l.r = r; if (vr > 0) s.vel.addScaledVector(e, -Math.min(vr, most)); return true; }
  if (over <= G.end && need <= most) return false;
  l.r = r; const a = Math.min(most, Math.min(need, swing) + Math.max(0, over) * STEP / G.take); if (a <= 0) return true;
  const out = Math.min(a, Math.max(0, vr)), sp = s.vel.length(), t = Math.sqrt(t2);
  if (out > 0 && t > 1e-6) { const sin = vr / sp, k = sin <= G.keep ? 1 : (1 - sin) / (1 - G.keep), cos = t / sp;
    // (across his flight, toward the swing: k of it; along the rope: the rest)
    s.vel.addScaledVector(e, -out * (k * cos + 1 - k)).addScaledVector(_t, out * k * sin / t); if (k === 1) s.vel.multiplyScalar(sp / s.vel.length());
  } else s.vel.addScaledVector(e, -out);
  s.vel.addScaledVector(e, out - a); return true;
}
// most: the energy he may leave with, and towMost the same as the car sees it, for a rope on it (tow.js): he is held against its speed
export function ropeLength(s, hit, most = Infinity, towMost = most) {
  const two = !!s.line2;
  for (const l of [s.line, s.line2]) { if (!l || !fixedRope(l) || !wrapRope(s, l)) continue;
    if (!l.car) { holdLength(s, l, hit, most, two); continue; }
    const r = s.pos.distanceTo(anchorOf(l)); if (r > rangeOf(l) + LINE.snap) { releaseLine(s, false, l); continue; } // (left behind something, he lets go)
    if (r > l.r && dragged(l) && onFeet(s)) { s.grab = false; s.crawl = null; s.contact = null; }
    const v = endSpeed(s, l, _tv); s.vel.sub(v); holdLength(s, l, hit, !bent(l) ? towMost : v.lengthSq() > 0 ? Infinity : most, two); s.vel.add(v);
  }
}
const _tv = V3();
function holdLength(s, l, hit, most, two) {
  const at = anchorOf(l); _e.subVectors(s.pos, at); const r = _e.length(); if (r < 1e-6) return;
  if (r > l.r + LINE.snap) { if (W.mv.rope.reel && r <= GRAV.rope + LINE.snap) l.r = r; /* (a rope that winds pays out, as the weightless one does) */ else { releaseLine(s, false, l); return; } } // what it was on jumped, or you did
  if (W.mv.rope.swing && r <= l.r) { if (r > l.r - (s.reel < 0 ? W.mv.rope.swing.slack : W.mv.rope.swing.up) && !onFeet(s)) l.r = Math.max(leastOf(l), r); return; } // (a rope to swing on stays as long as it is, and catches him where it ends. Next to no slack, at the top of a swing, it takes up, or he would drop on to it)
  if (r < l.r - SLACK) { l.r = Math.min(l.r, Math.max(leastOf(l), r)); return; }
  if (r <= l.r) return;
  _e.divideScalar(r); const vr = s.vel.dot(_e); _t.copy(s.vel).addScaledVector(_e, -vr); const g = _t.lengthSq() / l.r;
  if (g > GRAV.breakG && !W.mv.rope.reel) { const side = l.side; releaseLine(s, false, l); emit('ropebreak', { id: s.id, side, g }); return; }
  if (W.mv.rope.give) { if (!takeUp(s, l, r, _e, vr, hit, two)) tether(s, at, l.r, l.u, two, l.u ? Infinity : most); return; }
  if (W.mv.rope.swing && payOut(s, l, r, _e, vr, hit, two)) return;
  if (hit) { if (vr > 0) s.vel.addScaledVector(_e, -vr); } else if (W.mv.rope.reel) { const S = W.mv.rope.swing, caught = S && vr >= S.pay.from && vr >= S.pay.near * s.vel.length(); tether(s, at, l.r, l.u, two, S && (caught || !l.u) ? most : Infinity, caught ? Infinity : undefined);
    if (caught && s.run) { const sp = s.vel.length(), n = s.run.n; s.vel.addScaledVector(n, -s.vel.dot(n)); const on = s.vel.length(); if (on > 1e-6) s.vel.multiplyScalar(sp / on); } } // (in a run the swing is along the wall: none of it goes into the wall, or off it)
  else tether(s, at, l.r, 0, two, most); // (a rope that winds: the angular momentum about the anchor is kept, as in a weightless room)
  }

/* The impact. Any surface, one rule: the speed into it at contact picks a tier (IMPACT_TIERS), and the same speed always picks the same one.
   It is settled GRAV.rollAfter ticks later, so that a roll pressed a moment late still counts; nothing else can happen in between. */
const tierOf = v => W.mv.rope.safe ? 0 : v >= GRAV.hurtFull ? 3 : v >= GRAV.hurtLegs ? 2 : v >= GRAV.hurt ? 1 : 0;
// from physics.bounce, as a body meets a surface of normal n at `speed` into it. True: the body is in a roll and goes on along the surface, and the surface has nothing more to say
export function landing(s, n, speed) {
  if (s.full || s.orb) return false; const G = GRAV;
  if (s.dive && n.y >= G.footing) {
    s.dive = false; s.prone = true; s.wantCrouch = true; s.crouched = true; s.noProne = true; s.tuckT = 0;
    s.grab = false; s.absorb = null; s.run = null; s.swing = null; s.hit = null;
    s.vel.y = 0; s.vel.x *= DIVE.landKeep; s.vel.z *= DIVE.landKeep;
    s.crawl = V3().copy(s.vel);
    emit('bump', { id: s.id, speed, caught: true });
    return true;
  }
  if (W.mv.land && n.y >= G.footing && !s.roll && weigh(s, n, speed)) return true;
  if (W.roll && s.tucked && !s.roll && speed >= G.rollFrom && tierOf(speed) <= 1 && landRoll(s, n, speed)) return true;
  // (moves.js, roll) a fast landing with speed along the ground rolls with no key, and goes on with just that speed
  if (W.roll && W.mv.roll && !s.roll && n.y >= G.footing && speed >= G.rollFrom && tierOf(speed) <= 1 && s.vel.lengthSq() - speed * speed >= W.mv.roll * W.mv.roll && landRoll(s, n, speed, true)) return true;
  if (speed >= G.rest && !(s.hit && s.hit.speed >= speed)) {
    const tier = tierOf(speed); s.hit = { tick: W.tick, tier, speed, vt: V3().copy(s.vel).addScaledVector(n, speed) };
    if (s.roll && s.roll.kind === 'air') s.roll = null;
    if (W.tick - s.rollTry <= G.rollBefore) { settle(s, true); if (s.roll) return true; return false; }
    if (tier > 0) s.pushCd = Math.max(s.pushCd, (G.stagger + G.rollAfter) * STEP); // too hard for hands: nothing is caught on the way off it, until the stagger is over
  }
  if (W.mv.land && s.roll && s.roll.kind !== 'air' && n.y >= G.footing) { s.vel.y = Math.max(0, s.vel.y); return true; } // (rolling over a low step takes none of his speed and throws him up from it no more than a step does)
  if (s.roll && s.roll.kind !== 'air') { const vn = s.vel.dot(n); if (vn < 0) s.vel.addScaledVector(n, -vn); return true; }
  return false;
}
/* The landing of a body with weight (moves.js, land). The ground stops the fall and nothing else: he is on his feet, or in the roll, with what he had along the ground, and the price of the fall is taken from that over the next moment (payLanding).
   True: he has landed. A body with no legs for it, or held by somebody, lands as in any room */
function weigh(s, n, speed) {
  const L = W.mv.land; if (s.fr.legs || s.zombie || W.tick < s.stunT || s.heldBy || s.hold || s.block) return false;
  const fall = Math.min(speed, Math.max(0, -s.vel.y)), flat = Math.sqrt(sq(s.vel.x) + sq(s.vel.z)); s.vel.y = 0; // (on an edge of something low too: the room lifts him over it, and his speed over the ground is as it was)
  const hard = fall > L.hard, tuck = s.tucked && s.tuckAt >= 0 && (W.tick - s.tuckAt) * STEP <= L.press, rolls = !!W.roll && flat >= L.flat && !(s.line && !tuck) && (hard || tuck && fall >= GRAV.rollFrom);
  let lose = fall <= L.free ? 0 : hard ? L.most : L.some * (fall - L.free) / (L.hard - L.free), time = hard ? L.late : L.soon; if (rolls && tuck) { lose = Math.min(lose, L.timed); time = GRAV.rollLand * STEP; }
  s.grab = false; s.crawl = null; s.absorb = null; s.run = null; s.swing = null; s.hit = null; s.pay = lose > 0 ? { left: Math.round(time / STEP), k: dexp(dlog(1 - lose) / Math.round(time / STEP)) } : null;
  if (rolls) { for (const l of [s.line, s.line2]) if (l) releaseLine(s, false, l); s.roll = { start: W.tick, end: W.tick + GRAV.rollLand, kind: 'land', own: true }; emit('roll', { id: s.id, kind: 'land', speed, out: flat, at: s.pos.toArray() }); return true; }
  s.crawl = V3().copy(s.vel); if (speed > GRAV.rest) emit('bump', { id: s.id, speed, caught: true });
  if (fall > L.free) s.absorb = { t: 0, T: Math.min(ABSORB.max, ABSORB.base + ABSORB.perSpeed * speed), v0: flat, vn: speed, n: n.clone(), soft: true };
  return true;
}
// a tick of the price: from his speed over the ground, and from his legs' own. A rope or a run along a wall ends it
export function payLanding(s) { const p = s.pay; if (s.full || s.line || s.run || p.left-- <= 0) { s.pay = null; return; } s.vel.x *= p.k; s.vel.z *= p.k; if (s.crawl) s.crawl.multiplyScalar(p.k); }
/* The landing roll (a world made with `roll`). One rule for every surface and every arrival: knees up at the contact, the body goes over its shoulder and what it arrived with goes on along the surface,
   the way it was going there, or the way he looks when he came straight down onto it. Nothing is read but the speed and the surface; a body with no legs for it, or with its hands full, lands as ever */
// own: it came by itself, and nothing of the fall is turned along the ground. It keeps nobody's hands or legs busy: whatever he does next ends it (world.applyCommand)
function landRoll(s, n, speed, own = false) {
  if (s.fr.legs || W.tick < s.stunT || s.heldBy || s.hold || s.block) return false; const G = GRAV, all = s.vel.length();
  _t.copy(s.vel).addScaledVector(n, speed); const along = _t.length();
  if (along < G.rollLook) { _t.copy(s.aim).addScaledVector(n, -s.aim.dot(n)); if (_t.lengthSq() < 1e-6) _t.copy(s.fwd).addScaledVector(n, -s.fwd.dot(n)); if (_t.lengthSq() < 1e-6) return false; }
  s.vel.copy(_t.normalize()).multiplyScalar(own ? along : Math.max(along, Math.min(all * G.rollKeep, G.rollTop)));
  s.grab = false; s.crawl = null; s.absorb = null; s.run = null; s.swing = null; s.hit = null; for (const l of [s.line, s.line2]) if (l) releaseLine(s, false, l);
  s.roll = { start: W.tick, end: W.tick + G.rollLand, kind: 'land' }; if (own) s.roll.own = true; emit('roll', { id: s.id, kind: 'land', speed, out: s.vel.length(), at: s.pos.toArray() }); return true;
}
// out of a landing roll onto his feet: a walk from the speed he has, which the legs bring to their own pace, or to a stop with no key (applyCommand)
export function outOfRoll(s) { s.roll = null; if (s.contact && s.contact.n.y >= GRAV.footing && !s.full && !s.fr.legs) { const n = s.contact.n; s.crawl = V3().copy(s.vel).addScaledVector(n, -s.vel.dot(n)); } }
// how far through a landing roll a soldier is, 0 to 1, or -1 when he is in none (the world is a parameter: it reads no other). On a mirror there is no state: the page counts GRAV.rollLand ticks from the `roll` event
export const rollOf = (w, s) => s.roll && s.roll.kind === 'land' ? Math.min(1, Math.max(0, (w.tick - s.roll.start) / (s.roll.end - s.roll.start))) : -1;
function settle(s, rolled) {
  const h = s.hit, G = GRAV; s.hit = null; if (s.full) return;
  const works = rolled && h.speed < G.rollMost; let tier = h.tier;
  if (rolled) { s.rollTry = -1e9; emit('roll', { id: s.id, kind: 'land', speed: h.speed }); }
  if (works) { tier = Math.max(0, tier - 1); s.vel.copy(h.vt).multiplyScalar(G.rollKeep); s.grab = false; s.crawl = null; s.absorb = null; s.run = null; s.swing = null; s.roll = { end: W.tick + G.rollTicks, kind: 'land' }; }
  if (h.tier > 0) emit('impact', { id: s.id, speed: h.speed, tier: IMPACT_TIERS[tier], rolled: works, at: s.pos.toArray() });
  if (tier > 0) { s.stunT = W.tick + G.stagger; s.staggerT = Math.max(s.staggerT, W.time + G.stagger * STEP); for (const l of [s.line, s.line2]) if (l) releaseLine(s, false, l); }
  if (tier === 2) freezePart(s, 'legs', null); else if (tier === 3) freezePart(s, 'torso', null);
}
// each tick, before a body moves: an impact whose moment for a late roll has passed is settled as it was, and a roll that has run its ticks ends (on the ground, standing)
export function settleImpacts(s) {
  if (W.mv.land) { if (!s.tucked) s.tuckAt = -1; else if (!(s.tuckAt >= 0)) s.tuckAt = W.tick; }
  if (s.hit && W.tick - s.hit.tick >= GRAV.rollAfter) settle(s, false);
  if (s.roll && W.tick >= s.roll.end) { if (s.roll.kind === 'ground' && s.contact && s.contact.n.y >= GRAV.footing && !s.full && !s.line && !s.line2) { s.vel.set(0, 0, 0); s.grab = true; }
    if (s.roll.kind === 'land' && s.roll.start != null) outOfRoll(s); else s.roll = null; }
}

