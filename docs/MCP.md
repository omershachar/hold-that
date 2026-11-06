# Agents and MCP

`mcp/server.mjs` is an MCP server that lets an agent play the way a person does: it gets a pilot's view (what is in the field of view with a clear line of sight, the crosshair, the HUD and the tactical map) and a pilot's controls (look, push, fire, crawl, hold, tuck, set down, freeze legs, take over, orders). It never sees the whole world state.

```bash
npm ci
claude mcp add battleroom -- node /path/to/battleroom/mcp/server.mjs     # Claude Code, stdio
node mcp/server.mjs --http 8791                                          # Streamable HTTP on 127.0.0.1:8791/mcp
node tools/mcp-call.mjs --list                                           # play from a shell against the HTTP server
node tools/mcp-call.mjs battle_start '{"battle":"training"}'
```

## Two ways to play

- **`battle_start`**: a battle of its own, in-process. The world only moves when the agent acts, so thinking time is free, but every action takes effect after a human reaction time (0.25 s by default, `reaction_time` to change) and costs that much battle time. Seeds make runs reproducible.
- **`server_join`**: a seat in a room on a multiplayer server, in real time, alongside people. `server_start` starts the battle when the agent hosts. If the connection to the server is lost, every tool answers with that error until `server_join` or `battle_start` gives the agent a new seat.

`battle_start` takes the arena modes too (`duel`, `tdm`, `ctf`, `survival`) with `side` to pick a team; side 1 in `survival` plays as the Drift, whose `fire` is its claws. `slash` cuts with the ice blade and `throw_blade` throws it (once; carrying a flag, it throws the flag). `swap_weapon` says what is now in hand, or that nothing changed. `observe` reports the weapon in hand (`you.in_hand`), the blade, a carried body, the arena score, both flags and the wave.

## Fair play

Angles are degrees from the crosshair, distances are from the eye. `look_at` turns toward something the pilot could find (a soldier in view, a gate, a toon, a star) and lands within about half a degree, not on the pixel. The gun spreads like a person's does (`crosshair.spread_deg`).

The server's own instructions (sent on connect) explain the rules of the room to the agent.
