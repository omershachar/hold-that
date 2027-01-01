// The authoritative game state and its fixed-step update. Runs unchanged in a browser, in Node
// (tests, balance runs, the MCP agent interface) and on the multiplayer server: no DOM, no renderer,
// no Math.random.
//
//   const w = createWorld({ battle: 0, diff: 1, seats: [0, 0] }); // two humans on side 0
//   setCommand(w, pilotId, cmd);  // any time; edge actions are kept until the next step consumes them
//   step(w);                      // advances STEP seconds; w.events holds what happened
import * as THREE from 'three';
import { AMMO, TAKE, qFromUnit } from './constants.js';
import { GATE_Z, enemyGateZ, CORNERS, R, STEP, PUSH_MIN, PUSH_MAX, PILOT_CRAWL, CRAWL, HANDS, TRIM, FIRE_RATE, cleanFireRate, TAKEOVER_DELAY, TUNE, STAR, MASS, MAPS, DEFAULT_MAP, DEV_MAPS, BOX_MAPS, ARENAS, isArenaRoom, DUEL_START, GRAV, mapGravity, trimAccOf, mapGates, KICK_BUFFER, KICK_POWER, LINE, SWING, LEGS_THAW, ARMS, SPIN, HOLD, GUARD, H, V3, mulberry, quatFromUpFwd, dsin, dcos, dexp, sq, qAxisAngle, SBX, CROUCH, PRONE, SLIDE, DIVE, STAB } from './constants.js';
import { MOVES, giveMoves, gravityOf } from './moves.js';
import { jumpKey, canJump, jumped, tooEarly } from './jump.js';
import { edgeStep, pushOffLedge, edgeMix } from './ledge.js';
import { gloveOn } from './gloves.js';
import { sprintKey, legPace, legsHave, legsGo, notePace, carryPace } from './run.js';
import { battleDef, COMMAND_RANGE, OUR_ARMY, RIVAL_ARMY, DIFF, starLayout, sphereLayout, deepLayout, hullLayout, HULL, dojoLayout, cubeLayout, DOJO_BATTLES, MINOR_STAR, WAIST_GAPS, cleanBotRespawn, BOT_RESPAWN } from './battles.js';
import { LOADOUTS, STAR_LOADOUTS, GRAVITY_ARMS, DEFAULT_ARMS, WEAPONS, SLOTS, burstStep, issueLoadout, draw, stow, nextWeapon, lastWeapon, carries, grenadesOf, botHand, MIXED, isMixed, BARE } from './weapons.js';
import { cityLayout } from './city.js';
import { playgroundLayout } from './playground.js';
import { rooftopsLayout } from './rooftops.js';
import { penthouseLayout, FURNITURE } from './penthouse.js';
import { openLayout } from './opencity.js';
import { riverOn, riverStep } from './river.js';
import { towStep } from './tow.js';
import { carOn, startCar, carSeat, carStep, carMix } from './car.js';
import { seatKeys, seatStep, seatMix } from './seat.js';
import { startPeople, peopleStep, peopleMix } from './people.js';
import { startRobot, robotStep, robotMix } from './robot.js';
import { gorillaStep, gorillaStill, gorillaUse, gorillaMix } from './gorilla.js';
import { restsOn, restStep } from './far.js';
import { startHalls, hallsTick, hallsMix } from './halls.js';
import { brinkStep, brinkMix } from './brink.js';
import { gamesOn, startGames, gamesStep, gamesMix } from './games.js';
import { startChase, chaseStep, chaseMix, inHands } from './chase.js';
import { policeStep } from './police.js';
import { launch, leaveBlock } from './formation.js';
import { W, bind, rand, emit, log } from './ctx.js';
import { physicsStep, leavesFeet, lifted, loose, nearestSurface, isKick, wallKick, runsWalls, handsBrake, push, jumpUp, letGo, pushOffBody, kickTarget, kickOff, kickThrough, surfaceInReach, bodyInReach, nearestStar, grabBody, releaseBody, pushShare, overGate, crawlAxes, FACE_ON } from './physics.js';
import { isActive, freezePart, thawLegs, thawArms, castShot, eyeOf, lowerGuard } from './combat.js';
import { cleanAimAssist, aimAssistConfig, aimAssistHand, newAimAssistState, stepAimAssist } from './aimassist.js';
import { reclaim, canReclaim } from './crate.js';
import { faceBody, soldierThink, commanderStep, initOrders, giveOrder, updateMopUp, coverPointForStar, botCommand, handBack, ORDER_NAMES } from './ai.js';
import { signStep, signOrder } from './signs.js';
import { can, itemTable, itemsMix } from './items.js';
import { followCut, throwBlade, bladesStep, startArc, arcsStep } from './blade.js';
import { grenadesStep } from './grenade.js';
import { layMine, detonate } from './mine.js';
import { ammoStep, clipsOn, AMMO_KINDS } from './ammo.js';
import { looseStep } from './loose.js';
import { makeGuns, gunSeat, gunCheck, gunsStep, dismount, gunInReach } from './mg.js';
import { fireLine, releaseLine, ropeOn, linesStep, canLine } from './line.js';
import { landing, outOfRoll } from './gravity.js';
import { braceStep } from './brace.js';
import { twoStep, mainHand, twoHands, freeHanded, strikes, ropeHand, swordOut } from './twohand.js';
import { setupArena, arenaStep, arenaCheckWin, wakeForPilot, throwFlag, placeTargets, targetsStep } from './modes.js';
import { startAct, startKick, windupsStep, ACT_NAMES } from './windup.js';
import { sanitizeSbx, applySandbox, sandboxStep } from './sandbox.js';
import { stillBefore, stillAfter, stopped, setStill } from './stop.js';

const _v = V3(), _v2 = V3(), _v3 = V3(), _f = V3(), _r = V3(), _u = V3(), _n = V3(), _ae = V3(), _ad = V3(), _q = new THREE.Quaternion();
const wallFold = s => !!W.mv.wall && !!s.absorb && s.absorb.n.y < GRAV.footing; // (moves.js, wall) folded on a wall under gravity: the push out of it is as hard as it was charged, where a floating room's kick has no time to coil
const Y_FLIP = qAxisAngle(new THREE.Quaternion(), V3(0, 1, 0), Math.PI);
// a new world's bots stand as they will fight from the first tick (a cover army on The Deep feet first): faceBody only writes the command, which no tick has applied yet
const faceNow = s => { faceBody(s); const c = s.ai.cmd; s.q.fromArray(c.q).multiply(Y_FLIP); s.up.set(0, 1, 0).applyQuaternion(s.q); s.fwd.set(0, 0, 1).applyQuaternion(s.q); s.aim.fromArray(c.aim); };

export const emptyCommand = () => ({
  q: [0, 0, 0, 1],      // body orientation (camera frame: -Z forward, +Y head)
  aim: [0, 0, -1],      // unit look direction, world
  move: [0, 0],         // hand-over-hand intent on the surface you touch: [right, forward], each -1..1
  grab: false, fire: false, tuck: false,
  sprint: false,        // on footing, with the move keys forward: a sprint, where the room's moves have one (moves.js, run); nothing anywhere else
  sight: false,         // held: the firearm's sight is at the eye, and the shot tighter, in a world made with `sights`. What the page does with the picture and the pace is its own
  both: false,          // both hands on the sword, in weightless flight (twohand.js): the page sends it with grab while the sword is out
  charge: 0,            // how far the legs are coiled for a push, 0..1: for everyone else to see, the power is in the push
  autoCatch: true,      // catch any surface you arrive at; off: only while grab is held, or when arriving slowly
  loose: false,         // no surface keeps you unless grab is held: not a slow arrival either, nor the end of a fold or a crawl. Nothing under gravity
  trim: true,           // in the air, move fires the suit's trim jets; off: a flight is a straight line, nothing else
  left: null,           // his own hand, the sword's: true the left, false the right, null as he was (send it with every command: one that comes while a swing is under way counts only if it is still there when the swing ends). A soldier with no pilot is right-handed
  push: null,           // edge: { dir: [x,y,z], power: 0..1 } on the tick the push is released
  kick: 0,              // edge: kick where you look: 1 one foot, 2 both (a harder, slower one; sent while a one-foot kick is still on its way, that one becomes it). It lands after its wind-up on whoever is in reach then, or on the surface in front of you (KICK, windup.js)
  takeover: false,      // edge: jump into a toonmate once your own suit is out
  order: null,          // edge: { which: 0..4 | 'all', kind, star: index | -1 }
  thrust: false,        // with slash: struck forward: out of a raised guard (guard held too) the stab; else with both hands the long strike from over the head (blade.startArc)
  slash: false,         // edge: cut with the ice blade where you look, drawing it if it is on your back (the Drift: claw)
  throw: false,         // edge: throw the blade where you look (carrying a flag: throw the flag)
  swap: false,          // edge: put the next weapon you carry in your hand
  stow: false,          // edge: put the weapon away, both hands free; again, take it back out
  line: 0,              // the ropes, while held: -1 left hand, 1 right hand, 2 both, 0 none
  guardAt: null,        // with guard: the side the blade is held against, [right, up] as you look: it lies square to that, across a cut that sweeps along it. null: as it was held last
  guard: false,         // held: the blade up in front of you. It stops shots, cuts and throws from where you look; in its first moment it sends a shot back and parries a cut
  slot: 0,              // edge: put the weapon at this place in SLOTS in your hand (1 gun, 2 blade, 3 M24, 4 grenades, 5 handgun), as the swap does and no faster; 0 none. One you do not carry is refused
  last: false,          // edge: put the weapon you held before this one back in your hand; with none before it, the next one, as swap
  soft: false,          // with fire, a grenade in the hand: a short, soft throw
  reload: false,        // held, a world with magazines (ammo.js): pressed, the firearm in your hand is changed to your fullest spare magazine and the old one goes on the belt (a spare with no more in it than the one in the weapon, a full one too: when a tap is let go, so that a hold only moves rounds); pressed again before it is out, it is dropped, which is quicker; held on, rounds move from your emptiest magazine into your fullest
  use: false,           // edge, the action: take the machine gun within reach, and leave the one you are on. Nothing where no gun is
  arm: null,            // edge: a loadout id. A mixed battle deals every suit its arms: there it does nothing. Refused anywhere else
  lay: false,           // edge, a battle with mines only: lay one on the surface you touch (mine.js). Nowhere else it is nothing
  detonate: false,      // edge, a battle with mines only: set off every mine you laid that is armed, wherever you are
  slab: false,          // held: the Slab is up in the left hand, where that hand is free (slabUp). It is seen and does nothing else
  sbx: null,            // edge, a world of your own only (createWorld's sandbox, or its own): a list of ops that spawn, remove and set things (sandbox.js). Refused anywhere else
});
export const EDGES = ['push', 'kick', 'takeover', 'order', 'slash', 'throw', 'swap', 'stow', 'slot', 'last', 'use', 'take', 'arm', 'sbx', 'lay', 'detonate'];

// Commands may come from a network peer or an agent: never trust their shape. Every field is coerced to
// a finite value in range, and a malformed command degrades to "do nothing" rather than throwing
const UNIT = 1e-9; // already a unit: left as it came, so a command replays to the last bit
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
function unitVec(a, d) {
  if (!Array.isArray(a) || a.length !== 3) return d.slice();
  const x = num(a[0]), y = num(a[1]), z = num(a[2]), l = Math.hypot(x, y, z); // (finite parts near Number.MAX_VALUE make an infinite length, and dividing by it a zero vector)
  return l > 1e-6 && Number.isFinite(l) ? (Math.abs(l - 1) < UNIT ? [x, y, z] : [x / l, y / l, z / l]) : d.slice();
}
const unit2 = (x, y) => { const l = Math.hypot(x, y); return Math.abs(l - 1) < 1e-9 ? [x, y] : [x / l, y / l]; };
export function sanitizeCommand(raw) {
  const c = emptyCommand(); if (!raw || typeof raw !== 'object') return c;
  if (Array.isArray(raw.q) && raw.q.length === 4) { const q = raw.q.map(v => num(v)), l = Math.hypot(...q); if (l > 1e-6 && Number.isFinite(l)) c.q = Math.abs(l - 1) < UNIT ? q : q.map(v => v / l); }
  c.aim = unitVec(raw.aim, c.aim);
  if (Array.isArray(raw.move)) { const x = Math.max(-1, Math.min(1, num(raw.move[0]))), y = Math.max(-1, Math.min(1, num(raw.move[1]))); c.move = [x, y]; }
  c.grab = !!raw.grab; c.sprint = !!raw.sprint; c.both = !!raw.both; c.thrust = !!raw.thrust; c.fire = !!raw.fire; c.sight = !!raw.sight; c.soft = !!raw.soft; c.tuck = !!raw.tuck; c.autoCatch = raw.autoCatch !== false; c.loose = !!raw.loose; c.trim = raw.trim !== false; c.left = typeof raw.left === 'boolean' ? raw.left : null; c.charge = Math.max(0, Math.min(1, num(raw.charge)));
  if (raw.push && typeof raw.push === 'object') c.push = { dir: unitVec(raw.push.dir, c.aim), power: Math.max(0, Math.min(1, num(raw.push.power))), kick: !!raw.push.kick, body: !!raw.push.body };
  c.kick = raw.kick === 1 || raw.kick === 2 ? raw.kick : 0; c.takeover = !!raw.takeover; c.slash = !!raw.slash; c.throw = !!raw.throw; c.swap = !!raw.swap; c.stow = !!raw.stow; c.guard = !!raw.guard; c.guardAt = Array.isArray(raw.guardAt) && Math.hypot(num(raw.guardAt[0]), num(raw.guardAt[1])) > 0.1 ? unit2(num(raw.guardAt[0]), num(raw.guardAt[1])) : null; c.line = raw.line === 1 || raw.line === -1 || raw.line === 2 ? raw.line : 0;
  c.slot = Number.isInteger(raw.slot) && raw.slot >= 1 && raw.slot <= SLOTS.length ? raw.slot : 0; c.last = !!raw.last; c.use = !!raw.use; c.reload = !!raw.reload; c.lay = !!raw.lay; c.detonate = !!raw.detonate;
  if (typeof raw.arm === 'string' && Object.hasOwn(LOADOUTS, raw.arm)) c.arm = raw.arm;
  c.slab = raw.slab === true; if (raw.sbx != null) c.sbx = sanitizeSbx(raw.sbx);
  const o = raw.order;
  if (o && typeof o === 'object' && typeof o.kind === 'string' && Object.hasOwn(ORDER_NAMES, o.kind) && (o.which === 'all' || (Number.isInteger(o.which) && o.which >= 0 && o.which < 5)))
    c.order = { which: o.which, kind: o.kind, star: Number.isInteger(o.star) ? o.star : -1 };
  return c;
}

