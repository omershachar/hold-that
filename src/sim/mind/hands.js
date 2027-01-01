// What the hands do on the way: the blade, a grenade, a clinch, the machine gun, the crate
import { GATE_Z, R, EYE, KICK_POWER, TUNE, BLADE, HOLD, STAR, GRENADE, MG, CRATE, LOOSE, V3, sq } from '../constants.js';
import { W, rand, gauss } from '../ctx.js';
import { swordFor } from '../items.js';
import { los, bodyInReach, BODY_REACH } from '../physics.js';
import { isActive } from '../combat.js';
import { canMount, gunOnFriend } from '../mg.js';
import { firearmOf, carries, kitOf, botsThrow } from '../weapons.js';
import { dryOf, magNear, AMMO_KINDS } from '../ammo.js';
import { crateAt, atCrate, isBare } from '../crate.js';
import { looseNear, lootNear } from '../loose.js';
import { near } from '../grid.js';
import { _e, _a, _kn, _k, _g1, _cr, _cg } from './scratch.js';
import { setAim, sendPush, noMove, seek, crawlOn } from './steer.js';
import { bunch } from './goals.js';
import { enemyList, underOrders, orderOf } from './sense.js';

// close enough to cut: cut. A blade in hand and a target at throwing range: sometimes, throw it, leading the target
export function bladeWork(s, t) {
  _e.copy(s.pos).addScaledVector(s.up, EYE); const d = t.pos.distanceTo(_e);
  // a bot draws when it is close, and goes back to the gun when the fight opens up again
  const c = s.ai.cmd;
  // (the star's hands are starHands')
  const gun = firearmOf(W, s); if (!gun && !s.zombie && s.blade && s.hand && s.hand !== 'blade' && W.ammo != null && W.star !== s.id) c.swap = true; // (magazines: nothing left for it, so the blade)
  if (!s.zombie && s.blade && gun && W.star !== s.id) { if (d < R + swordFor(W, s) + 0.5 ? s.hand !== 'blade' : d > R + swordFor(W, s) + 2 && s.hand !== gun) c.swap = true; }
  const real = !s.zombie; // the knife: swingFight times the cut and the guard, every tick; the Drift's claws cut on contact
  if (!real && d < R + (s.zombie ? BLADE.claws : swordFor(W, s)) - 0.2 && s.slashCd <= 0 && (s.blade || s.zombie) && !s.carry) { setAim(c, _a.subVectors(t.pos, _e).normalize()); c.slash = true; return true; }
  // a bot with its blade out keeps it up at whoever is close enough to cut it: between its own cuts, and as someone with a blade or claws comes in
  if (s.blade && !s.zombie && !s.carry && s.hand === 'blade' && d < R + swordFor(W, s) + 1.5 && (real ? t.zombie : s.slashCd > 0 || t.zombie || (t.blade && t.hand === 'blade'))) { setAim(c, _a.subVectors(t.pos, _e).normalize()); c.guard = true; return true; }
  if (s.blade && !s.zombie && !s.carry && W.star !== s.id && d > 6 && d < 22 && rand() < (W.arena ? 0.05 : 0.006) && los(_e, t.pos)) { // (the star keeps its blade for cuts)
    setAim(c, _a.copy(t.pos).addScaledVector(t.vel, d / BLADE.speed).sub(_e).normalize()); c.throw = true; s.ai.cd = Math.max(s.ai.cd, 0.6); return true;
  }
  return false;
}
// in a world with a star (constants.STAR) or grenades for everyone (weapons.botsThrow) a suit with grenades and no pilot throws its grenades as a pilot does: the swap key until one is in its hand, a think at a time, then the trigger where the target will be
export function lob(s, t) {
  const a = s.ai, c = a.cmd, star = W.star === s.id; if (!botsThrow(W) || !(s.grenades > 0) || s.carry || s.zombie) { a.lob = false; return false; }
  if (star) { if (!a.lob) { if (W.time < (a.lobT || 0)) return false; a.lobOn = bunch(s); if (!a.lobOn) return false; a.lob = true; } t = isActive(a.lobOn) ? a.lobOn : t; }
  const d = t.pos.distanceTo(s.pos);
  if (!star && !a.lob) { if (W.time < (a.lobT || 0) || d < STAR.lob[0] || d > STAR.lob[1] || rand() >= STAR.lobChance || !los(s.pos, t.pos)) return false; a.lob = true; }
  if (s.hand !== 'grenade') { c.swap = true; return true; }
  _e.copy(s.pos).addScaledVector(s.up, EYE); setAim(c, _a.copy(t.pos).addScaledVector(t.vel, d / GRENADE.speed).addScaledVector(s.vel, -d / GRENADE.speed).sub(_e).normalize()); c.fire = true; a.lob = false; a.lobT = W.time + (star ? STAR.lobWait : STAR.lobEvery); return true;
}
/* the star's hands, every tick (constants.STAR): a cut at whoever of the other side is inside the blade's reach as it passes, and the weapon for the moment put in its hand by the swap key, a press a tick */
export function starHands(s) {
  const c = s.ai.cmd, t = s.ai.target; if (s.fr.arms || s.carry || s.full) return;
  _e.copy(s.pos).addScaledVector(s.up, EYE); const reach = R + swordFor(W, s) - 0.2;
  if (s.blade && s.slashCd <= 0) { let o = null, bd = reach * reach; for (const e of enemyList(s.army)) { if (!isActive(e)) continue; const d2 = e.pos.distanceToSquared(_e); if (d2 < bd) { bd = d2; o = e; } }
    if (o) { setAim(c, _a.subVectors(o.pos, _e).normalize()); c.slash = true; c.fire = false; return; } }
  const d = t && isActive(t) ? t.pos.distanceTo(_e) : Infinity;
  let want = s.ai.lob && s.grenades > 0 ? 'grenade' : s.blade && d < reach + STAR.draw ? 'blade' : d < STAR.gunIn ? 'gun' : 'm24';
  if (!carries(W, want, s)) want = firearmOf(W, s) || s.hand; // (a star given other arms: the firearm it has)
  if (s.hand !== want && !s.stowed && !c.fire) c.swap = true; // (a trigger already pressed this tick is pulled first: the swap waits a tick)
}
// a bot's clinch on a live enemy. Weightless, a cut from a grip only reels the body it holds (blade.js, ARC.fly): the cut that once ended a clinch no longer does, and a held enemy that shoves off is caught again by the hand still closed.
// So the bot lets go once the body has reeled in its grip (its mind may look only after the reel is over), or once it has held that enemy `most` seconds all told (grips of the same body less than `gap` seconds apart are one clinch), and takes no new one for `after` seconds
const CLINCH = { most: HOLD.clinch, gap: 0.5, after: 3 };
// out of a grip with a shove off the other body, toward where this one was going if it can
function shoveOff(s, o) {
  const d = _kn.subVectors(s.pos, o.pos).normalize(); if (s.ai.goal) { _k.subVectors(s.ai.goal, s.pos); if (_k.lengthSq() > 1) d.copy(_k).normalize(); }
  if (s.fr.legs) return false;
  if (s.hold && s.contact) s.ai.letGo = true; // (with a surface underfoot a push goes off that: the hands have to open)
  return sendPush(s, d, KICK_POWER, true);
}
/* hands on: a bot in reach of an enemy may clinch it, one fighting near a frozen body may take it for a shield, and one
   in somebody's grip fights its way out. Clinches are short and have a cooldown, so a fight cannot turn into a tumbling heap */
