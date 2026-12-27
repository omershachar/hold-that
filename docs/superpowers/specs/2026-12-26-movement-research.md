# How shipped games define a moving body

**Short version:** gravity 20 and a 1.4 m jump are right: Apex and Doom Eternal both sit there. Our sprint (12) is faster than any running speed here, and our run (8) is above the full sprint of Titanfall 2, Apex and Mirror's Edge. Our old air steering was the odd one out. Landings and wall runs should turn or spread speed, not delete it.

**Units.** Titanfall 2 and Apex: 1 unit = 1 inch = **0.0254 m**, not 0.01905: the Apex wiki itself gives 199.53 units as 5.07 m/s. Quake/Source: 0.01905 m as asked, inch value in brackets. Mirror's Edge: 1 unit = 1 cm. Doom Eternal: read as metres (unit not stated; the values fall on whole inches).  
**Kinds.** *file* = in the game's own code or settings. *port* = a fan project that says it read the value from the game; not checked against the game. *measured* = by players. *estimate* = a player's or our reckoning. *computed* = our arithmetic from the row's source.

| Game | Number | Value | Source | Kind |
|---|---|---|---|---|
| Titanfall 2 | walk / sprint, campaign | 4.1 / 6.2 m/s | [pilot_solo.set](https://github.com/Syampuuh/Titanfall2/blob/master/scripts/players/mp/pilot_solo.set) | file (copy) |
| Titanfall 2 | walk / sprint, multiplayer | 4.4 / 6.6 m/s | [legendary-movement](https://github.com/sanford/legendary-movement) | port |
| Titanfall 2 | speeding up / slowing down | 63 / 38 m/s2, linear: sprint in 0.12 s, stop in 0.18 s | [same](https://github.com/sanford/legendary-movement) | estimate (rebuilt) |
| Titanfall 2 | gravity, same up and down | 16.3 (multiplayer), 15.2 (campaign) m/s2 | [same](https://github.com/sanford/legendary-movement) | port |
| Titanfall 2 | jump | 1.9 m, 0.97 s in the air | [same](https://github.com/sanford/legendary-movement) | estimate (simulated) |
| Titanfall 2 | air steering | 12.7 m/s2, but stops at 1.5 m/s along the held direction | [same](https://github.com/sanford/legendary-movement) | estimate (rebuilt) |
| Titanfall 2 | wall run: top speed along / up; push along; time limit | 8.6 / 5.7 m/s campaign (10.7 along in multiplayer); 36 m/s2; 1.75 s | [file](https://github.com/Syampuuh/Titanfall2/blob/master/scripts/players/mp/pilot_solo.set), [port](https://github.com/sanford/legendary-movement) | file; multiplayer port |
| Titanfall 2 | wall run: gravity fades in over; slip starts | 0.7 s; 1.5 s (campaign 1.0 s; 2.0 s) | [port](https://github.com/sanford/legendary-movement) | port |
| Titanfall 2 | wall kick | 5.2 out, 5.8 up, about 2 where you steer | [file](https://github.com/Syampuuh/Titanfall2/blob/master/scripts/players/mp/pilot_solo.set) | file (copy) |
| Titanfall 2 | slide | +3.8 m/s, never past 10.2 | [port](https://github.com/sanford/legendary-movement) | estimate (rebuilt) |
| Titanfall 2 | grapple | gravity 70% fading to 25%; steering 16.5 m/s2 up to 10.7 m/s | [port](https://github.com/sanford/legendary-movement) | port |
| Titanfall 2 | coyote time / jump buffer | 0.2 s / 1 tick | [port](https://github.com/sanford/legendary-movement) | estimate (rebuilt) |
| Apex | walk / sprint, weapon away; slide start | 5.07 / 7.6 m/s (weapon out 4.4 / 6.6); 11.4 m/s | [velocities](https://apexmovement.tech/wiki/articles/Wiki%20help%3EVelocities%20collected%20in%20one%20place) | measured |
| Apex | jump | 1.42 m, 0.74 s in the air | [ground article](https://apexmovement.tech/wiki/tech/General%20Tech%3EFundamentals%3EGround%3EFundamental%20Ground%20Movement%20article) | measured |
| Apex | gravity | about 20.3 m/s2 (height and time give 20.8) | [port](https://github.com/sanford/legendary-movement) | estimate (derived) |
| Apex | landing stun | falls over 7.6 m, about 17.6 m/s at impact | wiki, via search extract only | measured; speed computed |
| Mirror's Edge | run / full sprint | 4.0 / 7.2 m/s | [tuning.rs](https://github.com/tnrjns/faith-runner/blob/HEAD/crates/faith_move/src/tuning.rs) | port |
| Mirror's Edge | speed against time; turning | 4.0 at 0.4 s, 5.2 at 1.0 s, 6.5 at 3.5 s, 7.2 at 7 s; speed carries into the new direction, whipping the view sheds some | [locomotion.rs](https://github.com/tnrjns/faith-runner/blob/HEAD/crates/faith_move/src/locomotion.rs) | port |
| Mirror's Edge | gravity, same up and down; jump | 16.4 m/s2; leaves at 6.3 m/s, 1.2 m high | [tuning.rs](https://github.com/tnrjns/faith-runner/blob/HEAD/crates/faith_move/src/tuning.rs) | port (gravity derived from a comment in the game; height computed) |
| Mirror's Edge | air steering | 1.5 m/s2, 9% of gravity | [tuning.rs](https://github.com/tnrjns/faith-runner/blob/HEAD/crates/faith_move/src/tuning.rs) | port |
| Mirror's Edge | wall run: entry and speed | over 2 m/s, up to 57° into the wall; all horizontal speed is turned along it, then loses 5% a second | [controller.rs](https://github.com/tnrjns/faith-runner/blob/HEAD/crates/faith_move/src/controller.rs) | port |
| Mirror's Edge | wall run: gravity | 8.2 rising, 5.0 falling; lifts up to 1.7 m; ends falling at 5 m/s | [tuning.rs](https://github.com/tnrjns/faith-runner/blob/HEAD/crates/faith_move/src/tuning.rs) | port |
| Mirror's Edge | landing | roll from 2 m, pressed in the last 0.2 s; hard from 5.3 m (13 m/s): dead stop 1.8 s; lethal from 10 m (18 m/s) | [tuning.rs](https://github.com/tnrjns/faith-runner/blob/HEAD/crates/faith_move/src/tuning.rs) | port; speeds computed |
| Mirror's Edge | jump buffer / ledge | 0.15 s / hands 1.83 m above the feet, plus 0.35 m reach | [tuning.rs](https://github.com/tnrjns/faith-runner/blob/HEAD/crates/faith_move/src/tuning.rs) | port |
| Mirror's Edge | swing bar release | 6 m/s, then 75% gravity for 0.7 s | [tuning.rs](https://github.com/tnrjns/faith-runner/blob/HEAD/crates/faith_move/src/tuning.rs) | port |
| Mirror's Edge Catalyst | any speed or height | **no reliable number**; guides say a roll keeps speed and a soft landing costs some | [guide](https://steamcommunity.com/sharedfiles/filedetails/?id=2121912246) | via search extract |
| Spider-Man (2018) | swing speed | about 28.6 m/s (64 mph), method not given | [Escapist](https://www.escapistmagazine.com/how-fast-can-spider-man-run/) | estimate |
| Spider-Man (2018) | swing model | a pendulum; where you let go decides forward or up; side lines turn you | [developer interview](https://www.gamedeveloper.com/design/don-t-mean-a-thing-if-you-ain-t-got-that-swing-in-i-spider-man-i-) | official, no numbers |
| Spider-Man (2018) | cheats | web shortens near the ground; swing straightened when not steering; walls start a wall run | [analysis](https://www.gamedeveloper.com/design/marvel-s-spider-man-design-analysis) | outside analysis |
| Dying Light 1 / 2 | sprint 3.5 / dash 3.6 | **unit not stated, do not use**; no fall height or jump found | [mod page](https://www.nexusmods.com/dyinglight2/mods/131?tab=posts) | via search extract |
| Doom Eternal | run / gravity / jump setting | 9.5 m/s / 20.3 m/s2 / 1.37 m | [cvar list](https://steamcommunity.com/sharedfiles/filedetails/?id=2214688600) | via search extract; another list says run 9 |
| Quake | run / gravity / jump; start / stop; air steering | 6.1 m/s / 15.2 m/s2 / 0.87 m (inch: 8.1 / 20.3 / 1.16); 0.14 / 0.54 s; stops at 0.57 m/s along the held direction | [Frame Advance](https://frameadvance.net/games/quake/) | computed from the code |
| Celeste | coyote; longer jump by holding; top of the jump; air steering | 0.1 s; up to 0.2 s; half gravity while held; 65% of ground | [Player.cs](https://github.com/NoelFB/Celeste/blob/master/Source/Player/Player.cs) | file |
| Celeste | speed lost to a wall | given back if the wall ends within 0.06 s | [Player.cs](https://github.com/NoelFB/Celeste/blob/master/Source/Player/Player.cs) | file |

**Not found:** Spider-Man's gravity, release boost and assist strength; Ghostrunner; how much speed Apex takes on a hard landing. The Steam, Nexus and fandom pages refused us, so their rows rest on search extracts. The developer's traversal talk (GDC 2019) is a video, not watched.

## What our numbers should be
Values are advice from the table, to be tuned on films. Lines marked *ours* have no source behind the exact figure.
- **Gravity 20: keep.** Apex and Doom Eternal are at 20.3. Same up and down, as in Titanfall 2 and Mirror's Edge.
- **Jump 1.4 m: keep.** Leaves at 7.5 m/s, 0.75 s in the air. A tap may give about 1.0 m (*ours*).
- **Walk 4: change to 3.** Mirror's Edge already calls 4 a run; a walk must look like one (*ours*).
- **Run 8: change to 6.5.** 8 is above the full sprint of Titanfall 2, Apex and Mirror's Edge, so sprint would add little feeling.
- **Sprint 12: change to 10.** Still the fastest here, and 1.5 times the run, the ratio in Titanfall 2 and Apex. A flat sprint jump then covers 7.5 m, not 9: **check the roof gaps first**; if they need 9 m, keep 12.
- **Run pace in 0.4 s: keep.** Mirror's Edge reaches its run in 0.4 s. **Sprint in 1.5 s: change to about 1.8 s** with a flattening curve (*ours*).
- **Air steering 6: keep, with a cap.** It is 30% of gravity, between Mirror's Edge (9%) and Titanfall 2 (78%, tightly capped). It may turn him, but never lift his speed above the larger of 6.5 and what he had; without that a 3 s fall adds 18 m/s.
- **Stopping: 25 m/s2** (*ours*). From sprint 0.4 s and 2 m: heavier than Titanfall 2's 0.18 s, a little quicker than Quake's 0.54 s.
- **Forgiveness:** coyote 0.15 s, jump buffer 0.15 s, roll press within the last 0.25 s; ledge reach about 2.2 m above the feet.

**Curve of acceleration.** Steep, then flat. Mirror's Edge has 56% of top speed at 0.4 s and 72% at 1 s. Ours: 3 at 0.15 s, 6.5 at 0.4 s, 8.8 at 1.0 s, 10 at 1.8 s. Store it as speed against time and read the push from the present speed, so a man landing at 8 goes on from 8. Speed above the sprint (rope, drop) bleeds off slowly and is never clipped.

**A fair landing.** Judge by the fall, never by speed along the ground; warn before it, let a timed press fix it, and spread the cost. Ours (*ours*, thresholds from the two games):
- Impact under 9 m/s (2 m): free. From 9 to 17.5 m/s (7.6 m): lose 0 to 30% of ground speed over 0.25 s.
- Above 17.5 m/s: lose 50% over 0.4 s with a stagger; a timed roll loses at most 10% over its 0.5 s. No dead stop: Mirror's Edge's 1.8 s suits rare falls, not a city of 100 m drops.

**A wall run and the incoming speed.** Turn it, do not project it: keep the horizontal speed and swing its direction along the wall over about 0.12 s. Projection is what took him from 26 to 12. Ours:
- Start at 4 m/s or more and up to 55° into the wall; squarer than that is a climb or a hit.
- Lose about 5% a second; push only up to sprint speed, never cap what he brought.
- Gravity from 30% to full over 1.0 s, end by 1.75 s. Kick: 5 out, 6 up, 2 where he steers, on top of his speed along the wall.

**The rope.** Full gravity: falling 20 m at 20 m/s2 gives 28 m/s, near the Spider-Man estimate. Cheat with the rope instead: shorten it near the ground, straighten the swing when he is not steering. On release keep the velocity whole; if it feels weak add at most 2 to 3 m/s along it (*ours*). Mirror's Edge's lighter gravity after release breaks our one-gravity rule: leave it out.
