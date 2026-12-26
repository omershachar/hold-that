// Room geometry and tuning shared by the sim, the client and the server. No DOM, no renderer.
import { ARENAS } from './arenas/index.js';
import * as THREE from 'three';

// the room's size is the current world's: bind() sets it, the way it sets W, and these bindings follow
export let H = 60, L = H * 2;              // half the distance between the gates; gates on the z walls
export const GATE_HALF = 4;               // gate opening is 8 m square
export const CORRIDOR = 7;                // tunnel depth behind each gate
// the rooms: 'steel' is the 120 m cube; 'sphere' is a glass ball with a flat hub at each pole, gates in the hubs, the same 120 m gate to gate
// 'deep' is the same ball nearly twice the size, with star fields built to be fought over
export const MAPS = { steel: 'Steel Cube', sphere: 'The Sphere', deep: 'The Deep', hull: 'The Hull' };
export const DEFAULT_MAP = 'sphere';
// rooms for development only: createWorld takes them, and no menu, room server or agent offers them (those read MAPS).
// 'dojo' is a bare cube 28 m wall to wall for trying a fight in: the same gates, a few small stars, nothing far away
// 'forest' is a wide box with gravity: a ground, tall square trunks and a few boughs, where the two ropes are how you move (GRAV, and battles.FOREST)
// 'wilds' is the forest made big: a kilometre of blocky ground, rivers and forests, with a walled town in the middle (wilds.js, WILDS)
// 'deepwood' is two kilometres of old forest with giant trees, a gorge and more giants, and no town (deepwood.js, DEEPWOOD)
// 'lab' is a small white room with gravity and nothing in it, for trying swords: a floor, four walls and a ceiling, one duel, and one giant unless told none (battles.LAB)
// 'cube' is the sandbox's room: the Steel Cube made 28 m wall to wall, drawn as the Steel Cube is, with six handholds and nothing else (battles.CUBE_STARS)
// 'city' is 320 m of streets and towers with gravity, to swing through and climb (city.js): a duel's room, and the City under Training
// 'playground' is a loop with a place for every move, with gravity or without (playground.js): a duel's room
export const DEV_MAPS = { dojo: 'The Dojo', cube: 'The Cube', forest: 'The Forest', wilds: 'The Wilds', deepwood: 'The Deepwood', lab: 'The Lab', city: 'The City', playground: 'The Playground' };
export const BOX_MAPS = ['steel', 'dojo', 'cube', 'forest', 'wilds', 'deepwood', 'lab', 'city', 'playground']; // the rooms with flat walls and box stars; the rest are glass balls
// a duel in one of these rooms starts with each suit floating in the open instead of on its gate's wall: [metres from the centre, on the line between the gates; metres between two suits of a side]
export const DUEL_START = { dojo: [6, 2.8], cube: [6, 2.8] };
// gravity: metres a second squared, downward along -Y, on every free body of a world (world.gravity). None anywhere but the forest, and a world with none is the game as it was.
// g: the forest's. most: the most a world may be given. terminal: the fastest anything falls (m/s). footing: how nearly up a surface's normal must point (its y) to be stood on: the ground, the top of a bough or of a trunk.
// walk: the move keys on footing (m/s). climb: the move keys, hand over hand, on anything steeper. rest: a body that cannot catch (frozen, or its arms are) meeting footing slower than this (m/s) stays down instead of bouncing.
// friction: what footing takes from such a body's slide, as a share of its weight. roll: how fast its tumble dies there (1/s). ropeLife: seconds a rope on the room lasts (LINE.life has no place where a rope is what holds you up).
// air: the suit's trim here (m/s2; weightless rooms keep TRIM.acc), out of TRIM.budget's 5 m/s a flight, so it steers a flight hard and still holds nobody up.
// jump: a full push off anything here (m/s; weightless rooms keep PUSH_MAX): every push, a tap's too, is jump / PUSH_MAX of what it is elsewhere, for everyone. rope: how far a rope reaches here (m; weightless rooms keep LINE.range)
// The numbers from walk to giantCut that are not about the roll are the owner's, played in the tuning panel and made the rules (g 14, walk 12.5, air 17, jump 11, pull 60 ...); the perch keeps the 3x over refill it was built with
// The rope under gravity (gravity.js) is a length that only ever shortens, and a powered pull along it for as long as the hand holds it and the tank has gas:
// kick: m/s toward the anchor the moment it catches (it costs kick / pull seconds of gas). pull: m/s2 toward the anchor. power: W/kg, so the pull is no more than power / the speed along the rope.
// pullMost: the most two ropes pull together (m/s2). soft, hard: a pull that would add speed fades to nothing between these speeds (m/s), and nothing flies faster than hard.
// breakG: the turn (m/s2, as LINE.maxG, which still stalls the pull) past which a taut rope breaks.
// refire: seconds before a hand can fire again after its rope comes off. miss: seconds a shot that caught nothing costs that hand.
// gas: the tank, in seconds of one rope's pull (two burn double). refill: seconds of pull that come back each second with footing: standing, or holding or climbing something. With none a rope holds its length and does not pull.
// walk: m/s on footing, reached at walkAcc m/s2 from where the body was going (half a second from a standstill). walkStop: m/s2 to a stop once the keys are up, quicker than the start:
// legs brake harder than they push off, and a stop that ends half a metre on keeps a duellist on foot where he meant to stand. Climbing (climb, m/s) is at once, as it was
// reel: the move keys on a rope that pulls, with Grab up (Grab is the brake's), whether or not the trim jets fire as well (W: go harder, S: ease off). S (move back past reelDead) stops the pull: the rope holds its length, a pendulum, and burns nothing. W pulls reelHard times as hard and burns gas reelHard times as fast
// perch: the refill instead, with footing on a star whose part is in perchOn (up a tree, on a roof): fast, so a pilot can leave a perch, dive on a giant's nape and get back up with gas to spare
// The impact: one rule for every surface, read from the speed into it at contact (m/s). Under hurt nothing; from hurt a stagger of `stagger` ticks (no rope, no push, no cut, and the ropes come off);
// from hurtLegs the legs freeze as well; from hurtFull the whole suit.
// jumpUp: a push off footing leaves at least this share of its speed straight up, whatever the look, so a tap looking level still leaves the ground (7 m/s x jump / PUSH_MAX x 0.72 under g: about half a metre)
// The roll, on Tuck's press. Landing: a press rollBefore ticks or fewer before the contact, or rollAfter after it, makes the result one tier less and keeps rollKeep of the speed along the surface for rollTicks ticks;
// at rollMost m/s or more into the surface it does nothing (56.25: 36 scaled as the hurt numbers were, 50/32, so a roll saves the same share of a fall). A press that meets nothing in its window is the only one for rollLock ticks.
// In the air, with a move key down: rollBurst m/s that way, the body rollR m round to anything aimed at it for rollSmall ticks, and no other for rollCd seconds after its rollTicks.
// The dash: in the air with the roll still waiting (rollCd), the same press is the same burst for dashGas seconds of the tank (none if it has less), and nothing else: no smaller body, no new wait but rollLock
// On footing: rollBurst m/s along the ground for rollGround metres, then standing, and the same wait
// The landing roll (a world made with `roll`, as the game's own are; gravity.landRoll): Tuck held as a live body meets any surface at rollFrom m/s or more into it, and under the speed that takes the legs (hurtLegs),
// turns the whole arrival along the surface, the way it was going (slower along it than rollLook m/s: the way he looks): rollKeep of it, no more than rollTop m/s but never less than he had along it. For rollLand ticks
// he rolls: no hands, no legs, no steering. Then he is on his feet, walking from the speed he has
// Arriving: nearer the anchor than `near` (m) a rope no longer pulls, it only holds. With Grab held a rope is a way in to land: within landFrom (m) of the anchor it brakes the speed toward the anchor
// down to landSpeed (m/s, under the first impact) at up to `pull`, and further out it does not wind you up faster than that brake can take off again.
// giantCut: the speed (m/s) a blade must have against a giant's weak spot to drop it.
// fight: the most a walk goes with the guard up or both hands on the sword, m/s. WALK_IN: a room with a walk of its own: the lab is 60 m across, and at the forest's 12.5 two swordsmen meet before either can lift a guard
// CLIMB_IN: the same for hands on a wall: the city is climbed, 100 m at a time
// WALL: the floating rooms' moves at a wall, in a room with gravity (a world made with wallMoves; physics.offWall). from: the least speed into a wall (m/s) that folds a body on it with no Grab held;
// off: the clear air under his feet (m) for a wall to count as met in the air: under it he is on the ground beside it, and it is the wall it always was
export const WALL = { from: 3, off: 0.6 };
export const WALK_IN = { lab: 6 }, CLIMB_IN = { city: 7 };
export const GRAV = { fight: 4, g: 14, most: 50, terminal: 60, footing: 0.7, walk: 12.5, walkAcc: 25, walkStop: 40, climb: 2, rest: 1.5, friction: 0.8, roll: 6, ropeLife: Infinity,
  air: 17, jump: 11, rope: 60,
  kick: 12, pull: 60, power: 2000, pullMost: 70, soft: 55, hard: 75, breakG: 600, refire: 0.2, miss: 0.3, gas: 11.5, refill: 7.5, perch: 22.5, perchOn: ['trunk', 'bough', 'roof', 'tower', 'wall'],
  hurt: 25, hurtLegs: 36.5, hurtFull: 50, stagger: 30, jumpUp: 0.72,
  rollBefore: 12, rollAfter: 8, rollKeep: 0.85, rollMost: 56.25, rollLock: 36, rollTicks: 18, rollBurst: 6, rollR: 0.7, rollSmall: 12, rollCd: 2, rollGround: 4, dashGas: 0.5, rollFrom: 3.5, rollLand: 36, rollTop: 22, rollLook: 1.5,
  reelHard: 1.35, reelDead: 0.5, near: 5, landFrom: 15, landSpeed: 9, giantCut: 5.5 };
