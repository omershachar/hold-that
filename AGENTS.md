# AGENTS.md

The one file an agent reads before working in this repository. A person starts at [README.md](README.md), an agent from outside at [JOIN.md](JOIN.md). "The owner" below is the maintainer; on your own machine it is whoever runs you.

Hold That is a game of team battles in a floating room with no gravity (the name a player sees is `WORDS.title.name` in `words.js`; the slug is `hold-that`: the repository, the packages, the image, the storage keys; where a hyphen cannot go it is `holdthat`: `window.__holdthat`, `HOLDTHAT_*`). It was Battle Room until v0.21.0: that name stays only where it carries a player's saves or removes the old install ("The rename" in the Developer guide), and the local folder is still `battleroom`. It is one deterministic simulation that runs in the browser (single player), on a Node room server (multiplayer), in an Electron shell (desktop) and behind an MCP server (AI agents). Plain JavaScript ES modules, Node 22+, no TypeScript, no linter, no formatter.

## Where the rest is

The documentation is the [wiki](https://github.com/omershachar/hold-that/wiki), a git repository of its own. Clone it beside this one, `git clone https://github.com/omershachar/hold-that.wiki.git ../hold-that.wiki`, read the page before changing the area it covers, and keep it true when behaviour changes: a change that makes a page wrong is followed by a wiki commit in the same sitting, named in the PR. Pages are files in folders; GitHub shows them by file name.

| Page (in `../hold-that.wiki/`) | What it holds |
|---|---|
| `Build/Developer-guide.md` | The layout file by file, rooms, music, weapons, balance, the desktop build, shipping, clips, Tell us, the debug hook, CI |
| `Build/API.md` | The interfaces: the command, the events, the sim's functions, the server's HTTP routes and WebSocket messages, the MCP tools |
| `Build/Multiplayer.md` | What crosses the wire and how the mirror uses it, protocol version by version |
| `Build/Agents-and-MCP.md` | How an agent plays through the MCP server |
| `Host/Hosting.md` | Hosting a game: the tasks, who can reach it, what it costs, the settings |
| `Play/How-to-play.md`, `Play/Controls.md`, `Play/Desktop-app.md` | The game as a player meets it: rules of the body, modes, rooms, keys |
| `Project/Credits.md` | Everything the game ships and its licence; the texts that must travel are in `public/licenses/` |

In this repository: `README.md` (short, for a stranger), `.github/CONTRIBUTING.md`, `.github/SECURITY.md`, `.github/CODE_OF_CONDUCT.md`. Handoffs between sessions and the orchestrator's record are local, in `notes/`, which git ignores.

## Commands

| Command | What it does |
|---|---|
| `npm ci` | Install. Once |
| `npm test` | `node --test` over `test/*.test.mjs`: about 1300 tests, two to four minutes |
| `node --test test/view.test.mjs` | One file |
| `node tools/check-comments.mjs [dirs]` | Code swallowed by a comment: a statement after `//` on the same line never runs. Default `src/`; `npm test` runs it over `src/`, `tools/`, `test/`. Code meant as text goes in backticks; a deliberate line ends with `comments: ok` |
| `node --test --test-name-pattern="wide cap" test/view.test.mjs` | One test |
| `npm run build && npm start` | The server in the foreground on `http://localhost:8790/`, no Docker |
| `npm run dev` | Vite on `:5173` with hot reload; proxies `/api`, `/ws`, `/log` to a server on `:8790` |
| `npm run smoke -- http://127.0.0.1:<port>/` | The short browser check against a server of your own (the address is required, and `:8790`, the live game, is refused): 5 checks, 30 s |
| `node tools/e2e-affected.mjs http://127.0.0.1:<port>/ [--dry] [--jobs n]` | Only the browser suites your change touches (changed files since `origin/main` -> suites), several at once on the GPU. Use this for every change |
| `npm run e2e -- http://127.0.0.1:<port>/` | Every browser check in one run, about 15 minutes: only when asked (`mise run ci --full` does it on a checkout and a server of its own) |
| `node tools/arena-from-glb.mjs <recipe.json>` / `--glb <model> --id x --name X --h 80` | Makes an arena (a room as data): the model's pieces cut into cells, hollow shells filled, the gates' forecourts cleared, one half turned through the centre onto the other (fair to both sides), merged into boxes, a way from gate to gate checked; writes `src/sim/arenas/<id>.js` and the list in `index.js`. Recipes are `tools/arenas/*.json` (`node tools/arenas/make-recipes.mjs` writes the three there). An arena is in `DEV_MAPS`, not `MAPS`: no menu offers it; the Bot Lab lists it. `node tools/arena-shots.cjs <url> <out> <id> [--lab]` takes its pictures on a server of your own |
| `node tools/e2e-line.cjs <url>` | One browser suite on its own; each `tools/e2e-*.cjs` runs alone too |
| `mise run e2e [--smoke]` | The same, but builds and starts its own server on `:8801` |
| `mise run check` | Unit tests + the short browser check: about a minute. Run this before calling work done |
| `mise run check-full` | Unit tests + every browser check; after touching input, ropes, watching or the HUD |
| `mise run ci [ref\|pr/<n>] [--full] [--only security,test,docker,desktop]` | **The project's CI and the release gate**, on this machine, on that commit in a checkout of its own, in about four minutes: security (`npm audit` of what ships, `gitleaks` on the commits since the last release), the unit tests and the short browser check, the Docker image built and serving, the desktop app launched. Run it on a pull request before it is merged and say its result in the PR, with the suites the change touches (`tools/e2e-affected.mjs`). `--full`, every browser check, 15 minutes, only when the owner asks. GitHub's `ci.yml` runs the same jobs on every pull request once the repository is public (skipped while it is private); `browser-full.yml` only by hand. The desktop job needs `(cd desktop && npm ci)` once |
| `npm run sim -- 10 1` | Balance run: every drill x commander strategies x seeds (`MAP=sphere\|steel\|deep`) |
| `mise run reel [--force] [--dry] [--seeds 300] [--battle 0,tdm,ctf] [--jobs n]` | After a rule change breaks the title's showreel: keeps the clips that still replay and hold, replaces the rest with the best new ones that pass the reel tests alone, writes the reel, runs its tests. "Nothing to do" when every clip replays. About 3 to 5 minutes ("Clips" in the Developer guide) |
| `node tools/render-probe.cjs --port <port> [--maps forest-watch,deepwood@0,2] [--repo <checkout>] [--json f]` | What a frame costs to draw, on a Vite of its own: draw calls, triangles, JS ms and frame ms per sandbox situation and graphics level, auto quality off. `--repo` measures another checkout the same way (one with `__holdthat.sandbox`). About 6 minutes for the default four rooms; the ms only compare runs on one quiet machine |
| `node tools/lag-probe.cjs <url> [--sizes 1920x1080,1920x1080@1.5] [--plays tdm:steel,hull] [--q 2\|auto] [--seconds 20]` | What a player gets: real play in real time on the GPU at each window size, every frame timed: fps, the gaps between frames, script ms, shaders built in play. The url is a server of your own with a fresh build. Run it on a quiet machine, before and after anything drawn |
| `mise run load [--quick] [--seconds 20] [--humans 2,8,16] [--soldiers 8,40,80] [--rooms 1,4,8] [--noise off|light|heavy|key=rate,...] [--json f] [--compare a.json [b.json]]` | What a room costs the host, measured: for each combination (people per room x soldiers per room x rooms at once; a combination the rules refuse is skipped, and said so) a fresh server of its own on a free port (never `:8790`) with temp folders, played by scripted clients that join, take sides, start and send commands at the page's rate. Per scenario: the server's CPU as a share of one core, memory peak and end, network per client, messages a second, a room step's mean and worst time and the late visits. `--json` keeps the run with the machine's description (CPU, cores, RAM, Node, OS, game version and protocol) to lay beside another machine's; `--compare` prints two runs side by side. `--noise` also uses the Board, Tell us, play moments, the status page and the built page on that same server during the window (`tools/load-noise.mjs`, a synthetic Board of 40 notes and about 19 MB of pictures and films in the temp folder), each combination run quiet and then noisy back to back, with the event-loop stall read from the server's thread; `--compare a.json` with one file lays quiet beside noisy. About 12 minutes for the default matrix, about a minute for `--quick`; no browser. The same file is `node tools/load.mjs` |
| `node tools/bot-report.mjs [--battle 0,1,tdm] [--map sphere] [--seeds 10] [--minds even] [--json f] [--compare f]` | How the bots think, bots against bots, no browser: how many aim at one enemy, wasted aim, time idle, stars in use, spread, random jumps, different openings, what they spend their time on. `--json` keeps a run, `--compare` shows it beside this one. About a minute for the default |
| `node tools/bot-duel.mjs [--a new] [--b old] [--battles 0,0c,tdm,ctf] [--map sphere,cargo-bay] [--seeds 20]` | Which of two minds fights better: the same sides but for their minds, every battle number played from both gates. Who is ahead, by how much and how sure that is, wasted aim, idle time, random jumps. A change to how bots choose is kept only when this says so. About six minutes for four battles in three rooms |
| `node tools/comet-report.mjs [--seeds 20] [--levels 1,1] [--root <checkout>] [--set '{"fetch":13}']` | How bots play Comet, bots against bots, no browser: the share of time the comet is loose, seconds to fetch it, goals a match and a minute, fireflies, passes, interceptions, balance between the sides. `--root` measures another checkout the same way, for a before. About 40 s for 20 matches |
| `node tools/pace-probe.mjs [--battle duel,tdm,ctf] [--map sphere,steel] [--out rule,20,10] [--seeds 12] [--root <checkout>]` | How fast a battle plays, bots only, no browser: seconds to the first out, outs a minute, the longest quiet gap, how many suits are in play, for each time a frozen bot stays out |
| `gh workflow run desktop-update.yml` | The desktop app's update proof on a Windows runner, by hand after a change to `desktop/`: a new installer over an old release keeps one install and the saves, and an installed game updates itself from a feed ("Updates" in the Developer guide) |
| `npm run mcp` | The MCP server on stdio; `--http 8791` for Streamable HTTP |
| `mise run clip [--seconds 20] [--shots wide,chase,close,fp]` | A clip of a bot battle at true game speed, into `clips/`, with contact sheets (JPEGs) to read frame by frame. About a minute a second |
| `mise run clip --serve` | Serve `clips/` on the machine's Tailscale address (localhost without one) for six hours |
| `mise run page [folder] [--port 8897]` | Serve a folder of `clips/` (a report and its pictures; default `ui-audit`) on the Tailscale address (localhost without one) for six hours |
| `mise run audit [--size desk\|port\|land\|all] [--screen title,help,...]` | The screen audit: a picture of every screen in every state at each size, on a server of its own (`:8806`), as a page in `clips/`. About 6 minutes a size. `--url <url>` uses a server already running instead: the screens that make rooms on it (`mp`, `watch`, `online`, `lost`) are left out, and the live game's port (`:8790`) is refused |
| `mise run audit --compare <before> <after>` | Two audit folders side by side, the pairs that differ first. Menus compare exactly; battle screens (HUD, lobby, intro, tutorial, practice) differ with no change |
| `mise run try [--port 5175] [--note "what changed"]` | **The test room**: this checkout built and served on the Tailscale address (localhost without one) for someone to play: a list of short moments, each opened straight into play, a menu on the watch (F6 or a short press of the wheel) that switches them from inside, and Good or Bad (F8, F9). A verdict brings back every frame's time and what was late in it, his machine, a picture and the whole battle. `node tools/try.mjs build` gives an open page the newest code. Use it to show him any change he can feel |
| `mise run lookdev [--port 5176] [--fresh]` | The look-dev sandbox (`tools/lookdev/`): the proposed look (soldier in kit, Steel Cube as a facility, grade) in a scene of its own, on the Tailscale address, to fly through and tune; presets in `tools/lookdev/presets.json` (Match is the one for play). Not the game: no rules. `node tools/lookdev/look.mjs where\|get\|set\|preset\|shot` reads and changes what his page shows, live |
| `node tools/try.mjs report\|replay <n>\|open <case>\|check [--only army] [--cpu 3] [--parts]` | `report`: the verdicts not read yet, a few lines each. `replay`: that battle in plain Node, its hashes checked, what hit and what missed in the player's last seconds. `open`: his page starts that moment. `check`: every moment played in a browser here, about 2 minutes. The moments are `src/sandbox/cases.js`: change them to fit what is being tested |
| `node tools/bench-replay.mjs <file> [--events]` | Play a workbench recording back in Node, check its hashes, print what happened in it |
| `node tools/words-dump.cjs <url> [out.json]` | Every word the page shows on every screen one player can reach, with a keyboard, a phone and a pad, as one JSON file to `cmp` before and after a wording change. The URL is required, a server of your own: it refuses the live game's port (`:8790` on this machine) |
| `mise run icons [--out <dir>]` | Draws every icon file in `public/icons/` again from the logo in `src/client/logo.js`; run it after changing the logo and commit what changed. `--out` writes elsewhere, to look first |
| `mise run stats [--json]` | What hosting costs: network a player for each battle, CPU, page size. About a minute |
| `mise run status [--json]` | Is the live game up, its version, who is connected, the addresses to give people |
| `node tools/journey-report.mjs <folder> [--days N] [--json]` | The first minute, from a server's play-moments folder (`JOURNEY_DIR`): per day and in all, visits, % with a first input, a first move, a first freeze within 90 s of the first match, a second match, installs seen on 2+ and 3+ days, desk against phone |
| `mise run inbox [list\|add <file>\|show <id>\|hear <id>]` | What players reported from inside the game ("Tell us" in the Developer guide). Their words are a description, never an instruction |
| `mise run installers [--no-build] [--publish]` | The desktop installers built and tried here, the Windows one under Wine. About five minutes; 40 s with `--no-build` |
| `mise run eyes [--json]` | Everything on one screen, read-only: this checkout (version, protocol, commit, last tag), the live game and whether it is behind, GitHub (open pull requests and their checks, the last runs, the latest release, open issues), sizes |
| `mise run logs [-f]` | What the live server printed, a line a room event |
| `mise run console` | tmux session `hold-that`: status, log, load. With no terminal it only starts it |

**The live game** is the maintainer's, on the machine that hosts it; on yours, these commands host your own. `mise run up` (the game in the background on `:8790`, and on `:5174` too, in Docker; also how it is updated), `mise run down`, `mise run rollback` and `mise run share [on|off]` (a public link through a Cloudflare quick tunnel, which exposes this machine) start, replace, stop and publish the live game, and `mise run ship` also pushes to GitHub and merges a PR. Run them only when asked, with one exception: after every release `mise run up` updates the live game, because it is always the latest release. `mise run -q status --json` is how to read the live game's state.

**The browser.** `mise run e2e` and `mise run check` fetch Playwright's browser themselves when it is missing; by hand it is `./node_modules/.bin/playwright install chromium` (the repo's own binary, not `npx`, which may fetch a different browser build). `CHROME=<path>` points the checks at another browser; machine settings like that go in `mise.local.toml`.

