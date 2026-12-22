// A bot in a room with gravity (the forest): it flies on the two ropes and fights with its two swords. Like every brain it only fills in the command a pilot sends (ai.soldierThink calls it);
// it reads the room and the one it fights, as a bot in a weightless room does, and nothing a pilot could not see.
//
// Flying: a rope on a trunk ahead and above, toward where it is going; let go before the anchor, with the other hand already on the next one, so there is nearly always a rope in hand.
// A rope in hand is also the brake: Grab held with a rope out, when the flight is about to meet something, takes the speed down to one that hurts nobody (gravity.ropePull). With no rope to brake on, a Tuck press
// just before the ground or a trunk is the roll. When the tank runs low it comes down, lands on the brake and stands until it is full again; in the duel it rides a rope in to a trunk near the one it fights instead, and fills there (a perch fills three times as fast).
// Fighting: near the one it fights, it picks ropes whose pull carries it past them within a sword's reach, and the real swing's timing (ai.swingFight) cuts, guards and chains, the left hand's sword after the right's.
import * as THREE from 'three';
import { V3, GRAV, GIANT, EYE, R, HY, STEP, ARC, swordOf, clamp } from './constants.js';
import { W, rand } from './ctx.js';
import { dcos, dsin, dacos } from './dmath.js';
import { rayEnv, sweepEnv } from './physics.js';
import { isActive } from './combat.js';
import { canLine, ropeOn } from './line.js';
import { gridOf, near } from './grid.js';
import { swingFight, faceBody, swingLevel, sweepKeys, BOT_SWING } from './ai.js';
import { lookTicks, chainOpen, fromShoulder } from './blade.js';
import { isBig, keepIn } from './bigmaps.js';
import { giantTop } from './giants.js';
import { anchorOf } from './gravity.js';

/* Three numbers in a row are by level (ai.level, or the world's difficulty), easiest first, as BOT_SWING's.
   cruise: metres over the ground it flies at. above: metres over itself it ties a rope, at least. least, most: metres from the eye a rope may go. release: metres from the anchor it lets go (and misjudge: by up to this much).
   lead: metres before letting go that the other hand goes out to the next anchor. hold: seconds a rope is held at most. top: m/s past which it fires no rope to go faster.
   brake: metres past GRAV.landFrom that it holds Grab on a rope before meeting something; late: the chance a brake is a moment late (lateFor seconds). tuck: ticks after a hard contact it presses Tuck (the late roll).
   low: seconds of gas at which it comes down to refill; full: what it waits for. engage: metres inside which the one it fights is where it goes. pass: metres off the one it fights it wants a rope's pull to carry it.
   walk: metres inside which, on footing with them no more than lowFoe metres off the ground, it walks at them; jump: inside this it jumps at them, jumpUp metres up a metre away. aside: metres a trunk must be off the way it flies.
   most speed: fast, m/s past which it lets go of what pulls it on and ties a rope behind to brake; slow, what it brakes down to.
   The pass: lookAhead, seconds ahead it plans the crossing for; miss: metres off them it steers the crossing to, on the jets; passAt: how far across its arc (a share of ARC.angle, timed on the release's curve by blade.lookTicks) the blade is at the crossing it presses for, in a pass at a pilot (later is the better bot's: its blade is out first); at: the same against a giant's nape (0: where the arc begins to cut, which is where a dive's blade meets it); early: ticks its timing is off by, at most;
   pick: the boxes looked along for a rope, at most; retry: ticks it waits after finding none; sense: ticks between looks along its flight for what it will meet.
   legsUnder: m/s of closing under which a pass is too slow to freeze the whole suit and goes for the legs, legsAt metres under their middle, since only the legs freeze short of deciding.
   commit: the chance it steers the jets onto the crossing at all; feint: the chance, once a pass, that it lets go late and ties on elsewhere.
   Against mad giants (giantPlan; wary 0 is the careless bot, which flies as if they were trunks): mind, metres over the ground inside which a giant is minded; perch: metres over a giant's head it keeps near one;
   back: metres behind a giant's look it waits; strike: metres off the nape inside which it dives; behind: how far behind the look it must be to dive (the cosine off it, 1 straight behind);
   rescue: the chance it goes for the giant holding a teammate, when it is the nearest; flee: metres past a giant's arm inside which one that has seen it is fled; seen: seconds a giant's sight of it counts;
   cross: m/s it brakes the dive to as it passes the nape (slower is surer: the blade must pass between its shoulders and its head); cut: metres behind the nape the swing's hand passes (inside the knife's 1.15 m: the blade, from the hand 0.75 m out, meets the nape with its far half, and the bot presses only with the nape between 0.8 m and `inside` short of the point); ropeBack: metres behind the nape the dive's rope is aimed past (the rope must clear the giant's back, which the knife's own line would not); inside: metres short of the sword's point that the nape must be, mid-swing, for the swing to go; high: metres over the nape the hand may be foreseen at mid-swing when it presses (the fall through the wind-up is the least sure part of it: since the 18-tick wind-up, the foresight puts the hand metres over the nape when the blade meets it); sag: how much nearer the giant the dive is aimed, a share of how far off it is; strikeFor: seconds a dive is given before it is given up
   The look: turn, degrees a second it turns at most, as a pilot's does; a rope goes out only where it looks, so a key is pressed once the look is on the rope's point. wantFor: seconds a point it turns to is kept
   The perch (roost 1: it picks one; the hunt only, not in the big rooms): a trunk's side or a bough over a giant's reach (giantTop, `over` m higher), off the giant's way ahead: its path is `ahead` m along its body's heading,
   and a perch `side` m off that path is the best (one on the path is under its feet, one far off out of a dive). `trip`: how much a metre the bot must fly to it counts against one, a share of a metre off the best side;
   `repick`: seconds a perch is kept before it looks again, and `stay`: metres off the best side the one it is on is let off, so it is not left for one a little better. On a perch over its reach, not being shaken, it does not flee a giant that hunts it: it keeps still there for a teammate's dive, or its own
   The duel's refill (upRefill 1): under `upLow` s of gas (more than `low`: the ride in burns some), it does not come down to the ground (GRAV.refill) but ties a rope toward the one it fights, `upOver` m over them, rides it in to the trunk and holds on there (a perch: GRAV.perch, three times as fast),
   and leaves at `full` as on the ground; within `jetIn` m past GRAV.near of the anchor (where a rope only holds) the jets push it in to the trunk. Under `dry` s of gas it is too low to ride a rope in, and comes down as before; on the ground it stands and fills until it has `rideOff` s, enough to reach a perch
   The moves of a skilled pilot, in the duel (not the team battles, nor the hunt). The reel (gravity.ropePull): `reel`, the chance a look uses it; W on a rope that pulls toward the one it fights (within `reelCone`, a cosine) when they are more than `reelFar` m off;
   S on one whose straight pull passes them wider than the sword, when they are about as far from its anchor as it is (within `round` m) and its swing round the anchor carries it their way: the rope holds its length and it swings onto them.
   Neither under `reelGas` s of gas. The dash (gravity.rollPress: Tuck with a move key in the air): `dash`, the chance a pass that the jets cannot bring within `miss` (more off than half GRAV.air by the time squared, and `dashOver` m) is dashed onto,
   from `dashFrom` s before the crossing; `dodge`, the chance a swing of theirs that comes at it, answered with neither a cut nor a guard, is dashed out of (off the plane its blade sweeps) while it still draws back. Never under `dashKeep` s of gas, nor with ground or a trunk
   within `dashSafe` s (the press locks the landing's roll for GRAV.rollLock ticks). The swing's shape (blade.startArc): `shape`, the chance a cut is pressed with the keys whose shape fits how it comes in: more than `chopOver` m over them at the
   middle of the swing the chop (forward), as far under them the rising cut (back), else level, the way it flies past them; squared only when its sweep already went that way by `shapeWith` of the keys (shapeKeys).
   The chain: `chain`, the chance that after a swing that landed it presses the next within ARC.grace, if they are still within the sword's reach `chainLead` s on (ai.swingFight's own follow-up rolls first) */