export function handToHand(s) {
  if (s.heldBy) { const by = s.heldBy; if (W.time - by.holdS.t > 1.2 && rand() < 0.4) shoveOff(s, by); return true; }
  if (s.fr.arms || s.carry || s.block) return false;
  const t = s.ai.target, helping = W.time < (s.ai.helpT || 0);
  if (s.hold) {
    if (helping) return false;
    if (!s.hold.full && !s.hold.orb && s.hold.army.side !== s.army.side) { const o = s.hold;
      if (s.ai.clinchOn !== o.id || W.time - s.ai.clinchSeen > CLINCH.gap) { s.ai.clinchOn = o.id; s.ai.clinchFrom = W.time; } s.ai.clinchSeen = W.time;
      if (o.staggerT > s.holdS.t || W.time - s.ai.clinchFrom > CLINCH.most) { s.ai.letGo = true; s.ai.clinchT = Math.max(s.ai.clinchT || 0, W.time + CLINCH.after); return false; } }
    if (!t || s.hold.army.side === s.army.side && !s.hold.full || (s.hold.full && (W.time - s.holdS.t > 8 || t.pos.distanceTo(s.pos) >= 40))) s.ai.letGo = true;
    else if (!s.hold.full && !s.hold.orb && !s.fr.legs && s.holdS.until - W.time < 0.25) shoveOff(s, s.hold); // the grip is about to give: leave on your own terms, not adrift
    return false;
  }
  if (W.time < (s.ai.clinchT || 0)) return false;
  // (a grab closes on whoever is nearest, for anyone: this is a press only if that is who it wants)
  if (t && isActive(t) && !t.heldBy && !t.hold && t.pos.distanceTo(s.pos) < BODY_REACH && rand() < (W.arena ? 0.5 : 0.3)) { if (bodyInReach(s) === t) s.ai.press = true; s.ai.clinchT = W.time + (W.arena ? 6 : 10); return false; }
  if (t && t.pos.distanceTo(s.pos) < 40) { const o = bodyInReach(s); if (o && o.full && !o.heldBy) { s.ai.press = true; s.ai.clinchT = W.time + 3; } }
  return false;
}
// the enemy a gun is put on: the nearest that can fight (one just thawed back in is left alone) within MG.bot.range of its muzzle, at any bearing round it, not under its mount, with nothing between them
function gunTarget(s, g) {
  let best = null, bd = sq(MG.bot.range);
  for (const e of enemyList(s.army)) { if (!isActive(e) || e.dormant || e.shieldT > W.time) continue; const d2 = e.pos.distanceToSquared(g.muzzle);
    if (d2 < bd && _g1.subVectors(e.pos, g.muzzle).dot(g.up) > MG.low * Math.sqrt(d2) && los(g.muzzle, e.pos)) { bd = d2; best = e; } }
  return best;
}
// where the gun points at him: at his body, the burst's error added (metres at his distance)
const gunAimAt = (s, g, t, out) => out.copy(t.pos).add(s.ai.gunErr).sub(g.muzzle).normalize();
export function gunner(s) {
  const c = s.ai.cmd, B = MG.bot;
  if (s.mount != null) {
    const g = W.guns[s.mount], t = gunTarget(s, g); noMove(c); s.ai.goal = null; s.ai.coil = null; s.ai.gunAt = null; if (s.ai.gunOn == null) s.ai.gunOn = W.time;
    // its turn at the gun is over, or a player has given its toon an order since it sat down: off it, whoever is in its sights, and not back for a while (the gun is one soldier's work in a fight, not the fight)
    if (W.time - s.ai.gunOn > B.stint || (underOrders(s) && orderOf(s).given && orderOf(s).t >= s.ai.gunOn)) { c.use = true; s.ai.gunOn = null; s.ai.gunCd = W.time + B.again; return true; }
    if (t) { s.ai.gunT = W.time;
      if (g.jam <= 0 && g.heat < B.hot) { const k = t.pos.distanceTo(g.muzzle) * (B.err + B.perSpeed * t.vel.length()) * Math.PI / 180; (s.ai.gunErr || (s.ai.gunErr = V3())).set(gauss() * k, gauss() * k, gauss() * k);
        setAim(c, gunAimAt(s, g, t, _g1)); if (!gunOnFriend(s, g, _g1)) { s.ai.gunAt = t; s.ai.burstT = W.time + B.burst; } } }
    else if (W.time - (s.ai.gunT ?? -1e9) > B.leave) { c.use = true; s.ai.gunOn = null; s.ai.gunCd = W.time + B.again; }
    return true;
  }
  if (W.time < (s.ai.gunCd || 0) || !canMount(s)) return false;
  // (an order of a player's is not left for a gun across the room)
  const reach = underOrders(s) && orderOf(s).given ? B.ordered : B.seek;
  for (const g of W.guns) { if (g.by != null) continue; const d = s.pos.distanceTo(g.seat); if (d > reach) continue;
    if (s.army.soldiers.some(m => m !== s && m.pilot == null && isActive(m) && !m.carry && !(W.time < (m.ai.gunCd || 0)) && m.pos.distanceTo(g.seat) < d)) continue; // one of a side goes for it: the nearest that may (one whose turn is just over does not keep the others off it)
    if (d <= MG.reach) { c.use = true; s.ai.gunT = s.ai.gunOn = W.time; noMove(c); return true; }
    s.ai.goal = (s.ai.gunGoal || (s.ai.gunGoal = V3())).copy(g.seat); s.ai.arrive = MG.reach - 1; seek(s, s.ai.goal, s.ai.arrive); return true; }
  return false;
}
// a gunner's hands, every tick: the trigger stays down through its burst and the gun follows the one it is on, but not while one of its own side is in the line, and nothing it was coiling pushes it off the gun
export function gunHands(s) {
  const c = s.ai.cmd, g = W.guns[s.mount], t = s.ai.gunAt; c.push = null; s.ai.coil = null;
  if (!t || !(W.time < (s.ai.burstT || 0)) || g.heat >= MG.bot.hot) return; if (!isActive(t) || !los(g.muzzle, t.pos)) { s.ai.gunAt = null; return; } // (Out, or gone behind something: the burst is over)
  setAim(c, gunAimAt(s, g, t, _g1)); if (!gunOnFriend(s, g, _g1)) c.fire = true;
}
// every tick, not a think at a time: one flying past its crate takes from it as it goes by, as a pilot pressing the action would
// (a bot with nothing but grenades picked up is unarmed too: it throws none where bots throw none)
const unarmed = s => isBare(s) || !!(s.kit && s.kit.every(k => k === 'grenade'));
export function crateHands(s) { if (unarmed(s) && !s.fr.arms && !s.zombie && !s.orb && atCrate(W, s)) s.ai.cmd.use = true;
  else if (unarmed(s) && W.star !== s.id && !s.fr.arms && !s.zombie && !s.orb && (looseNear(s, LOOSE.reach) || lootNear(s, BODY_REACH))) s.ai.press = true;
  else if (W.mags.length && !s.fr.arms && !s.zombie && !s.orb && !s.hold && AMMO_KINDS.some(k => kitOf(s).includes(k) && dryOf(W, s, k)) && magNear(s, LOOSE.reach, kitOf(s))) s.ai.press = true; } // (a weapon loose in reach, a body to take one off, or a magazine for a gun with no rounds: Grab, as a pilot does)
