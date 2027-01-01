// How a body moves, a row a kind of room: every number that differs from room to room is here, and the functions that move a body (physics.js, gravity.js, line.js, world.js) read W.mv, never a map's name.
//
//   walk, climb  m/s on footing, and hand over hand
//   run          null: a walk gathers GRAV.walkAcc and loses GRAV.walkStop, at any speed and any way. Or legs with weight (run.js), and `walk` is then the run, the pace with no other key. sprint: m/s with the command's `sprint` held and the move keys within
//                `ahead` (the cosine) of the look over the ground; back: m/s at most with them more than `behind` (a sine) backward. curve: [speed, m/s2], what the legs give at the speed he has, straight between the points. ease: m/s2 at which speed over the pace he asks for
//                runs off, and keep in a sprint. stop: m/s2 with no key, or with the keys more than `about` (a cosine) against the way he goes, before he builds up again. turn: m/s2 across the way he goes, so the faster he is the wider he turns; shed: m/s2 it costs him over the run's pace,
//                until the way he goes is within `slack` (a cosine) of the one he asks for. On footing Grab takes no hold of the ground, and of nothing at all in a sprint
//                wind (run.breathe, only in a world made with `wind`): seconds of sprint a full breath lasts, seconds it takes to come back, seconds before it begins to, and the share of it a winded man needs before he sprints again
//   g            null: the room's own gravity. Or m/s2, one number for a jump, a fall, a swing and after a wall: what a room that has gravity has, unless the world is given its own (gravityOf)
//   jump         null: a push off footing is any push (physics.pushExit). Or a person's jump (jump.js), straight up and as high as the legs make it, whatever the look; his speed along the ground is kept whole and not added to.
//                He leaves on the press. tap: metres up for a press let go at once. Held, from `from` to `to` seconds after he left, the legs give `lift` m/s2 more, until his speed is enough for `most` metres and never past it.
//                A push that comes with no press held before it (an agent, a bot) is all of it at once, tap to most by its power. coyote: seconds after he left the ground that a press still jumps. buffer: seconds a press in the air waits for it.
//                A push off a wall, out of a run, off a body or in a fold on a wall is not a jump
//   air          null: the jets of a room with gravity (GRAV.air), out of their budget. Or steering in the air, over the ground only, and on a rope only A and D: acc m/s2, all flight long. It turns him or slows him, and lifts his speed over the ground to no more than `keep` m/s or what he had
//   push         the share of a floating room's push the legs have
//   rope.reel    null: the rope that pulls (gravity.ropePull), on GRAV's numbers, which such a rope has for its own but where the row says another. Or the speeds of the rope that winds (gravity.reelRope), m/s: in with W held, out with S, idle with neither
//   rope.drift   a rope on a body adrift winds too (a room whose rope does not: it keeps its length)
//   rope.find    null: a rope sent into open air finds nothing. Or how it finds a wall near the crosshair (line.wallNear): the look is ringed by the tangents `rings`, at the points `round` [across, up] of each; a hold is worth its height over the eye,
//                `up` metres of it at most, less `off` for each unit of ring, and `ahead` a metre down the look, over the ground. level: a look under the horizon is taken as level, and these holds come before a thing just off the crosshair.
//                down: how far under the horizon (the sine) a look on to a street or a roof still goes for these holds first, and only with none for the point it is on. A steeper look, or one at a wall or a body, is a rope to that very point
//                past: the metres of open air the look must have beyond the hold, or the swing ends at a wall; one with less loses `shut`. long: what a hold loses for each metre it is farther than a swing from it clears the ground (rope.swing)
//                aim: a grapple, and this is all of it (line.aimedAt; the rest is then only the weightless room's). What the look meets in range is what the rope catches, but the room's own sides and ceiling, which nobody sees. A wall under `near` metres is too near to pull on, and a top is no hold from his feet, nor for a look less than
//                `down` (a sine) under the horizon. For those, and for a look into the open, the rings round the crosshair (their tangents: 0.7 is 35 degrees) from the inside out: the first wall or underside `least` metres off, `over` metres above his eye and `steep` (a sine) over the horizon,
//                whose swing the ground is in the way of by no more than `short` metres, which the reel makes good (swing.rise). The rings past `wide` are for a look more than `low` (a sine) under the horizon. other: a hold on the other hand's side only when it is that share as far from the crosshair. None: no rope,
//                but with a wall under `near` metres in his face: then up that same wall, wall.up metres over his eye or to wall.under metres below its top, and no less than wall.least
//   rope.refire, miss  s before a hand can fire again after its rope came off, and after a shot at nothing
//   rope.through a rope that meets a thing it cannot bend round goes through it; without it, it parts
//   rope.swing   null: a rope is as short as it has been, and lets a body go after its time. Or it keeps its length, slack or taut, until he lets go, W and S are the reel's alone, and on his feet it pulls nobody but with W. With neither key it takes in only what brings
//                the lowest point of the swing `clear` metres over what is under him, `rise` of what is left a second, at `most` m/s, gathered at `haul` m/s2 (0: the reel's own). Slack under `slack` metres is none, and in the air up to `up` metres of it is taken up as he comes nearer, but with S. lift: 0, or m/s up that W gives him off his feet as the rope pulls, and W then winds as fast as no key does while the ground is too near for the swing.
//                Wound against something that holds him back it stays as long as it is, and a hand's pivot it has carried him out of opens (physics.physicsStep). draw: metres more than his speed makes that a hand closing on a surface may draw him in a tick meanwhile
//                pay: where it runs out behind him no catch stops him. With more than `near` of his speed along the rope and `from` m/s of it, the catch turns all his speed along the swing at once. With `share` of it or more along the rope, straight away from the
//                anchor (`two`, with a rope in each hand, which has no one swing to turn into), it runs out after him and turns him at `turn` rad/s and `more` for the share he has along the swing, down to `near`; at the end of its range it lets him go (gravity.payOut)
//   rope.give    null: a rope that goes taut turns him in that one tick. Or it takes up as a rope with a little give and strong damping does (gravity.takeUp): `pull`, the most it may turn or slow him, m/s2 (with a rope in each hand `two` of that from each).
//                take: seconds it takes the speed along it off over, as far as pull lets it. Meanwhile it runs out with him, and keeps the length it has then: it never springs back. end: m/s along it, past what the swing itself needs, under which it only holds.
//                keep: up to this share of his speed along the rope he is turned on to the swing with all his speed; over it less and less is kept, and straight against the rope all of it is taken off. In a wall run with no W, or away from what it is on, it only runs out, and at the end of its range lets go.
//                ease: seconds the reel takes to reach the speed of W or S, and to stop. fast, drag: with a rope in hand, the share a second it takes off what he has over `fast` m/s. hand: m/s at which a hand on a surface may draw him to it with a rope in the other, when he moves slower than that
//   rope.safe    no wall hurts anybody
//   rope.burn    the share of its time a pull takes from the tank
//   wall         null: a wall is as the room's gravity has it. Or a wall met in the air is a floating room's: from, the least speed into it (m/s) that folds a body on it with no Grab held; off, the clear air under his feet (m)
//                for it to count as met in the air (under that he is on the ground beside it, and it is the wall it always was); push, the legs' share off it. Hands go round an edge there with W and Grab held and only the look sent (world.crawlCarry), and a rope is kept through a pivot
//   wall.run     null: every meeting is that fold. Or a wall met in the air with no Grab held, at `from` m/s or more along it, is run along (physics.meetWall, s.run): only what went into it is lost, and he weighs `light` of himself for `time` seconds and then
//                all of it, until he is slower than `stay`. At an inside corner the legs turn `turn` of what goes into the new wall along it. Slower along it and head-on it is the fold, softer than wall.from he slides on. A push out of a run or a fold is a kick at
//                full strength, charged or not, on top of his speed along the wall. Hands hold a wall there only while Grab is held, and take his speed off over a moment, never at once; with a rope in hand and still fast, the rope wins over the hands
//                With `over` it is a run that turns him (physics.hitWall): `from` and `stay` are speeds over the ground, and one with no more than `square` of that speed going into the wall (the sine: 0.82 is 55 degrees) has all of it turned along the wall in `swing` seconds,
//                pressed to its face meanwhile, while a fall eases to nothing and a rise is kept. He loses `bleed` of his speed a second, weighs `light` of himself at the start and all of it after `time` seconds, and has run his run after `over`: no second one until he has left that wall
//   wall.give    null: what goes into a wall is gone at once. Or the most (m/s2) that a wall takes or turns: a square hit, a wall walked into and the turn into a run are spread over as many ticks as that needs. He falls with his weight all through it
//   wall.kick    null: the push off a wall is `push` of the legs, along the look. Or a kick, one strength however it is pressed: `out` from the wall, `up`, and `look` where he looks (never into the wall, down, or against his way along it), m/s, on top of the speed he has along the wall and up.
//                The legs take up to `stop` m/s of a fall first: kicks from wall to wall climb, and one in the middle of a long drop only slows it
//   feet         null: feet stay on whatever they walk on, over any edge and against any rope. Or, with no Grab held, they leave it (physics.leavesFeet): lift, m/s away from the ground at which a rope being wound in has lifted him; step, the drop (m)
//                they still walk down: over a deeper edge he runs on into the air, unless he is slow enough for his weight to keep him on the lip
//   roll         null: a landing rolls only with the key (gravity.landing). Or one at GRAV.rollFrom or more, with this much speed along the ground (m/s), rolls by itself and keeps what it had along it.
//                His hands and legs are free in it: a push, a rope, Grab or a shot works at once and ends it, at the speed he has
//   land         null: a landing is a fold, or the roll above. Or it is judged by the fall alone (gravity.weigh): the ground stops the fall, and what he had along the ground is his, less a price paid over a moment, whatever he does meanwhile.
//                free: m/s of fall that cost nothing. To `hard` the price climbs to `some` of his speed, over `soon` seconds; past it, it is `most`, over `late` seconds, and he goes into the roll by himself. Tuck pressed no more than `press` seconds before the ground makes it a roll that
//                costs `timed` at most, over the roll. Under `flat` m/s along the ground nobody rolls: he goes down into a crouch and up again. On the ground beside a wall he is on the ground: his feet win over the wall within `feet` metres of it
//   ledge        null: an edge is a wall like any other. Or he goes up and over it by himself (ledge.js, s.ledge), with the move keys and his look both within `keys` (a cosine) of straight at it and Grab or no Grab: a top from `low` to `high` metres over his feet, from the ground or the air
//                (in the air from just over his feet), with room for a body on it. It begins `lead` seconds before he would meet the wall, so that the wall takes nothing, and at most `early` metres from it; falling past it, as soon as the wall is within `reach` metres of his body.
//                time: seconds up, for the lowest and the highest, longer where he falls and must be turned first; after: at most so many more on top, pushing off. fast: m/s up at most. turn, push: m/s2 at most of braking and of the climb, and of what the arms give forward.
//                keep: the share of his speed at the wall that he has on top, for the lowest and the highest, and no less than `on` m/s; along: what he may keep along the edge at most, m/s. fall: seconds of a fall ahead that a top still under his feet is seen. over: metres in from the edge where he looks for room. again: seconds after a push out of it before the next. rope: with W held, a rope wound up to within so many metres of what it is on is let go for the edge, a top up to hauled metres over his feet (the rope is at its shortest and he hangs from it by the arms).
//                step: an edge under `low` is walked up, whatever way he walks (s.kerb): time, seconds of it, quicker the faster he comes; reach, how far ahead it begins at most. down: m/s at which feet follow the ground down off one
//   grip         null: Grab holds walls. Or no bare hand holds or brakes on any surface, and Grab is for bodies, weapons and crates; in a world made with `gloves` it holds and climbs walls in the air (gloves.js, s.glove): reach, metres from his body; off, metres of clear air under his feet;
//                time, seconds they take his speed off over, at `most` m/s2; climb, m/s; acc, m/s2 a climb gathers and turns by; pull, m/s at most toward the wall; ahead, metres before a second wall that he slows. A rope in hand is instead of it
// A number GRAV or LINE has is read there each time (a getter, or GRAV behind the rope), so a table tuned while a battle runs, live or in a recording, is felt at once.
import { GRAV, LINE, PILOT_CRAWL, PUSH_MAX, mapGravity } from './constants.js';

