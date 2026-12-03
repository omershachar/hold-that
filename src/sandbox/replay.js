// A workbench recording fed back into a world, tick by tick: what tools/bench-replay.mjs does in plain Node and what
// tools/bench-film.mjs does inside the game's own page, so a film is the replay and not a second copy of it.
// No DOM, and the rules are handed in (sim): the page passes the copy its game runs on, so the world it films is the
// one the game draws. make(name) makes an object of a class an edit names (three's Vector3 and Quaternion).
import { patch } from './record.js';
import { TABLES } from '../client/tune.js';
import * as S from '../sim/index.js'; // every table the rules export, where the copy handed in has not got it


// Every table of the rules a recording can carry a change to: the tuning panel's own list (TABLES), so a table the panel learns to tune is replayed
// without a word here, and STRIKE (the swords in a room with gravity), named too, though the panel's list has carried it since #219, so a recording made before that still replays
export const REPLAY_TABLES = [...new Set([...TABLES, 'STRIKE'])];
// each table by name: the copy of the rules handed in where it has one (the page's game), else the rules' constants (the same module where both are one copy)
export function replayTables(sim = {}) {
  const t = {}; for (const n of REPLAY_TABLES) { t[n] = sim[n] || S[n]; if (!t[n] || typeof t[n] !== 'object') throw new Error(`the replay has no table ${n}`); } return t;
}
// a table's number by its path ('STRIKE.decide', 'BOT_FOREST.cruise.1'), only where a number already is: what was there, or undefined when nothing was written
export function writeTable(tables, path, v) { const p = String(path).split('.'); let o = REPLAY_TABLES.includes(p[0]) ? tables[p[0]] : null; for (let i = 1; o && i < p.length - 1; i++) o = o[p[i]]; const f = p[p.length - 1];
  if (!o || p.length < 2 || typeof o !== 'object' || typeof o[f] !== 'number' || typeof v !== 'number' || !Number.isFinite(v)) return undefined; const was = o[f]; o[f] = v; return was; }

export function isRecording(rec) { return !!rec && rec.kind === 'battleroom-bench' && Array.isArray(rec.steps) && Array.isArray(rec.hashes) && !!rec.cfg; }

// sim: { createWorld, stateHash, TUNE, LINE, GRAV, TRIM }. Returns { w, feed(), check(), done(), diverged, lastGood }:
// feed() just before each tick writes what the recording has for it; check() just after compares the hash where there is one
// A scene recording (v2: the scene, the seed and the command log, src/sim/scenes.js) is fed by the scene's own feeder: nothing is patched
export function startReplay(rec, sim, make = () => ({})) {
  if (S.isSceneRecording(rec)) return startSceneReplay(rec, sim);
  if (!isRecording(rec)) throw new Error('not a workbench recording');
  const { TUNE } = sim, was = { ...TUNE }; if (rec.tune) for (const k in rec.tune) if (k in TUNE && typeof rec.tune[k] === typeof TUNE[k] && rec.tune[k] !== null) TUNE[k] = rec.tune[k];
  const tables = replayTables(sim), undo = []; // a tuning knob turned while it was recorded: the same number, before the same tick, and the rules' own back at done()
  const w = sim.createWorld(rec.cfg), want = new Map(rec.hashes);
  w.def = { ...w.def }; w.diff = { ...w.diff }; // its own copies: an edit to the battle's rules (a duel with no score to end it) must not reach the tables every world shares
  const r = {
    w, diverged: null, lastGood: -1, get ended() { return w.tick >= rec.steps.length; },
    feed() {
      const s = rec.steps[w.tick]; if (!s) return;
      if (s.t) for (const [path, v] of s.t) { const old = writeTable(tables, path, v); if (old !== undefined) undo.push([path, old]); }
      if (s.p) patch(w, s.p, make);
      if (s.c) for (const i in s.c) if (w.pilots[i]) w.pilots[i].cmd = structuredClone(s.c[i]);
      if (s.k) for (const i in s.k) if (w.pilots[i]) w.pilots[i].consumed = s.k[i];
    },
    check() { if (r.diverged !== null || !want.has(w.tick)) return; if (want.get(w.tick) === sim.stateHash(w)) r.lastGood = w.tick; else r.diverged = w.tick; },
    done() { Object.assign(TUNE, was); for (const [path, old] of undo.reverse()) writeTable(tables, path, old); undo.length = 0; },
  };
  r.check(); return r;
}

function startSceneReplay(rec, sim) {
  const scene = S.sceneOfRecording(rec); if (!scene) throw new Error(`no scene ${rec.scene}`);
  const w = sim.createWorld({ ...scene.world, seed: rec.seed }), feed = S.sceneFeeder(scene, rec.log), want = new Map(rec.hashes);
  const r = {
    w, diverged: null, lastGood: -1, get ended() { return w.tick >= rec.ticks; },
    feed() { feed(w); },
    check() { if (r.diverged !== null || !want.has(w.tick)) return; if (want.get(w.tick) === sim.stateHash(w)) r.lastGood = w.tick; else r.diverged = w.tick; },
    done() { S.sandboxReset(w); },
  };
  r.check(); return r;
}
