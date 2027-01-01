// The real swing: when a bot starts a cut, which way, and when it guards
import { V3, GRAV, R, EYE, PILOT_CRAWL, BLADE, ARC, LONG, STEP, dsin, dcos, sq, STAB } from '../constants.js';
import { W, rand } from '../ctx.js';
import { swordFor, slowness } from '../items.js';
import { CHASE } from '../chase.js';
import { isActive, sideOf } from '../combat.js';
import { chainOpen, arcTicks, lookTicks, swingsLong, windTicks } from '../blade.js';
import { RUSH, setAim } from './steer.js';
import { _k, _sd, _sq, _su, _st, _sg, _sp } from './scratch.js';

/* the swing, the long knife's, in every world. A bot times its swing instead of cutting on contact: it presses when the target will be inside the fast part of the blade
   about the middle of the arc, picks the way the blade sweeps, and may answer a swing coming at it with its guard or with a swing of its own. Three numbers in a row are by level, easiest first: the level is
   the bot's own (ai.level) or, with none, the world's difficulty. The middle level is the reference, measured by hand as an even fight for the owner: the other two are set against it (bot against bot in
   the dojo, the easy one takes about a quarter of the freezes and the hard one about two thirds), and its numbers do not move.
   lead: the share of its swing's time it looks ahead. near, far: metres from the hand to the target's centre it likes to cut between. misjudge: metres its eye is off by. crowd, crowdVar: seconds it waits
   at bumping distance before cutting anyway (base + random). chain: the chance it presses again late in a swing, for the next to follow with no wait, when the target will still be within `far` + `pad`.
   drift: metres a second across the look that make the sweep follow the target; slower, its dice pick one of `sweeps` ways. open: metres inside which it
   unfolds from its tuck to fight (tucked, knees take the cuts that land on them: constants.TUCK). pad, facing: how far past the blade's reach, and how squarely (a cosine) a swing must point at it, to count as coming.
   follow: the chance it presses again in the moment after its swing lands (ARC.grace), for the same. react: seconds before it does anything about a swing that is coming (base, then + random), counted from the press it saw: the knife's wind-up and sweep take ARC.wind + ARC.ticks ticks (0.13 s), so a guard or a counter is decided off the start of the cut, not by a lucky glance in its last tick.
   guard, line: the chance it lays its blade square across the cut it has seen coming; else it holds it any way.
   guard, answer: the chance it raises its guard in time to parry, or cuts back into the swing. hold: the chance that, its own swing over and the one it fights in reach with a blade ready, it simply raises its guard
   and keeps it up for holdFor seconds, and for as long again after any swing that comes at it (a chain may follow), looking where it looked as it went up; then it lowers it and fights on.
   (Raised then and not once the blade is in the air, because a guard raised at a blade in the air is inside the parry's window: that is the timed parry, which it has.) back, approach, slack: in a duel, drifting further
   than `far` and nearer than `back`, the jets bring it in at `approach` m/s unless it is closing at `slack` of that already.
   poke, riposte: the chance it stabs out of its guard (STAB): once each time it holds one up, at a foe whose own is down, and once after a cut it has parried. (In a world made as today's are, with `crouch`: an old recording's dice stay as they were.) ref: the reach (m, shoulder to point) the distances were measured against, a 1.95 m sword: they scale by what the knife reaches to a body's middle against it */
export const BOT_SWING = { lead: 0.5, near: [1.5, 1.5, 0.5], far: [2, 2.3, 3.2], misjudge: [1.4, 0.5, 0.05], crowd: [0.35, 0.35, 0], crowdVar: 0.3, drift: 1, sweeps: 8, open: 4, pad: 0.5, facing: 0.3,
  react: [0.12, 0.045, 0.02], reactVar: [0.16, 0.025, 0.04], guard: [0.2, 0.3, 0.5], answer: [0.1, 0.2, 0.25], chain: [0.15, 0.4, 1], follow: [0.15, 0.4, 1], line: [0.35, 0.6, 0.85], hold: [0.2, 0.4, 0.6], poke: [0.1, 0.25, 0.4], riposte: [0.15, 0.45, 0.85], holdFor: [0.6, 0.6, 0.6], back: 10, approach: 3, slack: 0.5, early: 0.05, ref: 1.95 };
