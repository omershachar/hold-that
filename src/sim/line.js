// The line: a tether from either hand, held on the key. It goes where you look, and the suit's reel takes it in. The line pulls along itself and
// nothing else, so about the anchor your angular momentum stays what it was: as the radius falls your speed rises as 1/r, and the turn tightens with it. What stops it is the
// body: the reel stalls when the turn pulls LINE.maxG. Let go and you fly off along the tangent. Off a person the two of you share the pull, as with any push off them.
//
// Let go of a fast line with a blade on you and the next second is the whip: the cut goes through whatever would have stopped it, and being shot no longer stops it.
// Everything has its price: you are on a straight line anyone can read, with no jets to change it, and it is over at the first landing, kick or cut.
import { V3, EYE, LINE, WHIP, GRAV, TUNE, ropeRangeOf, ROPE_IN } from './constants.js';
import { W, emit } from './ctx.js';
import { rayAABB, rayEnv, los, anchored, pushShare, tether } from './physics.js';
import { fixedRope, ropeKick, ropePoints, ropeReel } from './gravity.js';
import { gridOf, near as nearStars } from './grid.js';

const _e = V3(), _d = V3(), _t = V3(), _o = V3(), _near = [];
const eye = (s, out) => out.copy(s.pos).addScaledVector(s.up, EYE);

// where a line would go right now: where you look, the one mark on the screen, as with a shot or a cut. A body close to the crosshair, or the first thing under it, or a star just off it,
// so that it can be had at speed. { at, body, star, dist } or null. w so the client can ask its mirror
// grace: metres past the range. What the crosshair promised a moment ago is still good when the press lands, a tick or a round trip later
export function pickAnchor(s, w = W, grace = 0, side = 0) {
  eye(s, _e); _d.copy(s.aim); const range = ropeRangeOf(w) + grace, bodyRange = LINE.bodyRange + grace;
  let best = null; const under = rayEnv(_e, _d); let near = Math.min(under, range);
  for (const o of w.soldiers) {
    if (o === s || o.dormant) continue; _t.subVectors(o.pos, _e); const d = _t.length(); if (d > bodyRange || d < 2 || d > near) continue;
    if (_t.dot(_d) / d >= LINE.bodyCone && los(_e, o.pos)) { near = d; best = { at: o.pos.clone(), body: o, star: null, dist: d }; }
  }
  if (best) return best;
  // (the stars are looked up in the grid, grid.js: those that meet the ray up to its end, then those within the range, each list in the order of the stars)
  const g = gridOf(w);
  if (under <= range && under > 2) { let on = null; const u = under + 0.01, ex = _e.x + _d.x * u, ez = _e.z + _d.z * u, list = nearStars(g, Math.min(_e.x, ex) - 0.01, Math.min(_e.z, ez) - 0.01, Math.max(_e.x, ex) + 0.01, Math.max(_e.z, ez) + 0.01, _near);
    for (let j = 0; j < list.length; j++) { const st = w.stars[list[j]], hit = rayAABB(_e, _d, st); if (hit >= 0 && Math.abs(hit - under) < 0.01) { on = st; break; } } return { at: _e.clone().addScaledVector(_d, under), body: null, star: on, dist: under }; }
  let bc = LINE.cone; const list = nearStars(g, _e.x - range - 0.01, _e.z - range - 0.01, _e.x + range + 0.01, _e.z + range + 0.01, _near);
  for (let j = 0; j < list.length; j++) { const st = w.stars[list[j]];
    _t.subVectors(st.c, _e); const d = _t.length(), c = _t.dot(_d) / d; if (c < bc || d > range + st.s) continue;
    _t.divideScalar(d); const hit = rayAABB(_e, _t, st); if (hit < 2 || hit > range || rayEnv(_e, _t) < hit - 0.5) continue;
    bc = c; best = { at: _e.clone().addScaledVector(_t, hit), body: null, star: st, dist: hit };
  }
  return best || (ROPE_IN[w.map]?.find ? wallNear(w, range, side) || (side ? wallNear(w, range, 0) : null) : null); // (nothing on that hand's side: the other side's, or the crosshair would promise a rope that misses)
}
/* a room to swing in (ROPE_IN's find): with open air under the crosshair, down a street or over the roofs, the rope finds a wall for itself, on the side of the hand that sends it (side): of the holds in rings round the look, the highest, less the farther it is from the look, for a rope from high up is what lifts you.
   _e and _d are pickAnchor's eye and look */