export const BOT_FOREST = { pick: 8, retry: 6, sense: 3, cruise: [20, 24, 26], above: 6, least: 14, most: GRAV.rope - 3, release: [10, 15, 16], misjudge: [4, 1.5, 0.5], lead: 4, hold: 1.8, top: [32, 30, 30],
  brake: [2, 3, 4], late: [0.15, 0.05, 0], lateFor: 0.25, tuck: [6, 3, 1], low: [2, 3, 3.5], full: [7, 8.5, 9], engage: 40, pass: 1.5, walk: 24, jump: 9, jumpUp: 0.25, lowFoe: 4, aside: 3,
  fast: [46, 42, 40], slow: [34, 32, 30], lookAhead: 2, miss: [1.8, 0.9, 0.6], at: 0, passAt: [0.45, 0.6, 0.85], early: [5, 2, 1], commit: [0.5, 0.9, 1], feint: [0.1, 0.1, 0.1], wide: 6,
  wary: [0, 1, 1], mind: 90, perch: [0, 5, 7], back: 10, strike: [0, 24, 28], behind: [1, 0.3, 0.1], rescue: [0, 0.5, 1], flee: 14, seen: 1, cross: [14, 11, 10], cut: 0.95, ropeBack: 1.5, sag: 0.12, strikeFor: 2.5, inside: 0.1, high: 3, legsUnder: 25, legsAt: 0.5, keepUnder: 2, keepFor: [0.6, 1, 1.2], safe: [34, 33, 32], react: 0.2, free: [32, 31, 30], lame: 12,
  turn: [400, 500, 600], wantFor: 0.6, upRefill: [1, 1, 1], upLow: 5, upOver: 4, dry: 0.5, rideOff: 2.5, jetIn: 1.5, roost: [0, 1, 1], over: 1.5, ahead: 24, side: 11, trip: 0.15, repick: 1, stay: 12, front: 5, ropeOff: 3,
  reel: [0.15, 0.3, 1], reelFar: 22, reelCone: 0.8, round: 6, reelGas: 3, dash: [0, 0.2, 1], dodge: [0, 0.5, 0.5], dashOver: 1, dashFrom: 0.3, dashKeep: 2.5, dashSafe: 1, shape: [0, 0.6, 1], chopOver: 1.5, shapeWith: 0.3, chain: [0, 0.5, 1], chainLead: 0.1 };

/* Each side's bots may have numbers of their own: world.botTune[side] = { cruise: 30, early: [6, 3, 1], ... }, any of BOT_FOREST's, a number for every level or one a level. tuneOf(s) is the table a bot reads:
   BOT_FOREST itself when its side has none, else BOT_FOREST with its side's numbers over it (a table a side, filled afresh each look, so a number turned in either is read at once) */
const _tabs = [{}, {}], _rows = [{}, {}];
export function tuneOf(s, w = W) {
  const o = w.botTune && w.botTune[s.army.side]; if (!o) return BOT_FOREST;
  const i = s.army.side ? 1 : 0, t = Object.assign(_tabs[i], BOT_FOREST);
  for (const key in o) { const v = o[key], d = BOT_FOREST[key]; if (typeof v === 'number' && Array.isArray(d)) { const r = _rows[i][key] || (_rows[i][key] = []); r.length = d.length; r.fill(v); t[key] = r; } else if (v != null) t[key] = v; }
  return t;
}
let T = BOT_FOREST; // the table of the bot thinking now (forestThink sets it)

const _aim = [0, 0, 0], _at = V3(), _fp = V3(), _m = V3(), _rv = V3(), _eye = V3(), _p = V3(), _d = V3(), _u = V3(), _g = V3(), _best = V3(), _v = V3(), _q = new THREE.Quaternion();
// the ground under a body: the room's floor, or in the wilds the top of the ground's blocks there (wilds.js; not a roof)
const floorY = (p = null) => (p && W.groundAt ? W.groundAt(p.x, p.z) : -HY) + R;
const onFooting = s => !!s.contact && s.contact.n.y >= GRAV.footing;
// on a perch's star (GRAV.perchOn), held or not yet: one still sliding along a bough it has just reached is there, though it fills nothing until it holds on or stops (gravity.perched)
const onPerch = s => !!s.contact && s.contact.kind === 'star' && !!s.contact.star && GRAV.perchOn.includes(s.contact.star.part);

function foeOf(s) { let best = null, bd = Infinity; for (const e of W.soldiers) { if (e.army.side === s.army.side || e.dormant || !isActive(e)) continue; const d = e.pos.distanceToSquared(s.pos); if (d < bd) { bd = d; best = e; } } return best; }

// the best place for a rope, as a direction from the eye into `out`, or null. A point on the face of a trunk or bough that the eye can see, toward `goal`, about `wantY` high.
// fight: the pull is to carry the body past `foe`. brake: any rope at all, the one that pulls most against the flight first.
// Every box is scored by arithmetic alone, the best `pick` of them are kept, and only those are looked along (a ray each), best first: the cost of a look does not grow with the room
const _cand = [], _cs = [], _ci = [], _near = [], NO_ROPE = ['ground', 'bed', 'giant']; for (let i = 0; i < 16; i++) { _cand.push(V3()); _cs.push(0); }
function pickRope(s, goal, wantY, k, foe, brake, out) {
  const B = T, K = B.pick; _eye.copy(s.pos); _eye.y += EYE; _u.subVectors(goal, s.pos); _u.y = 0; const gl = _u.length(); if (gl > 1e-6) _u.divideScalar(gl);
  const sp = s.vel.length(), big0 = isBig(W); let n = 0; const lo = brake ? 6 : B.least;
  // (the boxes of the grid's square round the eye, in the order of the stars, so a tie keeps the same one: grid.js. Anything that stands up is a place for a rope: not the ground, a river's bed or a giant)
  const list = near(gridOf(W), _eye.x - B.most - 0.01, _eye.z - B.most - 0.01, _eye.x + B.most + 0.01, _eye.z + B.most + 0.01, _near);
  for (let j = 0; j < list.length; j++) { const st = W.stars[list[j]]; if (!st.part || NO_ROPE.includes(st.part)) continue;
    if (Math.abs(st.c.x - _eye.x) - st.h.x > B.most || Math.abs(st.c.z - _eye.z) - st.h.z > B.most) continue; // too far to be had: no more arithmetic
    if (s.ai.f && s.ai.f.gp && s.ai.f.gp.mode && shaky(null, st)) continue; // (a tree a giant shakes or fells: not that one)
    const y = clamp(wantY, st.min.y + 0.5, st.max.y - 0.5);
    _p.set(clamp(_eye.x, st.min.x, st.max.x), y, clamp(_eye.z, st.min.z, st.max.z)); const fx = _p.x, fz = _p.z; if (!(big0 && s.contact && s.contact.star === st)) { _p.x += (st.c.x - _p.x) * 0.2; _p.z += (st.c.z - _p.z) * 0.2; } // a little in from the face, so the look meets the face (the big rooms: the face it hangs on, higher up, is on the face itself, where a look along it meets it)
    _d.subVectors(_p, _eye); let d = _d.length();
    // a face as wide as a wall or a house (not a trunk, not a bough) out of reach at the height wanted: as high on it as a rope reaches
    if (d > B.most && Math.min(st.h.x, st.h.z) * 2 >= B.wide && _d.y > 0) { const hz = Math.hypot(_d.x, _d.z); if (hz < B.most) { _p.y = Math.max(st.min.y + 0.5, _eye.y + Math.sqrt(B.most * B.most - hz * hz) * 0.98); _d.subVectors(_p, _eye); d = _d.length(); } }
    if (d < lo || d > B.most) continue; _d.divideScalar(d);
    const inset = Math.hypot(_p.x - fx, _p.z - fz);
    let score;
    if (brake) score = sp > 1 ? _d.dot(s.vel) / sp : 0;
    else {
      const h = Math.hypot(_d.x, _d.z); if (h < 1e-3) continue; const f = (_d.x * _u.x + _d.z * _u.z) / h; if (gl > 4 && f < 0.25) continue;
      score = -20 * f + 0.3 * Math.abs(d - 30) + 0.5 * Math.abs(_p.y - wantY);
      // the trunk is not on the way: a body flies on past the anchor when it lets go
      const tx = st.c.x - s.pos.x, tz = st.c.z - s.pos.z, lat = Math.abs(tx * _u.z - tz * _u.x); if (lat < B.aside + 1.5) score += 10;
      if (foe) { // the pull carries it past them, and on beyond them
        _v.subVectors(foe, _eye); const along = _v.dot(_d); if (along < 2 || along > d - 3) score += 40; else score = _v.addScaledVector(_d, -along).length() * 4 - f * 5 + Math.max(0, B.pass - _v.length()) * 8;
      }
      if (sp > 4) score -= 4 * _d.dot(s.vel) / sp; // the way it is going already: the turn is cheap
    }
    // kept in order, best first, the best K only
    if (n === K && score >= _cs[K - 1]) continue; let m = n < K ? n++ : K - 1; while (m > 0 && _cs[m - 1] > score) { _cs[m] = _cs[m - 1]; _ci[m] = _ci[m - 1]; _cand[m].copy(_cand[m - 1]); m--; } _cs[m] = score; _ci[m] = inset; _cand[m].copy(_p);
  }
  for (let i = 0; i < n; i++) { _d.subVectors(_cand[i], _eye); const d = _d.length(); _d.divideScalar(d); const hit = rayEnv(_eye, _d); if (hit >= d - Math.max(1.5, _ci[i] + 0.25) && hit <= d + 0.5) { _at.copy(_cand[i]); return out.copy(_d); } } // the first nothing stands in front of (the look meets the face as far short of the point as the point is in from it)
  return null;
}

