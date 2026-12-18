// What a side shares in the new mind: who aims at whom, which star is whose, and which place on a star is taken. Nothing is kept apart for it: it is read off the soldiers themselves, so it is never out of date
import { GATE_Z, R, V3, sq, dsin, dcos } from '../constants.js';
import { W } from '../ctx.js';
import { los, nearestSurface } from '../physics.js';
import { isActive } from '../combat.js';
import { because, enemyList, roomK } from './sense.js';
import { choose, fit } from './choose.js';

/* ---- whom to shoot ---- */
// crowd: what an enemy is worth with 0, 1, 2... teammates already on it: two or three together finish someone, more is wasted. mine: the one it is already aiming at, so it does not flit. answer: it is shooting at this squad. harmless: frozen arms, nothing in its hands.
// again: seconds before it looks round for a better one. looks: lines of sight one choice may try
const AIM = { width: 28, crowd: [1, 1.1, 0.95, 0.4, 0.12, 0.05], mine: 1.35, answer: 1.5, harmless: 0.4, stuck: 1.15, keep: 0.85, again: 0.9, looks: 10, gate: 12, gateMost: 5, carrier: 3 }; // carrier: Comet's carrier is worth that much more a shot: a freeze makes him drop the comet (mind/comet.js)
const _aims = new Map(), _opts = [];
// how many of its side, itself left out, aim at each enemy now
function aimsOf(s) {
  _aims.clear(); for (const a of W.armies) if (a.side === s.army.side) for (const m of a.soldiers) { const t = m.ai.target; if (m !== s && t && m.pilot == null && isActive(m) && !m.fr.arms) _aims.set(t, (_aims.get(t) || 0) + 1); }
  return _aims;
}
// far: metres it shoots across when nobody is nearer: a long shot beats standing idle
export const FAR = 115;
export function chooseTarget(s) {
  const list = enemyList(s.army), aims = aimsOf(s), th = W.time - s.ai.threatT < 8 ? s.ai.threat : null, cur = s.ai.target, gz = GATE_Z[s.army.side];
  let alive = 0; for (const e of list) if (isActive(e)) alive++;
  const few = alive <= 8, reach = few ? 200 * roomK() : 60, far = 120 * roomK();
  s.ai.pickT = W.time + AIM.again;
  // someone at our gate comes first, as a kind: the best of the others is not weighed against it
  for (const kind of ['urgent', 'near', 'far']) { const urgent = kind === 'urgent', most = kind === 'far' ? FAR : reach;
    if (urgent && s.army.commander !== 'ai' || kind === 'far' && few) continue; _opts.length = 0;
    for (const e of list) { if (!isActive(e)) continue; const n = aims.get(e) || 0, d = e.pos.distanceTo(s.pos);
      if (urgent ? Math.abs(e.pos.z - gz) > AIM.gate || Math.abs(e.pos.x) > 14 || Math.abs(e.pos.y) > 14 || d > 80 * roomK() || n >= AIM.gateMost : d > (e === th ? far : most)) continue;
      let v = fit(d, 0, AIM.width) * AIM.crowd[Math.min(n, AIM.crowd.length - 1)];
      if (e === cur) v *= AIM.mine; if (W.ball && W.ball.carrier === e) v *= AIM.carrier; if (e === th) v *= AIM.answer; if (e.fr.arms) v *= AIM.harmless; if (e.fr.legs) v *= AIM.stuck;
      _opts.push([v, e]); }
    _opts.sort((a, b) => b[0] - a[0] || a[1].id - b[1].id);
    let looks = 0, n = 0, top = 0; for (const o of _opts) { if (o[0] < top * AIM.keep || looks++ >= AIM.looks) break; if (los(s.pos, o[1].pos)) { top = top || o[0]; _opts[n++] = o; } }
    _opts.length = n; const e = choose(_opts, AIM.keep); if (!e) continue;
    because(s, urgent ? 'at-our-gate' : kind === 'far' ? 'long-shot' : e === th ? 'shot-at-us' : (aims.get(e) || 0) > 0 ? 'with-others' : few && e.pos.distanceTo(s.pos) > 60 ? 'few-left' : 'best-shot', 'aimWhy'); return e;
  }
  return null;
}

/* ---- which star ---- */
// stand: metres from the enemy a gun wants. trip: a flight this long halves a star's worth (nobody has cover on the way). taken: another squad of ours is on it or going there. flank: how much more a star is worth that looks at the enemy from another side than our other squads do
const STARS = { stand: 24, width: 26, trip: 55, taken: 0.25, beside: 0.8, besideIn: 14, hot: 0.35, hotIn: 12, flank: 0.6, keep: 0.8  };
const _to = V3(), _o = V3(), _n = V3();
// held: the stars our others have or go to. foes: the enemies seen lately. stand: how far from `aim` is best
export function starWorth(st, from, aim, held, foes, stand = STARS.stand, flank = STARS.flank) {
  let v = fit(st.c.distanceTo(aim), stand, STARS.width) * fit(st.c.distanceTo(from), 0, STARS.trip), apart = 1; _to.subVectors(st.c, aim).normalize();
  for (const o of held) { if (o === st) { v *= STARS.taken; continue; } if (o.c.distanceToSquared(st.c) < sq(STARS.besideIn)) v *= STARS.beside; apart = Math.min(apart, (1 - _o.subVectors(o.c, aim).normalize().dot(_to)) / 2); }
  let hot = 0; for (const e of foes) if (e.pos.distanceToSquared(st.c) < sq(STARS.hotIn)) hot++;
  return v * (1 + flank * (held.length ? apart : 0)) / (1 + STARS.hot * hot);
}
export const chooseStar = (stars, from, aim, held, foes, stand, flank) => choose(stars.map(st => [starWorth(st, from, aim, held, foes, stand, flank), st]), STARS.keep);

