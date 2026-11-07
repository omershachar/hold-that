# Multiplayer

Server-authoritative rooms over one WebSocket (`/ws`), JSON messages. The protocol lives in `src/net/protocol.js`; the server side in `server/rooms.mjs`.

```
 client ──cmd{q, aim, move, buttons, edges}──► room: step(world) at 60 Hz, sanitizeCommand() on every command
        ◄──snap{tick, soldiers[15 numbers each], seats, gates, orders, blades, arena, lines?, events}── 20 Hz, permessage-deflate
 client: a mirror world (same config and seed, so the same stars and soldier ids), each soldier
         dead-reckoned from its last snapshot; corrections ease in. A push and your own line are predicted locally.
```

## What exists

- **Modes.** Versus (two human-commanded armies, a mirrored star field, the gate rule for both sides), co-op (up to eight players leading toons of one army against a drill's AI), and the arena modes: Duel (one seat a side), Team Deathmatch, Capture the Flag and Dead Orbit (survivors against the Drift; newcomers join the survivors, Switch side joins the Drift). Arena teams grow to fit the room; bots fill the rest.
- **What is replicated.** Every soldier as 15 numbers (position, velocity, orientation, flags, spin, the body it carries), the thrown blades, and the arena's state (score, flags, wave, respawn and thaw timers). The Drift is a fixed pool of 48 soldiers that waves wake and shattering puts back to sleep, so a mirror built from the config has the same soldier ids as the server. Clients turn tumbling frozen suits between snapshots at the spin they were sent with.
- **Lobby.** Create a room (public, listed) or join by its four-letter code. The host starts the battle. Players can join a battle in progress and take a free toon.
- **Drops.** A dropped player's soldier goes back to the AI. The same browser tab (its seat token is per tab) gets the seat back on reconnect.
- **Safety.** Every command is sanitized before it touches the world; messages are size-limited and rate-limited per connection; the server caps rooms and clients; `ALLOWED_ORIGINS` can restrict which pages may connect; log lines meant for one side or one player only go to them.

## Lines and the whip (protocol 7: a room can have no lines)

- **On the wire.** `snap.lines` is `[soldierId, x, y, z, bodyId]` per soldier on a line, the anchor and the body it is on or -1, and is left out when nobody is, so a quiet snapshot costs nothing. Bit 23 of a soldier's flags is the whip (21 and 22 are the coil), and the mirror counts its window down from the snapshot that raised it. A pilot's row carries the lines left. A change of `c.line` goes at once, and a menu opened with a line out sends a let-go, since no other commands go behind a menu.
- **Your own press** draws the line from `pickAnchor` on the mirror (`pressLine`), and a let-go takes it down (`letGoLine`). Each stands for `LINE_ANSWER` (0.5 s) against snapshots from before the server heard it; a refused press comes down then. The motion is the server's and arrives with the snapshot.
- **A swing** between snapshots is dead-reckoned round the anchor, the radius closing and the angle turned as angular momentum has it. At 27 m/s on an 11 m radius that is 0.004 m off against 0.014 m flying straight, and 0.007 m against 0.187 m when snapshots come 150 ms apart (`test/net.test.mjs`).
- **A kick out of a fold.** The fold crosses as one bit, and `pushExit` wants how hard you landed and how far through you are. The mirror works those out when the bit rises: the arrival from its own last velocity and the contact normal, the moment from how far the last interval's flight took it. A pilot's row has the normal, so this is for pilots only; other soldiers' folds stay a plain `true`. Against the sim, over landings from 6 to 23 m/s, the preview and the predicted kick are 0.19 m/s off on average and 1.45 m/s at worst, in the last ticks of a fold, where the slide falls fastest. With no note of the landing it was 1.96 m/s on average.

## Hands and swings

Bit 24 of a soldier's flags is a weapon on its clip: the mirror sets `stowed` and an empty hand. A swing's pivot does not cross the wire: on a mirror `swing` stays a plain `true`, and the hand is drawn to the nearest surface. The exit line comes from the velocity, which does cross.

## Known limits (tracked as issues)

- No full client-side prediction and reconciliation for your own body yet: only the push and the drawing of your own line are predicted. Fine on a LAN or a VPN, noticeable at 150 ms+.
- No lag compensation for the flash gun or the blade: you hit where the target is on the server, not where you saw it. A thrown blade is dead-reckoned between snapshots like a body.
- JSON snapshots: about 6 KB each before compression. A binary, quantized codec would cut that by about 5x.
- One process; rooms are not shared across servers.
