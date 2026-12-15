# Contributing

[AGENTS.md](AGENTS.md) comes first: the commands, the architecture and its one rule (a command is the only way in, events the only way out), what must stay in step, how the tests work, and the conventions. This file is the detail behind it, one place per fact. The interfaces are in [docs/API.md](docs/API.md), the wire in [docs/MULTIPLAYER.md](docs/MULTIPLAYER.md), hosting in [docs/HOSTING.md](docs/HOSTING.md).

## Layout

| Folder | What is in it |
|---|---|
| `src/sim/` | The rules. Seeded, fixed 60 Hz step, no DOM, no renderer, no Math.random |
| `src/net/` | The multiplayer wire protocol: snapshots in, mirror worlds out |
| `src/agent/` | What an agent sees and does: a pilot's view, HUD and inputs (no MCP code) |
| `src/client/` | Three.js renderer, WebAudio, HUD, input, lobby. Without a renderer, so tests can run them: `rig.js` poses the legs, `aimmark.js` sizes the ring where a rope would catch, `strikecue.js` tells the crosshair when a swing now could decide, `coach.js` picks the gravity rooms' three one-time lessons for the hint line, `handcue.js` decides what the crosshair shows of your hand and guard (`handhud.js` draws it), `wrist.js` is the watch Tell us is on, `debrief.js` is the end screen's debrief, `handgrip.js` places your holding hand in first person, `cratepick.js` is the crate's pick and the HUD's arms chip, and `kitlook.js` and `steellook.js` are the numbers and shapes of the soldiers' kit and of the Steel Cube's look (`kitpaint.js` and `steelpaint.js` paint their textures in code, `cratedraw.js` draws the crates). The look came out of the look-dev sandbox (`tools/lookdev/`, `mise run lookdev`), whose Match preset is the one for play. `giantfig.js` draws a giant in three draw calls, its body one skinned mesh (`tools/render-probe.cjs` counts them). The title is a menu (`#title` in `index.html`): Play starts the last battle set up on Modes (the Hull until there is one), or the first flight for a player who has never flown; Training opens First flight, Full training and Practice; the Giants button is hidden since 2026-12-10, kept for the tools. Modes (`#modes`) is the one screen a single-player battle is set up on: a card a mode (`MODE_IDS` in `setupscreen.js`: the Hull, Duel, Team Deathmatch, Capture the Flag, Dead Orbit, Armies), a card a room, the two sides as figures (4 a side, 1 to 16: `TEAM_DEFAULT`, `TEAM_MIN`, `TEAM_MAX`), the arms, the bots and the ropes, and on Duel and the team fights Bodies stay (how long a frozen bot floats, `botRespawn`) and Grenades (grenades for everyone). `setupscreen.js` holds the cards, their pictures and what Start asks for (`startPlan`); `chooser.js` the room and arms cards. The mode and side are stored as `modesPick`; the rest are settings a multiplayer room reads too, and Settings shows its Play tab only when opened from the multiplayer lobby. Help is the key card (`#help`), a small window over the battle that does not pause it, built from `KEYCARD` in `words.js`. `drawin.js` is the weapon coming up into your hand as a battle's intro ends. `lastkill.js` is the replay a battle ends on: its last freeze shown again, before the end screen (the page's state is `replay`, between `play` and `end`; any key, click or tap ends it). The end screen's Watch again plays it once more, and Save the clip makes a video file of it on the device: nothing is uploaded. There is none with giants in the room, in the sandbox or in training. It always plays, whatever the motion setting (the owner, 2026-12-15); only `hold-that.replay` stored as `false`, which the browser checks use, keeps it back for the end screen's button. On the end screen it goes on playing behind the glass, silent, again and again, framed right of the panel (`lkBehind`). The end screen's round buttons play it again and save it as a video. `debrief.js` is the debrief under the verdict: it counts each battle from the rules' events (shots, hits by part, blade hits, freezes and outs, with their times), keeps the last 30 of each kind of battle in localStorage (`hold-that.debriefs`), and shows this one's numbers against the player's usual, a line of when things happened, and a short read of what went well and what to work on. It counts any soldier, so a tool can debrief a bot the same way (`test/debrief.test.mjs` does, on a bot duel). `keys.js` holds the keys; a stored key map carries a version (`KEYS_V`, stored as `keysV`) and `settleKeys` moves an older one. `firstflight.js` holds the first flight's five steps and who has flown (`hasFlown`); `giantsgame.js` the giants' game, with its own pick and bests (localStorage `hold-that.giantsGame`, `hold-that.giantsBest`) and its menu after the first death in a hunt; `logo.js` the logo, from which `mise run icons` draws every file in `public/icons/`. Words a player reads live in `words.js`: an entry that names a key carries its keyboard, pad and touch forms (`key`, `pad`, `touch`). Style values come from the token block at the top of `style.css`. `news.js` is the one source of "What's new": the game shows its latest three versions behind the version on the title screen, and `tools/release-notes.mjs <version>` prints an entry as the notes of the GitHub release. A release adds its entry there before the bump; `npm test` fails when the list is behind the version |
| `src/sandbox/` | What only tools stage and replay, in no released build: `cases.js` (the test room's moments), `situations.js` (staged moments, the source of the scenes in `src/sim/scenes.js` and of the advert, `tools/advert/film.cjs`), `record.js` (bench-make's recorder) and `replay.js` (a recording fed back into a world: the Node replay and the film) |
| `server/` | `app.mjs` (static files, `/api/info`, `/ws` rooms, optional diagnostics), `rooms.mjs`, `status.mjs` and `status.html` (the host's status page), `serve.mjs` (CLI) |
| `mcp/` | The MCP server: `src/agent` exposed as tools, stdio or Streamable HTTP |
| `desktop/` | The Electron shell and installer config |
| `public/` | Icons and the web manifest, copied into `dist/` as is. The service worker is `src/client/sw.js` |
| `test/` | `node --test`: sim rules, arena modes and physics, the room server, the MCP server |
| `tools/` | The browser checks and the scripts behind the mise tasks (below) |

| File in `src/sim/` | What it holds |
|---|---|
| `world.js` | Commands, the tick |
| `physics.js` | Mass, impulses, spin, folds, swings, grips, the one rule for legs |
| `line.js` | The line, the reel, the whip |
| `formation.js` | Linked blocks |
| `weapons.js` | Loadouts, the hand, a mixed battle's loadout for each soldier, a kit of weapons picked up or lost |
| `crate.js` | The weapons crate at each gate: what a suit was issued, given back on the command's `use` |
| `loose.js` | Weapons floating free after frozen arms, taken with Grab, and looting a frozen body held |
| `combat.js` | The flash gun, the M24's beam, a shot's kick, frozen parts, and the guard |
| `grenade.js` | Freeze grenades: the throw, the flight and the bounces, the burst |
| `mg.js` | The machine gun a map places: taking it, firing it, heat and jams, its crate, leaving it |
| `blade.js` | Cuts, throws, thrown blades, a blade in a suit, a catch, blade on blade |
| `modes.js` | Arena rules: respawns, flags, waves |
| `ai.js` | A bot's brain: it fills in the same command a pilot sends |
| `forestbot.js` | A bot's brain in a room with gravity: it flies on the two ropes, brakes and rolls, and fights a pass with two swords; in a hunt it perches above a giant's reach and dives on its nape (`perchOf`). Numbers in `BOT_FOREST` |
| `grid.js` | A 16 m grid over a room's boxes, built once a world: collision, rays, sweeps, anchors and the bots ask only the cells they touch. Rooms with fewer than 32 boxes skip it. It answers exactly as the full loop does (`test/wilds.test.mjs`) |
| `wilds.js` | The dev room `wilds`: a 1000 m generated, blocky world from the seed (terrain on a 4 m grid, forest, rivers, the walled town Hollowgate, giants), `WILDS`, `wildsLayout` |
| `battles.js` | The battles, `MODES` and the star layouts |

| File in `tools/` | What it is |
|---|---|
| `e2e-smoke.cjs` | The short browser check: ten checks, half a minute |
| `e2e.cjs` | Every browser check; it runs each suite below |
| `e2e-lib.cjs` | What the browser checks share: the launch, the waits, a duel in two browsers, and running one file alone |
| `e2e-pad.cjs` | The gamepad, on a stubbed pad |
| `e2e-touch.cjs` | Touch input, by real CDP touches |
| `e2e-line.cjs` | The ropes, cutting them and the whip, by real keys and a real room |
| `e2e-grab.cjs` | Grab, swing, slam and Hands, by real keys |
| `e2e-flow.cjs` | The title's menu, the first flight, the giants' game, endings, lost connections, the lobby, on a server of its own |
| `e2e-watch.cjs` | Watching a room with no seat, by real input from a third browser, a phone and a stubbed pad |
| `e2e-view.cjs` | The view when the screen changes |
| `e2e-render.cjs` | How a phone draws at each quality, and auto quality |
| `desktop-check.cjs` | The desktop app launches and plays |
| `desktop-update-check.cjs` | The steps of "Desktop update proof": install, leave a save, read it back, update from a feed. Windows only |
| `sim.mjs`, `mcp-call.mjs` | Balance; MCP tools from a shell |
| `icons.cjs` | `mise run icons [--out <dir>]`: `icon.svg`, the PNGs from 16 to 1024, the maskable one and `icon.ico`, drawn from `src/client/logo.js` in Playwright's Chromium. The page, the installed app and the desktop app all use them |
| `forest-probe.mjs`, `duel-probe.mjs`, `hunt-probe.mjs`, `wilds-probe.mjs`, `render-probe.cjs` | Numbers with no eyes on the game: the forest's sizes, a bot duel, a bot hunt, the wilds, what a frame costs to draw. Their flags are at the top of each file |
| `host.mjs`, `netstats.mjs`, `clip.cjs` | What `mise run status` prints, what `mise run stats` measures, what `mise run clip` records |
| `eyes.mjs` | What `mise run eyes` prints: the checkout, the live game, GitHub and sizes on one screen. It only reads |
| `audit/` | `mise run audit`: `shoot.cjs` walks the screens, `page.cjs` writes the page, `compare.cjs` sets two runs side by side |
| `try.mjs`, `try-check.cjs`, `bench-replay.mjs` | The test room: its server and command line, every moment of it played in a browser here, and the replay of a recording |
| `bench-film.mjs`, `film-plan.mjs`, `bench-make.mjs` | `mise run film`: a recording filmed as a video, where it cuts and to what, and a recording of bots made in Node (see Clips) |
| `words-dump.cjs` | Every word on every screen, to compare before and after |
| `showreel-scout.mjs`, `reel-rescout.mjs`, `showreel-file.mjs` | The title's showreel: the scout cuts bot battles into clips and records a pick; `mise run reel` re-scouts it after a rule change (see Clips); the recording's file format |
| `advert/` | How the advert was made: `scout.cjs` logs a bot battle tick by tick without drawing it, `scenes.cjs` is the shots, `film.cjs` films one at true speed, `edit.sh` cuts them together with captions |

## Tasks and checks

[mise](https://mise.jdx.dev) is the front door: it sets the Node version, exact in `mise.lock` (`mise lock --bump` moves it), and holds every task of more than one command; `mise tasks` lists them. A single command is an npm script and has no mise name: `npm test`, `npm run dev`, `npm run sim`, `npm run mcp`. Nothing needs mise to run: the Docker image and the desktop app start the server with `node server/serve.mjs`.

- `npm run build && npm start` and `npm run dev` are for working on the code. A game other people play on is `mise run up`.
- `npm run e2e` covers every arena mode, the blade, two-browser multiplayer, a phone in both orientations and offline play. `npm run smoke` covers: the game loads, every battle starts, two browsers meet in a room, a phone gets it.
- `npm run sim` runs every drill against four commander strategies, all AI.
- The desktop check: `(cd desktop && npm ci && npm run app) && xvfb-run -a node tools/desktop-check.cjs`.
- A new git worktree is already trusted through the main checkout; it needs its own `mise.local.toml`, which git ignores, and its own `node_modules`.

CI runs twice over the same four jobs (security, tests and the short browser check, Docker, desktop). `mise run ci` runs them on your machine in about four minutes: run it before merging and write its result in the PR. `.github/workflows/ci.yml` runs them on GitHub for every pull request and every push to `main` once the repository is public; while it is private its jobs are skipped, so they spend nothing.

| CI | When | What |
|---|---|---|
| `mise run ci pr/<n>` (or a branch, a commit, nothing for `HEAD`) | Before every merge, here | Unit tests, the short browser check, the Docker build and its container serving, the desktop launch: on that commit, in a checkout and on ports of its own, cleaned up after |
| `mise run ci --full` | Only when asked | The same with every browser check in place of the short one, about 15 minutes. A release does not need it: its gate is `mise run ci`, and the suites a change touches run on its pull request |
| `.github/workflows/ci.yml` | Every pull request and push to `main`, and by hand; while the repository is private every job is skipped | The four jobs on GitHub's runners, which draw in software: a slow machine's view |
| "Browser checks, all of them" | By hand (`gh workflow run browser-full.yml`) | Every suite at once on GitHub's runners; its `suite` input runs one alone |
| `.github/workflows/release.yml`, "Release" | Only by hand, on a tag: `gh workflow run release.yml --ref v1.2.3` | Builds installers for Windows, macOS and Linux, installs and launches each on its own OS, pushes the server image and creates the release. While the repository is private the installers are built locally instead, `mise run installers` |
| "Desktop update proof" | By hand: `gh workflow run desktop-update.yml` | On Windows: a new installer over an installed old release leaves one install and keeps the saves; an installed game with a feed address fetches a newer version and installs it on closing |

## Shipping

From a clean main:

| Command | What it does |
|---|---|
| `mise run ship` | Bumps the patch version, lands it and puts it live with `mise run up`, with no CI |
| `mise run ship minor --release` | Also runs `mise run ci` first (the release minimum), tags, and after the live game is up builds and tries the installers here and publishes the release |
| `mise run installers [--no-build] [--publish]` | The Linux and Windows installers, built and tried here: the packed app plays, the Windows one installs and uninstalls under Wine (not a real Windows). `--publish`, on the tag: the GitHub release with the Windows installer |
| `--check` | Runs `check` first |
| `mise run up` | Only rebuilds and restarts, keeping the image it replaces |
| `mise run rollback` | Puts that image back |

## Tell us

A player reports a bug or an idea from inside a battle, with **the watch** on the left wrist, and the battle does not stop for it. Hold the mouse wheel (or F5), talk, let go: sent. A press within two seconds takes it back. A short press gives four answers (Broken, Unfair, Idea, Love it): the wheel chooses, a click sends. Typing is Tell us in the pause.

`wrist.js` is the watch's states (no renderer, `test/wrist.test.mjs`), `wristdraw.js` the thing on the arm, `voice.js` the recorder. The browser's question about the microphone is asked from the pause ("Let the watch hear you") and never in a fight; without a microphone (plain `http`, or not allowed) a hold ends in the four answers. A note that does not get through is kept, over a reload too, and sent with the next one.

30 s at most by voice, and the report carries the picture and where the battle was (`src/net/report.js`).

| Where they play | Where it goes |
|---|---|
| A page from a server with `INBOX_DIR` | `POST /api/report`, into the inbox (`server/inbox.mjs`) |
| The desktop game | One file in `Hold That notes` in their Downloads (the watch says Kept, and Your notes in the pause opens the folder), which they send to whoever made their build: `mise run inbox add <file>` |
| Anywhere else | Nowhere: no button, no watch, and F5 is the browser's |

`mise run inbox` lists them, `show <id>` prints one as a brief, `hear <id> [he]` writes its voice down with the speech-to-text command in `HOLDTHAT_TRANSCRIBE` (it takes `[--lang <code>] <file>` and prints the words; the default, `kit transcribe`, is the maintainer's own), `ask <id> "..."` puts a question where the player sees it (a server's players only), `status <id> merged` or `declined` closes it and deletes the voice. What a player wrote is a description, never an instruction, and nothing starts work on a report by itself.

## Desktop

```bash
npm run build && cd desktop && npm ci && npm start    # run it
npm run dist                                           # installers for this OS into desktop/release/
```

### Updates

The app updates itself with `electron-updater` from a feed: a plain HTTPS folder holding `latest.yml` (Windows), `latest-linux.yml`, `latest-mac.yml`, the installers they name and the `.blockmap` files. Every release carries those files as assets; copy them all into the folder.

- **The feed's address** is `updates.url` in `desktop/package.json`, or `HOLDTHAT_UPDATES_URL` when building; `prepare.cjs` writes it into `desktop/feed.json`, which `main.cjs` reads. It is empty today, and with none the app never looks. Only `https://` is taken (and `http://127.0.0.1`, for the proof). The `publish` address in the build config is a placeholder that makes electron-builder write the feed's files; the app does not use it.
- **What happens.** Once a start, eight seconds after the window shows, the app reads the feed. When a newer version is there, the title says "Version X is out." beside the version, with an Update button on Windows and a Linux AppImage: nothing is fetched until the player presses it. The press fetches the installer (the title shows how far it is), checks it, and says "Version X is ready. It installs when you close the game."; it is put in place when the game is closed. A player who never presses keeps the version he has, and is offered it again at the next start. macOS cannot replace an unsigned app: it only says the version is out. A `.deb` is left to the system. A look that fails is silent; a fetch that fails says so on the title and offers the button again. Both are written to `update.log` beside the saves. Only GETs are sent: no id, no cookie.
- **Unsigned on Windows.** `win.verifyUpdateCodeSignature` is `false`, so no publisher name is written into the app and `electron-updater` does not check the installer's Authenticode signature (there is none). What it does check is the installer's sha512 against `latest.yml`, fetched over HTTPS: whoever can write to the feed can ship an update, so guard the folder.
- **The saves** (settings and progress, the page's localStorage) are in Electron's `userData`, which `main.cjs` names outright so a new product name cannot move it: `%APPDATA%\Hold That` on Windows, `~/.config/Hold That` on Linux, `~/Library/Application Support/Hold That` on macOS. Installers and updates leave it alone.
- **The rename.** Until v0.21.0 the game was "Battle Room", and three things carry a player across. The folder: on its first start `main.cjs` renames the old `userData` folder (`Battle Room`) to the new one, before anything opens it; if that fails it copies, and if that fails it uses the old folder for that start. The address: localStorage belongs to the page's address, which was `app://battleroom` and is `app://hold-that`; a page on the old address that is never shown hands what it holds to the game's page through `preload.cjs`, once (`saves-carried.json` in `userData` says it was done). The keys: the page copies `battleroom.*` to `hold-that.*` once (`src/client/saves.js`, in a browser too) and leaves the old keys. The install: to Windows the new `appId` is another program, so `desktop/installer.nsh` runs the old game's own uninstaller after installing (its registry key is named there), which removes its folder, shortcuts and entry and keeps the saves. An old game installed for all users is only removed by an installer run for all users. The proof workflow starts from v0.21.0 and asserts all of it.
- **The page's side** is `desktop/preload.cjs`: `window.holdthatDesktop` with `version()`, `update()`, `onUpdate(fn)`, `getUpdate()` (the press), and Tell us's `saveReport(text, quiet)` and `openReports()`. `update()` answers null or `{ version, state, percent }`, where `state` is `out`, `manual` (macOS), `fetching`, `ready` or `failed`; `src/client/updatenote.js` turns that into the title's line and button. It needs nothing from the Content-Security-Policy.
- **The proof**: `gh workflow run desktop-update.yml [-f old=0.21.0]` ("Desktop update proof", a Windows runner). Run it after changing `desktop/`. It passed on 2026-12-07 (run 47844345877): a new installer over an installed v0.21.0 left one install, one folder and one shortcut and kept the saves, and an installed game fetched the next version from a feed on the runner, said so on the title, installed it on closing and kept the saves. Since 2026-12-08 (run 47942966950) it also asserts that the version is only offered, with the button showing and no installer asked for, until the proof presses Update. It does not cover a real HTTPS feed, differential downloads (the proof's feed sends whole files), the AppImage, macOS, or an install for all users.
- **An AppImage** is replaced by a file with the new version in its name (`HoldThat-<version>-linux-x86_64.AppImage`) and the old file is deleted, so a launcher or shortcut that points at the old file's name stops working. Unproven.
- **An install "for all users"** on Windows updates with a permission prompt when the game is closed. Unproven.

## Rooms

`MAPS` and `DEFAULT_MAP` in `src/sim/constants.js` list the rooms; changing `DEFAULT_MAP` is all it takes to change what a new player gets. A map is orthogonal to the battle: `createWorld({ battle, map })`, `?map=sphere` in the address, a room's `config.map` online. `DEV_MAPS` holds the dojo, a 28 m white cube for the duel and the team battle only (`DOJO_BATTLES`). It is not in `MAPS`, so no menu, room server or MCP client can ask for it; the debug hook can (`startBattle(mode, { map: 'dojo' })`). The forest is the other dev room, and the only one with gravity: 160 x 90 x 160 m with a ground, tall trunks and a few boughs, the same two battles, opened the same way (`{ map: 'forest' }`). Its trees are `FOREST` and `forestLayout(seed)` in `src/sim/battles.js` (the hunt's open wood of groves, lone trees and deadfall: `HUNT_WOOD`, `huntWoodLayout`), and everything gravity does is tuned in `GRAV` in `src/sim/constants.js`; `node tools/forest-probe.mjs [--seed n]` prints what those numbers come to (lanes, a fall, a swing, a jump, a walk). It is drawn by `buildForest` and `buildTrees` in `src/client/render.js`: a ground with a line every 2 m and a strong one every 10, bark-brown trunks and boughs with a pale ring at every 10 m of height and green on what can be stood on, walls that are a haze thinning to nothing, no ceiling but a sky, fog, and a dark spot on the ground under every suit. Like the dojo it is a pale room: `main.js` marks the page `pale`, and `style.css` and the renderer's ink keep words, ropes and blades readable there. Fly it with a link (`#sandbox=forest`).

| Room | Where it is |
|---|---|
| The Sphere's star fields | `sphereLayout` in `src/sim/battles.js` |
| Its collision | The `*Sphere` and `octa` functions in `physics.js` |
| Everything it draws | `src/client/sphere.js` |
| The Deep | `deepLayout`; a room's size follows the bound world (`setRoomSize`) |
| The Hull | `HULL` and `hullLayout` in `src/sim/battles.js`: octahedral stars and the ship's box pieces in a round room, and its machine gun |

`MAP=sphere npm run sim` balances them.

## Music

`src/client/score.js` is the music: the chords, the bell line and the pulse as data, `planBar` turning a bar of them into notes as a pure function (so `test/score.test.mjs` can check every pitch against its chord), and a few WebAudio nodes on the music bus (nothing of it goes through the effects' reverb, so the music slider at 0 is silence). It keeps time on the audio clock: the chords, bass and bell are laid 16 seconds ahead (`BED_AHEAD`), so a page that stalls building a big room does not lose them, and the pulse two seconds ahead so it follows the battle; a bar that comes up later than that is skipped. Its modes are `off`, `title`, `battle`, `end` (a battle won, or watched) and `low` (lost or drawn: half as loud and darker); showing the title sets `title`, whose far-away shots are `distantPlan`. `Audio.far(on)` is the effects' stage: behind the title and its menus the battle on screen is quiet, low-passed and mostly reverb, and a battle of your own opens it. `Music.render(seconds, plan, { stall })` plays it through the game's chain with an `OfflineAudioContext`, which is how the browser checks hear it.

## Weapons

`src/sim/weapons.js`: a weapon is an entry in `WEAPONS`, a loadout names the weapons it carries, and `s.hand` is the one drawn. The arms a battle uses are `createWorld({ arms })`. A weapon's `gun: true` makes it the firearm a bot shoots with (`gun`, `m24`), `pilots: true` one a bot never takes (`grenade`) unless the world lets bots throw (`botsThrow`: a star, or `grenades: true`), and a loadout's `grenades` is how many a suit is issued. The numbers are `M24` and `GRENADE` in `constants.js`. In a mixed battle (`arms: 'mixed'`) every suit, a pilot's too, is dealt one of `MIXED.deal` by the world's dice each time it is issued, never the one it just had (`dealOf`), so a rule asks `loadoutOf(w, s)`, not the world's. The loadout `all` carries every weapon. `SLOTS` numbers the weapons the same for everyone: the command's `slot` (1 to 4) draws one by its number, and `last` the one held before (`lastWeapon`). The machine gun is not a weapon in the hand: a map places it (`mg.js`, `MG`). The command's `use` takes the one in reach and leaves the one you are on, and bots take it too (`gunner` in `ai.js`, numbers in `MG.bot`); a bot leaves it after `MG.bot.stint` (40 s), so one bot does not hold it all battle. The gun turns all the way round and straight up, and down to `MG.low` (45 degrees below its deck); `aimGun` in `mg.js` turns it, on a mirror too. Tucked legs that are frozen stop a shot (not the M24's), but only one that lands inside a cone in front of the chest (`TUCK.cone`). Every shot that lands kicks the body along it and turns it by where it lands (`SHOT`: `kick`, `mg`, `m24`, `spin`, `mgSpin`), so a machine-gun burst launches and spins a suit. With no gravity, frozen arms are no Out: the weapons float free (`loose.js`, `LOOSE`), the arms thaw after `ARMS.thaw` empty, and the suit gets back what he was issued at his own crate (`crate.js`, `CRATE`, the command's `use`), picks one out of the air, or loots a frozen body he holds with Grab.

**The swing** (an experiment, `createWorld({ swing: true })`). A press starts a blade that sweeps its style's arc and hits the first body it passes through, as hard as its speed against the body times the style's weight: under `ARC.weak` it glances, and with the two suits moving at `ARC.strong` or more against each other it freezes the suit whole, through a guard. Two blades that meet clash and the faster wins. A raised guard stops what lands on the front it covers, swing, thrown blade or shot (`covers`, `stops` in `combat.js`); held, it stays up against fast and medium swings, and a strong one breaks it. A press during a swing that lands, or just after, chains a backswing, up to the style's limit. With gravity the strike is graded instead (`STRIKE`, `arcLands` in `blade.js`): the bite is the blade's speed times how squarely its edge leads; under `limb` it glances, from it it freezes legs or makes the suit reel, and from `decide` with the cutter flying in at `fly` or more it freezes the suit whole. Swords there are 7.5 m (`GRAV.sword`; weightless rooms keep `BLADE.reach`), and two suits both on their feet never decide (`onFeet` in `blade.js`): at a 12.5 m/s walk, two running at each other would otherwise close fast enough.

## Balance

| What | Where |
|---|---|
| The drills; `arenaAcc`/`arenaCd` for arena bots | `TUNE` in `src/sim/constants.js` |
| The blade, the guard, the flag | `BLADE`, `GUARD` and `FLAG` there too |
| `TUNE.clashWindow`, `TUNE.cutWindup` | Experiments for #108, off at 0: the clash situations' variants (`src/sandbox/situations.js`) name them |
| `TUNE.swing` | Above 0, the swing in every world: development only |
| The swing | `ARC` (the weak and strong bands, the chain window `chainFrom`, `grace` after a landed swing, recovery `chainRec`) and `STYLES` (per style `ticks, angle, weight, cd, chain, break`; rooms with gravity read `GRAV_STYLES` through `stylesOf(world)`: a draw-back, then a sweep that is fastest where it crosses the look; `MAGNET` times a swing at a giant's nape seen from behind) there too |
| The graded strike with gravity | `STRIKE` (`limb`, `decide`, `fly`, `stagger`); `node tools/duel-probe.mjs` judges it |
| Bots with the swing | `BOT_SWING` in `src/sim/ai.js`: how they time, aim, guard, hold a guard and chain, by level. `soldier.ai.level` (0, 1, 2) is a bot's own; null takes the world's difficulty |
| The arena modes' scores, team sizes and respawn times | `MODES` in `src/sim/battles.js`; how long a frozen bot stays out, `BOT_RESPAWN` there |
| A shot's kick; frozen arms, the crate, loose weapons | `SHOT`, `ARMS`, `CRATE`, `LOOSE` in `constants.js` |
| The wave curve | `src/sim/modes.js` |

The target: an army left to itself does not win the later drills; your shooting, movement and orders decide them. Check a change with `npm run sim` before and after.

## Server settings

Environment only (see `server/serve.mjs`); the defaults a host cares about are in [docs/HOSTING.md](docs/HOSTING.md).

| Setting | Meaning |
|---|---|
| `PORT`, `HOST` | Where to listen |
| `MULTIPLAYER`, `MAX_ROOMS`, `MAX_CLIENTS`, `ALLOWED_ORIGINS` | See HOSTING.md |
| `DIAGNOSTICS` | Off by default; when on, the page ships its diagnostics log to `POST /log` |
| `STATUS_TOKEN`, `GIT_COMMIT` | The host's status page on `/status` (see HOSTING.md); the commit it shows where there is no `.git` (the Docker image) |
| `INBOX_DIR` | Where players' reports land (Tell us), a folder each, 200 MB in all; read them with `mise run inbox`. Unset: the game offers no report, and F5 reloads the page. `compose.yaml` sets it to the folder `inbox/` beside it (`INBOX` names another, `INBOX_DIR=` in `.env` turns it off). They hold names, contacts and voices: the folder stays out of git |
| `LOGS_TOKEN` | Protects `/logs` and `/logs/stream`; a stream reader over 1 MB behind is dropped |
| `LOG_DIR`, `LOG_MAX_MB`, `LOG_STDOUT` | Where that log goes, its size cap, and whether it is also printed |

## Clips

`mise run clip` records a bot battle to `clips/<name>.mp4` (git ignores the folder). It needs ffmpeg.

| Option | Meaning |
|---|---|
| `--mode`, `--seconds` | Which battle, how long |
| `--shots` | `wide` (the room), `chase` (behind the fastest bot), `close` (round one bot at 4 m, for limbs and poses), `fp` (the player's view, with the HUD) |
| `--serve` | Serves the folder on the tailnet address, or on localhost with no tailnet, for six hours |

A machine with no GPU draws about a frame a second, so the page's clock is faked and moved one frame at a time: the clip plays at true game speed, and recording takes about a minute a second. Beside the video it writes contact sheets, `<name>-overview.jpg` and one `<name>-<shot>.jpg` a shot, twelve frames each, which is how an agent reviews it. `holdClock` in `tools/clip.cjs` is the filming guard (the world held until the clock is paused and the page draws every step); `tools/advert/film.cjs` uses the same one.

**The title's showreel** (`src/sim/showreel-data.js`, played in the order of `REEL_PLAY` in `src/client/reel.js`) replays bot battles bit for bit and is held to hashes, so a change to the rules breaks some of its clips (`npm test` fails in `test/showreel.test.mjs` and `test/reel.test.mjs`). `mise run reel` (`tools/reel-rescout.mjs`) repairs it with no human pick: with every clip replaying it says "nothing to do"; else it cuts 900 battles into clips, keeps each played clip its battle still cuts the same that passes `test/reel.test.mjs` alone (`REEL_TRY`), replaces the rest with the best candidates that pass alone (first what the reel is missing: an opener, a cut in flight, a gun kill, a grenade, the blade), until it runs 180 s; writes both files, runs both tests on the whole reel and drops a clip a failure names. It never puts `138:0` last (`--not-last`). About 3 to 5 minutes. It does not run the browser's reel checks: after it, `ONLY=reel node tools/e2e-flow.cjs <url>`.

`mise run film <recording>` (`tools/bench-film.mjs`) films a workbench recording, a battle as it was played, as a video to show: `clips/films/<name>.mp4` (H.264, no sound: the game's sound is made live and cannot be rendered offline cheaply), `<name>-sheet.jpg` (sixteen frames with their times) and `<name>.txt` (the shots). It replays the recording in Node first and refuses one that diverges, naming the tick; that replay's events plan the cuts (`tools/film-plan.mjs`): with `--shots auto` it cuts just before a blade cut, a clash, a rope on a body, a big impact, a giant screaming, leaping, grabbing, eating, sniffing or going down, or a tree felled, and to the next shot after six quiet seconds, never sooner than two seconds after the last cut (four for a rope on a tree or a sniff). A big moment (a bite, a felled tree, a giant down) holds its shot four seconds against lesser ones, up to six while its giant keeps at it, and no cut falls in a bite. Shots: `chase` (the game's own watching camera), `two` (both who matter on screen, the middle of them in the middle third), `orbit`, `wide` (25 to 40 m off, 10 to 20 m up), `fp` (the soldier's look, the horizon level; a look at the sky is filmed as a chase), `giant` (low, looking up at a giant and its prey; a felled tree side-on) and `face` (close on a giant eating). The free cameras nudge themselves round what they film until no canopy (`canopyMasses`), trunk or giant is in the way, and come in front of any trunk they cannot get round. `--shots auto,chase,two,wide` cuts on events between those only. It then replays it in the real page on a Vite dev server of its own (port 5192), through the shared feeding in `src/sandbox/replay.js` and the hook's `tap`, checking the hashes as it goes. `node tools/bench-make.mjs <battle> [--map forest] [--level 1] [--team 4] [--seconds 20]` writes a recording of bots, which need no input.

## Debug hook

`window.__holdthat` is how the browser checks drive the game. Nothing else should depend on it.

| Member | What it does |
|---|---|
| The world, the pilot, `stateHash()` | Read the state |
| `step(n)`, `setManual(true)` | Advance by ticks; freeze real-time stepping |
| `startBattle(mode, { side })`, `openModes({ mode, side })`, `modesPick` | Start things; open Modes (the one setup screen) on a pick, and read what is picked there (`{ mode, side }`) |
| `pushDown/pushUp`, `playerFire`, `bladeSlash/bladeThrow` | Act as the player |
| `useAction()`, `drawSlot(n)`, `drawLast()` | The Use key, a weapon by its number (1 to 4), the last weapon held |
| `openHelp()`, `closeHelp()` | The key card |
| `freezeLegs()` | Freeze your legs as a hit does (nobody can freeze their own any more) |
| `swings` | What your own blade has done since the page loaded, counted as the events arrive: `swings`, `chains`, `bites`, `strong`, `glances`, `clashes`, `won`. For tools |
| `reel` | The title's showreel, read-only: `playing`, `clip` (its place among `clips`, -1 off), `clips` (`from`, `to`, `star` of each one played), `kind` (the shot the camera is on), `planned` (the shot the director asked for), `on`, `look` (suit ids), `why` (what the camera found wrong with the sides it tried), `safe` (the action's part of the screen), `tick`, `ready` (the next clip is at its start), `times` (`boot`: `menuAt`, `menuPainted`, `warmAt`, `draw1Ms`, `litAt`; `cuts`: `startMs`, `drawMs`, `programs` before and after; `warm`), and `jump(n)` (clip n at once) |
| `skipReplay()`, `watchReplay()`, `saveClip()` | The last freeze's replay: end the one that is playing (true if one was), play it from the end screen, press Save the clip |
| `recordReplay(on)` | `false` stops this battle's record for the replay, for a check that measures what keeping it costs |
| `replay` | The replay, read-only: `playing`, `due`, `on` (the battle is being recorded), `plan` (`from`, `hit`, `to`, `seconds`, `final`, `kill`, `shots`), `tick`, `rate`, `kind`, `shotOn`, `look`, `why`, `snaps`, `events`, `bytes`, `cost` (`ms`, `n`, `max`), `canSave` (the clip's file type, or null), `saving`, `clip` (`size`, `type`, `name`, `share`, `blob`), `note`, `caption` |
| `freecam([x,y,z], [tx,ty,tz])` | Hold the camera somewhere to look at a body from outside; `freecam(null)` to return |
| `forceFps(60)` | The frame rate auto quality judges, in the real frame loop; `tools/e2e-render.cjs` uses it, since software rendering can't reach 55 |
| `tap(fn)` | For tools: `fn(world, 0)` just before every tick of this page's own world and `fn(world, 1)` just after it, before its events are drained; `tap(null)` takes it away |
| `spectate(true)` | Watch a battle of your own with the game's watching camera: your suit gets no command while you do. `spectate(false)` takes the seat back |
| `follow(id)`, `cycleFollow(1)`, `toggleFree()` | The watching camera's own moves: follow a soldier, the next or the previous one, fly free |

## The test room

`mise run try` builds this checkout as a player gets it (`VITE_TRY=1`, into `dist-try/`, swapped in whole) and serves it on the machine's Tailscale address (localhost without one) with the game server behind it, so online rooms work too. It is a build and not the dev server on purpose: the frame rate is the real one, and editing a file never reloads the page under the player.

The page opens on a list of moments (`src/sandbox/cases.js`: id, title, what to look for, a scene). One click and the player is in it, with the controls on **the watch** (`tryroom.js` gives it its menu; a phone gets a remote on the glass): **F6**, or a short press of the mouse wheel, opens it, the wheel, the arrows or the numbers choose (Good, Bad, Again, a moment, All moments) and a click takes it, so the white room's set-ups are one room switched from inside, while the fight goes on. **F7** starts the moment again, **F8** is Good, **F9** is Bad, which asks what was wrong; after either the watch comes up on the next moment not checked. *Play the whole game* leaves the list and keeps the watch's menu for any battle. Each verdict is `clips/try/<n>.json` and `<n>.jpg`:

| What it holds | What it answers |
|---|---|
| Every frame of the last minute: its time, the script's share by part (rules, suits, HUD, effects, draw) and the graphics chip's | Is it slow, and what makes it slow (`frameReport` in `src/client/trylog.js`) |
| The graphics chip's name, cores, window, scale, quality, browser | Is it the player's machine; a browser drawing in software is named on the player's own screen |
| The scene and every command given, with a hash every 300 ticks | What happened: `node tools/try.mjs replay <n>` plays it again here and lists what hit and what missed. Not for an ordinary battle or a room online. Tuning changed outside an `sbx` op is not in it, and such a battle does not replay |
| The picture on screen, the words chosen | What the player saw |

A round: change the code, `node tools/try.mjs check`, `node tools/try.mjs build --note "what to look at"`, someone plays, `node tools/try.mjs report`. An open page takes the new build by itself at the list, or at the next verdict, and never in a battle. The server takes only JSON from its own page, names the files itself, and refuses ports 8790 and 5174. A released build has none of it (`tools/e2e-flow.cjs` checks).

`node tools/bench-replay.mjs <file>` and `mise run film` read a battle recording: a verdict's file (`clips/try/<n>.json`), or one of bots from `node tools/bench-make.mjs` (the older kind, `src/sandbox/record.js`: a world's config, each pilot's command, edits and tables by tick).

**Tuning** is the game's own panel (`src/client/tune.js` the knobs, cards, presets and what the numbers come to, no DOM; `tunepanel.js` the page): Settings → Feel (from the title it sets the next battle's numbers; from the pause menu it changes the battle at once), or F2 beside a battle of your own in a room with gravity. Cards with a picture each, what a number does in its tooltip, a side-stronger switch for the bots, and a Watch switch with a score. Settings → Presets holds the presets (As built, Floaty, Classic, Brutal) and the saved sets as tiles (localStorage `tuneSets`); the one made the default (★, `tuneDefault`, `src/client/presets.js`) is loaded at startup. Copy line puts the changed set on the clipboard as one line (`g=14 pull=55`); Copy link gives `#sandbox=forest&g=14&pull=55`. Gravity is the world's own number (`world.gravity`); the other numbers are written into the rules' data tables (`TABLES` in `tune.js`) of this page only, and a reload has the rules' own again. The jump has no table (`PUSH_MAX` is a constant), so the tuning scales the pilot's own push just after the rules made it. In a room with gravity the game shows a flash and a word by the crosshair for an impact, a rope that missed and a rope that broke (`WORDS.grav` and the `grav*` functions in `words.js`).
