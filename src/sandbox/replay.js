// A workbench recording fed back into a world, tick by tick: what tools/bench-replay.mjs does in plain Node and what
// tools/bench-film.mjs does inside the game's own page, so a film is the replay and not a second copy of it.
// No DOM, and the rules are handed in (sim): the page passes the copy its game runs on, so the world it films is the
// one the game draws. make(name) makes an object of a class an edit names (three's Vector3 and Quaternion).
import { patch } from './record.js';
import { setTable } from './knobs.js';
import { BOT_FOREST } from '../sim/forestbot.js'; // the bots' numbers the tuning panel writes (not on the sim's public surface yet); the same module the page's game uses

export function isRecording(rec) { return !!rec && rec.kind === 'battleroom-bench' && Array.isArray(rec.steps) && Array.isArray(rec.hashes) && !!rec.cfg; }

// sim: { createWorld, stateHash, TUNE, LINE, GRAV, TRIM }. Returns { w, feed(), check(), done(), diverged, lastGood }:
// feed() just before each tick writes what the recording has for it; check() just after compares the hash where there is one
export function startReplay(rec, sim, make = () => ({})) {
  if (!isRecording(rec)) throw new Error('not a workbench recording');
  const { TUNE } = sim, was = { ...TUNE }; if (rec.tune) for (const k in rec.tune) if (k in TUNE && typeof rec.tune[k] === typeof TUNE[k] && rec.tune[k] !== null) TUNE[k] = rec.tune[k];
  const tables = { LINE: sim.LINE, GRAV: sim.GRAV, TRIM: sim.TRIM, BOT_FOREST: sim.BOT_FOREST || BOT_FOREST }, undo = []; // a tuning knob turned while it was recorded: the same number, before the same tick, and the rules' own back at done()
  const w = sim.createWorld(rec.cfg), want = new Map(rec.hashes);
  w.def = { ...w.def }; w.diff = { ...w.diff }; // its own copies: an edit to the battle's rules (a duel with no score to end it) must not reach the tables every world shares
  const r = {
    w, diverged: null, lastGood: -1, get ended() { return w.tick >= rec.steps.length; },
    feed() {
      const s = rec.steps[w.tick]; if (!s) return;
      if (s.t) for (const [path, v] of s.t) { const old = setTable(tables, path, v); if (old !== undefined) undo.push([path, old]); }
      if (s.p) patch(w, s.p, make);
      if (s.c) for (const i in s.c) if (w.pilots[i]) w.pilots[i].cmd = structuredClone(s.c[i]);
      if (s.k) for (const i in s.k) if (w.pilots[i]) w.pilots[i].consumed = s.k[i];
    },
    check() { if (r.diverged !== null || !want.has(w.tick)) return; if (want.get(w.tick) === sim.stateHash(w)) r.lastGood = w.tick; else r.diverged = w.tick; },
    done() { Object.assign(TUNE, was); for (const [path, old] of undo.reverse()) setTable(tables, path, old); undo.length = 0; },
  };
  r.check(); return r;
}
