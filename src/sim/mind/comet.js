// A bot's goal in Comet (MODES.comet, sim/comet.js): the ball first, then its rings. With the comet in hand it flies to a spot in front of one of their rings and throws it through,
// or passes it on to a free teammate nearer the rings when someone is on it. A loose comet is fetched by the one of its side who will be there first, flying at where it will be and
// putting the miss right on its jets; of the rest one covers the way to our rings, one stays in front of them, the others go up to take a pass. Their carrier is run down by the two nearest
// (a freeze makes him drop it: the guns pick him first, squad.js) while a guard holds the line between him and our nearest ring. One of a side at a time goes for the firefly.
// How well it throws and how well it judges a fetch is its side's level (DIFF: Recruit, Soldier, Commander). Its throw is asked for here and made by the hands every tick
// (ai.js think: ballHands), so a jet or a turn later in the same think does not move the aim it was given
import { V3, R, COMET, CHARGE_TIME, PUSH_MIN, PUSH_MAX } from '../constants.js';
import { DIFF } from '../battles.js';
import { W, rand, gauss } from '../ctx.js';
import { los, sweepEnv } from '../physics.js';
import { isActive } from '../combat.js';
import { because } from './sense.js';
import { setAim } from './steer.js';
import { leadTime, ballPath, meetBall, passBall, PATH } from './lead.js';

const B = COMET.ball;
// front: metres in front of a ring a carrier flies to; throwIn: it throws from inside this of the ring, in front of it, inside `cone` (the cosine off its axis) and with it in sight.
// pass: an enemy inside this of the carrier makes it look for a pass, to a free teammate at least `ahead` m nearer the ring, inside `reach` m, in sight, with no enemy within `open` m of the
// throw's line; shot: with nobody to pass to it throws at a ring from this far when one is in sight. chase: the two nearest of a side within this of their carrier run him down.
// fly: metres within which anyone goes for the firefly (otherwise one of a side: the best placed). guard: metres in front of its own ring a guard holds. fetch: m/s a fetch pushes off at.
// most: seconds ahead a fetch leads the comet at most (it bounces off the steel after that). keep: the fetcher keeps the job unless another is this many seconds better. cover: the second of a side
// waits this part of the way from the comet to our nearest ring. mid: with a carrier this near a ring, one of each side not on him goes to the middle; hold: seconds it stays there after a throw. lead, err, tanks (by level): how much of the comet's motion a fetch leads,
// how far off (radians, one standard deviation) a throw goes, and what it keeps in the tanks (m/s) instead of correcting a fetch
export const COMET_BOT = { front: 9, throwIn: 20, cone: 0.55, pass: 12, ahead: 6, reach: 32, open: 3, shot: 26, chase: 30, fly: 16, guard: 7, fetch: 15, fetchers: 1, busy: 2, most: 3, keep: 1, cover: 0.45, mid: 34, hold: 1.6,
  lead: [0.45, 0.85, 1], err: [0.15, 0.045, 0.02], tanks: [3, 1, 0] };
const K = COMET_BOT, _a = V3(), _b = V3(), _c = V3();

