# The ghost menu Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O on the title makes you a ghost in the battle behind it; enter a body to play it (not counted), Restart for a counted fresh one, fly out for the next battle; online, the dead and watchers can type a line everyone sees.

**Architecture:** The title's battle is a local world (`startTitle` / the reel). `flyIn()` makes it a world of your own (`w.own = true`), puts a ghost pilot in it with `jumpIn(w, GHOST)` and starts it as a battle the way the Bot Lab's Jump in does (`startBattle(w.battle, { world, noIntro })`), with `state.late` set so `endBattle` keeps no record, and `SBX.last` set to the title's own plan so Restart builds it fresh. Online, a new `say` message goes to the room, which checks the sender is out or watching, caps and rate-limits it, and sends it as a `log` event.

**Tech Stack:** plain JS ES modules, node --test, Playwright suites in tools/.

**Spec:** docs/superpowers/specs/2026-12-21-ghost-menu-design.md

## Global Constraints

- Old worlds replay unchanged: `own` is set only when O is pressed; the reel and showreel tests keep their hashes.
- A ghost line: at most 120 characters, one per 2 s a connection, only from a player whose soldier is not active, or a watcher. Shown with the name, as text (never HTML).
- `say` bumps `PROTOCOL` to 39, with a line in protocol.js, a row on the wiki's API page and a line on Multiplayer.
- Online the ghost stays fly-only (`ghostPower` is false online, unchanged).

## Review Focus

1. O pressed while a menu panel (Settings, Modes) is open over the title: flies in from that too, the panel closed.
2. A jumped-in battle that ends: the end screen shows, nothing saved to `standings` or `unlocked`.
3. Restart after flying in: a fresh battle of the same kind, which does count.
4. A `say` from a living player, or an empty / over-long / too-fast one: dropped or cut, never broadcast as is.
5. Fly-out on the reel's clip world: the next title battle comes, the ghost in it.

---

### Task 1: The dead talk (server + wire)

**Files:** Modify `server/rooms.mjs` (handler `say`, `WATCHER_MAY`), `server/room.mjs` (`say(io, c, m)`), `src/net/protocol.js` (`PROTOCOL = 39`, `SAY = { max: 120, everyMs: 2000 }`). Test: `test/say.test.mjs`.

**Interfaces:** Produces: client message `{ t: 'say', text }`; event `{ type: 'log', t, text: '<name> (out): <text>', cls: 'dead', say: true }` to everyone in the room and its watchers.

- [ ] Test (real server on port 0, `wsClient`): a player whose soldier is frozen says "hi" and both players and a watcher get a log event whose text ends with "hi"; a living player's say reaches nobody; a second say within 2 s is dropped; 300 characters arrive cut to 120.
- [ ] Run, fails. Implement. Run, passes. Commit.

### Task 2: Fly into the title's battle

**Files:** Modify `src/client/main.js` (`flyIn()`, the O key on title/menus/end, `state.late` in `endBattle`'s `campaign`, `TITLE.plan` kept by `startTitle`), `index.html` + `src/client/words.js` (a ghost button on the title strip, its word), `tools/e2e-flow.cjs` (checks).

- [ ] Browser check: O on the title gives `state.mode === 'play'`, the ghost on (`GH.on`), the same world tick going on; Space on a soldier makes you him; `endBattle` with `state.late` leaves `standings` and `unlocked` as they were; Restart gives `state.late === false` and a fresh world.
- [ ] Implement; run e2e-flow; commit.

### Task 3: Fly out for the next battle; Enter to talk online

**Files:** `src/client/main.js` (in the ghost's fly step: past `half + FLY.out * 0.9` in a battle flown into from the title, `startTitle()` then `flyIn()` from the opposite side; Enter as a ghost or a watcher online opens a one-line input, sent as `say`), `src/client/net.js` (`say(text)`), wiki pages.

- [ ] Browser check: a ghost moved past the wall lands in a new world, still a ghost. Online check (two pages): one frozen, types a line, the other's feed shows it.
- [ ] Implement; run; commit; wiki.