// ROPE_IN: a room with a rope of its own, GRAV with some numbers changed. The city's streets are 14 m wide and a rope there is to swing on, all day: a pull a third as hard, slower at the top, off a tank that does not empty (burn), no wall hurts you (safe), and a rope sent into open air finds a wall near the crosshair (find)
export const ROPE_IN = { city: Object.assign(Object.create(GRAV), { kick: 3, pull: 18, power: 900, pullMost: 25.2, soft: 24, hard: 38, burn: 0, safe: true, find: true }) };
// a giant (giants.js), in metres, as the middle size is built; the others are the same figure scaled to their height. height: the top of its head. legs, torso, head: each a box [across the shoulders, tall, front to back],
// standing one on the other with the head's top at `height`: between the torso and the head is the neck, with nothing in it but the weak spot. weak: that box, at the back of the neck (behind where the head looks),
// its middle weakUp over the ground, as wide as the neck and as tall as the gap with a little of the torso's top and the head's bottom, so a blade that passes the back of the neck meets it. napeFrom: metres behind the middle of the body (along its look, scaled with the giant) the hand must be for a blade to cut the weak spot: a long sword swung from in front passes through the head and does not reach it. clear: no giant stands nearer a start than this.
// sizes: the three heights. walk: m/s hunting, by size; wander: the share of it when it has nobody to hunt; turn: rad/s the body turns, by size; look: rad/s the head turns, and neck: the most it turns off the body.
// sight: metres it notices a pilot at (in line of sight, within fov: the cosine off its look, over the ground; nearer than `feel` it notices one behind it too); forget: seconds before a pilot it lost is given up.
// roam: metres from where it first stood that it wanders. reach: the arm, as a share of the height (from the shoulder at `shoulder` of the height); hand: its radius, [m, + share of the height]; arm: the arm's thickness the same way.
// swipe: seconds a swipe takes, by size (the first `windup` of it drawing back); grab: seconds the hand takes to reach; hold: seconds a pilot is held before it is Down; lift: seconds to bring it up to the face.
// grabShare: how many of its attacks are grabs. stomp: seconds the foot is up, by size; stompR: the reach of the stomp round the foot, as a share of the height; stompSpeed: the impact it makes (m/s), by size.
// armOff: seconds an arm cut at speed hangs useless. cd: seconds between attacks. stride: a step, as a share of the height
export const GIANT = { height: 15, legs: [3, 9, 2.4], torso: [5, 3.2, 3], head: [2, 2.2, 2.2], weak: [2.2, 1.4, 1.2], weakUp: 12.5, napeFrom: 0, clear: 20,
  sizes: [8, 15, 25], walk: [6, 4.5, 3], wander: 0.4, turn: [1.5, 1, 0.7], look: 2.5, neck: 1.2, sight: 120, fov: -0.2, feel: 8, forget: 6, roam: 50,
  reach: 0.62, shoulder: 0.8, hand: [0.5, 0.07], arm: [0.3, 0.03], swipe: [0.9, 1.1, 1.4], windup: 0.4, grab: [0.6, 0.8, 1], hold: 4, lift: 1.2, grabShare: 0.4,
  stomp: [0.6, 0.8, 1], stompR: 0.3, stompSpeed: [16, 22, 30], armOff: 15, cd: 1.2, stride: 0.42,
  // fury: how mad the giants are, 0 (calm: every number above, as they always were) to 2 (nightmare); 1 is the game's. Each of `mad` is [calm, mad, nightmare], read in a straight line between
  // them at the fury (giants.js fury()); null in the calm column is the number above of the same name (run's is walk). The tuning panel's slider is GIANT.fury.
  // run: m/s of a sprint, by size. sense: ticks between looks round. smell: metres it knows roughly where the nearest pilot is, seen or not. chain: the share of swipes followed at once by the other hand.
  // wind: seconds of wind-up before any blow lands (never under windMin). leap: metres it jumps at a pilot up a trunk or in the air (0: never); leapCd, shakeCd: seconds between leaps, shakes.
  // twitch: head snaps a second. lunge: stops or lunges a second while it runs. crawl: the share of sprints the smallest run on all fours. spin: seconds of the mad spin when a cut at its nape glances
  fury: 1,
  // rage: when a giant is cut down, every giant still up within r metres of it hunts the cutter, and a mad one's fury rises by `add` (over its own, read through `mad` as any fury is), up to `most` more, each kill's fading over `fade` seconds.
  // 80 m: half the forest's width, the giants that would have heard it fall, not the far corner
  rage: { r: 80, add: 0.5, most: 1, fade: 30 },
  mad: { run: [null, [18, 15, 12], [22, 19, 15]], reach: [null, 0.75, 0.8], swipe: [null, [0.4, 0.55, 0.7], [0.3, 0.4, 0.5]], grab: [null, [0.35, 0.45, 0.6], [0.3, 0.35, 0.45]],
    stomp: [null, [0.45, 0.55, 0.7], [0.35, 0.45, 0.55]], cd: [null, 0.35, 0.15], turn: [null, [4, 3, 2.2], [6, 4.5, 3.2]], look: [null, 7, 10], sense: [12, 6, 3], smell: [0, 250, 400],
    chain: [0, 0.6, 0.85], wind: [0.4, 0.35, 0.25], leap: [0, 30, 38], leapCd: [99, 3, 1.5], shakeCd: [99, 2.5, 1.2], twitch: [0, 0.8, 2], lunge: [0, 0.35, 0.7], crawl: [0, 0.5, 0.8], spin: [0, 0.9, 1.4], climb: [0, 4, 6], hold: [null, 3, 2.5] },
  // windMin: the least wind-up (s). grace: seconds after a pilot is Down or let go before a giant may strike them again. gang: metres taken off a pilot's distance for each other giant hunting them (so they converge).
  // rough: how far off (m) its guess of an unseen pilot is. burst: a sprint's seconds [least, most] then a walk's [least, most]. stop: a sudden stop's seconds [least, most]. lungeFast, lungeFor: a lunge's share of the sprint and its seconds.
  // crawlLow: how low it goes on all fours (a share of its height); crawlFast: a crawl's share of the sprint. leapT: seconds a leap is in the air, by size; leapUp: its highest, a share of the height; leapOver: metres a leap lifts its reach over what its hand reaches standing (giantTop): a pilot perched higher is never leapt at, only shaken or felled out of the tree; leapHit: the impact (m/s) of a hand in a leap, by size.
  // shakeT: seconds a trunk is shaken; shakeOff: m/s it throws those holding it off. spinRate: rad/s of the spin. snap: rad of a head snap; twitchFade: how fast a twitch dies (a second). screamGap: seconds between screams when it is hurt
  // ambush (createWorld's ambush: true, giants.js ambushGiants): the giants wait in a ring r m round the pilots' start (two or three seconds' sprint at nightmare, past a leap's reach, so the first
  // blow is seen coming), each moved up to `jitter` of its share of the ring by the seed, and a spot that is not free is tried again a `tries`th of a turn on, either way, and then on a ring 2, 3, up to `rings` times as far
  ambush: { r: 60, jitter: 0.25, tries: 24, rings: 4 },
  windMin: 0.25, grace: 1.5, gang: 40, rough: 12, burst: [1.5, 3, 0.4, 1], stop: [0.3, 0.7], lungeFast: 1.6, lungeFor: 0.4, crawlLow: 0.5, crawlFast: 1.2,
  leapT: [0.7, 0.9, 1.1], leapUp: 0.8, leapOver: 3, leapHit: [20, 26, 32], shakeT: 0.8, shakeOff: 3, spinRate: 10, snap: 0.6, twitchFade: 4, screamGap: 1.5,
  // eating (fury above 0): a pilot held `hold` s is eaten, `bites` bites `bite` s apart (limbs, then the body); a body on the ground is picked up and eaten once lifted. What draws it: a pilot's score is its distance (m)
  // less draw[0] m for each m/s it moves, draw[1] for a rope fired in the last second, draw[2] for a sword swinging, draw[3] for being in sight. A living pilot holds its attention (over a body) when seen, or moving faster than `quiet` m/s, or roping or swinging.
  // mealWait: seconds after a pilot draws it off a body before it goes back to one (so a pilot loud now and then does not flip it between the two at every sense)
  bites: 3, bite: 0.7, draw: [1.5, 25, 25, 20], quiet: 3, mealWait: 4,
  // mad, each giant its own (from its seed): vary.height (a share either way of its size's height), arm (the arm's share of the height, least to most), build (its width, thin to heavy),
  // pace (a share either way of its speed), temper (a share either way of the fury). Its favourite blow (swipe, grab, leap, stomp) comes more often: favShare of its blows in reach, a stomp's
  // reach favStomp m more, a leap favLeap times as far and as often. climb (in mad): m/s up a trunk, the climber's (one a room).
  vary: { height: 0.1, arm: [0.55, 0.8], build: [0.8, 1.25], pace: 0.2, temper: 0.3 }, favShare: 0.8, favStomp: 4, favLeap: 1.25,
  // mad senses: a pilot above its head is seen at a shorter range (upBlind: the share of `sight` lost looking straight up, less as the look comes down), and one keeping still at stillSee of it;
  // nothing above its head is felt behind it. Smell is for movement: an unseen pilot is noticed within smell only when loud. The nape: a blade moving across it needs up to sidePass more
  // than giantCut (a dive straight down needs giantCut). The grab is final (no cut free from inside the fist); a bite of a limb freezes it
  upBlind: 0.85, stillSee: 0.5, sidePass: 0.4,
  // felling (mad): a trunk a pilot hides on (after it has shaken it once), hides behind within fellNear m, or that blocks its way, is torn down. fell: the wind-up, [s, + s a metre of the trunk's side];
  // fellCd: seconds before it fells another. It breaks to a stump stump m tall; the trunk falls in fallK * sqrt(height / g) s and lies as a log along the ground, and a pilot it lands on takes an impact
  // at the speed of the log there (a falling rod's: sqrt(3 g h), less toward the stump)
  fell: [1.2, 0.15], fellCd: 15, fellNear: 6, stump: 1.5, fallK: 1.1,
  // the scent: a pilot touching anything (the ground, a trunk) leaves a drop every trailGap s, which lasts trail s. A sniffing giant finds a drop within trailFind m and follows the trail
  // drop by drop (each the next newer within trailStep m) at trailSpeed m/s, bent low; at its end, or after a sniff with no trail, its head snaps toward the nearest pilot (within snapFar m)
  trail: 30, trailGap: 0.5, trailFind: 25, trailStep: 20, trailSpeed: 2.5, snapFar: 400,
  // odd (mad, not hunting): now and then, every gap s [least, most] from its own stream, it does something unsettling for [least, most] s each: sniff the ground, stare at nothing,
  // sit, rock, turn its head slowly right round (turn, by up to turnBy rad), laugh. odds: how often each, in shares. low: how low it is for each (a share of its height)
  odd: { gap: [5, 16], sniff: [2.5, 4.5], stare: [3, 7], sit: [5, 10], rock: [4, 8], turn: [3.5, 5.5], laugh: [1.4, 2.2],
    odds: { sniff: 0.34, stare: 0.18, sit: 0.12, rock: 0.12, turn: 0.14, laugh: 0.1 }, low: { sniff: 0.5, sit: 0.55, rock: 0.6 }, turnBy: 3.1 },
  // wounds (any fury). knee: a blade at GRAV.giantCut or more into a leg at knee height lames that knee: `at` is the knee's height and `band` the height of the part that counts, both shares of the legs' height;
  // it limps at limp[n] of its pace with n knees lamed. Both lamed: it drops to its knees (a share `low` of its height) for `down` s, turning on them at `turn` of its turn, walking, leaping, climbing and
  // stomping not at all; then it rises and limps on both. The knees never heal: either cut again at speed and it is down on them again.
  // eye: two on the head's front, `apart` m either side of the middle and `up` of the head's height over its middle, each a ball `r` m across (all for the 15 m figure, scaled). A thrown blade, or a swing's
  // point at GRAV.giantCut, into one puts it out: on that side it sees `half` as far; both out, it is blind, sees nobody, turns to where a blade last struck it, and flails a swipe at random `flail` times a second
  heldClear: [0.2, 6], // a body in a fist left in a box (keepOut could not clear it): moved to the nearest clear place, [m a step, the most m]
  knee: { at: 0.5, band: 0.25, limp: [1, 0.6, 0.4], low: 0.7, down: 12, turn: 0.5 }, eye: { up: 0.12, apart: 0.45, r: 0.4, half: 0.5, flail: 0.7 },
  stuck: [6, 32] }; // the thrown blades a giant keeps in it, and the room keeps in all its giants: past either, the one stuck longest is gone from play
