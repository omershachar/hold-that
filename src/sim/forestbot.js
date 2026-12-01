// A bot in a room with gravity (the forest): it flies on the two ropes and fights with its two swords. Like every brain it only fills in the command a pilot sends (ai.soldierThink calls it);
// it reads the room and the one it fights, as a bot in a weightless room does, and nothing a pilot could not see.
//
// Flying: a rope on a trunk ahead and above, toward where it is going; let go before the anchor, with the other hand already on the next one, so there is nearly always a rope in hand.
// A rope in hand is also the brake: Grab held with a rope out, when the flight is about to meet something, takes the speed down to one that hurts nobody (gravity.ropePull). With no rope to brake on, a Tuck press
// just before the ground or a trunk is the roll. When the tank runs low it comes down, lands on the brake and stands until it is full again.
// Fighting: near the one it fights, it picks ropes whose pull carries it past them within a sword's reach, and the real swing's timing (ai.swingFight) cuts, guards and chains, the left hand's sword after the right's.
import { V3, GRAV, LINE, EYE, R, HY, STEP, TRIM, ARC, STYLES, swordOf, clamp } from './constants.js';
import { W, rand } from './ctx.js';
import { rayEnv, sweepEnv } from './physics.js';
import { isActive } from './combat.js';
import { canLine, ropeOn } from './line.js';
import { gridOf, near } from './grid.js';
import { swingFight, faceBody, swingLevel } from './ai.js';

/* Three numbers in a row are by level (ai.level, or the world's difficulty), easiest first, as BOT_SWING's.
   cruise: metres over the ground it flies at. above: metres over itself it ties a rope, at least. least, most: metres from the eye a rope may go. release: metres from the anchor it lets go (and misjudge: by up to this much).
   lead: metres before letting go that the other hand goes out to the next anchor. hold: seconds a rope is held at most. top: m/s past which it fires no rope to go faster.
   brake: metres past GRAV.landFrom that it holds Grab on a rope before meeting something; late: the chance a brake is a moment late (lateFor seconds). tuck: ticks before a contact it presses Tuck, with no rope to brake on.
   low: seconds of gas at which it comes down to refill; full: what it waits for. engage: metres inside which the one it fights is where it goes. pass: metres off the one it fights it wants a rope's pull to carry it.
   walk: metres inside which, on footing with them no more than lowFoe metres off the ground, it walks at them; jump: inside this it jumps at them, jumpUp metres up a metre away. aside: metres a trunk must be off the way it flies.
   most speed: fast, m/s past which it lets go of what pulls it on and ties a rope behind to brake; slow, what it brakes down to.
   The pass: lookAhead, seconds ahead it plans the crossing for; miss: metres off them it steers the crossing to, on the jets; at: the share of its swing's time before the crossing that it presses; early: ticks its timing is off by, at most;
   pick: the boxes looked along for a rope, at most; retry: ticks it waits after finding none; sense: ticks between looks along its flight for what it will meet.
   commit: the chance it steers the jets onto the crossing at all; feint: the chance, once a pass, that it lets go late and ties on elsewhere */
export const BOT_FOREST = { pick: 8, retry: 6, sense: 3, cruise: [20, 24, 26], above: 6, least: 14, most: LINE.range - 3, release: [10, 15, 16], misjudge: [4, 1.5, 0.5], lead: 4, hold: 1.8, top: [32, 30, 30],
  brake: [-2, 2, 3], late: [0.4, 0.1, 0], lateFor: 0.25, tuck: [10, 6, 5], low: [1.2, 1.8, 2], full: [4, 5, 5.5], engage: 40, pass: 1.5, walk: 24, jump: 9, jumpUp: 0.25, lowFoe: 4, aside: 3,
  fast: [46, 42, 40], slow: [34, 32, 30], lookAhead: 2, miss: 1.8, at: 0.45, early: [5, 2, 1], commit: [0.5, 0.9, 1], feint: [0, 0, 0.1], wide: 6 };

const _aim = [0, 0, 0], _fp = V3(), _m = V3(), _rv = V3(), _eye = V3(), _p = V3(), _d = V3(), _u = V3(), _g = V3(), _best = V3(), _v = V3();
// the ground under a body: the room's floor, or in the wilds the top of the ground's blocks there (wilds.js; not a roof)
const floorY = (p = null) => (p && W.groundAt ? W.groundAt(p.x, p.z) : -HY) + R;
const anchorOf = l => l.wraps && l.wraps.length ? l.wraps[l.wraps.length - 1].at : l.body ? l.body.pos : l.at;
const onFooting = s => !!s.contact && s.contact.n.y >= GRAV.footing;