// a row with some of its numbers changed: the rest are still the first one's
const over = (row, o) => Object.create(row, Object.getOwnPropertyDescriptors(o));
// (today's reel winds by itself, whatever the keys: three speeds, one number)
const SELF = { get in() { return LINE.reel; }, get idle() { return LINE.reel; }, get out() { return LINE.reel; } }, WALL = { from: 3, off: 0.6, push: 1, run: null }, RUN = { ...WALL, run: { from: 6, stay: 4, light: 0.25, time: 1.5, turn: 0.7 } };
// the holds round the crosshair: any, and the high ones down a street
const NEAR = { rings: [0.18, 0.36, 0.62, 1], round: [[0, 1], [0.5, 0.866], [-0.5, 0.866], [0.866, 0.5], [-0.866, 0.5], [1, 0], [-1, 0]], up: 30, off: 12, ahead: 0, level: false, past: 0, shut: 0, long: 0, down: 0 };
const STREET = { rings: [0.4, 0.6, 0.8, 1, 1.3, 1.7], round: [[0.15, 0.989], [-0.15, 0.989], [0.25, 0.968], [-0.25, 0.968], [0.37, 0.929], [-0.37, 0.929], [0.5, 0.866], [-0.5, 0.866], [0.707, 0.707], [-0.707, 0.707]], up: 45, off: 0, ahead: 0.5, level: true, past: 12, shut: 40, long: 3, down: 0.574 };

