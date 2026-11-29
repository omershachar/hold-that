# Contributing

## Layout

```
src/sim/      the rules. No DOM, no renderer, no Math.random. Seeded, fixed 60 Hz step.
              world.js (commands, the tick), physics.js (mass, impulses, spin, folds, swings, grips, the one rule for legs), line.js (the line, the reel, the whip), formation.js (linked blocks), weapons.js (loadouts, the hand), combat.js (flash gun),
              blade.js (cuts, throws, thrown blades, a blade in a suit, a catch, blade on blade; the guard itself is in combat.js), modes.js (arena rules: respawns, flags, waves), ai.js, battles.js
src/net/      the multiplayer wire protocol: snapshots in, mirror worlds out
src/agent/    what an agent sees and does: a pilot's view, HUD and inputs (no MCP code)
src/client/   Three.js renderer, WebAudio, HUD, input, lobby. Reads the world, sends commands. rig.js poses the legs, with no renderer, so tests can too
server/       app.mjs (static files, /api/info, /ws rooms, optional diagnostics), rooms.mjs, serve.mjs (CLI)
mcp/          the MCP server: src/agent exposed as tools, stdio or Streamable HTTP
desktop/      the Electron shell and installer config
public/       icons and the web manifest (copied into dist/ as is). src/client/sw.js is the service worker; the build
              writes the file list into it, so the browser version works offline after one visit
test/         node --test: sim rules, the room server over real sockets, the MCP server over the protocol. helpers.mjs is what they share
tools/        e2e-smoke.cjs (the short browser check: ten checks, half a minute), e2e.cjs (every browser check), e2e-lib.cjs (what the browser checks share: the launch, the waits, a duel in two browsers, and running one file alone), e2e-pad.cjs (the gamepad, on a stubbed pad; e2e.cjs runs it), e2e-touch.cjs (touch input, by real CDP touches; e2e.cjs runs it), e2e-line.cjs (the ropes, cutting them and the whip by real keys and a real room; e2e.cjs runs it), e2e-grab.cjs (grab, swing, slam and Hands by real keys; e2e.cjs runs it), e2e-flow.cjs (endings, lost connections, the lobby, on a server of its own; e2e.cjs runs it), e2e-watch.cjs (watching a room with no seat, by real input from a third browser, a phone and a stubbed pad; e2e.cjs runs it), e2e-view.cjs (the view when the screen changes; e2e.cjs runs it), e2e-render.cjs (how a phone draws at each quality, and auto quality; e2e.cjs runs it), desktop-check.cjs, sim.mjs (balance), icons.cjs, mcp-call.mjs, host.mjs (what `mise run status` prints), netstats.mjs (what `mise run stats` measures), clip.cjs (what `mise run clip` records), advert/ (how the advert was made: scout.cjs logs a bot battle tick by tick without drawing it, scenes.cjs is the shots, film.cjs films one at true speed, edit.sh cuts them together with captions)
```

```
 input ──► command ──► sim.step() ──► events ──► sound / particles / HUD
 (client,   (per tick,    (browser, server,   (queue)
  agent)     sanitized)    test, agent)
```

