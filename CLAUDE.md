# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Battle Room is a zero-gravity team-battle game: one deterministic simulation that runs in the browser (single player), on a Node room server (multiplayer), in an Electron shell (desktop) and behind an MCP server (AI agents). Plain JavaScript ES modules, Node 22+, no TypeScript, no linter, no formatter.

`CONTRIBUTING.md` is the long form of this file (layout, rooms, music, weapons, balance, the debug hook); `docs/API.md` lists the interfaces (the command, the events, the server's HTTP routes and WebSocket messages, the MCP tools); `docs/MULTIPLAYER.md` and `docs/MCP.md` hold the protocol and agent details. Read those before changing the area they cover, and keep them true when behaviour changes.

## Commands

```bash
npm ci
mise run up                           # the game in the background on http://localhost:8790/ (Docker); also how it is updated
mise run status [--json]              # is it up, version, who is connected, the addresses to give people
mise run logs [-f] · mise run down    # what the server printed (a line a room event) · stop it
mise run share [on|off]               # a public link through a Cloudflare quick tunnel. Opening one exposes this machine: only when asked
mise run console                      # tmux session 'battleroom': status, log, load. With no terminal it only starts it
mise run clip [--seconds 20] [--shots wide,chase,close,fp]   # a clip of a bot battle at true game speed, into clips/, with contact sheets (JPEGs) to read frame by frame. About a minute a second
mise run clip --serve                 # serve clips/ on the tailnet address for six hours
mise run page [folder] [--port 8897]  # serve a folder of clips/ (a report and its pictures; default ui-audit) on the tailnet address for six hours
mise run stats [--json]               # what hosting costs: network a player for each battle, CPU, page size. About a minute
npm run build && npm start            # the same server in the foreground, no Docker
npm run dev                           # Vite on :5173; proxies /api, /ws, /log to a server on :8790

npm test                              # node --test over test/*.test.mjs (314 tests, 10-25 s)
node --test test/view.test.mjs        # one file
node --test --test-name-pattern="wide cap" test/view.test.mjs   # one test

npm run smoke -- http://localhost:8790/ # the short browser check against a running server: 10 checks, 30 s
npm run e2e -- http://localhost:8790/ # every browser check: 618 checks, about 20 minutes
node tools/e2e-line.cjs <url>         # one browser suite on its own; each tools/e2e-*.cjs runs alone too
mise run e2e [--smoke]                # the same, but builds and starts its own server on :8801
mise run check                        # unit tests + the short browser check: about a minute. Run this before calling work done
mise run check-full                   # unit tests + every browser check; after touching input, ropes, watching or the HUD

npm run sim -- 10 1                   # balance run: every drill x commander strategies x seeds (MAP=sphere|steel|deep)
npm run mcp                           # the MCP server on stdio; --http 8791 for Streamable HTTP
```

`mise run e2e` and `mise run check` fetch Playwright's browser themselves when it is missing; by hand it is `./node_modules/.bin/playwright install chromium` (the repo's own binary, not `npx`, which may fetch a different browser build). `CHROME=<path>` points the checks at another browser; machine settings like that go in `mise.local.toml`.

`mise run up`, `down` and `rollback` start, replace and stop the live game on this machine, and `mise run ship` also pushes to GitHub and merges a PR. Run them only when asked. `docs/HOSTING.md` is the guide to hosting, and `mise run -q status --json` is how to read the live game's state.

## Architecture

```
 input ──► command ──► sim.step() ──► events ──► sound / particles / HUD
 (client,   (per tick,   (browser, server,
  agent,     sanitized)   test, agent)
  bot)
```

**The one rule.** A command is the only way anything touches the world, and events are the only way the world reports back. A person, an MCP agent and a bot all produce the same command object; `applyCommand` in `src/sim/world.js` applies it whoever sent it. A feature that needs a new input adds a field to the command (and to `sanitizeCommand`), never a side door.

**`src/sim/` is the rules and nothing else.** No DOM, no renderer, no `Math.random`, fixed 60 Hz `STEP`. Randomness comes from the world's seeded stream (`rand`, `gauss` in `ctx.js`), so a world replays bit for bit from its seed and command log, and `stateHash()` proves it. It does import `three`, for vector and quaternion maths only, which is why `three` is a runtime dependency of the server.

- `ctx.js` holds `W`, the world being stepped. Every public entry point calls `bind(w)` first and the internals read `W.*` instead of taking a parameter. A new exported function that reads world state must bind, or it reads whichever world was stepped last.
- `index.js` is the public surface. Code outside `src/sim/` imports from it, not from the files behind it.
- Tuning lives in data: `TUNE`, `BLADE`, `FLAG`, `MAPS`, `DEFAULT_MAP` in `constants.js`, `MODES` and the star layouts in `battles.js`, `WEAPONS` and `LOADOUTS` in `weapons.js`.

