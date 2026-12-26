# One movement system, and a place to play all of it

Agreed with the owner in chat, 2026-12-26 ("yes. and create a new place with everything so i could play it myself"). Lines marked (call) are the orchestrator's own, not his words.

## Why

He played the City and is not happy with how it moves. The game has one movement engine but three ropes, two edge rules and a set of City-only switches, so every room feels like a different game and each fix makes another version. He wants one version. Professionals do it so: Source has one shared movement class, Unreal one component with modes; a room changes numbers, not code.

## What he agreed to

| | Space (no gravity) | City and giants (gravity) |
|---|---|---|
| Rope | pulls you in, as now | you swing at a held length; W pulls in, S lets out |
| Jump and kick | as now | the strength of space, then gravity acts |
| Touching a wall fast | fold and kick, as now | run along it or kick off it, no sticking |
| Landing fast | as now | roll and keep your speed |
| Climbing | as now | only while Grab is held |

Also from the message before it, which he said yes to: ropes chain (let go, throw the next, keep the speed); the rope shortens by itself only enough to keep him off the street; a test moment waits for his click before the world runs (today he falls to the street before he has clicked). The giants move on to the same system and the old versions are deleted.

## The new place

One room with everything, for him to play alone, with no instructions to read (he said earlier that instructions confuse him).
- (call) A new room in DEV_MAPS, "The Playground", its own moment in the test room, first in the list, ropes without end, all weapons, nobody else in it. Fall anywhere and you can carry on: no dead ends, no death.
- (call) Laid out as a loop, each part leading into the next: a street between towers to swing down; a long wall to run along; a narrow alley to kick up between walls; ledges and a roof edge to climb; a high drop on to a street to roll out of; a run back to the start.
- (call) The same place without gravity too, as a second moment: same code, one number changed. It is the honest test that there is one system.

## How (approaches)

| Way | Trade | |
|---|---|---|
| One set of functions, a table of numbers a room | the giants' rope changes, their bots learn again, pinned recordings are taken again | picked by him |
| Leave the giants alone | nothing breaks there, two versions stay | refused by him |
| A new movement module beside the old | quick to show, a third version | what he complained about |

The functions, worked out from a reading of the code that nobody has tested: one reel (today pull in line.js:111, ropePull and ropeReel in gravity.js:37 and :64), one held length with its bends, one meetSurface (impact, roll, fold, catch, bounce, run), one pushExit, one moveOnSurface with the edge rule (today crawlCarry in world.js:411 and climbWay in the page's surfaceview.js:107), one trimFlight, one table of numbers a room in place of reelRope, wallMoves, ROPE_IN, WALK_IN and CLIMB_IN. Lines were at features 0c9239bd.

## Order

1. Merge the code with no change in what happens: every pinned hash, the showreel and the replays hold. The switches become rows of the table.
2. The Playground, and in it and the City the new rules: swing, wall run, chain, full-strength jump and kick, the wait for his click. Film every move, look, then give him one link. He plays; his word decides the numbers.
3. After his yes: the giants on the same rules, forestbot.js retuned (tools/bot-duel.mjs, tools/bot-report.mjs before and after), the pins of the forest taken again, the old versions deleted.

## Must hold

- Space arithmetic stays the same bit for bit: his favourite mode is the duel, and the showreel and many pinned hashes depend on it.
- The view never turns by itself: he gets dizzy. No instruction text, no menus of options.
- src/sim stays free of the DOM and of Math.random; a command is the only way in. A new command field, event or option goes in the wiki's API page when features goes to main.
- Not in this work: online play in the City (rooms on a server refuse it today), phone tuning beyond "it plays".

## What would make it a failure

A City or Playground that needs a switch of its own to feel right; hitting the building he is swinging from; stopping dead between two moves.