A command is the only way a person, an agent or a bot touches the world (a bot's brain, `ai.js`, fills in the same command a pilot sends, and `applyCommand` in `world.js` applies it, whoever sent it), and events are the only way the world reports back. Online, the server steps the world and clients keep a mirror of it (see [docs/MULTIPLAYER.md](docs/MULTIPLAYER.md)). Every field of the command, every event, the server's messages and the agent's tools are listed in [docs/API.md](docs/API.md).

## Develop

```bash
npm ci
npm run build && npm start        # http://localhost:8790/, in the foreground, for trying a change
npm run dev                       # Vite on :5173 with hot reload; proxies /api, /ws, /log to a server on :8790
```

Those two are for working on the code. A game other people play on is `mise run up`, and [docs/HOSTING.md](docs/HOSTING.md) is its guide. [mise](https://mise.jdx.dev) is the front door: it installs the Node version this project expects and holds every task of more than one command. Nothing needs it to run, though: the Docker image and the desktop app start the server with `node server/serve.mjs`.

## Check

```bash
npm test                                   # sim, arena modes and physics, multiplayer server, MCP: about 10 s
./node_modules/.bin/playwright install chromium   # once; the repo's own Playwright (npx may fetch a newer one with a different browser build). mise run e2e and mise run check do this themselves
npm run smoke -- http://localhost:8790/    # the short browser check, half a minute: is the game broken?
npm run e2e -- http://localhost:8790/      # every browser check, twenty minutes, against a running server: every arena mode, the blade, two-browser
                                           # multiplayer, a phone in both orientations, offline play (CHROME=<path> to use another browser)
(cd desktop && npm ci && npm run app) && xvfb-run -a node tools/desktop-check.cjs   # the desktop app launches and plays
npm run sim -- 10 1                        # balance: every drill x four commander strategies x seeds, all AI
```

CI runs the unit tests, the short browser check (`npm run smoke`: the game loads, every battle starts, two browsers meet in a room, a phone gets it), the image and the desktop app on every push. Every browser check is the workflow "Browser checks, all of them", run by hand before a release. A tag `v*` builds installers for Windows, macOS and Linux, installs and launches each one on its own OS (Windows: a silent install, a check for the desktop shortcut, then launching the installed game), pushes the server image, and creates the release. A tag with a hyphen (`v0.5.0-rc.1`) makes a pre-release.

## Rooms

`MAPS` and `DEFAULT_MAP` in `src/sim/constants.js` list the rooms; changing `DEFAULT_MAP` is all it takes to change what a new player gets. A map is orthogonal to the battle: `createWorld({ battle, map })`, `?map=sphere` in the address, a room's `config.map` online. The sphere's star fields are `sphereLayout` in `src/sim/battles.js`, its collision is the `*Sphere` and `octa` functions in `physics.js`, and everything it draws is `src/client/sphere.js`, built from code with no image assets. `deepLayout` is The Deep's; a room's size follows the bound world (`setRoomSize`). `MAP=sphere npm run sim` balances them.

## Music

`src/client/score.js` is the music: the chords, the bell line and the pulse as data, `planBar` turning a bar of them into notes as a pure function (so `test/score.test.mjs` can check every pitch against its chord), and a few WebAudio nodes on the music bus (nothing of it goes through the effects' reverb, so the music slider at 0 is silence). It keeps time on the audio clock, two seconds ahead of it, and a bar that comes up late is skipped. `Music.render(seconds, plan, { stall })` plays it through the game's chain with an `OfflineAudioContext`, which is how the browser checks hear it.

## Weapons

`src/sim/weapons.js`: a weapon is an entry in `WEAPONS`, a loadout names the weapons it carries, and `s.hand` is the one drawn. The arms a battle uses are `createWorld({ arms })`.

## Server settings

Environment only (see `server/serve.mjs`): `PORT`, `HOST`, `MULTIPLAYER`, `MAX_ROOMS`, `MAX_CLIENTS`, `ALLOWED_ORIGINS`, `DIAGNOSTICS` (off by default; when on, the page ships its diagnostics log to `POST /log`), `LOGS_TOKEN` (protects `/logs` and `/logs/stream`; a stream reader over 1 MB behind is dropped), `LOG_DIR`, `LOG_MAX_MB`, `LOG_STDOUT`.

## Desktop

```bash
npm run build && cd desktop && npm ci && npm start    # run it
npm run dist                                           # installers for this OS into desktop/release/
```

## Tasks

[mise](https://mise.jdx.dev) sets the Node version, exact in `mise.lock` (`mise lock --bump` moves it), and holds what takes more than one command; `mise tasks` lists them. A single command is an npm script and has no mise name: `npm test`, `npm run dev`, `npm run sim`, `npm run mcp`. `mise run check` runs the unit tests and the short browser check, in about a minute; `mise run check-full` runs every browser check, about twenty minutes. `mise run e2e` builds and uses a server of its own, and `--smoke` keeps it to the short check. Put `CHROME` in `mise.local.toml` if you need another browser binary. A new git worktree is already trusted through the main checkout; it needs its own `mise.local.toml`, which git ignores, and its own `node_modules`.

Shipping, from a clean main: `mise run ship` bumps the patch version, lands it and puts it live with `mise run up`, with no CI. `mise run ship minor --release` also runs CI and tags, which builds the installers. `--check` runs `check` first. `mise run up` only rebuilds and restarts, keeping the image it replaces, and `mise run rollback` puts that one back.

## Clips

`mise run clip` records a bot battle to `clips/<name>.mp4` (git ignores the folder): `--mode`, `--seconds`, and `--shots` from `wide` (the room), `chase` (behind the fastest bot), `close` (round one bot at 4 m, for limbs and poses) and `fp` (the player's view, with the HUD). It needs ffmpeg. A machine with no GPU draws about a frame a second, so the page's clock is faked and moved one frame at a time: the clip plays at true game speed, and recording takes about a minute a second. Beside the video it writes contact sheets, `<name>-overview.jpg` and one `<name>-<shot>.jpg` a shot, twelve frames each, which is how an agent reviews it. `mise run clip --serve` serves the folder on the tailnet address, or on localhost with no tailnet, for six hours.

## Debug hook

`window.__battleroom` exposes the world, the pilot, `step(n)`, `setManual(true)` to freeze real-time stepping, `startBattle(mode, { side })`, `pushDown/pushUp`, `playerFire`, `bladeSlash/bladeThrow`, `openArena`, `freecam([x,y,z], [tx,ty,tz])` (hold the camera somewhere to look at a body from outside; `freecam(null)` to return), `forceFps(60)` (the frame rate auto quality judges, in the real frame loop; `tools/e2e-render.cjs` uses it, since software rendering can't reach 55), and a `stateHash()`. The browser checks drive the game through it.

## Balance

`TUNE` in `src/sim/constants.js` (`arenaAcc`/`arenaCd` for arena bots), `BLADE`, `GUARD` and `FLAG` there too, the arena modes' scores, team sizes and respawn times in `MODES` (`src/sim/battles.js`), and the wave curve in `src/sim/modes.js`. The target: an army left to itself does not win the later drills; your shooting, movement and orders decide them. Check a change with `npm run sim` before and after.