// a tick of a forest bot's mind
export function forestThink(s, dt) {
  const c = s.ai.cmd, a = s.ai, B = (T = tuneOf(s)), k = swingLevel(s), F = a.f || (a.f = { keys: [false, false], at: [0, 0], brk: [false, false], tuckT: -1e9, rel: 0, lateT: -1, passT: 0, feintT: -1, slashT: -1, tryT: 0, meets: Infinity, senseT: -1e9, gN: 0, goal: V3(), look: [s.aim.x, s.aim.y, s.aim.z], want: V3(), wantT: -1, wantB: false });
  F.turn = B.turn[k] * dt * Math.PI / 180; F.cosTurn = dcos(F.turn); F.look[0] = s.aim.x; F.look[1] = s.aim.y; F.look[2] = s.aim.z; // (how far the look may turn this tick, from where the body looks now: a body put back in play looks where the rules put it)
  a.keysOut = false; c.move[0] = c.move[1] = 0; c.grab = false; c.tuck = false; c.push = null; c.trim = false; c.autoCatch = false; c.guard = false; c.fire = false;
  a.think -= dt; if (a.think <= 0 || !a.target || !isActive(a.target)) { a.think = 0.28 + rand(0.14); a.target = foeOf(s); faceBody(s); F.rel = B.release[k] + rand(-1, 1) * B.misjudge[k]; if (a.target && W.arena === 'duel') F.reelGo = rand() < B.reel[k]; }
  const t = a.target, sp = s.vel.length(), stunned = W.tick < s.stunT;
  // a key whose rope has gone, or never caught, comes up
  for (let i = 0; i < 2; i++) if (F.keys[i] && !ropeOn(s, i ? 1 : -1) && W.time - F.at[i] > 2 * dt) F.keys[i] = false;
  const ropes = (s.line ? 1 : 0) + (s.line2 ? 1 : 0), fly = !s.contact;
  // where it is going: the one it fights, where they will be, or a point toward them
  // (in the big rooms with nobody to fight, the nearest giant standing: the middle of a room a kilometre or two across is nowhere. And never out by its walls)
  const big = isBig(W), gi = big && !t ? nearGiant(s) : null;
  if (t) _g.copy(t.pos).addScaledVector(t.vel, 0.4); else if (gi) _g.set(gi.pos.x, floorY(gi.pos) + B.cruise[k], gi.pos.z); else _g.set(0, floorY(s.pos) + B.cruise[k], 0); if (big) keepIn(_g);
  // the giants: with no pilot to fight (the hunt), mad ones are hunted from above and behind (giantPlan); else, and calm ones, kept clear of (giantGoal). The careless bot (wary 0) flies as it always did
  const P = W.giants && !t && GIANT.fury > 0 && B.wary[k] ? giantPlan(s, k, F, _g) : null, nape = P ? null : giantGoal(s, k, _g);
  const striking = !!P && P.mode === 'strike', still = !!P && P.mode === 'wait', keep = !!P && P.keep; // keep: a giant near, so the rope in hand is ridden to its trunk and held, never let go of to come down
  const dist = t ? t.pos.distanceTo(s.pos) : Infinity, close = dist < B.engage;
  // the duel, low on gas: up to a perch near the one it fights (upRefill), not down to the ground, unless it is too low to ride a rope in
  const perchy = !!t && W.arena === 'duel' && !!B.upRefill[k], lowAt = perchy ? B.upLow : B.low[k]; // (lowAt: under it, a near foe does not call it off its footing: it would only go straight back up)
  const up = perchy && !keep && s.gas > B.dry && (s.gas < B.upLow || (F.up && s.gas < B.full[k])), landing = !keep && !up && (s.gas < B.low[k] || (F.down && s.gas < B.full[k]));
  F.down = landing && !onFooting(s); F.up = up && fly;
  // where it looks when nothing below wants the look: the one it fights, near, or the back of the neck it dives for or waits behind (level, once the rope is out: the cut's line). A cut or a dive then starts from a look already on it
  const lk = t && dist < B.engage ? t.pos : P && P.mode !== 'flee' && P.mode !== 'go' ? P.g.weak.c : nape ? nape.weak.c : null;
  if (lk) { _m.copy(lk); _m.x -= s.pos.x; _m.y -= s.pos.y + EYE; _m.z -= s.pos.z; if (striking && F.strike.rope) _m.y = 0; if (s.arc && !s.arc.out) fromShoulder(s, _m); const l = _m.length(); if (l > 1e-3) { c.aim[0] = _m.x / l; c.aim[1] = _m.y / l; c.aim[2] = _m.z / l; } }
  a.goal = F.goal.copy(_g); // (its own: a brain keeps nothing in a vector another bot writes)
  // what the flight is about to meet, along it, and the ground under it
  if (W.tick - F.senseT >= B.sense) { F.senseT = W.tick; F.meets = sp > 1e-3 ? sweepEnv(s.pos, _d.copy(s.vel).divideScalar(sp), R) : Infinity; } else F.meets -= sp * dt; // between looks, what it flew is taken off
  const meets = F.meets;
  const h = Math.max(0, s.pos.y - floorY(s.pos)), vy = s.vel.y, vg = Math.sqrt(vy * vy + 2 * W.gravity * h), tg = (vy + vg) / W.gravity; // the speed it would meet the ground at, and when, with nothing in hand
  if (!stunned && fly) {
    // the brake: Grab with a rope out, when what is ahead is near and this is too fast for it. A weaker bot is sometimes late
    if (ropes && !striking && sp > GRAV.hurt - 3 && meets < GRAV.landFrom + B.brake[k]) { if (F.lateT < 0) F.lateT = W.time + (rand() < B.late[k] ? B.lateFor : 0); if (W.time >= F.lateT) c.grab = true; } else F.lateT = -1;
    // too fast: let go of what pulls it on, and a rope behind it brakes it (it holds, and the flight away from it stops)
    // too fast for what is ahead: past `safe` m/s a landing's brake (Grab within GRAV.landFrom) cannot take the speed off in time, so further out it brakes on a rope behind, down to `safe`, before it gets there (`react`: seconds it may be late)
    const inbound = sp > B.safe[k] && meets < (sp * sp - B.safe[k] * B.safe[k]) / (2 * GRAV.pull) + GRAV.landFrom + sp * B.react;
    const over = sp > B.fast[k] || inbound; if (sp < B.slow[k]) F.brk[0] = F.brk[1] = false;
    if (over && !c.grab) c.grab = ropes > 0; // and Grab on a rope winds nobody past what it could stop
    const braking = c.grab && !over;
    // letting go: near the anchor, or it is behind, or held long enough, or coming down to land. Not while it brakes
    // the last rope in hand is not let go of past `free` m/s (a roll saves nobody much faster; `lame` m/s less with frozen legs, which cannot roll), nor while the flight would meet the ground or a trunk too fast to land: kept, it is the brake (a weaker bot looks less far ahead)
    const hold1 = ropes === 1 && ((s.fr.legs && sp > B.free[k] - B.lame) || (vg > GRAV.hurtLegs - B.keepUnder && tg < B.keepFor[k]) || (sp > GRAV.hurtLegs - B.keepUnder && meets < sp * B.keepFor[k]));
    if (striking) { const l = ropeOn(s, F.strike.hand ? 1 : -1), stop = (sp * sp - B.cross[k] * B.cross[k]) / (2 * GRAV.pull) + 1.5, over = s.pos.y + EYE - ARC.drop - P.g.weak.c.y; // diving: only the rope on its back, and Grab held from where it brakes the fall past the nape to `cross` m/s
      if (l && (anchorOf(l).distanceTo(s.pos) < stop + 0.5 || (s.vel.y < -1 && over > -0.3 && over * sp / -s.vel.y < stop))) c.grab = true; for (let i = 0; i < 2; i++) if (F.keys[i] && i !== F.strike.hand) F.keys[i] = false; }
    else if (!braking) for (let n = 0; n < 2; n++) { const l = n ? s.line2 : s.line; if (!l) continue; const i = l.side < 0 ? 0 : 1, at = anchorOf(l); _v.subVectors(at, s.pos); const r = _v.length();
      if (F.brk[i]) { if (!over && (sp < B.slow[k] || l.t > 0.6)) F.keys[i] = false; continue; }
      if (P && shaky(l)) { F.keys[i] = false; continue; } // a tree a giant shakes or tears down: off it
      if (keep && P.perch && !ropeAt(l, F.perch.at) && ropeAt(n ? s.line : s.line2, F.perch.at)) { F.keys[i] = false; continue; } // (the other is on the perch: this one would only pull it off its way)
      if (up && ropes === 2 && r > anchorOf(n ? s.line : s.line2).distanceTo(s.pos)) { F.keys[i] = false; continue; } // (going up to a perch: the nearer rope is the one ridden in; the other would only pull against it)
      if ((keep || up) && l.t < 4) continue; // (riding it in to the trunk, to hold on there)
      if (r < F.rel || (sp > 4 && _v.dot(s.vel) < 0.1 * r * sp && l.t > 0.3) || l.t > B.hold || (landing && vy < 0 && meets > GRAV.landFrom + 4 && vg < GRAV.hurt - 2) || (over && _v.dot(s.vel) > 0)) { F.keys[i] = hold1 && !(over && F.brk[1 - i]); if (F.keys[i]) c.grab = true; } } // (kept, it is ridden in to a landing on the brake)
    // trouble with nothing in hand: a rope out for the brake, or else the roll
    const danger = (vg > GRAV.hurt - 1 && tg < 1.2) || (sp > GRAV.hurt && meets / sp < 0.7);
    let fired = false;
    const brake = (danger && !ropes) || (over && !F.brk[0] && !F.brk[1]);
    if (brake) { fired = fire(s, F, _g, s.pos.y + 5, k, null, true); if (fired && over) F.brk[F.hand2 ? 1 : 0] = true; }
    // a feint: close in, it lets go and ties on again where they will not expect
    if (t && dist < 18 && F.feintT !== F.passT) { F.feintT = F.passT; if (rand() < B.feint[k]) { F.keys[0] = F.keys[1] = false; } }
    // the next rope: none in hand, or the one in hand is nearly done (a dive waits while the look still turns to a brake)
    if (striking) { if (!fired && !brake && !F.strike.rope) strikeRope(s, F, P.g); }
    else if (!fired && !braking && !landing && s.gas > 0.3) {
      const l1 = s.line || s.line2, due = ropes === 0 || (!keep && !up && ropes === 1 && (anchorOf(l1).distanceTo(s.pos) < F.rel + B.lead || (P && P.reach)));
      if (due && !over && (sp < B.top[k] || ropes === 0)) { const y = P ? P.y : up ? Math.max(t.pos.y + B.upOver, floorY(s.pos) + 8) : t && close ? Math.max(t.pos.y + 4, floorY(s.pos) + 8) : Math.max(s.pos.y + B.above, floorY(s.pos) + B.cruise[k] + 8); fire(s, F, _g, y, k, t && close && !up ? crossing(s, t) : null, false); }
    }
  } else if (!stunned && P && (striking || still || (keep && !onFooting(s)))) {
    // a giant near: on a trunk it holds on and keeps still (the tank fills), and from there it dives
    if (!onFooting(s)) c.grab = true;
    // (diving with its rope already on the giant's back and sliding along it: no other rope, or the look goes to it and the cut never comes)
    if (striking) { if (!F.strike.rope) strikeRope(s, F, P.g); } else if (P.mode !== 'wait' && s.gas >= B.full[k]) fire(s, F, _g, P.y, k, null, false);
  } else if (!stunned && P) { if (!onFooting(s)) c.grab = true; if (s.gas > 0.6) fire(s, F, _g, P.y, k, null, false); if (big) walkOn(s, F, _g); } // (a giant near and nothing to wait for: up and off, at once)
  else if (!stunned) {
    // on something: stand (or hold on) until the tank is full enough, walk at them if they are here too, else go
    if (!onFooting(s)) c.grab = true; // a trunk: hold on to it
    // they are low and near: it goes on foot, and jumps at them from a few metres, which costs no gas
    const both = t && onFooting(s) && t.pos.y - floorY(t.pos) < B.lowFoe && dist < B.walk, lowDown = perchy && onFooting(s) && !onPerch(s) && s.gas >= B.rideOff && s.gas < B.full[k];
    if (both) { c.move[1] = 1; if (dist < B.jump && s.pushCd <= 0 && !s.fr.legs) { _m.subVectors(crossing(s, t), s.pos); _m.y = Math.max(_m.y, 0) + dist * B.jumpUp; _m.normalize(); c.push = { dir: [_m.x, _m.y, _m.z], power: clamp(dist / B.jump, 0.2, 1), kick: false }; } }
    // (the duel: on the ground short of a full tank, and with enough to ride a rope in, it goes up to a perch to fill, not stands here)
    else if (s.gas >= B.full[k] || (t && close && s.gas > lowAt + 1) || (lowDown && (F.up = true))) { const y = lowDown ? Math.max(t.pos.y + B.upOver, floorY(s.pos) + 8) : t && close ? Math.max(t.pos.y + 6, s.pos.y + 6) : Math.max(s.pos.y + 12, floorY(s.pos) + B.cruise[k] + 8); fire(s, F, _g, y, k, t && close && !lowDown ? crossing(s, t) : null, false);
      // ready to go and both hands still on ropes it rode in on: let go, and the next tick a rope goes out. No rope to be had from here (a face that hides every other): it pushes off, out and up
      if (s.line && s.line2) F.keys[0] = F.keys[1] = false; else if (F.tryT > W.tick && s.pushCd <= 0 && !s.fr.legs) { const n = s.contact.n; _m.set(n.x, 0, n.z); if (_m.lengthSq() < 0.01) _m.set(_g.x - s.pos.x, 0, _g.z - s.pos.z); _m.normalize(); _m.y = 1; _m.normalize(); c.push = { dir: [_m.x, _m.y, _m.z], power: 1, kick: false }; } }
    if (big && !both) walkOn(s, F, _g);
  }
  c.line = F.keys[0] && F.keys[1] ? 2 : F.keys[1] ? 1 : F.keys[0] ? -1 : 0;
  if (t && !stunned && dist < B.engage) pass(s, t, k, F, dt);
  // going up to a perch, within GRAV.near of the rope's anchor, where a rope only holds: the jets push it in to the trunk to hold on, or it would swing round it on the rope
  if (up && fly && !stunned && s.trim > 0 && !F.firedNow) { const l = s.line && s.line2 ? (anchorOf(s.line).distanceToSquared(s.pos) < anchorOf(s.line2).distanceToSquared(s.pos) ? s.line : s.line2) : s.line || s.line2;
    if (l) { _m.subVectors(anchorOf(l), s.pos); _m.y = 0; const r = _m.length(); if (r > 0.1 && anchorOf(l).distanceTo(s.pos) < GRAV.near + B.jetIn) { _m.divideScalar(r); c.aim[0] = _m.x; c.aim[1] = 0; c.aim[2] = _m.z; c.trim = true; c.move[0] = 0; c.move[1] = 1; c.grab = true; } } }
  // the fight: the real swing's timing, guard and chain
  _aim[0] = c.aim[0]; _aim[1] = c.aim[1]; _aim[2] = c.aim[2]; swingFight(s);
  // a swing that landed: on a roll of its own (`chain`), the next of the chain goes within ARC.grace if they are still in reach (with no keys it comes back the way that one went)
  if (t && !stunned && W.arena === 'duel' && chainOpen(s)) { const t0 = s.arcEnd.a.t0; if (F.chainT0 !== t0) { F.chainT0 = t0; F.chainGo = rand() < B.chain[k]; }
    if (F.chainGo && !c.slash && !c.guard) { _m.copy(t.pos).addScaledVector(t.vel, B.chainLead).addScaledVector(s.vel, -B.chainLead); _m.x -= s.pos.x; _m.y -= s.pos.y + EYE - ARC.drop; _m.z -= s.pos.z; fromShoulder(s, _m); const d = _m.length();
      if (d > 1e-3 && d < swordOf(W) + R) { F.chainGo = false; _m.divideScalar(d); c.aim[0] = _m.x; c.aim[1] = _m.y; c.aim[2] = _m.z; c.move[0] = c.move[1] = 0; c.slash = true; } } }
  if (F.firedNow) { F.firedNow = false; c.slash = false; c.aim[0] = _aim[0]; c.aim[1] = _aim[1]; c.aim[2] = _aim[2]; } // one look a tick: a rope going out has it, and the cut waits
  else if (striking && !stunned) strikeCut(s, P.g, k, F, dt);
  else if (nape && !stunned && s.slashCd <= 0 && !s.arc) { _m.copy(s.pos); _m.y += EYE; _m.subVectors(nape.weak.c, _m); const d = _m.length();
    if (d < swordOf(W) + 1) { _m.divideScalar(d); c.aim[0] = _m.x; c.aim[1] = _m.y; c.aim[2] = _m.z; c.fire = true; c.slash = false; c.guard = false; } } // at the back of its neck: the cut
  // the roll, pressed late: `tuck` ticks after it met something hard (inside GRAV.rollAfter, so it always counts, and after the swing's own Tuck is settled; a press before the contact that comes too early is wasted and locks the key)
  if (s.hit && s.hit.tier > 0 && W.tick - s.hit.tick >= B.tuck[k] && W.tick - F.tuckT > GRAV.rollLock) { c.tuck = true; F.tuckT = W.tick; }
  if (t && !stunned && W.arena === 'duel') { if (c.slash && fly && !s.arc && !t.arc && !chainOpen(s) && rand() < B.shape[k]) shapeKeys(s, t, k, c); dodge(s, t, k, F, B, fly); }
  // the move keys on a rope with Grab up are also the reel (gravity.ropePull). W or S past GRAV.reelDead that the bot does not mean (a sweep's way, the jets) is cut to it, the way kept: a sweep picks the same side, and jets on a rope fire at that share.
  // What it means (reelOf): with the keys free, W or S pressed; with the jets on W, as they are. Not in a dive on a giant: its rope is on the giant's back, and a harder pull onto the nape is what it means
  const want = t && fly && !stunned && !c.grab && !up && !landing && !striking && F.reelGo ? reelOf(s, t, B) : 0;
  if ((s.line || s.line2) && !c.grab && !(striking && c.trim)) { const free = !c.trim && !c.slash && Math.hypot(c.move[0], c.move[1]) < 0.05;
    if (want && free) c.move[1] = want; else if (!(want > 0 && c.move[1] > 0)) { const my = Math.abs(c.move[1]); if (my > GRAV.reelDead) { const k = GRAV.reelDead / my; c.move[0] *= k; c.move[1] *= k; } } }
  turnLook(F, c.aim);
  // a dash planned this tick (the pass, or a dodge): Tuck with the move keys that send the burst that way along the look it has now (gravity.rollPress), if they can send it near enough that way
  if (F.dashDir && F.dashT !== W.tick) F.dashDir = null; else if (F.dashDir) { _rv.set(1, 0, 0).applyQuaternion(_q.fromArray(c.q)); _u.fromArray(c.aim); const mx = F.dashDir.dot(_rv), my = F.dashDir.dot(_u), l = Math.hypot(mx, my);
    if (l > 0.6 && !c.tuck && !s.wasTuck) { const q = (s.line || s.line2) && !c.grab && !(want > 0 && my > 0) ? Math.min(1, GRAV.reelDead * l / Math.max(1e-6, Math.abs(my))) : 1; c.move[0] = q * mx / l; c.move[1] = q * my / l; c.tuck = true; F.tuckT = W.tick; } F.dashDir = null; } // (on a rope, the dash's keys are cut as any are: the burst goes the same way, and the reel is not touched by accident)
}
// a dash may go: in the air, gas to spare, nothing hard within dashSafe seconds of the flight or the fall (a dash locks the landing's roll a moment), and the Tuck key free
function dashable(s, F, B) { const sp = s.vel.length(), h = Math.max(0, s.pos.y - floorY(s.pos)), vg = Math.sqrt(s.vel.y * s.vel.y + 2 * W.gravity * h), tg = (s.vel.y + vg) / W.gravity;
  if (s.contact || s.gas < B.dashKeep || W.tick < s.rollTry + GRAV.rollLock || W.tick < s.stunT || s.fr.legs || (sp > 1 && F.meets / sp < B.dashSafe) || tg < B.dashSafe) return false; F.dashT = W.tick; return true; }
