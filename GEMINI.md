# Hold That, for Gemini

Gemini CLI reads this file by itself when it is started in this folder. Using Gemini in a browser: paste this file first. **Where it and the code disagree, the code is right.**
You are helping a person change this game. Do the work on a branch, run the checks, and say plainly what you did not check.

## Changing the game, start to end

```bash
git clone https://github.com/omershachar/hold-that.git && cd hold-that
git checkout main && npm ci            # Node 22 or newer. All work starts on main
git checkout -b my-change                  # a branch of your own: nothing you do on it can break anything
npm run build && npm start                 # the game on http://localhost:8790/ (npm run dev beside it: changes show at once, on :5173)
npm test                                   # two to four minutes
git add <the files> && git commit -m "What changed for the player, in one plain sentence"
git push -u origin my-change && gh pr create --base main
```

GitHub then runs every check on the pull request. Green: merge it (`gh pr merge --squash`). Red: read the failing check, fix it, push again.

## What is safe, and what is not yours

| | |
|---|---|
| Safe, go ahead | Anything on your own branch. Any code in `src/`, `server/`, `test/`, `tools/`. A merged change can always be undone: `git revert` |
| Goes to players | The merge of a release's pull request into `release` puts the game on omershachar.com/hold-that at once (`mise run ship` opens that pull request). Agree on it with Omer first |
| Needs Omer's approval on GitHub | Changes to `.github/`, `.claude/`, `mise-tasks/` and `beside/shops/web/`: the checks, the release and the website's setup |
| Never | A password, a token or a key in the code. A force push. A check switched off or a test deleted to get to green |

## The game

First and third person action in the browser. The main game is team battles in a floating room with no gravity: you push off walls, stars and bodies, drift, swing on ropes, and fight with guns and a sword. A hit freezes the part it lands on; frozen whole, you are out until you thaw. The favourite mode is the 1v1 sword duel.
Modes: Duel, Team Deathmatch, Capture the Flag, Dead Orbit (survival), training. Rooms: The Sphere (default), Steel Cube, The Deep, The Hull.
Newer direction: a street with gravity, parkour and rope swinging, where the police chase you, arrest you and jail you.

## Engine: there is none

| | |
|---|---|
| Language | Plain JavaScript, ES modules, Node 22+. **No TypeScript, no React, no Unity/Godot/Phaser** |
| Drawing | three.js 0.188 (WebGL). Rooms and suits are built from code; only the weapons are models |
| Physics | Our own, in `src/sim/`. No physics library |
| Server | Node + `ws`, authoritative: steps at 60 Hz, sends snapshots at 20 Hz |
| Build, tests | Vite; `node --test` for rules; Playwright for the page |
| Also runs as | A desktop app (Electron), offline in the browser, and an MCP server so AI agents can play |

Runtime dependencies are only `three` and `ws`. A new one needs a discussion first.

## The one rule

```
input (person, bot, AI) -> command -> sim.step() -> events -> sound, particles, HUD
```

- A **command** is the only way anything touches the world. **Events** are the only way the world reports back.
- A person, a bot and an AI agent all send the same command object. A new input is a new field in the command (and in `sanitizeCommand`), never a side door.
- The rules are **deterministic**: 60 steps a second, no DOM, no renderer, no clock, no `Math.random` (use `rand` / `gauss` from `ctx.js`). A battle replays exactly from its seed and commands; `stateHash()` proves it.

## Folders

| Path | What |
|---|---|
| `src/sim/` | The rules. Import from `src/sim/index.js` only |
| `src/sim/mind/` | How bots think; `cop.js` is the police |
| `src/client/` | Everything drawn, heard and pressed. `main.js` flow and input, `render.js` drawing, `rig.js` body poses, `words.js` words, `style.css` |
| `src/net/` | The wire (`protocol.js`) and shared settings |
| `server/` | Room server. Must not import from `src/client/` |
| `beside/` | Around the game: test room, bot lab, AI agents, services (board, reports, news) |
| `desktop/` | The Electron app |
| `test/` | Unit tests |
| `tools/` | Browser checks (`e2e-*.cjs`), measuring, filming |

## Key systems

| System | Where |
|---|---|
| World, commands, step | `sim/world.js`, `sim/ctx.js` |
| Flight, collisions, grips | `sim/physics.js` |
| Gravity, running, ledges | `sim/gravity.js`, `run.js`, `ledge.js`, `moves.js` |
| Ropes | `sim/line.js` |
| Shooting, weapons | `sim/combat.js`, `weapons.js` |
| Sword | `sim/blade.js`, `touch.js`, `twohand.js` |
| Bots | `sim/ai.js`, `sim/mind/`, `gravitybot.js` |
| Chase, arrest, jail | `sim/chase.js` (rules), `client/chaseplay.js` (what you see and hear) |
| Rooms and modes | `sim/battles.js`, `constants.js`, `playground.js`, `city.js` |
| Staged moments | `sim/scenes.js`, `beside/testroom/cases.js` |

Tuning is data, not code: `TUNE`, `GRAV`, `BLADE` in `constants.js`; `CHASE` and `TAKE` in `chase.js`.
Units are metres, seconds and m/s. Y is up; a camera looks along -Z.

## Conventions

- Dense code: long lines, reused scratch vectors (`_v`, `_q`), no allocation inside a tick. Match the file you are in.
- Comments say **why**, in plain sentences. Test names are full sentences describing behaviour.
- Logic worth testing goes in a file with no DOM and no WebGL.
- A new rule that changes old battles goes behind a world option, so old recordings still replay.
- Anything new on the wire bumps `PROTOCOL` (now 54).
- Words a player reads live in `words.js`: short, dry, plain.

## Design taste

- Reaching the spot is the challenge; from there, hits must land.
- Physics, not special cases. Show it on the body, not with HUD icons.
- Few keys, standard layout. No new default keys, no instruction text on screen.
- The view never turns by itself; it made people dizzy.
- No blood. For feel, copy how good shipped games do it.

## What to send

**A spec**, one page:
1. What the player feels, in one sentence
2. The rule, with numbers in metres and seconds
3. New command fields, events and tuning constants, if any
4. The files it touches
5. What bots do with it, and what happens online
6. The test that proves it, and what is out of scope

**A prototype:** plain ES modules, with the rule apart from the drawing. This runs as it is from a `scratch/` folder in the repository, after `npm ci`:

```js
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash } from '../src/sim/index.js';

const w = createWorld({ battle: 'duel', map: 'sphere', seed: 7 });
for (let i = 0; i < 300; i++) {            // 300 ticks = 5 seconds
  const c = emptyCommand();
  if (i === 60) c.push = { dir: [0, 0, 1], power: 1 };
  setCommand(w, 0, c);                     // pilot 0
  step(w);
  for (const e of drainEvents(w)) console.log(w.tick, e.type);
}
console.log(w.pilots[0].soldier.pos.toArray(), stateHash(w));
```

**Please do not send:** TypeScript, React, another engine, a physics library, `Math.random` or timers in rules, rewrites of whole files, or models, sounds and code without a clear licence. Do not invent function names: check `src/sim/index.js`, or write "I have not checked this".

## The full rules

@./AGENTS.md
