---
name: film-clip
description: Record the game at true game speed and read it frame by frame - a clip of a bot battle (mise run clip) or a staged scene in full (tools/advert/film.cjs) - and serve the result on the tailnet. Use to judge how something looks or moves, or to make pictures for the owner.
---

# Film a clip

There is no GPU: a frame takes about a second to draw. The tools fake the page's clock and step it a frame at a time, so the clip plays at true speed however long it took. Keep clips short.

## A bot battle

```bash
timeout 900 mise run clip --mode tdm --seconds 6 --shots wide,close --name <name> --port <port>
```

- It builds, starts its own server on `--port` (give it the port in your brief, not the default) and stops it. About a minute for each second of clip: set the deadline to match.
- Modes: `train`, `duel`, `tdm`, `ctf`, `survival`. Shots, an equal share each: `wide`, `chase`, `close`, `fp`.
- It writes `clips/<name>.mp4`, `clips/<name>-overview.jpg` and one contact sheet a shot, `clips/<name>-<shot>.jpg`. Read the JPEGs with the Read tool; that is the review.
- Before the first run, check the browser is there: `ls ~/.cache/ms-playwright`. If it is missing the task downloads 280 MB: stop and report instead.

## A staged scene, in full

Stage and preview it first (the `stage-scene` skill). Then, with your own server running:

```bash
timeout 1200 node tools/advert/film.cjs <scene> --url http://127.0.0.1:<port>/ --out clips/<folder>
```

- 1280x720, every frame, about 1.7 s a frame: a 4 s scene is about 4 minutes. Frames go to `clips/<folder>/frames/<scene>/`, the contact sheet to `clips/<folder>/frames/<scene>.jpg`.
- Its last lines are the proof: the ticks stepped against the frames drawn (true speed is two ticks a frame), and the scene's own notes.
- One scene at a time on this machine, and no other browser job beside it (a check, a clip, the audit): look at `uptime` first. Three at once pushed the load past 40 and nothing finished.
- Frames into a video: `tools/advert/edit.sh` shows the `ffmpeg` lines the advert used.

## Showing it

| For | Command |
|---|---|
| The clips folder, from another machine | `mise run clip --serve` (port 8899, six hours) |
| A report folder with its own `index.html` | `mise run page <folder> --port <port>` (default 8897, six hours) |

Both serve on the tailnet address only, and run until they stop themselves: start them in the background and give the address in your report. Nothing is published anywhere else without the owner asking.

## Traps

- Never film against `:8790`.
- Under load the world runs on while the clock is being set up; `film.cjs` holds it until the page draws every step. Do not copy an older loop that does not.
- `mise run clip --serve` writes an `index.html` into the folder it serves; it keeps a page it did not write. Keep a report's source somewhere else anyway.
- Say what the frames show, not what the scene was meant to show.
