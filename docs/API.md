# The API

Four interfaces, all carrying the same two things: a **command** going in and **events** coming out.

| Interface | Who uses it | Where it is |
|---|---|---|
| [The simulation](#1-the-simulation) | Anything in this repository: the page, the server, the tests, the agent | `src/sim/index.js` |
| [The server over HTTP](#2-the-server-over-http) | Health checks, a page asking what a server offers | `server/app.mjs` |
| [The server over a WebSocket](#3-the-server-over-a-websocket) | The page, the desktop app, an agent in a room | `src/net/protocol.js`, `server/rooms.mjs` |
| [MCP tools](#4-mcp-tools) | An AI agent | `mcp/server.mjs` |

`mise run up`, `npm test` and the rest run the project and are no API of the game: see [AGENTS.md](../AGENTS.md) and [HOSTING.md](HOSTING.md). The page's `window.__holdthat` is a debug hook for the browser checks ([CONTRIBUTING.md](../CONTRIBUTING.md)); its `sandbox` plays staged battles for the tools: `load(scene)` (an id of `SCENES` or a scene) straight into play, `recording()` (what was played in it, as a scene recording), and `scenes`, `scene`, `on` to read. A page link `#sandbox=<scene>&g=14` opens a scene with those tuning numbers.

**Changing any of this.** A new input is a new field on the command and a line in `sanitizeCommand`; nothing reaches the world another way. Anything that changes what crosses the WebSocket bumps `PROTOCOL` and gets a line in [MULTIPLAYER.md](MULTIPLAYER.md). A new event or tool gets its row here.

## The command

The one way anything touches the world, one a tick. A person's keys, an agent's tool call and a bot's brain all fill in this object. `sanitizeCommand` coerces every field before it is used, so a malformed command does nothing rather than throwing. It is defined by `emptyCommand` in `src/sim/world.js`.

| Field | Type | Meaning |
|---|---|---|
| `q` | `[x, y, z, w]` | Body orientation, a unit quaternion (camera frame: -Z forward, +Y head) |
| `aim` | `[x, y, z]` | Unit look direction, in the world |
| `move` | `[right, forward]`, each -1..1 | On a surface: crawl hand over hand. In the air: the trim jets |
| `grab` | boolean | Close the hand on the nearest point. A pilot's fresh press within `MG.reach` (3 m) of a free machine gun's seat takes the gun instead (`canMount`); letting go leaves a gun taken that way. In a room with no gravity, held with working arms it also takes a loose weapon within `LOOSE.reach` (2 m), and on a frozen body you hold it takes that body's weapons, one each `LOOSE.every` (0.5 s) (`loose.js`) |
| `fire` | boolean | Fire the weapon in hand. With a grenade in hand it throws one. On a machine gun it fires the gun, and nothing else in the command is done but `use` and a `push`, which leave the gun |
| `tuck` | boolean | Knees up in front of the chest. They take what lands inside a cone in front of it (`TUCK.cone`); frozen, they stop a shot there (not the M24's). A shot they stop still kicks the body, as every hit does (`SHOT`) |
| `charge` | 0..1 | How far the legs are coiled, for everyone else to see |
| `autoCatch` | boolean, default true | Catch any surface you arrive at |
| `trim` | boolean, default true | Let `move` fire the trim jets in the air |
| `line` | -1, 1, 2 or 0 | The ropes while held: left hand, right hand, both, none |
| `push` | `{ dir: [x, y, z], power: 0..1, kick? }` or null | **Edge.** Push off, on the tick it is released |
| `takeover` | boolean | **Edge.** Jump into a squadmate once your suit is out |
| `order` | `{ which: 0..4 or 'all', kind, star }` or null | **Edge.** Order a squad. `kind` is one of `follow`, `hold`, `gate`, `spread`, `lock`; `star` is an index or -1 |
| `slash` | boolean | **Edge.** Cut with the blade where you look |
| `throw` | boolean | **Edge.** Throw the blade, or the flag you carry |
| `swap` | boolean | **Edge.** Put the next weapon the loadout carries in your hand: `gun` or `m24`, `blade`, and `grenade` while any are left |
| `slot` | 1..4, or 0 | **Edge.** Put the weapon at this place in `SLOTS` in your hand: 1 gun, 2 blade, 3 M24, 4 grenades. One you do not carry, or have none left of, is refused with `deny` |
| `last` | boolean | **Edge.** Put the weapon you held before this one back in your hand; with none before it, the next one, as `swap` (`lastWeapon`) |
| `use` | boolean | **Edge.** Beside your own side's crate (`CRATE.reach`, 3 m, hands that work), in a room with no gravity and gates: everything you were issued, whole again, and no other arms (`crate.js` `reclaim`). With nothing missing, or anywhere else: take the free machine gun within `MG.reach`, and stay on it with no button held; on a gun, leave it. Anyone can, a bot too. On a map with guns and none in reach it is refused with `deny`; on any other map it does nothing (beside the crate with nothing missing, `deny` says so) |
| `stow` | boolean | **Edge.** Put the weapon away, or take it back out |
| `guard` | boolean | Held: the blade up in front of you, drawn if it is on your back. It stops shots, cuts and throws from inside a cone round your look, and while it is up you cannot cut, shoot or throw. On a fresh press, after it has been down 0.6 s, its first 0.2 s send a shot back along your look and stagger a cutter. A plain block knocks it down for 0.6 s. The whip goes through it. Numbers: `GUARD` in `constants.js` |
| `style` | 0..3 | The swing's style: 1 fast, 2 medium, 3 strong (`STYLE_NAMES`, `STYLES`); anything else leaves it. A swing keeps the style it started with |
| `arm` | string | **Edge.** In the range: a loadout id (`LOADOUTS`, `DEV_LOADOUTS`: `twin`, `blades`, `guns`, `standard`, `sniper`, `grenadier`, `all`) the suit is issued at once, whole. In a mixed battle (`arms: 'mixed'`) it does nothing and says nothing: the arms are dealt. Anywhere else, or an id that cannot be picked, is refused with `deny` |
| `sword` | number | **Edge.** The range only: every sword in the room is made this many metres long (`RANGE.sword`, held to 1-15; sets `world.sword`, which `swordOf` reads). 0 leaves it |
| `sbx` | array | **Edge.** A sandbox world only (`createWorld({ sandbox: true })`, which a room server never passes): up to 8 ops, each sanitized (`sanitizeSbx`): `giant {at, size, fury, face}`, `bot {at, side, level}`, `target {at, mover}` (the range), `weapon {kind, at}`, `remove {id or giant}`, `set {id or giant, frozen, calm, fury, level, weapon, at}`, `gravity {g}`, `rule {key, value}` (a tuning table path), `clear {keep}`, `endless`; `set` also takes `face`, `vel` (at most `SBX.speed`), `spin` (its turn, rad/s, at most `SPIN.max` an axis), `hand`, `puppet` (its brain off) `whole` (thawed whole first, with no spawn grace), `gun` (put on the world's machine gun of that number) and `cmd` (guard, grab, line, fire, slash, throw, at: a command for a puppet). Anywhere else it is refused with `deny` |

An **edge** field happens once. `setCommand` keeps an edge that no tick has consumed yet, so several commands arriving between two ticks cannot lose a push or a shot. The other fields are held state: they mean what they say for as long as they are sent.

## Events

The one way the world reports back. Every event is `{ type, t, ...fields }`, where `t` is the world's time in seconds. `drainEvents(w)` returns the ones since the last call. Ids are soldier ids unless a field says otherwise; `at` is a position `[x, y, z]`.

| Area | Type | Fields |
|---|---|---|
| Movement | `push` | `id, speed`, and one of `kick`, `block`, `off` (a body pushed off) |
| | `bump` | `id, speed`, and `caught` or `body`, or `blade` (true: the hilt of a blade stuck in him met something) |
| | `slip`, `swing`, `slam` | `id, speed` (a rope swing let go). A `slip` with `body, load` instead is a grip that had to hold more than a hand can (`HOLD.gripMax`, N m): the holder, the one held, the load; `release` follows |
| | `hold`, `release`, `breakaway` | `id, body` (`hold` also `live`) |
| | `link`, `unlink` | `id`, and `lead` or `all` |
| Gun | `shot` | `id, army, from, to, hit, part, absorbed, full`. `guarded`: a blade stopped it (`part` is null); `back`: it is a shot a guard sent back, and `id` is the guard. An M24's shot also has `weapon: 'm24'` and `through`: the ids of the suits frozen whole that it passed, nearest first. A machine gun's has `weapon: 'mg'`, and is a flash shot in every other way |
| Machine gun | `mount` | `id, gun` (its place in `w.guns`). His ropes are let go and his guard lowered |
| | `dismount` | `id, gun, why`: `let go` (`use` again, or Grab released on a gun taken by Grab), `push`, `out` (frozen whole or in the arms) or `left` (his pilot disconnected) |
| | `jam` | `gun, id`: its heat reached 1, and it will not fire for `MG.jam` (2 s) |
| | `resupply` | `id, gun, n`: mounting refilled his grenades by `n`; not again for `MG.crate` (20 s) |
| | `absorb`, `crack`, `freeze` | `id, part, at` (`crack` and `freeze` also `by`; `freeze` also `full`) |
| | `out` | `id, by, full` |
| | `thaw` | `id, part` |
| Blade | `slash` | `id, hit, ropes, claw, whip, aim`. `hit` is whom it reached on the tick of the press, -1 for nobody: the blade then goes on sweeping for `BLADE.sweep` ticks, and an enemy who comes into it is a `cut` (or a `glance`, `guard` or `clash`) of its own, with no second `slash`. With the swing also `arc: true, sweep, ticks, angle, style, chain` |
| | `cut` | `id, by, part, froze, claw, whip, at`. With the swing also `speed` and `angle` (degrees between the blade's motion against the body and its edge; 0 is edge on); `whip` is the strong band. With gravity the bite is `speed` times how squarely the edge leads: from `STRIKE.limb` it freezes the legs it lands on (a bite elsewhere is a `glance` and a `stagger`), and `whip` (the whole suit, through a guard) takes a bite of `STRIKE.decide` with the cutter coming in at `STRIKE.fly` or more. Weightless, a cut (instant or swing) that is no whip or claw freezes a part only with the cutter closing at `ARC.fly` (2 m/s) or more; slower (standing, or holding the foe) it is a `glance` and a `stagger` |
| | `glance` | `id, by, speed, angle, at` (`speed` and `angle` only from the swing). A swing too slow to bite: a shove. Weightless also a cut closing under `ARC.fly`. With gravity also a bite under `STRIKE.limb`, or one short of deciding that lands above the legs (then a `stagger` follows) |
| | `stagger` | `id, by, t`. A strong swing broke a plain guard, or (with gravity) a bite short of deciding landed above the legs of a suit not already reeling, or (weightless) a cut closing under `ARC.fly` met a suit not already reeling (`t` is `ARC.stagger`, 0.3 s): it cannot cut for `t` seconds |
| | `throw` | `id, b` (the blade's id) |
| | `bladehit` | `b, id, by, part, froze, stuck, at`. `stuck`: it stayed in the suit |
| | `catch` | `id, b, by, keep, at`. Free hands stopped a throw; `keep`: the catcher had no blade and has this one now |
| | `guard` | `id, by, kind, keen, at`. A blade held up stopped something: `kind` is `shot`, `cut` or `blade` (a throw); `keen`: in the guard's first moment, so the shot went back or the cutter is staggered |
| | `clash` | `a, b, at`. Two cuts met on the same tick: nobody froze, both were shoved apart. With the swing also `won`: whose blade went on, or -1 |
| | `stick` | `b, at, dir`; `giant` when it went into a giant: it stays in it, moving with it and after it dies, and nobody can take it |
| Grenade | `grenade` | `id, g`: soldier `id` threw grenade `g` |
| | `bounce` | `g, at`: it came back off the room or a star at `GRENADE.thud` (2 m/s) or more into the surface |
| | `burst` | `g, by, at, r, hit`: it burst, on its fuse or on touching a suit. `by` is the thrower, `r` the reach in metres, `hit` the ids of the suits reached |
| Range | `targetBack` | `id` (a target suit) or `giant`: it stands again, whole, where it stood (`RANGE.back`, `RANGE.giantBack` s) |
| Sandbox | `sbx` | `op, ok, ...`: what one sandbox op did (the thing it made or changed). `sandboxReset(world)` puts back the tables `rule` ops changed |
| Arms | `arm` | `id, arms, hand`: the suit was issued a loadout by the `arm` command |
| | `arms` | `id, pilot, arms, hand`: a mixed battle: a suit that came back was dealt this loadout. `pilot` is -1 for a bot's |
| | `sword` | `id, len`: every sword in the range is now `len` metres |
| | `pickup` | `id, at`, and `b` (a loose blade) or `from` (a frozen body's own), or both with `stuck` (one that was in the body). With no gravity, a weapon taken out of the air with Grab: `id, weapon, l, at` (`l` the loose weapon's id) |
| | `loot` | `id, from, weapon, at`: Grab took a weapon off the frozen body `from` that `id` holds |
| | `rearm` | `id, loadout, hand`: the command's `use` beside his own crate gave him back what he was issued |
| | `draw`, `stow` | `id` (`draw` also `weapon`) |
| Ropes | `line` | `id, side, at, body` |
| | `lineoff` | `id, side` |
| | `linemiss` | `id, side` (a room with gravity: a rope that caught nothing) |
| | `ropebreak` | `id, side, g`: a rope that broke in a turn of `g` m/s² |
| Gravity | `impact` | `id, speed, tier, rolled, at`; `tier` is `none`, `stagger`, `legs` or `full` |
| | `roll` | `id, kind, speed`; `kind` is `land` (with the `speed` of the landing), `ground`, `air` or `dash` (the air sidestep bought with `GRAV.dashGas` while the roll waits) |
| | `giantHit` | `giant, by, weak, at`: a blade that met its head, torso or legs (once a swing; the swing goes on and can still reach the nape); `thrown` when it was a thrown blade, which stays in it (`stick` with `giant`). A slow blade on the weak spot is `glance` with `id` -1 and `giant` |
| | `giantDown`, `giantUp` | `giant`; `giantDown` also `by, speed, own, tick, at, fall` (the axis it lies along), `size` (0, 1, 2: 8, 15, 25 m) |
| | `giantSee` | `giant, id`: it has noticed soldier `id` (once in 20 s for each; in an `ambush` world also once for each ringed giant when the world is made) |
| | `giantRage` | `giant, by, cause, rage`: a giant near one cut down turns on `by` (the cutter); `rage` is its added fury, fading over `GIANT.rage.fade` seconds; calm giants only turn |
| | `giantStep`, `giantStomp` | `giant, size, at` (the foot); `giantStomp` also `phase`: `up` as the foot lifts (no `at`), `down` as it lands |
| | `giantSwipe`, `giantReach` | `giant, arm, id`: a swipe, or a grab, starts at soldier `id`. `arm`: 0 left, 1 right. A blind giant's swipe at nothing has `id` -1 and `blind` |
| | `giantSwat` | `giant, id, speed, at`: a hand or a stomp met soldier `id`, an impact at `speed` |
| | `giantGrab`, `giantCrush` | `giant, id` (`giantGrab` also `arm, size`; `giantCrush` also `at`): caught; held too long and Down |
| | `giantFree` | `giant, id, how, by`: let go of `id`, `how` `cut` (the pilot's sword), `arm`, `nape` (dropped) or `crush` |
| | `giantSniff` | `giant, size, phase`: `down` as it puts its nose to the ground (`at`; `trail`: it found a scent trail and follows it), `snap` as its head snaps toward soldier `id` (-1: nobody near; `dir` [x, z]) |
| | `giantStare`, `giantLaugh` | `giant, size, at`: it stands staring at nothing (`giantStare`, `T` s; `turn`: its head turns slowly right round), or laughs. Mad giants only, when they hunt nobody |
| | `treeFall`, `treeLand` | `star, dir` ([x, z], the way it falls), `at` (its foot); `treeFall` also `by` (the giant), `h` (m tall), `len` (m it will lie), `T` (s it falls for), `size`; `treeLand` also `th`, `hits` (the ids it landed on). The star is a stump while it falls and a `log` after |
| | `treeHit` | `star, id, speed, at`: a falling trunk landed on soldier `id`, an impact at the log's `speed` there |
| | `giantKnee` | `giant, by, side, speed, at`: a blade at `GRAV.giantCut` or faster through a knee (`side` 0 left, 1 right) lamed it: it limps, slower with both |
| | `giantKneel`, `giantRise` | `giant, size`; `giantKneel` also `by, T, at`: both knees lamed, it drops to its knees for `T` s (no walking, leaping, climbing or stomping), then rises and limps |
| | `giantBlind` | `giant, by, eye, blind, at`: a thrown blade, or a swing's point at speed, put out `eye` (0 left, 1 right); on that side it sees half as far. `blind`: both are out, it sees nobody, turns to blows it hears and flails |
| | `giantScream` | `giant, size, why`: a mad giant screams: `see`, `hit`, `arm`, `nape`, `knee`, `eye` |
| | `giantArm` | `giant, arm, by, speed, at`: an arm cut at speed (or the fist a held pilot swung in), useless for `GIANT.armOff` s. A slow cut on it is `glance` with `giant` and `arm` |
| | `whip` | `id, speed` |
| | `ropecut` | `id, by, at` |
| | `snag` | `b, id, at` |
| Gates and orders | `corner` | `side, i, on, loud, at` |
| | `armed` | `side, armed` |
| | `order` | `pilot, side, which, kind` |
| | `deny` | `pilot, why` |
| Arena | `respawn` | `id, pilot` |
| | `flag` | `side, what, by`; `what` is `taken`, `dropped`, `thrown`, `captured`, `returned` or `reset` |
| | `flagbump` | `side, speed` |
| | `wave` | `n, phase` (`start` with `count`, or `clear`) |
| | `vent`, `shatter`, `revive` | `id`, and where or by whom |
| | `orbdark` | `id` (training: a target ball goes dark again) |
| Seats | `seat` | `pilot, connected, soldier` |
| | `takeover` | `pilot, from, to` |
| Battle | `end` | `winner, how, by, time`. `winner` is a side, or -1 for a draw (both sides frozen out in the same check is a `freeze` draw) |
| | `log` | `text, cls, side, pilot`. A line for the HUD; `side` and `pilot` say who may see it |

**Scenes** (`src/sim/scenes.js`, from `src/sim/index.js`): a scene is `{ id, title, group, world, ops }`, a sandbox world's config and its `sbx` ops by tick. `playScene(scene, log, { tick, seed })` builds it and replays a command log (`{ t, p, c }` entries); `restartScene(scene)` is a fresh start; `undoScene(scene, log)` replays without the last `sbx` command, your own commands kept (the page logs them for two minutes of a scene; past that undo keeps the panel's changes only). A spawn op's `at` beyond a wall is put inside the room (`SBX.clear`); a `set` op's `at` is not; `recordScene` / `replayScene` keep and check `{ kind: 'hold-that-scene', v: 2, scene, world, seed, log, ticks, hashes }`: the seed, the config and the log, and nothing else.

## 1. The simulation

Imported from `src/sim/index.js` and nowhere behind it. 60 Hz, seeded, deterministic: a world replays bit for bit from its seed and its commands.

| Function | What it does |
|---|---|
| `createWorld({ battle, diff, pilots, seats, seed, team, map, arms, lines, swing, gravity, giants, ambush, star, botRespawn, grenades, guns })` | A new world. Every option has a default |
| `setCommand(w, pilotId, cmd)` | Queue a pilot's command for the next tick |
| `step(w)` | Advance one tick (1/60 s) |
| `drainEvents(w)` | Take the events since the last call |
| `addPilot(w, side)`, `setPilotConnected(w, pilotId, on)` | A seat joins; a seat drops or comes back: to its own soldier if free, else another free one, never one another pilot flies; with none, it stays disconnected (`connected` false) |
| `outcome(w, side)` | `win`, `loss`, `draw`, or null while the battle runs |
| `stateHash(w)` | A fingerprint of the physical state, to prove two runs match |
| `bladePose(s, len, tick?, out?)` | `{ grip, tip }` of a swinging blade, or null. `len` is the blade's length, `swordOf(world)`, required. It reads the soldier only: no `bind`, and it works on a mirror |
| `bladePoseAt(s, len, th, out?)` | The same at an angle of the arc (radians from where it started, as `arc.th`; below 0 while a swing under gravity draws back) instead of a tick: what a renderer drawing between two ticks, or the planned path, asks |
| `arcAngle(arc, e)` | The arc's angle `e` ticks after the press (a fraction is fine): an even sweep in a room without gravity; under gravity the draw-back, then the eased sweep, fastest as it crosses the look |
| `arcTicks(arc)` | How many ticks a swing is in the air: its wind-up (gravity only, none when chained) and its sweep |
| `probe`, `pushSource`, `pickAnchor`, `takeoverCandidates`, `canTakeover` | Questions a HUD asks: what is under the crosshair, what a push would push off, what a rope would catch |
| `BOT_FOREST` | The forest bots' numbers (`src/sim/forestbot.js`): one number, or three, one for each bot level. The tuning panel writes into it |
| `w.botTune` | `{ 0: {...}, 1: {...} }`: numbers from `BOT_FOREST` that one side's bots use instead of the shared ones. A number stands for every level; an array gives one per level. It goes into `stateHash` only when set. Not sent over the wire |
| `tuneOf(s, w?)` | The table a forest bot reads: `BOT_FOREST`, or `BOT_FOREST` with its side's `w.botTune` on top |
| `firearmOf(w, s)`, `grenadesOf(w, s)` | The firearm the soldier's loadout carries (`'gun'`, `'m24'` or null), and how many grenades it issues a suit. With no soldier: the world's loadout, and in a mixed battle the most grenades any suit is issued |
| `isMixed(w)`, `armsOf(w, s)`, `loadoutOf(w, s)`, `carries(w, weapon, s)` | Whether this is a mixed battle; the id of the loadout this soldier fights with (`s.arms` there, the world's anywhere else); its `LOADOUTS` entry; whether it carries a weapon |
| `MIXED`, `dealOf(w, s)` | A mixed battle's table: `deal` (the five loadouts a suit can be dealt), `pick` (the order they are numbered in on the wire), `place` (what the title's recorded battles issue instead, by a suit's place in its squad). `unpicked` and `swapFor` are no rule any more. `dealOf` is what a suit is issued next: one of `deal` by the world's dice, never the one it had |
| `SLOTS`, `lastWeapon(s)` | The weapons by number (`gun`, `blade`, `m24`, `grenade`), which the command's `slot` counts from 1; the weapon `last` would draw |
| `endlessLines(w)` | Whether a rope fired uses none up (`lines: 'endless'`) |
| `HULL`, `hullLayout()` | The Hull's data and its layout `{ stars, pieces }`: octahedra `[x, y, z, half-diagonal]` and the ship's boxes `[x, y, z, size x, size y, size z, part]`. Both end up in `w.stars`; a piece has `part`, and the parts in `HULL.deck` are handholds no army holds (`minor`) |
| `MG`, `w.guns`, `s.mount` | The machine gun's numbers (`constants.js`). `w.guns` exists only on a map that places guns (`HULL.guns`: one, on the bridge), each `{ id, pos, up, aim, seat, muzzle, by, heat, jam, cd }`; `s.mount` is the gun a soldier is on, or null. `gun.aim` is the way it points, a unit vector: all the way round and straight up, and down to `MG.low` (45 degrees below its deck); the seat goes round the mount behind it. `MG.bot` is how a bot uses one: how near it goes for a free gun, its burst, when it lets the gun cool, when it gets off, and `stint`, the seconds (40) after which it leaves the gun whoever is in its sights |
| `aimGun(gun, aim)` | Turn a gun to an aim of any length, held to `MG.low`, and move its seat; returns `gun.aim`. It reads no world, so a mirror turns its guns with it from a snapshot |
| `TUCK` | The tuck's numbers (`constants.js`): `cone` and `lift`, the cone in front of the chest that tucked legs cover (about 28 degrees round a line pointing a little up) |
| `SHOT` | The kick of a shot (`constants.js`): every shot that lands on a body, a guard or a frozen suit pushes it along the shot, `kick` (3 m/s) for the flash gun, `mg` (2.2) a machine-gun bullet, less the faster he already goes along it (none at `MG.top`, 40 m/s), so half a second throws him off at about 13 m/s, `m24` (6); `spin` and `mgSpin` how much a hit off his middle turns him, so a burst sends him tumbling. One holding a surface is not moved, one carrying something less, and a pair in a grip moves as one |
| `ARMS`, `SPIN.frozen` | With no gravity, frozen arms are no Out: every weapon leaves the hands and the arms thaw `ARMS.thaw` (4 s) later, still empty. Under gravity they are still an Out. A suit frozen whole turns at most `SPIN.frozen` (0.4 rad/s), slow enough to catch |
| `CRATE`, `hasCrates(w)`, `crateAt(w, side)`, `atCrate(w, s)`, `isBare(s)`, `issuedTo(w, s)`, `missing(w, s)`, `canReclaim(w, s)` | The weapons crate (`crate.js`): one at each side's gate wall in every room with no gravity and gates. Whether a world has them; where a side's is; whether a suit is in reach of his own; whether he carries nothing; the loadout he was issued; whether something of it is gone; whether his hands can take from his crate here and now |
| `LOOSE`, `looseNear(s, range, w)`, `lootNear(s, range, w)`, `lootable(o)`, `canPick(s)` | Loose weapons (`loose.js`): what frozen arms knock out of the hands floats free for `LOOSE.life` (60 s) past the suit's return, at most `LOOSE.max` (24) at once. The nearest one a suit would take; the nearest frozen body carrying one; whether a body can be looted; whether these hands can take one |
| `BARE`, `kitOf(s)`, `setKit(s, list)` | A suit's weapons once he has lost or picked up one: `s.arms` is `BARE` and `s.kit` lists what he has, in `SLOTS` order. A crate or a respawn issues a loadout again |
| `BOT_RESPAWN`, `cleanBotRespawn(x)` | How long a frozen bot stays out (below); a valid number, or null |
| `gunInReach(w, s)`, `canMount(s)` | The free gun within reach, or null; whether his hands can take one (arms that work, nothing held; frozen legs do not matter). Anyone mounts with `use`; only a pilot with Grab |
| `m24Spread(w, s)`, `braced(s)` | The degrees an M24 spreads in this soldier's hands, and whether they are braced (holding a surface or a body, or on frozen legs): braced, it has none unless just kicked |
| `M24`, `GRENADE` | The two weapons' numbers (`constants.js`). An M24 fires every 1.5 s, goes through suits frozen whole and locks the first live suit whole wherever it lands; a grenade bursts after 2 s or on a suit, and on every side locks a suit within 1.6 m and freezes the part facing it out to 4 m |
| `giantTop(g)` | The highest a giant's hand reaches, a leap included. A pilot above it can only be shaken or felled out of the tree |

`createWorld` options:

| Option | Values | Default |
|---|---|---|
| `battle` | `0`, `1`, `2` (the drills), `'train'`, `'versus'`, `'duel'`, `'tdm'`, `'ctf'`, `'survival'` | `0` |
| `diff` | `0`, `1`, `2` | `1` |
| `map` | `'sphere'`, `'deep'`, `'steel'`, `'hull'` (The Hull: a round room 180 m gate to gate, over the top of a ship) | `'sphere'` |
| `arms` | `'standard'` (gun and blade), `'guns'`, `'blades'`, `'sniper'` (M24 and blade), `'grenadier'` (gun, blade and two grenades), `'all'` (gun, blade, M24 and two grenades), `'mixed'` (every suit is dealt one of the first five each time it is issued; not in the range or a sandbox world) | `'standard'` |
| `lines` | `true`, `false` (no ropes) or `'endless'`: a rope fired uses none up, so a soldier in flight is never out of them | `true` |
| `swing` | boolean, an experiment: a cut is a blade swept through an arc over time | `false` |
| `gravity` | m/s² downward along -Y on every free body, `0` to `GRAV.most`. Under it a held rope pulls (it burns the tank, `s.gas`), a press of `tuck` is a roll, a hard landing freezes, and the move keys walk on the ground (`GRAV`) | the room's: `0` in every room but the dev rooms `forest`, `wilds` and `deepwood` |
| `giants` | `false`: a gravity room's duel or team fight with no giants (`w.giants` is `[]`); the hunt ignores it | `true` |
| `ambush` | boolean. In an arena mode with giants they start in a ring 60 m round the pilots (further where the room blocks it), already hunting, and hunt at any distance all battle; a pilot comes back at the start place furthest from them | `false` |
| `star` | boolean. Single player's title only (a room server never passes it, and a world with a pilot ignores it): or `{ side, arms }`: one bot of side 0 fights by the `STAR` table in `constants.js`. It carries the rifle, the gun, the blade and three grenades (`STAR_LOADOUTS.star`, which nothing else can be issued) and is a sniper first: it goes from perch to perch (the face of a star that looks at the enemy, 25 m or more from the nearest of them and never by their gate), fires the rifle once or twice from each and in flight, and launches on when it is fired at; the gun is for an enemy inside 10 m, the blade for one inside its reach, a grenade for two bunched, and now and then it launches straight past an enemy to cut it. It ropes with any weapon in hand, aims sharper and is missed 1.5 times as widely; in that world grenadier bots throw their grenades. It works in a drill as in an arena. `SHOWREEL.clips` (`src/sim/showreel-data.js`) is the title's recording, seven clips, the opener first and then best first; the title plays three of them (`REEL_PLAY` in `src/client/reel.js`, each named by seed and battle), about 55 s once through, round again until `REEL_SECONDS` (180) have passed. Each is `{ config, seed, star, from, to, hash, score, by, shows, opens, door, heap, moments }`, a battle, the star's id, the ticks shown, the hash at `to`, its kills by weapon, what it shows (`m24`, `gun`, `pass`: a cut in flight, `grenade`, `swing`, `air`: a rifle kill in flight), whether it can open the reel, its kills at the enemy's door and its victims in a heap, and its moments by tick: `kill` with `weapon`, `range` (m), `flying`, `at` (the victim), and `fresh` or `home` when it was at the door; `perch` with `perch: true` when the star lands; `hit`, `cut`, `launch`, `swing`, `grenade`, `burst`, `near` (an enemy's shot within 3 m of it), `struck`, `down`, `up`. `config`, `seed`, `star` and `moments` at the top are the first clip's. `reelRun`, `reelClips`, `reelScore`, `reelStars` read and cut such battles, and `node tools/showreel-scout.mjs --seeds 150 --battle tdm,ctf,0@8/16 --map sphere --write` picks the clips again when a rule change breaks their test | `false` |
| `botRespawn` | seconds, 1 to 120: how long a frozen bot's suit stays in the room, something to hold or loot, before it thaws at its gate. Duel, Team Deathmatch and Capture the Flag in a room with no gravity only; a pilot always comes back after the mode's own respawn | Team Deathmatch and Capture the Flag 20 (`BOT_RESPAWN.out`); a duel the mode's 3 s |
| `guns` | a sandbox world only: up to 4 machine guns of its own, `[{ pos: [x, y, z], up: [x, y, z] }]`, in any room but the Hull, which has its own | none |
| `grenades` | `true`: every suit, bots too, carries grenades on top of its loadout (the grenadier's count), and bots throw them | off |
| `team` | `[n, n]`, either one null for Auto: soldiers a side in an arena | the mode's size |
| `pilots` or `seats` | a count, or a side for each seat (`[0, 1]`) | one pilot on side 0 |
| `seed` | a number | the battle's own |

## 2. The server over HTTP

| Request | Answer |
|---|---|
| `GET /` and static files | The built game from `dist/` |
| `GET /healthz` | `200 ok` |
| `GET /api/info` | `{ name, version, protocol, multiplayer, diagnostics, inbox, rooms, clients }`. `inbox`: the server takes players' reports. `rooms` and `clients` are counts, present when multiplayer is on |
| `GET /status`, `GET /api/status` | The host's status page and its JSON. Only with `STATUS_TOKEN` set, and only with `?token=`, its cookie, or `Authorization: Bearer`; otherwise 404 |
| `POST /api/report`, `GET /api/report/<id>` | A player's report from inside a battle (the watch, or Tell us in the pause: words or a voice note, a picture, the battle around it), and what became of it. Only with `INBOX_DIR` set; five a ten minutes from one address (429), 200 MB in all (507) |
| `POST /log` | The page's diagnostics log. Only with `DIAGNOSTICS=1` |
| `GET /logs?n=300`, `GET /logs/stream` | The last lines of that log, or a live stream of it. Only with `DIAGNOSTICS=1`; with `LOGS_TOKEN` set they need `?token=` or `Authorization: Bearer` |

The server is configured by environment variables only: `server/serve.mjs`, and "Server settings" in CONTRIBUTING.md.

## 3. The server over a WebSocket

`ws://<host>/ws`, JSON messages, each with a type in `t`. The server steps the world at 60 Hz and sends a snapshot at 20 Hz; a client builds a mirror world from the config it is given and copies snapshots into it. `PROTOCOL` in `src/net/protocol.js` is the version, 25 today, and a client that reads a different one in `welcome` should stop. [MULTIPLAYER.md](MULTIPLAYER.md) has the behaviour: lobbies, drops, watching, what is predicted.

To take back a seat after a dropped connection, connect to `/ws?token=<the token from welcome>`.

**Client to server**

| Message | Fields | Notes |
|---|---|---|
| `hello` | `name` | Sent after `welcome`. Names are cleaned and cut to 20 characters |
| `list` | | Asks for the public rooms |
| `create` | `battle, diff, map, arms, lines, swing, team, botRespawn, grenades, public` | Makes a room and joins it. All optional; `public` defaults to true. `map` is a key of `MAPS`, `arms` of `LOADOUTS` (`mixed` and `all` included), `lines` true, false or `'endless'`, `botRespawn` and `grenades` as `createWorld` takes them; anything else is the default |
| `join` | `code` | The room's four-letter code. Works on a battle in progress |
| `watch` | `code` | In the room with no seat |
| `side` | `side` (0 or 1) | In the lobby of a two-sided battle |
| `config` | `battle, diff` | Host only, in the lobby. A battle the room's players do not fit (a drill over the side limit, a duel with more than two) is refused |
| `start` | | Host only |
| `cmd` | `c` (a command, above) | While the battle is live. A seat that sends nothing for 750 ms stops moving |
| `leave` | | |
| `ping` | `t0` | Echoed back in `pong` |

**Server to client**

| Message | Fields |
|---|---|
| `welcome` | `id, token, v` (the protocol), `server` (its version) |
| `rooms` | `list` of `{ code, battle, diff, state, players, watchers, host }` |
| `room` | `code, state` (`lobby`, `live`, `over`), `config, host, watchers, players` (each `{ id, name, side, connected, pilot }`) |
| `start` | `config` (what `createWorld` needs for the mirror), `pilot, side, snap`; `watch: true` for a watcher, `late: true` when the battle was already running |
| `snap` | A snapshot, and `ev`: the events since the last one |
| `end` | `result, outcome, stats` |
| `error` | `msg`, for a person to read |
| `gone` | `msg`: the room you were watching closed, or your seat was taken by the same player (same token) joining from another connection |
| `left` | The answer to `leave` |
| `pong` | `t0` |

A snapshot is `{ tick, time, s, pilots, gates, orders, mop, blades, arena, result, called, lines?, arcs?, grenades?, gren?, arms?, guns?, loose?, kit?, was? }`. `s` is every soldier as 15 numbers: position, velocity, orientation, a flags word, spin, and the body it holds. `encodeSnapshot` and `applySnapshot` in `src/net/protocol.js` are the definition of every field. `arcs`, while a blade is in the air, is one row a swing: `[soldierId, t0, ax, ay, az, dx, dy, dz, style]`, and in a room with gravity three more, `wind` (its wind-up ticks, 0 when chained; the magnet may stretch or shorten it), `lift` (radians the chop is turned up in its plane) and `peakAt` (the share of the sweep before its fastest point, 0.5 unless the magnet moved it). `grenades`, while any is in the air, is one row a grenade: `[id, x, y, z, vx, vy, vz, fuse, thrower]`; `gren`, in a battle whose loadout issues grenades, is how many each soldier has left, in soldier order (sent too when anyone has picked grenades up). `arms`, in a mixed battle and whenever a suit carries his own (nothing after frozen arms, or what he took at his crate), is each soldier's loadout as its place in `ARMS_WIRE` (`MIXED.pick` first), -1 the battle's. `loose`, while any weapon floats free, is one row a weapon: `[id, kind as its place in SLOTS, x, y, z, vx, vy, vz, how many]`. `kit`, while anyone has picked a weapon up or had one taken, is each soldier's weapons as bits of `SLOTS` (1 gun, 2 blade, 4 M24, 8 grenades; 0 his loadout as issued). Bit 30 of a soldier's flags is an empty hand. `guns`, on a map with guns, is one row a gun: `[by, heat, jam, ax, ay, az]`: its gunner's id or -1, its heat, the seconds of jam left, and the way it points (a unit vector), which `applySnapshot` gives to `aimGun`.

**Limits.** A message is at most 16 KB. Each connection may send 120 messages a second, with a burst of 240; the rest are dropped unanswered. A connection may make one room every 2 seconds. Eight people a side (one in a duel) and sixteen watchers a room.

## 4. MCP tools

`node mcp/server.mjs` speaks MCP on stdio, or Streamable HTTP on `127.0.0.1:8791/mcp` with `--http 8791`. An agent gets a pilot's view and a pilot's controls, never the whole world. Each tool fills in the same command a person's keys do. [MCP.md](MCP.md) explains how to play with them. Over HTTP it answers only a request whose `Host` names it (`MCP_ALLOWED_HOSTS` adds names), holds at most 64 sessions (past that, 503), and closes a session idle for 30 minutes, its seat with it.

| Group | Tools |
|---|---|
| A seat | `battle_start` (a battle of its own, where time moves only when it acts), `server_join`, `server_start`, `leave` |
| Seeing | `observe`, `tactical_map`, `wait` |
| Looking | `look`, `look_at`, `set_down` |
| Moving | `push`, `crawl`, `hold`, `auto_catch`, `tuck`, `line`, `stow` |
| Fighting | `fire`, `slash`, `guard`, `throw_blade`, `swap_weapon`, `weapon_slot` (the command's `slot`), `last_weapon` (`last`), `use` (`use`: your weapons back at your crate, the machine gun), `pick_arms` (has no effect, and says so: a mixed battle deals the arms, any other has one loadout) |
| Commanding | `order`, `takeover` |