// (the rarer fields of a suit, given one by one after the rest: with more than 128 in one literal the engine makes the slow kind of object at once)
const SUIT_RARE = ['kickT', 'takeT', 'twoT', 'arcEnd', 'pilotBackAt', 'respawns', 'ownTurn', 'home', 'backAt', 'hop', 'ledgeT', 'slide', 'slideCd', 'riseT', 'wantCrouch', 'crouchTap', 'dive', 'sprintWas', 'braking'];
export function makeSoldier(w, army, toon, idx) {
  const s = {
    id: w.soldiers.length, army, toon, idx, pilot: null,
    pos: V3(), vel: V3(), q: new THREE.Quaternion(), up: V3(0, 1, 0), fwd: V3(0, 0, -1), aim: V3(0, 0, -1),
    mass: MASS, spin: V3(), bv: V3(), charge: 0, load: 0, hold: null, heldBy: null, holdQ: null,
    blade: true, grenades: 0, mines: 0, slashCd: 0, clawCd: 1, zombie: false, brute: false, armor: 0, dormant: false, carry: null,
    shieldT: -99, respawnAt: null, shatterAt: null, reviveT: 0,
    fr: { head: false, torso: false, arms: false, legs: false }, full: false, disabled: false, outT: null, hitT: -99,
    guardG: [1, 0], riposteT: -1e9, stowed: false, legsTuck: false, prone: false, tuckT: 0, noProne: false, tuckWas: false, handWas: null, prev: null, mount: null, latched: false, crateT: -1e9, spiked: false, lives: 0, line: null, line2: null, hookedBy: null, whip: null, lines: LINE.budget, gas: GRAV.gas, pulling: 0, handT: [0, 0], handWait: [false, false], stunT: -1, hit: null, roll: null, rollTry: -1e9, rollCd: 0, smallT: -1, wasTuck: false, reel: 0, /* a room with gravity: gravity.js */ trim: TRIM.budget, trimming: false, orb: false, hand: null, I: SPIN.normal, tq: new THREE.Quaternion(), absorb: null, swing: null, block: null, holdS: null, staggerT: -99, guard: false, guardT: -99, guardDownT: -99, guardCd: -99, wasGuard: false, clashT: -1, windT: -1, arc: null, cutT: -1, sweepT: -1, cutAim: null, kickBuf: null, unlinkT: -99, gripT: -99, braceT: -1, clearOf: null, swingT: -99, tucked: false, crouched: false, grab: false, wantGrab: false, autoCatch: false, crawl: null, crawlT: 0, busyT: -99, contact: null, contactT: 0, pushCd: 0, driftT: 0, fireCd: 0,
    windup: null,
    // every field a battle may give a suit or its brain is here from the start, undefined till it is set: fields added one by one in play made dozens of kinds of the same object,
    // and the engine read all of them slowly (80 suits: 0.75 ms a step, 0.40 with them here). A new field goes in these lists too
    police: undefined, nabbed: undefined, swingAt: undefined, jailed: undefined, farT: undefined, askedT: undefined, signT: undefined, armsT0: undefined, armsWas: undefined, arms: undefined, lootT: undefined, peel: undefined,
    wasGrab: false, wasLine: 0, crawlHeld: null, // what the last command held: an edge is a change from it
    lastSeen: -99, kills: 0, shots: 0, pushes: 0,
    // a bot's brain writes cmd, the same command a pilot sends, and has its own dice, so a person in the next seat changes nobody's luck
    ai: { level: null, think: 0, cd: 1, target: null, goal: null, cutAt: undefined, folding: undefined, jet: undefined, parry: undefined, letGo: undefined, press: undefined, on: undefined, why: undefined, stuck: undefined, lastD: undefined, looks: undefined, blind: undefined, way: undefined, chain: undefined, refold: undefined, jetting: undefined, jetDir: undefined, aimWhy: undefined, sawT: undefined, lob: undefined, reach: undefined, crowdT: undefined, signedTarget: undefined, brake: undefined, holding: undefined, holdT: undefined, spoil: undefined, nudge: undefined, noWay: undefined, signedStar: undefined, lockLead: undefined, lockHold: undefined, odd: undefined, oddWhy: undefined, clinchT: undefined, swungT0: undefined, heldT0: undefined, guardUp: undefined, chainT0: undefined, chainGo: undefined, followT0: undefined, followGo: undefined, keys: undefined, keysOut: undefined, pickT: undefined, duck: undefined, spot: undefined, spotStar: undefined, spotT: undefined, duckStar: undefined, wayTo: undefined, wayT: undefined, crate: undefined, waitT: undefined, clinchOn: undefined, clinchFrom: undefined, clinchSeen: undefined, gunGoal: undefined, gunOn: undefined, gunT: undefined, gunAt: undefined, gunErr: undefined, burstT: undefined, huntStar: undefined, hunt: undefined, huntT: undefined, chargeT: undefined, rushT: undefined, lineT: undefined, lineFor: undefined, f: undefined, pushSpeed: undefined, retarget: undefined, arrive: 2.4, role: 'hold', star: null, threat: null, threatT: -99, cmd: botCommand(), rng: mulberry(Math.imul((w.seed >>> 0) + w.soldiers.length + 1, 0x9E3779B1)) },
  };
  for (const k of SUIT_RARE) s[k] = undefined; s.run = null; /* a run along a wall: { n, t } (physics.meetWall) */ s.lefty = false; /* his own hand is the left: twohand.mainHand */ s.sprints = false; s.pace = 0; s.paceK = 0; /* on his feet: run.js */ s.wind = 1; s.windT = 0; s.winded = false; /* his breath */ s.ledge = s.kerb = s.glove = null; /* an edge he goes over, a step, gloves on a wall: ledge.js, gloves.js */ return s;
}
export function makeArmy(w, def, id, side, commander) {
  const a = { id, side, commander, name: def.name, short: def.short || def.name.replace(' Army', ''), color: def.color, soldiers: [], toons: [[], [], [], [], []],
    accuracy: def.accuracy || 0.6, reaction: def.reaction || 0.8, doctrine: def.doctrine || 'cover', preset: def.preset, inert: def.preset === 'dummy' || def.preset === 'targets',
    orders: null, lead: null, mopUp: null, level: (w.minds && w.minds[side] && DIFF[w.minds[side].level]) || null, mind: (w.minds && w.minds[side] && MINDS.includes(w.minds[side].mind) && w.minds[side].mind) || w.mind || MINDS[0],
    cmd: { t: 0, intel: V3(), intelN: 0, intelT: -99, guardsOut: false, guardsLogT: -99, toons: [{}, {}, {}, {}, {}] } };
  w.armies.push(a); return a;
}
function spawnArmy(w, a, count) {
  for (let i = 0; i < count; i++) { const toon = Math.floor(i / 8), idx = i % 8; const s = makeSoldier(w, a, toon, idx); issueLoadout(s, w); a.soldiers.push(s); a.toons[toon].push(s); w.soldiers.push(s); }
}
export function placeAtGateWall(s, z, i, spreadScale = 1) {
  const col = i % 8, row = Math.floor(i / 8); const ys = [-8.6, -11.4, 6.4, 9.2, 12.0], st = W.starts && W.starts[z > 0 ? 0 : 1];
  if (st) { const sp = 2.8; s.pos.set(st[0] + (col - 3.5) * sp, st[1] + R + 0.02, st[2] + Math.sign(z) * row * sp); s.vel.set(0, 0, 0); s.grab = true; return; } // a map with starts of its own (the City): standing on the ground there, in rows of eight
  s.pos.set((col - 3.5) * 2.8 * spreadScale, ys[row] * spreadScale, z - Math.sign(z) * (R + 0.05));
  s.vel.set(0, 0, 0); s.grab = true;
}
export const newStats = () => ({ snags: 0, ropeCuts: 0, slams: 0, lines: 0, whips: 0, whipCuts: 0, trimmed: 0, kicks: 0, swings: 0, draws: 0, pickups: 0, shots: 0, hits: 0, parts: { head: 0, torso: 0, arms: 0, legs: 0 }, kills: 0, absorbed: 0, orders: 0, pushes: 0, friendly: 0, takeovers: 0, maxPush: 0,
  cuts: 0, throws: 0, bladeHits: 0, catches: 0, blocks: 0, parries: 0, carried: 0, captures: 0, returns: 0, revives: 0, drifters: 0 });

// the army a side's humans command (the first human-commanded army on that side)
const MIND_PRESETS = ['gate', 'setup'], MIND_DOCTRINES = ['line', 'cover'], MINDS = ['old', 'new', 'squad'];
const LED_ARMY = { accuracy: 0.6, reaction: 0.8, preset: 'gate', doctrine: 'line' }; // (the first drill's army: battles.BATTLES[0])
export const humanArmy = (w, side) => w.armies.find(a => a.side === side && a.commander === 'human') || null;

// an army with a commander takes its places: at its gate wall, or already on its stars. ai: which of its side's armies it is. f: 1 for side 1, which these places were written for, -1 for side 0, its mirror
function deploy(w, a, ai, n, training) {
  const map = w.map, f = a.side === 1 ? 1 : -1;
  a.toons.forEach((toon, t) => toon.forEach(s => { s.ai.role = a.preset === 'setup' ? (t === 0 ? 'guard' : t < 4 ? 'hold' : 'advance') : (t === 0 && n > 0 && !training ? 'guard' : 'advance'); }));
  if (a.preset === 'gate') {
    a.soldiers.forEach((s, i) => placeAtGateWall(s, GATE_Z[a.side], i, 1 + ai * 0.4)); if (ai > 0) a.soldiers.forEach(s => { s.pos.y += 12; });
    a.soldiers.forEach(s => { s.ai.waitT = 2 + s.toon * 6 + rand(2); }); // toons come off the wall in waves
    // (the new mind does not stand in rows in the open till its wave goes: every squad leaves the wall at once for a star by its own gate, and crosses when its wave is due: commander.js nextStar)
    if (a.mind !== 'old') { a.soldiers.forEach(s => { s.ai.waitT = 2.1 + (s.ai.waitT - 2 - s.toon * 6) * 0.6; }); a.cmd.toons.forEach((T, t) => { T.wave = 2 + t * 6; }); }
  } else if (a.preset === 'targets') placeTargets(w, a, new Set(w.armies[0].orders.map(o => o.star)));
  else if (a.preset === 'dummy') {
    // the targets are orbs flying about the room: dark with red seams, lit by a hit, dark again soon after. You can shoot them, kick off them, or hold one as a shield
    const spots = [[-9, 6, 40], [10, -3, 34], [-3, -13, 28], [14, 12, 20], [-16, 2, 12]], k = H / 60;
    a.soldiers.forEach((s, i) => { s.orb = true; s.blade = false; s.hand = null; s.pos.set(spots[i][0] * k, spots[i][1] * k, spots[i][2] * k); const u = i * 2.4 + 0.7, c = 1.2 + i * 0.2; s.vel.set(dcos(u) * c, dsin(u) * c, dcos(u * 1.7) * c); });
  } else {
    // (an army that set up first holds what its guns reach from the middle: all of a 120 m room, the forward half of a bigger one)
    const owned = w.cover.filter(st => st.c.z * f > -60).sort((x, y) => (x.c.z - y.c.z) * f);
    // on The Deep the front is the waist's gaps: a star beside each. Anywhere else, the furthest forward
    const forward = map === 'deep' ? WAIST_GAPS.map(([x, y]) => nearestStar(V3(x, y, -8 * f))) : w.cover.filter(st => st.c.z * f < (n === 2 ? 5 : 12)).sort((x, y) => (y.c.z - x.c.z) * f);
    a.toons.forEach((toon, t) => {
      const st = t === 0 ? nearestStar(V3(0, 0, (GATE_Z[1] + 14) * f)) : t < 3 ? owned[(t * 2) % owned.length] : forward[(t - 3) % forward.length];
      toon.forEach((s, i) => { s.pos.copy(coverPointForStar(st, GATE_Z[1 - a.side], i)); s.vel.set(0, 0, 0); s.grab = true; s.ai.star = st; });
      a.cmd.toons[t] = { star: st, assignedT: 0, settledT: 0 };
    });
  }
  if (!a.inert) a.soldiers.forEach(s => { s.ai.cd = 1.5 + rand(2.5); s.ai.think = rand(1.5); faceNow(s); });
}

