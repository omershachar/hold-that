// The tables of the rules that a world points at: how a body moves there (moves.js), its battle and how hard it is (battles.js). They belong to the code, not to the world, so a world written down (keep.js) has their names
// and the one read back has the code's own, and a copy (copy.js) shares them: nobody ever writes to one. A rule that puts another table of the code into a world adds it here (test/keep.test.mjs looks for one that has no name).
import { MOVES, movesOf } from './moves.js';
import { MODES, BATTLES, TRAINING, VERSUS, COMMAND_RANGE, DIFF } from './battles.js';

let names = null, byName = null;
function call(o, name) { if (o === null || typeof o !== 'object' || names.has(o)) return; names.set(o, name); byName.set(name, o); for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(o))) if (d.enumerable && !d.get) call(d.value, `${name}.${k}`); }
// (named when first asked for, not as the files load)
function fill() {
  names = new Map(); byName = new Map();
  for (const [k, t] of Object.entries({ MOVES, MODES, BATTLES, TRAINING, VERSUS, COMMAND_RANGE, DIFF })) call(t, k);
  // the rows movesOf puts together, a room's own with what its world asked for on top
  for (const moves of Object.keys(MOVES)) for (const down of [0, 1]) for (const reelRope of [false, true]) for (const wallMoves of [false, true]) call(movesOf({ moves, gravity: down, reelRope, wallMoves }), `row.${moves}.${down}${+reelRope}${+wallMoves}`);
}
export const tableName = o => { if (!names) fill(); return names.get(o); };
export const tableOf = name => { if (!byName) fill(); return byName.get(name); };
