#!/usr/bin/env node
// Plays a workbench recording back in plain Node and says what happened in it: this is how an agent sees the owner play.
//   node tools/bench-replay.mjs clips/bench/<file>.json [--events] [--json]
// A recording (src/sandbox/record.js) is the world's config and seed, each pilot's command tick by tick, every edit a
// situation's staging made to the world, and a stateHash every 60 ticks. The replay makes the same world, feeds it the
// same things and compares the hashes: all equal means this is the battle that was played, bit for bit. One that
// differs is reported with its tick, and nothing after it is trusted. It exits 1 on a recording that does not replay.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { createWorld, step, drainEvents, stateHash, TUNE, STEP, LINE, GRAV, TRIM } from '../src/sim/index.js';
import { patch } from '../src/sandbox/record.js';
import { setTable } from '../src/sandbox/knobs.js';

const make = name => name === 'Vector3' ? new THREE.Vector3() : name === 'Quaternion' ? new THREE.Quaternion() : {};

// rec: a parsed recording. Returns { ok, diverged: tick | null, lastGood, ticks, seconds, events, counts, mine, topSpeed, me }
export function replay(rec) {
  if (!rec || rec.kind !== 'battleroom-bench' || !Array.isArray(rec.steps) || !Array.isArray(rec.hashes)) throw new Error('not a workbench recording');
  const was = { ...TUNE }; if (rec.tune) for (const k in rec.tune) if (k in TUNE && typeof rec.tune[k] === typeof TUNE[k] && rec.tune[k] !== null) TUNE[k] = rec.tune[k];
  const tables = { LINE, GRAV, TRIM }, undo = []; // a tuning knob turned while it was recorded: the same number, before the same tick, and the rules' own back afterwards
  try {
    const w = createWorld(rec.cfg), want = new Map(rec.hashes), events = [], counts = {};
    w.def = { ...w.def }; w.diff = { ...w.diff }; // its own copies: an edit to the battle's rules (a duel with no score to end it) must not reach the tables every world shares
    let diverged = null, lastGood = -1, topSpeed = 0;
    const check = () => { if (diverged !== null || !want.has(w.tick)) return; if (want.get(w.tick) === stateHash(w)) lastGood = w.tick; else diverged = w.tick; };
    const mine = () => w.pilots[0] ? w.pilots[0].soldier : null;
    check();
    for (const s of rec.steps) {
      if (s) {
        if (s.t) for (const [path, v] of s.t) { const old = setTable(tables, path, v); if (old !== undefined) undo.push([path, old]); }
        if (s.p) patch(w, s.p, make);
        if (s.c) for (const i in s.c) if (w.pilots[i]) w.pilots[i].cmd = structuredClone(s.c[i]);
        if (s.k) for (const i in s.k) if (w.pilots[i]) w.pilots[i].consumed = s.k[i];
      }
      step(w);
      for (const e of drainEvents(w)) { if (e.type === 'log') continue; counts[e.type] = (counts[e.type] || 0) + 1; events.push({ tick: w.tick, ...e }); }
      const m = mine(); if (m) topSpeed = Math.max(topSpeed, m.vel.length());
      check();
    }
    const me = mine() ? mine().id : -1, n = f => events.filter(f).length;
    // the owner's own fight, by what his suit did and what was done to it
    const tally = {
      cuts: n(e => e.type === 'cut' && e.by === me), cutsOnMe: n(e => e.type === 'cut' && e.id === me),
      glances: n(e => e.type === 'glance' && e.by === me), glancesOnMe: n(e => e.type === 'glance' && e.id === me),
      clashes: n(e => e.type === 'clash' && (e.a === me || e.b === me)), clashesWon: n(e => e.type === 'clash' && e.won === me),
      parries: n(e => e.type === 'guard' && e.id === me && e.keen), guards: n(e => e.type === 'guard' && e.id === me),
      swings: n(e => e.type === 'slash' && e.id === me), shots: n(e => e.type === 'shot' && e.id === me), pushes: n(e => e.type === 'push' && e.id === me), ropes: n(e => e.type === 'line' && e.id === me),
      freezesByMe: n(e => e.type === 'freeze' && e.by === me), freezesOnMe: n(e => e.type === 'freeze' && e.id === me), frozenWhole: n(e => e.type === 'freeze' && e.id === me && e.full),
    };
    return { ok: diverged === null, diverged, lastGood, gravity: w.gravity, tuned: rec.steps.flatMap(s => s && s.t ? s.t.map(([path, v]) => `${path} ${v}`) : []), ticks: w.tick, seconds: +(w.tick * STEP).toFixed(2), checks: rec.hashes.length, events, counts, tally, topSpeed: +topSpeed.toFixed(2), me, result: w.result ? { winner: w.result.winner, how: w.result.how } : null };
  } finally { Object.assign(TUNE, was); for (const [path, old] of undo.reverse()) setTable(tables, path, old); }
}