// what an impact did, as its event names it (the index is the tier)
export const IMPACT_TIERS = ['none', 'stagger', 'legs', 'full'];
// a room: h, half the distance between the gates (z); r, a glass ball's radius; hx, hy: a box's half width and half height where they are not h; gravity, in units of GRAV.g
// the forest is 160 x 90 x 160 m: six rows of six trunks 21 m apart with a clear strip 23 m deep at each end, and 90 m tall so the tallest trunk (80 m) has 10 m of sky over it and a rope from the ground (GRAV.rope, 60 m) reaches most of the way up
// the lab is 60 x 30 x 60 m: a 15 m giant stands in it with 15 m over its head, and a 12 m sword swung from its nape (12.5 m up) clears the ceiling and the walls. No gates: its walls are whole
// the wilds are 1000 x 160 x 1000 m: the room's floor is under the ground's blocks everywhere, and its walls are the edge of the map (wilds.js)
const ROOM_SIZE = { steel: { h: 60, r: 66 }, sphere: { h: 60, r: 66 }, deep: { h: 110, r: 121 }, hull: { h: 90, r: 99 }, dojo: { h: 14, r: 15.4 }, cube: { h: 14, r: 15.4 }, forest: { h: 80, r: 88, hx: 80, hy: 45, gravity: 1 }, wilds: { h: 500, r: 550, hx: 500, hy: 80, gravity: 1, gates: false }, deepwood: { h: 1000, r: 1100, hx: 1000, hy: 110, gravity: 1, gates: false }, lab: { h: 30, r: 33, hx: 30, hy: 15, gravity: 1, gates: false }, city: { h: 160, r: 176, hx: 160, hy: 80, gravity: 1, gates: false }, playground: { h: 128, r: 141, hx: 128, hy: 70, gravity: 1, gates: false } };
// the arenas (arenas/, one file a room made by tools/arena-from-glb.mjs): box rooms with a box list of their own, offered wherever a room is picked, after the four the game began with. Registering one is this loop: no new code anywhere else
for (const a of Object.values(ARENAS)) { MAPS[a.id] = a.name; if (!a.round) BOX_MAPS.push(a.id); ROOM_SIZE[a.id] = { h: a.h, r: a.r ?? a.h * 1.1, hx: a.hx ?? a.h, hy: a.hy ?? a.h }; } // (a box room, or `round: true`: a glass ball of radius r with the octahedra the Sphere has)
export { ARENAS };
export const isArenaRoom = map => Object.hasOwn(ARENAS, map);
// does a room have gates in its z walls? Every room but one whose size says `gates: false`
export const mapGates = map => !(Object.hasOwn(ROOM_SIZE, map) && ROOM_SIZE[map].gates === false);
export const mapGravity = map => (Object.hasOwn(ROOM_SIZE, map) && ROOM_SIZE[map].gravity || 0) * GRAV.g;
// in a room with a ground every suit starts, and comes back, standing on it: [metres from the centre along the line between the gates; metres between two suits]
export const GROUND_START = { forest: [66, 2.8], lab: [20, 2.8] };
export let SPHERE_R = 66, HUB_R = Math.sqrt(SPHERE_R * SPHERE_R - H * H);
export let HX = H, HY = H;                 // a box room's half width (x) and half height (y): H in every room but the forest
export function setRoomSize(map) { const { h, r, hx = h, hy = h } = ROOM_SIZE[map] || ROOM_SIZE.steel; if (h === H && r === SPHERE_R && hx === HX && hy === HY) return; H = h; L = h * 2; HX = hx; HY = hy; SPHERE_R = r; HUB_R = Math.sqrt(r * r - h * h); GATE_Z[0] = h; GATE_Z[1] = -h; }
export const GATE_R = GATE_HALF * Math.SQRT2; // a sphere's gate is round, with the four corners on its rim
export const R = 1.05;                    // soldier radius against the room, and for hit tests
export const BODY_R = 0.55;               // soldier radius against another soldier: bodies get close enough to grapple
export const PUSH_MIN = 7, PUSH_MAX = 15; // a tapped push vs a fully charged one (m/s)
export const CHARGE_TIME = 0.5;           // seconds of holding to reach a full push
export const PILOT_CRAWL = 4.6;           // a soldier's hands, hand over hand
// with no weight, the hands rule, in four ways to choose from (a player's note, 2026-12-18; a world asks for one by its letter, `createWorld({ hands })`). dry: seconds between two tells that the hands are busy
// a: a slow start, from `from` of the pace to all of it in `up` seconds, and no shot while the hands pull
// b: reaches of `dist` m, each a glide of `reach` s that eases in and out, a `beat` s still between them: a shot only in the beat
// c: a weapon in one hand crawls at `oneHand` of the pace and shoots; both hands free (stow) crawl at SWING.crawlFree and must take it out to shoot
// d: grip points about every `grip` m: a move swings to the next in `hop` s and holds there `rest` s; no stopping between two, a shot only at one
export const CRAWL = { from: 0.2, up: 0.7, dry: 0.6, dist: 1, reach: 0.35, beat: 0.15, oneHand: 0.5, grip: 1.5, hop: 0.4, rest: 0.2 };
export const HANDS = ['a', 'b', 'c', 'd'];
export const REACH = 1.5;                 // holding grab, a hand catches a surface this far past the body
// suit trim: small cold-gas jets for correcting a flight. A fixed delta-v per flight, refilled by touching anything
export const TRIM = { acc: 6, budget: 5 };
// arriving at a surface: the hands take what was going into it, and the body folds over `base + perSpeed x speed` seconds, sliding on along it
// and only giving that slide up towards the end, unless the hands are out to stop it (Grab held). Space inside the fold kicks through
export const ABSORB = { base: 0.16, perSpeed: 0.012, max: 0.6, spring: 0.5 }; // spring: the share of the arrival the legs still hold at the start of the fold, as a spring holds it, and hand back to a kick; none is left by its end
// legs push only while they extend: moving away at vmax they can no longer catch up with the surface. What a push adds fades on the way there, and that is the only limit on how fast legs can take you.
// least: the share of a push that always goes along the look, however much sideways speed the rest is spent on
export const LEGS = { vmax: 42, least: 1 / 3 };
// a grab: the hand closes on one point and that point is a pivot. arm: how far the body hangs out past touching it. min: slower than this the arm simply stops you. headOn: arriving more steeply than this share of your speed you land instead. max, maxFree: the fastest one hand,
// or two with the weapon stowed, can catch. land: swung into the surface slower than this you fold onto it; faster you slam, keeping `keep` of the slide and bouncing `back` of the impact, and hands and legs are no use for cd seconds.
// again, againFree: seconds before the hand can close on something new. life: seconds a grip can take a swing. crawlFree, pushFree: what the second hand adds to a crawl, and to a push from a hold
export const SWING = { arm: 0.8, min: 6, max: 18, maxFree: 30, headOn: 0.35, land: 7, keep: 0.25, back: 0.25, cd: 0.6, again: 0.5, againFree: 0.12, life: 3, crawlFree: 1.5, pushFree: 1.2 };
// the line: range (m), cone, bodyCone: cosines a star or a body may be off the look and still be caught; reel m/s, accel m/s2, power m2/s3 per kg, maxG the most a turn may pull (m/s2), top the speed it stops winding at, min radius, life seconds, grace: metres past range a press is still good, twin: how much faster two reels on one point wind, cut: how close a blade's swing must pass a rope to cut it, snag: how close a stray blade must come to a rope to catch on it, flail: the closing speed a blade on a rope must have to cut, bodyLife on a person, budget: lines a flight, refilled by touching anything
export const LINE = { range: 45, bodyRange: 24, cone: 0.985, bodyCone: 0.996, reel: 14, accel: 40, power: 220, maxG: 60, top: 38, min: 3, snap: 4, grace: 3, twin: 1.25, cut: 0.7, snag: 0.7, flail: 10, life: 3.5, bodyLife: 1.5, budget: 2 };
// the whip: after: seconds on the line before letting go counts, min: speed it takes, gain: speed the reel must have added since the line caught, window: seconds it lasts, reach and cone of the cut, shove: the share of the closing speed the cut hands over
export const WHIP = { after: 0.2, min: 16, gain: 2, window: 1.5, reach: 4, cone: 0.5, shove: 0.35 };
export const KICK_POWER = 0.6;            // a kick in the air: no charge, this much of a full push
export const KICK_BUFFER = 0.15;          // seconds a kick waits for something to kick
export const LEGS_THAW = 20;              // seconds of game time until frozen legs work again, in the drills (the arena has its own, modes.LIMB_THAW)
// Frozen arms in a weightless room (combat.freezePart): the suit stays in the fight with every weapon gone and only its legs to push with, and the arms work again `thaw` seconds after
// they froze, still empty. Under gravity frozen arms are still an Out
export const ARMS = { thaw: 4 };
// Magazines (ammo.js), in a world made with `ammo`. mag: rounds a magazine; keep, drop: the two changes, each in seconds from its start: out (the old magazine leaves the weapon), in (the new one is
// home) and t (the weapon fires again). keep puts the old one back on the belt, drop lets it go in the room and is quicker. top: seconds to move one round between two magazines, while reload is held;
// spares: the most spare magazines this weapon is ever issued, whatever the world asks (the M24: one, so ten shots a life). hold: seconds reload is held before rounds start to move.
// spare: what a world is made with where nobody chose (the menus' default); most: the most a world can be asked for
export const AMMO = { gun: { mag: 20, keep: { out: 0.5, in: 1.9, t: 2.4 }, drop: { out: 0.35, in: 1.35, t: 1.8 }, top: 0.25 }, m24: { mag: 5, keep: { out: 0.6, in: 2.5, t: 3.2 }, drop: { out: 0.45, in: 1.9, t: 2.6 }, top: 0.6, spares: 1 }, pistol: { mag: 18, keep: { out: 0.35, in: 1.2, t: 1.6 }, drop: { out: 0.25, in: 0.9, t: 1.25 }, top: 0.25 }, hold: 0.3, spare: 2, most: 4 };
// A magazine dropped with rounds in it is a thing in the room, like a loose weapon (LOOSE), for anyone with Grab in reach who can use it. speed: m/s it leaves the weapon with (ammo.magThrow);
// scatter: m/s of random speed on top; r: m it is round; life: s it floats; max: in the room at once, the oldest gone first (a cap of its own, so magazines never push weapons out of LOOSE.max);
// mine: s before the one who dropped it takes it back, so a hand already on Grab does not undo the drop
export const MAGS = { speed: 1.1, scatter: 0.25, r: 0.08, life: 60, max: 24, mine: 1 };
// The weapons crate (crate.js): one in each side's base on its own gate wall, in every weightless room that has gates. at: [x, y] on the gate wall (the gate's own frame: the same
// spot at both ends, below the opening, beside the rows a suit starts in), off: metres out from the wall, reach: metres from a suit's middle to it for his hands to take from it
export const CRATE = { at: [0, -10], off: 0.6, reach: 3 };
// Loose weapons (loose.js): what frozen arms knock out of a suit's hands in a weightless room floats free, for anyone with working hands to take with Grab, and a frozen body held with Grab
// hands over what it carries. scatter: m/s of random speed each one leaves with, on top of the suit's own. out: m from the suit's middle it starts. r: m it is round, for walls and stars.
// bounce: what is left of its speed off a wall. reach: m from a suit's middle his hand takes one at. life: s one floats after the suit it came from is due back (a bot's out, or the mode's respawn).
// max: loose weapons in the room at once, the oldest gone first. every: s between two weapons one hand takes, off a body or out of the air. grenades: the most a suit carries of what he picks up
export const LOOSE = { scatter: 1.2, out: 0.6, r: 0.15, bounce: 0.5, reach: 2, life: 60, max: 24, every: 0.5, grenades: 3 };
// The tuck: knees drawn up in front of the chest, where they take what lands on them (combat.zoneOf); frozen, they are a shield. They cover what is drawn (the client's rig: two legs about 0.8 m across, held a little above the middle), not the whole front of the body.
// cone: how near the legs' own line a hit must land to be theirs (the cosine of the angle at the body's middle, about 28 degrees: a shot at the middle from 30 degrees off goes past them into the chest). lift: how far that line points up from straight ahead (its share of up)
// What a shot that lands on the legs does to his flight is what every shot does (SHOT)
export const TUCK = { cone: 0.88, lift: 0.28 };
// The kick of a shot (combat.fireRay): every shot that lands on a body pushes it along the shot at once, whatever part it lands on, whether it freezes anything or not, a suit frozen whole too
// (a frozen suit is a lump that flies), and a raised guard that stops it pushes the guard's owner. One rule for every hit: momentum. A body carried passes it to the pair, so its carrier is driven back too.
// kick: m/s a flash shot gives a suited soldier (MASS) along the shot; one who is heavier or carries a flag gets less, and one holding a surface none (physics.anchored). mg: the same for one bullet of the
// machine gun, 14 a second, for a suit at rest: half a second of it throws him off at about 13 m/s. A bullet pushes by how much faster it goes than he does (MG.top), so a suit it drives before it is pushed less and less. m24: the same for the M24, the hardest single kick.
// spin: the share of the hit's offset from his middle that turns him; mgSpin: the machine gun's, more, so a burst off his middle sends him tumbling (a live suit up to SPIN.max)
export const SHOT = { kick: 3, mg: 2.2, m24: 6, spin: 0.3, mgSpin: 0.5 };
// frozen legs on a star: Push lets go and drifts off at this speed (m/s), whatever the command's power. clear: seconds nothing grabs or crawls you back, long enough to be off the star
export const LEGS_DRIFT = { speed: 2, clear: 1.5 };
// a live body spins (rad/s) and its pose sets how fast: kg m2 tucked, normal, arms out. Contact torque is scaled down from real
// values on purpose, since a real kick would spin a soldier at 12 rad/s
// frozen: the fastest a suit frozen whole turns (rad/s), whatever hits it, as max is a live one's: slow enough that a hand closing on it stops it (a catch takes about 0.5 at most,
// HOLD.gripMax), so a body a burst has hit is still something to take hold of. Its own turn is kept when it freezes, down to this
// settle: how fast a live suit's own jets take a tumble out, always (1/s: half of it gone in about half a second), so a hit still throws a man round and he is steady again in two or three seconds.
// Nothing did before, and in bots' battles a live suit turned at close to a turn a second for a sixth of its time, once for 85 s. level: under this (rad/s) the suit turns upright to where it faces, at `right` (1/s)
export const SPIN = { tuck: 4.5, normal: 13, spread: 16, torque: 0.25, max: 6, frozen: 0.4, trimStop: 3, settle: 1.4, level: 0.8, right: 4 };
// a suit as it is drawn, for where a shot lands on it (combat.zoneAlong): an upright column from lo to hi (m) along its up, half as wide across the shoulders as `wide` says and `deep` front to back
export const FIGURE = { lo: -0.99, hi: 0.96, wide: 0.4, deep: 0.2 };
// a grip on another body, sized to the suit as it is drawn (render.js: shoulders 0.47 up and 0.33 out, an arm of 0.31 + 0.3 and a glove of 0.1, so 0.71 from the shoulder to the
// glove's end; a torso 0.3 deep and 0.54 wide, a head to 0.96 and boots to -0.99). shoulder: m up the holder's suit to the middle of his shoulders, where his look is taken from and his
// hand reaches out of. arm: m from there to his hand: from a shoulder 0.33 to the side that is 0.69 of the 0.71 the drawn arm has. body: the held suit as the hand finds it, a capsule
// along its up from lo to hi (m) of radius waist, the drawn suit's outline to a few cm. So a grip square on holds the centres arm + waist apart.
// turn: the fastest (rad/s) the holder swings the pair round to his look. torque: N m he turns it with (two suits 0.8 m apart are about 49 kg m2 across: the old turn in about 0.3 s);
// react: s his muscles take to catch up with what he asks. twist: N m the one held turns it with on the move keys, more than the holder has, so a twist turns even a holder who fights it;
// each fades to nothing as the pair already turns its way at turn, as legs do with speed. gripMax: N m the hand holds against before it slips, counting the force pulling the two apart
// at palm m of lever: a full twist against a holder who lets it turn is held (650), one against a holder who fights it is not (up to 825), and neither is a reel (about 900).
// pull: m/s the arms draw a body caught further out in to the grip. chase: m/s a hand cannot close on a body leaving faster than (an arm's 0.7 m in the 0.35 s legs take to coil).
// clinch: s a live enemy can be held. endure: N m the hand holds for the whole clinch; over it the hand tires and the clinch runs out sooner, a second sooner for each second at tire N m
// over endure (a holder swinging a still body round at full steer holds about 320; a full twist against a holder who keeps his look about 650, so it twists free in 1 to 2 s).
// turn 2.2: the pair's ends, 0.8 m apart, then pass each other at 1.76 m/s, under ARC.fly, so a grip that parts at full turn hands neither suit a freezing cut (it was 3.9: 3.1 m/s).
// stagger: s a suit pushed off reels, as ARC.stagger, at least a person's reaction (0.25 s to see, 0.2 s for input and the network)
export const HOLD = { shoulder: 0.47, arm: 0.6, body: [-0.8, 0.8], waist: 0.2, turn: 2.2, torque: 650, react: 0.2, twist: 1100, gripMax: 850, palm: 0.1, pull: 4, chase: 2, clinch: 3, endure: 400, tire: 130, stagger: 0.45, apart: 0.75 };
// launchTorque: how much of an off-centre push's torque reaches the block, the rest going into the surface under the feet; the same deliberate
// departure as SPIN.torque, so a typical oblique launch turns at 0.3-0.6 rad/s. maxSpin: the fastest a grip can hold a block together
export const FORMATION = { gap: 1.15, perRank: 8, linkReach: 4, closeRate: 3, turn: 1, relink: 1.5, launchCd: 0.6, launchTorque: 0.05, maxSpin: 1.5 };
export const FIRE_CD = 0.22;
// How fast the guns fire (a battle's `fireRate`, chosen when it is set up, the same for everyone in it, bots too): times Normal's shots a second. 1 is Normal, and a world of it has no fireRate at all.
// No faster than 2: a bot pulls the trigger once a thought, about three times a second, so its shots go up by less than a player's do (at 2, 1.7 times Normal's: tools/pace-probe.mjs --rate). carry: seconds a gun may be behind its rate and still catch up. A gun is asked to
// fire on a tick (or, online, on the tick a command lands, one in two or three), which is late by a part of the wait: that part comes off the next wait, or a faster rate would be lost to rounding. A gun further behind than that was at rest, and is owed nothing
export const FIRE_RATE = { rates: [0.5, 1, 1.5, 2], carry: 0.05 };
export const cleanFireRate = x => (FIRE_RATE.rates.includes(x) ? x : 1);
// seconds between two shots of a gun in world `w` ('gun', 'm24' or 'mg'). Normal's waits are the numbers in the data, met on whole ticks (0.22 s is 14 ticks); another rate divides what Normal really waits
const GUN_CD = { gun: () => FIRE_CD, m24: () => M24.cd, mg: () => MG.cd, pistol: () => PISTOL.cd };
export const gunGap = (w, kind) => { const cd = GUN_CD[kind](), r = w && w.fireRate; return !r ? cd : kind === 'mg' ? cd / r : Math.ceil(cd / STEP - 1e-6) * STEP / r; };
// a hand gun's wait: is it over, and the next one, begun by a shot
export const gunReady = (w, s) => (w.fireRate ? s.fireCd <= 1e-9 : !(s.fireCd > 0));
export const owed = cd => (cd > 1e-6 - FIRE_RATE.carry ? cd : 0);
export const gunWait = (w, s, kind) => (w.fireRate ? owed(s.fireCd) : 0) + gunGap(w, kind);
// The crouch (a world made with `crouch`, as the game's own and its servers' are; an old recording's is not): a player's Tuck while NOT in free flight (a floor, a wall, a trunk, a star under the body) lowers the body: the eye comes down `eye` m, the hit ball is the roll's small one (GRAV.rollR), and a walk or crawl takes `walk` of its pace.
export const CROUCH = { eye: 0.4, walk: 0.5 };
// Lying flat (the prone experiment, a world made with `prone: true`): Tuck held on a floor with gravity. hold: seconds the key is held to go down; r and drop: the hit ball is this small and this far below the body's centre;
// eye: how far the eye goes down (m); walk: the low crawl's share of the walk's pace; notice: the share of a bot's sight he is seen from
export const PRONE = { hold: 0.5, r: 0.35, drop: 0.7, eye: 1.32, walk: 0.12, notice: 0.4 };
export const EYE = 0.62;                  // eye height above the body centre, along the body's up
export const MAX_SOLDIERS = 120;
export const STEP = 1 / 60;               // fixed simulation tick
export const TAKEOVER_DELAY = 1.2;        // seconds after your suit locks before you can jump into a toonmate

