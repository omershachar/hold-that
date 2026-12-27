# A body with weight: running, gravity, no sticking

Omer, 2026-12-26, after playing the Playground: right direction, many bugs; remove the sticking to walls, or make it optional, or only with special gloves; add a sprint and a proper running mechanism; the gravity and the acceleration act weird, define the physics in proportion; the F8/F9 mechanism that switches him is not clear; go on until it is something to be proud of. He left the choices open: the ones below are ours, not his words.

## What his own run says
His run is clips/try/1.json (342 s, replays to its hash), the one without gravity 2.json. Measured per tick by a scratch script; "contact" there mixes ground and wall.

| Seen in his run | Cause in the numbers |
|---|---|
| landings 42 > 10, 33 > 5, 31 > 19 m/s in one tick | the fold and the roll take speed at once (rollTop 22) |
| starting a wall run 26 > 12, 25 > 7, 23 > 6 | meetWall drops all that went into the wall in one tick |
| hands on a wall 10.5 > 0, many times | Grab closes and stops him |
| 58 m/s on two ropes; the fastest fall 42 | nothing holds the ropes' speed down (corrected by the run report) |
| "gravity acts weird" | steering in the air (GRAV.air 17) is stronger than gravity (GRAV.g 14); a full jump leaves at 15 m/s, about 8 m high; a wall run weighs a quarter |
| no sense of running | the walk is 12.5 m/s, there in half a second (walkAcc 25), with no step between standing and flat out |

## The rules of the new body (rooms on the 'swing' row only; floating rooms and old recordings do not change)
1. **One gravity**, the same in a jump, a fall, a swing and off a wall. Nothing he does in the air is stronger than it: steering at most about a third of it.
2. **Running has three paces**: walk, run (the default), sprint (Shift held, forward). Speed builds along a curve, quick at first and slow near the top; stopping and turning at speed take time and distance; a sprint carries into a jump, a wall run and a swing. The body, the steps' sound and the view (a small bob, no turning) show the pace.
3. **Jumps are a person's**, longer from a sprint. The big heights come from the rope and the walls. Holding Space longer gives a little more, never 8 m.
4. **Momentum is kept.** No tick takes more than a few m/s unless he hits something head on. A landing keeps the speed along the ground and pays only for the fall; a roll spreads the loss over its time; a wall run turns his speed along the wall over several ticks.
5. **No sticking.** Shift no longer holds a wall. Hands do only what they do by themselves: catch a ledge and pull him over it. Holding and climbing a bare wall needs **grip gloves**, off by default, one switch in the setup; with them on, Shift in the air at a wall grips.
6. **The rope swings by the same gravity**: a pendulum that gains going down and pays going up. W and S reel as now; the reel must not out-pull gravity so much that the swing disappears.

Numbers, after the research (2026-12-26-movement-research.md): g 20; run 7, sprint 11 m/s, slower by an analog stick or crouched, no walk key; 7 in about 0.4 s, 11 in about 1.8 s on a flattening curve; stopping 25 m/s2; a jump 1.4 m, a tap 1.0; air steering 6 m/s2, never adding speed over 7 or what he had; coyote time and jump buffer 0.15 s. Tuned on films.

The body is a row of its own, `moves: 'weight'`, over the row 'swing', which stays as it is: his recordings go on replaying, and the same commands run on both rows are the before and after.

The run report (2026-12-26-run-report.md, tools/run-report.mjs) counts 245 faults in his run. The most common is not the ground but the rope: 71 times it went taut and turned him by up to 20 m/s in one tick. A rope takes up over several ticks. Landings and walls met head-on count too, though the tool lists them apart: 14 rolls lost the whole fall in one tick.

## The test room
F8 and F9 write the verdict and he **stays where he is**, playing on. A short line says "Good, saved." Going to another moment is only ever his own press, on a button that names it. The keys are written on the screen while a moment is open.

## Done when
- No tick in a replay of his kind of run loses more than 4 m/s without a head-on hit (a test over scripted runs).
- Real-key films, side and eye, of: standing to sprint and stop, a sharp turn, a sprint jump, a street of swings, a wall run in and out, a ledge, a high drop and roll. Each looked at by the orchestrator.
- 5175 up, the frame rate no worse than 58 fps here, and one link.