const RINGS = [0.18, 0.36, 0.62, 1], ROUND = [[0, 1], [0.5, 0.866], [-0.5, 0.866], [0.866, 0.5], [-0.866, 0.5], [1, 0], [-1, 0]], _r = V3(), _u = V3();
function wallNear(w, range, side) {
  _r.set(-_d.z, 0, _d.x); if (_r.lengthSq() < 1e-4) return null; _r.normalize(); _u.crossVectors(_r, _d);
  let best = null, most = 0; for (const k of RINGS) for (const [x, y] of ROUND) { if (x * side < 0) continue; _t.copy(_d).addScaledVector(_r, x * k).addScaledVector(_u, y * k).normalize(); const d = rayEnv(_e, _t), up = Math.min(30, _t.y * d) - k * 12; if (d > range || d < 6 || up <= most) continue; most = up; best = { at: _e.clone().addScaledVector(_t, d), body: null, star: null, dist: d }; }
  return best;
}
// frozen legs do not stop a rope, in any room: the hands fire it, and only frozen arms (or the whole suit) leave you without one
export const canLine = s => W.lines !== false && !s.inHand && !s.full && !s.fr.arms && !s.carry && !s.block && !s.heldBy && !s.hold && !s.zombie && (W.gravity ? W.tick >= s.stunT : s.lines > 0); // (under gravity there is no count: a hand's wait and the tank are the limits, world.js and gravity.js)
// an endless battle (createWorld's lines: 'endless'): a rope fired uses none up, so a soldier in flight is never out of them. Everything else about a rope is the same
export const endlessLines = w => w.lines === 'endless';
export function fireLine(s, side) {
  if (!canLine(s)) return false;
  const a = pickAnchor(s, W, LINE.grace, side); if (!a) return false;
  _d.subVectors(a.body ? a.body.pos : a.at, s.pos);
  const l = { side, at: a.at, body: a.body, r: _d.length(), u: 0, t: 0, v0: lineSpeedOf(s, a.body) }; if (s.line) s.line2 = l; else s.line = l; if (a.body) a.body.hookedBy = s;
  if (W.gravity) { if (!W.reelRope) ropeKick(s, l); /* (a rope that reels, createWorld's reelRope, catches as the weightless one does: with no kick) */ } else if (!endlessLines(W)) s.lines--;
  s.grab = false; s.crawl = null; s.absorb = null; s.swing = null; s.roll = null; s.pushCd = Math.max(s.pushCd, 0.2); s.whip = null;
  const ps = s.pilot != null ? W.pilots[s.pilot] : null; if (ps) ps.stats.lines++;
  emit('line', { id: s.id, side, at: [a.at.x, a.at.y, a.at.z], body: a.body ? a.body.id : -1 });
  return true;
}
// how fast you and what you are on are parting: the speed that counts for the whip
const lineSpeedOf = (s, o) => o && !anchored(o) ? _o.subVectors(s.vel, o.vel).length() : s.vel.length();
export const ropeOn = (s, side) => s.line && s.line.side === side ? s.line : s.line2 && s.line2.side === side ? s.line2 : null;
// one rope comes off (the first, if you don't say). Only the last one off can be a whip: while the other holds you are still being pulled
export function releaseLine(s, letGo = false, l = s.line) {
  if (!l) return;
  if (l === s.line) { s.line = s.line2; s.line2 = null; } else if (l === s.line2) s.line2 = null; else return;
  if (l.body && l.body.hookedBy === s && !(s.line && s.line.body === l.body)) { l.body.hookedBy = null; for (const o of W.soldiers) if ((o.line && o.line.body === l.body) || (o.line2 && o.line2.body === l.body)) { l.body.hookedBy = o; break; } } // someone else may still have one on them
  const sp = lineSpeedOf(s, l.body); if (W.gravity) s.handT[l.side < 0 ? 0 : 1] = W.time + GRAV.refire;
  if (letGo && !s.line && l.t >= WHIP.after && s.blade && sp >= WHIP.min && sp >= l.v0 + WHIP.gain) { s.whip = { until: W.time + WHIP.window }; const ps = s.pilot != null ? W.pilots[s.pilot] : null; if (ps) ps.stats.whips++; emit('whip', { id: s.id, speed: s.vel.length() }); }
  emit('lineoff', { id: s.id, side: l.side });
}
// a blade's swing, from the eye to the end of its reach, cuts any rope it passes close to: yours, a friend's or a foe's. Returns how many
export function cutRopes(s, aim, reach) {
  eye(s, _e); let n = 0; const ps = s.pilot != null ? W.pilots[s.pilot] : null;
  for (const o of W.soldiers) for (const l of [o.line, o.line2]) { if (!l || (W.gravity && o === s)) continue; // (where a rope is what holds you up, your own blade passes through your own)
    const pts = ropePoints(o, l); let cut = false; for (let k = 0; k < pts.length - 1 && !cut; k++) cut = segDist(_e, aim, reach, pts[k], pts[k + 1]) <= LINE.cut; if (!cut) continue;
    releaseLine(o, false, l); n++; if (ps) ps.stats.ropeCuts++; emit('ropecut', { id: o.id, by: s.id, at: [_c1.x, _c1.y, _c1.z] });
  }
  return n;
}
// where on a rope a point lies: its distance from the rope, with the share of the way from the anchor to the hand in _share.u
export const _share = { u: 0 };
export function ropeNear(p, o, l) {
  if (l.wraps && l.wraps.length) return bentNear(p, o, l);
  const at = l.body ? l.body.pos : l.at; _ab.subVectors(o.pos, at); const L2 = Math.max(_ab.lengthSq(), 1e-9), u = Math.max(0, Math.min(1, _pa.subVectors(p, at).dot(_ab) / L2)); _share.u = u;
  return _pa.copy(at).addScaledVector(_ab, u).distanceTo(p);
}
// a rope that bends round trunks is every straight run of it, from the anchor to the hand: the nearest of them counts, and the share is of the whole length along it
function bentNear(p, o, l) {
  const pts = ropePoints(o, l); let total = 0, gone = 0, best = Infinity, along = 0; for (let k = pts.length - 1; k > 0; k--) total += pts[k].distanceTo(pts[k - 1]);
  for (let k = pts.length - 1; k > 0; k--) { const a = pts[k], len = a.distanceTo(pts[k - 1]); _ab.subVectors(pts[k - 1], a);
    const u = Math.max(0, Math.min(1, _pa.subVectors(p, a).dot(_ab) / Math.max(len * len, 1e-9))), d = _pa.copy(a).addScaledVector(_ab, u).distanceTo(p); if (d < best) { best = d; along = gone + u * len; } gone += len; }
  _share.u = total > 1e-9 ? along / total : 0; return best;
}
// the point a share u of the way along a rope from its anchor to the hand, into out
export function ropeAt(o, l, u, out) {
  const at = l.body ? l.body.pos : l.at; if (!l.wraps || !l.wraps.length) return out.subVectors(o.pos, at).multiplyScalar(u).add(at);
  const pts = ropePoints(o, l); let total = 0; for (let k = pts.length - 1; k > 0; k--) total += pts[k].distanceTo(pts[k - 1]);
  let left = u * total; for (let k = pts.length - 1; k > 0; k--) { const len = pts[k].distanceTo(pts[k - 1]); if (left <= len || k === 1) return out.lerpVectors(pts[k], pts[k - 1], len > 1e-9 ? Math.min(1, left / len) : 0); left -= len; }
  return out.copy(at);
}
// how close a swing from p along unit d comes to the rope a to b, away from the hand: a rope starts at someone's body, and a swing the other way is not a cut. The point on the rope is left in _c1
const _ab = V3(), _pa = V3(), _c1 = V3(), _tip = V3();
function segDist(p, d, len, a, b) {
  _ab.subVectors(b, a); const L2 = Math.max(_ab.lengthSq(), 1e-9); let best = Infinity;
  for (let t = 1; t < len + 0.45; t += 0.9) { _tip.copy(p).addScaledVector(d, Math.min(t, len)); const u = Math.max(0, Math.min(1, _pa.subVectors(_tip, a).dot(_ab) / L2)); _pa.copy(a).addScaledVector(_ab, u); const dd = _pa.distanceTo(_tip); if (dd < best) { best = dd; _c1.copy(_pa); } }
  return best;
}
function pull(s, l, dt, other) {
  const at = l.body ? l.body.pos : l.at;
  _e.subVectors(s.pos, at); const r = _e.length(); if (r < 1e-6) return; _e.divideScalar(r);
  // knocked out past its length (a kick, a blast) the reel pays out rather than the rope parting; only a jump past its whole range (a teleport, a respawn) lets it go
  if (r > l.r + LINE.snap) { if (W.gravity || r > LINE.range + LINE.snap) { releaseLine(s, false, l); return; } l.r = r; }
  // a body in a block or in someone's hands takes the pull as they do, and it is theirs to answer for: you climb the line
  const b = l.body, o = b && !anchored(b) && !b.block && !b.heldBy && !b.hold ? b : null;
  _o.copy(s.vel); if (o) _o.sub(o.vel); const vr = _o.dot(_e); _t.copy(_o).addScaledVector(_e, -vr); const vt = _t.length(), ac = vt * vt / Math.max(r, 1);
  // the reel winds up, and stalls against the turn it is making: its power is the pull times its speed, and the pull has a limit
  // two reels on one point wind faster. On two points they work against each other as much as with: taut against the other rope, this one has nothing to wind, and you hang between them
  // and at an angle each winds only its share, so that together they are no faster than one
  const c = other ? lineDir(other, s).dot(_e) : 1, twin = other && c > 0.9, fought = other && !twin && r > l.r + 0.2;
  // (under gravity only a rope on a body adrift comes here, and it keeps its length: gravity.js has the rest)
  const want = fought || W.gravity || ac >= LINE.maxG || _o.length() >= LINE.top ? 0 : Math.min(twin ? LINE.reel * LINE.twin : other ? LINE.reel * Math.sqrt(Math.max(0, (1 + c) / 2)) : LINE.reel, LINE.power * (twin ? 2 : 1) / Math.max(ac, 1));
  l.u += Math.max(-LINE.accel * dt, Math.min(LINE.accel * dt, want - l.u)); l.r = Math.max(LINE.min, l.r - l.u * dt);
  l.r = Math.max(l.r, vt * vt / (LINE.maxG * 1.25)); // come on too fast for this radius: it pays out rather than breaking you
  if (r <= l.r) return;
  const dvr = Math.min(0, -l.u - vr); // the line only pulls: inwards, at the reel's speed, whatever was going outwards is gone
  if (o) { // on a body: only the pull, shared as any push off them is. The angular momentum about the two of them looks after itself
    const share = pushShare(s, o), over = r - l.r; s.vel.addScaledVector(_e, dvr * share); o.vel.addScaledVector(_e, -dvr * (1 - share)); s.pos.addScaledVector(_e, -over * share); o.pos.addScaledVector(_e, over * (1 - share)); o.grab = false; o.crawl = null; o.absorb = null; o.swing = null;
  } else tether(s, at, l.r, l.u, !!other); // on the room, or something holding it
}
export function linesStep(dt) {
  for (const s of W.soldiers) {
    if (s.held) { if (s.whip) s.whip.until += dt; continue; } // (stopped: its ropes hang as they are)
    if (s.whip) {
      if (W.time > s.whip.until || s.absorb || s.swing || s.grab) s.whip = null;
      else if (s.full || s.fr.arms) s.whip = null; // shot on the way in: the blade still arrives. With the swing it does not: a cut there is a blade's speed, and a frozen arm swings nothing
    }
    for (const l of [s.line, s.line2]) { if (!l) continue;
      const o = l.body; l.t += dt;
      // a held rope stays until you let go, your arms freeze, it is cut, or what it is on is gone. Weightless nothing else takes it: not a cut or a guard of your own, not a body you take hold of, not time.
      // Under gravity a rope still lets go when you cut, guard or hold, and after its time (GRAV.ropeLife, LINE.bodyLife): the forest's swing is built on it
      if (s.dormant || !canHold(s) || (o && o.dormant) || (W.gravity && !W.reelRope && ((s.absorb || s.swing) && !W.wallMoves || s.hold))) { releaseLine(s, false, l); continue; } // (a rope that reels, reelRope, is held as the weightless one is)
      if (W.gravity && l.t > (o ? LINE.bodyLife : GRAV.ropeLife)) { releaseLine(s, true, l); continue; }
      if (W.gravity && fixedRope(l)) { if (W.reelRope) ropeReel(s, l, dt, l === s.line ? s.line2 : s.line); continue; } // the tick's physics has done it: gravity.js (and a rope that reels winds here, for the next tick's)
      pull(s, l, dt, l === s.line ? s.line2 : s.line);
    }
  }
}
const _ld = V3(); const lineDir = (l, s) => _ld.subVectors(s.pos, l.body ? l.body.pos : l.at).normalize();
const canHold = s => !s.full && !s.fr.arms && !s.block && !s.heldBy;
