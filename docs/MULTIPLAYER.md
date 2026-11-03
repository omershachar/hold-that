# Multiplayer

Server-authoritative rooms over one WebSocket (`/ws`), JSON messages. The protocol lives in `src/net/protocol.js`; the server side in `server/rooms.mjs`.

```
 client ──cmd{q, aim, move, buttons, edges}──► room: step(world) at 60 Hz, sanitizeCommand() on every command
        ◄──snap{tick, soldiers[11 numbers each], seats, gates, orders, events}── 20 Hz, permessage-deflate
 client: a mirror world (same config and seed, so the same stars and soldier ids), each soldier
         dead-reckoned from its last snapshot; corrections ease in. A push is predicted locally.
```

## What exists

- **Modes.** Versus (two human-commanded armies, a mirrored star field, the gate rule for both sides) and co-op (up to eight players leading toons of one army against a drill's AI).
- **Lobby.** Create a room (public, listed) or join by its four-letter code. The host starts the battle. Players can join a battle in progress and take a free toon.
- **Drops.** A dropped player's soldier goes back to the AI. The same browser tab (its seat token is per tab) gets the seat back on reconnect.
- **Safety.** Every command is sanitized before it touches the world; messages are size-limited and rate-limited per connection; the server caps rooms and clients; `ALLOWED_ORIGINS` can restrict which pages may connect; log lines meant for one side or one player only go to them.

## Known limits (tracked as issues)

- No full client-side prediction and reconciliation for your own body yet: only the push is predicted. Fine on a LAN or a VPN, noticeable at 150 ms+.
- No lag compensation for the flash gun: you hit where the target is on the server, not where you saw it.
- JSON snapshots: about 6 KB each before compression. A binary, quantized codec would cut that by about 5x.
- One process; rooms are not shared across servers.
