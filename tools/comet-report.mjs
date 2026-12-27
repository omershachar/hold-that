// How bots play Comet, bots against bots, no browser: node tools/comet-report.mjs [--seeds 20] [--from 1] [--map sphere,steel,hull,deep] [--levels 1,1] [--root <checkout>] [--jobs 4] [--json f] [--set '{"fetch":13}'] [--rule '{"bounce":0.6,"drag":0.35}']
// Each seed is one whole match (to 100 or the clock), the rooms taken in turn. --levels: each side's level (createWorld's minds, 0 Recruit .. 2 Commander). --root: another checkout's rules, for a before. --rule: numbers of the comet's rules (COMET.ball) for this run. --set: numbers of the bots' COMET_BOT (mind/comet.js) for this run, to try one.
// loose: the share of the match the comet is truly loose: dropped, bounced, nobody's (not carried, not waiting in the middle after a goal, not a throw in flight). in flight: a throw from the throw until it is taken, scores or first touches steel. loose + flight: the two together, what this column meant before. fetch: mean seconds from loose to taken. goals: per match, a minute of play, and per side over all.
// fly: fireflies caught a match. pass: a throw taken by a teammate of the thrower within 3 s. icpt: a throw taken by the other side within 3 s. side0: side 0's share of all points.
// bothScore: matches in which both sides put the comet through a ring. min: minutes a match lasts. errors: matches that threw or went NaN
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { fork } from 'node:child_process';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const root = arg('--root', null), seeds = Number(arg('--seeds', 20)), from = Number(arg('--from', 1)), maps = arg('--map', 'sphere,steel,hull,deep').split(','), levels = arg('--levels', '1,1').split(',').map(Number), set = arg('--set', null) && JSON.parse(arg('--set')), rule = arg('--rule', null) && JSON.parse(arg('--rule')), jobs = Number(arg('--jobs', 4));

// one match: what happened in it, as plain numbers
export async function playMatch({ root, seed, map, levels, set, rule }) {
  const { createWorld, step, drainEvents, STEP, COMET } = await import(root ? pathToFileURL(path.resolve(root, 'src/sim/index.js')).href : '../src/sim/index.js');
  if (set) Object.assign((await import(root ? pathToFileURL(path.resolve(root, 'src/sim/mind/comet.js')).href : '../src/sim/mind/comet.js')).COMET_BOT, set);
  if (rule) Object.assign(COMET.ball, rule);
  const w = createWorld({ battle: 'comet', pilots: 0, seed, map, crouch: true, freeHands: true, handgun: true, mind: 'new', minds: levels.map(level => ({ level, mind: 'new' })) });
  const out = { seed, map, ticks: 0, loose: 0, flight: 0, fetches: [], goals: [0, 0], fly: [0, 0], throws: 0, passes: 0, icpt: 0, score: null, time: 0, error: null };
  let looseAt = 0, thrown = null, inFlight = false;
  try {
    for (let i = 0; !w.result && i < (w.timeLimit + 5) / STEP; i++) {
      step(w); out.ticks++; if (w.ball.state === 'loose') out.loose++;
      for (const e of drainEvents(w)) {
        if (e.type === 'fly' && e.what === 'caught') out.fly[e.side]++;
        if (e.type !== 'ball') continue;
        if (e.what === 'thrown') { out.throws++; inFlight = true; thrown = { side: e.side, by: e.by, t: w.time }; looseAt = w.time; }
        else if (e.what === 'dropped' || e.what === 'back') { looseAt = w.time; inFlight = false; }
        else if (e.what === 'scored') { out.goals[e.side]++; thrown = null; inFlight = false; looseAt = w.time + 1.5; }
        else if (e.what === 'taken') { out.fetches.push(Math.max(0, w.time - looseAt));
          if (thrown && w.time - thrown.t <= 3 && e.by !== thrown.by) { if (e.side === thrown.side) out.passes++; else out.icpt++; } thrown = null; inFlight = false; }
      }
      if (inFlight && w.ball.dragT === 0) inFlight = false; // a bounce off the steel ends the flight
      if (inFlight && w.ball.state === 'loose') out.flight++;
      if (i % 600 === 0 && !w.soldiers.every(s => Number.isFinite(s.pos.x + s.vel.y + s.q.w))) throw new Error('NaN');
    }
  } catch (err) { out.error = String(err && err.stack || err); }
  out.score = w.score.slice(); out.time = w.time; return out;
}

