# Battle Room

A zero-gravity battle room: a 120 m steel cube, two armies of forty in flash suits, stars to push off and hide behind, and two ways to win. Freeze or disable every enemy, or put four helmets on the corners of the enemy gate and send a fifth soldier through.

One self-contained HTML file. Three.js r170 is loaded from jsDelivr through an import map; fonts come from Google Fonts; everything else, including all audio, is generated in the page.

## Run it

```bash
./serve.sh start        # http://<this host>:8790/   (binds 0.0.0.0, port via PORT=...)
./serve.sh tail         # follow the game's diagnostics log
./serve.sh stop
```

`serve.mjs` is a dependency-free Node server. Besides the page it exposes:

| Route | What |
|---|---|
| `POST /log` | the page ships batches of diagnostic events here every 2 s |
| `GET /logs?n=300` | the last lines of `logs/game.log` as text |
| `GET /logs/stream` | the same log as a live server-sent-events tail; open it in a browser tab |

Logged events: page load, play start (with pointer-lock state), every key press with contact and grab state, every push attempt and its result, pointer-lock changes, FPS and draw calls every five seconds with a player snapshot, battle end, and any uncaught error. The logger is active only when the page is served over http(s) from a host that is not claude.ai; opened as a plain file it stays silent.

Opening `index.html` straight from disk also works (no logging).

## Start a new game with Docker

```bash
./serve.sh docker up      # builds battleroom:local and starts it: http://<host>:8790/
./serve.sh docker logs    # follow the game log (same lines as logs/game.log)
./serve.sh docker down    # stop and remove the container
```

That is `docker compose up -d --build` under the hood; `compose.yaml` maps port 8790, mounts `./logs` into the container so `game.log` and `game.jsonl` keep landing next to the source, and sets `restart: unless-stopped` so the game comes back after a reboot. Without compose:

```bash
docker build -t battleroom .
docker run -d --name battleroom -p 8790:8790 -v "$PWD/logs:/app/logs" battleroom
```

Stop the plain `./serve.sh start` server first if it is running; both want port 8790 (`PORT=8791 ./serve.sh start` moves the plain one).

## Forward the logs

The container prints every log line to stdout as well as to the file (`LOG_STDOUT=1`), so Docker's own log plumbing carries the game log:

| Where you are | Command |
|---|---|
| on the host | `./serve.sh docker logs` or `tail -f logs/game.log` |
| on another machine, over ssh | `ssh <host> 'docker logs -f battleroom'` |
| into a local file on your laptop | `ssh <host> 'docker logs -f battleroom' >> battleroom.log` |
| in a browser tab | `http://<host>:8790/logs/stream` (live), `http://<host>:8790/logs?n=300` (last lines) |
| to a syslog collector | uncomment the `logging:` block in `compose.yaml` and point `syslog-address` at it |

Each line is `<server time> <client ip> <session id> +<seconds since load> <event> <json>`. The events worth grepping: `play` (battle start, pointer-lock state), `key`, `push-space`, `push-wasd` (push attempts with contact and grab state), `fps` (frame rate, draw calls, quality level, player snapshot, every 5 s), `quality` (auto step-downs), `end`, `error`.

## Play

| | |
|---|---|
| Look · fire | mouse · left button |
| Push off where you look | Space |
| Crawl hand over hand along what you touch | W A S D (W with your back to a wall pushes off instead) |
| Grab · tuck knees · freeze own legs | Shift · C · F |
| Set down (enemy gate below your feet) · roll | R · Q E |
| Select toon · orders | 1–5, 6 for all · Z follow, X hold that star, G rush the gate, B spread out |
| Pause · sound · tactical map | Esc · M · Tab |
| Gamepad | sticks, RT fire, A push, LB grab, X tuck, Y set down, B freeze legs, d-pad orders, RB cycles toons |

Phones get touch controls and a crawl stick. Settings (sensitivity, FOV, invert, difficulty, bloom, camera motion, volumes) and standings are kept in the browser's local storage.

## Drills

0. **Launch Room** (training): ten guided steps, five dummies, no enemy fire.
1. **Standard Army**: Condor enters with you, advances in a line, upright.
2. **They Were Here First**: Hornet was let in early and owns the mid-room stars; its gate guards chase what they see, so feints work.
3. **Two Armies**: eighty against forty. The gate rule is the way through.

## Debug hook

`window.__battleroom` exposes the state, soldiers, armies, stars, `startBattle(n | 'train')`, `giveOrder`, `fireRay`, `freezePart`, `push`, `step(dt, n)` and `setManual(true)` for deterministic stepping. The headless proof suite that was run against this file used Playwright with SwiftShader.
