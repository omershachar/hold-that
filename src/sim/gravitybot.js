// A bot in a room with gravity (the City, the Playground): it flies on the two ropes and fights with its two swords. Like every brain it only fills in the command a pilot sends (ai.soldierThink calls it);
// it reads the room and the one it fights, as a bot in a weightless room does, and nothing a pilot could not see.
//
// Flying: a rope on a wall ahead and above, toward where it is going; let go before the anchor, with the other hand already on the next one, so there is nearly always a rope in hand.
// A rope in hand is also the brake: Grab held with a rope out, when the flight is about to meet something, takes the speed down to one that hurts nobody (gravity.ropePull). With no rope to brake on, a Tuck press
// just before the ground or a wall is the roll. When the tank runs low it comes down, lands on the brake and stands until it is full again; in the duel it rides a rope in to a wall near the one it fights instead, and fills there (a perch fills three times as fast).
// Fighting: near the one it fights, it picks ropes whose pull carries it past them within a sword's reach, and the real swing's timing (ai.swingFight) cuts, guards and chains, the left hand's sword after the right's.
import { V3, GRAV, EYE, R, HY, STEP, ARC, clamp } from './constants.js';
import { W, rand } from './ctx.js';
import { swordFor, slowness } from './items.js';
import { dcos, dsin, dacos } from './dmath.js';
import { rayEnv, sweepEnv } from './physics.js';
import { isActive } from './combat.js';
import { canLine, ropeOn } from './line.js';
import { gridOf, near } from './grid.js';
import { swingFight, faceBody, swingLevel, sweepKeys, BOT_SWING } from './ai.js';
import { swingsLong, windTicks, lookTicks, chainOpen, fromShoulder } from './blade.js';
import { anchorOf } from './gravity.js';

/* Three numbers in a row are by level (ai.level, or the world's difficulty), easiest first, as BOT_SWING's.
   cruise: metres over the ground it flies at. above: metres over itself it ties a rope, at least. least, most: metres from the eye a rope may go. release: metres from the anchor it lets go (and misjudge: by up to this much).
   lead: metres before letting go that the other hand goes out to the next anchor. hold: seconds a rope is held at most. top: m/s past which it fires no rope to go faster.
   brake: metres past GRAV.landFrom that it holds Grab on a rope before meeting something; late: the chance a brake is a moment late (lateFor seconds). tuck: ticks after a hard contact it presses Tuck (the late roll).
   low: seconds of gas at which it comes down to refill; full: what it waits for. engage: metres inside which the one it fights is where it goes. pass: metres off the one it fights it wants a rope's pull to carry it.
   walk: metres inside which, on footing with them no more than lowFoe metres off the ground, it walks at them; jump: inside this it jumps at them, jumpUp metres up a metre away. aside: metres a wall must be off the way it flies.
   most speed: fast, m/s past which it lets go of what pulls it on and ties a rope behind to brake; slow, what it brakes down to.
   The pass: lookAhead, seconds ahead it plans the crossing for; miss: metres off them it steers the crossing to, on the jets; passAt: how far across its arc (a share of ARC.angle, timed on the release's curve by blade.lookTicks) the blade is at the crossing it presses for, in a pass at a pilot (later is the better bot's: its blade is out first); early: ticks its timing is off by, at most;
   pick: the boxes looked along for a rope, at most; retry: ticks it waits after finding none; sense: ticks between looks along its flight for what it will meet.
   legsUnder: m/s of closing under which a pass is too slow to freeze the whole suit and goes for the legs, legsAt metres under their middle, since only the legs freeze short of deciding.
   commit: the chance it steers the jets onto the crossing at all; feint: the chance, once a pass, that it lets go late and ties on elsewhere.
   The look: turn, degrees a second it turns at most, as a pilot's does; a rope goes out only where it looks, so a key is pressed once the look is on the rope's point. wantFor: seconds a point it turns to is kept
   The duel's refill (upRefill 1): under `upLow` s of gas (more than `low`: the ride in burns some), it does not come down to the ground (GRAV.refill) but ties a rope toward the one it fights, `upOver` m over them, rides it in to the wall and holds on there (a perch: GRAV.perch, three times as fast),
   and leaves at `full` as on the ground; within `jetIn` m past GRAV.near of the anchor (where a rope only holds) the jets push it in to the wall. Under `dry` s of gas it is too low to ride a rope in, and comes down as before; on the ground it stands and fills until it has `rideOff` s, enough to reach a perch
   The moves of a skilled pilot, in the duel (not the team battles). The reel (gravity.ropePull): `reel`, the chance a look uses it; W on a rope that pulls toward the one it fights (within `reelCone`, a cosine) when they are more than `reelFar` m off;
   S on one whose straight pull passes them wider than the sword, when they are about as far from its anchor as it is (within `round` m) and its swing round the anchor carries it their way: the rope holds its length and it swings onto them.
   Neither under `reelGas` s of gas. The dash (gravity.rollPress: Tuck with a move key in the air): `dash`, the chance a pass that the jets cannot bring within `miss` (more off than half GRAV.air by the time squared, and `dashOver` m) is dashed onto,
   from `dashFrom` s before the crossing; `dodge`, the chance a swing of theirs that comes at it, answered with neither a cut nor a guard, is dashed out of (off the plane its blade sweeps) while it still draws back. Never under `dashKeep` s of gas, nor with ground or a wall
   within `dashSafe` s (the press locks the landing's roll for GRAV.rollLock ticks). The swing's shape (blade.startArc): `shape`, the chance a cut is pressed with the keys whose shape fits how it comes in: more than `chopOver` m over them at the
   middle of the swing the chop (forward), as far under them the rising cut (back), else level, the way it flies past them; squared only when its sweep already went that way by `shapeWith` of the keys (shapeKeys).
   The chain: `chain`, the chance that after a swing that landed it presses the next within ARC.grace, if they are still within the sword's reach `chainLead` s on (ai.swingFight's own follow-up rolls first) */
