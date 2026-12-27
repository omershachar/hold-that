// Which mind fights better: node tools/bot-duel.mjs [--a new] [--b old] [--battles 0,0c,tdm,ctf] [--map sphere] [--seeds 20] [--from 900] [--most 240] [--level 1] [--jobs 3] [--set '{"k":1}']
// The same two sides but for their minds (createWorld's minds), every battle number played twice, once from each gate, so neither gate nor luck of the draw favours one. `0` is drill 1 with both armies attacking in lines,
// `0c` the same with both going from star to star. Prints who is ahead at the end, the enemies put out, and each mind's wasted aim and idle time
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as sim from '../src/sim/index.js';
import { recordBattle } from '../src/lab/record.js';
import { measureSide } from '../src/lab/measure.js';

import { TEAM } from '../src/sim/index.js';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const minds = [arg('--a', 'new'), arg('--b', 'old')], maps = arg('--map', 'sphere').split(','), seeds = Number(arg('--seeds', 20)), from = Number(arg('--from', 900)), most = Number(arg('--most', 240)), level = Number(arg('--level', 1)), jobs = Number(arg('--jobs', 3));
Object.assign(TEAM, JSON.parse(arg('--set', '{}'))); // (the squad mind's numbers, to try others)
function play({ b, map, seed, flip }) {
  const style = b.endsWith('c') ? { preset: 'gate', doctrine: 'cover' } : { preset: 'gate', doctrine: 'line' }, battle = /^\d/.test(b) ? parseInt(b, 10) : b, m = minds.map(mind => ({ level, ...style, mind }));
  const r = recordBattle(sim, { battle, map, seed, minds: flip ? [m[1], m[0]] : m, crouch: true, freeHands: true, handgun: true }, { most }), s = [measureSide(r, 0), measureSide(r, 1)], out = r.score.at(-1) || s.map(x => x.outs); // (a drill: enemies put out; an arena: its own score)
  const turn = x => (flip ? [x[1], x[0]] : x); return { b, map, score: turn(out), outs: turn(s.map(x => x.outs)), wasted: turn(s.map(x => x.wasted)), idle: turn(s.map(x => x.idle)), shots: turn(s.map(x => x.shots)), hits: turn(s.map(x => x.hits)), noWay: turn(s.map(x => x.noWay)), chance: turn(s.map(x => x.chance)), won: r.result && r.result.winner != null ? (flip ? 1 - r.result.winner : r.result.winner) : null, time: r.time };
}
if (process.send) { process.on('message', t => process.send(play(t))); } else {
  const todo = [], done = []; for (const map of maps) for (const b of arg('--battles', '0,0c,tdm,ctf').split(',')) for (let i = 0; i < seeds; i++) for (const flip of [false, true]) todo.push({ b, map, seed: from + i * 17, flip });
  await Promise.all(Array.from({ length: jobs }, () => new Promise(end => { const k = fork(fileURLToPath(import.meta.url), process.argv.slice(2)), next = () => { const t = todo.shift(); if (t) k.send(t); else { k.kill(); end(); } }; k.on('message', r => { done.push(r); next(); }); k.on('exit', c => { if (c) { console.error('a worker died'); process.exit(1); } }); next(); })));
  const avg = (l, f) => { const v = l.map(f).filter(Number.isFinite); return v.reduce((x, y) => x + y, 0) / v.length; }, pc = x => (100 * x).toFixed(0) + ' %', two = (l, f, say) => `${say(avg(l, r => f(r)[0]))} / ${say(avg(l, r => f(r)[1]))}`, n1 = x => x.toFixed(1);
  // the average lead and its standard error: a lead under twice the error may be luck
  const margin = l => { const d = l.map(r => r.score[0] - r.score[1]), m = d.reduce((x, y) => x + y, 0) / d.length, e = Math.sqrt(d.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, d.length - 1) / d.length); return `${m > 0 ? '+' : ''}${n1(m)} ± ${n1(e)}`; };
  console.log(`| Battle | Ahead: ${minds[0]} - ${minds[1]} (level) | Score | Margin, and how sure | Shots | Hits a shot | Wasted aim | Idle | Found no way | By chance | Seconds |\n|---|---|---|---|---|---|---|---|---|---|---|`);
  for (const key of [...new Set(done.map(r => r.b + ' ' + r.map))].sort()) { const l = done.filter(r => r.b + ' ' + r.map === key), a = l.filter(r => r.score[0] > r.score[1]).length, b = l.filter(r => r.score[1] > r.score[0]).length;
    console.log(`| ${key} | **${a} - ${b}** (${l.length - a - b}) | ${two(l, r => r.score, n1)} | ${margin(l)} | ${two(l, r => r.shots, n1)} | ${two(l, r => r.hits.map((h, i) => h / Math.max(1, r.shots[i])), pc)} | ${two(l, r => r.wasted, pc)} | ${two(l, r => r.idle, pc)} | ${two(l, r => r.noWay, x => (100 * x).toFixed(1) + ' %')} | ${two(l, r => r.chance, x => (100 * x).toFixed(1) + ' %')} | ${avg(l, r => r.time).toFixed(0)} |`); }
}
