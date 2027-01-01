// Soldier AI (targeting, movement through the star field), toon orders from a commander, and the
// enemy commander that assigns toon roles, chases what it sees and can be fooled.
// A bot's brain does one thing to the world: it fills in a command, the same one a pilot sends, and world.js applies it the same way. It reads what it likes and touches nothing.
import { wheelThink } from './mind/wheel.js';
import { GATE_Z, TUNE, STAR, PISTOL, RANGE } from './constants.js';
import { W, rand } from './ctx.js';
import { los, bodyInReach, BODY_REACH, CATCH_SPEED } from './physics.js';
import { isActive, aiAim } from './combat.js';
import { firearmOf, armsOf } from './weapons.js';
import { gravityThink } from './gravitybot.js';
import { copThink, roofThink } from './mind/cop.js';
import { runsFor, flagThink } from './mind/runner.js';
import { RUSH, botLine, swingStep, foldHands, faceBody, seek, coilStep, botTrim, settle, onOrdered, noMove } from './mind/steer.js';
import { nearestFoe, roomK, acquireTarget, because } from './mind/sense.js';
import { bladeWork, toCrate, gunner, lob, handToHand, crateHands, starHands, gunHands } from './mind/hands.js';
import { arenaGoal, lootGoal, meleeGoal, starGoal, aiArmyGoal } from './mind/goals.js';
import { toonGoal } from './mind/orders.js';
import { viaGap } from './mind/places.js';
import { swingFight } from './mind/sword.js';
import { thinksNew } from './mind/choose.js';
import { chooseTarget, FAR } from './mind/squad.js';
export { botCommand, holdPose, handBack, faceBody } from './mind/steer.js';
export { BOT_SWING, swingLevel, sweepKeys, swingFight } from './mind/sword.js';
export { coverPointForStar, onOcta } from './mind/places.js';
export { ORDER_NAMES, initOrders, giveOrder, updateMopUp } from './mind/orders.js';
export { commanderStep } from './mind/commander.js';