export const BOT_GRAVITY = { pick: 8, retry: 6, sense: 3, cruise: [20, 24, 26], above: 6, least: 14, most: GRAV.rope - 3, release: [10, 15, 16], misjudge: [4, 1.5, 0.5], lead: 4, hold: 1.8, top: [32, 30, 30],
  brake: [2, 3, 4], late: [0.15, 0.05, 0], lateFor: 0.25, tuck: [6, 3, 1], low: [2, 3, 3.5], full: [7, 8.5, 9], engage: 40, pass: 1.5, walk: 24, jump: 9, jumpUp: 0.25, lowFoe: 4, aside: 3,
  fast: [46, 42, 40], slow: [34, 32, 30], lookAhead: 2, miss: [1.8, 0.9, 0.6], passAt: [0.45, 0.6, 0.85], early: [5, 2, 1], commit: [0.5, 0.9, 1], feint: [0.1, 0.1, 0.1], wide: 6,
  legsUnder: 25, legsAt: 0.5, keepUnder: 2, keepFor: [0.6, 1, 1.2], safe: [34, 33, 32], react: 0.2, free: [32, 31, 30], lame: 12,
  turn: [400, 500, 600], wantFor: 0.6, upRefill: [1, 1, 1], upLow: 5, upOver: 4, dry: 0.5, rideOff: 2.5, jetIn: 1.5,
  reel: [0.15, 0.3, 1], reelFar: 22, reelCone: 0.8, round: 6, reelGas: 3, dash: [0, 0.2, 1], dodge: [0, 0.5, 0.5], dashOver: 1, dashFrom: 0.3, dashKeep: 2.5, dashSafe: 1, shape: [0, 0.6, 1], chopOver: 1.5, shapeWith: 0.3, chain: [0, 0.5, 1], chainLead: 0.1 };

/* Each side's bots may have numbers of their own: world.botTune[side] = { cruise: 30, early: [6, 3, 1], ... }, any of BOT_GRAVITY's, a number for every level or one a level. tuneOf(s) is the table a bot reads:
   BOT_GRAVITY itself when its side has none, else BOT_GRAVITY with its side's numbers over it (a table a side, filled afresh each look, so a number turned in either is read at once) */
