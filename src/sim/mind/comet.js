// A bot's goal in Comet (MODES.comet, sim/comet.js): the ball first, then its rings. With the comet in hand it flies to a spot in front of one of their rings and throws it through,
// or passes it on to a teammate further up when someone is on it. Without, the two of its side nearest a loose comet go for it, the rest move up to take a pass or stay back in front of
// their own rings; whoever is near enough goes after their carrier, and the one whose turn it is goes after the firefly. Its throw is asked for here and made by the hands every tick (ai.js
// think: ballHands), so a jet or a turn later in the same think does not move the aim it was given
import { V3, COMET } from '../constants.js';
import { W, rand } from '../ctx.js';
import { los } from '../physics.js';
import { isActive } from '../combat.js';
import { because, nearestFoe } from './sense.js';
import { setAim } from './steer.js';

const B = COMET.ball, FLY = COMET.fly;
// front: metres in front of a ring a carrier flies to; throwIn: it throws from inside this of the ring, in front of it, inside `cone` (the cosine off its axis) and with it in sight; pass: an enemy inside this of the carrier makes it look
// for a pass, to a teammate at least `ahead` m nearer the ring, inside `reach` m and in sight; chase: metres a bot goes out of its way for their carrier; fly: metres it goes for the firefly
// (the two of its side whose turn it is: anywhere); guard: metres in front of its own ring a guard holds
export const COMET_BOT = { front: 9, throwIn: 20, cone: 0.55, pass: 8, ahead: 10, reach: 28, chase: 30, fly: 16, guard: 7 };
const K = COMET_BOT, _a = V3(), _b = V3();

