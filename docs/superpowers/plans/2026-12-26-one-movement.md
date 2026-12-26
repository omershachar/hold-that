# One movement system: steps 1 and 2

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use checkboxes. The orchestrator merges each task into `features` after reading its diff.

**Goal:** one set of movement functions fed by one table of numbers a room, and the Playground, where the owner plays every move.

**Architecture:** `src/sim/moves.js` holds `MOVES`, a row of numbers a kind of room, and `movesOf`, which gives a world its row (`w.mv`). The rope, wall, push and climb functions read `W.mv` and never a map's name or a switch. Step 1 moves code with no change in any hash. Step 2 adds the row `swing`, used by the City and the Playground.

**Tech stack:** plain JS modules, `node --test`, three for vectors.

**Spec:** docs/superpowers/specs/2026-12-26-one-movement-design.md. Step 3 (the giants) is not in this plan: it waits until he has played.

## Global constraints

- Space arithmetic stays the same bit for bit: every pinned hash, the showreel, the replays.
- The forest, wilds, deepwood and lab play and hash as today until step 3.
- The view never turns by itself. No instruction text, no option menus.
- src/sim: no DOM, no Math.random; dsin/dcos/dexp, not Math's. A command is the only way in.
- New state on a soldier goes into `stateHash` only in a world whose row uses it.
- Not here: online play in the City, phone tuning beyond "it plays".

## Review focus

1. Rope caught while standing on the street: he is not yanked or dragged through the floor (Task 4).
2. Grab, rope and wall in the same tick: one of them wins, and he never stops dead (Task 5).
3. A wall that ends, or a corner, in the middle of a run: he flies on with his speed (Task 5).
4. A rope on something straight ahead or below him: it holds, it does not shake (Task 4).
5. Falling off anything, anywhere in the Playground: he lands alive with a way on (Task 2).

## Tasks

### Task 1: the table, and one rope, with no change (sim-rules)
**Files:** create src/sim/moves.js, test/moves.test.mjs; modify gravity.js, line.js, physics.js, world.js, constants.js.
**Produces:**
- `MOVES = { space, forest, lab, city }`: rows holding `walk, climb, push` (share of a space push), `rope` (reel speeds `{ in, idle, out }` in m/s, and today's ROPE_IN numbers), `wall` (today's WALL numbers, or null for none).
- `movesOf({ map, gravity, moves, reelRope, wallMoves }) -> row`: `moves` names a row; the two old options still give today's worlds, so old recordings replay.
- `w.mv`, set once in createWorld. `moves` is carried by `worldConfig`/`configOf`/`ownConfig` when it was given.
- `reelRope(s, l, dt, other)`: the one winding function, called by `pull` and in place of `ropeReel`.