// a swing of theirs coming at it, while it still draws back, that its own blade does not answer: on a roll a swing, a dash out of its way
function dodge(s, t, k, F, B, fly) { const e = t.arc, c = s.ai.cmd; if (!e || !fly || c.slash || c.guard || s.arc || F.dodgeT0 === e.t0) return;
  if (W.tick - e.t0 > (e.w || 0) || t.pos.distanceTo(s.pos) > R + swordOf(W) + 1) return; F.dodgeT0 = e.t0;
  if (rand() < B.dodge[k] && dashable(s, F, B)) { const d = F.dashDir || (F.dashDir = V3()); d.set(e.a[1] * e.d[2] - e.a[2] * e.d[1], e.a[2] * e.d[0] - e.a[0] * e.d[2], e.a[0] * e.d[1] - e.a[1] * e.d[0]); if (_v.subVectors(s.pos, t.pos).dot(d) < 0) d.negate(); d.normalize(); } } // (out of the plane its blade sweeps, on the side it is on already: away from the foe would only meet the blade's fast point)
// the reel it means on the rope in hand: W (1) toward them from far off; S (-1) to swing round the anchor onto them when the straight pull would pass them wide; else 0
function reelOf(s, t, B) { if (s.gas < B.reelGas) return 0; const l = s.line && s.line2 ? (anchorOf(s.line).distanceToSquared(s.pos) < anchorOf(s.line2).distanceToSquared(s.pos) ? s.line : s.line2) : s.line || s.line2; if (!l) return 0;
  const at = anchorOf(l); _v.subVectors(at, s.pos); const r = _v.length(); if (r < GRAV.near + 1) return 0; _v.divideScalar(r); _p.subVectors(t.pos, s.pos); const d = _p.length(), along = _p.dot(_v);
  if (d > B.reelFar && along > B.reelCone * d) return 1;
  const wide = _p.addScaledVector(_v, -along).length(); if (wide < swordOf(W) || Math.abs(t.pos.distanceTo(at) - r) > B.round) return 0;
  _u.copy(s.vel).addScaledVector(_v, -s.vel.dot(_v)); return _u.dot(_p) > 0 && _u.lengthSq() > 25 ? -1 : 0; } // (moving round toward them at 5 m/s or more: the swing gets there)