// its side's level: 0 Recruit, 1 Soldier, 2 Commander (the side's own, createWorld's minds, or the battle's)
export const cometLevel = s => { const i = s.army.level ? DIFF.indexOf(s.army.level) : W.diffIdx; return i >= 0 && i <= 2 ? i : 1; };
// where it throws from: the spot in front of ring r, toward the middle
const frontOf = (r, d = K.front) => r.c.clone().addScaledVector(r.n, d);
// their ring it goes for: the one whose front is nearest, a little shuffled by its own number so a side does not crowd one ring
function targetRing(s) {
  let best = null, bd = Infinity; for (const r of W.rings) { if (r.side === s.army.side) continue; const d = frontOf(r).distanceTo(s.pos) + ((r.i + s.idx) % 3) * 4; if (d < bd) { bd = d; best = r; } }
  return best;
}
function nearestOwnRing(side, p) { let best = null, bd = Infinity; for (const r of W.rings) { if (r.side !== side) continue; const d = r.c.distanceToSquared(p); if (d < bd) { bd = d; best = r; } } return best; }
// the direction to throw along so that the comet, leaving at the throw speed plus the carrier's own velocity, flies straight at p
// (the comet leaves at v + aim * S; that is along D, the way to p, when aim * S = k D - v with k the root of k^2 - 2k (D.v) + v.v - S^2 = 0. Too fast to make up for: straight at p)
export function throwDir(s, p, out) {
  out.subVectors(p, s.pos).normalize(); const v = s.vel, S = B.throwSpeed, dv = out.dot(v), q = dv * dv - v.lengthSq() + S * S;
  if (q <= 0) return out; return out.multiplyScalar(dv + Math.sqrt(q)).sub(v).divideScalar(S).normalize();
}
// a hand is not a machine: the throw goes off its line by its level's error, any way round it
function shaky(s, dir) {
  const e = K.err[cometLevel(s)]; _c.set(gauss(), gauss(), gauss()); _c.addScaledVector(dir, -_c.dot(dir));
  return dir.addScaledVector(_c, e).normalize();
}
// where a fetch flies to, flying at `speed` after `delay` s: for the comet the first point of its way ahead (bounces and all, lead.js) it can be at in time, for the firefly the point
// a straight line meets it. Only as much of the lead as its level sees (a Recruit flies at where it is going to be sooner than it will be there)
export function leadPoint(s, q, speed, delay = 0, out = V3()) {
  const k = K.lead[cometLevel(s)];
  if (q === W.ball) { const path = ballPath(), i = meetBall(s.pos, speed, delay); return out.copy(path[Math.round((i < 0 ? path.length - 1 : i) * k)]); }
  const t = leadTime(s.pos, speed, q.pos, q.vel, K.most); return out.copy(q.pos).addScaledVector(q.vel, (t < 0 ? K.most * 0.5 : t) * k);
}
// seconds before m could touch q (the comet or the firefly): a push from what it holds (the coil first); or, in the air, the flight it is on if that takes it there, and
// otherwise the rest of that flight to the steel it will land on and a push from there. Infinity for one who cannot take it (a player is never counted on: he does what he likes)
const COIL = CHARGE_TIME * (K.fetch - PUSH_MIN) / (PUSH_MAX - PUSH_MIN), _pass = [0, 0];
function fromRest(p, q, delay) {
  if (q === W.ball) { const i = meetBall(p, K.fetch, delay); return i >= 0 ? i * PATH.dt : Math.max(PATH.most, delay) + p.distanceTo(ballPath()[Math.round(PATH.most / PATH.dt)]) / K.fetch; }
  _b.copy(q.pos).addScaledVector(q.vel, delay); const t = leadTime(p, K.fetch, _b, q.vel, 8); return delay + (t < 0 ? 8 + p.distanceTo(_b) / K.fetch : t);
}
export function reachTime(m, q) {
  if (!isActive(m) || m.carry || m.fr.arms || m.pilot != null || m.dormant || m.mount != null || m.hold || m.heldBy) return Infinity;
  if (m.contact || m.absorb || m.swing) return m.fr.legs ? 3 * m.pos.distanceTo(q.pos) / PUSH_MIN : fromRest(m.pos, q, COIL);
  const sp = m.vel.length(); if (sp < 0.5) return 12 + m.pos.distanceTo(q.pos) / K.fetch; // adrift: the jets to a wall first
  if (q === W.ball) { passBall(m.pos, m.vel, _pass); if (_pass[0] < B.touch) return _pass[1] * PATH.dt; }
  else { const t = leadTime(m.pos, sp, q.pos, q.vel, 8); if (t > 0) { _b.copy(q.pos).addScaledVector(q.vel, t).sub(m.pos); if (_b.dot(m.vel) > 0.9 * sp * _b.length()) return t; } }
  _c.copy(m.vel).divideScalar(sp); const land = Math.min(sweepEnv(m.pos, _c, R), 120), tl = land / sp;
  return fromRest(_a.copy(m.pos).addScaledVector(_c, land), q, tl + COIL);
}
// the soldiers of s's side by how soon they could reach q, the one already on that job given K.keep
export function ranked(s, q, job) {
  const out = []; for (const m of s.army.soldiers) { let t = reachTime(m, q); if (t === Infinity) continue; if (m.ai && m.ai.job === job) t -= K.keep; out.push([t, m]); }
  return out.sort((x, y) => x[0] - y[0] || x[1].id - y[1].id).map(x => x[1]);
}
// a teammate worth a pass: active, free-handed, nearer the ring by K.ahead, within reach, in sight, and no enemy near the line to him; the one nearest the ring
export function passTo(s, r) {
  const mine = s.pos.distanceTo(r.c); let best = null, bd = Infinity;
  for (const m of s.army.soldiers) { if (m === s || !isActive(m) || m.carry || m.fr.arms || m.dormant) continue; const d = m.pos.distanceTo(s.pos), dr = m.pos.distanceTo(r.c);
    if (d > K.reach || d < 4 || dr > mine - K.ahead || dr >= bd || !los(s.pos, m.pos) || !openLine(s, m.pos)) continue; bd = dr; best = m; }
  return best;
}
// nobody of theirs within K.open of the line from s to p (where he could take it out of the air)
function openLine(s, p) {
  _c.subVectors(p, s.pos); const L2 = _c.lengthSq() || 1;
  for (const e of W.soldiers) { if (e.army.side === s.army.side || !isActive(e) || e.fr.arms) continue; const k = Math.max(0, Math.min(1, _b.subVectors(e.pos, s.pos).dot(_c) / L2)); if (_b.copy(s.pos).addScaledVector(_c, k).distanceTo(e.pos) < K.open) return false; }
  return true;
}
// their nearest suit inside K.pass that could take it off him (arms free)
function threat(s) { let best = null, bd = K.pass; for (const e of W.soldiers) { if (e.army.side === s.army.side || !isActive(e) || e.fr.arms) continue; const d = e.pos.distanceTo(s.pos); if (d < bd) { bd = d; best = e; } } return best; }
// a throw is good from here at ring r: inside `most` m, in front of it and inside the cone, with it in sight
function canScore(s, r, most) { const off = _a.subVectors(s.pos, r.c), dist = off.length(), ahead = off.dot(r.n); return dist < most && ahead > 2.5 && ahead > dist * K.cone && los(s.pos, r.c); }
const toss = (s, p) => { s.ai.ballThrow = shaky(s, throwDir(s, p, V3())); return { goal: s.pos.clone(), arrive: 99 }; };