// battle: 0..2, 'train', 'versus', or an arena mode ('duel', 'tdm', 'ctf', 'survival'). seats: one entry per
// human pilot, the side it plays (0 or 1). `pilots: n` is shorthand for n seats on side 0; 0 pilots is an all-AI
// battle (attract mode, balance runs). team: arena modes only, the size of each side (default: the mode's).
// botRespawn: seconds a frozen bot stays out in a duel, tdm or ctf (battles.BOT_RESPAWN, BOT_RESPAWN.out when unset); a pilot keeps the mode's respawn.
// grenades: true gives every soldier, bots too, grenades on top of his loadout (weapons.withGrenades; w.grenadesOn only where it is true: anything else is nothing).
// fireRate: how fast the guns fire, times Normal (constants.FIRE_RATE: the flash gun, the M24 and the machine gun; w.fireRate only where it is one of the rates and not 1).
// mines: true gives every soldier, bots too, MINE.carry mines (mine.js; w.minesOn only where it is true). Off everywhere unless chosen: a world without them is as it was
// guns: a sandbox world only: machine guns of its own, [{ pos: [x, y, z], up: [x, y, z] }], in any room.
// sandbox: true makes a battle of your own that the command's `sbx` changes (sandbox.js). A page's alone: a room server never passes it
// own: true is any other battle of your own, played as it is, whose player may still change it the same way from his watch (freeze everyone, a bot more, no clock): w.own. A page's alone too
// minds: [side 0, side 1], each { level: 0..2, preset: 'gate' | 'setup', doctrine: 'line' | 'cover', mind: 'old' | 'new' } or null: that side's own level (its skill, not the other's handicap) and, in a drill, how its commander fights.
// mind: how its bots choose: 'old' each for himself, the nearest first; 'new' by scores and as a squad (mind/squad.js).
// In a drill with no pilot a mind for side 0 also gives it a commander, so bots fight bots. Unset: every battle is as it was
// mind: 'new' or 'old', how both sides' bots choose where `minds` does not say, and nothing else (no commander for side 0). The game asks for 'new' by name (index.js GAME_MIND); a world that does not say has the old one, so every recording made before plays on as it was
// targets: the Command Range only (battle 'command'): how many target suits stand in it, 1 to COMMAND_RANGE.most (COMMAND_RANGE.targets when unset)
// home: the Penthouse only (penthouse.js): a list of the pieces that stand in it, by name. Unset: the room is empty
export function createWorld({ battle = 0, diff = 1, pilots = 1, seats, seed, team, map = DEFAULT_MAP, arms, lines = true, gravity, sandbox = false, own = false, star = false, botRespawn, fireRate, grenades, mines, guns, ammo, targets, minds, mind, hands = false, brace = false, prone = false, crouch = false, stance = false, freeHands = false, handgun = false, shotgun = false, ranges = false, pace = false, sights = false, clips = false, longsword = false, items = null, roll = false, reelRope = false, wallMoves = false, moves, gloves = false, wind = false, rough = false, chase = false, games = false, car = false, people = false, robot = false, footwork = false, halls = false, brink = false, great = false, home = null, blade, aimAssist = null } = {}) {
  const def = battleDef(battle); if (typeof map !== 'string' || !(Object.hasOwn(MAPS, map) || Object.hasOwn(DEV_MAPS, map) && (DOJO_BATTLES.includes(battle) || isArenaRoom(map)))) map = DEFAULT_MAP;
  if (battle === 'survival' && isArenaRoom(map)) map = DEFAULT_MAP; // the Drift's fort and vents are made for the first four rooms
  if ((map === 'city' || map === 'playground' || map === 'rooftops' || map === 'opencity' || map === 'penthouse') && battle !== 'duel') map = DEFAULT_MAP; // the city and the playground too: they are for moving about in
  // a room with gravity issues blades only (GRAVITY_ARMS), unless it is told its arms
  const heavy = mapGravity(map) > 0; if (typeof arms !== 'string' || !Object.hasOwn(LOADOUTS, arms)) arms = heavy ? GRAVITY_ARMS : DEFAULT_ARMS;
  if (LOADOUTS[arms] && LOADOUTS[arms].mixed && sandbox === true) arms = heavy ? GRAVITY_ARMS : DEFAULT_ARMS; // a sandbox changes the world's one loadout (rearm): no mixed battle there
  const training = battle === 'train', versus = !!def.versus, arena = def.arena || null;
  seats = Array.isArray(seats) ? seats.map(x => (x === 1 && (versus || arena) ? 1 : 0)) : Array(Math.max(0, pilots | 0)).fill(0);
  const w = bind({
    battle, map, blade: typeof blade === 'number' && blade >= 0.2 && blade <= 1.5 ? blade : 0, round: !BOX_MAPS.includes(map), arms, lines: lines === 'endless' ? 'endless' : lines !== false, gravity: typeof gravity === 'number' && gravity >= 0 && gravity <= GRAV.most ? gravity : gravityOf({ map, moves }), /* m/s2 down -Y: the room's or its row's, unless the world is given its own */ blocks: [], timeLimit: TUNE.timeLimit * (map === 'deep' ? 1.5 : 1), training, versus, arena, def, diff: DIFF[diff] || DIFF[1], diffIdx: DIFF[diff] ? diff : 1,
    time: 0, tick: 0, seed: seed ?? def.seed * 7919 + 1, events: [],
    soldiers: [], armies: [], stars: [], enemyCache: new Map(), pilots: [],
    gates: [newGate(), newGate()], lastFreezeT: 0, lastWinCheck: 0, result: null, called: null,
    blades: [], bladeSeq: 0, grenades: [], grenadeSeq: 0, mines: [], mineSeq: 0, loose: [], looseSeq: 0, mags: [], magSeq: 0, score: null, flags: null, sv: null, vents: null, team: team ?? null, sandbox: sandbox === true, star: null,
  });
  if (Array.isArray(minds)) w.minds = [0, 1].map(i => (minds[i] && typeof minds[i] === 'object' ? minds[i] : null));
  if (MINDS.includes(mind)) w.mind = mind;
  if (crouch === true) w.crouch = true; // today's sword and the crouch: what a blade meets is the drawn body, a sword or a wall (touch.js), and Tuck with something under a player lowers him (applyCommand). Everything the game makes asks for it by name (its battles, the title, rooms, agents, the Bot Lab, the tools that measure bots); a world that does not say has none, so every recording made before plays on as it was
  if (stance === true) w.stance = true; // toggle crouch, hold-to-prone, run-cancels-crouch/prone (with get-up slowdown), and crouch-slide while running under gravity
  if (freeHands === true) w.freeHands = true; // empty hands are free hands, however they came to be empty (twohand.js handsFree). Everything the game makes asks for it by name; a world that does not say gives it to a weapon on its clip alone, so every recording made before plays on
  if (handgun === true) w.handgun = true; // the handgun is in All weapons and in what a mixed battle deals (weapons.js). Everything the game makes asks for it by name; a world that does not say has the lists from before it, so every recording made before plays on
  // the weapons since 2026-12-30 (constants.GAME_GUNS says what each is). Everything the game makes asks for them by name; a world that does not say has none, so every recording made before plays on
  if (shotgun === true) w.shotgun = true;
  if (ranges === true) w.ranges = true;
  if (pace === true) w.pace = true;
  if (sights === true) w.sights = true;
  if (aimAssist) { const aa = cleanAimAssist(aimAssist); if (aa) w.aimAssist = aa; }
  if (clips === true) w.clips = true;
  if (longsword === true) w.longsword = true; // the longsword (constants.LONG)
  if (Array.isArray(items)) w.items = itemTable(items); // swords as data, one a soldier (items.js): a list of them, which may be empty. A world that does not say has none, so every recording made before plays on
  if (roll === true) w.roll = true; // the landing roll (gravity.landRoll): Tuck held at a fast landing under gravity. Everything the game makes asks for it by name; a world that does not say lands as it always did, so every recording made before plays on
  if (reelRope === true && w.gravity > 0) w.reelRope = true; // the rope that winds (gravity.reelRope), under gravity too, the weightless rooms': it winds by itself and keeps the angular momentum about its anchor. The City asks for it by name; a world that does not say has the rope gravity always had, so every recording made before plays on
  if (wallMoves === true) w.wallMoves = true; // the floating rooms' moves at a wall, under gravity (moves.js, wall): the fold with no Grab and the kick through it, the whole push off a wall, a rope kept through a pivot. A world that does not ask plays and hashes as it always did
  if (typeof moves === 'string' && Object.hasOwn(MOVES, moves)) w.moves = moves; // a row of moves.js by its name, for a world with gravity, in place of its map's own
  if (gloves === true) w.gloves = true; // grip gloves for everybody (gloves.js): they do something only in a room whose row has a grip, where a bare hand holds no wall
  giveMoves(w); // w.mv: how a body moves here (after the options it reads)
  if (rough === true) w.rough = true; // the chase since 2026-12-29: each of the three who pin him down takes the place nearest to him and the rest stand back (chase.js, pinPlaces), and a sword knocked out of a hand flies where there is room for it (blade.js, roomFor), never off the wall behind him back into his hand. The chase asks for it by name; a world that does not say throws it straight along the blow, so every recording made before plays on
  if (footwork === true) w.footwork = true; // a policeman in the chase fights on his feet (mind/cop.js, onFoot): in to cut and out again, round you, back from your blade, in when it is spent. The chase asks for it by name; a world that does not say has them walk straight in, so every recording made before plays on
  if (wind === true && w.mv.run) w.wind = true; // nobody sprints for ever (run.js, breathe). The game's own street, city and chase ask for it by name; a world that does not say sprints as long as the key is held, so every recording made before plays on
  if (prone === true) w.prone = true; // lying flat (proneRule): off in every world that does not ask, and a world that does not ask hashes and plays as it always did
  if (brace === true) w.brace = true; // the brace draft (brace.js): off in every world that does not ask, and a world that does not ask hashes and plays as it always did
  if (hands === true || HANDS.includes(hands)) w.hands = hands === true ? 'a' : hands; // the hands rule, one of its ways by letter (CRAWL; true is the first): the game asks for it by name, a world that does not say crawls as it always did, so every recording made before plays on
  w.rng = mulberry(w.seed); if (grenades === true) w.grenadesOn = true; if (mines === true) w.minesOn = true; if (own === true) w.own = true;
  if (cleanFireRate(fireRate) !== 1) w.fireRate = fireRate;
  if (Number.isInteger(ammo) && ammo >= 0 && ammo <= AMMO.most && !heavy) w.ammo = ammo; // magazines (ammo.js): the spares a suit is issued. Anything else: endless, and nothing of it in the hash or on the wire
  if (LOADOUTS[arms] && LOADOUTS[arms].mixed && !seats.length && (star === true || (star && typeof star === 'object'))) w.byPlace = true; // a mixed world made for a star (the showreel's): arms by place, as recorded (weapons.MIXED.place)
  const wl = map === 'city' ? cityLayout(w.seed) : map === 'playground' ? playgroundLayout(w.seed, !!chase) : map === 'rooftops' ? rooftopsLayout(w.seed) : map === 'opencity' ? openLayout(w.seed, halls === true && seats.length === 1, brink === true && w.gravity > 0, great === true && brink === true && w.gravity > 0) : map === 'penthouse' ? penthouseLayout(home) : null; if (brink === true && map === 'opencity' && w.gravity > 0) { w.brink = true; if (great === true) w.great = true; } if (restsOn(map)) w.rests = true; if (!mapGates(map)) w.noGates = true; // (no opening in the room's walls)
  if (wl) { w.starts = wl.starts; Object.defineProperty(w, 'groundAt', { value: wl.ground, enumerable: false, configurable: true }); }
  if (w.great) Object.defineProperty(w, 'greatAt', { value: wl.boxes.findIndex(b => b[6] === 'land'), enumerable: false, configurable: true }); // (where greattree.js's boxes begin)
  const octa = ([x, y, z, s], i) => { const c = V3(x, y, z), h = V3(s, s, s); return { i, c, h, min: c.clone().sub(h), max: c.clone().add(h), s, minor: s < MINOR_STAR }; };
  if (isArenaRoom(map) && ARENAS[map].stars) { const A = ARENAS[map], n = A.stars.length; w.stars = A.stars.map(octa).concat((A.pieces || []).map(([x, y, z, sx, sy, sz], j) => { const c = V3(x, y, z), h = V3(sx / 2, sy / 2, sz / 2); return { i: n + j, c, h, min: c.clone().sub(h), max: c.clone().add(h) }; })); } // (an arena of rocks: octahedra as the Sphere's stars, [x, y, z, half-diagonal], with any boxes after them)
  else if (map === 'hull') { const hl = hullLayout(), n = hl.stars.length; w.stars = hl.stars.map(octa).concat(hl.pieces.map(([x, y, z, sx, sy, sz, part], j) => { const c = V3(x, y, z), h = V3(sx / 2, sy / 2, sz / 2), st = { i: n + j, c, h, min: c.clone().sub(h), max: c.clone().add(h), part }; if (HULL.deck.includes(part)) st.minor = true; return st; })); }
  else w.stars = w.round
    ? (map === 'deep' ? deepLayout : sphereLayout)(def.stars, def.seed).map(([x, y, z, s], i) => { const c = V3(x, y, z), h = V3(s, s, s); return { i, c, h, min: c.clone().sub(h), max: c.clone().add(h), s, minor: s < MINOR_STAR }; })
    : (wl ? wl.boxes : (map === 'dojo' ? dojoLayout : map === 'cube' ? cubeLayout : isArenaRoom(map) ? () => ARENAS[map].pieces : starLayout)(def.stars, def.seed)).map(([x, y, z, sx, sy, sz, part, seat], i) => { const c = V3(x, y, z), h = V3(sx / 2, sy / 2, sz / 2), st = { i, c, h, min: c.clone().sub(h), max: c.clone().add(h) }; if (part) st.part = part; if (part === 'ground' || part === 'quay') st.minor = true; if (seat !== undefined) st.seat = seat; if (Object.hasOwn(FURNITURE, part)) st.piece = true; return st; });
  if (wl && wl.boxes.some(b => b[7] !== undefined)) w.seats = w.stars.filter(st => st.seat !== undefined).map(st => st.i); // (a room with a place to sit in it from the start: the penthouse's couch)
  if (chase && (map === 'playground' || map === 'opencity') && w.gravity > 0) startChase(w, chase, seats.length, games === true && gamesOn(map)); // the police are after the player (chase.js); a world that does not ask has none of it
  w.cover = w.stars.filter(st => !st.minor); // what an army can hold; the rest are handholds
  if (map === 'hull' && HULL.guns.length) w.guns = makeGuns(HULL.guns); // the machine guns (mg.js): only a map that places some has the list
  else if (w.sandbox && Array.isArray(guns)) { const l = guns.slice(0, 4).filter(g => g && [g.pos, g.up].every(a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite)) && Math.hypot(...g.up) > 0.1); if (l.length) w.guns = makeGuns(l); } // (a staged battle puts its own where it likes)
  if (arena) {
    // (only a world it took effect in has botRespawn, as it was set; botOut is what modes.arenaOut keeps a bot out for, BOT_RESPAWN.out when the battle does not say and the room is weightless)
    // (a duel's one foe is never kept out by default: it would be BOT_RESPAWN.out with nobody to fight)
    const br = cleanBotRespawn(botRespawn), out = br ?? (w.gravity > 0 || def.team === 1 ? null : BOT_RESPAWN.out); if (def.respawn != null && out != null) { w.botOut = out; if (br != null) w.botRespawn = br; }
    setupArena(w, def, seats, team);
    for (const side of seats) addPilot(w, side, { atGate: arena !== 'survival' });
    if (map === 'penthouse') for (const s of w.soldiers) { (w.ownArms || (w.ownArms = {}))[s.id] = { arms: BARE, hand: null }; issueLoadout(s, w); } // (at home nobody has a weapon, nor is issued one)
    castStar(w, star);
    if ((car === true || car === 'shared') && carOn(map) && w.gravity > 0) startCar(w, car === 'shared'); // the police's flying car stands there empty, for a player to drive (car.js); a world that does not ask has none
    if (people === true && map === 'opencity' && w.gravity > 0) startPeople(w, wl.boxes); // people walk its streets (people.js); a world that does not ask has none
    if (games === true && gamesOn(map) && w.gravity > 0) startGames(w); // a game waits on a roof (games.js); a world that does not ask has none of it
    if (halls === true && map === 'opencity' && w.gravity > 0 && seats.length === 1) startHalls(w); // giant buildings with a weightless room in each (halls.js); a world that does not ask has none
    physicsStep(0);
    if (robot === true) startRobot(w); // an annoying floating companion (robot.js); a world that does not ask has none
    return w;
  }
  // team: one size for both sides, or [ours, theirs]. A drill's armies come in toons of eight, up to five of them
  const sizeOf = (side, d) => { const t = Array.isArray(team) ? team[side] : team; return Number.isInteger(t) ? Math.max(1, Math.min(40, t)) : d; };
  // a drill with a mind for each side and nobody in it: side 0 gets a commander of its own, the same one the enemy has
  const led = !!(w.minds && w.minds[0] && typeof battle === 'number' && !seats.length), mindOf = (side, d) => { const m = w.minds && w.minds[side]; return m ? { ...d, ...(MIND_PRESETS.includes(m.preset) && { preset: m.preset }), ...(MIND_DOCTRINES.includes(m.doctrine) && { doctrine: m.doctrine }) } : d; };
  const ours = makeArmy(w, led ? mindOf(0, { ...OUR_ARMY, ...LED_ARMY }) : OUR_ARMY, 0, 0, led ? 'ai' : 'human'); spawnArmy(w, ours, training ? 8 : sizeOf(0, 40));
  ours.soldiers.forEach((s, i) => placeAtGateWall(s, GATE_Z[0], i));
  initOrders(ours);
  if (versus) {
    const rival = makeArmy(w, RIVAL_ARMY, 1, 1, 'human'); spawnArmy(w, rival, sizeOf(1, 40));
    rival.soldiers.forEach((s, i) => placeAtGateWall(s, GATE_Z[1], i));
    initOrders(rival);
    rival.soldiers.forEach(s => { s.ai.think = 1.2 + rand(1.5); faceNow(s); });
  }
  const n = typeof battle === 'number' ? battle : 0;
  const enemies = versus ? [] : def.enemies.map((e, i) => { const a = makeArmy(w, training || def.endless ? e : mindOf(1, e), i + 1, 1, 'ai'); spawnArmy(w, a, e.preset === 'dummy' ? 5 : e.preset === 'targets' ? (Number.isInteger(targets) ? Math.max(1, Math.min(COMMAND_RANGE.most, targets)) : COMMAND_RANGE.targets) : sizeOf(1, 40)); return a; });
  enemies.forEach((a, ai) => deploy(w, a, ai, n, training));
  if (led) deploy(w, ours, 0, n, false); else ours.soldiers.forEach(s => { s.ai.think = 1.2 + rand(1.5); faceNow(s); });
  for (const side of seats) addPilot(w, side, { atGate: true });
  castStar(w, star);
  physicsStep(0); // settle contacts now, so a push on the very first tick has a wall to push off
  if (isArenaRoom(map)) unbury(w); // (a drill puts an army beside a star: in an arena's packed boxes that spot can be inside the next piece)
  if (def.endless) for (const s of w.soldiers) if (s.home) s.home.copy(s.pos); // (a target the settle moved off its star's face stands again where it settled)
  if (robot === true) startRobot(w);
  return w;
}
// an arena only: a suit that starts inside a box is moved to the nearest spot with nothing within a body's reach (out through any face of any box that holds it: the boxes of a packed room touch, so the nearest face may lead into the next box)
function unbury(w) {
  const reach = (p, st) => st.s ? (Math.abs(p[0] - st.c.x) + Math.abs(p[1] - st.c.y) + Math.abs(p[2] - st.c.z) - st.s) / Math.sqrt(3) < R : Math.abs(p[0] - st.c.x) < st.h.x + R && Math.abs(p[1] - st.c.y) < st.h.y + R && Math.abs(p[2] - st.c.z) < st.h.z + R; // (an octahedron by its faces' planes)
  const near = p => w.stars.some(st => reach(p, st));
  for (const s of w.soldiers) { const here = [s.pos.x, s.pos.y, s.pos.z]; if (!near(here)) continue; let best = null, bd = Infinity;
    for (const st of w.stars) { if (!reach(here, st)) continue; const c = [st.c.x, st.c.y, st.c.z], h = st.s ? [st.s + R * Math.SQRT2 * 1.3, 0, 0] : [st.h.x + R + 0.05, st.h.y + R + 0.05, st.h.z + R + 0.05];
      for (let a = 0; a < 3; a++) for (const sg of [-1, 1]) { const p = here.slice(); p[a] = c[a] + sg * (st.s ? h[0] : h[a]); const d = Math.abs(p[a] - here[a]); if (d < bd && !near(p)) { bd = d; best = p; } } }
    if (best) { s.pos.set(best[0], best[1], best[2]); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; } }
}
// the star (constants.STAR): `true`, or { side, arms }. Only a weightless world with no pilot in it has one: the suit of that side at STAR.idx in its toon, issued the star's own arms (weapons.STAR_LOADOUTS), or any loadout named, at every issue.
// Anything else asked for leaves the world with no star, as it is made without the option. `w.star` is its soldier id
function castStar(w, star) {
  if (star !== true && !(star && typeof star === 'object')) return; bind(w); if (w.pilots.length || w.gravity || w.training || w.arena === 'survival' || w.sandbox) return;
  const side = star.side === 1 ? 1 : star.side === 0 ? 0 : STAR.side, arms = typeof star.arms === 'string' && (Object.hasOwn(STAR_LOADOUTS, star.arms) || Object.hasOwn(LOADOUTS, star.arms) && !LOADOUTS[star.arms].mixed) ? star.arms : STAR.arms;
  const mine = w.soldiers.filter(s => s.army.side === side && !s.orb); if (!mine.length) return;
  const s = mine[Math.min(STAR.idx, mine.length - 1)]; w.star = s.id; w.starArms = arms; issueLoadout(s, w);
}
// Seat a human on a side, mid-battle or at the start. The k-th seat on a side leads toon k+1 (then the
// toons' seconds, and so on); a soldier already out of the fight is skipped. Returns the pilot, or null
// when that side has nobody left to fly (or no human-commanded army)
export function addPilot(w, side, { atGate = false } = {}) {
  bind(w); const army = humanArmy(w, side); if (!army) return null;
  const k = w.pilots.filter(p => p.side === side).length;
  const order = []; for (let r = 0; r < 8; r++) for (let t = 0; t < 5; t++) if (army.toons[t][r]) order.push(army.toons[t][r]);
  const free = order.filter(s => s.pilot == null && isActive(s));
  let s = free.includes(order[k % order.length]) ? order[k % order.length] : free[0];
  if (!s && army.horde) s = wakeForPilot(army); // the Drift: a body out of the pool, through a vent
  if (!s && w.arena) s = army.soldiers.find(m => m.pilot == null && !m.dormant); // arena: a frozen bot is fine, it thaws at the gate
  if (!s) return null;
  const p = { id: w.pilots.length, side, soldier: null, army, cmd: emptyCommand(), consumed: true, stats: newStats(), connected: true };
  w.pilots.push(p); attach(p, s);
  if (atGate && k === 0 && !(w.arena === 'duel' && DUEL_START[w.map]) && !w.starts) s.pos.set(0, w.round ? -7.2 : -5.6, GATE_Z[side] - Math.sign(GATE_Z[side]) * (R + 0.05)); // the first pilot starts just under its own gate
  if (w.time > 0) emit('seat', { pilot: p.id, connected: true, soldier: s.id });
  return p;
}
function newGate() { return { corners: [false, false, false, false], dwell: [0, 0, 0, 0], armed: false, lastOn: [-99, -99, -99, -99] }; }

