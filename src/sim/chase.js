/* The chase (createWorld's chase: true, in the Playground): the police are after the one player there. It is a phase, w.chase.phase:
     'run'     they come: a few at first and more as it goes on, faster too. They have nothing in their hands and want one thing, to get a hold of him. A cut puts one out for a while, and another comes
     'caught'  enough hands on him for long enough. He goes down, and a moment later he is in the cell
     'jail'    in the cell of the station, behind its bars: this story ends here
     'free'    nobody has seen him for CHASE.lose seconds: they give up, and this one ends here
   They find their way on one map of the room (ways.js) and move as he does, by commands alone (mind/cop.js). Nothing here touches a world without a chase */
import { R, EYE, V3 } from './constants.js';
import { W, emit, rand } from './ctx.js';
import { makeArmy, makeSoldier } from './world.js';
import { RIVAL_ARMY } from './battles.js';
import { BARE } from './weapons.js';
import { faceBody, initOrders } from './ai.js';
import { isActive, lowerGuard } from './combat.js';
import { los } from './physics.js';
import { releaseLine } from './line.js';
import { PLAY } from './playground.js';
import { waysStep, cellPos, N } from './ways.js';

/* first, most, every: how many come at once, how many there are at most, and seconds between one more. begin: seconds before the first are there. near, far: metres over the ground from him that one comes in at, out of his sight.
   pace: the share of a sprint they run at, at the start and after `hot` seconds. see: metres one sees him from. lose: seconds unseen until he is free.
   reach: metres, middle to middle, inside which a hand is on him. hold: seconds one pair of hands needs, slip: how fast it runs out again with none on him. down: seconds from caught to the cell. stuck: seconds with no way made after which one comes in again elsewhere */
export const CHASE = { first: 2, most: 8, every: 8, begin: 1.5, near: 40, far: 85, pace: [0.86, 1], hot: 60, see: 80, lose: 12, reach: 2.7, hold: 1.1, slip: 0.7, down: 2.4, stuck: 7 };
export const POLICE = { ...RIVAL_ARMY, name: 'Police', short: 'Police', color: 0x2f6bff };
const _a = V3(), _b = V3();

export function startChase(w) { w.chase = { phase: 'run', t0: null, until: 0, hidden: 0, seen: false, met: false, grip: 0, on: 0, next: 0, cops: [], n: 0 }; }
export const runner = w => { const p = w.pilots[0]; return p ? p.soldier : null; };