const space = { walk: PILOT_CRAWL, run: null, climb: PILOT_CRAWL, push: 1, g: null, jump: null, air: null, rope: { reel: SELF, drift: true, find: null, safe: false, swing: null, give: null }, wall: null, feet: null, roll: null, land: null, ledge: null, grip: null };
// (a room with a ground and nothing of its own)
const ground = { get walk() { return GRAV.walk; }, run: null, get climb() { return GRAV.climb; }, get push() { return GRAV.jump / PUSH_MAX; }, g: null, jump: null, air: null, rope: over(GRAV, { reel: null, drift: false, find: null, safe: false, burn: 1, swing: null, give: null }), wall: null, feet: null, roll: null, land: null, ledge: null, grip: null };
export const MOVES = {
  space, ground,
  // the city is climbed, 100 m at a time. Its streets are 14 m wide and a rope there is to swing on, all day: a pull a third as hard, slower at the top, off a tank that does not empty
  city: over(ground, { climb: 7, rope: over(ground.rope, { kick: 3, pull: 18, power: 900, pullMost: 25.2, soft: 24, hard: 38, burn: 0, safe: true, find: NEAR }) }),
};
// one movement for every room with a street: a swing at a held length, and the push of a floating room. The Playground's, and any room's that asks for it by name
MOVES.swing = MOVES.playground = MOVES.rooftops = MOVES.opencity = over(MOVES.city, { push: 1, rope: over(MOVES.city.rope, { reel: { in: 14, idle: 0, out: -8 }, drift: true, find: STREET, through: false, swing: { clear: 2, rise: 5, most: 24, haul: 0, slack: 0.05, up: 0.05, lift: 0, draw: 0.01, pay: { from: 5, near: 0.4, share: 0.95, two: 0.6, turn: 1, more: 6 } } }), wall: RUN, feet: { lift: 1, step: 0.4 }, roll: 3 });
// a body with weight: the same, with one gravity that nothing he does in the air is stronger than. A world asks for it by name
MOVES.weight = over(MOVES.swing, {
  walk: 9,
  run: { sprint: 16, back: 5.5, ahead: 0.64, behind: 0.3, curve: [[0, 30], [9, 18], [13, 12], [16, 8]], ease: 6, keep: 1.5, stop: 36, about: 0.5, turn: 50, shed: 6, slack: 0.94, wind: { last: 7, back: 6, wait: 0.5, again: 0.4 } },
  g: 20, jump: { tap: 1, most: 1.4, from: 0.1, to: 0.25, lift: 14, coyote: 0.15, buffer: 0.15 }, air: { acc: 6, keep: 9 },
  // nothing takes or turns more than a few m/s in a tick: 190 m/s2 is 3.2
  wall: { ...RUN, give: 190, kick: { out: 5, up: 6, look: 2, stop: 8 },
    run: { from: 4, stay: 3, square: 0.82, swing: 0.12, bleed: 0.05, light: 0.3, time: 1, over: 1.75, turn: 0.7 } },
  land: { free: 9, hard: 17.5, some: 0.3, soon: 0.25, most: 0.5, late: 0.4, timed: 0.1, press: 0.25, flat: 3, feet: 0.12 },
  rope: over(MOVES.swing.rope, {
    find: { ...STREET, aim: { rings: [0.05, 0.1, 0.16, 0.22, 0.29, 0.36, 0.44, 0.52, 0.61, 0.7, 0.839], wide: 0.7, low: 0.2, down: 0.574, near: 4, least: 10, over: 6, steep: 0.25, short: 28, other: 0.5, wall: { up: 14, least: 0.5, under: 0.25 } } }, refire: 0.1, miss: 0.1, through: true,
    reel: { in: 11, idle: 0, out: -8 },
    swing: { ...MOVES.swing.rope.swing, clear: 3, most: 30, haul: 120, up: Infinity, lift: 6 },
    give: { pull: 118, two: 0.6, take: 0.1, end: 0.3, keep: 0.85, ease: 0.2, fast: 35, drag: 2.5, hand: 5 },
  }),
  ledge: { low: 0.5, high: 2.2, keys: 0.5, reach: 0.9, early: 1.3, lead: 0.12, time: [0.2, 0.5], after: 0.1, fast: 7.8, turn: 150, push: 75, keep: [0.95, 0.6], on: 3, along: 4, fall: 0.12, over: 0.6, again: 0.4, rope: 4, hauled: 4.5, down: 9, step: { time: [0.15, 0.3], reach: 1.3 } },
  grip: { reach: 0.8, off: 0.35, time: 0.2, most: 108, climb: 3.5, acc: 12, pull: 3, ahead: 0.4 } });

