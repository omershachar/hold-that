#!/usr/bin/env node
// A workbench recording of a battle between bots, made in plain Node with no page: bots need no input, so the
// recording is the world's config and seed, an empty step a tick, and the hashes. Something to film with
// tools/bench-film.mjs when there is no recording of the owner's own.
//   node tools/bench-make.mjs <duel|tdm|ctf|...> [--map forest] [--level 1] [--team 4] [--seconds 20] [--seed n] [--out clips/bench/<name>.json]
// --level is the bots' level as the menu counts it: 1 Launchie, 2 Soldier, 3 Commander.
import fs from 'node:fs';
import path from 'node:path';
import { createWorld, step, drainEvents, stateHash, STEP } from '../src/sim/index.js';
import { makeRecorder } from '../src/sandbox/record.js';

const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d; };
const battle = argv[0] && !argv[0].startsWith('--') ? (/^\d+$/.test(argv[0]) ? +argv[0] : argv[0]) : null;
if (battle === null) { console.error('usage: node tools/bench-make.mjs <duel|tdm|ctf|survival|0-9> [--map forest] [--level 1] [--team n] [--seconds 20] [--seed n] [--out file.json]'); process.exit(2); }
const map = arg('--map', undefined), level = +arg('--level', 2), team = arg('--team', null), seconds = +arg('--seconds', 20), seed = arg('--seed', null);
const cfg = { battle, diff: Math.max(0, Math.min(2, level - 1)), seats: [], ...(map ? { map } : {}), ...(team ? { team: +team } : {}), ...(seed ? { seed: +seed } : {}) };
const w = createWorld(cfg);
const name = `${battle}-${w.map}${team ? '-' + team + 'v' + team : ''}-L${level}-s${w.seed}`, out = path.resolve(arg('--out', `clips/bench/${name}.json`));
const rec = makeRecorder(w, { hash: stateHash, meta: { situation: `bots: ${battle}`, params: argv.slice(1).join(' '), when: new Date().toISOString(), device: 'node, bots only' } });
const n = Math.round(seconds / STEP), counts = {};
for (let i = 0; i < n && !w.result; i++) { rec.before(w); step(w); rec.after(w); for (const e of drainEvents(w)) counts[e.type] = (counts[e.type] || 0) + 1; }
const data = rec.done();
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(data));
console.log(`${out}\n${data.ticks} ticks (${(data.ticks * STEP).toFixed(1)} s), ${w.soldiers.length} soldiers, room ${w.map}, seed ${w.seed}${w.result ? `, ended: winner ${w.result.winner}` : ''}\nevents: ${Object.entries(counts).filter(([k]) => k !== 'log').sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}`);
