---
name: stage-scene
description: Stage a chosen moment of play between bots (a guard against a shot, a clash, a rope swing, a frozen suit) and look at it, without playing to it. Use to show a behaviour instead of describing it, to answer "what happens when", or before filming a staged shot.
---

# Stage a scene

A scene is an entry of `SITUATIONS` in `src/sandbox/situations.js` (PR #119): the source of the sandbox's scenes (`src/sim/scenes.js`) and of the film. An entry that carries `advert: '<name>'` is a scene `tools/advert/film.cjs <name>` can film; `film.cjs` runs it in a real page under a faked clock, so what you read is true game speed. `tools/advert/scenes.cjs` defines nothing now: it hands `film.cjs` the entries that have an `advert` name. `tools/advert` still holds the filming itself (`film.cjs`, `scout.cjs`, `edit.sh`). The names there now: `open`, `melee`, `gunfreeze`, `ret`, `parry`, `clash`, `rope`, `fp`. Read two of them before writing one.

## The shape

```js
// in SITUATIONS; title and watch are what the sandbox page shows, tell(b, H) what it says in words about the world
{ id: 'my-scene', advert: 'name', title: '...', watch: '...', mode: 'tdm', tick: 60, seconds: 3.5, fp: false,
  init: (b, H) => { ... },            // once, after the battle is stepped to world.tick === tick
  frame: (b, H, i, t) => { ... } }    // before each drawn frame: i is the frame (30 a second), t the seconds
```

`init` and `frame` run in the page and may use only `b` (`window.__battleroom`), `H`, `i`, `t`: nothing from the file around them. `H` is what `makeHelper(b)` returns, in the same file (`src/sandbox/situations.js`).

| Helper | What it does |
|---|---|
| `H.park([1, 6])` | Everyone but these ids goes far away, still and `dormant` |
| `H.place(id, [x, y, z], [dx, dy, dz], 'blade')` | Puts a bot there, facing that way, holding still, obeying only the scene; the last argument is what is in its hand |
| `H.S(id).ai.cmd` | The bot's command: set `fire`, `guard`, `slash`, `throw`, `line` on the frame you want |
| `H.aim(id, H.at(other))` | Aim a bot at a point |
| `H.cam(pos, look)`, `H.ease(pos, look, k)` | Hold the camera, or ease it toward a place |
| `H.v(x, y, z)`, `H.at(soldier)` | A vector; where a soldier will be when the frame is drawn |

A value `frame` returns is printed with its frame number: return the facts you need (who froze, the distance, the guard), on the frames that matter.

## Steps

1. Your own server (see `run-one-suite` for the build and the port). Never `:8790`.
2. Add the scene. Soldier 1 and soldier 6 are in opposite armies; the middle of the room at `[0, 14, 0]` is clear.
3. Preview it: a third of the frames, a quarter of the pixels.
   `timeout 600 node tools/advert/film.cjs <scene> --preview --url http://127.0.0.1:<port>/ --out clips/<folder>`
4. Read `clips/<folder>/preview/<scene>.jpg` (sixteen frames) and the notes it printed. Change the scene and preview again until the frames show the moment.
5. Film it in full only when asked: the `film-clip` skill.

## Traps

- A bot left alone thinks for itself: `H.place` sets `ai.think = 1e9`; do the same for any bot you move by hand.
- A bot's brain lifts a staged rope key (`botLine` in `src/sim/ai.js`): it keeps a rope only while it has someone to run down. Give it one, as the `rope` scene does (`ai.target`, `ai.lineFor`).
- An action is an edge: `ca.fire = i === 36` fires once; `ca.fire = true` holds the trigger.
- Dark things vanish against this room. Put the camera where the body is lit and look at the frame.
- `film.cjs` needs `ffmpeg` for the contact sheet, and empties `<out>/preview/<scene>/` each run.