export function attach(p, s) {
  if (p.soldier && p.soldier !== s && p.soldier.mount != null) dismount(p.soldier, 'left'); // a pilot who changes suits leaves the machine gun first
  if (p.soldier && p.soldier !== s && p.soldier.pilot === p.id) { p.soldier.pilot = null; p.soldier.charge = 0; }
  p.soldier = s; s.pilot = p.id; s.ai.goal = null; s.ai.coil = null; s.charge = 0; s.crawl = null; s.run = null; p.army.lead = s;
  s.wasGrab = !!p.cmd.grab; s.wasLine = p.cmd.line; // a button already down as you take the seat is not a press
}

// Queue input for a pilot. Edge actions in an earlier command that no step has consumed yet are kept,
// so a burst of commands between two ticks (network jitter, a fast agent) cannot drop a push or a shot
export function setCommand(w, pilotId, cmd) {
  const p = w.pilots[pilotId]; if (!p) return;
  const c = sanitizeCommand(cmd);
  // a swing carries its direction, its guard and its hands with it: a press kept without them was another swing, or none
  if (!p.consumed && ((p.cmd.slash && !c.slash) || (p.cmd.fire && !c.fire && !c.slash && p.soldier && p.soldier.hand === 'blade'))) for (const k of ['move', 'thrust', 'guard', 'guardAt', 'both']) c[k] = p.cmd[k];
  if (!p.consumed) { if (c.sbx && p.cmd.sbx) c.sbx = p.cmd.sbx.concat(c.sbx).slice(0, SBX.most); for (const k of EDGES) if (!c[k] && p.cmd[k]) c[k] = p.cmd[k]; if (p.cmd.kick > c.kick) c.kick = p.cmd.kick; c.fire = c.fire || p.cmd.fire; if (p.cmd.line && p.cmd.line !== c.line) c.line = c.line ? 2 : p.cmd.line; }
  p.cmd = c; p.consumed = false;
}

// A seat whose player dropped: the soldier goes back to the AI until the player returns
export function setPilotConnected(w, pilotId, on) {
  bind(w); const p = w.pilots[pilotId]; if (!p || p.connected === !!on) return;
  p.connected = !!on;
  if (!on) { if (p.soldier.mount != null) dismount(p.soldier, 'left'); /* a pilot who goes leaves the machine gun */ if (p.soldier.pilot === p.id) p.soldier.pilot = null; p.soldier.charge = 0; handBack(p.soldier, p.cmd); p.cmd = emptyCommand(); p.consumed = true; p.soldier.ai.think = 0; }
  else {
    // back to your own suit if nobody took it; else a free one, chosen as addPilot chooses. Never one another pilot flies: with none, the seat stays as it was, dropped
    const s = p.soldier.pilot == null ? p.soldier : takeoverCandidates(w, pilotId)[0] || (p.army.horde && wakeForPilot(p.army)) || (w.arena && p.army.soldiers.find(m => m.pilot == null && !m.dormant)) || null;
    if (!s) { p.connected = false; return; }
    attach(p, s); if (s.zombie && (s.dormant || s.shatterAt != null)) { s.shatterAt = null; s.respawnAt = w.time + 1; } } // nothing else wakes a Drifter that has a pilot: shattered or about to, it comes back the way a pilot's does
  emit('seat', { pilot: p.id, connected: p.connected, soldier: p.soldier.id });
}

// Into any soldier of a battle of your own, mid-battle, as its first player (the Bot Lab's Jump in), and out of it again. The armies keep their commanders. Both are part of the battle, so a replay
// does them on the same tick (src/client/timeline.js). jumpIn answers the pilot, or null when there is nobody to be. GHOST for an id: into nobody, a ghost with no body of his own (ghost.js), who can enter any
export const GHOST = -1;
export function jumpIn(w, id) {
  bind(w); const s = w.soldiers[id === GHOST ? 0 : id]; if (!w.own || !s || id !== GHOST && (s.gone || s.orb || s.dormant)) return null; if (w.pilots.length) jumpOut(w);
  const p = { id: 0, side: s.army.side, soldier: null, army: s.army, cmd: emptyCommand(), consumed: true, stats: newStats(), connected: true };
  if (!s.army.orders) initOrders(s.army); w.pilots[0] = p; if (id === GHOST) { p.soldier = s; p.ghost = true; p.home = GHOST; } else attach(p, s); return p;
}
// a hand from outside the battle, with no player in it: the same changes a ghost's `sbx` makes
// lying flat (PRONE, the prone experiment, a world made with `prone: true`): Tuck held PRONE.hold seconds on a floor with gravity goes from the crouch to flat, and he stays down, key or no key, until Tuck is pressed again
// (that press is the crouch, and he stands when it is let go) or he jumps. The floor going, his legs freezing or a hit that freezes him whole stand him up. A press with a move key down never lies him down. noProne: this press is no start of one
function proneRule(s, c) {
  const was = s.tuckWas; s.tuckWas = !!c.tuck;
  if (s.pilot == null || !(W.gravity > 0) || !s.contact || s.contact.n.y < GRAV.footing || s.fr.legs || s.full) { s.prone = false; s.tuckT = 0; s.noProne = false; return; }
  if (!c.tuck) { s.tuckT = 0; s.noProne = false; }
  else if (!was) { s.noProne = s.prone || Math.hypot(c.move[0], c.move[1]) >= 0.05; s.prone = false; s.tuckT = 0; }
  else if (!s.noProne && !s.prone && ++s.tuckT >= PRONE.hold / STEP) s.prone = true;
  if (c.push) s.prone = false;
  if (s.prone) s.crouched = true;
}
// Stance & slide (a world made with `stance: true`, on gravity floors):
//   - Standing + press Tuck at running speed (>= SLIDE.minSpeed): crouch-slide; hold through end -> prone, release within SLIDE.grace of stop -> stay crouched, release earlier -> stand up.
//   - Standing + press Tuck slow/still: toggle crouch; keep holding PRONE.hold -> prone.
//   - Crouched + short press Tuck: stand up; hold PRONE.hold -> prone; try to run (sprint) or jump -> stand up.
//   - Prone + press Tuck: back to crouch; try to run (sprint) -> cancel prone with get-up slowdown (PRONE.rise); jump -> stand up.
// Rapid exponential + linear floor brake used for non-sprint crouch-braking and dolphin-dive chest-skid. Returns true while still braking.
function brakeFloor(s, dt, handoffSp = 0) {
  const n = s.contact.n;
  _v.copy(s.vel).addScaledVector(n, -s.vel.dot(n));
  const curSp = _v.length();
  if (curSp <= Math.max(0.1, handoffSp)) return false;
  const nextSp = Math.max(0, curSp * dexp(-SLIDE.brakeDamp * dt) - SLIDE.brakeDrag * dt);
  if (nextSp <= 0.1) { s.crawl = null; s.vel.set(0, 0, 0); s.grab = true; return false; }
  _v.multiplyScalar(nextSp / curSp); s.crawl = (s.crawl || V3()).copy(_v); s.vel.copy(_v); s.grab = false;
  return !(handoffSp > 0 && nextSp <= handoffSp);
}
function stanceRule(s, c, dt) {
  if (s.riseT > 0) s.riseT = Math.max(0, s.riseT - dt);
  const was = s.tuckWas, held = !!c.tuck, pressed = held && !was, released = !held && was;
  s.tuckWas = held;
  const sprintWas = !!s.sprintWas, sprintPressed = !!c.sprint && !sprintWas;
  s.sprintWas = !!c.sprint;
  const onFloor = W.gravity > 0 && !!s.contact && s.contact.n.y >= GRAV.footing;
  if (s.pilot == null || s.fr.legs || s.full) {
    s.wantCrouch = false; s.crouchTap = false; s.prone = false; s.slide = null; s.dive = false; s.braking = false; s.tuckT = 0; s.noProne = false;
    s.crouched = false; s.tucked = W.prone && s.fr.legs && !s.full ? s.legsTuck : held;
    return;
  }
  if (!s.contact) {
    s.slide = null; s.crouchTap = false; s.braking = false;
    if (s.dive) {
      if (s.line || s.line2 || s.hold || s.heldBy || s.block || s.mount != null) { s.dive = false; s.prone = false; s.crouched = false; s.wantCrouch = false; s.tucked = held; }
      else { s.prone = true; s.crouched = true; s.wantCrouch = true; s.tucked = true; }
      return;
    }
    s.wantCrouch = false; s.prone = false; s.crouched = false; s.noProne = false;
    if (W.gravity > 0 && held && !s.line && !s.line2 && !s.hold && !s.heldBy && !s.block && !s.roll && s.mount == null) {
      const hsp = Math.hypot(s.vel.x, s.vel.z);
      if (hsp >= DIVE.minSpeed && ++s.tuckT >= DIVE.hold / STEP) {
        const nx = s.vel.x / hsp, nz = s.vel.z / hsp, sp = Math.min(DIVE.maxSpeed, hsp + DIVE.boost);
        s.vel.x = nx * sp; s.vel.z = nz * sp; s.vel.y = Math.max(s.vel.y, DIVE.lift);
        s.dive = true; s.prone = true; s.crouched = true; s.wantCrouch = true; s.noProne = true; s.tuckT = 0; s.tucked = true;
        emit('dive', { id: s.id, speed: sp, at: s.pos.toArray() });
        return;
      }
    } else s.tuckT = 0;
    s.tucked = held;
    return;
  }
  if (s.dive) s.dive = false;
  const [mx, my] = c.move, ml = Math.hypot(mx, my);
  // Leaving crouch/prone by running requires a fresh press of the sprint button (releasing it first, then pressing again)
  const wantRun = sprintPressed && ml >= 0.05 && (!W.mv.run || my >= W.mv.run.ahead * ml);
  const wantJump = !!c.push || (W.gravity > 0 && !!W.mv.jump && c.charge > 0);
  // Active crouch-slide (only started when sprint was held)
  if (s.slide) {
    if (!onFloor || s.roll || s.hold || s.heldBy || s.block || s.mount != null) {
      s.slide = null; s.wantCrouch = false; s.crouched = false; s.prone = false; s.tucked = held; return;
    }
    if (held) s.slide.relT = -1; else if (s.slide.relT < 0) s.slide.relT = W.time;
    if (wantJump) {
      s.slide = null; s.wantCrouch = false; s.crouched = false; s.prone = false; s.tucked = false; s.slideCd = W.time + SLIDE.cd; return;
    }
    const n = s.contact.n;
    _v.copy(s.vel).addScaledVector(n, -s.vel.dot(n));
    const curSp = _v.length();
    let sp = Math.min(curSp, s.slide.speed) - (SLIDE.drag + W.gravity * s.slide.dir.y) * dt;
    // subtle lateral steer along the floor
    if (Math.abs(mx) > 0.05 && sp > 0.5) {
      _v2.crossVectors(s.slide.dir, n); if (_v2.lengthSq() > 1e-6) { _v2.normalize(); s.slide.dir.addScaledVector(_v2, mx * SLIDE.steer * dt / sp); }
    }
    s.slide.dir.addScaledVector(n, -s.slide.dir.dot(n));
    if (s.slide.dir.lengthSq() > 1e-6) s.slide.dir.normalize();
    if (sp <= SLIDE.endSpeed) {
      const stayProne = held, stayDuck = !held && s.slide.relT >= 0 && (W.time - s.slide.relT) <= SLIDE.grace;
      s.slide = null; s.slideCd = W.time + SLIDE.cd; s.tuckT = 0; s.crouchTap = false;
      if (stayProne) { s.prone = true; s.wantCrouch = true; s.crouched = true; s.noProne = true; }
      else if (stayDuck) { s.prone = false; s.wantCrouch = true; s.crouched = true; s.noProne = false; }
      else { s.prone = false; s.wantCrouch = false; s.crouched = false; s.noProne = false; }
      s.tucked = s.crouched || s.prone;
      return;
    }
    s.slide.speed = Math.min(SLIDE.maxSpeed, sp);
    s.crawl = (s.crawl || V3()).copy(s.slide.dir).multiplyScalar(s.slide.speed);
    s.vel.copy(s.crawl); s.grab = false; s.crouched = true; s.prone = false; s.tucked = true;
    return;
  }
  // Lying down (prone)
  if (s.prone) {
    if (!onFloor) { s.prone = false; s.wantCrouch = false; s.crouched = false; s.braking = false; s.tucked = false; return; }
    s.braking = brakeFloor(s, dt, (W.mv.walk || GRAV.walk) * PRONE.walk + 0.25);
    if (wantRun && !s.braking && Math.hypot(s.vel.x, s.vel.z) <= 1.5) {
      s.prone = false; s.wantCrouch = false; s.crouched = false; s.crouchTap = false; s.braking = false; s.tuckT = 0; s.noProne = false; s.riseT = PRONE.rise;
    } else if (wantJump) {
      s.prone = false; s.wantCrouch = false; s.crouched = false; s.crouchTap = false; s.braking = false; s.tuckT = 0; s.noProne = false;
    } else if (pressed) {
      s.prone = false; s.wantCrouch = true; s.crouched = true; s.crouchTap = false; s.braking = false; s.noProne = true; s.tuckT = 0;
    }
    s.tucked = s.crouched || s.prone;
    return;
  }
  // Crouched (ducking) — including fast crouch-brake skid when stopping from high speed without sprint
  if (s.wantCrouch) {
    if (wantJump || (wantRun && !s.braking)) {
      s.wantCrouch = false; s.crouched = false; s.crouchTap = false; s.braking = false; s.tuckT = 0; s.noProne = false;
    } else {
      if (pressed) { s.crouchTap = true; s.tuckT = 0; s.noProne = false; }
      if (held && !s.noProne) {
        if (onFloor && ++s.tuckT >= PRONE.hold / STEP) { s.prone = true; s.crouchTap = false; s.braking = false; s.noProne = true; s.tuckT = 0; }
      } else if (released) {
        if (s.crouchTap) { s.wantCrouch = false; s.crouched = false; s.crouchTap = false; s.braking = false; }
        s.noProne = false; s.tuckT = 0;
      }
      if (s.braking) {
        if (!onFloor || s.roll || s.hold || s.heldBy || s.block || s.mount != null) s.braking = false;
        else s.braking = brakeFloor(s, dt, ml >= 0.05 ? (W.mv.walk || GRAV.walk) * CROUCH.walk : 0);
      }
    }
    s.crouched = !!s.wantCrouch || !!s.prone; s.tucked = s.crouched || s.prone;
    return;
  }
  // Standing
  s.braking = false;
  if (pressed) {
    if (onFloor && !s.roll && !s.hold && !s.heldBy && !s.block && s.mount == null) {
      const n = s.contact.n;
      _v.copy(s.crawl || s.vel).addScaledVector(n, -(s.crawl || s.vel).dot(n));
      const sp = _v.length();
      // Only slide if the running (sprint) button is held!
      if (!!c.sprint && W.time >= (s.slideCd ?? -99) && sp >= SLIDE.minSpeed) {
        const dir = _v.clone().divideScalar(sp), startSp = Math.min(SLIDE.maxSpeed, sp + SLIDE.boost);
        s.slide = { dir, speed: startSp, relT: -1, t0: W.time };
        s.crawl = (s.crawl || V3()).copy(dir).multiplyScalar(startSp);
        s.vel.copy(s.crawl); s.grab = false; s.sprints = false;
        s.wantCrouch = true; s.crouched = true; s.prone = false; s.crouchTap = false; s.noProne = true; s.tuckT = 0; s.tucked = true;
        emit('slide', { id: s.id, speed: startSp, at: s.pos.toArray() });
        return;
      }
      // Without sprint: rapid crouch-brake to stop fast with a tiny skid, even from very high speed
      if (!c.sprint && sp > 1.0) {
        s.braking = true;
        s.crawl = (s.crawl || V3()).copy(_v); s.vel.copy(_v); s.grab = false;
        if (sp >= 5.0) emit('slide', { id: s.id, speed: sp, at: s.pos.toArray() });
      }
    }
    s.wantCrouch = true; s.crouched = true; s.crouchTap = false; s.noProne = false; s.tuckT = 0; s.tucked = true;
    return;
  }
  s.crouched = false; s.tucked = false;
}
export function applyOps(w, ops) { bind(w); const l = w.own && sanitizeSbx(ops); if (l) applySandbox(null, l); }
// the body is its bot's again, and time runs if the player had stopped it
export function jumpOut(w) { bind(w); const p = w.pilots[0]; if (!p) return; if (p.soldier) p.soldier.run = null; if (w.still) setStill(false); if (p.ghost) p.connected = false; else if (p.connected) setPilotConnected(w, 0, false); delete p.ghost; delete p.home; p.army.lead = null; }