/* ---- which place on it ---- */
// see: what a place is worth with 0, 1, 2... of the enemies seen lately in its sight: one or two to shoot at, not a whole army looking back. mine: where it already is, so it does not shuffle. mate: a teammate has it
const SPOT = { points: 14, foes: 6, within: 75, seen: 5, see: [0.3, 1, 1, 0.8, 0.6, 0.45, 0.4], mine: 1.25, mate: 0.25, mateIn: 2.4, crawl: 14, hit: 0.5, keep: 0.85, again: 2.2  };
// a place on a star's surface in the direction (x, y, z) from its middle, a body's radius off it
function skin(st, x, y, z) {
  if (st.s) { const m = Math.abs(x) + Math.abs(y) + Math.abs(z), k = (st.s + (R + 0.05) * Math.sqrt(3)) / m; return V3(st.c.x + x * k, st.c.y + y * k, st.c.z + z * k); }
  const ax = Math.abs(x) / st.h.x, ay = Math.abs(y) / st.h.y, az = Math.abs(z) / st.h.z, m = Math.max(ax, ay, az), p = V3(x / m, y / m, z / m), o = R + 0.05;
  if (m === ax) p.x += Math.sign(x) * o; else if (m === ay) p.y += Math.sign(y) * o; else p.z += Math.sign(z) * o; return p.add(st.c);
}
export function chooseSpot(s, st) {
  const a = s.ai; if (a.spot && a.spotStar === st && W.time < a.spotT) return a.spot;
  const foes = enemyList(s.army).filter(e => isActive(e) && W.time - e.lastSeen < SPOT.seen && e.pos.distanceToSquared(st.c) < sq(SPOT.within)).sort((x, y) => x.pos.distanceToSquared(st.c) - y.pos.distanceToSquared(st.c) || x.id - y.id).slice(0, SPOT.foes);
  if (!foes.length) { a.spot = null; return null; }
  const mates = []; for (const m of s.army.soldiers) if (m !== s && isActive(m) && m.pos.distanceToSquared(st.c) < sq(st.h.x + st.h.y + st.h.z + 4)) mates.push(m.pilot == null && m.ai.spotStar === st && m.ai.spot ? m.ai.spot : m.pos);
  const fire = W.time - a.threatT < 2.5 && a.threat && isActive(a.threat) ? a.threat : null, opts = [], turn = s.id * 0.7;
  const weigh = (p, k) => { let n = 0, hit = false; for (const e of foes) if (los(p, e.pos)) { n++; if (e === fire) hit = true; } let v = k * SPOT.see[n] * fit(p.distanceTo(s.pos), 0, SPOT.crawl); if (hit) v *= SPOT.hit; for (const m of mates) if (m.distanceToSquared(p) < sq(SPOT.mateIn)) { v *= SPOT.mate; break; } opts.push([v, p]); };
  if (a.spot && a.spotStar === st) weigh(a.spot, SPOT.mine);
  for (let i = 0; i < SPOT.points; i++) { const y = 1 - 2 * (i + 0.5) / SPOT.points, r = Math.sqrt(1 - y * y), t = i * 2.399963 + turn, p = skin(st, dcos(t) * r, y, dsin(t) * r); if (nearestSurface(p, _n, R).d > R * 0.9) weigh(p, 1); } // (not inside the next box, or the wall)
  a.spotStar = st; a.spotT = W.time + SPOT.again; return a.spot = choose(opts, SPOT.keep);
}
/* the instinct: a soldier in somebody's sight whose gun is not ready goes behind the star he is on, and comes out again for the shot.
   cold: seconds until the next shot that make it worth going. back: it comes out this long before. reach: metres it will crawl for it */
const DUCK = { cold: 0.6, back: 0.2, reach: 7, points: 14, for: 4 };
export function duckSpot(s, st) {
  const a = s.ai; if (s.fr.arms || !s.contact || s.contact.star !== st) { a.duck = null; return null; }
  if (a.duck) { if (a.cd > DUCK.back && a.duckStar === st) return a.duck; a.duck = null; return null; }
  if (a.cd < DUCK.cold || !(W.time - a.threatT < DUCK.for)) return null;
  const eyes = enemyList(s.army).filter(e => isActive(e) && !e.fr.arms && W.time - e.lastSeen < SPOT.seen && e.pos.distanceToSquared(s.pos) < sq(SPOT.within)).sort((x, y) => x.pos.distanceToSquared(s.pos) - y.pos.distanceToSquared(s.pos) || x.id - y.id).slice(0, SPOT.foes);
  const seenBy = p => { let n = 0; for (const e of eyes) if (los(p, e.pos)) n++; return n; }, now = seenBy(s.pos); if (!now) return null;
  let best = null, bs = now - 0.5; for (let i = 0; i < DUCK.points; i++) { const y = 1 - 2 * (i + 0.5) / DUCK.points, r = Math.sqrt(1 - y * y), t = i * 2.399963, p = skin(st, dcos(t) * r, y, dsin(t) * r), d = p.distanceTo(s.pos); if (d > DUCK.reach || nearestSurface(p, _n, R).d < R * 0.9) continue;
    const v = seenBy(p) + d / DUCK.reach * 0.5; if (v < bs) { bs = v; best = p; } }
  a.duckStar = st; return a.duck = best;
}