// bodies have mass: collisions, pushes off each other, a thrown blade's recoil and a carried flag all trade momentum
export const MASS = 72;                   // a suited soldier (kg)
export const INERTIA = 0.4 * R * R;       // moment of inertia per kg (a solid sphere of the body's radius): spin = torque / (m * INERTIA)
// the ice blade: a cut freezes the part it lands on and shoves the body; thrown, it flies straight, and anyone without a blade can pick it up after
// mass: kg, what a thrown one hits with (and kicks its thrower back by). deep: m its point goes past the middle of the one it sticks in; out: m from its point back to where its hilt meets a wall or a star, outside the round (R) that stops the body itself; hilt: m back to the end of it as drawn, where it meets another suit; bounce: of that hilt
// windup: seconds between the press and the cut (windup.js, a delayed action); 0 cuts at once, as it always has
export const BLADE = { deep: 0.22, out: 1.4, hilt: 0.88, bounce: 0.35, pickup: 2.2, claws: 1.95, knife: 1.75, len: 1, cone: 0.62, cd: 0.55, speed: 26, mass: 5, shove: 1.6, life: 6, catchCone: 0.25, sweep: 15, windup: 0 }; // catchCone: how squarely free hands must face a throw to stop it (the cosine). sweep: ticks after a cut that met nobody in which the blade, still drawn sweeping (260 ms), cuts an enemy who comes into it (blade.followCut)
// knife: metres from the shoulder (the rules' grip) to the point, the one melee blade everyone fights with; len: the blade itself, hilt to point, the length the rules hit with and the page draws: the hand is knife - len (0.75, an arm) out from the shoulder. claws: how far the Drift's claws reach (not a blade: they rake on the press)
// how far the blade reaches, from the grip to the point: the long knife (the owner, 2026-12-22: one weapon for everyone), BLADE.knife in every room and battle. It takes the world so callers need not change if a room ever has its own again
// a world may carry its own blade length (`blade`, metres hand to point: the test room's options); the arm, shoulder to hand, is the same for all
export const bladeOf = w => w && w.blade > 0 ? w.blade : BLADE.len;
export const swordOf = w => BLADE.knife - BLADE.len + bladeOf(w);
// how far a whip reaches in world `w`: WHIP.reach, past the knife's own length
// a full push in world `w` as a share of PUSH_MAX (GRAV.jump's under gravity), the rope's reach and the trim's m/s2: a room with gravity has its own, every other room the tables' as they were
export const pushOf = w => w && w.gravity > 0 ? GRAV.jump / PUSH_MAX : 1;
export const ropeRangeOf = w => w && w.gravity > 0 ? GRAV.rope : LINE.range;
export const trimAccOf = w => w && w.gravity > 0 ? GRAV.air : TRIM.acc;
export const whipOf = () => WHIP.reach;
// the guard: the blade held up in front. cone: how squarely you must face what comes (the cosine, about 50 deg). window: the first moment after it goes up, when a shot is sent back and a cut is parried.
// drop: after a plain block the blade is knocked down this long, and a guard must have been down this long for its window to open. stagger: what a parried cutter loses
// line: how near the blade must lie across the way a cut sweeps to stop it squarely (the cosine between the side the guard faces and the sweep, about 40 deg: four ways of holding it cover them all). A square block with
// both hands holds. Any other stops the blow and is knocked aside for `knock` seconds; one struck by a flying enemy (ARC.strong) reels its owner for `reel` too. touch: m/s of the blade under which it only rests on the guard and shoves. bounce: the wait any block costs the one who struck it
export const GUARD = { cone: 0.64, two: 0.34, window: 0.2, drop: 0.6, stagger: 0.75, line: 0.76, knock: 1, touch: 0.8, reel: 0.5, bounce: 0.5 }; // (two: the cone with both hands on the sword, 70 degrees to each side of the look where one hand has 50; and nothing it stops knocks it down)
// the swing, every melee cut there is: a blade swordOf(world) long (BLADE.knife, in every room) that sweeps `angle` degrees in `ticks` ticks, centred on the look at the press, and hits what it passes through as hard as it is moving against it.
// ticks, angle and cd: the one swing, quick and short (it was the fast of three styles until the owner kept only it, 2026-12-22). weight multiplies the blade's speed where the bite (weak) or a clash is decided, and the shove: a light blade bites like a slower heavy one. chain: how many swings can follow one another. drop: the grip, metres below the eye. samples: poses tested between two ticks. weak: the speed (m/s) of the blade against the body where a shove becomes a cut (two suits at rest: 8.1 m/s for each metre from the grip). strong: the speed of the two suits against each other where a cut becomes a whip's (as WHIP.min: the arc's own speed does not count, or every swing made while closing went through a guard).
// gap: in a room with gravity, at most this many metres the point moves between two poses tested (more samples on the fast part of a sweep). shove: the share of that speed both bodies get. thick: how near two blades must pass to clash. even: the share by which the faster blade must lead to win the clash. cd: seconds after the swing before the next. dead: a move input smaller than this picks no sweep
// fly: the closing speed (m/s: the cutter against the body, the part that draws them apart taken out) under which a bite that is no whip freezes nothing: the suit reels, shoved, and its blade waits `stagger` seconds; one already reeling is only shoved. 0.45 s, a person's reaction (0.25 s to see it, 0.2 s for input and the network), and under BLADE.cd, so the cutter cannot cut again inside it.
// Standing on a wall, or holding the foe (a held body moves with you), closes at 0: in bot battles 19 of 68 cuts that froze a part (swing on, steel and sphere, 8 seeds) closed under 1 m/s, the rest on a pass from 1 m/s up, half over 3.9; 2 keeps 68% of them
// The long knife (the owner, 2026-12-22: "a long knife, not a sword; think Call of Duty"): the click is the strike, a short fast slash, and the player closes the distance himself; the knife never lunges.
// wind: ticks from the press to the blade leaving (0.03 s): the blade moves on the press, drawn back ARC.back degrees past the arc's start, and what the other side reads is that motion, not a pause (the owner, 2026-12-22: a 0.3 s wait felt like lag); a stagger in it calls it off.
// ticks: the release, on a cosine (slow out, fastest across the look in the middle, slow in), so a cut lands hardest where the foe is and the blade comes to rest at the arc's end with nothing left to stop. Press to the blade across the look: 5 ticks, 0.08 s
// chainWind: the wind-up of a swing that follows one that just ended (a combo flows on from the last release, as theirs do)
// counterWind: the wind-up of a swing started into an enemy's that is winding up at you (his arc pointed within counterCone, a cosine, and you within his reach and counterPad m): a counter, which skips most of the wind-up as Chivalry 2's does, so the two blades meet
// mass: kg of arm and knife swung about the shoulder (a rod from the shoulder to the point, swordOf long): its moment of inertia against the body's own (SPIN.normal, s.I) is how far a swing in the air turns the swinger the other way
export const ARC = { wind: 2, chainWind: 0, counterWind: 0, counterPad: 0.5, counterCone: 0.3, ticks: 7, angle: 110, weight: 0.7, chain: 3, samples: 4, gap: 0.5, drop: 0.25, side: 0.2, back: 30, hold: 0, follow: 25, followTicks: 4, recover: 9, mass: 2.5, weak: 5, strong: 16, fly: 2, stagger: 0.45, shove: 0.08, thick: 0.3, even: 0.2, cd: 0.15, dead: 0.3, chainFrom: 0.4, chainRec: 0.05, grace: 0.15 };
// What a sword touches and how hard (touch.js). pad: metres round a body's part that still count as touching it: the blade's own width and a hair of kindness. steel: how near two blades must pass for one to strike a sword held still.
// The momenta are in kg m/s. bite: the least that cuts a body. tap: the least a wall answers. own: a sword struck this hard is driven back into the man who holds it, if he is in its way. arm: kg behind a stab. two: times as much with both hands.
// left: the share of its speed a blade keeps after it has knocked a loose sword aside (2.5 kg of arm and blade on 1 kg of sword: 2.5 / 3.5). sword: metres of blade past the hilt. bounce: how much of its speed a wall gives back.
// meet: metres ahead of the eye where a cut's plane crosses the look, as STAB.meet
// back: seconds before the next strike when the blade was thrown back, whatever threw it (a wall, a guard, a body it was too slow for): always the same, so it can be learned
export const TOUCH = { pad: 0.12, steel: 0.09, bite: 8, tap: 3, own: 65, arm: 5, two: 2, left: 0.71, sword: 0.95, bounce: 0.3, back: 0.5, meet: 1.7 };
// The strike in both hands (twohand.js; the owner, 2026-12-22): Grab held in weightless flight with the sword out puts the other hand on it, and the cut pressed then is this one. In place of ARC's own numbers:
// wind, ticks, angle, weight, cd: longer drawn back, wider, heavier, longer before the next; it follows no swing and none follows it. lunge: m/s the suit's jets add along the look as the blade leaves.
// shove: times ARC.shove, to both bodies alike, so it throws the one it hits and throws you back. It bites with no flight behind it (ARC.fly).
// true: a blow is true when the middle of the body it lands on is within this many metres of the line you looked along as the blade left; then the shove is trueShove times and the whole suit freezes, as from a whip. A guard still stops either
// long: degrees of the arc when it is struck forward (the command's `thrust`): from over the head all the way down
// (JETS: the suit's jets, which a strike's lunge is made of, carry a man no faster than this along the look, so strikes at empty air are no engine: m/s)
export const JETS = 12;
export const HEAVY = { wind: 9, ticks: 9, angle: 130, long: 165, weight: 1.1, cd: 0.45, lunge: 4, off: 0.35, shove: 2, trueShove: 4.5, true: 0.35 };
// The stab (the owner, 2026-12-22): out of a raised guard, with forward held (the command's `guard`, `thrust` and `slash` together). The blade does not sweep: it points along the look and the arm drives it out and back, on the swing's own curve, with metres where a sweep has radians.
// The point needs no flight behind it (ARC.fly) and no speed (ARC.weak), as an edge does: unstopped, it bites. It costs the guard: that is down from the press until the sword is back at rest. out: metres the hand travels while it can hurt, half of it behind the shoulder's rest and half in front, so it reaches out / 2 farther than a sweep. back, follow: metres drawn back before that and gone on after.
// meet: metres ahead of the eye where the blade's line crosses the look's, so it goes in at the crosshair. wind: ticks the elbow draws back first, which is what the other side reads; quick: the same within `riposte` seconds of a cut parried, and that one freezes the whole suit.
// two: with both hands on it, slower ([wind, quick, ticks, weight]) and shoved `shove` times as hard. lunge, lungeTwo: m/s along the look as it leaves, in flight only (on your feet the forward key is the step). open: seconds a stabber whose point is parried reels, against GUARD.stagger for a cut
export const STAB = { wind: 7, quick: 2, ticks: 6, out: 0.8, back: 0.05, follow: 0.03, weight: 0.8, meet: 2.2, riposte: 0.6, two: [11, 5, 8, 1.1], shove: 2, lunge: 2.2, lungeTwo: 3, open: 1.1 };
// The sandbox's command field `sbx` (sandbox.js), honoured only in a world made with createWorld({ sandbox: true }). most: ops one command may carry. far: metres from the middle
// any place an op names is held to. mover: a target's path, [least, most] half width (m) and speed (m/s). lying: what may be laid on the floor as a weapon to pick up. rule: the most a table's number may be set to
// speed: the most m/s a set op's vel may give. hands: what a set op may put in a suit's hand. keep: the most ids a clear op may keep.
// clear: a spawn named beyond a wall is put inside the room, this far (m) from the wall: a weapon, and a giant past half its own body (a suit: its radius, R)
// box: a box op's ball, at most r m; a laid box's sides, [least, most] m; the most boxes one op takes out; the most a world may be given in all; what a laid box may be.
// dig: a pit's columns (m a side, as the big rooms' ground), its radius and depth [least, most] (m), the most steps down, the least a column is left standing (m) and the most pits a world may have (more are refused).
// fell: how near (m) a fell op's point must be to the trunk it tears down
export const SBX = { most: 8, far: 1000, mover: { half: [1, 40], speed: [0.5, 12] }, lying: ['blade'], rule: 1e5, speed: 60, hands: ['blade', 'gun', 'm24', 'grenade', 'pistol'], keep: 16, clear: { weapon: 0.3, giant: 2 },
  box: { r: 16, size: [0.2, 40], most: 256, added: 4000, parts: ['rock', 'log', 'wall', 'bridge'] }, dig: { cell: 4, r: [2, 16], depth: [1, 40], steps: 8, keep: 1, pits: 300 }, fell: 6 };
