# Multiplayer: what is in place, and the path from here

## In place

- **The sim is host-agnostic.** `src/sim` runs unchanged in the browser, in Node tests and in `tools/sim.mjs`. No DOM, renderer or wall clock. A server can `import { createWorld, step } from '../src/sim/index.js'`.
- **Humans are pilots, not special cases.** `createWorld({ pilots: n })` seats n humans. Each one drives a soldier only through a per-tick command (`emptyCommand()` lists the fields). Unseated soldiers are AI, and a pilot whose suit is out can take over a toonmate.
- **Sides are parametric.** Gates, doctrine and commander logic are written in terms of `side` and `enemyGateZ(side)`. An army is either `commander: 'human'` (toon orders) or `'ai'`.
- **Output is an event stream.** Shots, freezes, pushes, corners and the end of the battle come out of `drainEvents(w)` as plain JSON. That is what a server sends to clients for effects.
- **Determinism and desync detection.** All randomness comes from the world's seeded stream. Same seed plus same commands gives the same state, which a test checks. `stateHash(w)` fingerprints the physical state; the client logs it at the end of every battle.

## Recommended path: server-authoritative, client prediction for your own body

```
 client ──cmd{seq,q,aim,crawl,buttons}──►  server: step(world) at 60 Hz
        ◄──snapshot{tick,soldiers[],events[]}── (20 Hz, delta-compressed)
 client: renders others interpolated ~100 ms behind; predicts its own pilot
         by replaying unacked commands on top of the last snapshot
```

Why this over lockstep: lockstep needs bit-identical floating point across machines. `Math.sin`, `cos`, `exp` and `log` are not guaranteed identical between browser engines (the AI uses them through `gauss()`), so cross-browser lockstep would desync. Server authority also makes cheating (aimbots aside) much harder.

## Work left

1. `server/`: a WebSocket endpoint (`ws` package, or Node's built-in once it is stable) with rooms. Each room holds one world and steps it on a timer.
2. A snapshot codec: per soldier, an id, position and velocity (quantized), a quaternion (smallest-three), a frozen-parts bitmask, tucked/grab/crawl flags. 80 soldiers come to about 1.5 KB unquantized, about 0.5 KB quantized.
3. Client: replace `step(world)` with "apply the latest snapshot plus predict own pilot"; leave everything else alone.
4. PvP drills: two `commander: 'human'` armies, `gateStep` enabled for both sides (it already takes a side), spawn both pilots' toons.
5. Lag compensation for the flash gun: rewind other soldiers to the shooter's view time before `castShot` (keep about 250 ms of position history per soldier).