function foeOf(s) { let best = null, bd = Infinity; for (const e of W.soldiers) { if (e.army.side === s.army.side || e.dormant || !isActive(e)) continue; const d = e.pos.distanceToSquared(s.pos); if (d < bd) { bd = d; best = e; } } return best; }

// the best place for a rope, as a direction from the eye into `out`, or null. A point on the face of a trunk or bough that the eye can see, toward `goal`, about `wantY` high.
// fight: the pull is to carry the body past `foe`. brake: any rope at all, the one that pulls most against the flight first.
// Every box is scored by arithmetic alone, the best `pick` of them are kept, and only those are looked along (a ray each), best first: the cost of a look does not grow with the room
const _cand = [], _cs = [], _ci = [], _near = [], NO_ROPE = ['ground', 'bed', 'giant']; for (let i = 0; i < 16; i++) { _cand.push(V3()); _cs.push(0); }
function pickRope(s, goal, wantY, k, foe, brake, out) {
  const B = BOT_FOREST, K = B.pick; _eye.copy(s.pos); _eye.y += EYE; _u.subVectors(goal, s.pos); _u.y = 0; const gl = _u.length(); if (gl > 1e-6) _u.divideScalar(gl);
  const sp = s.vel.length(); let n = 0; const lo = brake ? 6 : B.least;
  // (the boxes of the grid's square round the eye, in the order of the stars, so a tie keeps the same one: grid.js. Anything that stands up is a place for a rope: not the ground, a river's bed or a giant)
  const list = near(gridOf(W), _eye.x - B.most - 0.01, _eye.z - B.most - 0.01, _eye.x + B.most + 0.01, _eye.z + B.most + 0.01, _near);
  for (let j = 0; j < list.length; j++) { const st = W.stars[list[j]]; if (!st.part || NO_ROPE.includes(st.part)) continue;
    if (Math.abs(st.c.x - _eye.x) - st.h.x > B.most || Math.abs(st.c.z - _eye.z) - st.h.z > B.most) continue; // too far to be had: no more arithmetic
    const y = clamp(wantY, st.min.y + 0.5, st.max.y - 0.5);
    _p.set(clamp(_eye.x, st.min.x, st.max.x), y, clamp(_eye.z, st.min.z, st.max.z)); const fx = _p.x, fz = _p.z; _p.x += (st.c.x - _p.x) * 0.2; _p.z += (st.c.z - _p.z) * 0.2; // a little in from the face, so the look meets the face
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
  for (let i = 0; i < n; i++) { _d.subVectors(_cand[i], _eye); const d = _d.length(); _d.divideScalar(d); const hit = rayEnv(_eye, _d); if (hit >= d - Math.max(1.5, _ci[i] + 0.25) && hit <= d + 0.5) return out.copy(_d); } // the first nothing stands in front of (the look meets the face as far short of the point as the point is in from it)
  return null;
}

// a tick of a forest bot's mind
export function forestThink(s, dt) {
  const c = s.ai.cmd, a = s.ai, B = BOT_FOREST, k = swingLevel(s), F = a.f || (a.f = { keys: [false, false], at: [0, 0], brk: [false, false], tuckT: -1e9, tap: 0, hand: 0, rel: 0, lateT: -1, passT: 0, feintT: -1, slashT: -1, tryT: 0, meets: Infinity, senseT: -1e9, gN: 0, goal: V3() });
  a.keysOut = false; c.move[0] = c.move[1] = 0; c.grab = false; c.tuck = false; c.push = null; c.trim = false; c.autoCatch = false; c.guard = false; c.fire = false;
  a.think -= dt; if (a.think <= 0 || !a.target || !isActive(a.target)) { a.think = 0.28 + rand(0.14); a.target = foeOf(s); faceBody(s); F.rel = B.release[k] + rand(-1, 1) * B.misjudge[k]; }
  const t = a.target, sp = s.vel.length(), stunned = W.tick < s.stunT;
  // a key whose rope has gone, or never caught, comes up
  for (let i = 0; i < 2; i++) if (F.keys[i] && !ropeOn(s, i ? 1 : -1) && W.time - F.at[i] > 2 * dt) F.keys[i] = false;
  const ropes = (s.line ? 1 : 0) + (s.line2 ? 1 : 0), fly = !s.contact;
  // where it is going: the one it fights, where they will be, or a point toward them
  if (t) _g.copy(t.pos).addScaledVector(t.vel, 0.4); else _g.set(0, floorY(s.pos) + B.cruise[k], 0);
  const nape = giantGoal(s, k, _g); // (a giant near: kept clear of, or gone round to the back of its neck)
  const dist = t ? t.pos.distanceTo(s.pos) : Infinity, close = dist < B.engage, landing = s.gas < B.low[k] || (F.down && s.gas < B.full[k]);
  F.down = landing && !onFooting(s);
  a.goal = F.goal.copy(_g); // (its own: a brain keeps nothing in a vector another bot writes)
  // what the flight is about to meet, along it, and the ground under it
  if (W.tick - F.senseT >= B.sense) { F.senseT = W.tick; F.meets = sp > 1e-3 ? sweepEnv(s.pos, _d.copy(s.vel).divideScalar(sp), R) : Infinity; } else F.meets -= sp * dt; // between looks, what it flew is taken off
  const meets = F.meets;
  const h = Math.max(0, s.pos.y - floorY(s.pos)), vy = s.vel.y, vg = Math.sqrt(vy * vy + 2 * W.gravity * h), tg = (vy + vg) / W.gravity; // the speed it would meet the ground at, and when, with nothing in hand
  if (!stunned && fly) {
    // the brake: Grab with a rope out, when what is ahead is near and this is too fast for it. A weaker bot is sometimes late
    if (ropes && sp > GRAV.hurt - 3 && meets < GRAV.landFrom + B.brake[k]) { if (F.lateT < 0) F.lateT = W.time + (rand() < B.late[k] ? B.lateFor : 0); if (W.time >= F.lateT) c.grab = true; } else F.lateT = -1;
    // too fast: let go of what pulls it on, and a rope behind it brakes it (it holds, and the flight away from it stops)
    const over = sp > B.fast[k]; if (sp < B.slow[k]) F.brk[0] = F.brk[1] = false;
    if (over && !c.grab) c.grab = ropes > 0; // and Grab on a rope winds nobody past what it could stop
    const braking = c.grab && !over;
    // letting go: near the anchor, or it is behind, or held long enough, or coming down to land. Not while it brakes
    if (!braking) for (let n = 0; n < 2; n++) { const l = n ? s.line2 : s.line; if (!l) continue; const i = l.side < 0 ? 0 : 1, at = anchorOf(l); _v.subVectors(at, s.pos); const r = _v.length();
      if (F.brk[i]) { if (!over && (sp < B.slow[k] || l.t > 0.6)) F.keys[i] = false; continue; }
      if (r < F.rel || (sp > 4 && _v.dot(s.vel) < 0.1 * r * sp && l.t > 0.3) || l.t > B.hold || (landing && vy < 0 && meets > GRAV.landFrom + 4) || (over && _v.dot(s.vel) > 0)) F.keys[i] = false; }
    // trouble with nothing in hand: a rope out for the brake, or else the roll
    const danger = (vg > GRAV.hurt - 1 && tg < 1.2) || (sp > GRAV.hurt && meets / sp < 0.7);
    let fired = false;
    if ((danger && !ropes) || (over && !F.brk[0] && !F.brk[1])) { fired = fire(s, F, _g, s.pos.y + 5, k, null, true); if (fired && over) F.brk[F.hand2 ? 1 : 0] = true; }
    // a feint: close in, it lets go and ties on again where they will not expect
    if (t && dist < 18 && F.feintT !== F.passT) { F.feintT = F.passT; if (rand() < B.feint[k]) { F.keys[0] = F.keys[1] = false; } }
    if (!ropes && !fired && W.tick - F.tuckT > GRAV.rollLock) {
      const ticks = Math.min(vg > GRAV.hurt ? tg * 60 : Infinity, sp > GRAV.hurt ? meets / sp * 60 : Infinity);
      if (ticks <= B.tuck[k]) { c.tuck = true; F.tuckT = W.tick; }
    }
    // the next rope: none in hand, or the one in hand is nearly done
    if (!fired && !braking && !landing && s.gas > 0.3) {
      const l1 = s.line || s.line2, due = ropes === 0 || (ropes === 1 && anchorOf(l1).distanceTo(s.pos) < F.rel + B.lead);
      if (due && !over && (sp < B.top[k] || ropes === 0)) { const y = t && close ? Math.max(t.pos.y + 4, floorY(s.pos) + 8) : Math.max(s.pos.y + B.above, floorY(s.pos) + B.cruise[k] + 8); fire(s, F, _g, y, k, t && close ? crossing(s, t) : null, false); }
    }
  } else if (!stunned) {
    // on something: stand (or hold on) until the tank is full enough, walk at them if they are here too, else go
    if (!onFooting(s)) c.grab = true; // a trunk: hold on to it
    // they are low and near: it goes on foot, and jumps at them from a few metres, which costs no gas
    const both = t && onFooting(s) && t.pos.y - floorY(t.pos) < B.lowFoe && dist < B.walk;
    if (both) { c.move[1] = 1; if (dist < B.jump && s.pushCd <= 0 && !s.fr.legs) { _m.subVectors(crossing(s, t), s.pos); _m.y = Math.max(_m.y, 0) + dist * B.jumpUp; _m.normalize(); c.push = { dir: [_m.x, _m.y, _m.z], power: clamp(dist / B.jump, 0.2, 1) }; } }
    else if (s.gas >= B.full[k] || (t && close && s.gas > B.low[k] + 1)) { const y = t && close ? Math.max(t.pos.y + 6, s.pos.y + 6) : Math.max(s.pos.y + 12, floorY(s.pos) + B.cruise[k] + 8); fire(s, F, _g, y, k, t && close ? crossing(s, t) : null, false); }
  }
  c.line = F.keys[0] && F.keys[1] ? 2 : F.keys[1] ? 1 : F.keys[0] ? -1 : 0;
  if (t && !stunned && dist < B.engage) pass(s, t, k, F, dt);
  // the fight: the real swing's timing, guard and chain. The left hand's sword follows the right's: a tap of the guard key
  _aim[0] = c.aim[0]; _aim[1] = c.aim[1]; _aim[2] = c.aim[2]; swingFight(s); if (s.arc) F.hand = s.arc.hand;
  if (c.slash && W.twin && s.blade2 && F.hand === 1 && !c.guard && !F.gN) { c.slash = false; if (!F.tap) F.tap = 3; }
  if (F.tap > 0 && !c.guard) { c.guard = F.tap > 1; F.tap--; F.gN = 0; } // two ticks down, and one up before the next
  // a guard once raised (a tap it meets included) stays up past what would be a tap: with two swords a shorter press is the left hand's swing (world.guardKey), and a parry must not turn into one
  else { F.tap = 0; if (c.guard || (F.gN > 0 && F.gN <= GRAV.tapTicks)) { c.guard = true; c.slash = false; F.gN++; } else F.gN = 0; }
  if (F.firedNow) { F.firedNow = false; c.slash = false; c.aim[0] = _aim[0]; c.aim[1] = _aim[1]; c.aim[2] = _aim[2]; } // one look a tick: a rope going out has it, and the cut waits
  else if (nape && !stunned && s.slashCd <= 0 && !s.arc) { _m.copy(s.pos); _m.y += EYE; _m.subVectors(nape.weak.c, _m); const d = _m.length();
    if (d < swordOf(W) + 1) { _m.divideScalar(d); c.aim[0] = _m.x; c.aim[1] = _m.y; c.aim[2] = _m.z; c.fire = true; c.slash = false; c.guard = false; F.tap = 0; } } // at the back of its neck: the cut
}
/* Giants (giants.js). One that hunts this bot, or is striking, and is near: the goal is away from its front and up, round toward its back. A bot of the top level (in the hunt, any above the first)
   near a giant's back goes for the back of its neck: the goal a few metres behind and over it, and from there the cut (forestThink's last lines). Returns the giant whose neck it goes for, or null */
function giantGoal(s, k, goal) {
  if (!W.giants) return null; let best = null, bd = Infinity;
  for (const g of W.giants) { if (g.down) continue; const d = Math.hypot(g.pos.x - s.pos.x, g.pos.z - s.pos.z); if (d < g.L + 40 && d < bd) { best = g; bd = d; } }
  if (!best) return null; const g = best, fx = g.face[0], fz = g.face[1], front = (s.pos.x - g.pos.x) * fx + (s.pos.z - g.pos.z) * fz;
  const bold = k >= 2 || (W.arena === 'hunt' && k >= 1), danger = (g.target === s.id || !!g.act) && bd < g.L + 14;
  if (bold && front < -2) { goal.set(g.weak.c.x - fx * 4, g.weak.c.y + 2, g.weak.c.z - fz * 4); return g; } // behind it: in to the neck
  if (danger || bold) { const sg = (s.pos.x - g.pos.x) * -fz + (s.pos.z - g.pos.z) * fx >= 0 ? 1 : -1; // round its side, wide of its hands, to its back
    goal.set(g.pos.x - fx * (g.L + 6) - fz * sg * (g.L + 10), g.pos.y + g.h + 6, g.pos.z - fz * (g.L + 6) + fx * sg * (g.L + 10)); }
  return null;
}
// a rope from the free hand, the one not used last if both are; true if a key went down
function fire(s, F, goal, wantY, k, foe, brake) {
  if (!canLine(s)) return false;
  let i = -1; for (let n = 0; n < 2; n++) { const j = F.hand2 ? n : 1 - n; if (!F.keys[j] && !ropeOn(s, j ? 1 : -1) && W.time >= s.handT[j]) { i = j; break; } }
  if (i < 0 || (s.line && s.line2)) return false;
  if (W.tick < F.tryT) return false;
  if (!pickRope(s, goal, wantY, k, foe, brake, _v)) { F.tryT = W.tick + BOT_FOREST.retry; return false; }
  const c = s.ai.cmd; c.aim[0] = _v.x; c.aim[1] = _v.y; c.aim[2] = _v.z; F.keys[i] = true; F.at[i] = W.time; F.hand2 = i === 1; F.firedNow = true; return true;
}
// where the one it fights will be when it gets there: what a rope's pull is to carry it past
function crossing(s, t) { const tau = Math.min(BOT_FOREST.lookAhead, t.pos.distanceTo(s.pos) / Math.max(15, s.vel.length())); return _fp.copy(t.pos).addScaledVector(t.vel, tau); }
// the pass: where the two flights come closest, and when. The jets steer that point to a sword's reach off them, and the swing is pressed to meet it
function pass(s, t, k, F, dt) {
  const B = BOT_FOREST, c = s.ai.cmd; _m.subVectors(t.pos, s.pos); _rv.subVectors(t.vel, s.vel); const vv = _rv.lengthSq(); if (vv < 1) return;
  const ts = -_m.dot(_rv) / vv; if (ts <= 0) { F.passT = W.time; return; } // they are going apart: the next pass is a new one
  if (ts > B.lookAhead) return;
  _m.addScaledVector(_rv, ts); const miss = _m.length(); // (from s to them, at the closest)
  if (F.commitT !== F.passT) { F.commitT = F.passT; F.go = rand() < B.commit[k]; }
  if (!s.contact && s.trim > 0 && !F.firedNow && !s.arc && F.go && miss > B.miss + 0.3) {
    _m.multiplyScalar(1 - B.miss / miss); const need = _m.length() / Math.max(ts, 0.15); _m.normalize();
    c.trim = true; c.aim[0] = _m.x; c.aim[1] = _m.y; c.aim[2] = _m.z; c.move[0] = 0; c.move[1] = Math.min(1, need / (TRIM.acc * dt));
  }
  const ticks = (STYLES[s.style] || STYLES.medium).ticks, at = ticks * B.at * STEP;
  if (s.arc || s.slashCd > 0 || W.time < s.staggerT || W.tick < s.stunT || s.guard || F.firedNow || miss > swordOf(W) + 2 * R) return;
  if (F.slashT !== F.passT) { F.slashT = F.passT; F.off = rand(-1, 1) * B.early[k] * STEP; }
  if (Math.abs(ts - at - F.off) > dt) return;
  _m.copy(t.pos).addScaledVector(_rv, at).sub(s.pos); _m.y -= EYE - ARC.drop; _m.normalize(); // where they will be against the hand, mid-swing
  c.aim[0] = _m.x; c.aim[1] = _m.y; c.aim[2] = _m.z; c.move[0] = c.move[1] = 0; c.slash = true;
}
