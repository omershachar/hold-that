# Multiplayer

Server-authoritative rooms over one WebSocket (`/ws`), JSON messages. The protocol is `src/net/protocol.js`, the server side `server/rooms.mjs`. Every message, its fields and the limits are in [API.md](API.md).

```
 client ──cmd{q, aim, move, buttons, edges}──► room: step(world) at 60 Hz, sanitizeCommand() on every command
        ◄──snap{tick, soldiers[15 numbers each], seats, gates, orders, blades, arena, lines?, arcs?, grenades?, gren?, arms?, guns?, loose?, kit?, was?, events}── 20 Hz, permessage-deflate
 client: a mirror world (same config and seed, so the same stars and soldier ids), each soldier
         dead-reckoned from its last snapshot; corrections ease in. A push and your own ropes are predicted locally.
```

## What exists

| Mode | What it is |
|---|---|
| Versus | Two human-commanded armies, a mirrored star field, the gate rule for both sides |
| Co-op | Up to eight players leading squads of one army against a drill's AI |
| Duel | One seat a side |
| Team Deathmatch, Capture the Flag | Arena teams grow to fit the room; bots fill the rest |
| Dead Orbit | Survivors against the Drift; newcomers join the survivors, Switch side joins the Drift |

- **What is replicated.** Every soldier as 15 numbers (position, velocity, orientation, flags, spin, the body it carries), the thrown blades, the grenades in the air, and the arena's state (score, flags, wave, respawn and thaw timers). The Drift is a fixed pool of 48 soldiers that waves wake and shattering puts back to sleep, so a mirror built from the config has the same soldier ids as the server. Clients turn tumbling frozen suits between snapshots at the spin they were sent with.
- **Lobby.** Create a room (public, listed), join by its four-letter code, or watch (below). The host starts the battle. Players can join a battle in progress and take a free squad.
- **Drops.** A dropped player's soldier goes back to the AI. The same browser tab (its seat token is per tab) gets the seat back on reconnect: its own soldier if nobody took it, else another free one; never one another player flies. With none free it is told so and stays out.
- **Safety.** Every command is sanitized before it touches the world; messages are size-limited and rate-limited per connection; the server caps rooms and clients; `ALLOWED_ORIGINS` can restrict which pages may connect; log lines meant for one side or one player only go to them.
- **Dead connections.** The server pings every connection every 30 s and cuts one that has not answered the last ping, so a dropped player's seat and an abandoned lobby are freed without waiting on the operating system. A rejoin by token while the old connection is still open moves the seat, and the host with it, to the new one, and the old one gets `gone`. A late joiner refused a seat (nobody left on that side) is not left in the room.

## Watching

`watch {code}` puts a connection in a room with no seat and no pilot, in its lobby or in its battle; `?watch=CODE` in the address does it from the page, and the lobby has a Watch button by each room and by the code field. A public room can be watched by anyone who sees it in the list, a private one by anyone with its code. The host has no say.

- **What a watcher gets.** The same room updates and snapshots as a player. Of the events: everything but `deny`, `order` and any log line meant for one side or one pilot. `start` comes with `watch: true`, `pilot: null`, `side: null`; `end` with `outcome: null`, `stats: null`. The snapshot itself is the same as a player's, both armies' orders included, so a watcher sitting next to a player can tell them things.
- **What a watcher can do.** `hello`, `list`, `ping`, `leave`, `create`, `join`, `watch`. Everything else is dropped before a handler sees it, including from a connection that had a seat in this room before it turned watcher. `join` from there is a plain join, and takes back a seat that connection's token holds. The per-connection rate limit applies as to anyone, and the server's client cap counts them.
- **What a watcher counts for.** Nothing: not as a player, not for host handover, not for a room being lived in. Sixteen to a room (`ROOM_WATCH_LIMIT`); the next one gets an error and stays where they were. A battle with only watchers left stops its clock and sends nothing, as an empty one does, and a minute on it dies; the `room` update tells them nobody is connected at once, and a player coming back in that minute starts it again. A lobby with no players goes at once. Either way `gone {msg}` goes to the watchers, and the page lands on the Multiplayer screen with the message.
- **On the page.** `me()` is nothing and `myPilot` is -1. Keys, clicks, a pad and touches only move the camera: next soldier (←/→ or A/D, a click, a tap, the shoulders), people first; a drag orbits; V or the button frees it; Tab is the players and score. It follows a soldier's heading, not its tumble, holds its own up so the picture does not roll, and moves on when theirs goes dormant or has been out for 4 s. The menu is just Leave.