// a crawl carried over an edge: how alike the keys (cos) and the look (cos, about 45 deg) must stay, and how little of the old direction is too little to go on
// (moves.js, wall) corner: how alike (cos) the surfaces of two ticks are when they are one face or its rounded edge: less, and the hands have met another face. agree: how alike the look's way and the hands' must be for the look to have its say again
const CRAWL_CARRY = { keys: 0.9, look: 0.7, least: 0.3, corner: 0.9, agree: 0.9 }, _cq = new THREE.Quaternion();
// a crawl turning with a look near face-on: within off (about 45 deg of straight out or in) it turns 180 deg a second, 3 deg a tick (cos, sin of that; no engine trigonometry in the rules)
const CRAWL_TURN = { off: 0.7, jump: 0.9396926207859084, cos: 0.9986295347545738, sin: 0.05233595624294383 }; // (jump: cos 20 deg. A turn of the way up to that in a tick is steering, and goes at once)
export function crawlDirection(qArr, aimArr, move, n, out) {
  const [mx, my] = move; const len = Math.min(1, Math.hypot(mx, my)); if (len < 0.05) return null;
  crawlAxes(qArr, aimArr, n, _v, _v3);
  return out.copy(_v).multiplyScalar(my).addScaledVector(_v3, mx).normalize().multiplyScalar(len);
}
// on footing in a room with gravity: the move keys walk, and a walk gathers its speed and loses it (GRAV.walkAcc, walkStop) rather than being it at once
const walking = s => !!W.gravity && s.contact.n.y >= GRAV.footing;
// a walk's velocity v turned toward the one the keys ask for, by no more than most (m/s): a change of pace, of way, or a turn round is gathered, as a start is
const _wt = V3(), _wz = V3();
const toward = (v, to, most) => { _wt.subVectors(to, v); const d = _wt.length(); if (d <= most) v.copy(to); else v.addScaledVector(_wt, most / d); return v; };
// the hands rule (CRAWL), weightless: the share of the pace the hands give this tick, t seconds into a crawl. b and d ease each reach in and out (6x(1-x) over the reach moves its whole length)
const ease = x => 6 * x * (1 - x);
function handsShare(s, t) {
  const k = W.hands; if (k === 'a') return CRAWL.from + (1 - CRAWL.from) * Math.min(1, t / CRAWL.up);
  if (k === 'c') return freeHanded(s) ? 1 : CRAWL.oneHand; // (both hands free: SWING.crawlFree is already in the pace)
  const T = k === 'b' ? CRAWL.reach : CRAWL.hop, P = T + (k === 'b' ? CRAWL.beat : CRAWL.rest), ph = t % P, d = k === 'b' ? CRAWL.dist : s.hopD || CRAWL.grip;
  return ph >= T ? HAND_STILL : Math.max(HAND_STILL, d / T * ease(ph / T) / PILOT_CRAWL); }
// (still, the crawl keeps its way at a speed nobody sees, so the hands carry it on round an edge as ever)
const HAND_STILL = 1e-4;
// are the hands pulling, so that the trigger does nothing: a always while crawling, b in a reach, d between two points, c never
function handsBusy(s) { const k = W.hands; if (!k || k === 'c' || W.gravity || !s.crawl || !s.contact) return false; if (k === 'a') return true; const T = k === 'b' ? CRAWL.reach : CRAWL.hop; return s.crawlT % (T + (k === 'b' ? CRAWL.beat : CRAWL.rest)) < T; }
// d: how far this swing goes, so it ends on a grip point: on a box star the points are every CRAWL.grip from its centre along the way's main axis, and its edge is one; elsewhere a swing is CRAWL.grip
function gripDist(s, dir) {
  const G = CRAWL.grip, st = s.contact.star, l = dir.length(); if (!st || st.s != null || !st.h || l < 1e-9) return G;
  const ax = Math.abs(dir.x) >= Math.abs(dir.y) && Math.abs(dir.x) >= Math.abs(dir.z) ? 'x' : Math.abs(dir.y) >= Math.abs(dir.z) ? 'y' : 'z', du = dir[ax] / l, u = s.pos[ax] - st.c[ax], h = st.h[ax];
  let to = du > 0 ? (Math.floor(u / G + 0.25) + 1) * G : (Math.ceil(u / G - 0.25) - 1) * G; if (Math.abs(u) < h - 0.25 * G) to = Math.max(-h, Math.min(h, to)); // (at the edge already: the next is round it)
  return Math.max(0.5 * G, Math.min(1.5 * G, Math.abs(to - u) / Math.abs(du))); }
// hands going over an edge: the surface turns under you until it faces your look, and then "where you look" is suddenly behind you. With the same
// input and much the same look, they carry on the way they were going, round the edge. Turn away or change keys and the look has its say again
// (moves.js, wall) the same into a corner: up a wall and against the underside of a ledge, nothing is left of the old way and a look at the wall says back into it, and there he hung. The way he was going turns with the surface instead: out along the
// underside, round its edge and up (h.round, until the look agrees or turns away). And up over a roof's edge with a look too steep to say which way is on, the walk goes on in over the roof rather than back off it
function crawlCarry(s, c, dir) {
  const n = s.contact.n, was = s.crawl, h = s.crawlHeld, feet = walking(s), ml = Math.hypot(c.move[0], c.move[1]);
  const held = !!(was && h && h.m[0] * c.move[0] + h.m[1] * c.move[1] > CRAWL_CARRY.keys * h.ml * ml); _f.fromArray(c.aim); const off = _f.addScaledVector(n, -_f.dot(n)).length(); // (off: how far the look is from straight into or out of the surface, 0 to 1)
  const same = held && h.a[0] * c.aim[0] + h.a[1] * c.aim[1] + h.a[2] * c.aim[2] > CRAWL_CARRY.look;
  if (feet && !same) { s.crawlHeld = null; return; }
  if (same) {
    if (W.mv.wall) { const wl = was.length(); if (!feet && h.n.dot(n) < CRAWL_CARRY.corner && was.dot(n) < -CRAWL_CARRY.least * wl) { was.applyQuaternion(qFromUnit(_cq, h.n, n)); h.round = true; } else if (feet || dir.dot(was) > CRAWL_CARRY.agree * wl * dir.length()) h.round = false; h.n.copy(n); }
    if (h.round || off < FACE_ON || dir.dot(was) < 0) { _v.copy(was).addScaledVector(n, -was.dot(n)); if (_v.length() > CRAWL_CARRY.least * was.length()) { const len = dir.length(); dir.copy(_v).setLength(len); return; } } // (into a concave corner nothing is left of the old way: the look decides)
  }
  // a look near straight into or out of the surface says little about a way along it, and a small turn of it there can say the opposite way: with the same keys held the hands
  // turn toward what it says at CRAWL_TURN rather than jump there. A look along the surface still turns the crawl at once (a flick behind you turns it round)
  if (held && !feet && off < CRAWL_TURN.off) {
    _v.copy(was).addScaledVector(n, -was.dot(n)); const wl = _v.length(), len = dir.length();
    if (wl > CRAWL_CARRY.least * was.length() && len > 1e-9) { _v.divideScalar(wl); _f.copy(dir).divideScalar(len);
      if (_v.dot(_f) < CRAWL_TURN.jump) { _wt.crossVectors(_v, _f); const side = _wt.dot(n) < 0 ? -1 : 1; _wt.crossVectors(n, _v).multiplyScalar(side * CRAWL_TURN.sin); dir.copy(_v).multiplyScalar(CRAWL_TURN.cos).add(_wt).setLength(len); } }
  }
  const k = h || (s.crawlHeld = { a: [0, 0, 0], m: [0, 0], ml: 0, n: V3(), round: false }); k.n.copy(n); k.round = false; k.a[0] = c.aim[0]; k.a[1] = c.aim[1]; k.a[2] = c.aim[2]; k.m[0] = c.move[0]; k.m[1] = c.move[1]; k.ml = ml; // (a bot's command is one object, written over: these are copies)
}

