# Plan: a body with weight

Spec: docs/superpowers/specs/2026-12-26-body-with-weight-design.md. Everything lands as numbers and branches of the 'swing' row in src/sim/moves.js; no map's name in the rules. Old recordings of other rooms keep their hashes.

- [x] 0. Bugs first (sim-rules): replay clips/try/1.json and 2.json; list every tick that loses over 4 m/s or moves him over 0.25 m more than his speed, with its cause. Keep the script as tools/run-report.mjs. This list is the test for the rest.
- [x] 1. Research, short: how shipped games define these (Titanfall 2, Mirror's Edge, Apex, Dying Light, Spider-Man): paces, jump heights, gravity, air control, wall run, landing. One table with sources; correct the starting numbers by it.
- [x] 2. Gravity, jump and air steering (sim-rules).
- [ ] 3. Paces and sprint (sim-rules, then the key and the setup in client-screens). Shift is Grab today: check bots, touch, pad, agents and the wire; a new command field needs sanitizeCommand and the wiki's API page.
- [x] 4. Momentum: landings, roll, wall run in and out (sim-rules).
- [x] 5. No sticking, ledges by themselves, grip gloves as a switch (sim-rules, then client-screens).
- [x] 6. The swing under the new gravity (sim-rules): tests ropeswing, flow, playground.
- [ ] 7. How a run looks and sounds: stride by pace, lean, steps, bob (client-screens).
- [x] 8. The test room's verdict keeps him in place (client-screens); beside any other task.
- [ ] 9. Films with real keys, his kind of run again through run-report, suites, frame rate, one link. Loop back to the task that is wrong until it is good.
