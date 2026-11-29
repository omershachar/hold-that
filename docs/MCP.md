# Agents and MCP

`mcp/server.mjs` is an MCP server that lets an agent play the way a person does: it gets a pilot's view (what is in the field of view with a clear line of sight, the crosshair, the HUD and the tactical map) and a pilot's controls (look, push, fire, crawl, hold, tuck, set down, freeze legs, take over, orders). It never sees the whole world state. The tools are listed with the game's other interfaces in [API.md](API.md).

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

`push` follows one rule, and `observe().now.push_now` is that same calculation, so what it promises is what happens. `line` (`left`, `right`, `both`, `off`) says which hands hold a rope: a hand newly on fires its rope where you look and holds it until you let go, so `left`, then a turn, then `both` puts a rope on each of two things. On one point two reel faster; on two you are pulled between them. `you.line_would_catch` says what a rope would catch (`battle_start` with `lines: false` plays a battle with none), `you.line` and `you.second_line` what you hold, and `drift` where letting go lands. `slash` cuts any rope the swing passes close to, yours or anyone's, which is the answer to `you.line_on_you`; a stray blade a rope touches catches on it, and the rope swings it into whoever it meets. Let go fast with a blade, and `you.whip` counts down the window for a cut that can't be stopped. Being hooked or whipped at is heard. Arena bots with a blade in hand use lines too. `hold` closes the hand on the nearest point: under 6 m/s it stops you, faster it is a pivot, and `drift` then shows the line you'd leave on if you let go; hold on too long and you slam. `stow` frees both hands: a catch up to 30 m/s rather than 18, a faster crawl, quicker re-catches and an 18 m/s push from a hold.

Bots play by the same rules through the same command as any pilot, so nothing an agent does here is a special case.

`battle_start` takes the arena modes too (`duel`, `tdm`, `ctf`, `survival`) with `side` to pick a team; side 1 in `survival` plays as the Drift, whose `fire` is its claws. `slash` cuts with the ice blade and `throw_blade` throws it (once; carrying a flag, it throws the flag). A thrown blade stays in the suit it bites: in the legs it keeps them frozen until that suit is out, and it is taken by touching the frozen body. With `stow` on, your free hands stop a throw you are facing. `guard` holds the blade up (and draws it): it stops shots, cuts and throws from where you look, sends a shot back in its first 0.2 s, staggers a cutter in the same moment, and is knocked down for 0.6 s by a block after it; `observe` reports it as `you.guard`. `swap_weapon` says what is now in hand, or that nothing changed. `observe` reports the weapon in hand (`you.in_hand`), the blade, a carried body, the arena score, both flags and the wave.

## Fair play

Angles are degrees from the crosshair, distances are from the eye. `look_at` turns toward something the pilot could find (a soldier in view, a gate, a toon, a star) and lands within about half a degree, not on the pixel. The gun spreads like a person's does (`crosshair.spread_deg`).

The server's own instructions (sent on connect) explain the rules of the room to the agent.
