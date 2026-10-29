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