const _tabs = [{}, {}], _rows = [{}, {}];
export function tuneOf(s, w = W) {
  const o = w.botTune && w.botTune[s.army.side]; if (!o) return BOT_GRAVITY;
  const i = s.army.side ? 1 : 0, t = Object.assign(_tabs[i], BOT_GRAVITY);
  for (const key in o) { const v = o[key], d = BOT_GRAVITY[key]; if (typeof v === 'number' && Array.isArray(d)) { const r = _rows[i][key] || (_rows[i][key] = []); r.length = d.length; r.fill(v); t[key] = r; } else if (v != null) t[key] = v; }
  return t;
}
let T = BOT_GRAVITY; // the table of the bot thinking now (gravityThink sets it)

const _aim = [0, 0, 0], _at = V3(), _fp = V3(), _m = V3(), _rv = V3(), _eye = V3(), _p = V3(), _d = V3(), _u = V3(), _g = V3(), _v = V3();
// the ground under a body: the room's floor, not a roof
const floorY = (p = null) => (p && W.groundAt ? W.groundAt(p.x, p.z) : -HY) + R;
const onFooting = s => !!s.contact && s.contact.n.y >= GRAV.footing;
// on a perch's star (GRAV.perchOn), held or not yet: one still sliding along a wall it has just reached is there, though it fills nothing until it holds on or stops (gravity.perched)
const onPerch = s => !!s.contact && s.contact.kind === 'star' && !!s.contact.star && GRAV.perchOn.includes(s.contact.star.part);

function foeOf(s) { let best = null, bd = Infinity; for (const e of W.soldiers) { if (e.army.side === s.army.side || e.dormant || !isActive(e)) continue; const d = e.pos.distanceToSquared(s.pos); if (d < bd) { bd = d; best = e; } } return best; }