// what only a person at a seat does: speak for an army, and change bodies
function applyPilot(p) {
  if (!p.connected) return;
  const c = p.cmd; p.consumed = true;
  if (c.sbx) { if (W.sandbox || W.own) applySandbox(p, c.sbx); else deny(p, 'Only in a sandbox battle'); c.sbx = null; } // (first: what it makes is in the world for this tick's commands)
  if (W.arena) { c.order = null; c.takeover = false; } // no toons to order, and you respawn instead of jumping bodies
  if (c.order) { const o = c.order; giveOrder(p.army, o.which, o.kind, o.star >= 0 ? W.stars[o.star] : null, p); p.stats.orders++; emit('order', { pilot: p.id, side: p.side, which: o.which, kind: o.kind }); signOrder(p, o.kind, o.star >= 0 ? W.stars[o.star] : null, o.which); c.order = null; }
  if (c.takeover) { c.takeover = false; tryTakeover(p); }
}
const LEFT_FIRST = [-1, 1], RIGHT_FIRST = [1, -1];
const deny = (p, why) => { if (p) emit('deny', { pilot: p.id, why }); };
// which hand is his own (s.lefty): asked by the command, never while a blade is on its way, which ends in the hand it started in, nor while he is Out: a frozen body keeps its arms where they froze, whoever has left it, and the change comes when he is back in play. The side his guard was held against last turns over with him
const takeHand = (s, left) => { if (left == null || left === s.lefty || s.arc || s.full) return; s.lefty = left; s.guardG[0] = 0 - s.guardG[0]; };
// a command, applied to a soldier: the one way into the world, whoever is behind it. p is the pilot if there is one, for its stats and its messages; nothing else here may care
// whether the Slab is in his left hand: that hand has nothing else to do (a rope, a hold, a wall, a wheel, a flag, the second hand of a weapon held in both)
const slabUp = (s, c) => !!c.slab && s.pilot != null && !s.full && !s.fr.arms && !s.zombie && !s.line && !s.line2 && !s.hold && !s.heldBy && !s.block && !s.swing && !s.carry && !s.ledge && !s.roll && !s.drives && !s.swim && s.mount == null && !s.guard && !s.arc && s.hand !== 'm24' && !(s.lefty && s.hand) && !(c.grab && s.contact && !W.gravity);
function applyCommand(s, c, dt, p) {
  const legs = W.gravity > 0 && !!W.mv.run; if (legs) s.pace = s.paceK = 0;
  takeHand(s, p ? c.left : false); if (c.slab || s.slab) s.slab = slabUp(s, c);
  if (s.mount != null) gunCheck(s); // a gunner put Out is off the gun before anything else
  if (s.hand === 'grenade' || s.handWas === 'grenade') botHand(s);
  // (a mixed battle deals the arms, weapons.dealOf: a pick there is nothing, and says nothing)
  if (c.arm) { if (!isMixed(W)) deny(p, 'Weapons are not changed in this battle'); c.arm = null; }
  if (s.full) { s.crouched = s.prone = s.wantCrouch = s.crouchTap = s.dive = s.braking = false; s.slide = null; s.riseT = 0; s.tuckT = 0; c.slot = 0; c.kick = 0; c.last = c.use = c.lay = c.detonate = false; lowerGuard(s); s.wasGuard = false; s.windT = -1; s.arc = null; s.cutT = -1; s.cutAim = null; s.kickBuf = null; s.charge = 0; s.trimming = false; s.crawl = null; s.wantGrab = false; s.braceT = -1; s.twoT = -1; s.reel = 0; c.push = null; s.wasLine = 0; c.fire = false; c.slash = c.throw = false; return; }
  // orientation: the soldier's model faces the way the pilot's body does
  s.q.fromArray(c.q).multiply(Y_FLIP);
  s.up.set(0, 1, 0).applyQuaternion(s.q); s.fwd.set(0, 0, 1).applyQuaternion(s.q); s.aim.fromArray(c.aim);
  /* the prone experiment: legs frozen while tucked stay tucked with no key for as long as they are frozen, and frozen down they stay down */
  if (W.stance && W.gravity > 0 && s.pilot != null) stanceRule(s, c, dt);
  else { s.tucked = W.prone && s.fr.legs && !s.full ? s.legsTuck : !!c.tuck; s.crouched = !!(W.crouch && c.tuck && s.pilot != null && s.contact && !s.fr.legs); } /* knees up with something in reach under a player is a crouch; in free flight it is the tuck, as ever. (A bot flies with its knees up nearly always, and crawls no slower for it) */ const kneesUp = s.tucked && !W.gravity; // knees drawn up are a shield, not a spring: no push of any power, kick or charge (under gravity Tuck is the roll's key: gravity.js)
  s.charge = s.fr.legs || kneesUp ? 0 : c.charge;
  if (legs) sprintKey(s, c);
  if (W.gravity && W.mv.jump) jumpKey(s, c); // (moves.js, jump: he leaves on the press)
  if (c.use && p && W.gorilla && gorillaUse(s, p)) c.use = false; // (the banana, taken or given: gorilla.js)
  if (W.seats && seatKeys(s, c, p)) return; // (sitting down, sitting, or up again: seat.js)
  if (W.car && carSeat(s, c, p)) return; // (at the wheel: car.js)
  if (c.use && p && W.chase && W.chase.phase === 'jail' && inHands(s)) { W.chase.says = true; c.use = false; } // (in the cell Use is a word to the guard: chase.js sorryStep)
  if (W.prone && !(W.stance && W.gravity > 0)) proneRule(s, c);
  // under gravity a stagger takes the legs and the blade for its moment
  if (W.gravity) { if (W.tick < s.stunT) { c.push = null; s.kickBuf = null; c.slash = c.throw = false; if (s.zombie || s.hand === 'blade') c.fire = false; } }
  // in a landing roll the hands and the legs are busy: no shot, no cut, no guard, no rope, no grip, no jump. Not in one that came by itself (moves.js, roll): there whatever he does ends it, and he does it from his feet at the speed he has (a rope ends it as it catches: below)
  const rolled = !!(W.roll && s.roll && s.roll.own);
  if (rolled) { if (c.push || s.kickBuf || c.kick || c.fire || c.slash || c.throw || c.guard || c.grab || c.use || c.lay || c.detonate) outOfRoll(s); }
  else if (W.roll && s.roll && s.roll.kind === 'land') { c.push = null; s.kickBuf = null; c.kick = 0; c.fire = c.slash = c.throw = c.guard = c.grab = c.use = c.lay = c.detonate = false; c.line = 0; }
  const bare = W.gravity > 0 && !!W.mv.grip; s.wantGrab = !!c.grab && !bare; s.autoCatch = !!c.autoCatch; s.loose = !!c.loose;
  // mines (mine.js): lay one, or the signal. In a battle without them neither is anything, and says nothing
  if (c.lay) { c.lay = false; if (W.minesOn) { const m = layMine(s); if (typeof m === 'string') deny(p, m); } }
  if (c.detonate) { c.detonate = false; if (W.minesOn || W.mines.length) { const k = detonate(s); if (typeof k === 'string') deny(p, k); } }
  // the weapons crate (crate.js): what he was issued, whole again, beside his own. With nothing missing the action goes on to a machine gun in reach, or says so
  if (c.use && s.mount == null && canReclaim(W, s)) { if (reclaim(s)) c.use = false; else if (!W.guns || !gunInReach(W, s)) { c.use = false; deny(p, 'You have all your weapons'); } }
  // at a machine gun the command is the gun's (mg.js). The action with no gun to take says so, on a map that has guns; anywhere else it is nothing
  if (W.guns) { const asked = c.use && s.mount == null; if (gunSeat(s, c, !!p, dt)) return; if (asked) deny(p, 'No machine gun in reach'); }
  c.use = false;
  if (W.gravity) { const my = c.move[1]; s.reel = my > GRAV.reelDead ? 1 : my < -GRAV.reelDead ? -1 : 0; } // W and S on a rope that pulls (gravity.ropePull): harder, or not at all
  // holding grab keeps hold of the surface; letting go releases it (a stop after crawling also holds, without grab)
  // (a push lets go: for a moment after one, holding the button does not grab the surface you just left)
  if (bare) { /* (moves.js, grip: no hand holds a surface but a gloved one, below) */ } else if (c.grab && s.contact && !(legs && walking(s)) && !s.fr.arms && s.pushCd <= 0 && !s.absorb && !s.swing && !s.heldBy && !s.block) { if ((s.vel.lengthSq() <= SWING.min * SWING.min || s.grab) && !handsBrake(s, s.contact.n, 0, s.vel.length())) s.grab = true; } else if (!c.grab && s.wasGrab) { s.grab = false; if (loose(s)) s.crawl = null; } // (and one who crawled flies off as fast as he crawled)
  // hands on a body: a frozen one or an enemy within reach is yours to hold for as long as the button is down. A teammate only on a fresh press, so a flight past one doesn't catch them
  // with the sword out Grab is both hands on it. An enemy as near as a body gets (TAKE) when a player presses it, and no strike or guard since: the hand leaves the sword and takes him
  if (s.pilot == null || !c.grab || !strikes(s, c) || c.slash || c.fire || c.guard || s.arc) s.takeT = -1; else if (!s.wasGrab) { const o = bodyInReach(s); if (o && !o.full && o.army.side !== s.army.side && o.pos.distanceTo(s.pos) < TAKE.reach) s.takeT = W.time; }
  const take = s.takeT >= 0 && W.time - s.takeT >= TAKE.wait;
  if (c.grab && !s.hold && !(s.noHands && W.rough) /* (hands in cuffs take hold of nobody: the key he runs with is the same one, and he ran off with a policeman in his arms) */ && (take || !twoHands(s)) /* (both hands are on the sword: a fresh press takes hold of a body, one held since before does not) */ && !s.fr.arms && !s.carry && !s.block && !s.heldBy && W.time >= s.gripT) { if (!s.contact || !s.wasGrab || take) { const o = bodyInReach(s); if (o && (o.full || o.orb || (o.army.side !== s.army.side ? !strikes(s, c) || take && o.pos.distanceTo(s.pos) < TAKE.reach : !s.wasGrab)) && grabBody(s, o) && p) p.stats.carried++; } }
  else if (!c.grab && s.hold) releaseBody(s);
  if (s.block && s.block.lead !== s && c.grab && !s.wasGrab) leaveBlock(s); // a member lets go on a fresh press
  twoStep(s, c);
  braceStep(s, c); // (the brace draft: after Grab has taken a surface or a body, with nothing to take it begins)
  s.wasGrab = !!c.grab;
  // the line follows the key: a press of either fires it, a change of shoulder swaps it, letting go flies off along the tangent
  // each hand's rope follows its key: a press fires it where you look, letting go flies off along the tangent, and with no key down there is no rope, however the seat came to have one
  if (!W.gravity && s.line && s.line2 && swordOut(s)) releaseLine(s, false, ropeOn(s, mainHand(s))); // (the sword drawn with a rope in each hand: the sword hand's goes)
  for (const side of s.lefty ? RIGHT_FIRST : LEFT_FIRST) { // (the hand without the sword first: with both keys down at once it is the one that gets its rope)
    const want = c.line === side || c.line === 2, was = s.wasLine === side || s.wasLine === 2, l = ropeOn(s, side);
    if (W.gravity) { // no count here: a hand fires again GRAV.refire after its rope came off, and a press before that goes when the hand is ready, if the key is still down. A shot at nothing costs the hand GRAV.miss
      const i = side < 0 ? 0 : 1;
      if (!want) { s.handWait[i] = false; if (l) releaseLine(s, was, l); }
      else if (!l && (!was || s.handWait[i])) { s.handWait[i] = false;
        if (W.time < s.handT[i]) s.handWait[i] = true;
        else if (!canLine(s)) deny(p, !W.lines ? 'No ropes in this battle' : 'No rope right now');
        else if (!fireLine(s, side)) { s.handT[i] = W.time + W.mv.rope.miss; emit('linemiss', { id: s.id, side }); deny(p, 'Nothing there for a rope'); } }
      continue; }
    if (want && !was && !l) { if (side !== mainHand(s) && s.braceT >= 0 && (W.brace || s.hand === 'pistol' || s.hand === 'shotgun')) deny(p, 'Both hands are on it'); else if (!ropeHand(s, side)) deny(p, 'That hand holds the sword'); else if (!fireLine(s, side)) deny(p, !W.lines ? 'No ropes in this battle' : s.lines <= 0 ? 'No ropes left: touch something' : 'Nothing there for a rope'); }
    else if (!want && l) releaseLine(s, was, l); }
  s.wasLine = c.line; if (rolled && !s.roll && !s.crawl) outOfRoll(s);
  if (c.push) {
    const pw = c.push; c.push = null; s.charge = 0;
    if (s.fr.legs) { if (!letGo(s, _v.fromArray(pw.dir))) deny(p, 'Legs frozen: Push only lets go of a surface'); } // the hands, tucked or not: frozen legs are the shield
    else if (kneesUp) { s.kickBuf = null; deny(p, 'Knees up · no push'); }
    else if (!firePush(p, s, pw)) { if (pw.kick) s.kickBuf = { dir: pw.dir, power: pw.power, kick: true, at: W.time, until: W.time + KICK_BUFFER }; else deny(p, 'Nothing to push off'); }
  }
  if (c.kick) { const both = c.kick === 2; c.kick = 0; if (s.fr.legs) deny(p, 'Legs frozen: no kick'); else if (!s.block) startKick(s, both); }
  // a kick pressed just before there was anything to kick lands when there is
  if (s.kickBuf && kneesUp) s.kickBuf = null; // tucking drops a kick that was waiting for something to land on
  if (s.kickBuf) { const kb = s.kickBuf; if (firePush(p, s, kb)) s.kickBuf = null; else if (W.time > kb.until) { s.kickBuf = null; deny(p, 'Nothing in reach to kick'); } }
  // crawling hand over hand along the surface being touched; touching anything refills the trim jets
  s.trimming = false;
  const gripped = s.block || s.heldBy, climbing = s.hold && s.holdS && !s.hold.full && !s.hold.orb;
  if (s.holdS) s.holdS.climb.set(0, 0, 0);
  if (s.heldBy && s.heldBy.holdS) twistRound(s, c);
  if (climbing) climbRound(s, c);
  else if (!s.contact) { s.crawl = null; if (c.trim && !gripped && !s.whip && !s.ledge) trimFlight(p, s, c, dt); } else { s.trim = TRIM.budget; s.lines = LINE.budget; }
  // (for a moment after a push the feet are still near the surface: a held W must not turn that push into a crawl)
  if (bare && gloveOn(s, c.grab)) { const d = crawlDirection(c.q, c.aim, c.move, s.contact.n, _v2); if (d) { crawlCarry(s, c, d); s.glove.to.copy(d).multiplyScalar(W.mv.grip.climb); } else s.glove.to.set(0, 0, 0); } // (moves.js, grip)
  if (runsWalls() && (bare ? !s.glove : !c.grab) && s.contact && s.contact.n.y < GRAV.footing) { s.grab = false; s.crawl = null; } // (moves.js, wall.run: hands hold a wall only while Grab is held)
  if (s.contact && s.pushCd <= 0 && !s.swing && !gripped && !climbing && !s.roll && !s.slide && !s.braking && !s.run && !s.glove) {
    const dir = crawlDirection(c.q, c.aim, c.move, s.contact.n, _v2), runs = legs && walking(s);
    if (!dir && W.hands === 'd' && !W.gravity && s.crawl && handsBusy(s)) { s.crawlT += dt; s.crawl.setLength(PILOT_CRAWL * handsShare(s, s.crawlT)); s.grab = false; } // (d: no stopping between two grip points: the swing goes on to the next)
    else if (!dir && runs) { if (!s.grab && !lifted(s, s.contact.n) && legsHave(s, W.mv.walk) && !legsGo(s, null, dt)) { s.crawl = null; s.vel.set(0, 0, 0); s.grab = true; } } // (moves.js, run)
    else if (!dir) { if (s.crawl) { s.hopN = -1; if (walking(s)) toward(s.crawl, _wz, GRAV.walkStop * dt); if (!walking(s) || s.crawl.lengthSq() === 0) { s.crawl = null; s.vel.set(0, 0, 0); if (!s.absorb) s.grab = true; } } } // (on footing under gravity the legs take walkStop to stop)
    else if (loose(s) && !s.grab && !s.crawl) { /* nothing holds him, so there is nothing to crawl along: Grab first (where a battle starts he is already held) */ }
    else if (leavesFeet(s, s.contact.n) || !s.crawl && !s.grab && lifted(s, s.contact.n)) s.crawl = null; // (moves.js, feet: lifted off by his rope, or over an edge, he walks no more)
    else if (W.gravity && s.contact.n.y < GRAV.footing && !(s.wantGrab && W.tick >= s.stunT)) s.crawl = null; // under gravity the move keys hold nobody to a trunk or a bough: climbing is Grab's, and letting Grab go lets go
    else {
      // under gravity the move keys walk on anything that can be stood on, and climb, slower, on anything steeper
      const riseK = s.riseT > 0 ? PRONE.riseMin + (1 - PRONE.riseMin) * (1 - s.riseT / PRONE.rise) : 1;
      const pace = walking(s) ? (s.guard || twoHands(s) ? GRAV.fight : runs ? legPace(s, c) : W.mv.walk) : W.mv.climb, sp = (s.fr.arms ? pace * 0.5 : (s.fr.legs ? pace * 0.8 : pace) * (freeHanded(s) && !walking(s) ? SWING.crawlFree : 1)) * (s.prone ? PRONE.walk : s.crouched ? CROUCH.walk : 1) * riseK * carryPace(s); // (a walk is the legs' alone: hands freed of the swords climb and crawl faster, they do not run faster, so the walk is the room's either way)
      // hands can't catch a body going faster than they crawl: it lands first, and they take over once the fold's slide is down to their speed. The fold's moment to kick through runs on under them
      if (runs) { if (legsHave(s, sp)) { if (s.crawlHeld) crawlCarry(s, c, dir); s.crawlT = s.crawl ? s.crawlT + dt : 0; legsGo(s, dir.multiplyScalar(sp), dt); } }
      else if (s.crawl || s.vel.lengthSq() <= sp * sp) { if (!walking(s) || W.mv.wall && s.crawlHeld) crawlCarry(s, c, dir); else s.crawlHeld = null; s.crawlT = s.crawl ? s.crawlT + dt : 0; if (W.hands === 'd') { const n = Math.floor(s.crawlT / (CRAWL.hop + CRAWL.rest)); if (s.hopN !== n) { s.hopN = n; s.hopD = gripDist(s, dir); } } _v.copy(dir).multiplyScalar(W.gravity || !W.hands ? sp : sp * handsShare(s, s.crawlT)); // (weightless, the hands rule's way)
        // (dir is as long as the stick is tilted: half a stick, half the pace. A walk has no edge to carry round, and its velocity lags the keys, so it is not the way it was going)
        if (!walking(s)) s.crawl = (s.crawl || V3()).copy(_v); else { if (!s.crawl) { const n = s.contact.n; s.crawl = V3().copy(s.vel).addScaledVector(n, -s.vel.dot(n)); } toward(s.crawl, _v, GRAV.walkAcc * dt); } // a walk goes from the velocity it had toward the one asked for at walkAcc
        s.grab = false; }
    }
  }
  if (W.gravity && W.mv.ledge) { const way = crawlDirection(c.q, c.aim, c.move, _up, _v2), look = way && crawlDirection(c.q, c.aim, AHEAD, _up, _v3b); edgeStep(s, way && way.normalize(), look, !!c.tuck); } // (moves.js, ledge)
  if (legs) notePace(s);
  // the trigger works whatever is in hand (the Drift has no gun: its trigger is its claws)
  if (s.fireCd > (W.fireRate ? 1e-6 - FIRE_RATE.carry : 0)) s.fireCd -= dt;
  if (c.stow) { c.stow = false; if (!s.fr.arms) stow(s); }
  if (s.stowed && c.fire && !s.fr.arms) { c.fire = false; if (stow(s)) s.fireCd = Math.max(s.fireCd, 0.25); } // the trigger finger takes it back out, and that is all it does this time
  if (c.swap) { c.swap = false; const nx = nextWeapon(s); if (nx && draw(s, nx) && nx === 'blade' && p) p.stats.draws++; }
  // a weapon by its number, and the one held before: the swap's own draw, to a weapon named instead of the next
  if (c.slot) { const k = SLOTS[c.slot - 1]; c.slot = 0; if (s.hand !== k) { if (draw(s, k)) { if (k === 'blade' && p) p.stats.draws++; } else deny(p, carries(W, k, s) ? 'None of those left' : 'You do not carry that'); } }
  if (c.last) { c.last = false; const k = lastWeapon(s); if (k && draw(s, k) && k === 'blade' && p) p.stats.draws++; }
  // the guard follows the button. Held with the blade on your back, it draws it. Its window opens only on a fresh press after the blade has been down a while: a button held, or hammered, is a plain guard
  if (c.guard && !s.zombie && s.blade && s.hand !== 'blade' && !s.stowed && !s.fr.arms && !s.carry && draw(s, 'blade') && p) p.stats.draws++;
  const up = !!c.guard && !s.zombie && s.blade && can(W, s, 'block') && s.hand === 'blade' && !s.fr.arms && !s.carry && !s.arc && W.time >= s.guardCd;
  if (up && !s.guard) { s.guard = true; s.guardT = !s.wasGuard && W.time - s.guardDownT >= GUARD.drop ? W.time : -99; } else if (!up) lowerGuard(s);
  s.wasGuard = !!c.guard; if (up && c.guardAt) { s.guardG[0] = c.guardAt[0]; s.guardG[1] = c.guardAt[1]; } // (it turns as fast as the wrist: at once)
  ammoStep(s, c.reload && !s.zombie, dt);
  if (s.guard) { if (c.thrust && (c.slash || c.fire) && startArc(s, s.aim, c.move, null, true, true)) lowerGuard(s); c.fire = c.slash = c.throw = false; } // the blade is busy: all it does from there is the stab, and that opens it
  s.sight = !!W.sights && !!c.sight && !!s.hand && !s.stowed && !s.fr.arms && !s.zombie;
  if (s.pilot == null && W.aimAssist && W.aimAssist.reach > 0 && aimAssistHand(s)) {
    const st = s.assist || (s.assist = newAimAssistState());
    const moved = !!s.ai.aimChanged; s.ai.aimChanged = false;
    if (stepAimAssist(st, { w: W, s, eye: eyeOf(s, _ae), aim: s.aim, inSight: s.sight, moved, dt, cfg: aimAssistConfig(W.aimAssist.reach, W.aimAssist.hold) }, _ad)) {
      s.aim.copy(_ad); c.aim[0] = _ad.x; c.aim[1] = _ad.y; c.aim[2] = _ad.z;
    }
  }
  if (s.burst > 0) burstStep(s, dt); // (a handgun's burst goes on by itself)
  if (s.zombie || s.hand === 'blade') { if (c.fire) c.slash = true; }
  // weightless and hand over hand along a surface, the hands are busy: no shot until they stop (a hold is one hand, and shoots)
  else if (c.fire && !s.fr.arms && s.hand && handsBusy(s)) { if (W.time - s.busyT >= CRAWL.dry) { s.busyT = W.time; emit('busy', { id: s.id }); } }
  else if (c.fire && !s.fr.arms && s.hand) WEAPONS[s.hand].trigger(s, _v2.fromArray(c.aim), c.soft);
  c.fire = false; // a held trigger is re-sent with every command; a click is one shot
  // carrying a flag, the cut is the flag's strike, a delayed action (windup.js, FLAG_STRIKE); while any wind-up is on its way the hands are on it: no throw
  if (s.carry && c.slash) { c.slash = false; if (s.slashCd <= 0 || s.windup) startAct(s, 'flag', s.aim); }
  if (s.windup) c.throw = false;
  if (c.slash && !s.zombie && s.blade && s.hand !== 'blade' && !s.fr.arms && !s.carry && draw(s, 'blade') && p) p.stats.draws++; // a cut draws the blade off your back: the gun is away until you swap
  // the ice blade: cut, or throw it (carrying a flag, the throw sends the flag)
  // the swing, the one melee cut there is: the press starts the knife on its arc, and the sweep picks its way from the movement keys. A press during a swing is startArc's too: late enough, it is remembered. The Drift's claws rake on the press (startAct 'cut')
  if (!s.zombie && c.slash) { c.slash = false; if (!startArc(s, s.aim, c.move, null, c.thrust) && !s.arc && s.slashCd <= 0 && (s.carry || s.fr.arms || carries(W, 'blade', s))) deny(p, s.carry ? 'Both hands on the flag' : s.fr.arms ? 'Arms frozen' : 'No blade: you threw it'); }
  if (c.slash) { c.slash = false; if (!startAct(s, 'cut', s.aim) && !s.zombie && s.slashCd <= 0 && (s.carry || s.fr.arms || carries(W, 'blade', s))) deny(p, s.carry ? 'Both hands on the flag' : s.fr.arms ? 'Arms frozen' : 'No blade: you threw it'); }
  else followCut(s); // a cut that met nobody is still sweeping
  if (c.throw) { c.throw = false;
    if (s.carry) throwFlag(s, s.aim);
    else if (!throwBlade(s, s.aim) && (s.zombie || s.fr.arms || carries(W, 'blade', s))) deny(p, s.zombie ? 'The Drift does not throw' : s.fr.arms ? 'Arms frozen' : 'No sword left to throw'); }
}