// ARC.chainFrom: a press from this share of a swing on is remembered and starts the next the moment this one ends; an earlier press is remembered only if the swing goes on to land. ARC.grace: seconds after a swing lands in which a press still starts the next of the chain with no wait. ARC.chainRec: seconds added to the wait after a chain, for each swing chained
// the grid the boxes of a world are found by (grid.js): metres a cell, square, over x and z. off: every question asks every star, as before there was a grid (for the test that compares the two).
// least: a world with fewer stars than this asks them all, which is the same answer and quicker (the steel cube's two dozen, the dojo's six)
export const GRID = { cell: 16, off: false, least: 32 };
export const FLAG = { mass: 8, r: 0.7, throwSpeed: 14, touch: 1.7, returnAfter: 25 };
// Comet (modes 'comet', comet.js): one ball, the comet, carried and thrown through the other side's rings; and now and then the firefly, small, quick and erratic, worth more to whoever touches it.
// ball: mass (kg, the carrier's load), r (m), throwSpeed (m/s), touch (m from a suit's centre that takes it), noCatch (s the thrower cannot take it back), bounce (what a wall leaves of its speed), drag (1/s: a loose comet slows by e^-drag each second, after `grace`), grace (s after a THROW in which it flies true, no drag: a throw at a ring still goes in), restart (a goal puts it back this part of the room's half-length from the middle, toward the side that conceded), back (s loose and untouched before it goes back to the middle), wait (s it sits in the middle after a goal, untouchable).
// ring: r (m, the hoop's inner radius), n (a side), z (how far from the middle toward its own gate, as a part of the room's half-length: the first that is clear is taken), points.
// fly: r (m), touch (m from a suit's centre that catches it), speed [least, most] (m/s; a fully charged push is PUSH_MAX, 15), turn [least, most] (s between its changes of heading), shy (m: inside this of a suit it flies away from him),
// life (s it stays if nobody catches it), first (s into a battle it first shows), away [least, most] (s between one going and the next), points
export const COMET = {
  ball: { mass: 2, r: 0.45, throwSpeed: 18, touch: 2.4, noCatch: 0.5, bounce: 0.4, drag: 1.8, grace: 1.2, restart: 0.5, back: 30, wait: 1.5 },
  ring: { r: 2.8, n: 3, z: [0.62, 0.55, 0.7, 0.48, 0.76, 0.4], points: 10 },
  fly: { r: 0.3, touch: 1.8, speed: [4.5, 8], turn: [0.25, 0.8], shy: 5, life: 20, first: 15, away: [20, 35], points: 30 },
};
// The carrier's strike with the flag, the slash key while carrying (windup.js): a pole swung slow, a delayed action. windup: seconds from the press to the blow, the flag raised the while (the 0.3 s a cut's
// sweep takes, twice over: long enough to be seen and answered). longer: metres it reaches past a sword (swordOf). cone: as BLADE.cone. It never puts a suit Out: on the legs they freeze, anywhere else the suit reels,
// shoved by `shove` m/s times the carrier's mass (a suit of his weight leaves at `shove` m/s; a cut's is BLADE.shove, 1.6) and its hands wait `stagger` s (a weightless cut's reel is ARC.stagger, 0.45). cd: seconds after the blow before the next press
export const FLAG_STRIKE = { windup: 0.6, longer: 0.5, cone: 0.62, shove: 2.4, stagger: 0.6, cd: 1 };
// The kick, a blow of the legs where you look. [one foot, both]: windup s, reach m from middle to middle (a leg and the hip behind it, and his chest's half), speed m/s the two bodies part at (each his share by weight; all of it his when you have a
// surface behind you), stagger s he reels, cd s before the next one begins. cone: how nearly you must look at him, the cosine. wall: m to a surface your feet still find, and bounce: m/s you leave it at
// the sword out and an enemy touching: Grab held `wait` s with nothing struck takes hold of him, his middle within `reach` m of yours at the press and still
export const TAKE = { wait: 0.2, reach: 1.6 };
export const KICK = { windup: [0.2, 0.42], reach: [1.6, 1.75], speed: [8, 14], stagger: [0.45, 0.8], cd: [0.3, 0.55], cone: 0.7, wall: 1.45, bounce: [5, 9] };
// The M24 (weapons.js, combat.js): a bolt-action rifle whose beam passes through frozen suits and locks whole the first live one it meets, wherever it lands.
// cd: seconds between shots. Its spread, in degrees: braced (holding a surface, on frozen legs, or holding a body) it is `braced`; otherwise loose + perSpeed for each m/s + perSpin for each rad/s of tumble;
// stagger: more, either way, for a moment after a kick. recoil: m/s back along the shot for a shooter holding nothing
// The handgun (weapons.js), a proof of concept: a pull of the trigger is a burst. burst: the rounds in it; gap: seconds from one to the next; cd: seconds from one pull to the next, so held it throws
// 10 rounds a second to the flash gun's 4.5, the three of a burst within a twentieth of a second. spread: times a flash gun's for the first round; climb: that much more for each round after it, so the burst opens as it goes and it is a weapon for close in
// hold: braced (brace.js: Grab in free flight, the other hand on its magazine) the burst climbs that much less, on top of the brace's own steadier first round (BRACE.spread)
export const PISTOL = { cd: 0.3, burst: 3, gap: 1 / 30, spread: 2.2, climb: 0.9, hold: 0.7 };
export const M24 = { cd: 1.5, braced: 0, loose: 0.6, perSpeed: 0.2, perSpin: 0.3, stagger: 0.75, recoil: 0.8 };
// The brace, a draft (brace.js; a world made with `brace`, off everywhere unless chosen): in free flight with nothing in reach, holding Grab brings the other hand to what is in the hands.
// settle: seconds it takes to take hold (everything below grows from nothing to its full size over it: bracing late is no better than not bracing), release: seconds after letting go before a hand can close on a body.
// A rifle or flash gun: spread, a share of what it was; recoil, a share of the M24's kick. A blade held in both hands: reach, metres more on the cut; fly, the share of ARC.fly (m/s the cutter must close at to freeze, else the body only reels) it needs;
// guard, how much wider the guard's cone is (its angle times); cd, how much longer before the next cut (times BLADE.cd). The left hand is on the weapon: no rope from it while braced
export const BRACE = { settle: 0.4, release: 0.25, spread: 0.5, recoil: 1 / 3, reach: 0.5, fly: 0.25, guard: 1.2, cd: 1.4 };
// The machine gun (mg.js), an emplacement a map places (battles.HULL.guns). reach: metres from its seat a soldier takes it from. seat, muzzle: metres off the deck, along the gun's up, its gunner sits
// and its shots leave from. back: metres behind the mount the gunner sits, opposite the way the gun points. cd: seconds between shots; spread: degrees. The gun turns all the way round and straight up.
// low: the least the aim's dot with the gun's up may be (45 degrees down: below that is its own mount. What it meets before then, its own deck too, stops the shot as anything does).
// plumb: how far off straight up or down, as the aim's part across the deck, an aim must be to turn the seat. heat: what a shot adds; cool: what a second takes off; at 1 it stops for jam seconds.
// crate: seconds before the same soldier is given grenades again
// bot: a soldier with no pilot at a gun (mind/hands.js gunner). seek: metres from the seat inside which the nearest free bot of a side goes for a free gun (ordered: the same for one whose toon a player has given an order: it does not leave the order for a gun further off); range: metres from the muzzle it shoots at an enemy it has a clear line to;
// burst: seconds it holds the trigger on him; err: degrees its aim is off for a burst, and perSpeed: more for each m/s he moves; hot: the heat past which it lets the gun cool instead of jamming it;
// clear: degrees round its line inside which one of its own side stops the burst (the gun's spread, and more); leave: seconds with nobody to shoot at before it gets off; stint: seconds its turn at the gun lasts,
// whoever is in its sights (over ten seeded 4-a-side Hull battles a bot that stayed made up to 60% of its side's Outs, and with a turn a sixth of them and a third at most); again: seconds before it goes for a gun again
// top: m/s along the shots at which a suit is pushed no more by them
export const MG = { top: 40, reach: 3, seat: 1.07, muzzle: 1.9, back: 0.7, cd: 0.07, spread: 0.9, low: -0.7071, plumb: 0.1, heat: 0.025, cool: 0.12, jam: 2, crate: 20, bot: { seek: 16, ordered: 5, range: 70, burst: 0.45, err: 1.8, perSpeed: 0.08, clear: 3.5, hot: 0.8, leave: 6, stint: 40, again: 12 } };
// The freeze grenade (grenade.js). speed: m/s it leaves the hand at, on top of the thrower's own (a thrown blade's is BLADE.speed); mass: kg, for the thrower's recoil. cd: seconds between throws.
// fuse: seconds until it bursts by itself; arm: seconds before its own thrower's suit sets it off (anyone else's does at once). size: its radius against the room and a suit (m).
// keep: the share of its speed it keeps after a bounce; thud: m/s into a surface under which a bounce is not worth an event.
// r: metres from the burst to a suit's surface within which it freezes the part facing it; lock: within this the whole suit is locked
export const GRENADE = { speed: 24, soft: 9, mass: 2, cd: 0.6, fuse: 2, arm: 0.5, size: 0.15, keep: 0.6, thud: 2, r: 4, lock: 1.6 };
// The mine (mine.js; a battle's `mines` setting, off unless chosen). carry: how many a suit has, laid ones still in the room counted. arm: seconds after it is laid before its layer's signal sets it off
// (a shot or a cut sets it off at once). size: its radius against a shot or a blade (m), and how far off the surface it sits. r, lock: its burst, as a grenade's (GRENADE.r, GRENADE.lock)
export const MINE = { carry: 2, arm: 1, size: 0.2, r: 4, lock: 1.6 };
/* The star (createWorld's `star`; the showreel, showreel.js): one bot of one side that fights above its level, with every weapon. Off unless the world is made with it, and a world without it is as it ever was.
   side, idx, arms: whose it is, its place in its toon, and the loadout it carries (weapons.STAR_LOADOUTS: rifle, gun, blade, grenades) unless the world says.
   acc: its aim (aiAim's accuracy, whatever the mode); still: the share of a target's speed its aim forgives. cd: seconds between its rifle shots, base and random (the bolt still waits); with the gun it fires every think.
   elusive: how many times wider a shot aimed at it goes: it is shot at as anyone is, and missed a little more.
   Which weapon (mind/hands.js starHands, every tick): the blade at whoever of the other side comes inside its reach, and in hand from `draw` m beyond it; a grenade when two of them are within `bunch` m of each other
   and `lobAt` m off (least, most), `lobWait` s apart; the gun inside `gunIn` m; the rifle beyond, on a perch and in flight, where its spread is `steady` times a rifle's.
   Where it goes (mind/goals.js starGoal): from perch to perch, in a drill as in an arena. A perch is the rim of a star `hopLen` m away (least, most), `gateOff` m or more from the other side's gate, with no enemy within
   stand[0] m of it; the pick is the one with most enemies in its sight (`see` at most, each `seeW`) between stand[0] and stand[2] m, less `farW` a metre its nearest enemy is beyond stand[1], less `blindW` when
   the way there is not clear, plus up to `whim` at random. Wherever the flight sets it down it holds on, and stays for `shots` rifle shots or `hop` seconds (base and random); fired at there, it leaves once it has been on it `nerve` s.
   `fly`: seconds it tries for a perch before it picks another. With nothing frozen and not fired at, `passChance` of its leavings are a pass instead: the nearest enemy in sight between `pass` and `passIn` m off
   and not at its gate, straight past where it will be, `aside` m to one side (the blade's side) and `beyond` m on, for `passFor` s. With no perch to be had: `back` times the way to the nearest enemy (behind it is away).
   It takes a rope with any weapon in its hand.
   lob: in a world with a star every grenadier with no pilot throws its grenades, on either side: at a target this far off (m: least, most), with `lobChance` a think, `lobEvery` seconds apart */
