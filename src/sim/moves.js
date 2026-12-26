// How a body moves, a row a kind of room: every number that differs from room to room is here, and the functions that move a body (physics.js, gravity.js, line.js, world.js) read W.mv, never a map's name.
//
//   walk, climb  m/s on footing, and hand over hand
//   push         the share of a floating room's push the legs have
//   rope.reel    null: the rope that pulls (gravity.ropePull), on GRAV's numbers, which such a rope has for its own but where the row says another. Or the speeds of the rope that winds (gravity.reelRope), m/s: in with W held, out with S, idle with neither
//   rope.drift   a rope on a body adrift winds too (a room whose rope does not: it keeps its length)
//   rope.find    a rope sent into open air finds a wall near the crosshair (line.wallNear)
//   rope.safe    no wall hurts anybody
//   rope.burn    the share of its time a pull takes from the tank
//   wall         null: a wall is as the room's gravity has it. Or a wall met in the air is a floating room's: from, the least speed into it (m/s) that folds a body on it with no Grab held; off, the clear air under his feet (m)
//                for it to count as met in the air (under that he is on the ground beside it, and it is the wall it always was); push, the legs' share off it. Hands go round an edge there, and a rope is kept through a pivot
// A number GRAV or LINE has is read there each time (a getter, or GRAV behind the rope), so a table tuned while a battle runs, live or in a recording, is felt at once.
import { GRAV, LINE, PILOT_CRAWL, PUSH_MAX } from './constants.js';

// a row with some of its numbers changed: the rest are still the first one's
const over = (row, o) => Object.create(row, Object.getOwnPropertyDescriptors(o));
// (today's reel winds by itself, whatever the keys: three speeds, one number)
const SELF = { get in() { return LINE.reel; }, get idle() { return LINE.reel; }, get out() { return LINE.reel; } }, WALL = { from: 3, off: 0.6, push: 1 };

const space = { walk: PILOT_CRAWL, climb: PILOT_CRAWL, push: 1, rope: { reel: SELF, drift: true, find: false, safe: false }, wall: null };
const forest = { get walk() { return GRAV.walk; }, get climb() { return GRAV.climb; }, get push() { return GRAV.jump / PUSH_MAX; }, rope: over(GRAV, { reel: null, drift: false, find: false, safe: false, burn: 1 }), wall: null };
export const MOVES = {
  space, forest,
  // the lab is 60 m across, and at the forest's walk two swordsmen meet before either can lift a guard
  lab: over(forest, { walk: 6 }),
  // the city is climbed, 100 m at a time. Its streets are 14 m wide and a rope there is to swing on, all day: a pull a third as hard, slower at the top, off a tank that does not empty
  city: over(forest, { climb: 7, rope: over(forest.rope, { kick: 3, pull: 18, power: 900, pullMost: 25.2, soft: 24, hard: 38, burn: 0, safe: true, find: true }) }),
};

// the row of a world. moves: a row by its name, for a world with gravity. reelRope and wallMoves: what the City's first recordings asked for by name, each on top of the room's own row: the rope that winds, the walls of a floating room
export function movesOf({ map, gravity, moves, reelRope, wallMoves }) {
  const own = Object.hasOwn(MOVES, moves ?? map) ? MOVES[moves ?? map] : forest; let row = gravity > 0 ? own : space;
  if (!(gravity > 0) && own.rope.find) row = over(row, { rope: over(row.rope, { find: true }) });
  if (gravity > 0 && reelRope === true) row = over(row, { rope: over(row.rope, { reel: SELF }) });
  if (wallMoves === true) row = over(row, { wall: WALL });
  return row;
}
// w.mv, given as the world is made, and again only when its gravity comes or goes (a sandbox op, the workbench): world.step looks. A plain field, not a getter: a getter on the world made every step of a battle a quarter slower
export function giveMoves(w) { w.mvDown = w.gravity > 0; w.mv = movesOf(w); }