// a sandbox op's weapon: the world's loadout becomes `arms` and the suit is issued it whole, the blades it threw back in its hands. What it was doing with the old weapons stops
export function rearm(s, arms) {
  if (LOADOUTS[arms] && LOADOUTS[arms].mixed) return false; // (a mixed battle is made, not armed: one suit cannot carry every soldier's loadout)
  W.arms = arms; lowerGuard(s); s.arc = null; s.windT = -1; s.cutT = -1; s.cutAim = null; s.fireCd = 0;
  issueLoadout(s); emit('arm', { id: s.id, arms, hand: s.hand }); return true;
}
// a push by whatever is there to push on. Returns false if nothing is: nothing happens, and the caller decides whether to say so
function firePush(p, s, pw) {
  // (moves.js, jump) off footing it is a jump, on the ground or just off its edge. A kick pressed over the ground waits until he has landed, and one that has waited too long is gone
  if (s.ledge && pushOffLedge(s, _v.fromArray(pw.dir), PUSH_MAX)) { if (p) p.stats.pushes++; return true; } // (moves.js, ledge: away from the wall it is a kick off it, any other way a jump)
  if (W.gravity && W.mv.jump) {
    if (canJump(s) && !(pw.body && kickTarget(s, _v.fromArray(pw.dir)))) {
      if (s.pushCd > 0) return !pw.kick; if (pw.at != null && tooEarly(pw.at)) return true;
      const v = PUSH_MIN + (PUSH_MAX - PUSH_MIN) * (pw.kick ? 0 : pw.power); if (s.roll && s.roll.own) outOfRoll(s); jumpUp(s, v); jumped(s); s.whip = null; s.roll = null; if (p) { p.stats.pushes++; p.stats.maxPush = Math.max(p.stats.maxPush, s.vel.y); } return true;
    }
    if (!s.block && !s.heldBy && !s.swing && !wallKick(s) && !(pw.body && kickTarget(s, _v.fromArray(pw.dir))) && (s.contact ? s.contact.n.y >= GRAV.footing : !s.hold && !bodyInReach(s) && !!surfaceInReach(s.pos, _n) && _n.y >= GRAV.footing)) return false;
  }
  // under gravity a foot that has touched footing it is still falling into has landed: the landing is taken first (gravity.landing), so a push pressed on that tick
  // cannot leave the surface before the fall counts. A landing that hurts sets the wait (pushCd) that refuses the push
  if (W.gravity && s.contact && !s.full) { const vn = s.vel.dot(s.contact.n); if (vn < -GRAV.rest) landing(s, s.contact.n, -vn); if (s.roll && s.roll.own) outOfRoll(s); }
  if (s.pushCd > 0) return !pw.kick; // legs that have just straightened have nothing to push with yet: a kick may wait for them, anything else is lost
  const speed = wallKick(s) ? PUSH_MAX : PUSH_MIN + (PUSH_MAX - PUSH_MIN) * (pw.kick || isKick(s) && !wallFold(s) ? Math.min(pw.power, KICK_POWER) : pw.power); let ok = false; _v.fromArray(pw.dir); // a kick has no time to coil, whatever the command calls itself: no command can make it more
  if (s.block) {
    if (s.block.lead === s && s.contact) { launch(s.block, _v, speed); ok = true; } else return true; // in a block the leader's legs are the block's; nobody else's count
  } else if (s.heldBy) { const by = s.heldBy; releaseBody(by); ok = pushOffBody(s, by, _v, speed); } // break a hold by shoving off whoever has you
  else if (pw.body && !s.swing && !s.absorb && kickTarget(s, _v)) ok = kickOff(s, kickTarget(s, _v), _v, speed); // a body in front of you, your foot on something: he goes, you stay. (Only a push that says so, `body`: the page's and an agent's do. A bot pushes to get somewhere, steer.js, and in a crowd it would kick its own squad about instead)
  else if (s.swing) { nearestSurface(s.pos, _n, R); ok = kickThrough(s, _v, speed, _n); }
  else if (s.run) ok = kickThrough(s, _v, speed, _n.copy(s.run.n));
  else if (s.absorb) ok = kickThrough(s, _v, speed, _n.copy(s.absorb.n));
  else if (s.hold && !s.contact) ok = pushOffBody(s, s.hold, _v, speed); // throw what you hold: you go the other way
  else if (s.contact) ok = pw.kick && s.vel.lengthSq() > 1 ? kickThrough(s, _v, speed, s.contact.n) : push(s, _v, speed);
  else { const other = bodyInReach(s); if (other) ok = pushOffBody(s, other, _v, speed); else if (pw.kick && surfaceInReach(s.pos, _n)) ok = kickThrough(s, _v, speed, _n); else return false; }
  if (ok) { s.whip = null; s.roll = null; if (p) { p.stats.pushes++; p.stats.maxPush = Math.max(p.stats.maxPush, speed); } }
  return ok || !pw.kick; // a refused push is still an answer; only a kick waits
}
// in a clinch WASD climbs round the other body: the line between you turns, in the view's axes
function climbRound(s, c) {
  const [mx, my] = c.move; if (Math.hypot(mx, my) < 0.05) return;
  _q.fromArray(c.q); _r.set(1, 0, 0).applyQuaternion(_q); _u.set(0, 1, 0).applyQuaternion(_q);
  s.holdS.climb.copy(_u).multiplyScalar(mx).addScaledVector(_r, -my).setLength(HOLD.turn);
}
// held, the move keys twist against the grip: a torque on the pair (physics.holdStep) the way they would turn the view, D to the right, W over forward; half a stick, half the torque
function twistRound(s, c) {
  const [mx, my] = c.move, len = Math.min(1, Math.hypot(mx, my)); if (len < 0.05) return;
  _q.fromArray(c.q); _r.set(1, 0, 0).applyQuaternion(_q); _u.set(0, 1, 0).applyQuaternion(_q);
  s.heldBy.holdS.twist.copy(_u).multiplyScalar(-mx).addScaledVector(_r, -my).setLength(HOLD.twist * len);
}
// (moves.js, air) steering in the air where he has weight: over the ground only, the way the keys would walk him. It turns him or slows him, and what he gains is never past `keep` or the speed he had
const _up = V3(0, 1, 0), _v3b = V3(), AHEAD = [0, 1];
function airSteer(p, s, c, dt) {
  const A = W.mv.air, dir = crawlDirection(c.q, c.aim, s.line && W.mv.rope.swing ? [c.move[0], 0] : c.move, _up, _v2); if (!dir) return;
  const dv = A.acc * dt * s.mass / (s.mass + s.load), had = Math.hypot(s.vel.x, s.vel.z), most = Math.max(A.keep, had); let x = s.vel.x + dir.x * dv, z = s.vel.z + dir.z * dv; const l = Math.hypot(x, z); if (l > most) { x *= most / l; z *= most / l; }
  s.vel.x = x; s.vel.z = z; s.trimming = true; if (p) p.stats.trimmed += dv * Math.min(1, Math.hypot(dir.x, dir.z));
  s.spin.multiplyScalar(dexp(-SPIN.trimStop * dt));
}
// suit trim, in the air: W along the look, S against it, A and D across it. It corrects a flight rather than making
// one: the budget is a few m/s of delta-v, and only touching something refills it
function trimFlight(p, s, c, dt) {
  if (W.gravity && W.mv.air) return airSteer(p, s, c, dt);
  const mx = c.move[0], my = s.line && W.mv.rope.swing ? 0 : c.move[1], len = Math.min(1, Math.hypot(mx, my)); if (len < 0.05 || s.trim <= 0) return; // (on a rope to swing on, W and S are the reel's alone)
  _f.fromArray(c.aim); _q.fromArray(c.q); _r.set(1, 0, 0).applyQuaternion(_q);
  _v.copy(_f).multiplyScalar(my).addScaledVector(_r, mx).normalize();
  const dv = Math.min(s.trim, trimAccOf(W) * len * dt * s.mass / (s.mass + s.load));
  s.vel.addScaledVector(_v, dv); s.trim -= dv; s.trimming = true; if (p) p.stats.trimmed += dv;
  s.spin.multiplyScalar(dexp(-SPIN.trimStop * dt)); // the jets also take out a spin
}

// candidates a pilot can jump into: active, unpiloted soldiers of the same army, own toon first, then nearest
export function takeoverCandidates(w, pilotId) {
  bind(w); const p = w.pilots[pilotId]; if (!p) return [];
  const from = p.soldier.pos;
  // a body that can still push off comes before one with frozen legs; then your own toon; then the nearest
  return p.army.soldiers.filter(m => isActive(m) && m.pilot == null)
    .sort((a, b) => (a.fr.legs - b.fr.legs) || ((a.toon !== p.soldier.toon) - (b.toon !== p.soldier.toon)) || a.pos.distanceToSquared(from) - b.pos.distanceToSquared(from));
}
export const canTakeover = (w, pilotId) => { const p = w.pilots[pilotId]; return !!p && !isActive(p.soldier) && p.soldier.outT != null && w.time - p.soldier.outT >= TAKEOVER_DELAY; };
function tryTakeover(p) {
  if (!canTakeover(W, p.id)) return;
  const next = takeoverCandidates(W, p.id)[0]; if (!next) return;
  const from = p.soldier; attach(p, next); p.stats.takeovers++;
  emit('takeover', { pilot: p.id, from: from.id, to: next.id });
  log(`You take over ${p.army.short} ${next.toon + 1}-${next.idx + 1}.`, 'ours', p.side, p.id);
}

/* ================= gate rule ================= */
// side attacks enemyGateZ(side); four of its helmets on the corners light them, then a fifth through wins
function gateStep(side, dt) {
  const g = W.gates[side], cz = enemyGateZ(side), sg = Math.sign(cz);
  const army = humanArmy(W, side); if (!army) return;
  for (let i = 0; i < 4; i++) {
    const [cx, cy] = CORNERS[i]; let on = false;
    for (const s of army.soldiers) { if (s.full) continue; const dx = s.pos.x - cx, dy = s.pos.y - cy, dz = s.pos.z - cz; if (dx * dx + dy * dy + dz * dz < 2.6 * 2.6) { on = true; break; } }
    g.dwell[i] = on ? Math.min(g.dwell[i] + dt, TUNE.cornerHold + 0.6) : Math.max(g.dwell[i] - dt * 2, 0);
    // lit once a helmet has held it TUNE.cornerHold seconds, dark only once the dwell has nearly drained: no flicker
    const was = g.corners[i]; g.corners[i] = was ? g.dwell[i] > 0.1 : g.dwell[i] >= TUNE.cornerHold;
    if (g.corners[i] !== was) {
      const loud = g.corners[i] && W.time - g.lastOn[i] > 6; if (loud) { g.lastOn[i] = W.time; log(`Helmet on corner ${i + 1}`, 'gate', side); }
      emit('corner', { side, i, on: g.corners[i], loud, at: [cx, cy, cz] });
    }
  }
  const armed = g.corners.every(Boolean);
  if (armed !== g.armed) { g.armed = armed; emit('armed', { side, armed }); if (armed) log('Four corners held. Send the fifth through.', 'gate', side); }
  if (!armed) return;
  for (const s of army.soldiers) {
    if (s.full || (s.pos.z - cz) * sg < 0.6 || !overGate(s.pos.x, s.pos.y)) continue;
    const isCorner = CORNERS.some(([cx, cy]) => sq(s.pos.x - cx) + sq(s.pos.y - cy) + sq(s.pos.z - cz) < 2.6 * 2.6);
    if (!isCorner) { finish(side, 'gate', s); return; }
  }
}

/* ================= win conditions ================= */
// result.winner is the winning side, or -1 for a draw. outcome() reads it from one side's point of view
export function finish(winner, how, who) {
  if (W.result || W.def.endless) return; // (the Command Range never ends)
  W.result = { winner, how, by: who ? who.id : -1, time: W.time };
  emit('end', W.result);
}
export const outcome = (w, side = 0) => !w.result ? null : w.result.winner === -1 ? 'draw' : w.result.winner === side ? 'win' : 'loss';
export const countActive = (w, side) => { let n = 0; for (const s of w.soldiers) if (s.army.side === side && isActive(s)) n++; return n; };
function checkWin() {
  if (W.training || W.def.endless) return;
  const a = countActive(W, 0), b = countActive(W, 1);
  if (a === 0 && b === 0) return finish(-1, 'freeze'); // both swept in the same tick: nobody's win, not side 0's for being counted first
  if (b === 0) return finish(0, 'freeze');
  if (a === 0) return finish(1, 'freeze');
  // a stalemate wins nothing. (A big room's long battle burns both armies down until no margin that size is left to have: there, twice the survivors is a rout too)
  const routs = (x, y) => x >= y + TUNE.callMargin || (H > 60 && x >= 2 * y);
  if (W.time > W.timeLimit) { W.called = [a, b]; return finish(routs(a, b) ? 0 : routs(b, a) ? 1 : -1, 'called'); }
  const lull = W.time - W.lastFreezeT;
  if (lull > 60 && W.time > 90) {
    if (b <= 8 && a >= 2 * b) { W.called = [a, b]; return finish(0, 'called'); }
    if (a <= 8 && b >= 2 * a) { W.called = [a, b]; return finish(1, 'called'); }
  }
}
export function finishTraining(w) { bind(w); finish(0, 'training', w.pilots[0] && w.pilots[0].soldier); }

