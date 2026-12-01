# Lessons

What went wrong once, and what prevents it. Every agent reads this before it starts.

- **Add**: after each task the orchestrator adds one row, newest last: the date, the area, `what went wrong -> what prevents it`. One row, one lesson, no story.
- **Prune**: keep the file under 40 lines. When a lesson is built into a tool, a check or `AGENTS.md`, delete its row; merge two rows that say the same thing.

| Date | Area | What went wrong -> what prevents it |
|---|---|---|
| 2026-11-29 | checks | `.rankline` with no scope found the first match in the page, and the check read the same wrong element and passed -> scope every selector to its screen, in the code and in the check. |
| 2026-11-29 | checks | A check that polls for something short-lived (a rope lasts 3.5 s, a hint 4.5 s) misses it on a slow machine -> record it in the page as it happens, then read the record. |
| 2026-11-29 | filming | Staged bots did their own thing -> `ai.think = 1e9` and write `ai.cmd`; park the others far away with `dormant = true`; a bot's brain lifts a staged rope key (`botLine` in `src/sim/ai.js`). |
| 2026-11-29 | filming | A bot placed to face +Z faced the wrong way -> a command's `q` is a camera's (it looks along -Z), so facing +Z is `q = [0, 1, 0, 0]`; `H.place` (in `makeHelper`, `src/sandbox/situations.js`) does this. |
| 2026-11-29 | filming | Dark things cannot be seen in this room -> nothing dark on dark; read the frames before calling a shot done. |
| 2026-11-29 | servers | `:8790` is the owner's live game, and a test server has the same command line -> never test, film or kill there; your own port, your own pid, never `pkill` by name. |
| 2026-11-29 | servers | Three tools defaulted to the live game (the sandbox's Vite proxy, `tools/words-dump.cjs`, `mise run audit --url`) -> a new tool takes its server as a required argument or starts its own, and refuses port 8790. |
| 2026-11-29 | network | The network is a metered phone hotspot -> no `npm install`, no Playwright install, no downloads; link `node_modules` from the main checkout. |
| 2026-11-29 | tests | Checks grew long and slow -> a new rule gets a short unit test; a new browser check goes in the suite it belongs to, never in the smoke check. |
| 2026-11-29 | servers | Killing `npx vite` by the wrapper's pid left the server running; other agents' browsers run beside yours -> start `node node_modules/vite/bin/vite.js`, keep the real pid, check a process's parent before killing it, check the port after (`ss -ltn`). |
| 2026-11-29 | servers | Editing a file under a running Vite reloaded the page in the middle of a check -> do not edit while a check runs against the dev server. |
| 2026-11-29 | waiting | Commands that wait hung a session, and `read -t N < /dev/zero` as a delay spun a CPU -> every waiting command gets `timeout <seconds>`; a delay is `timeout N tail -f /dev/null`; never sit on CI, look once later. |
| 2026-11-29 | reports | A report is not proof, and the handoff's "#83 is believed fixed" was wrong -> a claim names its command and the result, or it goes under "not verified"; the orchestrator checks the diff, and an inherited claim is run again before it is built on. |
| 2026-11-29 | machine | Three rendering agents at once pushed the load past 40 and no suite could finish -> one browser job at a time on this machine; check `uptime` first. Timing tests (rooms, rate) fail at load 20+ and pass alone: run `npm test` under load 10, and rerun a timing failure alone before calling it real. |
| 2026-11-29 | orchestrating | Two browser agents overlapped although both were told to wait -> a brief cannot serialise agents; the orchestrator starts the next when the last has ended. |
| 2026-11-29 | briefs | A verification set too big used up the task's time; "shorten" and "keep every fact" pulled against each other -> name the smallest set of checks in the brief, and give a docs task a word target. |
| 2026-11-29 | checks | A suite that threw printed no totals, and that read as nothing wrong -> no "N of N" line means it did not finish; read the end of the log. |
| 2026-11-29 | checks | A dump of every word was identical while a span stole clicks -> a text dump cannot see hit-testing; run a suite that clicks (flow) after moving markup. |
| 2026-11-29 | checks | A proof read at the end of a scene lied, because arena suits thaw -> latch the thing as it happens, in the page, and read the latch. |
| 2026-11-29 | audit | `mise run audit --compare` showed 15 of 28 pairs differing with no change, and `getComputedStyle` lists custom properties -> trust the compare on menus only (battle screens are noisy); skip `--*` when comparing styles. |
| 2026-11-29 | css | A pinned row of buttons stopped short of the screen's edge -> `position: sticky` stops at the overlay's padding; look at the picture on a phone. |
| 2026-11-29 | worktrees | A hook refused commands in an agent's worktree -> plain, separate git commands: no `git -C`, no compound command, no heredoc with `cd`, no `pkill -f`/`pgrep -f` on a pattern that matches itself. Add files by path, never `git add -A`. The scratchpad is shared between agents. |
| 2026-11-29 | merging | `gh pr merge` was refused by the permission system until the owner asked for the merge in the conversation -> merge only on his own words; otherwise leave the PR open, verified, and list it for him. |
| 2026-11-29 | css | `--sel-line: var(--ours)` on `:root` froze the selected colour to blue for a player on the other side -> a custom property that refers to another resolves where it is declared; a token over a value JS overrides lower down (`--ours` on `#hud`) is declared there too (`:root,#hud`). |
| 2026-11-29 | checks | The computed-style dump missed that, because it never ran a battle -> a style dump that never runs a battle proves nothing about the HUD in a battle. |
| 2026-11-29 | reviews | The builders' own proofs missed what an independent review found -> run the reviewer before merging, and before every release. |
| 2026-11-29 | checks | The nine suites run one by one are 494 checks; the full `node tools/e2e.cjs` is 623 -> "every suite" means the full runner. |
| 2026-11-30 | rules | Hits were collected first and applied after, but each hit's speed was read at apply time, off velocities an earlier hit had changed -> collect-then-apply is only order-free if the values are collected too. |
| 2026-11-30 | checks | An edit made after the check had passed broke the sandbox -> rerun the check after the last edit, not before it. |
| 2026-11-30 | wire | A mirror's blade jumped in three-tick steps: the snapshot set its angle and nobody advanced it between snapshots -> a value a mirror only receives at 20 Hz is advanced in `advanceMirror`, and the renderer's check reads it between two snapshots. |
| 2026-11-30 | rules | A style sent on every command changed a swing-off world's hash -> a field of an option that is off is not applied at all; test that the off world hashes the same with and without it. |
| 2026-11-30 | briefs | A wording brief named three texts and the end screen's "reached 30 first" went unseen until review -> a wording task greps every string on the topic, and a rule change greps the sentences that describe the rule. |
| 2026-11-30 | orchestrating | A 60-minute screens agent waited 25 minutes on a full browser run and ended with no pictures or checks -> start an agent that needs the browser only after the full run ends, or give it code-only work and a second browser stage when the machine is free. |
| 2026-11-30 | keys | Tuck bound to Ctrl made Ctrl+W close the tab, read by the owner as "the roll crashes the game" -> a key a page cannot own (Ctrl, Alt, the system key) is refused as a binding (keys.js BROWSER_KEYS). |
| 2026-12-01 | code | A statement added after a line's trailing `//` comment never ran (giants' elbows and jaw, the landing knee, two test asserts) and every check passed -> `tools/check-comments.mjs` in `npm test`; end a line's code before its comment, never after. |
| 2026-12-01 | orchestrating | A brief told agents to wait while any other browser ran; one waited an hour -> the orchestrator queues browser jobs; agents run theirs with a timeout and never wait on others. |
| 2026-12-01 | rules | Chrome and Node differ in the last bits of Math.sin/cos/pow, so a page recording drifted from its Node replay -> src/sim uses dmath.js only; test/determinism.test.mjs guards it. |
| 2026-12-01 | checks | Bots that fly and giants that hunt broke the forest rope check twice -> a check about the pilot's own rope sleeps the bots and lays the giants down. |
| 2026-12-01 | briefs | Two rules changes were merged one after the other, and each re-took the same bot hash pins, so every merge conflicted -> run rule changes that touch bots one after another, or merge them into one branch before re-taking pins. |
| 2026-12-01 | checks | Auto quality lowered the graphics in the middle of a frame-time measurement, and bench-check reads exact slider text -> set `GFX.auto = false` before measuring; read a check's text assertions before changing the words they read. |
| 2026-12-01 | tests | An inherited draft lowered a shared test floor (200 -> 150 ropes) for a change in one half (the hunt), so the duel half lost its guard unseen -> a floor shared by two cases is split per case before one case's number moves |
| 2026-12-01 | briefs | A sim-rules brief asked for a tool in tools/, rows in docs/ and words in src/client/, which that role may not edit; the work came back undone -> check the brief's files against the agent's own file list, and give the rest to the orchestrator or another role |
| 2026-12-01 | client | A world mark fed by a lookup throttled to 0.1 s trailed the crosshair on every turn -> a mark drawn each frame is looked up again when the aim or the eye moves, not only on a timer |
| 2026-12-01 | rules | A "limb" outcome froze the arms, which sets disabled and scores, so the new rule still let a standing swing win -> a new outcome is checked against the scoring (w.score), not only against the event it emits |
| 2026-12-01 | measuring | The duel probe counted points as whole-suit freezes and missed arms-outs; "room vs blade" hid that giants, not falls, made most Outs, and a giant's Out scores for nobody -> count the score's own events (`out`), split by cause, before setting a target |
| 2026-12-01 | client | A client copy of a sim formula (the grip) drifted 0.62 m from the sim -> import the sim's helper, or test the client cue against a real swing |