// the best place for a rope, as a direction from the eye into `out`, or null. A point on the face of a wall that the eye can see, toward `goal`, about `wantY` high.
// fight: the pull is to carry the body past `foe`. brake: any rope at all, the one that pulls most against the flight first.
// Every box is scored by arithmetic alone, the best `pick` of them are kept, and only those are looked along (a ray each), best first: the cost of a look does not grow with the room
const _cand = [], _cs = [], _ci = [], _near = [], NO_ROPE = ['ground', 'bed']; for (let i = 0; i < 16; i++) { _cand.push(V3()); _cs.push(0); }
function pickRope(s, goal, wantY, k, foe, brake, out) {
  const B = T, K = B.pick; _eye.copy(s.pos); _eye.y += EYE; _u.subVectors(goal, s.pos); _u.y = 0; const gl = _u.length(); if (gl > 1e-6) _u.divideScalar(gl);
  const sp = s.vel.length(); let n = 0; const lo = brake ? 6 : B.least;
  // (the boxes of the grid's square round the eye, in the order of the stars, so a tie keeps the same one: grid.js. Anything that stands up is a place for a rope: not the ground)
  const list = near(gridOf(W), _eye.x - B.most - 0.01, _eye.z - B.most - 0.01, _eye.x + B.most + 0.01, _eye.z + B.most + 0.01, _near);
  for (let j = 0; j < list.length; j++) { const st = W.stars[list[j]]; if (!st.part || NO_ROPE.includes(st.part)) continue;
    if (Math.abs(st.c.x - _eye.x) - st.h.x > B.most || Math.abs(st.c.z - _eye.z) - st.h.z > B.most) continue; // too far to be had: no more arithmetic
    const y = clamp(wantY, st.min.y + 0.5, st.max.y - 0.5);
    _p.set(clamp(_eye.x, st.min.x, st.max.x), y, clamp(_eye.z, st.min.z, st.max.z)); const fx = _p.x, fz = _p.z; _p.x += (st.c.x - _p.x) * 0.2; _p.z += (st.c.z - _p.z) * 0.2; // a little in from the face, so the look meets the face
    _d.subVectors(_p, _eye); let d = _d.length();
    // a face as wide as a house out of reach at the height wanted: as high on it as a rope reaches
    if (d > B.most && Math.min(st.h.x, st.h.z) * 2 >= B.wide && _d.y > 0) { const hz = Math.hypot(_d.x, _d.z); if (hz < B.most) { _p.y = Math.max(st.min.y + 0.5, _eye.y + Math.sqrt(B.most * B.most - hz * hz) * 0.98); _d.subVectors(_p, _eye); d = _d.length(); } }
    if (d < lo || d > B.most) continue; _d.divideScalar(d);
    const inset = Math.hypot(_p.x - fx, _p.z - fz);
    let score;
    if (brake) score = sp > 1 ? _d.dot(s.vel) / sp : 0;
    else {
      const h = Math.hypot(_d.x, _d.z); if (h < 1e-3) continue; const f = (_d.x * _u.x + _d.z * _u.z) / h; if (gl > 4 && f < 0.25) continue;
      score = -20 * f + 0.3 * Math.abs(d - 30) + 0.5 * Math.abs(_p.y - wantY);
      // what it is on is not in the way: a body flies on past the anchor when it lets go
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

// a tick of such a bot's mind
export function gravityThink(s, dt) {
  const c = s.ai.cmd, a = s.ai, B = (T = tuneOf(s)), k = swingLevel(s), F = a.f || (a.f = { keys: [false, false], at: [0, 0], brk: [false, false], tuckT: -1e9, rel: 0, lateT: -1, passT: 0, feintT: -1, slashT: -1, tryT: 0, meets: Infinity, senseT: -1e9, gN: 0, goal: V3(), look: [s.aim.x, s.aim.y, s.aim.z], want: V3(), wantT: -1, wantB: false });
  F.turn = B.turn[k] * dt * Math.PI / 180; F.cosTurn = dcos(F.turn); F.look[0] = s.aim.x; F.look[1] = s.aim.y; F.look[2] = s.aim.z; // (how far the look may turn this tick, from where the body looks now: a body put back in play looks where the rules put it)
  a.keysOut = false; c.move[0] = c.move[1] = 0; c.grab = false; c.tuck = false; c.push = null; c.trim = false; c.autoCatch = false; c.guard = false; c.fire = false;
  a.think -= dt; if (a.think <= 0 || !a.target || !isActive(a.target)) { a.think = 0.28 + rand(0.14); a.target = foeOf(s); faceBody(s); F.rel = B.release[k] + rand(-1, 1) * B.misjudge[k]; if (a.target && W.arena === 'duel') F.reelGo = rand() < B.reel[k]; }
  const t = a.target, sp = s.vel.length(), stunned = W.tick < s.stunT;
  // a key whose rope has gone, or never caught, comes up
  for (let i = 0; i < 2; i++) if (F.keys[i] && !ropeOn(s, i ? 1 : -1) && W.time - F.at[i] > 2 * dt) F.keys[i] = false;
  const ropes = (s.line ? 1 : 0) + (s.line2 ? 1 : 0), fly = !s.contact;
  // where it is going: the one it fights, where they will be, or a point toward them
  if (t) _g.copy(t.pos).addScaledVector(t.vel, 0.4); else _g.set(0, floorY(s.pos) + B.cruise[k], 0);
  const dist = t ? t.pos.distanceTo(s.pos) : Infinity, close = dist < B.engage;
  // the duel, low on gas: up to a perch near the one it fights (upRefill), not down to the ground, unless it is too low to ride a rope in
  const perchy = !!t && W.arena === 'duel' && !!B.upRefill[k], lowAt = perchy ? B.upLow : B.low[k]; // (lowAt: under it, a near foe does not call it off its footing: it would only go straight back up)
  const up = perchy && s.gas > B.dry && (s.gas < B.upLow || (F.up && s.gas < B.full[k])), landing = !up && (s.gas < B.low[k] || (F.down && s.gas < B.full[k]));
  F.down = landing && !onFooting(s); F.up = up && fly;
  // where it looks when nothing below wants the look: the one it fights, near. A cut then starts from a look already on it
  if (t && dist < B.engage) { _m.copy(t.pos); _m.x -= s.pos.x; _m.y -= s.pos.y + EYE; _m.z -= s.pos.z; if (s.arc && !s.arc.out) fromShoulder(s, _m); const l = _m.length(); if (l > 1e-3) { c.aim[0] = _m.x / l; c.aim[1] = _m.y / l; c.aim[2] = _m.z / l; } }
  a.goal = F.goal.copy(_g); // (its own: a brain keeps nothing in a vector another bot writes)
  // what the flight is about to meet, along it, and the ground under it
  if (W.tick - F.senseT >= B.sense) { F.senseT = W.tick; F.meets = sp > 1e-3 ? sweepEnv(s.pos, _d.copy(s.vel).divideScalar(sp), R) : Infinity; } else F.meets -= sp * dt; // between looks, what it flew is taken off
  const meets = F.meets;
  const h = Math.max(0, s.pos.y - floorY(s.pos)), vy = s.vel.y, vg = Math.sqrt(vy * vy + 2 * W.gravity * h), tg = (vy + vg) / W.gravity; // the speed it would meet the ground at, and when, with nothing in hand
  if (!stunned && fly) {
    // the brake: Grab with a rope out, when what is ahead is near and this is too fast for it. A weaker bot is sometimes late
    if (ropes && sp > GRAV.hurt - 3 && meets < GRAV.landFrom + B.brake[k]) { if (F.lateT < 0) F.lateT = W.time + (rand() < B.late[k] ? B.lateFor : 0); if (W.time >= F.lateT) c.grab = true; } else F.lateT = -1;
    // too fast: let go of what pulls it on, and a rope behind it brakes it (it holds, and the flight away from it stops)
    // too fast for what is ahead: past `safe` m/s a landing's brake (Grab within GRAV.landFrom) cannot take the speed off in time, so further out it brakes on a rope behind, down to `safe`, before it gets there (`react`: seconds it may be late)
    const inbound = sp > B.safe[k] && meets < (sp * sp - B.safe[k] * B.safe[k]) / (2 * GRAV.pull) + GRAV.landFrom + sp * B.react;
    const over = sp > B.fast[k] || inbound; if (sp < B.slow[k]) F.brk[0] = F.brk[1] = false;
    if (over && !c.grab) c.grab = ropes > 0; // and Grab on a rope winds nobody past what it could stop
    const braking = c.grab && !over;
    // letting go: near the anchor, or it is behind, or held long enough, or coming down to land. Not while it brakes
    // the last rope in hand is not let go of past `free` m/s (a roll saves nobody much faster; `lame` m/s less with frozen legs, which cannot roll), nor while the flight would meet the ground or a wall too fast to land: kept, it is the brake (a weaker bot looks less far ahead)
    const hold1 = ropes === 1 && ((s.fr.legs && sp > B.free[k] - B.lame) || (vg > GRAV.hurtLegs - B.keepUnder && tg < B.keepFor[k]) || (sp > GRAV.hurtLegs - B.keepUnder && meets < sp * B.keepFor[k]));
    if (!braking) for (let n = 0; n < 2; n++) { const l = n ? s.line2 : s.line; if (!l) continue; const i = l.side < 0 ? 0 : 1, at = anchorOf(l); _v.subVectors(at, s.pos); const r = _v.length();
      if (F.brk[i]) { if (!over && (sp < B.slow[k] || l.t > 0.6)) F.keys[i] = false; continue; }
      if (up && ropes === 2 && r > anchorOf(n ? s.line : s.line2).distanceTo(s.pos)) { F.keys[i] = false; continue; } // (going up to a perch: the nearer rope is the one ridden in; the other would only pull against it)
      if (up && l.t < 4) continue; // (riding it in to the wall, to hold on there)
      if (r < F.rel || (sp > 4 && _v.dot(s.vel) < 0.1 * r * sp && l.t > 0.3) || l.t > B.hold || (landing && vy < 0 && meets > GRAV.landFrom + 4 && vg < GRAV.hurt - 2) || (over && _v.dot(s.vel) > 0)) { F.keys[i] = hold1 && !(over && F.brk[1 - i]); if (F.keys[i]) c.grab = true; } } // (kept, it is ridden in to a landing on the brake)
    // trouble with nothing in hand: a rope out for the brake, or else the roll
    const danger = (vg > GRAV.hurt - 1 && tg < 1.2) || (sp > GRAV.hurt && meets / sp < 0.7);
    let fired = false;
    const brake = (danger && !ropes) || (over && !F.brk[0] && !F.brk[1]);
    if (brake) { fired = fire(s, F, _g, s.pos.y + 5, k, null, true); if (fired && over) F.brk[F.hand2 ? 1 : 0] = true; }
    // a feint: close in, it lets go and ties on again where they will not expect
    if (t && dist < 18 && F.feintT !== F.passT) { F.feintT = F.passT; if (rand() < B.feint[k]) { F.keys[0] = F.keys[1] = false; } }
    // the next rope: none in hand, or the one in hand is nearly done
    if (!fired && !braking && !landing && s.gas > 0.3) {
      const l1 = s.line || s.line2, due = ropes === 0 || (!up && ropes === 1 && anchorOf(l1).distanceTo(s.pos) < F.rel + B.lead);
      if (due && !over && (sp < B.top[k] || ropes === 0)) { const y = up ? Math.max(t.pos.y + B.upOver, floorY(s.pos) + 8) : t && close ? Math.max(t.pos.y + 4, floorY(s.pos) + 8) : Math.max(s.pos.y + B.above, floorY(s.pos) + B.cruise[k] + 8); fire(s, F, _g, y, k, t && close && !up ? crossing(s, t) : null, false); }
    }
  } else if (!stunned) {
    // on something: stand (or hold on) until the tank is full enough, walk at them if they are here too, else go
    if (!onFooting(s)) c.grab = true; // a wall: hold on to it
    // they are low and near: it goes on foot, and jumps at them from a few metres, which costs no gas
    const both = t && onFooting(s) && t.pos.y - floorY(t.pos) < B.lowFoe && dist < B.walk, lowDown = perchy && onFooting(s) && !onPerch(s) && s.gas >= B.rideOff && s.gas < B.full[k];
    if (both) { c.move[1] = 1; if (dist < B.jump && s.pushCd <= 0 && !s.fr.legs) { _m.subVectors(crossing(s, t), s.pos); _m.y = Math.max(_m.y, 0) + dist * B.jumpUp; _m.normalize(); c.push = { dir: [_m.x, _m.y, _m.z], body: false, power: clamp(dist / B.jump, 0.2, 1), kick: false }; } }
    // (the duel: on the ground short of a full tank, and with enough to ride a rope in, it goes up to a perch to fill, not stands here)
    else if (s.gas >= B.full[k] || (t && close && s.gas > lowAt + 1) || (lowDown && (F.up = true))) { const y = lowDown ? Math.max(t.pos.y + B.upOver, floorY(s.pos) + 8) : t && close ? Math.max(t.pos.y + 6, s.pos.y + 6) : Math.max(s.pos.y + 12, floorY(s.pos) + B.cruise[k] + 8); fire(s, F, _g, y, k, t && close && !lowDown ? crossing(s, t) : null, false);
      // ready to go and both hands still on ropes it rode in on: let go, and the next tick a rope goes out. No rope to be had from here (a face that hides every other): it pushes off, out and up
      if (s.line && s.line2) F.keys[0] = F.keys[1] = false; else if (F.tryT > W.tick && s.pushCd <= 0 && !s.fr.legs) { const n = s.contact.n; _m.set(n.x, 0, n.z); if (_m.lengthSq() < 0.01) _m.set(_g.x - s.pos.x, 0, _g.z - s.pos.z); _m.normalize(); _m.y = 1; _m.normalize(); c.push = { dir: [_m.x, _m.y, _m.z], body: false, power: 1, kick: false }; } }
  }
  c.line = F.keys[0] && F.keys[1] ? 2 : F.keys[1] ? 1 : F.keys[0] ? -1 : 0;
  if (t && !stunned && dist < B.engage) pass(s, t, k, F, dt);
  // going up to a perch, within GRAV.near of the rope's anchor, where a rope only holds: the jets push it in to the wall to hold on, or it would swing round it on the rope
  if (up && fly && !stunned && s.trim > 0 && !F.firedNow) { const l = s.line && s.line2 ? (anchorOf(s.line).distanceToSquared(s.pos) < anchorOf(s.line2).distanceToSquared(s.pos) ? s.line : s.line2) : s.line || s.line2;
    if (l) { _m.subVectors(anchorOf(l), s.pos); _m.y = 0; const r = _m.length(); if (r > 0.1 && anchorOf(l).distanceTo(s.pos) < GRAV.near + B.jetIn) { _m.divideScalar(r); c.aim[0] = _m.x; c.aim[1] = 0; c.aim[2] = _m.z; c.trim = true; c.move[0] = 0; c.move[1] = 1; c.grab = true; } } }
  // the fight: the real swing's timing, guard and chain
  _aim[0] = c.aim[0]; _aim[1] = c.aim[1]; _aim[2] = c.aim[2]; swingFight(s);
  // a swing that landed: on a roll of its own (`chain`), the next of the chain goes within ARC.grace if they are still in reach (with no keys it comes back the way that one went)
  if (t && !stunned && W.arena === 'duel' && chainOpen(s) && (!s.arcEnd.a.long || s.arcEnd.a.spent)) { const t0 = s.arcEnd.a.t0; if (F.chainT0 !== t0) { F.chainT0 = t0; F.chainGo = rand() < B.chain[k]; }
    if (F.chainGo && !c.slash && !c.guard) { _m.copy(t.pos).addScaledVector(t.vel, B.chainLead).addScaledVector(s.vel, -B.chainLead); _m.x -= s.pos.x; _m.y -= s.pos.y + EYE - ARC.drop; _m.z -= s.pos.z; fromShoulder(s, _m); const d = _m.length();
      if (d > 1e-3 && d < swordFor(W, s) + R) { F.chainGo = false; _m.divideScalar(d); c.aim[0] = _m.x; c.aim[1] = _m.y; c.aim[2] = _m.z; c.move[0] = c.move[1] = 0; c.slash = true; } } }
  if (F.firedNow) { F.firedNow = false; c.slash = false; c.aim[0] = _aim[0]; c.aim[1] = _aim[1]; c.aim[2] = _aim[2]; } // one look a tick: a rope going out has it, and the cut waits
  if (t && !stunned && W.arena === 'duel') { if (c.slash && fly && !s.arc && !t.arc && !chainOpen(s) && rand() < B.shape[k]) shapeKeys(s, t, k, c); }
  // the move keys on a rope with Grab up are also the reel (gravity.ropePull). W or S past GRAV.reelDead that the bot does not mean (a sweep's way, the jets) is cut to it, the way kept: a sweep picks the same side, and jets on a rope fire at that share.
  // What it means (reelOf): with the keys free, W or S pressed; with the jets on W, as they are.
  const want = t && fly && !stunned && !c.grab && !up && !landing && F.reelGo ? reelOf(s, t, B) : 0;
  if ((s.line || s.line2) && !c.grab) { const free = !c.trim && !c.slash && Math.hypot(c.move[0], c.move[1]) < 0.05;
    if (want && free) c.move[1] = want; else if (!(want > 0 && c.move[1] > 0)) { const my = Math.abs(c.move[1]); if (my > GRAV.reelDead) { const k = GRAV.reelDead / my; c.move[0] *= k; c.move[1] *= k; } } }
  turnLook(F, c.aim);
}
// the reel it means on the rope in hand: W (1) toward them from far off; S (-1) to swing round the anchor onto them when the straight pull would pass them wide; else 0
function reelOf(s, t, B) { if (s.gas < B.reelGas) return 0; const l = s.line && s.line2 ? (anchorOf(s.line).distanceToSquared(s.pos) < anchorOf(s.line2).distanceToSquared(s.pos) ? s.line : s.line2) : s.line || s.line2; if (!l) return 0;
  const at = anchorOf(l); _v.subVectors(at, s.pos); const r = _v.length(); if (r < GRAV.near + 1) return 0; _v.divideScalar(r); _p.subVectors(t.pos, s.pos); const d = _p.length(), along = _p.dot(_v);
  if (d > B.reelFar && along > B.reelCone * d) return 1;
  const wide = _p.addScaledVector(_v, -along).length(); if (wide < swordFor(W, s) || Math.abs(t.pos.distanceTo(at) - r) > B.round) return 0;
  _u.copy(s.vel).addScaledVector(_v, -s.vel.dot(_v)); return _u.dot(_p) > 0 && _u.lengthSq() > 25 ? -1 : 0; } // (moving round toward them at 5 m/s or more: the swing gets there)
// the keys for a cut shaped to how it comes in, at the middle of the swing (blade.startArc reads them): over them by `chopOver` m the chop (W), under them the rising cut (S), else a level slash. The sweep it had (sweepKeys:
// the edge leads its flight past them, so the two speeds add) is only squared to the shape whose way it already went, by `shapeWith` of the keys at least: a chop across its flight would add nothing. Drifting together, the shape alone
function shapeKeys(s, t, k, c) { const at = (windTicks(s) + lookTicks(T.passAt[k], swingsLong(s)) * slowness(W, s)) * STEP, dy = s.pos.y + s.vel.y * at - t.pos.y - t.vel.y * at, still = _v.subVectors(t.vel, s.vel).lengthSq() < BOT_SWING.drift * BOT_SWING.drift, x = c.move[0], y = c.move[1];
  if (dy > T.chopOver) { if (still || y > T.shapeWith) { c.move[0] = 0; c.move[1] = 1; } } else if (dy < -T.chopOver) { if (still || y < -T.shapeWith) { c.move[0] = 0; c.move[1] = -1; } }
  else if (Math.abs(y) < Math.abs(x)) { c.move[0] = x < 0 ? -1 : 1; c.move[1] = 0; } }
/* The look turns at a pilot's rate: everything above wrote the look it wants into the command's aim, and what goes out is the last tick's look turned toward it by F.turn at most.
   So a rope (which goes where the look is) is never fired behind its back the tick after it looked ahead: fire presses the key only once the look is on the point (onLook) */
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
  if (F.commitT !== F.passT) { F.commitT = F.passT; F.go = rand() < B.commit[k]; }
  if (!s.contact && s.trim > 0 && !F.firedNow && !s.arc && F.go && miss > B.miss[k] + 0.3) {
    _m.multiplyScalar(1 - B.miss[k] / miss); const need = _m.length() / Math.max(ts, 0.15); _m.normalize();
    c.trim = true; c.aim[0] = _m.x; c.aim[1] = _m.y; c.aim[2] = _m.z; c.move[0] = 0; c.move[1] = Math.min(1, need / (GRAV.air * dt));
  }
  const across = lookTicks(B.passAt[k], swingsLong(s)), at = (windTicks(s) + across) * STEP;
  // its own swing winding up: the look follows where they will be when the blade is across them (the swing goes along the look of its release)
  if (s.arc && !s.arc.out && !F.firedNow) { const rem = (s.arc.t0 - W.tick + across) * STEP; _m.copy(t.pos).addScaledVector(_rv, rem).sub(s.pos); _m.y -= EYE - ARC.drop; if (vv < B.legsUnder * B.legsUnder) _m.addScaledVector(t.up, -B.legsAt); _m.normalize(); c.aim[0] = _m.x; c.aim[1] = _m.y; c.aim[2] = _m.z; return; }
  if (s.arc || s.slashCd > 0 || W.time < s.staggerT || W.tick < s.stunT || s.guard || F.firedNow || miss > swordFor(W, s) + 2 * R) return;
  if (F.slashT !== F.passT) { F.slashT = F.passT; F.off = rand(-1, 1) * B.early[k] * STEP; }
  if (Math.abs(ts - at - F.off) > dt) return;
  _m.copy(t.pos).addScaledVector(_rv, at).sub(s.pos); _m.y -= EYE - ARC.drop; if (vv < B.legsUnder * B.legsUnder) _m.addScaledVector(t.up, -B.legsAt); _m.normalize(); // where they will be against the hand, mid-swing (too slow a pass to decide: their legs, which freeze)
  // the edge leads the flight: the blade sweeps across the look the way it flies past them, so the two speeds add and the blade meets the body edge on
  c.aim[0] = _m.x; c.aim[1] = _m.y; c.aim[2] = _m.z; _v.copy(_rv).negate(); _v.addScaledVector(_m, -_v.dot(_m)); c.move[0] = c.move[1] = 0; sweepKeys(s, _m, _v); c.slash = true;
}