/* ================= the tick ================= */
export function step(w, dt = STEP) { return w.halls ? hallsTick(w, dt, stepOne, createWorld) : stepOne(w, dt); }
function stepOne(w, dt) {
  bind(w); if (w.mvDown !== w.gravity > 0) giveMoves(w);
  w.time += dt; w.tick++;
  if (w.training) for (const s of w.soldiers) if (s.orb && s.full && w.time - s.hitT > TUNE.orbDark) { s.fr = { head: false, torso: false, arms: false, legs: false }; s.full = s.disabled = false; s.outT = null; emit('orbdark', { id: s.id }); }
  for (const s of w.soldiers) if (s.slashCd > 0) s.slashCd -= dt;
  if (w.rests) restStep(); // (far from every player nobody thinks or moves: far.js)
  for (const p of w.pilots) applyPilot(p);
  for (const s of w.soldiers) { if (s.rest || stopped(s) && s.pilot == null) continue; const p = s.pilot != null ? w.pilots[s.pilot] : null; applyCommand(s, p ? p.cmd : s.ai.cmd, dt, p); }
  if (w.still) stillBefore(dt); // (everyone else stopped: stop.js)
  windupsStep(); // (delayed actions: windup.js)
  if (w.brink) brinkStep(); // (past the edge of the city there is no weight and no air: brink.js)
  if (riverOn(w.map)) riverStep(dt); // (the water: river.js)
  if (w.car) towStep(dt, true); // (the ropes on the car go with it: tow.js)
  physicsStep(dt);
  if (w.still) stillAfter();
  if (w.sandbox || w.own) sandboxStep(); // (what the sandbox holds still stays where it is held)
  linesStep(dt);
  bladesStep(dt);
  if (w.grenades.length) grenadesStep(dt);
  if (!w.gravity) looseStep(dt); // (weapons loose in the room, and taken: loose.js)
  arcsStep(dt);
  if (w.guns) gunsStep(dt);
  if (w.car && !w.still) { carStep(dt); towStep(dt, false); }
  if (w.seats) seatStep(); // (who can no longer sit there is up: seat.js)
  if (w.people && !w.still) peopleStep(dt); // (the people in the streets: people.js)
  if (w.robot && !w.still) robotStep(dt); // (the annoying robot companion: robot.js)
  if (w.gorilla) w.still ? gorillaStill() : gorillaStep(dt); // (a giant gorilla after the players: gorilla.js)
  if (w.chase && !w.still) chaseStep(dt); if ((w.police || w.call) && !w.still) policeStep(dt);
  for (const s of w.soldiers) if (!s.held) soldierThink(s, dt);
  if (!w.still) for (const a of w.armies) if (a.commander === 'ai' && !a.inert) commanderStep(a, dt);
  if (!w.still) signStep(); // (what the bots show each other: signs.js. It emits and changes nothing)
  if (w.result) return w;
  if (!w.gravity) for (const s of w.soldiers) if (!s.held) thawArms(s, ARMS.thaw); // (weightless: frozen arms take the weapons, and come back; under gravity they are an Out, combat.freezePart)
  if (w.games && !w.still) gamesStep(dt); // (before the arena's own tick: it says when one who is out comes back)
  if (w.arena) arenaStep(dt);
  else {
    for (const s of w.soldiers) if (!s.held) thawLegs(s, LEGS_THAW);
    if (w.def.endless) targetsStep();
    if (!w.training) { gateStep(0, dt); if (w.versus) gateStep(1, dt); }
    // (no mop-up in the Command Range: a squad there goes only where it is ordered)
    if (Math.floor(w.time) !== Math.floor(w.time - dt) && !w.training && !w.def.endless) for (const a of w.armies) if (a.commander === 'human') updateMopUp(a);
  }
  if (w.time - w.lastWinCheck > 0.5) { w.lastWinCheck = w.time; if (w.arena) arenaCheckWin(); else checkWin(); }
  return w;
}
export function drainEvents(w) { const e = w.events; w.events = []; return e; }

// for aiming UI: what is under a ray from a pilot's eye
export function probe(w, origin, dir, pilotId = 0) { bind(w); const p = w.pilots[pilotId]; return castShot(p ? p.soldier : null, origin, dir); }
// what a push right now would push off: a surface, another body in reach, or nothing
export function pushSource(w, pilotId) {
  bind(w); const p = w.pilots[pilotId]; if (!p) return null; const s = p.soldier;
  if (s.full || s.fr.legs) return null;
  const at = !s.swing && !s.absorb && s.aim ? kickTarget(s, s.aim) : null; if (at) return { kind: 'body', n: _v3.subVectors(s.pos, at.pos).normalize().clone(), share: 0, other: at, kick: true }; // (he goes and you stay)
  if (s.contact) return { kind: s.contact.kind, n: s.contact.n, share: 1 };
  const o = bodyInReach(s); if (!o) return null;
  return { kind: 'body', n: _v3.subVectors(s.pos, o.pos).normalize().clone(), share: pushShare(s, o), other: o };
}

// (BARE keeps the number it had before the handgun's loadout, which comes after it: a battle hashes as it did)
const ARMS_KEYS = [...Object.keys(LOADOUTS).filter(k => k !== 'sidearm'), BARE, 'sidearm'];
const parried = (w, s) => w.time - s.riposteT <= STAB.riposte;
// a compact fingerprint of the physical state, for determinism checks and desync detection
export function stateHash(w) {
  let h = 2166136261 >>> 0;
  const mix = x => { const v = Math.round(x * 1000) | 0; h = Math.imul(h ^ v, 16777619) >>> 0; };
  for (const s of w.soldiers) { mix(s.pos.x); mix(s.pos.y); mix(s.pos.z); mix(s.vel.x); mix(s.vel.y); mix(s.vel.z); mix((s.full ? 1 : 0) + (s.fr.legs ? 2 : 0) + (s.fr.arms ? 4 : 0)); mix(s.spin.x); mix(s.spin.y); mix(s.spin.z); mix(s.charge); if (w.gravity) { mix(s.gas); for (const l of [s.line, s.line2]) if (l && l.wraps) mix(l.wraps.length); mix(s.stunT); mix(s.handT[0]); mix(s.handT[1]); mix(s.smallT); mix(s.rollCd); mix(s.rollTry); mix(s.roll ? s.roll.end : -1); mix(s.hit ? s.hit.tick : -1); }
    // the swing: folded in only while a blade is in the air, so a hash recorded before the swing still holds
    if (s.guard) { mix(s.guardG[0]); mix(s.guardG[1]); } if (s.twoT >= 0) mix(s.twoT); // (both hands on the sword: only while they are)
    const a = s.arc; if (a) { if (a.heavy) mix(2); if (a.kind > 1) mix(a.kind); mix(a.t0); mix(a.th); mix(a.n); mix(a.q ? 1 : 0); for (let i = 0; i < 3; i++) { mix(a.a[i]); mix(a.d[i]); } } }
  if (w.reelRope || w.moves || w.mv.rope.swing) for (const s of w.soldiers) for (const l of [s.line, s.line2]) if (l) { mix(l.r); mix(l.u); if (l.car) { mix(l.car[0]); mix(l.car[1]); mix(l.car[2]); } if (w.tick - l.pay <= 1) mix(l.pay); } // (a rope running out behind him: only while it does) (the rope that winds: its length and its reel, only in a world that asked for its moves by name, or whose row has a rope to swing on)
  for (const s of w.soldiers) if (s.slab) { mix(-23); mix(s.id); } // (the Slab in a hand: only while there is one)
  for (const s of w.soldiers) if (s.lefty) { mix(-19); mix(s.id); } // (a left-hander: only while there is one)
  for (const s of w.soldiers) if (s.windup) { mix(s.id + 1); mix(1 + ACT_NAMES.indexOf(s.windup.act)); mix(s.windup.t); } // (a delayed action on its way: only while one is, so a world without hashes as it did)
  if (w.wind) for (const s of w.soldiers) if (s.wind < 1) { mix(s.wind); mix(s.windT); mix(s.winded ? 1 : 0); }
  if (w.chase) chaseMix(w, mix);
  if (w.games) gamesMix(w, mix);
  if (w.car) carMix(w, mix);
  if (w.items) itemsMix(w, mix); // (only once there is one in it)
  if (w.seats) seatMix(w, mix); // (who sits: only while somebody does)
  if (w.people) peopleMix(w, mix);
  if (w.robot) robotMix(w, mix);
  if (w.gorilla) gorillaMix(w, mix); // (only while there is one)
  if (w.still) for (const s of w.soldiers) if (s.held) { mix(s.held.v.x); mix(s.held.v.y); mix(s.held.v.z); } // (everyone stopped: what each will go on with)
  for (const b of w.blocks) { mix(b.L.x); mix(b.L.y); mix(b.L.z); }
  if (w.botTune) for (const side of [0, 1]) { const o = w.botTune[side]; if (!o) continue; mix(side + 1); for (const key of Object.keys(o).sort()) { mix(key.length); for (const v of [].concat(o[key])) mix(+v || 0); } } // (a side's own bot numbers, gravitybot.tuneOf: only where some are set)
  for (const s of w.soldiers) if (s.burst > 0) { mix(-11); mix(s.id); mix(s.burst); mix(s.burstT); mix(s.burstAim.x); mix(s.burstAim.y); mix(s.burstAim.z); } // (a handgun's burst on its way: only while there is one)
  if (w.edits) for (const e of w.edits) { mix(e.n); mix(e.x0); mix(e.z0); mix(e.x1); mix(e.z1); } // (boxes a sandbox op took out or put in, pits dug: only where there are some)
  // grenades: how many each suit has left, only where the loadout issues any, and the ones in the air, only while there are some
  if (grenadesOf(w)) for (const s of w.soldiers) mix(s.grenades);
  // a mixed battle: the loadout each soldier was dealt, and when
  if (isMixed(w)) for (const s of w.soldiers) { mix(1 + MIXED.pick.indexOf(s.arms)); mix(s.armsT); }
  // anywhere else, a suit carrying his own (nothing, after frozen arms, or what he took at his crate): only while one does, so a world where nobody has hashes as it did
  else for (const s of w.soldiers) if (s.arms && w.star !== s.id) { mix(2 + ARMS_KEYS.indexOf(s.arms)); mix(s.armsT ?? -1); }
  // (a gunner who took the gun with the action, not by holding Grab: one more than his id's place, so a world that only ever held Grab hashes as it did)
  if (w.guns) for (const g of w.guns) { mix(g.by == null ? 0 : g.by + 1 + (w.soldiers[g.by].latched ? w.soldiers.length : 0)); mix(g.heat); mix(g.jam); mix(g.cd); mix(g.aim.x); mix(g.aim.y); mix(g.aim.z); }
  // (the machine guns, and when each suit may next be given grenades at one: only on a map that has some)
  if (w.guns) for (const s of w.soldiers) mix(s.crateT);
  // mines: how many each suit has left, only in a battle with them, and the ones laid, only while there are some
  if (w.minesOn) for (const s of w.soldiers) mix(s.mines);
  if (w.crouch) for (const s of w.soldiers) { if (parried(w, s)) mix(s.riposteT); const a = s.arc; if (a) { mix((a.p ? 1 : 0) + (a.nt ? 2 : 0) + (a.wet ? 4 : 0)); mix(a.left ?? 1); if (a.beat) for (const id of a.beat) mix(id + 1); } } // (what a swing carries to its next tick, and a parry the stab after it is quick from)
  if (w.crouch) for (const s of w.soldiers) mix(s.crouched ? 1 : 0); // (the crouch draft: only in a world that has it on)
  if (w.gravity > 0 && w.mv.ledge) for (const s of w.soldiers) edgeMix(s, mix); // (an edge being climbed, a hand with a glove on: only in a room whose row has them)
  if (w.wallMoves || w.moves || w.mv.rope.swing) for (const s of w.soldiers) mix((s.absorb ? 1 : 0) + (s.swing ? 2 : 0)); // (the moves at a wall: the same)
  if (w.gravity && w.mv.wall && w.mv.wall.run) for (const s of w.soldiers) if (s.run) { mix(s.id + 1); mix(s.run.t); mix(s.run.n.x); mix(s.run.n.y); mix(s.run.n.z); } // (a run along a wall: only in a room that has them)
  if (w.gravity && w.mv.roll) for (const s of w.soldiers) if (s.roll && s.roll.own) { mix(-17); mix(s.id); } // (a roll that came by itself: only in a room that has them)
  if (w.gravity && w.mv.jump) for (const s of w.soldiers) if (s.hop) { const h = s.hop; mix((h.was ? 1 : 0) + (h.used ? 2 : 0)); mix(h.at); mix(h.foot); if (h.up) { mix(h.up.y); mix(h.up.t); } } // (the jump and its key: only in a room that has it)
  if (w.prone) for (const s of w.soldiers) { mix(s.prone ? 1 : 0); mix(s.legsTuck ? 1 : 0); } // (lying flat: only in a world that has it on)
  if (w.stance) for (const s of w.soldiers) { mix((s.wantCrouch ? 1 : 0) + (s.prone ? 2 : 0) + (s.slide ? 4 : 0) + (s.dive ? 8 : 0) + (s.braking ? 16 : 0)); mix(s.riseT || 0); if (s.slide) { mix(s.slide.speed); mix(s.slide.relT); } }
  if (w.brace) for (const s of w.soldiers) mix(s.braceT); else for (const s of w.soldiers) if (s.braceT >= 0) { mix(-13); mix(s.id); mix(s.braceT); } // (a handgun braced, in a world without the draft) // (the brace draft: when each suit took hold, -1 for none; only in a world made with it)
  if (w.mines && w.mines.length) for (const m of w.mines) { mix(m.id); mix(m.owner); mix(m.t); mix(m.pos.x); mix(m.pos.y); mix(m.pos.z); }
  if (w.grenades && w.grenades.length) for (const g of w.grenades) { mix(g.id); mix(g.pos.x); mix(g.pos.y); mix(g.pos.z); mix(g.vel.x); mix(g.vel.y); mix(g.vel.z); mix(g.fuse); }
  // weapons as things (loose.js): the ones loose in the room and what each suit picked up, only where there are some, so a world without hashes as it did
  for (const l of w.mags) { mix(l.id); mix(l.n); mix(l.pos.x); mix(l.pos.y); mix(l.pos.z); mix(l.vel.x); mix(l.vel.y); mix(l.vel.z); }
  for (const l of w.loose) { mix(l.id); mix(SLOTS.indexOf(l.kind)); mix(l.n); mix(l.pos.x); mix(l.pos.y); mix(l.pos.z); mix(l.vel.x); mix(l.vel.y); mix(l.vel.z); }
  for (const s of w.soldiers) if (s.kit) { mix(s.id + 1); for (const k of s.kit) mix(SLOTS.indexOf(k)); mix(s.grenades); }
  // magazines (ammo.js): every one a suit has and what is in it, and a change under way; only in a world made with them
  if (clipsOn(w)) for (const s of w.soldiers) if (s.am) { mix(s.rl); if (s.rlD) mix(-3); if (s.sgStage) mix(s.sgStage === 'open' ? 11 : s.sgStage === 'shell' ? 12 : 13); for (const k of AMMO_KINDS) { const A = s.am[k]; if (A) { if (A.no) mix(-2); if (A.nx != null) mix(-4 - A.nx); mix(A.in + 1); mix(A.sp.length); for (const n of A.sp) mix(n); } } }
  for (const s of w.soldiers) if (s.sight) { mix(-23); mix(s.id); } // (a sight at the eye: only while there is one)
  if (w.aimAssist) { mix(-29); mix(w.aimAssist.reach); mix(w.aimAssist.hold); for (const s of w.soldiers) if (s.assist && s.assist.id >= 0) { mix(s.id); mix(s.assist.id); mix(s.assist.mode === 'ads' ? 1 : 2); mix(s.assist.t); } }
  if (w.halls) hallsMix(w, mix, stateHash); if (w.brink) brinkMix(w, mix);
  mix(w.time); mix(1); /* (every world swings now: folded in as when the swing was a world's own, so those hashes hold) */ if (w.fireRate) mix(w.fireRate); if (w.gravity) mix(w.gravity); // (folded in only where there is some: a world without gravity hashes as it always did)
  return h.toString(16).padStart(8, '0');
}

export { isActive, enemyGateZ };