const short = v => typeof v === 'number' ? +v.toFixed(2) : Array.isArray(v) ? '[' + v.map(short).join(' ') + ']' : v;
export function report(rec, r, { events = false } = {}) {
  const rows = [
    ['Situation', `${rec.situation || '?'}${rec.params ? '  ' + rec.params : ''}`], ['Recorded', `${rec.when || '?'}${rec.device ? '  on ' + rec.device : ''}`],
    ['World', `battle ${rec.cfg.battle}, room ${rec.cfg.map}, arms ${rec.cfg.arms}, swing ${rec.cfg.swing ? 'on' : 'off'}, seed ${rec.cfg.seed}`],
    ['Length', `${r.ticks} ticks, ${r.seconds} s`],
    ...(r.gravity || r.tuned.length ? [['Tuning', `gravity ${r.gravity} m/s2 at the end${r.tuned.length ? '; tables written: ' + r.tuned.join(', ') : ''}`]] : []),
    ['Replay', r.ok ? `the same battle: ${r.checks} of ${r.checks} hashes equal` : `DIVERGED at tick ${r.diverged} (last equal hash at tick ${r.lastGood}): nothing after that tick is what was played`],
    ['Your suit', r.me < 0 ? 'no pilot in this world' : `soldier ${r.me}, top speed ${r.topSpeed} m/s`],
    ['Blade', `${r.tally.swings} swings: ${r.tally.cuts} cut, ${r.tally.glances} glanced off; ${r.tally.clashes} clashes (${r.tally.clashesWon} won)`],
    ['Guard', `${r.tally.guards} stopped, ${r.tally.parries} of them parried in the first moment`],
    ['Taken', `${r.tally.cutsOnMe} cuts and ${r.tally.glancesOnMe} glances on you; frozen parts ${r.tally.freezesOnMe}, whole ${r.tally.frozenWhole}`],
    ['Given', `${r.tally.freezesByMe} parts frozen by you; ${r.tally.shots} shots, ${r.tally.pushes} pushes, ${r.tally.ropes} ropes`],
    ['Events', Object.entries(r.counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'],
    ['Ended', r.result ? `winner ${r.result.winner} (${r.result.how})` : 'not ended'],
  ];
  const w = Math.max(...rows.map(x => x[0].length)); let out = rows.map(([k, v]) => `${k.padEnd(w)}  ${v}`).join('\n');
  if (events) out += '\n\n' + r.events.map(e => { const { tick, type, t, ...rest } = e; return `${String(tick).padStart(6)}  ${type.padEnd(9)} ${Object.entries(rest).map(([k, v]) => `${k}=${short(v)}`).join(' ')}`; }).join('\n');
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), file = args.find(a => !a.startsWith('--'));
  if (!file) { console.error('usage: node tools/bench-replay.mjs <recording.json> [--events] [--json]'); process.exit(2); }
  let rec; try { rec = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.error(`bench-replay: cannot read ${file}: ${e.message}`); process.exit(2); }
  let r; try { r = replay(rec); } catch (e) { console.error(`bench-replay: ${e.message}`); process.exit(2); }
  console.log(args.includes('--json') ? JSON.stringify(args.includes('--events') ? r : { ...r, events: undefined }) : report(rec, r, { events: args.includes('--events') }));
  process.exit(r.ok ? 0 : 1);
}