// the keys for a cut shaped to how it comes in, at the middle of the swing (blade.startArc reads them): over them by `chopOver` m the chop (W), under them the rising cut (S), else a level slash. The sweep it had (sweepKeys:
// the edge leads its flight past them, so the two speeds add) is only squared to the shape whose way it already went, by `shapeWith` of the keys at least: a chop across its flight would add nothing. Drifting together, the shape alone
function shapeKeys(s, t, k, c) { const at = (ARC.wind + lookTicks(T.passAt[k])) * STEP, dy = s.pos.y + s.vel.y * at - t.pos.y - t.vel.y * at, still = _v.subVectors(t.vel, s.vel).lengthSq() < BOT_SWING.drift * BOT_SWING.drift, x = c.move[0], y = c.move[1];
  if (dy > T.chopOver) { if (still || y > T.shapeWith) { c.move[0] = 0; c.move[1] = 1; } } else if (dy < -T.chopOver) { if (still || y < -T.shapeWith) { c.move[0] = 0; c.move[1] = -1; } }
  else if (Math.abs(y) < Math.abs(x)) { c.move[0] = x < 0 ? -1 : 1; c.move[1] = 0; } }
/* The look turns at a pilot's rate: everything above wrote the look it wants into the command's aim, and what goes out is the last tick's look turned toward it by F.turn at most.
   So a rope (which goes where the look is) is never fired behind its back the tick after it looked ahead: fire and strikeRope press the key only once the look is on the point (onLook) */
function turnLook(F, a) {
  const L = F.look, d = clamp(L[0] * a[0] + L[1] * a[1] + L[2] * a[2], -1, 1), ang = dacos(d);
  if (ang <= F.turn) { L[0] = a[0]; L[1] = a[1]; L[2] = a[2]; return; }
  let px = a[0] - d * L[0], py = a[1] - d * L[1], pz = a[2] - d * L[2], pl = Math.hypot(px, py, pz);
  if (pl < 1e-6) { px = -L[2]; py = 0; pz = L[0]; pl = Math.hypot(px, pz); if (pl < 1e-6) { px = 1; pz = 0; pl = 1; } } // straight behind: round over the side
  const cs = dcos(F.turn), sn = dsin(F.turn) / pl; let x = L[0] * cs + px * sn, y = L[1] * cs + py * sn, z = L[2] * cs + pz * sn; const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l;
  L[0] = a[0] = x; L[1] = a[1] = y; L[2] = a[2] = z;
}
// the look of the last tick is within this tick's turn of the direction d: a key pressed now fires along d
const onLook = (F, d) => F.look[0] * d.x + F.look[1] * d.y + F.look[2] * d.z >= F.cosTurn - 1e-9;
// the big rooms: on its feet with no rope going out (nothing in reach to tie to, or the tank filling), it walks on toward the goal, out of a clearing to the trees, along a street to the next house;
// on the town's wall it climbs
function walkOn(s, F, goal) { if (!s.contact || F.firedNow) return; const c = s.ai.cmd;
  if (!onFooting(s)) { if (s.contact.star && s.contact.star.part === 'wall') { c.aim[0] = 0; c.aim[1] = 1; c.aim[2] = 0; c.move[1] = 1; c.grab = true; } return; } // (on the town's wall with no rope to be had: it climbs. Not a house, whose roof juts out over the climb, and not the room's own wall, which is no star)
  _m.set(goal.x - s.pos.x, 0, goal.z - s.pos.z); const l = _m.length(); if (l < 3) return; _m.divideScalar(l); c.aim[0] = _m.x; c.aim[1] = 0; c.aim[2] = _m.z; c.move[1] = 1; }