// how much slower or quicker an army shoots for a level of its own (createWorld's minds); one with none shoots as it always has
const paceOf = a => (a.level ? a.level.enemyReact : 1);
function brain(s, dt) {
  const c = s.ai.cmd;
  s.ai.cd -= dt;
  if (W.aimAssist && c.sight && (W.time > (s.ai.sightUntil || 0) || !s.ai.target || !isActive(s.ai.target) || c.swap)) c.sight = false;
  // thinking is too slow for this: a bot flying at someone reaches out the moment they are in reach
  if (W.arena && !s.hold && !s.heldBy && !s.fr.arms && !s.carry && !s.zombie && W.time - (s.ai.rushT ?? -9) < RUSH.reach && W.time >= (s.ai.clinchT || 0)) {
    const t = s.ai.target; if (t && isActive(t) && !t.heldBy && !t.hold && t.pos.distanceToSquared(s.pos) < BODY_REACH * BODY_REACH) { if (bodyInReach(s) === t) s.ai.press = true; s.ai.clinchT = W.time + 6; }
  }
  botLine(s);
  if (s.swing && !s.zombie) swingStep(s);
  foldHands(s);
  s.ai.think -= dt; if (s.ai.think > 0) return; s.ai.think = 0.28 + rand(0.14);
  s.ai.cmd.guard = false; // held only for as long as a think goes on asking for it
  s.ai.on = null; // (the star of an order, while this think's goal is that order's: toonGoal)
  if (s.zombie) {
    // no gun: find the nearest of the living and go for it, claws first
    const t = s.ai.target && isActive(s.ai.target) && W.time < (s.ai.retarget || 0) ? s.ai.target : nearestFoe(s); s.ai.target = t; s.ai.retarget = W.time + 2;
    faceBody(s);
    if (t && !s.fr.arms) bladeWork(s, t);
    const g = arenaGoal(s); s.ai.goal = g.goal; s.ai.arrive = g.arrive; seek(s, g.goal, g.arrive);
    return;
  }
  // weapon (a grapple is a struggle first: nobody gets a clean cut or shot in the first moment of one)
  const grappling = s.hold ? s.holdS : s.heldBy ? s.heldBy.holdS : null, armed = !s.fr.arms && !(grappling && !(s.hold || s.heldBy).full && W.time - grappling.t < 1.5);
  if (armed) {
    const cur = s.ai.target;
    const keep = cur === s.ai.threat ? 120 * roomK() : thinksNew(s) ? FAR : 65;
    const still = cur && !cur.full && cur.pos.distanceToSquared(s.pos) < keep * keep && los(s.pos, cur.pos);
    // (the old mind keeps an enemy for as long as it sees him; the new one looks round again now and then, knowing who its teammates are on)
    s.ai.target = thinksNew(s) ? (still && isActive(cur) && W.time < (s.ai.pickT || 0) ? cur : chooseTarget(s)) : still ? cur : acquireTarget(s);
  }
  if (s.ai.target) s.ai.sawT = W.time;
  faceBody(s); // (first: a crawl below goes by where this looks)
  const t = armed && s.ai.target;
  if (s.mount == null && toCrate(s)) { if (W.aimAssist) c.sight = false; because(s, 'rearm'); return; }
  if (W.guns && gunner(s)) { because(s, 'machine-gun'); return; }
  if (t) {
    t.lastSeen = W.time;
    const urgent = s.army.commander === 'ai' && Math.abs(t.pos.z - GATE_Z[s.army.side]) < 12; // someone on our gate: fire as fast as aiming allows
    if (lob(s, t)) { /* a grenade is on its way to the hand, or out of it */ }
    else if (!bladeWork(s, t) && s.ai.cd <= 0 && s.hand && (s.hand === firearmOf(W, s) || (W.star === s.id && s.hand === 'gun')) && !c.swap && s.staggerT <= W.time && t.pos.distanceTo(s.pos) <= (W.ranges && RANGE[s.hand] || Infinity) && aiAim(s, t, c)) {
      // (the battle's fire rate is a bot's too: it waits as much less, or more, between its shots)
      s.ai.cd = (W.star === s.id ? (s.hand === 'gun' ? 0 : (s.ai.perchShots = (s.ai.perchShots || 0) + 1, STAR.cd[0] + rand(STAR.cd[1]))) : (W.arena ? (TUNE.arenaCd[0] + rand(TUNE.arenaCd[1])) * (W.sv ? 0.55 : 1) * paceOf(s.army) : s.army.side === 0 && s.army.commander !== 'ai' ? (TUNE.ourCd[0] + rand(TUNE.ourCd[1])) * paceOf(s.army) : s.army.reaction * (s.army.level ? s.army.level.enemyReact : W.diff.enemyReact) * (1.8 + rand(1.4))) * (urgent ? 0.45 : 1)) / (W.fireRate || 1);
      if (W.handgun && s.hand === 'pistol') s.ai.cd *= PISTOL.pause[t.pos.distanceTo(s.pos) > PISTOL.far ? 1 : 0]; } // (a burst is three shots at once: it waits longer than a rifle's man does, and longer still at one far off)
  }
  if (handToHand(s) || s.block) { because(s, s.block ? 'in-block' : 'held'); if (!s.grab) c.grab = false; return; }
  const spoil = lootGoal(s); if (spoil) { because(s, 'fetch-blade'); s.ai.goal = spoil.goal; s.ai.arrive = spoil.arrive; seek(s, spoil.goal, spoil.arrive); return; }
  // movement
  const g = armsOf(W, s) === 'blades' && W.arena !== 'ctf' ? meleeGoal(s) : W.arena ? arenaGoal(s) : W.star === s.id ? (because(s, 'the-star'), starGoal(s)) : s.army.commander === 'human' ? toonGoal(s) : aiArmyGoal(s);
  if (g) { const via = W.arena ? null : viaGap(s.pos, g.goal, s.toon, s.army.commander === 'ai' ? s.army : null); if (via) { g.goal = via.clone(); g.arrive = 0; } s.ai.goal = g.goal; s.ai.arrive = g.arrive; s.ai.on = g.star || null; seek(s, g.goal, g.arrive); } else { because(s, 'nothing'); s.ai.goal = null; if (!s.grab) c.grab = false; }
}
function think(s, dt) {
  const c = s.ai.cmd;
  if (s.ai.keysOut) { s.ai.keysOut = false; c.move[0] = s.ai.keys[0]; c.move[1] = s.ai.keys[1]; } // the keys that picked a sweep were for that tick only
  brain(s, dt);
  crateHands(s);
  if (W.star === s.id) starHands(s);
  if (s.ai.coil) coilStep(s, dt);
  // knees up cannot push (world.applyCommand): a bot unfolds for the coil and the push, and folds again the tick after
  if (!W.gravity) { if (s.ai.coil || c.push) { if (c.tuck) s.ai.refold = true; c.tuck = false; } else if (s.ai.refold) { s.ai.refold = false; c.tuck = true; } }
  botTrim(s, dt); settle(s);
  // sliding along the star it was sent to, too fast to crawl: the hand closes on it, to stop or swing round it (swingStep), every tick, not a think at a time: a think late is off the star
  if (onOrdered(s) && !s.swing && !s.absorb && s.vel.lengthSq() > CATCH_SPEED * CATCH_SPEED && !bodyInReach(s)) c.grab = true; // (not with a body in reach: a grab closes on the nearest)
  swingFight(s);
  // a grip stays closed for as long as the button is down; a bot that means to hold on keeps it down
  if (s.ai.press || W.time < (s.ai.helpT || 0) || (s.hold && !s.ai.letGo)) c.grab = true; else if (s.ai.letGo) c.grab = false;
  s.ai.press = s.ai.letGo = false;
  c.autoCatch = !!s.ai.goal && !s.fr.legs; // it catches whatever it lands on when it is going somewhere, and pushes on from there
  if (s.mount != null) gunHands(s);
  if (W.hands && W.hands !== 'c' && c.fire && s.contact && (c.move[0] || c.move[1])) noMove(c); // where the hands that pull cannot shoot (world.js CRAWL), it stops for the shot and goes on after it
}
// a tick of a bot's mind. Its dice are its own, so whoever else is thinking, or whether anyone is, changes nothing for it, and nothing for the rules' dice
export function soldierThink(s, dt) {
  if (s.pilot != null || s.army.inert || s.puppet || s.far) return; // (a sandbox puppet does only what its ops say: sandbox.js)
  if (s.drives && W.car && W.car.bot === s.id) { wheelThink(s, dt); return; }
  const c = s.ai.cmd;
  if (s.nabbed || s.full || (W.gravity && s.dormant)) { c.fire = false; c.slash = false; if (s.nabbed && s.police && W.call) { const o = W.soldiers[W.call.id].pos, x = o.x - s.pos.x, y = o.y - s.pos.y, z = o.z - s.pos.z, l = Math.sqrt(x * x + y * y + z * z) || 1; c.aim[0] = x / l; c.aim[1] = y / l; c.aim[2] = z / l; c.slash = W.tick - (s.swingAt ?? -99) < 3; } s.ai.coil = null; c.charge = 0; c.grab = false; c.line = 0; noMove(c); return; }
  const dice = W.rng; W.rng = s.ai.rng; if (W.chase && s.cop) copThink(s, dt); else if (W.games && s.gamer) { if (runsFor(s)) flagThink(s); else roofThink(s); } else if (W.gravity) gravityThink(s, dt); else think(s, dt); W.rng = dice; // a room with gravity has a brain of its own: gravitybot.js
  if (s.heldBy) noMove(c); // held, the move keys would twist against the grip: bots do not twist (yet), and the keys they were flying with mean nothing there
}