function comeIn(s) {
  // somewhere on the ground, so much way from him, that he cannot see
  const K = W.ways, me = runner(W); if (!K || !K.ready) return false; let best = null;
  for (let i = 0; i < 90 && best == null; i++) { const c = Math.floor(rand() * N * N); cellPos(c, _a); const d = Math.sqrt((_a.x - me.pos.x) ** 2 + (_a.z - me.pos.z) ** 2); if (!(d >= CHASE.near && d <= CHASE.far && K.cost[c] < 1e6) || K.h[c] > PLAY.floor + 0.1) continue; if (i < 40 && me.vel.x * me.vel.x + me.vel.z * me.vel.z > 64 && (_a.x - me.pos.x) * me.vel.x + (_a.z - me.pos.z) * me.vel.z < 0) continue; /* (ahead of him, when he runs) */ cellPos(c, _a); _a.y = K.h[c] + R + 0.02; _b.copy(me.pos); _b.y += EYE; if (i < 70 && los(_b, _a)) continue; best = c; }
  if (best == null) return false;
  for (const l of [s.line, s.line2]) if (l) releaseLine(s, false, l);
  s.pos.copy(_a); s.vel.set(0, 0, 0); s.crawl = s.contact = s.absorb = s.run = s.ledge = s.kerb = s.roll = null; s.grab = false; s.dormant = false; s.cop = { rope: 0, side: 1, off: 0, since: 0, to: V3(), top: 0, best: 1e9, bestT: W.time, wait: 0 }; faceBody(s); return true;
}
function recruit() {
  const C = W.chase; let a = W.armies.find(x => x.name === POLICE.name); if (!a) { a = makeArmy(W, POLICE, W.armies.length, 1, 'sandbox'); initOrders(a); }
  const s = makeSoldier(W, a, 0, a.soldiers.length); s.cop = null; if (!comeIn(s)) return false;
  disarm(s); s.home = s.pos.clone(); a.soldiers.push(s); a.toons[0].push(s); W.soldiers.push(s); C.cops.push(s); C.n++; emit('chase', { what: 'cop', id: s.id }); return true;
}
// (before the soldiers think)
export function chaseStep(dt) {
  const C = W.chase, me = runner(W); if (!me) return; if (C.t0 == null) { if (W.tick < 62) return; C.t0 = W.time; C.next = W.time + CHASE.begin; }
  waysStep(me.pos); if (C.phase === 'caught') { me.vel.multiplyScalar(0.9); if (W.time >= C.until) jail(me); return; } if (C.phase !== 'run') return;
  if (C.cops.length < CHASE.most && W.time >= C.next && recruit()) C.next = W.time + (C.cops.length < CHASE.first ? 0.3 : CHASE.every);
  let seen = false, on = 0; const free = isActive(me);
  for (const s of C.cops) {
    if (s.respawns && s.respawns !== s.cop.back) { const n = s.respawns; if (comeIn(s)) s.cop.back = n; } // (up again after a cut: he comes in from somewhere else)
    if (!isActive(s) || s.dormant) continue;
    const d = s.pos.distanceTo(me.pos); if (d < CHASE.see) { _a.copy(s.pos); _a.y += EYE; if (los(_a, me.pos)) seen = true; }
    if (d < CHASE.reach && W.time >= s.staggerT && W.tick >= s.stunT) on++;
    if (W.time - s.cop.bestT > CHASE.stuck && d > 25) { const n = s.cop.back; if (comeIn(s)) s.cop.back = n; }
  }
  if (seen) C.met = true; C.seen = seen; C.on = on; C.hidden = seen || !C.met ? 0 : C.hidden + dt; // (one has to have seen him first)
  C.grip = on && free ? C.grip + dt * Math.min(3, on) / CHASE.hold : Math.max(0, C.grip - dt * CHASE.slip);
  if (C.grip >= 1) { C.phase = 'caught'; C.until = W.time + CHASE.down; for (const l of [me.line, me.line2]) if (l) releaseLine(me, false, l); emit('chase', { what: 'caught' }); }
  else if (C.hidden >= CHASE.lose) { C.phase = 'free'; emit('chase', { what: 'free' }); }
}
const disarm = s => { (W.ownArms || (W.ownArms = {}))[s.id] = { arms: BARE, hand: null }; s.arms = BARE; s.armsT = W.time; s.blade = false; s.hand = null; s.stowed = false; s.kit = s.kitL = null; };
function jail(me) {
  const C = W.chase, J = PLAY.jail; C.phase = 'jail'; disarm(me); // (they keep his things)
  for (const l of [me.line, me.line2]) if (l) releaseLine(me, false, l); lowerGuard(me);
  me.pos.set(...J.at); me.vel.set(0, 0, 0); me.crawl = me.contact = me.absorb = me.run = me.ledge = me.kerb = me.roll = me.swing = me.arc = null;
  // two of them stand outside his bars
  C.cops.forEach((s, i) => { for (const l of [s.line, s.line2]) if (l) releaseLine(s, false, l); s.pos.set(J.at[0] - 9, J.at[1], J.at[2] + (i - 3.5) * 2.6); s.vel.set(0, 0, 0); s.crawl = s.contact = s.run = s.ledge = s.kerb = null; });
  emit('chase', { what: 'jail', at: J.at });
}
// how fast they run now, a share of a sprint
export const copPace = () => { const C = W.chase, k = Math.min(1, Math.max(0, (W.time - (C.t0 ?? W.time)) / CHASE.hot)); return CHASE.pace[0] + (CHASE.pace[1] - CHASE.pace[0]) * k; };
export const chaseMix = (w, mix) => { const C = w.chase; mix(['run', 'caught', 'jail', 'free'].indexOf(C.phase)); mix(C.grip); mix(C.hidden); mix(C.next); for (const s of C.cops) { mix(s.cop.rope); mix(s.cop.bestT); } };