- [x] Take the hashes first: 600 ticks of seeded bots in sphere, steel, forest, wilds, lab, city (old, and with both options), pinned in test/moves.test.mjs from the code before the change.
- [x] Move the numbers; delete `ROPE_IN`, `WALK_IN`, `CLIMB_IN`, `W.reelRope`, `W.wallMoves` from the code that moves a body. Keep the order of every float operation.
- [x] `ropePull` (the forest's) stays, chosen by its row, until step 3.
- [x] Verify: the pins hold, and all of `npm test` passes with no old hash edited.

### Task 2: the Playground's room (sim-rules; beside Task 1)
**Files:** create src/sim/playground.js, test/playground.test.mjs; modify constants.js (DEV_MAPS, BOX_MAPS), world.js (the layout line), src/client (only the lines that name 'city' to choose how a room is drawn).
**Produces:** `playgroundLayout(seed)` in cityLayout's shape, map id `playground`, name "The Playground"; `PLAY = { size, floor, stops }`, `stops` the loop's points in order `{ id, at, face }`: street, wall, alley, ledges, roof, drop, back.
- [x] Street 14 m wide and 150 m long between towers of 60 to 100 m; a bare wall 60 m long; an alley 5 m wide and 30 m high; ledges every 6 m up to a roof lip; a 25 m drop on to a street; a run back.
- [x] Tests: the same seed gives the same boxes; no two stops inside a box; from 200 seeded points dropped anywhere in it a soldier lands whole, on footing; it makes a world with `gravity: 0` too.

### Task 3: a moment waits for his click (client-screens; beside Task 1)
**Files:** src/client/tryroom.js, the sandbox's stepping in main.js, one check in tools/e2e-view.cjs.
- [x] A test moment is drawn but its world does not step until the first click or touch that takes the pointer; that click fires nothing. Again and a change of moment by the watch, with the pointer already taken, start at once.
- [x] Check: tick is the same after 1 s with no click; it runs after the click; no shot or rope comes from that click.

### Task 4: the swing (sim-rules; after 1)
**Files:** moves.js (row `swing`), gravity.js, line.js, world.js (the W and S on a rope), test/ropeswing.test.mjs.
**Row:** reel `{ in: 14, idle: 0, out: -8 }`, push 1, no wall hurts.
- [x] A rope with no key keeps its length to 0.1 m for 3 s and gravity swings him: speed at the bottom within 5% of sqrt(2 g h) from rest.
- [x] W shortens it, S lengthens it, up to the rope's range. W and S on a taut rope are the reel's alone: no jets.
- [x] It shortens by itself only so far that the lowest point of the swing clears the ground under him by 2 m. Standing, a rope pulls nobody.
- [x] A rope on a drifting body winds the same way.
- [x] Chain: with a scripted player who looks down the street and changes hands at each upswing, four ropes carry him 120 m down the street, never under 10 m/s after the first, touching no ground.
- [x] The rope a hand finds in open air is high and ahead, on that hand's side, and is chosen so the swing goes down the street and not into the wall it hangs from.

### Task 5: walls, landings, climbing, kicks (sim-rules; after 4)
**Files:** physics.js, gravity.js, world.js, moves.js, client/surfaceview.js (climbWay), test/wallrun.test.mjs.
- [x] Meeting a wall in the air without Grab with 6 m/s or more along it: he runs. The speed along it is kept, only what went into it is lost, a quarter of gravity for 1.5 s, then all of it. The wall ends: he flies on. Runs go on the soldier as `s.run = { n, t }`.
- [x] A push in a run or a fold is the kick: space's full strength, along his look, his speed along the wall kept.
- [x] A rope that swings him into a wall makes a run, not a stop: the rope stays in his hand.
- [x] A fast landing (GRAV.rollFrom) with speed along the ground rolls by itself and keeps it; with no speed along, he lands on his feet.
- [x] Hands hold a wall only while Grab is held; let go, and he falls or runs.
- [x] The edge rule lives in the sim once where walls are run along: crawlCarry does the ledge and the page sends only the look. climbWay stays in the page for the giants' rooms until step 3: the sim's rule moved their hashes.
- [x] Alley: a scripted player kicks from wall to wall up 30 m.

### Task 6: how it looks, and the two moments (client-screens; after 5)
**Files:** src/sandbox/cases.js, scenes.js, the pose files, words only where a name is needed.
- [x] Moments `play-ground` (first in the list) and `play-space` (gravity 0): map playground, all weapons, ropes without end, nobody else. The three City moments use the row `swing`.
- [x] A wall run shows feet stepping on the wall; a swing shows the arm up the rope and the legs trailing. The view does not turn.
- [x] `node tools/try.mjs check --only <each full id>` passes.

### Task 7: films, then his link (filming, then the orchestrator)
- [ ] A film of each move in the Playground (swing chain, W and S, wall run, alley kicks, climb and lip, drop and roll) and of the loop without gravity, through his eyes and from the side.
- [ ] The orchestrator reads every sheet. What stops dead, shakes or turns the view goes back to its task.
- [ ] npm test, the suites `tools/e2e-affected.mjs` names, 5175 restarted from features, one link.