// the gravity of a world that is not given its own: none in a room with none, else its row's, or the room's
export const gravityOf = ({ map, moves }) => { const g = mapGravity(map), row = MOVES[Object.hasOwn(MOVES, moves ?? map) ? moves ?? map : 'ground']; return g > 0 ? row.g ?? g : g; };
// the row of a world, one object for every world that asks for the same (tables.js has its name). moves: a row by its name, for a world with gravity. reelRope and wallMoves: what the City's first recordings asked for by name, each on top of the room's own row: the rope that winds, the walls of a floating room
const made = new Map();
export function movesOf({ map, gravity, moves, reelRope, wallMoves }) {
  const name = Object.hasOwn(MOVES, moves ?? map) ? moves ?? map : 'ground', key = `${name} ${gravity > 0} ${reelRope === true} ${wallMoves === true}`; let row = made.get(key);
  if (!row) made.set(key, row = rowOf(MOVES[name], gravity, reelRope, wallMoves)); return row;
}
function rowOf(own, gravity, reelRope, wallMoves) {
  let row = gravity > 0 ? own : space;
  if (!(gravity > 0) && own.rope.find) row = over(row, { rope: over(row.rope, { find: own.rope.find }) });
  if (gravity > 0 && reelRope === true) row = over(row, { rope: over(row.rope, { reel: SELF }) });
  if (wallMoves === true && !row.wall) row = over(row, { wall: WALL });
  return row;
}
// w.mv, given as the world is made, and again only when its gravity comes or goes (a sandbox op, the workbench): world.step looks. A plain field, not a getter: a getter on the world made every step of a battle a quarter slower
export function giveMoves(w) { w.mvDown = w.gravity > 0; w.mv = movesOf(w); }