// where it throws from: the spot in front of ring r, toward the middle
const frontOf = (r, d = K.front) => r.c.clone().addScaledVector(r.n, d);
// their ring it goes for: the one whose front is nearest, a little shuffled by its own number so a side does not crowd one ring
function targetRing(s) {
  let best = null, bd = Infinity; for (const r of W.rings) { if (r.side === s.army.side) continue; const d = frontOf(r).distanceTo(s.pos) + ((r.i + s.idx) % 3) * 4; if (d < bd) { bd = d; best = r; } }
  return best;
}
// the direction to throw along so that the comet, leaving at the throw speed plus the carrier's own velocity, flies straight at p
// (the comet leaves at v + aim * S; that is along D, the way to p, when aim * S = k D - v with k the root of k^2 - 2k (D.v) + v.v - S^2 = 0. Too fast to make up for: straight at p)
function throwDir(s, p, out) {
  out.subVectors(p, s.pos).normalize(); const v = s.vel, S = B.throwSpeed, dv = out.dot(v), q = dv * dv - v.lengthSq() + S * S;
  if (q <= 0) return out; return out.multiplyScalar(dv + Math.sqrt(q)).sub(v).divideScalar(S).normalize();
}
// a teammate worth a pass: active, free-handed, nearer the ring by K.ahead, within reach and in sight; the nearest such
function passTo(s, r) {
  const mine = s.pos.distanceTo(r.c); let best = null, bd = Infinity;
  for (const m of s.army.soldiers) { if (m === s || !isActive(m) || m.carry || m.fr.arms) continue; const d = m.pos.distanceTo(s.pos); if (d > K.reach || m.pos.distanceTo(r.c) > mine - K.ahead || d >= bd || !los(s.pos, m.pos)) continue; bd = d; best = m; }
  return best;
}
export function cometGoal(s) {
  const b = W.ball, a = s.ai, side = s.army.side; a.cmd.tuck = true;
  // the comet in hand: to their ring, and through it
  if (b.carrier === s) {
    const r = targetRing(s), f = frontOf(r);
    const off = _a.subVectors(s.pos, r.c), dist = off.length(), ahead = off.dot(r.n);
    if (dist < K.throwIn && ahead > 2.5 && ahead > dist * K.cone && los(s.pos, r.c)) { a.ballThrow = throwDir(s, r.c, V3()); because(s, 'comet-throw'); return { goal: s.pos.clone(), arrive: 99 }; }
    const e = nearestFoe(s); if (e && isActive(e) && e.pos.distanceTo(s.pos) < K.pass) { const m = passTo(s, r); if (m) { a.ballThrow = throwDir(s, _b.copy(m.pos).addScaledVector(m.vel, m.pos.distanceTo(s.pos) / B.throwSpeed), V3()); because(s, 'comet-pass'); return { goal: s.pos.clone(), arrive: 99 }; } }
    because(s, 'comet-carry'); return { goal: f, arrive: 1 };
  }
  // the firefly: the two whose turn it is (a side's soldiers by turns, a turn the firefly's life), or anyone near enough
  const fl = W.fly;
  if (fl.state === 'live' && (s.army.soldiers.length && (s.idx - Math.floor(fl.until / FLY.life) + 64 * s.army.soldiers.length) % s.army.soldiers.length < 2 || fl.pos.distanceTo(s.pos) < K.fly) && !(b.carrier && b.carrier.army.side === side && b.carrier.pos.distanceTo(s.pos) < 12)) {
    because(s, 'firefly'); return { goal: _a.copy(fl.pos).addScaledVector(fl.vel, Math.min(1, fl.pos.distanceTo(s.pos) / 12)).clone(), arrive: 0 };
  }
  const guard = s.idx % 4 === 3, mineR = W.rings.filter(r => r.side === side);
  // their carrier: the near go for him (a freeze makes him drop it), the guards stay between him and our rings
  if (b.carrier && b.carrier.army.side !== side) {
    const c = b.carrier, d = c.pos.distanceTo(s.pos);
    if (!guard && d < K.chase) { because(s, 'comet-chase'); return { goal: c.pos.clone().addScaledVector(c.vel, d / 12), arrive: 0.3 }; }
    let rr = mineR[0], rd = Infinity; for (const r of mineR) { const x = r.c.distanceTo(c.pos); if (x < rd) { rd = x; rr = r; } }
    because(s, 'comet-guard'); return { goal: frontOf(rr, K.guard), arrive: 1.5 };
  }
  // our carrier: up the room beside him, a little ahead, to take a pass
  if (b.carrier) { const c = b.carrier, r = targetRing(c), k = s.idx; because(s, 'comet-support');
    if (guard) return { goal: frontOf(mineR[k % mineR.length], K.guard), arrive: 1.5 };
    return { goal: c.pos.clone().lerp(r.c, 0.4).add(V3((k % 2 ? 1 : -1) * 5, (k % 3 - 1) * 5, 0)), arrive: 2.5 }; }
  // loose, or waiting in the middle: the two of a side nearest it go for it, the guard stays home, the rest move up for the pass
  let nearer = 0; const d = b.pos.distanceToSquared(s.pos); for (const m of s.army.soldiers) if (m !== s && isActive(m) && m.pilot == null && m.pos.distanceToSquared(b.pos) < d) nearer++;
  if (nearer < 2 || d < 15 * 15) { because(s, 'comet-fetch'); return { goal: b.pos.clone().addScaledVector(b.vel, Math.sqrt(d) / 14), arrive: 0 }; }
  if (guard) { because(s, 'comet-guard'); return { goal: frontOf(mineR[s.idx % mineR.length], K.guard), arrive: 1.5 }; }
  const r = targetRing(s); because(s, 'comet-support'); return { goal: frontOf(r, K.front + 6 + rand(6)), arrive: 3 };
}
// every tick, after everything else that may turn its aim: the throw it asked for, along the direction it was given
export function ballHands(s) {
  const t = s.ai.ballThrow; if (!t) return; s.ai.ballThrow = null;
  if (!(s.carry && s.carry.ball) || s.fr.arms) return;
  setAim(s.ai.cmd, t); s.ai.cmd.throw = true;
}