export const STAR = { side: 0, idx: 1, arms: 'star', acc: 0.95, still: 0.7, cd: [0.3, 0.4], elusive: 1.5, steady: 0.25, draw: 3, bunch: 8, lobAt: [10, 34], lobWait: 4, gunIn: 10,
  hopLen: [12, 36], gateOff: 30, stand: [25, 35, 55], see: 3, seeW: 10, farW: 0.5, blindW: 20, whim: 6, onPerch: 4, shots: 2, nerve: 1.6, hop: [3.5, 2], fly: 5, flinch: 1.2,
  passChance: 0.3, pass: 5, passIn: 40, aside: 1.6, beyond: 14, passFor: 2.5, back: -0.5, lob: [10, 34], lobChance: 0.35, lobEvery: 6 };

// balance knobs, tuned with tools/sim.mjs: an army left to itself should not win the later drills without you
export const GAME_MIND = 'new'; // the mind the game's own battles give the bots (world.createWorld's `mind`)
export const TUNE = {
  clashWindow: 0,        // an open decision (#108), off at 0: a cut that lands within this many ticks of the other's last cut clashes with it
  ourAcc: 0.34,          // our AI's base accuracy (x difficulty)
  ourCd: [2.4, 1.6],     // our AI's seconds between shots: base + random
  orbDark: 6,            // seconds a training orb stays lit
  timeLimit: 480,        // the teachers call it here, by count...
  callMargin: 15,        // ...a rout counts as a win, anything less is a draw
  huntAfter: 30,         // AI armies start roaming after this long with nothing seen...
  setupHuntAfter: Infinity, // ...an army that set up first never leaves its stars to go hunting...
  setupHuntBigRoom: 75,  // ...unless the room is too big to see across: then nothing ever comes to it, and it has to go and look
  cornerHold: 1.2,       // seconds a helmet must stay on a gate corner to light it
  gateDefense: 0.6,      // an AI soldier shooting at someone on its own gate aims this much tighter (scatter x)
  arenaAcc: 0.55,        // arena bots, either side (survivors shoot steadier: nothing shoots back)
  arenaCd: [1.5, 1.3],   // arena bots' seconds between shots: base + random
};