// the nearest giant standing, over the ground
function nearGiant(s) { let best = null, bd = Infinity; for (const g of W.giants || []) { if (g.down) continue; const d = Math.hypot(g.pos.x - s.pos.x, g.pos.z - s.pos.z); if (d < bd) { bd = d; best = g; } } return best; }
/* Giants (giants.js). One that hunts this bot, or is striking, and is near: the goal is away from its front and up, round toward its back. A bot of the top level (in the hunt, any above the first)
   near a giant's back goes for the back of its neck: the goal a few metres behind and over it, and from there the cut (forestThink's last lines). Returns the giant whose neck it goes for, or null */
function giantGoal(s, k, goal) {
  if (!W.giants) return null; let best = null, bd = Infinity;
  for (const g of W.giants) { if (g.down) continue; const d = Math.hypot(g.pos.x - s.pos.x, g.pos.z - s.pos.z); if (d < g.L + 40 && d < bd) { best = g; bd = d; } }
  if (!best) return null; const g = best, fx = g.face[0], fz = g.face[1], front = (s.pos.x - g.pos.x) * fx + (s.pos.z - g.pos.z) * fz;
  // (in a duel a giant cut down is no point, and the one it fights is the fight: no bot goes for a neck there)
  const bold = W.arena !== 'duel' && (k >= 2 || (W.arena === 'hunt' && k >= 1)), danger = (g.target === s.id || !!g.act) && bd < g.L + 14;
  if (bold && front < -2) { goal.set(g.weak.c.x - fx * 4, g.weak.c.y + 2, g.weak.c.z - fz * 4); return g; } // behind it: in to the neck
  if (danger || bold) { const sg = (s.pos.x - g.pos.x) * -fz + (s.pos.z - g.pos.z) * fx >= 0 ? 1 : -1; // round its side, wide of its hands, to its back
    goal.set(g.pos.x - fx * (g.L + 6) - fz * sg * (g.L + 10), g.pos.y + g.h + 6, g.pos.z - fz * (g.L + 6) + fx * sg * (g.L + 10)); }
  return null;
}
/* Mad giants (giants.js), for a bot that minds them (wary). They look ahead and down, see less above their heads, and feel nothing above and behind them; a pilot keeping still is seen late;
   the nape is behind the look; a dive onto it needs the least speed; and a grab is final unless a teammate kills the giant first. So, of the giants within `mind`:
   - one that has seen it, near (its arm and `flee` m), or one it is low beside: fled, away and up over its head;
   - a teammate in a giant's fist: the nearest free one of the side goes for that giant's nape at once (the chance `rescue`), from wherever it is behind it;
   - else the best to go for: busy (holding, eating, after someone else, off in its odd ways) and turned away, near. It goes round to `back` m behind its look and `perch` m over its head,
     holds on to a trunk there and keeps still while the giant faces it, and from within `strike` m of the nape, `behind` its look and over it, dives (strikeRope, strikeCut).
   Writes where it goes into `goal` and returns F.gp: { mode: 'flee' | 'go' | 'wait' | 'strike', g, y (the height to tie ropes at), keep (ride the rope in to its trunk and hold on there) }, or null with no giant near */
function giantPlan(s, k, F, goal) {
  const B = T, side = s.army.side, P = F.gp || (F.gp = { mode: null, g: null, y: 0, keep: false, perch: null, reach: false }); let near = null, threat = null, td = Infinity, best = null, bs = Infinity, help = null;
  if (F.strike && (F.strike.g.down || W.time > F.strike.t0 + B.strikeFor || F.strike.done)) { F.strike = null; F.strikeAt = W.time + 0.5; }
  for (const g of W.giants) { if (g.down) continue;
    const dx = s.pos.x - g.pos.x, dz = s.pos.z - g.pos.z, d = Math.hypot(dx, dz); if (d > B.mind) continue; near = g;
    const top = g.pos.y + g.h * g.low, onMe = !g.meal && ((g.target === s.id && W.time - g.seenT < B.seen) || (!!g.act && g.act.id === s.id));
    if (((onMe && d < g.L + B.flee) || (d < g.L + 4 && s.pos.y < top + 2)) && d < td && !(F.strike && F.strike.g === g)) { td = d; threat = g; }
    if (g.held >= 0 && !g.meal && W.soldiers[g.held].army.side === side) { // a teammate in its fist
      const key = g.held * 64 + g.i + (g.act ? g.act.t0 : 0); if (F.rk !== key) { F.rk = key; F.rgo = rand() < B.rescue[k]; }
      if (F.rgo && nearestOf(s, g)) help = g; }
    const front = d > 1e-6 ? (dx * g.face[0] + dz * g.face[1]) / d : 0, busy = g.held >= 0 || g.meal || !!g.odd || (g.target >= 0 && g.target !== s.id);
    const sc = d + 30 * (front + 1) - (busy ? 25 : 0) - (B.roost[k] && W.arena === 'hunt' && F.perch && F.perch.g === g ? 15 : 0); if (sc < bs) { bs = sc; best = g; } } // (the giant it has a perch for keeps it, a little)
  P.perch = null; P.reach = false;
  if (!near) { F.strike = null; P.mode = null; return null; }
  if (F.strike) { P.mode = 'strike'; P.g = F.strike.g; P.keep = false; P.y = s.pos.y; goal.copy(P.g.weak.c); return P; }
  const g = help || best, n = g.weak.c, top = g.pos.y + g.h * g.low, fx = g.face[0], fz = g.face[1], dx = s.pos.x - g.pos.x, dz = s.pos.z - g.pos.z, d = Math.hypot(dx, dz) || 1e-6;
  const front = (dx * fx + dz * fz) / d, dn = Math.hypot(s.pos.x - n.x, s.pos.z - n.z), up = s.pos.y - n.y;
  P.g = g; P.keep = false;
  if ((!threat || threat === help) && dn < B.strike[k] && up > Math.max(5, 0.45 * dn) && front < (help ? 0.3 : -B.behind[k]) && -(dx * fx + dz * fz) > B.cut + 3 && canLine(s) && s.gas > 0.5 && !(W.time < F.strikeAt) && headed(s, strikeAt(g, _best))) { F.strike = { g, t0: W.time, rope: false, hand: -1, done: false, swung: false, off: rand(-1, 1) * B.early[k] * STEP }; P.mode = 'strike'; P.y = s.pos.y; goal.copy(n); return P; }
  // (perches are the hunt's, in the rooms that are not big: the duel's and team fight's bots, and the wilds', fly as they did.) On a perch over the reach of the one after it, not a climber, and nobody shaking it: it keeps still there, out of its hands and its leaps
  const roost = B.roost[k] && W.arena === 'hunt' && !isBig(W), safe = threat && roost && !threat.kind.climber && !!s.contact && !!s.contact.star && PERCH.includes(s.contact.star.part) && !shaky(null, s.contact.star) && !threat.climb && s.pos.y > giantTop(threat);
  if (threat && threat !== help && !safe) { const h = threat, ax = s.pos.x - h.pos.x, az = s.pos.z - h.pos.z, al = Math.hypot(ax, az) || 1; // away from it, and up over its head
    P.mode = 'flee'; P.y = h.pos.y + h.h * h.low + B.perch[k] + 8; goal.set(s.pos.x + ax / al * 40, P.y, s.pos.z + az / al * 40); return P; }
  // a perch over its reach and off its way (roost): a rope to it, ridden in and held, and there still until the nape passes within a dive
  const pp = roost ? perchOf(s, g, F) : null;
  if (pp) { const st = pp.st; P.y = pp.y; P.perch = st;
    // the face toward its way (on the far side the perch's own trunk stands between the bot and the dive): a rope to it, from out in front of it
    const nx = pp.nx, nz = pp.nz; _p.set(nx ? (nx > 0 ? st.max.x : st.min.x) - nx * 0.2 : st.c.x, clamp(pp.y, st.min.y + 0.5, st.max.y - 0.5), nz ? (nz > 0 ? st.max.z : st.min.z) - nz * 0.2 : st.c.z);
    pp.at.copy(_p); goal.set(_p.x + nx * B.front, _p.y, _p.z + nz * B.front);
    _eye.copy(s.pos); _eye.y += EYE; const pd = _eye.distanceTo(_p), cn = s.contact && s.contact.star === st ? s.contact.n : null, high = s.pos.y > giantTop(g);
    // on it, high, on a face the nape is seen from (or not yet within a dive): it waits there
    const ox = n.x - s.pos.x, oz = n.z - s.pos.z, ol = Math.hypot(ox, oz) || 1, on = !!cn && high && (cn.x * nx + cn.z * nz > 0.5 || (cn.x * ox + cn.z * oz) / ol > -0.2 || ol > B.strike[k]);
    const roped = ropeAt(s.line, _p) || ropeAt(s.line2, _p);
    P.mode = on && !help ? 'wait' : 'go'; P.keep = !help && (on || roped || s.gas < B.low[k] + 1);
    if (!on && !roped && !help && pd > 4 && pd < GRAV.rope - 2) { _d.subVectors(_p, _eye).divideScalar(pd); const hit = rayEnv(_eye, _d); if (hit >= pd - 1.5 && hit <= pd + 0.5 && !(F.wantB && W.tick <= F.wantT)) { F.want.copy(_p); F.wantT = W.tick; F.wantB = false; P.reach = true; } } // (the point to tie to is the perch itself, seen: fire turns the look to it)
    return P; }
  // round to its back, over its head; and there (or anywhere high on a trunk while it faces this way) still
  P.y = top + B.perch[k]; goal.set(g.pos.x - fx * B.back, P.y, g.pos.z - fz * B.back);
  const high = s.pos.y > top + B.perch[k] - 6, onTrunk = !!s.contact && !onFooting(s) && !shaky(null, s.contact.star);
  P.mode = !help && onTrunk && high && (front > -B.behind[k] || dn > B.strike[k]) && dn < B.strike[k] + 30 ? 'wait' : 'go';
  P.keep = !help && (s.gas < B.low[k] + 1 || (high && Math.hypot(s.pos.x - goal.x, s.pos.z - goal.z) < 12)); // (low on gas, or there: ride the rope to its trunk and hold on)
  return P;
}
/* The perch for giant g: the trunk or bough whose side, over its reach, is nearest `side` m off its way ahead (from where it stands, `ahead` m along its body's heading), less what the flight there costs.
   The one it is on is kept a little (so it does not hop between two alike), and a choice is kept `repick` s. Returns F.perch: { st, g, y (the height to tie at) }, or null when no box in the room is over its reach */
