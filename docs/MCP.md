# Agents and MCP

`mcp/server.mjs` is an MCP server that lets an agent play the way a person does. It gets a pilot's view (what is in the field of view with a clear line of sight, the crosshair, the HUD and the tactical map) and a pilot's controls (look, push, fire, crawl, hold, tuck, set down, take over, orders), never the whole world state. Bots play by the same rules through the same command as any pilot, so nothing an agent does here is a special case. The tools are listed in [API.md](API.md), and the server's own instructions (sent on connect) explain the rules of the room to the agent.

```bash
npm ci
claude mcp add hold-that -- node /path/to/hold-that/mcp/server.mjs     # Claude Code, stdio
node mcp/server.mjs --http 8791                                          # Streamable HTTP on 127.0.0.1:8791/mcp
node tools/mcp-call.mjs --list                                           # play from a shell against the HTTP server
node tools/mcp-call.mjs battle_start '{"battle":"training"}'
```

Over HTTP a session idle for 30 minutes is closed, and its seat with it (a seat on a game server leaves the room). At most 64 sessions are open at once; past that, a new one is refused with a 503 JSON-RPC error. Only a request whose `Host` is `127.0.0.1`, `localhost` or `[::1]` with the port (or the bound address; bound to every interface, any of the machine's own) is answered, so a web page cannot reach the server through DNS rebinding; `MCP_ALLOWED_HOSTS=name:port,...` adds names. `HOST=` to bind elsewhere prints a warning: there is no authentication. `tools/mcp-call.mjs --new` ends the old session before it starts one.

## Two ways to play

| Tool | The seat |
|---|---|
| `battle_start` | A battle of its own, in-process. The world only moves when the agent acts, so thinking time is free, but every action takes effect after a human reaction time (0.25 s by default, `reaction_time` to change) and costs that much battle time. Seeds make runs reproducible. It takes the arena modes too (`duel`, `tdm`, `ctf`, `survival`) with `side` to pick a team; side 1 in `survival` plays as the Drift, whose `fire` is its claws. `lines: false` plays a battle with no ropes |
| `server_join` | A seat in a room on a multiplayer server, in real time, alongside people. `server_start` starts the battle when the agent hosts. If the connection to the server is lost, every tool answers with that error until `server_join` or `battle_start` gives the agent a new seat. A join that fails (no such room, a full room or server) closes its socket and leaves the agent in the seat it had |

## What the tools do

| Tool | Behaviour |
|---|---|
| `push` | Follows one rule, and `observe().now.push_now` is that same calculation, so what it promises is what happens. A charge coils for its time first, on a server in real time too |
| `hold` | Closes the hand on the nearest point: under 6 m/s it stops you, faster it is a pivot, and `drift` then shows the line you'd leave on if you let go; hold on too long and you slam |
| `stow` | Frees both hands: a catch up to 30 m/s rather than 18, a faster crawl, quicker re-catches and an 18 m/s push from a hold. With it on, your free hands stop a throw you are facing |
| `line` | `left`, `right`, `both`, `off`: which hands hold a rope. A hand newly on fires its rope where you look and holds it until you let go, so `left`, then a turn, then `both` puts a rope on each of two things. On one point two reel faster; on two you are pulled between them |
| `slash` | Cuts with the ice blade: at once, or, in a room with the real swing on, as a sweep that takes time, with the optional `style` 1 fast, 2 medium, 3 strong (it stays until another is picked). It cuts any rope the swing passes close to, yours or anyone's, which is the answer to `you.line_on_you`. A stray blade a rope touches catches on it, and the rope swings it into whoever it meets |
| `throw_blade` | Throws the blade (once; carrying a flag, it throws the flag). A thrown blade stays in the suit it bites: in the legs it keeps them frozen until that suit is out, and it is taken by touching the frozen body |
| `guard` | Holds the blade up (and draws it): it stops shots, cuts and throws from where you look, sends a shot back in its first 0.2 s, staggers a cutter in the same moment, and is knocked down for 0.6 s by a block after it |
| `swap_weapon` | Says what is now in hand, or that nothing changed |
| `weapon_slot` | `slot` 1 gun, 2 blade, 3 M24, 4 grenade: that weapon in hand, as fast as a swap. One you do not carry (only `arms: 'all'` carries all four) or have none left of is refused, and it says why |
| `last_weapon` | The weapon held before this one; with none, the next one, as `swap_weapon` |
| `pick_arms` | Has no effect in any battle, and its description and its result say so. With `arms: 'mixed'` every suit, yours too, is dealt a loadout each time it comes back (`you.arms`); any other battle has one loadout for everyone |
| `use` | The action: takes the machine gun within reach (the Hull's), or leaves the one you are on. On it `fire` fires it, with nothing held, until `use` again, a `push`, or you are frozen. With none in reach it says so. `hold` beside the gun takes it too, and letting go of that `hold` leaves it |
| `order` | `follow`, `hold`, `gate`, `spread`, or `lock`: the toon flies to you and grips on, and your next push launches you all as one block |
| `look_at` | Turns toward something the pilot could find (a soldier in view, a gate, a squad, a star) and lands within about half a degree, not on the pixel |

## What `observe` reports

Angles are degrees from the crosshair, distances are from the eye.

| Field | Meaning |
|---|---|
| `you.in_hand`, `you.guard` | The weapon in hand; whether the guard is up. Also the blade, a carried body, the arena score, both flags and the wave |
| `you.line_would_catch` | What a rope would catch |
| `you.line`, `you.second_line` | The ropes you hold |
| `drift` | Where letting go lands |
| `you.line_on_you` | A rope someone has on you. Being hooked or whipped at is also heard |
| `you.state` | `active`, `legs frozen`, `arms frozen`, `unarmed: take a loadout at your crate`, `disabled (arms frozen)` (a room with gravity) or `frozen` |
| `you.crate` | Your side's weapons crate, in a room with no gravity and gates: `yaw`, `pitch`, `distance`, and `in_reach` |
| `you.whip` | Let go fast with a blade, and this counts down the window for a cut that can't be stopped |
| `crosshair.spread_deg` | The gun spreads like a person's does |

## Frozen arms, the crate and loose weapons

In a room with no gravity, frozen arms do not put you Out: your weapons float free and the arms thaw 4 s later, empty. `hold` (Grab) takes a loose weapon within 2 m, or the weapons of a frozen body you hold. No tool sends the command's `take` yet, so an agent cannot pick a loadout at its crate; it is armed again when it next comes back from an Out.

Arena bots with a blade in hand use lines too.
