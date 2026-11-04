# Multiplayer

Server-authoritative rooms over one WebSocket (`/ws`), JSON messages. The protocol lives in `src/net/protocol.js`; the server side in `server/rooms.mjs`.

```
 client ──cmd{q, aim, move, buttons, edges}──► room: step(world) at 60 Hz, sanitizeCommand() on every command
        ◄──snap{tick, soldiers[15 numbers each], seats, gates, orders, blades, arena, events}── 20 Hz, permessage-deflate
 client: a mirror world (same config and seed, so the same stars and soldier ids), each soldier
         dead-reckoned from its last snapshot; corrections ease in. A push is predicted locally.
```

## What exists

- **Modes.** Versus (two human-commanded armies, a mirrored star field, the gate rule for both sides), co-op (up to eight players leading toons of one army against a drill's AI), and the arena modes: Duel (one seat a side), Team Deathmatch, Capture the Flag and Dead Orbit (survivors against the Drift; newcomers join the survivors, Switch side joins the Drift). Arena teams grow to fit the room; bots fill the rest.
- **What is replicated.** Every soldier as 15 numbers (position, velocity, orientation, flags, spin, the body it carries), the thrown blades, and the arena's state (score, flags, wave, respawn and thaw timers). The Drift is a fixed pool of 48 soldiers that waves wake and shattering puts back to sleep, so a mirror built from the config has the same soldier ids as the server. Clients turn tumbling frozen suits between snapshots at the spin they were sent with.
- **Lobby.** Create a room (public, listed) or join by its four-letter code. The host starts the battle. Players can join a battle in progress and take a free toon.
- **Drops.** A dropped player's soldier goes back to the AI. The same browser tab (its seat token is per tab) gets the seat back on reconnect.
- **Safety.** Every command is sanitized before it touches the world; messages are size-limited and rate-limited per connection; the server caps rooms and clients; `ALLOWED_ORIGINS` can restrict which pages may connect; log lines meant for one side or one player only go to them.

## Known limits (tracked as issues)

- No full client-side prediction and reconciliation for your own body yet: only the push is predicted. Fine on a LAN or a VPN, noticeable at 150 ms+.
- No lag compensation for the flash gun or the blade: you hit where the target is on the server, not where you saw it. A thrown blade is dead-reckoned between snapshots like a body.
- JSON snapshots: about 6 KB each before compression. A binary, quantized codec would cut that by about 5x.
- One process; rooms are not shared across servers.