## Ropes and the whip (protocol 8: two ropes a soldier, a blade on a rope; 7: a room can have no ropes)

- **On the wire.** `snap.lines` has one row a rope, `[soldierId, x, y, z, bodyId, side]`: the anchor, the body it is on or -1, and the hand (-1 left, 1 right), so a soldier with two has two rows. It is left out when nobody has one, so a quiet snapshot costs nothing. A blade in state `rope` is one more state in `snap.blades`, moving as the rope moves it; `ropecut` and `snag` are events. Bit 23 of a soldier's flags is the whip (21 and 22 are the coil), and the mirror counts its window down from the snapshot that raised it. A pilot's row carries the lines left. `c.line` is -1, 1, 2 for both, or 0. A change of it goes at once, and a menu opened with a rope out sends a let-go, since no other commands go behind a menu.
- **Your own press** draws that hand's rope from `pickAnchor` on the mirror (`pressLine`), and a let-go takes that hand's down (`letGoLine`). Each stands for `LINE_ANSWER` (0.5 s) against snapshots from before the server heard it, hand by hand, so the other hand's rope comes and goes as the server says; a refused press comes down then. The motion is the server's and arrives with the snapshot.
- **A swing** on one rope between snapshots is dead-reckoned round the anchor, the radius closing and the angle turned as angular momentum has it. On two ropes there is no one point to go round, and it flies straight until the next snapshot. At 27 m/s on an 11 m radius that is 0.004 m off against 0.014 m flying straight, and 0.007 m against 0.187 m when snapshots come 150 ms apart (`test/net.test.mjs`).
- **A kick out of a fold.** The fold crosses as one bit, and `pushExit` wants how hard you landed and how far through you are. The mirror works those out when the bit rises: the arrival from its own last velocity and the contact normal, the moment from how far the last interval's flight took it. A pilot's row has the normal, so this is for pilots only; other soldiers' folds stay a plain `true`. Against the sim, over landings from 6 to 23 m/s, the preview and the predicted kick are 0.19 m/s off on average and 1.45 m/s at worst, in the last ticks of a fold, where the slide falls fastest. With no note of the landing it was 1.96 m/s on average.

## A blade in a suit (protocol 9)

A thrown blade that bites stays in the body, as state `in` in `snap.blades`. Its row then carries the place and the direction in that body's own frame, and two more numbers: the soldier's id and the part (0 head, 1 torso, 2 arms, 3 legs). The mirror seats it on its own copy of the body every frame (`seatBlade`), so it rides a dead-reckoned or tumbling body with no lag of its own. Legs with a blade in them do not thaw; that is the server's rule, and the page reads it off the blade list for the HUD. `catch` is the event for free hands stopping a throw.

## The guard (protocol 10)

A blade held up is one bit in the soldier's flags word (bit 25), so every mirror can pose it. Nothing else about it crosses: whether a block was a parry, and whose shot came back, arrive as events. `guard` is a blade stopping a shot, a cut or a throw (`keen`: it was in the guard's first moment); `clash` is two cuts meeting; a `shot` stopped by a blade carries `guarded`, and the one sent back carries `back`. The page predicts nothing here: your own guard goes up when the server says so.

## The swing (protocol 11)

The start config carries `swing`, the command `style`. Bits 26-27 of a soldier's flags are its style (0 medium, 1 fast, 2 strong). `snap.arcs` is there only while a blade is in the air, one row a swing, `[soldierId, t0, ax, ay, az, dx, dy, dz, style]`: the tick of the press, the look, the sweep, and the style the swing started with. The mirror rebuilds `soldier.arc` from it (its ticks and angle from `STYLES`), so `bladePose(s, tick)` draws it without stepping.

## Hands and swings

Bit 24 of a soldier's flags is a weapon on its clip: the mirror sets `stowed` and an empty hand. A swing's pivot does not cross the wire: on a mirror `swing` stays a plain `true`, and the hand is drawn to the nearest surface. The exit line comes from the velocity, which does cross.

## Freezing your own legs is gone (protocol 12)

The command's `freezeLegs` field was removed, and the stats a room sends when a battle ends no longer carry `selfFreeze`. Both cross the wire, so the protocol is 12: a page from before the change is told to reload instead of showing a medal for a count that is no longer sent. Nothing in a snapshot ever carried either. Legs frozen by a hit are as they were.

