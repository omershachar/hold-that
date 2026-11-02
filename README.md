# Battle Room

A zero-gravity battle room: a 120 m steel cube, two armies of forty in flash suits, stars to push off and hide behind, and two ways to win. Freeze or disable every enemy, or put four helmets on the corners of the enemy gate and send a fifth soldier through.

## Run it (Docker only)

```bash
docker compose up -d --build            # http://<host>:8790/   (tests run inside the build; a failing test fails the image)
docker compose logs -f --no-log-prefix  # follow the game's diagnostics log
docker compose down

docker compose --profile dev up         # Vite with hot reload on :5173, logs still go to the server
```

On the-host the game is at `http://the-host.tailnet.ts.net:8790/` from any tailnet device. Docker publishes the port past ufw; the host's `DOCKER-USER` rule is what keeps it tailnet-only.

## Layout

```
 src/sim/      the rules. No DOM, no renderer, no Math.random. Seeded, fixed 60 Hz step.
   world.js      createWorld / setCommand / step / drainEvents, pilots, gate rule, win checks
   physics.js    drift, collisions, grab, crawl, push, ray queries
   combat.js     hit zones, per-part freezing, AI aim
   ai.js         soldier AI, toon orders, the enemy commander
   battles.js    drills, difficulty, star layouts
 src/client/   Three.js renderer, WebAudio, HUD, input. Reads the world, sends commands.
 server/       static server for dist/ + diagnostics log (/log, /logs, /logs/stream, /healthz)
 test/         headless sim tests (node --test)
 tools/sim.mjs headless balance runs: drill x commander strategy x seeds
 tools/e2e.cjs browser checks against a running server (real keyboard/mouse/touch input, every screen)
```

```
   input ──► command ──► sim.step() ──► events ──► sound / particles / HUD
  (client)   (per tick)   (any host)    (queue)        (client)
```

A command is the only way a human touches the world, and events are the only way the world reports back. That boundary is what lets the same sim run on a server later. See [docs/MULTIPLAYER.md](docs/MULTIPLAYER.md).

## Play

| | |
|---|---|
| Look · fire | mouse · left button |
| Push off where you look | Space: tap for a short push, hold to coil for a long one. The ring shows where you will land |
| Catch a surface | hold Shift as you arrive (you catch instead of bouncing) |
| Crawl hand over hand | W A S D (W with your back to a wall pushes off) |
| Tuck knees · freeze own legs | C · F |
| Set down (enemy gate below your feet) · roll | R · Q E |
| Frozen | Space: jump into a toonmate (own toon first) |
| Select toon · orders | 1–5, 6 for all · Z follow, X hold that star, G rush the gate, B spread out |
| Pause · sound · tactical map | Esc · M · Tab |
| Gamepad | sticks, RT fire, A push (hold to charge), LB grab, X tuck, Y set down, B freeze legs, d-pad orders, RB cycles toons |

The crosshair names who is under it, the range, and the part you would hit (and whether that part is already frozen, so the shot would only be absorbed). It turns blue over your own soldiers, and friendly fire is real. Lit diamonds float over your soldiers; the selected toon's are brighter.

Drills: **0 Launch Room** (training), **1 Standard Army**, **2 They Were Here First** (the enemy owns the stars and will wait you out), **3 Two Armies** (eighty against forty: the gate rule is the way through). Eight minutes and nothing decided is a draw.

## Balance

`npm run sim -- 10 1` plays every drill headless with all-AI soldiers under four commander strategies (passive, rush the gate, split, screen then gate). The pilot only gives orders. The target: an army left to itself does not win the later drills; your shooting, movement and orders decide them. Tuning knobs are `TUNE` in `src/sim/constants.js` and the per-army accuracy and reaction in `battles.js`.

## Diagnostics log

The page ships batches of events to `POST /log` every 2 s (only when served over http(s) from a host that is not claude.ai). Each line is `<server time> <client ip> <session> +<seconds since load> <event> <json>`. Events worth grepping: `play`, `key`, `push` (with charge power), `takeover`, `fps` (frame rate, draw calls, quality level, player snapshot), `quality`, `end` (with a sim state hash), `error`.

| Where you are | Command |
|---|---|
| on the host | `docker compose logs -f --no-log-prefix` or `tail -f logs/game.log` |
| another machine over ssh | `ssh the-host 'docker logs -f battleroom'` |
| a browser tab | `http://<host>:8790/logs/stream` (live), `/logs?n=300` (last lines) |

`logs/game.log` and `logs/game.jsonl` rotate to `.1` at 20 MB (`LOG_MAX_MB`); Docker's own copy is capped at 3 × 10 MB.

## Browser checks

```bash
NODE_PATH=<dir with playwright> CHROME=<chromium binary> node tools/e2e.cjs http://localhost:8790/ [screenshot-dir]
```

39 checks: real Space-charge/Shift-catch/WASD/click input, every end screen, the whole training course, settings persistence, pause, takeover, phone touch controls, 400 px layouts, a 4-minute soak, and zero console errors. Playwright isn't a dependency of the repo; point `NODE_PATH` at any install.

## Debug hook

`window.__battleroom` exposes the world, the pilot, `step(n)`, `setManual(true)` to freeze real-time stepping, `startBattle`, `pushDown/pushUp`, `playerFire`, and a `stateHash()`. The headless browser tests drive the game through it.