// an unarmed bot goes for the nearest weapon loose in the room, or a frozen body carrying one, where it is nearer than its crate (loose.js)
function spoils(s, crate) {
  const d = crate ? s.pos.distanceTo(crate) : Infinity, l = looseNear(s, d), o = lootNear(s, d), lp = l && los(s.pos, l.pos) ? l.pos : null, op = o && los(s.pos, o.pos) ? o.pos : null;
  return lp && op ? (s.pos.distanceToSquared(lp) <= s.pos.distanceToSquared(op) ? lp : op) : lp || op;
}
export function toCrate(s) {
  if (!unarmed(s) || s.zombie || s.orb) return false; const at = crateAt(W, s.army.side, _cr);
  // (the star goes back for its own arms, the rifle: constants.STAR)
  const near = !W.gravity && W.star !== s.id && spoils(s, at); if (near) { s.ai.goal = (s.ai.spoil || (s.ai.spoil = V3())).copy(near); s.ai.arrive = 1; seek(s, s.ai.goal, 1); return true; }
  if (!at) return false; const c = s.ai.cmd, z = GATE_Z[s.army.side], f = Math.sign(z);
  const goal = (s.ai.crate || (s.ai.crate = V3())).set(at.x, at.y, z - f * (R + 0.05)); s.ai.goal = goal; s.ai.arrive = CRATE.reach - 1;
  if (s.contact && s.contact.n.z * -f > 0.9 && Math.abs(s.pos.z - goal.z) < 1) { const d = s.pos.distanceTo(goal); if (d <= s.ai.arrive) noMove(c); else crawlOn(s, _cg.subVectors(goal, s.pos).divideScalar(d)); return true; } // on its own gate wall: along it
  seek(s, goal, s.ai.arrive); return true;
}