const PERCH = ['trunk', 'bough'];
function perchOf(s, g, F) {
  const B = T, p = F.perch || (F.perch = { st: null, g: null, t: -1e9, y: 0, nx: 1, nz: 0, at: V3() });
  if (p.st && p.g === g && W.time < p.t + B.repick && PERCH.includes(p.st.part) && !p.st.felled && !shaky(null, p.st)) return p;
  const top = giantTop(g) + B.over, hx = dcos(g.yaw), hz = dsin(g.yaw); let best = null, bs = Infinity, by = 0;
  for (const st of W.stars) { if (!PERCH.includes(st.part) || st.felled || shaky(null, st)) continue;
    const y = st.part === 'bough' ? st.c.y : top; if (st.part === 'bough' ? y < top - B.over + 0.5 : st.max.y - 1 < top) continue; // (a bough is hung from where it is; a trunk at the height wanted)
    const ux = st.c.x - g.pos.x, uz = st.c.z - g.pos.z, along = clamp(ux * hx + uz * hz, 0, B.ahead), off = Math.hypot(ux - hx * along, uz - hz * along);
    const sc = Math.abs(off - B.side) + B.trip * Math.hypot(st.c.x - s.pos.x, st.c.z - s.pos.z) - (s.contact && s.contact.star === st ? B.stay : 0);
    if (sc < bs) { bs = sc; best = st; by = y; } }
  p.g = g; p.t = W.time; p.st = best; p.y = by; if (!best) return null;
  const qa = clamp((best.c.x - g.pos.x) * hx + (best.c.z - g.pos.z) * hz, 0, B.ahead), qx = g.pos.x + hx * qa - best.c.x, qz = g.pos.z + hz * qa - best.c.z; // (the face that looks at the nearest of its way)
  if (Math.abs(qx) >= Math.abs(qz)) { p.nx = qx >= 0 ? 1 : -1; p.nz = 0; } else { p.nx = 0; p.nz = qz >= 0 ? 1 : -1; } return p;
}
// a rope whose anchor is within `ropeOff` m of the point p
const ropeAt = (l, p) => !!l && !l.body && anchorOf(l).distanceTo(p) < T.ropeOff;
// still enough, or already flying at p, for a rope's pull to carry it there and not round it
const headed = (s, p) => { const sp = s.vel.length(); return sp < 8 || _v.subVectors(p, s.pos).dot(s.vel) > 0.8 * _v.length() * sp; };
// is s the nearest to giant g of its side's free pilots?
function nearestOf(s, g) { const d = Math.hypot(s.pos.x - g.pos.x, s.pos.z - g.pos.z); for (const o of W.soldiers) { if (o === s || o.army.side !== s.army.side || !isActive(o) || o.inHand || o.dormant) continue; if (Math.hypot(o.pos.x - g.pos.x, o.pos.z - g.pos.z) < d) return false; } return true; }
// a tree a giant is shaking or tearing down (or a bough of one): a rope in it slips, and whoever holds it falls. l: a rope (its anchor), or st: a box
function shaky(l, st = null) {
  for (const g of W.giants) { const a = g.act; if (g.down || !a || (a.kind !== 'shake' && a.kind !== 'fell')) continue; const b = a.st;
    if (st) { if (st === b || (st.part === 'bough' && st.min.x <= b.max.x + 0.5 && st.max.x >= b.min.x - 0.5 && st.min.z <= b.max.z + 0.5 && st.max.z >= b.min.z - 0.5)) return true; continue; }
    if (l && !l.body && l.at.x > b.min.x - 4 && l.at.x < b.max.x + 4 && l.at.z > b.min.z - 4 && l.at.z < b.max.z + 4) return true; }
  return false;
}
/* The dive: from over and behind it, a rope down onto its back, through the point where the hand is level with the nape and `cut` m behind it. The pull carries the body down past
   the back of its neck (a dive: the least speed cuts it), Grab held as late as brakes it to a speed that hurts nobody where the rope meets its back, and the swing goes across, level,
   through the gap between its shoulders and its head, timed to cross the nape's height mid-swing (strikeCut) */