## The long swing under gravity (protocol 13)

In a room with gravity a swing takes longer and sweeps evenly (`GRAV_STYLES`: fast 18 ticks, medium 30, strong 45). A mirror times a blade in the air by `stylesOf(world)`, so a page from before the change would draw it at the old speed: the protocol is 13.

## The snappy swing under gravity (protocol 14)

In a room with gravity a swing is shaped (`GRAV_STYLES`): on the press the blade draws back (fast 3 ticks and 12 degrees, medium 5 and 18, strong 8 and 28; it cuts nothing), then sweeps (12, 18, 27 ticks): it gathers speed out of the draw-back, crosses the look at its fastest and eases to rest. Forward is an overhead chop lifted above the aim, back a rising cut, a strafe level; a chained swing has no draw-back. A row of `snap.arcs` under gravity carries three more numbers, `[..., style, wind, lift, peakAt]`: the wind-up ticks (0 when chained; the magnet's choice, so it may be fractional), the lift (radians) and the share of the sweep before its fastest point (0.5 unless the magnet moved it). The mirror rebuilds the arc and turns it with the sim's own `arcAngle`, so the renderer's `bladePoseAt` draws it as the server swings it. A page from before would draw the blade at the wrong angle: the protocol is 14.

## The M24 and grenades (protocol 15)

Two loadouts a room can be made with, `sniper` and `grenadier`, which a page from before them would build as the standard one.

- **The hand.** Two more bits of a soldier's flags: bit 28 is an `m24` in hand, bit 29 a `grenade`.
- **Grenades.** `snap.grenades` has one row a grenade in the air, `[id, x, y, z, vx, vy, vz, fuse, thrower]`, and `snap.gren` how many each soldier has left. A battle without grenades sends neither.
- **The mirror.** Between snapshots (`advanceMirror`) a grenade flies on at the velocity it was sent with, falling in a room with gravity, and its fuse runs down. The throw, each bounce and the burst arrive as the events `grenade`, `bounce` and `burst`.
- **The M24** adds nothing to a snapshot: its `shot` event carries `weapon: 'm24'` and `through`, the frozen suits the beam passed.

## Mixed arms (protocol 16)

- **On the wire.** In a room made with `arms: 'mixed'`, `snap.arms` is each soldier's loadout in soldier order, as its place in `MIXED.pick`.
- **The mirror** sets each soldier's `arms` from it, and reads the hand out of the flags by the soldier's own loadout.
- Protocol 16 also let a pilot pick a loadout (`snap.pick`, the event `armsNext`); protocol 19 took that away.

## Endless ropes and The Hull (protocol 17)

- **Endless ropes.** A room's `lines` is true, false or the string `endless`, in `create` and in the config a mirror is built from. Nothing is added to a snapshot.
- **The Hull.** One more map a room can be made with, `hull`. The mirror builds its stars and pieces from the same data (`hullLayout`), so nothing of the room crosses the wire.

## The machine gun (protocol 18)

- **On the wire.** On a map with guns `snap.guns` has one row a gun: `[gunner's id or -1, heat, seconds of jam left]` (protocol 20 adds its aim, below).
- **The mirror** copies each row into its own `w.guns` and sets every soldier's `mount` from it.
- **Events.** `mount`, `dismount`, `jam` and `resupply`, and each shot as a `shot` with `weapon: 'mg'`.

## Use, weapons by number, and mixed arms dealt (protocol 19)

A page from before would send none of the new fields and wait for a pick that no longer comes, so the protocol is 19.

| What | On the wire |
|---|---|
| The command | Three more fields: `use` (take the machine gun in reach, leave the one you are on), `slot` (1 to 4: a weapon by its place in `SLOTS`) and `last` (the weapon held before) |
| The machine gun | A bot can be on one now, so a row of `snap.guns` may name a soldier with no pilot. `mount`, `dismount` and `jam` are as they were |
| Mixed arms | Every suit, a pilot's too, is dealt its loadout each time it is issued. The command's `arm` does nothing there, a snapshot has no `pick`, `armsNext` is gone, and `arms` (`id, pilot, arms, hand`) is sent for every suit dealt again, with `pilot` -1 for a bot's |
| A loadout | `all`: gun, blade, M24 and grenades, which a room can be made with |
| Team sizes | Team Deathmatch and Capture the Flag are 4 a side unless the room's `team` says otherwise |

## The machine gun turns all the way round (protocol 20)

- **On the wire.** A row of `snap.guns` is `[by, heat, jam, ax, ay, az]`: three more numbers, the way the gun points, a unit vector (`gun.aim`).
- **The mirror** gives them to `aimGun`, which turns the gun and puts its seat behind it. A row with no aim leaves the gun as it was.
- **The rule.** The gun aims all the way round and straight up, and down to `MG.low` (45 degrees below its deck). A bot gunner leaves after `MG.bot.stint` (40 s); nothing of that crosses the wire but `dismount`.

## A grip joins the two suits (protocol 21)

- **On the wire.** The event `slip` can carry `id, body, load`: a grip that had to hold more than the hand can (`HOLD.gripMax`) lets go, before its `release`. The rope swing's `slip` (`id, speed`) is unchanged.
- **The mirror.** A held suit's turn is the pair's: it spins with the one who holds it. Nothing new is predicted.
- **The rule.** The two suits are joined at the hand, 0.8 m apart; the pair moves and turns as one body, the held pilot twists with the move keys, and a hand closes on a body only if it could hold it.

## Bodies stay (protocol 22)

- **On the wire.** A battle's `botRespawn` (seconds a frozen bot stays out) goes in `create` and in the config of `start` when the room's world took it, and a mirror is built with it.
- **The rule.** Only Duel, Team Deathmatch and Capture the Flag in a room with no gravity take it. A pilot always comes back after the mode's own respawn. Protocol 25 moved the range to 1-120 s and the team fights' default to 60 s.

## Frozen arms disarm (protocol 23)

- **On the wire.** Bit 30 of a soldier's flags is an empty hand. `snap.arms` is sent whenever a suit carries his own arms (nothing, or what he took at his crate), as its place in `ARMS_WIRE`, -1 the battle's. The command's `take` and the event `rearm` (`id, loadout, hand`).
- **The rule.** With no gravity, frozen arms are no Out: the weapons go, and the arms thaw 4 s later, empty. A crate at each gate gives a loadout back (`take`, with Grab held beside it). Both ends build the crates from the map: nothing about them crosses.

## Grenades for everyone (protocol 24)

- **On the wire.** A battle's `grenades` (true, or absent) in `create` and in the config of `start`. A mirror built with it gets the snapshot's `gren` whatever the loadout.

## Weapons are things (protocol 25)

- **On the wire.** `snap.loose`, while any weapon floats free: `[id, kind as its place in SLOTS, x, y, z, vx, vy, vz, how many]`. `snap.kit`, while anyone has picked a weapon up or lost one: each suit's weapons as bits of `SLOTS`, 0 none. `gren` is also sent when a kit has grenades. The events `pickup` (`id, weapon, l, at`: one taken out of the air with Grab) and `loot` (`id, from, weapon, at`: off a frozen body held).
- **The mirror** keeps each loose weapon as the same object while it lives and drifts it between snapshots in `advanceMirror`, as a grenade.
- **The rule.** A frozen bot in a team fight stays out 20 s when the battle does not say (60 s until after v0.25.1; each side builds its world from its own rules, and only the server's decides), long enough to fly to it, take hold and use it as a shield or loot it.

## The crate gives back, and a blade goes in deep (protocol 26)

- **On the wire.** The command's `take` is gone. `use` beside his own crate gives a suit back what he was issued, and the event `rearm` says so as before. A blade in a suit (`in`) is kept in the frame the suit is drawn in, its tumble with it, so both ends seat it with `seatBlade`. `snap.was`, sent while any suit is disarmed or lives off what he picked up, is what each of those was issued, as its place in `ARMS_WIRE`, so the page knows what his crate owes him. The event `bump` has `blade: true` when a hilt standing out of a body met something.
- **The rule.** The crate gives no choice of arms: only what is missing of the loadout he was issued (`missing`), and weapons he picked up besides stay his. A suit whose arms have thawed takes any loose weapon, a thrown blade too.

## Known limits (tracked as issues)

- No full client-side prediction and reconciliation for your own body yet: only the push and the drawing of your own ropes are predicted. Fine on a LAN or a VPN, noticeable at 150 ms+.
- No lag compensation for the flash gun or the blade: you hit where the target is on the server, not where you saw it. A thrown blade is dead-reckoned between snapshots like a body.
- JSON snapshots: about 6 KB each before compression. A binary, quantized codec would cut that by about 5x.
- One process; rooms are not shared across servers.