if (process.argv[2] === '--child') {
  process.on('message', async m => { process.send(await playMatch(m)); process.exit(0); });
} else {
  const todo = []; for (let k = 0; k < seeds; k++) todo.push({ root, seed: from + k, map: maps[k % maps.length], levels, set, rule });
  const res = []; const self = new URL(import.meta.url).pathname;
  const worker = async () => { while (todo.length) { const t = todo.shift(); res.push(await new Promise((ok, no) => { const c = fork(self, ['--child']); c.once('message', ok); c.once('error', no); c.send(t); })); } };
  await Promise.all(Array.from({ length: Math.max(1, jobs) }, worker)); res.sort((a, b) => a.seed - b.seed);
  const sum = (f) => res.reduce((a, r) => a + f(r), 0), n = res.length, fetches = res.flatMap(r => r.fetches);
  const pts = [sum(r => r.score[0]), sum(r => r.score[1])];
  const s = { matches: n, levels, loose: sum(r => r.loose) / sum(r => r.ticks), flight: sum(r => r.flight) / sum(r => r.ticks), fetch: fetches.reduce((a, x) => a + x, 0) / (fetches.length || 1), goals: sum(r => r.goals[0] + r.goals[1]) / n, goals0: sum(r => r.goals[0]), goals1: sum(r => r.goals[1]),
    fly: sum(r => r.fly[0] + r.fly[1]) / n, throws: sum(r => r.throws) / n, passes: sum(r => r.passes) / n, icpt: sum(r => r.icpt) / n, side0: pts[0] / ((pts[0] + pts[1]) || 1), wins0: res.filter(r => r.score[0] > r.score[1]).length, wins1: res.filter(r => r.score[1] > r.score[0]).length,
    bothScore: res.filter(r => r.goals[0] > 0 && r.goals[1] > 0).length, min: sum(r => r.time) / n / 60, goalsMin: sum(r => r.goals[0] + r.goals[1]) / (sum(r => r.time) / 60), errors: res.filter(r => r.error).length };
  const pc = x => Math.round(100 * x) + '%', pc1 = x => (100 * x).toFixed(1) + "%", f1 = x => x.toFixed(1), f2 = x => x.toFixed(2);
  console.log('| Matches | Levels | Loose | In flight | Loose + flight | Fetch s | Goals/match | Goals/min | Goals 0-1 | Fireflies/match | Throws | Passes | Interceptions | Side 0 points | Wins 0-1 | Both score | Min | Errors |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  console.log(`| ${n} | ${levels.join('-')} | ${pc1(s.loose - s.flight)} | ${pc1(s.flight)} | ${pc1(s.loose)} | ${f1(s.fetch)} | ${f1(s.goals)} | ${f2(s.goalsMin)} | ${s.goals0}-${s.goals1} | ${f2(s.fly)} | ${f1(s.throws)} | ${f1(s.passes)} | ${f1(s.icpt)} | ${pc(s.side0)} | ${s.wins0}-${s.wins1} | ${s.bothScore}/${n} | ${f1(s.min)} | ${s.errors} |`);
  for (const r of res) if (r.error) console.error(`seed ${r.seed} ${r.map}: ${r.error}`);
  const j = arg('--json', null); if (j) fs.writeFileSync(j, JSON.stringify({ summary: s, matches: res }, null, 1));
}
