---
name: run-one-suite
description: Run one browser suite (tools/e2e-*.cjs), or the short smoke check, against your own server with a deadline, instead of the full 20-minute run. Use after touching input, ropes, watching, the HUD, touch, the pad or the view, and when one check is red.
---

# Run one suite

## Pick the suite

| Suite | Holds |
|---|---|
| `tools/e2e-smoke.cjs` | Is the game broken: the page loads, every battle starts, two browsers meet |
| `tools/e2e-flow.cjs` | Endings, lost connections, the lobby. Starts a server of its own on `dist/` as well |
| `tools/e2e-grab.cjs` | Grab and Hands, keys and mouse |
| `tools/e2e-line.cjs` | Ropes and the whip, keys and mouse, and online |
| `tools/e2e-pad.cjs` | The gamepad |
| `tools/e2e-touch.cjs` | Touch on an emulated phone |
| `tools/e2e-view.cjs` | Odd screens, turning the phone |
| `tools/e2e-render.cjs` | Quality levels and auto quality on an emulated phone |
| `tools/e2e-watch.cjs` | Watching a battle with no seat |

The first lines of each file say more.

## Steps

```bash
timeout 180 npm run build                                   # the checks read dist/, not src/
HOST=127.0.0.1 node server/serve.mjs <port> >/dev/null 2>&1 &   # your port, from your brief; note the pid ($!)
timeout 30 curl -sf --retry 10 --retry-connrefused http://127.0.0.1:<port>/healthz
timeout 600 node tools/e2e-<suite>.cjs http://127.0.0.1:<port>/
kill <pid>; ss -ltn | grep :<port>                          # stopped by its pid, and the port is free
```

- Always give the address: with none a suite stops and prints its usage, and `:8790`, the owner's live game, is refused.
- The smoke check is `timeout 240 npm run smoke -- http://127.0.0.1:<port>/`.
- Rebuild after every change to `src/` or `index.html`, or you test the old page.
- One suite is about 5 minutes. A deadline that fires is a result: report it, do not raise it and wait.
- `mise run e2e --port <port>` builds, starts and stops a server itself, but runs every suite; `--smoke` is the short one.

## Traps

- No Playwright browser on this machine (`ls ~/.cache/ms-playwright`) means a 280 MB download: stop and report instead. `CHROME=<path>` uses another Chromium.
- Software rendering is about 8 frames a second: a check waits with `setManual(true)` and `step(n)`, never with real time.
- Something short-lived (a rope, a hint) is recorded in the page as it happens, then read; polling misses it on a slow machine.
- Report the counts as printed (passed, failed), and the failing check's own words.