export const swingLevel = s => BOT_SWING.react[s.ai.level] != null ? s.ai.level : W.diffIdx; // a bot's own level (ai.level: 0, 1 or 2) when it has one, or the world's difficulty
export const swingTicks = () => ARC.ticks;
// seconds it looks ahead when it presses: the wind-up (ARC.wind) all of it, and `lead` of the sweep
const ahead = s => swingsLong(s) ? (windTicks(s) + lookTicks(0.42, true) * slowness(W, s)) * STEP : ((s.cop && W.chase ? CHASE.wind : ARC.wind) + BOT_SWING.lead * swingTicks(s)) * slowness(W, s) * STEP; // how long the swing it would start takes: the one sweep, in every room
const swingHand = s => !s.zombie && s.blade && !s.carry && !s.fr.arms; // (on its back or in its hand: a cut or a guard draws it)
export function backIn(s, t) {
  if (W.arena !== 'duel' || !t || !isActive(t) || !swingHand(s) || s.hand !== 'blade' || s.trim <= RUSH.reserve) return false;
  _k.subVectors(t.pos, s.pos); const d = _k.length(); if (d < BOT_SWING.far[swingLevel(s)] || d > BOT_SWING.back) return false;
  _k.divideScalar(d); return _sd.subVectors(s.vel, t.vel).dot(_k) < BOT_SWING.approach * BOT_SWING.slack;
}
// the movement keys that make the blade sweep along `dir` across `aim`, worked out as blade.startArc will read them off this command; with no dir, one of its dice's choosing. The keys go back the tick after (think)
export function sweepKeys(s, aim, dir) {
  const c = s.ai.cmd, a = s.ai; if (s.contact && !(W.gravity && s.contact.n.y >= GRAV.footing) && s.pushCd <= 0 && (s.crawl || s.vel.lengthSq() <= PILOT_CRAWL * PILOT_CRAWL)) return; // hands on a surface would read these keys as a crawl: the blade goes its plain way
  _sq.fromArray(c.q); _su.set(0, 1, 0).applyQuaternion(_sq); _su.addScaledVector(aim, -_su.dot(aim));
  if (_su.lengthSq() < 1e-6) { _su.set(0, 0, -1).applyQuaternion(_sq); _su.addScaledVector(aim, -_su.dot(aim)); } _su.normalize(); _st.crossVectors(aim, _su);
  let x, y; if (dir) { x = dir.dot(_st); y = dir.dot(_su); } else { const g = Math.floor(rand(BOT_SWING.sweeps)) * 2 * Math.PI / BOT_SWING.sweeps; x = dcos(g); y = dsin(g); }
  const l = Math.hypot(x, y); if (l < 1e-3) { x = -1; y = 0; } else { x /= l; y /= l; }
  (a.keys || (a.keys = [0, 0]))[0] = c.move[0]; a.keys[1] = c.move[1]; a.keysOut = true; c.move[0] = x; c.move[1] = y;
}
// the swing of the one it is fighting, on its way and going to reach `s`: within the blade's reach, and the arc was pointed this way. (It watches its target and nobody else: a bot with no target, staged or asleep, answers nothing)
function swingComing(s) {
  const e = s.ai.target, a = e && e.arc; if (!a || e.full || e.dormant) return null;
  _sd.subVectors(s.pos, e.pos); const d = _sd.length(); if (d > R + swordFor(W, e) + BOT_SWING.pad) return null;
  return _sd.x * a.a[0] + _sd.y * a.a[1] + _sd.z * a.a[2] >= BOT_SWING.facing * d ? e : null;
}
const angled = (s, e) => { const k = swingLevel(s), a = s.ai; if (a.lineT0 !== e.arc.t0) { a.lineT0 = e.arc.t0; a.lineAt = rand() < BOT_SWING.line[k] ? sideOf(s, _sd.fromArray(e.arc.d)) : null; if (!a.lineAt) { const g = Math.floor(rand(4)) * Math.PI / 4; a.lineAt = [dcos(g), dsin(g)]; } } s.ai.cmd.guardAt = a.lineAt; };
// out of its guard into a stab: one roll for each parry and one for each guard it holds, when the foe is within the point's reach by the time it leaves
function stabs(s, k) {
  const c = s.ai.cmd, a = s.ai, t = a.target; if (!W.crouch || !s.guard || s.slashCd > 0 || s.staggerT > W.time || !t || !isActive(t) || t.dormant) return false;
  const quick = W.time - s.riposteT <= STAB.riposte, key = quick ? s.riposteT : a.holding ? a.heldT0 : null; if (key == null || a.stabKey === key || (!quick && t.guard)) return false;
  _sd.subVectors(t.vel, s.vel); _sp.subVectors(t.pos, _sg).addScaledVector(_sd, ((quick ? STAB.quick : STAB.wind) + STAB.ticks / 2) * STEP); const d = _sp.length(); if (d < 1e-6 || d > swordFor(W, s) + STAB.out / 2 + (W.crouch ? 0.2 : R * 0.6)) return false;
  a.stabKey = key; if (rand() >= BOT_SWING[quick ? 'riposte' : 'poke'][k]) return false;
  setAim(c, chest(s, t, ((quick ? STAB.quick : STAB.wind) + STAB.ticks / 2) * STEP, _sp.divideScalar(d))); c.guard = c.thrust = c.slash = true; a.guardUp = true; a.holding = false; a.parry = null; return true;
}
// where it looks as it cuts: from the eye to the middle of the chest, where they will be in `t` seconds. (A blade lands on the part under the look: at the hips, where a body's own middle is, it is mostly the legs that freeze, and a man with frozen legs fights on.) Only today's worlds: an old recording's bots look where they looked
const CHEST = 0.25, _ch = V3();
function chest(s, o, t, plain) { return W.crouch ? _ch.subVectors(o.vel, s.vel).multiplyScalar(t).add(o.pos).addScaledVector(o.up, CHEST * (o.scale || 1)).sub(s.pos).addScaledVector(s.up, -EYE).normalize() : plain; }
export function swingFight(s) {
  s.ai.cmd.thrust = false; const c = s.ai.cmd, a = s.ai, k = swingLevel(s), sk = (swordFor(W, s) + (W.crouch ? 0.3 : R)) / (BOT_SWING.ref + R); // sk: what the blade reaches to a body's middle against the 1.95 m sword the numbers were set for: the long knife (the swing) is fought from closer in
  if (!swingHand(s)) { if (a.guardUp) { a.guardUp = false; c.guard = false; } a.parry = null; a.holding = false; return; }
  _sg.copy(s.pos).addScaledVector(s.up, EYE - ARC.drop); // the hand
  if (stabs(s, k)) return;
  // defence: one roll for each swing that comes, and nothing until the bot has had time to see it. A bot that is swinging has no blade to spare
  const e = s.arc ? null : swingComing(s);
  // a held guard stays up while their blade is in the air and a moment after. It is aimed once, as it goes up: after that it turns only as the bot's own thinking turns it. A stagger (a strong swing broke it) ends it
  if (a.holding) { if (e) angled(s, e); if (e) a.holdT = W.time + BOT_SWING.holdFor[k]; if (W.time < a.holdT && s.staggerT <= W.time) { c.guard = true; return; } a.holding = a.guardUp = false; c.guard = false; }
  // it goes up on one roll after each swing of its own (or chain of them, once the moment to go on from a landed one has passed), if the one it fights could cut it from where they are
  if (s.arc) a.swungT0 = s.arc.t0; else if (a.swungT0 != null && a.heldT0 !== a.swungT0 && !chainOpen(s)) { a.heldT0 = a.swungT0; const o = a.target;
    if (BOT_SWING.hold[k] > 0 && s.staggerT <= W.time && o && isActive(o) && !o.dormant && o.blade && o.hand === 'blade' && o.staggerT <= W.time && o.pos.distanceToSquared(s.pos) < sq(R + swordFor(W, o) + BOT_SWING.pad) && rand() < BOT_SWING.hold[k]) {
      setAim(c, _sp.subVectors(o.pos, _sg).normalize()); c.guard = true; a.guardUp = a.holding = true; a.holdT = W.time + BOT_SWING.holdFor[k]; a.parry = null; return; } }
  if (!e) { a.parry = null; if (a.guardUp) { a.guardUp = false; c.guard = false; } }
  else {
    if (!a.parry || a.parry.id !== e.id || a.parry.t0 !== e.arc.t0) { const r = rand(), what = r < BOT_SWING.answer[k] ? 'cut' : r < BOT_SWING.answer[k] + BOT_SWING.guard[k] ? 'guard' : null, seen = W.time + BOT_SWING.react[k] + rand(BOT_SWING.reactVar[k]);
      // it reads the wind-up: a cut back is a counter (ARC.counterWind) pressed so that its blade leaves with theirs and the two cross; a guard goes up just before their blade leaves (BOT_SWING.early), so it is still in its parry window when the blade lands
      a.parry = { id: e.id, t0: e.arc.t0, at: Math.max(seen, W.time + (e.arc.t0 - W.tick) * STEP - (what === 'guard' ? BOT_SWING.early : (swingsLong(s) ? LONG.counter : ARC.counterWind) * STEP)), what }; }
    const p = a.parry; if (p.what && W.time < p.at) return; // it has made up its mind, and its blade waits for that
    if (p.what) {
      _sp.subVectors(e.pos, _sg).normalize();
      if (p.what === 'guard') { setAim(c, _sp); angled(s, e); c.guard = true; a.guardUp = true; return; }
      // blade into blade: it sweeps the way theirs does, from the same side of the room, so the two cross
      p.what = null; if (s.slashCd <= 0 && s.staggerT <= W.time) { setAim(c, _sp); sweepKeys(s, _sp, _sd.fromArray(e.arc.d)); c.slash = true; a.reach = null; return; }
    }
  }
  // attack: where they will be against the hand, half a swing from now
  const t = a.target; if (!t || !isActive(t) || t.dormant) return;
  _sd.subVectors(t.vel, s.vel); _sp.subVectors(t.pos, _sg); if (_sp.lengthSq() < BOT_SWING.open * BOT_SWING.open) c.tuck = false;
  const g = s.hold ? s.holdS : s.heldBy ? s.heldBy.holdS : null;
  const ar = s.arc; if (ar && BOT_SWING.chain[k] > 0 && !ar.q && W.tick - ar.t0 >= (ar.long ? LONG.open : ARC.chainFrom) * arcTicks(ar)) {
    if (a.chainT0 !== ar.t0) { a.chainT0 = ar.t0; a.chainGo = rand() < BOT_SWING.chain[k]; }
    if (a.chainGo) { _sp.addScaledVector(_sd, ahead(s)); const d = _sp.length(); if (d > 1e-6 && d < BOT_SWING.far[k] * sk + BOT_SWING.pad) { a.chainGo = false; _sp.divideScalar(d); setAim(c, chest(s, t, ahead(s), _sp)); c.slash = true; } }
    return;
  }
  // its swing landed before the late part: the moment after is as good, on a roll of its own
  if (!ar && BOT_SWING.follow[k] > 0 && chainOpen(s) && (!s.arcEnd.a.long || s.arcEnd.a.spent)) { const t0 = s.arcEnd.a.t0;
    if (a.followT0 !== t0) { a.followT0 = t0; a.followGo = rand() < BOT_SWING.follow[k]; }
    if (a.followGo) { _sp.addScaledVector(_sd, ahead(s)); const d = _sp.length(); if (d > 1e-6 && d < BOT_SWING.far[k] * sk + BOT_SWING.pad) { a.followGo = false; _sp.divideScalar(d); setAim(c, chest(s, t, ahead(s), _sp)); c.slash = true; } return; }
  }
  if (s.arc || s.slashCd > 0 || s.staggerT > W.time || a.guardUp || (g && !(s.hold || s.heldBy).full && W.time - g.t < 1.5)) return;
  _sp.addScaledVector(_sd, ahead(s)); const d = _sp.length(); if (d < 1e-6) return;
  if (a.reach == null) { a.reach = BOT_SWING.far[k] * sk + rand(-1, 1) * BOT_SWING.misjudge[k] * (W.crouch ? 0.6 : 1); if (W.crouch) a.reach = Math.max(1.3, a.reach); } // (two suits bump at 1.1 m: a reach guessed under that was never come to)
  if (d > a.reach) { a.crowdT = null; return; }
  if (d < BOT_SWING.near[k] * sk) { if (a.crowdT == null) a.crowdT = W.time + BOT_SWING.crowd[k] + rand(BOT_SWING.crowdVar); if (W.time < a.crowdT) return; }
  _sp.divideScalar(d); _sd.addScaledVector(_sp, -_sd.dot(_sp)); // what is left is their drift across the look
  const look = chest(s, t, ahead(s), _sp); setAim(c, look); sweepKeys(s, look, _sd.lengthSq() > BOT_SWING.drift * BOT_SWING.drift ? _sd : null); c.slash = true; a.reach = null; a.crowdT = null;
}
