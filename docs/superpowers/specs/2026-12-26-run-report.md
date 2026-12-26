# What the physics did to him: his two runs, tick by tick

Made by `node tools/run-report.mjs clips/try/<n>.json` (the recordings are local). Run 1 is the Playground with gravity (342 s, 69 of 69 hashes equal), run 2 without (43 s, 9 of 9).
A fault is one tick that takes more than 4 m/s (loss), turns or changes the velocity by more than 4 m/s with no such loss (turn), moves him over 0.25 m more than his speed explains (moved), or the fifth flip between ground, air and wall in half a second (shake).
The cause is the line that wrote the velocity or the place, caught as it wrote. Speeds are m/s, before > after.

## Run 1, with gravity: 245 faults
| Cause | Count | Worst | Line | A fair rule |
|---|---|---|---|---|
| A rope goes taut (ropeLength, tether) | 68 turn, 3 loss | 199.42 s: turned by 20.5 in one tick, 26.3 > 26.2 | physics.js:386 | The rope takes up over several ticks, so the flight bends on to the arc. |
| Hands start or turn on a wall (applyCommand) | 50 turn (49 with Grab) | 283.15 s: 10.1 > 10.5, the other way | world.js:533 | Hands gather speed and turn as legs do; without grip gloves they do not climb. |
| A crawl or a walk set on to a new surface (physicsStep) | 21 turn, 1 loss | 50.02 s: 7 > 7, turned right round | physics.js:413 | The way turns with the surface, over the time a body needs to go round it. |
| Hands stop when the keys are let go (applyCommand) | 18 loss | 287.97 s: 10.6 > 0 | world.js:523 | Stopping takes time and distance, on a wall as on the ground. |
| A wall met at a slant (meetWall) | 13 turn, 5 loss | 230.65 s: 26.4 > 19.1 | physics.js:207 | What goes into the wall is turned along it over several ticks. |
| A rope runs out behind him (payOut) | 12 turn | 144.70 s: turned by 16.5 at 58.6 | gravity.js:144 | A turn has a most it may pull, whatever the speed. |
| Landing in a roll (landRoll, landing) | 9 turn, 4 loss | 11.98 s: 29.5 > 22.7; 62.85 s: 22 > 15.9 | gravity.js:188, 178 | The speed along the ground is kept and the fall is paid for over the roll. |
| Grab near a wall not yet touched (handsBrake, startAbsorb) | 4 loss, 4 turn | 70.62 s: 31.6 > 18.7 | physics.js:192 | Nothing takes speed before he touches; then hands brake over time. |
| The hand's pull to the wall (physicsStep) | 9 moved | 13.92 s: 1.39 m in one tick | physics.js:447 | A body goes to the wall at its own speed, never by a jump. |
| The fold's end, or the fold taking a crawl back (physicsStep) | 5 loss | 23.78 s: 13.3 > 0 | physics.js:410 | A fold ends at the speed it has come down to. |
| A push across the flight (kickThrough) | 4 loss | 184.28 s: 50.2 > 26.5 | physics.js:701 | Legs add to the flight; they do not take half of it. |
| A hand closes on a point (swingStep, tether) | 3 loss | 37.32 s: 16.1 > 5 | physics.js:386 | With no sticking this goes; a ledge is caught over several ticks. |
| Meeting a second surface (bounce, hitStarSurface) | 3 turn | 295.95 s: 11.3 > 7.5 | physics.js:240, 260, 266 | As a wall met at a slant. |
| A fold on a wall, touched (bounce, startAbsorb) | 2 turn | 145.50 s: 20.9 > 19.5, turned by 7 | physics.js:192 | As a wall met at a slant. |
| Put back out of a box (hitBox) | 2 moved | 144.85 s: 0.28 m, at 52.6 | physics.js:325 | None needed: a hit at over 40 m/s inside one tick. |
| Ground, wall and air in turn | 5 shake | 44.90 s: wall ground wall air ground | world.js:519 (2), 533 (1), unsure (2) | On the ground beside a wall he is on the ground, until he has left it for a moment. |

## Run 2, without gravity: 28 faults
| Cause | Count | Worst | Line | A fair rule |
|---|---|---|---|---|
| Hands start or turn on a surface | 9 turn | 27.15 s: 6.9 > 6.9, the other way | world.js:533 | Floating rooms do not change in this work. |
| A crawl on to a new surface, the fold | 6 turn | 25.87 s: 6.9 > 6.9 | physics.js:413, 410 | The same. |
| A slanted arrival (startAbsorb, bounce) | 7 turn | 25.62 s: 15.1 > 12.3 | physics.js:192, 240 | The same. |
| A rope goes taut (pull), a hand on a point (swingStep) | 5 turn | 30.28 s: turned by 13.2, 21 > 20.3 | physics.js:386 | The same. |
| A push (kickThrough) | 1 loss | 27.17 s: 6.9 > 2.5 | physics.js:701 | The same. |

## Counted apart
- **Head-on hits** (more than 70 percent of the speed into the surface): 52 in run 1, 7 in run 2. Landings are in it: 176.02 s, 42.2 > 10.4; so are walls, 144.85 s, 52.6 > 20.2. By the 70 percent rule they are no fault, but 14 rolls lose their fall in one tick, and that may be part of what he felt.
- **His own pushes** that turned him or gave him speed: 71 and 10.

## The run in numbers (run 1)
- Seconds: rope 109, air 79, stand 34, wall run 32, hold 32, ground 24, fold 19, roll 12, pivot 1. On his feet and moving: 7 percent of the time.
- From standing to 90 percent of the walk (12.5): 0.47 s, the middle of 4.
- 11 jumps off the ground with no rope or wall on the way: middle 1.8 m, highest 3.8 m. None of these is the 8 m jump the design names; jumps he left by a rope or a wall are not counted.
- Fastest fall 42 m/s; terminal speed (60) was never met. The 58 m/s in the design was his speed on two ropes at 144.7 s, not a fall.