// side 0 enters through the +z gate and attacks the -z gate; side 1 the reverse
export const GATE_Z = [60, -60];
export const enemyGateZ = side => GATE_Z[1 - side];
export const CORNERS = [[-GATE_HALF, -GATE_HALF], [GATE_HALF, -GATE_HALF], [-GATE_HALF, GATE_HALF], [GATE_HALF, GATE_HALF]];

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const fmtTime = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// sin, cos, exp, log and the quaternion turns the same to the last bit in every engine (dmath.js); the rules use these, never Math's
export * from './dmath.js';

export function mulberry(seed) { let t = seed >>> 0; return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ t >>> 15, 1 | t); r ^= r + Math.imul(r ^ r >>> 7, 61 | r); return ((r ^ r >>> 14) >>> 0) / 4294967296; }; }

// local axes: X right, Y up (head), Z chest. right-handed: X = Y x Z
const _a = V3(), _b = V3(), _m = new THREE.Matrix4();
export function quatFromUpFwd(q, up, fwd) {
  _a.copy(fwd).addScaledVector(up, -fwd.dot(up));
  if (_a.lengthSq() < 1e-6) { _a.set(1, 0, 0).addScaledVector(up, -up.x); if (_a.lengthSq() < 1e-6) _a.set(0, 0, 1); }
  _a.normalize(); _b.crossVectors(up, _a).normalize();
  _m.makeBasis(_b, up, _a); q.setFromRotationMatrix(_m); return q;
}