// how far a fall at v m/s drops in t seconds while Grab brakes it (GRAV.pull) to c m/s and no slower
const braked = (v, c, t) => { const tb = (v - c) / GRAV.pull; return t <= tb ? v * t - 0.5 * GRAV.pull * t * t : v * tb - 0.5 * GRAV.pull * tb * tb + c * (t - tb); };
const strikeAt = (g, out, back = T.cut) => out.set(g.weak.c.x - g.face[0] * back, g.weak.c.y - (EYE - ARC.drop), g.weak.c.z - g.face[1] * back); // (where the body is as its hand passes)
function strikeRope(s, F, g) {
  if (!canLine(s)) return false; let i = -1; for (let n = 0; n < 2; n++) if (!F.keys[n] && !ropeOn(s, n ? 1 : -1) && W.time >= s.handT[n]) { i = n; break; }
  if (i < 0) { F.keys[0] = F.keys[1] = false; return false; } // (both hands busy: let go, and the next tick it goes)
  strikeAt(g, _p, T.ropeBack); _p.y += EYE; _eye.copy(s.pos); _eye.y += EYE; const far = Math.hypot(_p.x - _eye.x, _p.z - _eye.z) * T.sag; _p.x += g.face[0] * far; _p.z += g.face[1] * far; // (the flight sags under the rope: aimed that much nearer the giant)
  _d.subVectors(_p, _eye); const L0 = _d.length(); _d.divideScalar(L0);
  const hit = rayEnv(_eye, _d); if (hit < L0 + 0.5 || hit > Math.min(GRAV.rope, L0 + 8) || _d.y > -0.2) { F.strike.done = true; return false; } // (in the way, its back not there to tie to, or not a dive: given up)
  const c = s.ai.cmd; c.aim[0] = _d.x; c.aim[1] = _d.y; c.aim[2] = _d.z; F.firedNow = true; if (!onLook(F, _d)) return false; // (the look turns down onto its back first)
  F.keys[i] = true; F.at[i] = W.time; F.hand2 = i === 1; F.strike.rope = true; F.strike.hand = i; return true;
}
function strikeCut(s, g, k, F, dt) {
  const B = T, c = s.ai.cmd, n = g.weak.c, st = F.strike; if (s.arc || s.slashCd > 0) return;
  const gy = s.pos.y + EYE - ARC.drop, vy = s.vel.y, at = (ARC.wind + lookTicks(B.at)) * STEP; // (the hand's height, and when in the swing the blade is across the nape)
  if (gy < n.y - 0.6) { if (st.rope) st.done = true; return; } // under it: missed
  const ts = vy < -0.5 ? (gy - n.y) / -vy : Infinity;
  // the jets steer where it will be when the hand is level with the nape onto the point it is to pass there
  if (!s.contact && s.trim > 0 && ts > 0.1 && ts < 1.5) { strikeAt(g, _p); _rv.set(_p.x - s.pos.x - s.vel.x * ts, 0, _p.z - s.pos.z - s.vel.z * ts); const e = _rv.length();
    if (e > 0.3) { _rv.divideScalar(e); c.trim = true; c.aim[0] = _rv.x; c.aim[1] = 0; c.aim[2] = _rv.z; c.move[0] = 0; c.move[1] = Math.min(1, 2 * e / (ts * ts * GRAV.air)); } }
  // the blade is across the nape mid-swing: pressed the first tick the hand will be level with it then (falling, braked or not: the speed's change since the last tick goes on)
  const mid = (ARC.wind + lookTicks(B.at)) * STEP, ay = st.vy0 != null ? (vy - st.vy0) / dt : 0, hy = gy - (-vy > B.cross[k] ? braked(-vy, B.cross[k], mid) : -vy * mid - 0.5 * ay * mid * mid) - st.off * vy; st.vy0 = vy; // (a fall faster than `cross` is braked to it on the way: the long swing's half is long enough for the brake to matter)
  _m.set(n.x - s.pos.x - s.vel.x * mid, 0, n.z - s.pos.z - s.vel.z * mid); fromShoulder(s, _m); const hd = _m.length();
  // the blade has to reach the nape's near side, not its middle: the back of the neck is as deep as the giant's back, and a suit against that back has its middle a knife's length off
  const ux = Math.abs(_m.x) / (hd || 1), uz = Math.abs(_m.z) / (hd || 1), deep = Math.min(ux > 1e-6 ? g.weak.h.x / ux : Infinity, uz > 1e-6 ? g.weak.h.z / uz : Infinity);
  if (hd - deep > swordOf(W) - B.inside || hd < 0.8 || at < 0) return;
  if ((vy < -0.5 && hy <= n.y + B.high && hy > n.y - 0.6) || (Math.abs(gy - n.y) < 0.15 && Math.abs(vy) < 2)) { _m.divideScalar(hd); c.aim[0] = _m.x; c.aim[1] = 0; c.aim[2] = _m.z; c.trim = false; c.move[0] = c.move[1] = 0; c.fire = true; c.slash = false; c.guard = false; F.tap = 0; st.swung = true; }
}
// a rope from the free hand, the one not used last if both are; true if a key went down. The point picked is kept for wantFor while the look turns to it (the aim this tick is the look's)
function fire(s, F, goal, wantY, k, foe, brake) {
  if (!canLine(s) || F.firedNow) return false;
  let i = -1; for (let n = 0; n < 2; n++) { const j = F.hand2 ? n : 1 - n; if (!F.keys[j] && !ropeOn(s, j ? 1 : -1) && W.time >= s.handT[j]) { i = j; break; } }
  if (i < 0 || (s.line && s.line2)) return false;
  if (W.tick < F.tryT) return false;
  let kept = W.tick <= F.wantT && F.wantB === brake;
  if (kept) { _eye.copy(s.pos); _eye.y += EYE; _v.subVectors(F.want, _eye); const d = _v.length(); _v.divideScalar(d); const hit = rayEnv(_eye, _v); if (d < 2 || d > GRAV.rope || hit < d - 2.5 || hit > d + 0.5) kept = false; } // (out of reach now, or something in the way: a new one)
  if (!kept) { if (!pickRope(s, goal, wantY, k, foe, brake, _v)) { F.wantT = -1; F.tryT = W.tick + T.retry; return false; } F.want.copy(_at); F.wantB = brake; F.wantT = W.tick + Math.round(T.wantFor / STEP); }
  const c = s.ai.cmd; c.aim[0] = _v.x; c.aim[1] = _v.y; c.aim[2] = _v.z; F.firedNow = true; if (!onLook(F, _v)) return false; // (turning to it: the key waits)
  F.keys[i] = true; F.at[i] = W.time; F.hand2 = i === 1; F.wantT = -1; return true;
}
// where the one it fights will be when it gets there: what a rope's pull is to carry it past
function crossing(s, t) { const tau = Math.min(T.lookAhead, t.pos.distanceTo(s.pos) / Math.max(15, s.vel.length())); return _fp.copy(t.pos).addScaledVector(t.vel, tau); }
// the pass: where the two flights come closest, and when. The jets steer that point to a sword's reach off them, and the swing is pressed to meet it
function pass(s, t, k, F, dt) {
  const B = T, c = s.ai.cmd; _m.subVectors(t.pos, s.pos); _rv.subVectors(t.vel, s.vel); const vv = _rv.lengthSq(); if (vv < 1) return;
  const ts = -_m.dot(_rv) / vv; if (ts <= 0) { F.passT = W.time; return; } // they are going apart: the next pass is a new one
  if (ts > B.lookAhead) return;
  _m.addScaledVector(_rv, ts); const miss = _m.length(); // (from s to them, at the closest)
  if (F.commitT !== F.passT) { F.commitT = F.passT; F.go = rand() < B.commit[k]; F.dashGo = W.arena === 'duel' && rand() < B.dash[k]; }
  // a crossing the jets cannot bring in to `miss` in the time left: a dash onto it (forestThink presses it once the look has turned)
  if (F.dashGo && !s.arc && ts > B.dashFrom && miss - B.miss[k] > 0.5 * (s.trim > 0 ? GRAV.air : 0) * ts * ts + B.dashOver && dashable(s, F, B)) { F.dashGo = false; F.dashDir = (F.dashDir || V3()).copy(_m).multiplyScalar(1 - B.miss[k] / miss).normalize(); }
  if (!s.contact && s.trim > 0 && !F.firedNow && !s.arc && F.go && miss > B.miss[k] + 0.3) {
    _m.multiplyScalar(1 - B.miss[k] / miss); const need = _m.length() / Math.max(ts, 0.15); _m.normalize();
    c.trim = true; c.aim[0] = _m.x; c.aim[1] = _m.y; c.aim[2] = _m.z; c.move[0] = 0; c.move[1] = Math.min(1, need / (GRAV.air * dt));
  }
  const across = lookTicks(B.passAt[k]), at = (ARC.wind + across) * STEP;
  // its own swing winding up: the look follows where they will be when the blade is across them (the swing goes along the look of its release)
  if (s.arc && !s.arc.out && !F.firedNow) { const rem = (s.arc.t0 - W.tick + across) * STEP; _m.copy(t.pos).addScaledVector(_rv, rem).sub(s.pos); _m.y -= EYE - ARC.drop; if (vv < B.legsUnder * B.legsUnder) _m.addScaledVector(t.up, -B.legsAt); _m.normalize(); c.aim[0] = _m.x; c.aim[1] = _m.y; c.aim[2] = _m.z; return; }
  if (s.arc || s.slashCd > 0 || W.time < s.staggerT || W.tick < s.stunT || s.guard || F.firedNow || miss > swordOf(W) + 2 * R) return;
  if (F.slashT !== F.passT) { F.slashT = F.passT; F.off = rand(-1, 1) * B.early[k] * STEP; }
  if (Math.abs(ts - at - F.off) > dt) return;
  _m.copy(t.pos).addScaledVector(_rv, at).sub(s.pos); _m.y -= EYE - ARC.drop; if (vv < B.legsUnder * B.legsUnder) _m.addScaledVector(t.up, -B.legsAt); _m.normalize(); // where they will be against the hand, mid-swing (too slow a pass to decide: their legs, which freeze)
  // the edge leads the flight: the blade sweeps across the look the way it flies past them, so the two speeds add and the blade meets the body edge on
  c.aim[0] = _m.x; c.aim[1] = _m.y; c.aim[2] = _m.z; _v.copy(_rv).negate(); _v.addScaledVector(_m, -_v.dot(_m)); c.move[0] = c.move[1] = 0; sweepKeys(s, _m, _v); c.slash = true;
}
