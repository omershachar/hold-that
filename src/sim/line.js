// The line: a tether from either hand, held on the key. It goes where you look, and the suit's reel takes it in. The line pulls along itself and
// nothing else, so about the anchor your angular momentum stays what it was: as the radius falls your speed rises as 1/r, and the turn tightens with it. What stops it is the
// body: the reel stalls when the turn pulls LINE.maxG. Let go and you fly off along the tangent. Off a person the two of you share the pull, as with any push off them.
//
// Let go of a fast line with a blade on you and the next second is the whip: the cut goes through whatever would have stopped it, and being shot no longer stops it.
// Everything has its price: you are on a straight line anyone can read, with no jets to change it, and it is over at the first landing, kick or cut.
import { V3, EYE, LINE, WHIP } from './constants.js';
import { W, emit } from './ctx.js';
import { rayAABB, rayEnv, los, anchored, pushShare, tether } from './physics.js';

const _e = V3(), _d = V3(), _r = V3(), _t = V3(), _o = V3();
const eye = (s, out) => out.copy(s.pos).addScaledVector(s.up, EYE);

// where a line would go right now: where you look, the one mark on the screen, as with a shot or a cut. A body close to the crosshair, or the first thing under it, or a star just off it,
// so that it can be had at speed. { at, body, star, dist } or null. w so the client can ask its mirror
// grace: metres past the range. What the crosshair promised a moment ago is still good when the press lands, a tick or a round trip later
export function pickAnchor(s, w = W, grace = 0) {
  eye(s, _e); _d.copy(s.aim); const range = LINE.range + grace, bodyRange = LINE.bodyRange + grace;
  let best = null; const under = rayEnv(_e, _d); let near = Math.min(under, range);
  for (const o of w.soldiers) {
    if (o === s || o.dormant) continue; _t.subVectors(o.pos, _e); const d = _t.length(); if (d > bodyRange || d < 2 || d > near) continue;
    if (_t.dot(_d) / d >= LINE.bodyCone && los(_e, o.pos)) { near = d; best = { at: o.pos.clone(), body: o, star: null, dist: d }; }
  }
  if (best) return best;
  if (under <= range && under > 2) { let on = null; for (const st of w.stars) { const hit = rayAABB(_e, _d, st); if (hit >= 0 && Math.abs(hit - under) < 0.01) { on = st; break; } } return { at: _e.clone().addScaledVector(_d, under), body: null, star: on, dist: under }; }
  let bc = LINE.cone;
  for (const st of w.stars) {
    _t.subVectors(st.c, _e); const d = _t.length(), c = _t.dot(_d) / d; if (c < bc || d > range + st.s) continue;
    _t.divideScalar(d); const hit = rayAABB(_e, _t, st); if (hit < 2 || hit > range || rayEnv(_e, _t) < hit - 0.5) continue;
    bc = c; best = { at: _e.clone().addScaledVector(_t, hit), body: null, star: st, dist: hit };
  }
  return best;
}
export const canLine = s => W.lines !== false && !s.full && !s.fr.arms && !s.fr.legs && !s.carry && !s.block && !s.heldBy && !s.hold && !s.zombie && s.lines > 0;
export function fireLine(s, side) {
  if (!canLine(s)) return false;
  const a = pickAnchor(s, W, LINE.grace); if (!a) return false;
  _d.subVectors(a.body ? a.body.pos : a.at, s.pos);
  s.line = { side, at: a.at, body: a.body, r: _d.length(), u: 0, t: 0, v0: lineSpeedOf(s, a.body) };
  s.lines--; s.grab = false; s.crawl = null; s.absorb = null; s.swing = null; s.pushCd = Math.max(s.pushCd, 0.2); s.whip = null;
  const ps = s.pilot != null ? W.pilots[s.pilot] : null; if (ps) ps.stats.lines++;
  emit('line', { id: s.id, side, at: [a.at.x, a.at.y, a.at.z], body: a.body ? a.body.id : -1 });
  return true;
}
// how fast you and what you are on are parting: the speed that counts for the whip
const lineSpeedOf = (s, o) => o && !anchored(o) ? _o.subVectors(s.vel, o.vel).length() : s.vel.length(), lineSpeed = s => lineSpeedOf(s, s.line.body);
export function releaseLine(s, letGo = false) {
  const l = s.line; if (!l) return;
  const sp = lineSpeed(s);
  if (letGo && l.t >= WHIP.after && s.blade && sp >= WHIP.min && sp >= l.v0 + WHIP.gain) { s.whip = { until: W.time + WHIP.window }; const ps = s.pilot != null ? W.pilots[s.pilot] : null; if (ps) ps.stats.whips++; emit('whip', { id: s.id, speed: s.vel.length() }); }
  s.line = null; emit('lineoff', { id: s.id });
}
function pull(s, l, dt) {
  const at = l.body ? l.body.pos : l.at;
  _e.subVectors(s.pos, at); const r = _e.length(); if (r < 1e-6) return; _e.divideScalar(r);
  if (r > l.r + LINE.snap) { releaseLine(s); return; } // what it was on jumped, or you did: a line is no way to be teleported
  // a body in a block or in someone's hands takes the pull as they do, and it is theirs to answer for: you climb the line
  const b = l.body, o = b && !anchored(b) && !b.block && !b.heldBy && !b.hold ? b : null;
  _o.copy(s.vel); if (o) _o.sub(o.vel); const vr = _o.dot(_e); _t.copy(_o).addScaledVector(_e, -vr); const vt = _t.length(), ac = vt * vt / Math.max(r, 1);
  // the reel winds up, and stalls against the turn it is making: its power is the pull times its speed, and the pull has a limit
  const want = ac >= LINE.maxG || _o.length() >= LINE.top ? 0 : Math.min(LINE.reel, LINE.power / Math.max(ac, 1));
  l.u += Math.max(-LINE.accel * dt, Math.min(LINE.accel * dt, want - l.u)); l.r = Math.max(LINE.min, l.r - l.u * dt);
  l.r = Math.max(l.r, vt * vt / (LINE.maxG * 1.25)); // come on too fast for this radius: it pays out rather than breaking you
  if (r <= l.r) return;
  const dvr = Math.min(0, -l.u - vr); // the line only pulls: inwards, at the reel's speed, whatever was going outwards is gone
  if (o) { // on a body: only the pull, shared as any push off them is. The angular momentum about the two of them looks after itself
    const share = pushShare(s, o), over = r - l.r; s.vel.addScaledVector(_e, dvr * share); o.vel.addScaledVector(_e, -dvr * (1 - share)); s.pos.addScaledVector(_e, -over * share); o.pos.addScaledVector(_e, over * (1 - share)); o.grab = false; o.crawl = null; o.absorb = null; o.swing = null;
  } else tether(s, at, l.r, l.u); // on the room, or something holding it
}
export function linesStep(dt) {
  for (const s of W.soldiers) {
    if (s.whip) {
      if (W.time > s.whip.until || s.absorb || s.swing || s.grab) s.whip = null;
      else if (s.full || s.fr.arms) whipStrike(s); // shot on the way in: the blade still arrives
    }
    const l = s.line; if (!l) continue;
    const o = l.body; l.t += dt;
    // a held line stays until you land, are stopped, or its time is up, which counts as letting go. Nothing else takes it: not even a star swinging across it
    if (s.dormant || !canHold(s) || s.absorb || s.swing || s.hold || (o && o.dormant)) { releaseLine(s); continue; }
    if (l.t > (o ? LINE.bodyLife : LINE.life)) { releaseLine(s, true); continue; }
    pull(s, l, dt);
  }
}
const canHold = s => !s.full && !s.fr.arms && !s.block && !s.heldBy;
let strike = null; export const setStrike = fn => { strike = fn; };
function whipStrike(s) { if (strike) strike(s); }