**`src/net/protocol.js` is the wire.** The server is authoritative: a room steps its world at 60 Hz and sends a snapshot at 20 Hz. A client builds a mirror world from the same config and seed (so stars and soldier ids match) and copies snapshots into it instead of stepping it; between snapshots bodies are dead-reckoned, and only a push and your own ropes are predicted. Anything that changes what crosses the wire bumps `PROTOCOL` and gets a line in `docs/MULTIPLAYER.md`; a new command field, event, message or tool gets its row in `docs/API.md`.

**`server/`** is `app.mjs` (static `dist/`, `/api/info`, `/healthz`, `/ws`, optional diagnostics log), `rooms.mjs` (rooms, seats, watchers, rate limits) and `serve.mjs` (the CLI; configuration is environment variables only). The Docker runtime image copies `server/`, `src/sim/` and `src/net/` and nothing else, so server code must not import from `src/client/` or `src/agent/`.

**`src/agent/` + `mcp/`.** `agent.js` is what a pilot can see and do (view, HUD, tactical map, inputs) with no MCP in it; `session.js` is a seat, either an in-process battle whose clock only moves when the agent acts, or a real-time seat on a room server. `mcp/server.mjs` exposes those as tools. The MCP SDK and `zod` are optional dependencies: the server image is built without them.

**`src/client/`** reads the world and sends commands. `main.js` is screens, battle flow, input and HUD; `render.js` and `sphere.js` are everything drawn, built from code with no image assets; `net.js` is the lobby and the mirror. The modules with no renderer in them (`rig.js`, `view.js`, `autoquality.js`, `score.js`, `keys.js`) are split out so `node --test` can run them. Keep it that way: logic worth testing goes in a file that does not touch the DOM or WebGL.

**Build.** Vite bundles `index.html` + `src/client/` into `dist/`. A plugin in `vite.config.js` writes the build's file list and a version hash into `src/client/sw.js`, which is how the game works offline after one visit. `desktop/prepare.cjs` copies `dist/` into `desktop/app/` for Electron, which serves it over a private `app://` scheme.

## Things that must stay in step

- The version is in four files (both `package.json`s and both lockfiles). `mise run bump` moves all four; never edit one by hand.
- The Content-Security-Policy is written twice, in `server/app.mjs` and `desktop/main.cjs`.
- Node's version is named in `mise.toml`/`mise.lock`, the `Dockerfile` and both workflows.
- `.gitignore` and `.dockerignore` list the same build outputs.

## Tests

- `test/` runs in plain Node: sim rules against real worlds, the room server over real sockets on port 0, the MCP server over the protocol. No mocks of the sim. Shared helpers (`sleep`, `run`, `wsClient`) are in `test/helpers.mjs`.
- `tools/e2e.cjs` runs every `tools/e2e-*.cjs` suite in one browser; `tools/e2e-lib.cjs` holds what they share. They drive a real page through `window.__battleroom` (see "Debug hook" in `CONTRIBUTING.md`). Headless Chromium renders in software at about 8 fps, so checks freeze real time with `setManual(true)` and advance with `step(n)` rather than waiting.
- To judge how something looks or moves, record it: `mise run clip`, then read `clips/<name>-<shot>.jpg`. Software rendering is about one frame a second, so the clip fakes the page's clock and steps it a frame at a time; what you read is true game speed. The checks cannot tell you how the game looks.
- Keep checks short and to the point. A new browser check goes in the suite it belongs to, not in the smoke check, which only answers "is the game broken?". CI runs the smoke check on every push; the full suite is the manual workflow "Browser checks, all of them", which takes a `suite` input to run one suite alone. GitHub's runners draw far slower than a desktop, so a check that reads something short-lived (a rope lasts 3.5 s, a hint 4.5 s) must record it as it happens, in the page, rather than poll for it.
- The Docker build runs `npm test` in its build stage, so a failing test fails the image.

## Conventions

- Dense code: long lines, several statements a line, module-level scratch vectors (`_v`, `_q`) reused instead of allocating in the tick. Match the file you are in.
- Comments say why, in plain sentences. Test names are full sentences describing the behaviour.
- Commit subjects are plain sentences about what changed for the player or the contributor. `[skip ci]` is added by `mise run ship`, and a tagged release commit must not carry it.
- CI (`.github/workflows/ci.yml`) runs unit tests, the short browser check, the Docker build and the desktop launch. A `v*` tag builds installers on three systems and publishes the image.