export function cometGoal(s) {
  const b = W.ball, a = s.ai, side = s.army.side, was = a.job; a.cmd.tuck = true; a.quarry = null; a.pushSpeed = 0; a.job = null;
  // the comet in hand: to their ring, and through it; with someone on it, a pass to a free teammate further up, or a long shot
  if (b.carrier === s) {
    const r = targetRing(s), f = frontOf(r);
    if (canScore(s, r, K.throwIn)) { because(s, 'comet-throw'); return toss(s, r.c); }
    if (threat(s)) { const m = passTo(s, r); if (m) { because(s, 'comet-pass'); return toss(s, _b.copy(m.pos).addScaledVector(m.vel, m.pos.distanceTo(s.pos) / B.throwSpeed)); }
      for (const o of W.rings) if (o.side !== side && canScore(s, o, K.shot)) { because(s, 'comet-throw'); return toss(s, o.c); } }
    because(s, 'comet-carry'); return { goal: f, arrive: 1 };
  }
  const guard = s.idx % 4 === 3;
  // the firefly: one of a side, the best placed (the comet's fetcher and a carrier's escort aside), or anyone it comes near
  const fl = W.fly;
  if (fl.state === 'live' && !(b.carrier && b.carrier.army.side === side && b.carrier.pos.distanceTo(s.pos) < 12)) {
    let mine = fl.pos.distanceTo(s.pos) < K.fly;
    if (!mine && !guard) { const fetcher = b.state !== 'carried' ? ranked(s, b, 'ball')[0] : null; mine = ranked(s, fl, 'fly').find(m => m !== fetcher && m.idx % 4 !== 3) === s; }
    if (mine) { a.job = 'fly'; a.quarry = 'fly'; a.quarryKeep = K.tanks[cometLevel(s)]; a.pushSpeed = K.fetch; because(s, 'firefly'); return { goal: leadPoint(s, fl, s.contact ? K.fetch : Math.max(s.vel.length(), 3), s.contact ? COIL : 0), arrive: 0 }; }
  }
  // their carrier: the two nearest run him down (and the guns go for him); a guard holds the line between him and our nearest ring
  if (b.carrier && b.carrier.army.side !== side) {
    const c = b.carrier, d = c.pos.distanceTo(s.pos); let closer = 0;
    for (const m of s.army.soldiers) if (m !== s && m.idx % 4 !== 3 && isActive(m) && m.pilot == null && m.pos.distanceToSquared(c.pos) < d * d) closer++;
    if (!guard && d < K.chase && closer < 2) { a.job = 'chase'; a.pushSpeed = K.fetch; because(s, 'comet-chase'); return { goal: c.pos.clone().addScaledVector(c.vel, Math.min(2, d / K.fetch)), arrive: 0.3 }; }
    const rr = nearestOwnRing(side, c.pos), l = rr.c.distanceTo(c.pos);
    if (!guard && l < K.mid) { a.job = 'mid'; because(s, 'comet-mid'); return { goal: b.spot.clone().addScaledVector(rr.n, -4), arrive: 3 }; } // he is nearly there: the one not on him waits where the comet comes back to
    because(s, 'comet-guard'); return { goal: rr.c.clone().addScaledVector(_a.subVectors(c.pos, rr.c).divideScalar(l || 1), Math.min(K.guard, l * 0.5)).addScaledVector(rr.n, 1.5), arrive: 1 };
  }
  // our carrier: one up by their rings for the pass, the guard home, the others beside him and a little ahead
  if (b.carrier) { const c = b.carrier, r = targetRing(c), k = s.idx; because(s, 'comet-support');
    if (guard) return { goal: frontOf(nearestOwnRing(side, b.pos), K.guard), arrive: 1.5 };
    if (k % 4 === (c.idx + 1) % 4) { let o = null; for (const x of W.rings) if (x.side !== side && x !== r && (!o || x.c.distanceTo(c.pos) < o.c.distanceTo(c.pos))) o = x; return { goal: frontOf(o || r, K.front + 2), arrive: 2 }; }
    if (c.pos.distanceTo(r.c) < K.mid) { a.job = 'mid'; because(s, 'comet-mid'); return { goal: b.spot.clone().addScaledVector(r.n, -4), arrive: 3 }; } // he is nearly there: one waits in the middle, where the comet comes back to
    return { goal: c.pos.clone().lerp(r.c, 0.4).add(V3((k % 2 ? 1 : -1) * 5, (k % 3 - 1) * 5, 0)), arrive: 2.5 }; }
  // thrown at a ring a moment ago: the one waiting in the middle stays there, where it comes back to if it goes in
  if (was === 'mid' && b.state === 'loose' && b.by >= 0 && W.time - b.touchT < K.hold) { a.job = 'mid'; because(s, 'comet-mid'); return { goal: b.spot.clone(), arrive: 3 }; }
  // loose, or waiting in the middle: the best placed fetches it; the next covers the way to our rings; the guard stays home; the rest move up for the pass
  const rank = ranked(s, b, 'ball').indexOf(s);
  if ((rank >= 0 && rank < K.fetchers) || (rank > 0 && b.pos.distanceTo(s.pos) < 4)) {
    a.job = 'ball'; a.quarry = 'ball'; a.quarryKeep = K.tanks[cometLevel(s)]; a.pushSpeed = K.fetch; because(s, 'comet-fetch');
    const held = s.contact || s.absorb || s.swing; return { goal: leadPoint(s, b, held ? K.fetch : Math.max(s.vel.length(), 3), held ? COIL : 0), arrive: 0 };
  }
  if (guard) { because(s, 'comet-guard'); return { goal: frontOf(nearestOwnRing(side, b.pos), K.guard), arrive: 1.5 }; }
  if (rank === 1) { because(s, 'comet-cover'); return { goal: b.pos.clone().lerp(frontOf(nearestOwnRing(side, b.pos), K.guard), K.cover), arrive: 2 }; }
  const r = targetRing(s); because(s, 'comet-support'); return { goal: frontOf(r, K.front + 6 + rand(6)), arrive: 3 };
}
// the comet's carrier, the K.busy of its side best placed for a loose comet, or one running their carrier down: busy (ai.js: it does not go home to rearm first)
export function cometBusy(s) { const b = W.ball; if (b.carrier === s) return true; if (b.state !== 'carried') { const i = ranked(s, b, 'ball').indexOf(s); return i >= 0 && i < K.busy; } return s.ai.job === 'chase'; }
// every tick, after everything else that may turn its aim: the throw it asked for, along the direction it was given
export function ballHands(s) {
  const t = s.ai.ballThrow; if (!t) return; s.ai.ballThrow = null;
  if (!(s.carry && s.carry.ball) || s.fr.arms) return;
  setAim(s.ai.cmd, t); s.ai.cmd.throw = true;
}