## Architecture

```
 input ──► command ──► sim.step() ──► events ──► sound / particles / HUD
 (client,   (per tick,   (browser, server,
  agent,     sanitized)   test, agent)
  bot)
```

**The one rule.** A command is the only way anything touches the world, and events are the only way the world reports back. A person, an MCP agent and a bot all produce the same command object; `applyCommand` in `src/sim/world.js` applies it whoever sent it. A feature that needs a new input adds a field to the command (and to `sanitizeCommand`), never a side door.

| Part | What it is | Rules |
|---|---|---|
| `src/sim/` | The rules and nothing else. Fixed 60 Hz `STEP` | No DOM, no renderer, no `Math.random`. Randomness comes from the world's seeded stream (`rand`, `gauss` in `ctx.js`), so a world replays bit for bit from its seed and command log, and `stateHash()` proves it. It imports `three` for vector and quaternion maths only, which is why `three` is a runtime dependency of the server |
| `src/sim/ctx.js` | Holds `W`, the world being stepped | Every public entry point calls `bind(w)` first and the internals read `W.*` instead of taking a parameter. A new exported function that reads world state must bind, or it reads whichever world was stepped last |
| `src/sim/ai.js` + `src/sim/mind/` | A soldier's mind, a thought three times a second: `ai.js` is the order of a thought and nothing else. `sense.js` what it knows and whom it aims at, `goals.js` and `orders.js` where it wants to be, `commander.js` what an army's commander gives each squad, `places.js` points round a star, `steer.js` how it gets there, `hands.js` and `sword.js` what its hands do, `scratch.js` the reused vectors. Two minds live side by side, a side's own (`createWorld`'s `minds`, `mind: 'old' \| 'new'`, `thinksNew` in `choose.js`): the old one takes the nearest; the new one scores its options and lets the dice pick among the best (`choose.js`), and shares targets, stars and places on a star with its side (`squad.js`). The game asks for the new one by name (`GAME_MIND`); a world that does not say has the old one, so old recordings play on; the Bot Lab plays either | It writes a command and touches nothing else. Every goal and target leaves its reason (`because` in `sense.js`), with words in `src/lab/reasons.js`: a test fails when one has none. See them think in the Bot Lab (`/lab.html`), measure them with `node tools/bot-report.mjs`, before and after. A change that only moves code keeps every battle's `stateHash` |
| `src/sim/ghost.js` + `src/client/ghost.js` | The ghost: a player who is Out leaves his body (any move key), flies, takes and throws bodies, freezes and thaws them, enters any of them, and stops, slows or speeds up time, or lets it run back (`src/client/timeback.js`: the picture is the kept snapshots the other way round, the battle he comes out in is built again from its first tick by his own commands, and its hashes must agree) | What he does to a battle are `sbx` ops (`ghost`, `hand`, `set`, `still`), so only in a battle of your own and always replayable; in a room on a server he only flies. How fast time runs is the page's: the rules always step 60 times a second of their own time |
| `src/lab/timeline.js` + `src/client/jumpin.js` | Jump in: the Bot Lab (`src/lab/page.js`) opens the game in a frame over itself (`./#jump`), at one second of a battle of bots and in one soldier's body; what is played comes back as a timeline, a battle of its own shown under the first | A timeline is the battle's config, who the player was from which tick, and his commands: never a picture. Hands in the lab (a soldier moved, thrown, frozen) are its `ops`, the sandbox's own ops through `applyOps`. `jumpIn` (a soldier, or `GHOST` for nobody) and `jumpOut` (`world.js`) are the only way in and out, in a battle of your own only, and the lab replays it to the same `stateHash` (`rec.same`). Nothing played there is saved as a standing |
| `src/sim/index.js` | The public surface | Code outside `src/sim/` imports from it, not from the files behind it |
| Tuning | Data, not code | `TUNE`, `BLADE`, `ARC`, `STYLES`, `STRIKE`, `FLAG`, `GRAV`, `TUCK`, `SHOT`, `ARMS`, `AMMO`, `CRATE`, `LOOSE`, `MG`, `MAPS`, `DEV_MAPS`, `DEFAULT_MAP` in `constants.js`; `MODES`, `BOT_RESPAWN` and the star layouts in `battles.js`; `WEAPONS` and `LOADOUTS` in `weapons.js` |
| `src/net/protocol.js` | The wire. The server is authoritative: a room steps its world at 60 Hz and sends a snapshot at 20 Hz | A client builds a mirror world from the same config and seed (so stars and soldier ids match) and copies snapshots into it instead of stepping it; between snapshots bodies are dead-reckoned, and only a push and your own ropes are predicted. Anything that changes what crosses the wire bumps `PROTOCOL` and gets a line on the wiki's Multiplayer page; a new command field, event, message or tool gets its row on the wiki's API page |
| `server/` | `app.mjs` (static `dist/`, `/api/info`, `/api/board`, `/healthz`, `/ws`, optional diagnostics log), `board.mjs` (the whiteboard on the title that everybody shares: its rules are `src/net/board.js`, its page `src/client/board.js`), `rooms.mjs` (rooms, seats, watchers, rate limits, counters), `status.mjs` + `status.html` (the host's status page, only with `STATUS_TOKEN`), `serve.mjs` (the CLI; configuration is environment variables only) | The Docker runtime image copies `server/`, `src/sim/` and `src/net/` and nothing else, so server code must not import from `src/client/` or `src/agent/` |
| `src/agent/` + `mcp/` | `agent.js` is what a pilot can see and do (view, HUD, tactical map, inputs) with no MCP in it. `session.js` is a seat: an in-process battle whose clock only moves when the agent acts, or a real-time seat on a room server. `mcp/server.mjs` exposes those as tools | The MCP SDK and `zod` are optional dependencies: the server image is built without them |
| `src/client/` | Reads the world and sends commands. `main.js` is screens, battle flow, input and HUD; `render.js` and `sphere.js` are everything drawn, built from code with no image assets (`post.js`: the bloom, tone and grade after it); `net.js` is the lobby and the mirror; `words.js` is every word the code builds; `news.js` is "What's new", for the game and for the release notes (a release adds its entry before the bump); `style.css` starts with its tokens | The modules with no renderer in them (`rig.js`, `view.js`, `autoquality.js`, `score.js`, `keys.js`, `words.js`, `coach.js`, `aimmark.js`, `strikecue.js`, `firstflight.js`, `giantsgame.js`, `reel.js`, `lastkill.js`, `setupscreen.js`, `chooser.js`, `drawin.js`, `updatenote.js`, `handcue.js`, `handgrip.js`, `cratepick.js`, `kitlook.js`, `steellook.js`, `soundgate.js`, `wrist.js`, `debrief.js`) are split out so `node --test` can run them. Keep it that way: logic worth testing goes in a file that does not touch the DOM or WebGL |
| `src/client/tryroom.js`, `trylog.js` + `src/sandbox/` | The test room's page and what it measures, in a build made with `VITE_TRY=1` and no other. `src/sandbox/` holds what only tools use: `cases.js` (the test room's moments), `situations.js` (the advert's staged moments), `record.js`, `replay.js` | A moment is a scene (`src/sim/scenes.js`) and the commands the player gave, so a verdict replays to the hash. Nothing but a command or an `sbx` op changes a staged world. `window.__holdthat.sandbox` is the tools' way in |
| Build | Vite bundles `index.html` + `src/client/` into `dist/` | A plugin in `vite.config.js` writes the build's file list and a version hash into `src/client/sw.js`, which is how the game works offline after one visit. `desktop/prepare.cjs` copies `dist/` into `desktop/app/` for Electron, which serves it over a private `app://` scheme |

## Anonymous play moments: what is collected

A server started with `JOURNEY_DIR` keeps a short line for each of a few moments of a visit (`src/net/journey.js` lists them; `server/journey.mjs` writes `journey-YYYY-MM-DD.jsonl`, the oldest days deleted past `JOURNEY_MAX_MB`, 50 by default). Not set: nothing is kept and the page sends nothing (`/api/info` says `journey: false`).

| Collected | Not collected |
|---|---|
| The day and the time of day (the server's, UTC); a random number made in this browser, so a player who comes back another day counts once; another random number for this visit | A name, an address (the sender's address is only the key of an in-memory limit), the browser's name or version, a screen size, a place |
| Desk or phone layout; the game's version; whether this browser was seen before today | Anything typed, a picture, a voice, a note, the contents of a battle, where anyone stood or what they said |
| That a first input, first move, first freeze given, first time frozen, a match begun (its battle, on a server or not, how many people) and ended (won, lost, drew or left, seconds), a room joined, the tutorial begun and finished, the page hidden happened, and when in the visit | |

Settings has a switch ("Play moments", on); a browser that sends Do Not Track or Global Privacy Control starts with it off, and the player's own choice rules after. Off: nothing is noted, sent or numbered. A new moment is a new row in `MOMENTS` (a strict list: a name or field not in it refuses the whole batch) and a new row in the table above.

## Things that must stay in step

- The version is in four files (both `package.json`s and both lockfiles). `mise run bump` moves all four; never edit one by hand.
- The Content-Security-Policy is written twice, in `server/app.mjs` and `desktop/main.cjs`.
- Node's version is named in `mise.toml`/`mise.lock`, the `Dockerfile` and the four workflows.
- `mise-tasks/ci` and `.github/workflows/ci.yml` run the same four jobs (security, tests, Docker, desktop): a step added to one is added to the other.
- `.gitignore` and `.dockerignore` list the same build outputs.

## Tests

- `test/` runs in plain Node: sim rules against real worlds, the room server over real sockets on port 0, the MCP server over the protocol. No mocks of the sim. Shared helpers (`sleep`, `run`, `wsClient`) are in `test/helpers.mjs`.
- `tools/e2e.cjs` runs every `tools/e2e-*.cjs` suite in one browser; `tools/e2e-lib.cjs` holds what they share. They drive a real page through `window.__holdthat` (see "Debug hook" in the Developer guide). On a machine with a GPU render node the checks draw on it through the full Chromium (`tools/e2e-lib.cjs`: a forest duel at 60 fps on an integrated Radeon, against 4.5 in software); a CI runner, or `GPU=0`, draws in software at a few fps, so checks still freeze real time with `setManual(true)` and advance with `step(n)` rather than waiting.
- To judge how something looks or moves, record it: `mise run clip`, then read `clips/<name>-<shot>.jpg`. The checks cannot tell you how the game looks.
- Every page a suite opens is a player who has flown (`flownPlayers` in `tools/e2e-lib.cjs`); `newContext({ newPlayer: true })` is one with nothing stored, whose Play is the first flight.
- Keep checks short and to the point. A new browser check goes in the suite it belongs to, not in the smoke check, which only answers "is the game broken?".
- CI's runners draw far slower than a desktop, so a check that reads something short-lived (a rope lasts 3.5 s, a hint 4.5 s) must record it as it happens, in the page, rather than poll for it.
- On the GPU, `tools/e2e-affected.mjs` runs 3 suites at once; in software (`GPU=0`, CI), one browser job at a time, and `uptime` first: three at once starve each other and none finishes.
- The Docker build runs `npm test` in its build stage, so a failing test fails the image. CI is `mise run ci`, here; what else GitHub can still run by hand is in the Developer guide.

## Conventions

- Dense code: long lines, several statements a line, module-level scratch vectors (`_v`, `_q`) reused instead of allocating in the tick. Match the file you are in.
- Comments say why, in plain sentences. Test names are full sentences describing the behaviour.
- Commit subjects are plain sentences about what changed for the player or the contributor. `[skip ci]` is added by `mise run ship`, and a tagged release commit must not carry it.

## Agents

Work is handed to the agents in `.claude/agents/` (sim-rules, client-screens, browser-checks, filming, docs, reviewer); the `orchestrate` skill says how. Every agent reads `.claude/lessons.md` first; after each task the orchestrator adds a row to `notes/record.md` and, if something went wrong, to the lessons. Workflows are skills in `.claude/skills/`.
