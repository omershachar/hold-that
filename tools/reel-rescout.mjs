#!/usr/bin/env node
// The showreel scouted again after a rule change, with no human pick (`mise run reel`). The recording (src/sim/showreel-data.js) is held to hashes, so a change to the rules breaks some of its clips.
//   node tools/reel-rescout.mjs [--seeds 300] [--battle 0,tdm,ctf] [--map sphere] [--jobs n] [--force] [--dry] [--not-last 138:0]
// 1. Every clip replays to its recorded kills and hash and the reel tests pass: nothing to do (--force scouts all the same).
// 2. The scout's battles (src/sim/showreel.js, every seed of every battle, in --jobs workers) are cut into clips. A clip the title plays (REEL_PLAY) is kept if the same battle still cuts the same clip
//    (seed, battle, first and last tick) and it passes test/reel.test.mjs alone (REEL_TRY, its picture's rules, not the whole reel's totals).
// 3. A clip that is not kept is replaced by the best candidates, best first, each judged alone the same way: one clip a battle, no two telling the same weapon story, first the ones that show what the reel
//    is missing (an opener, a cut in flight, a gun kill, a grenade, the blade), until it shows them all and runs REEL_SECONDS or more.
// 4. The reel is written (the recording, the opener first then best first; REEL_PLAY in src/client/reel.js, the playing order, a new clip in the place of the one it replaces), and the whole reel is run through
//    test/reel.test.mjs and test/showreel.test.mjs. A clip a failure names (or the one that pulls a failed average down most) is dropped with its battle and replaced, and the run tried again. If it never passes, the files are put back and it exits 1.
// The last clip is the one a kept clip that was last before, never one of --not-last: the browser's cut check (tools/e2e-flow.cjs) times the cut from the last clip round to the first, and with 138:0 last
// it drew a 350 ms frame. That check is not run here: after a change of the reel, `ONLY=reel node tools/e2e-flow.cjs <url>`.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { reelRun, reelClips, REEL } from '../src/sim/index.js';

const hz = REEL.hz, C = REEL.clip, TICKS = C.latest + C.most * hz;
// a worker: the battles it is given, cut into clips
if (!isMainThread) {
  const out = []; for (const { config, seed } of workerData) { const run = reelRun(config, seed, TICKS); for (const st of run.stars) for (const c of reelClips(run, st)) out.push({ config, seed, ...c }); }
  parentPort.postMessage(out);
} else await main();

async function main() {
  const root = fileURLToPath(new URL('..', import.meta.url)), DATA = join(root, 'src/sim/showreel-data.js'), LIST = join(root, 'src/client/reel.js'), t0 = Date.now();
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, has = k => process.argv.includes(k), secs = () => ((Date.now() - t0) / 1000).toFixed(0) + ' s';
  const seeds = Number(arg('--seeds', 300)), jobs = Number(arg('--jobs', Math.max(2, availableParallelism() - 1))), maps = arg('--map', 'sphere').split(','), notLast = arg('--not-last', '138:0').split(',');
  const num = b => /^\d+$/.test(b) ? Number(b) : b, battles = arg('--battle', '0,tdm,ctf').split(',').map(num);
  const { SHOWREEL } = await import(join(root, 'src/sim/showreel-data.js')), { REEL_PLAY, REEL_SECONDS, reelClips: filmed, clipKey, strikes } = await import(join(root, 'src/client/reel.js')), { reelSource } = await import('./showreel-file.mjs');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), exact = (a, b) => a.seed === b.seed && same(a.config, b.config) && a.from === b.from && a.to === b.to;
  const dataWas = readFileSync(DATA, 'utf8'), listWas = readFileSync(LIST, 'utf8'), tmp = mkdtempSync(join(tmpdir(), 'reel-'));
  const runTests = (files, env = {}) => new Promise(res => { const p = spawn(process.execPath, ['--test', ...files], { cwd: root, env: { ...process.env, ...env } }); let o = ''; p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d); p.on('close', code => res({ ok: code === 0, out: o })); });

  // 1. does the reel still replay?
  const replays = SHOWREEL.clips.every(c => { const r = reelRun(c.config, c.seed, c.to, { hashAt: [c.to] }), st = r.stars.find(s => s.id === c.star), k = ms => ms.filter(m => m.kind === 'kill' && m.t >= c.from && m.t <= c.to).map(m => `${m.t}:${m.on}:${m.weapon}`).join();
    return st && r.hashes[c.to] === c.hash && k(st.moments) === k(c.moments); });
  if (replays && !has('--force')) { const t = await runTests(['test/reel.test.mjs', 'test/showreel.test.mjs']); if (t.ok) { console.log(`nothing to do: all ${SHOWREEL.clips.length} clips replay to their recorded kills and hashes and the reel tests pass (${secs()})`); return; } console.log('the clips replay, but the reel tests fail: scouting'); }
  else console.log(replays ? 'the clips replay; scouting all the same (--force)' : 'the rules changed under the showreel: scouting');

  // 2. every battle, cut into clips, in workers
  const work = []; for (const battle of battles) for (const map of maps) for (let seed = 1; seed <= seeds; seed++) work.push({ config: { battle, map, diff: 1, arms: 'mixed', seats: [], pilots: 0, star: true, crouch: true, freeHands: true }, seed });
  const parts = Array.from({ length: jobs }, (_, i) => work.filter((_, n) => n % jobs === i)).filter(p => p.length);
  const all = (await Promise.all(parts.map(p => new Promise((res, rej) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: p }); w.once('message', res); w.once('error', rej); })))).flat().sort((a, b) => b.score - a.score);
  console.log(`${all.length} clips cut from ${work.length} battles (${secs()})`);

  // judging alone: the reel tests on one clip, several at once; each clip judged once
  const judged = new Map(), name = c => `${clipKey(c)}@${c.from}-${c.to}`;
  const judge = list => Promise.all(list.filter(c => !judged.has(name(c))).map(async (c, i) => { const f = join(tmp, `try-${name(c).replace(/[:@]/g, '_')}.json`); writeFileSync(f, JSON.stringify({ reel: { config: c.config, seed: c.seed, star: c.star, clips: [c] }, play: [clipKey(c)], alone: true }));
    const t = await runTests(['test/reel.test.mjs'], { REEL_TRY: f }), both = t.out.match(/desktop 1280x720: .*both suits on screen at (\d+) of (\d+)/), cuts = [...t.out.matchAll(/: (\d+) cuts in (\d+) s/g)].map(m => [Number(m[1]), Number(m[2])]);
    // what it gives the reel's averages: strikes with both suits on screen at 720p, and the most cuts it makes at any screen
    c.both = both ? [Number(both[1]), Number(both[2])] : [0, 0]; c.cuts = cuts.reduce((a, b) => b[0] > a[0] ? b : a, [0, 0]); judged.set(name(c), t.ok); }));
  const pool = async (list, n) => { for (let i = 0; i < list.length; i += n) await judge(list.slice(i, i + n)); };

  // kept: a clip the title plays that its battle still cuts the same and that passes alone
  const old = REEL_PLAY.map(k => SHOWREEL.clips.find(c => clipKey(c) === k)).filter(Boolean), again = old.map(o => all.find(c => exact(c, o)) || null);
  await pool(again.filter(Boolean), jobs);
  const slots = again.map(c => c && judged.get(name(c)) ? c : null), banned = new Set();
  console.log(`kept ${slots.filter(Boolean).length} of ${old.length}: ${slots.filter(Boolean).map(clipKey).join(', ') || '-'}; ${old.filter((o, i) => !slots[i]).map(o => `${clipKey(o)} (${again[old.indexOf(o)] ? 'fails alone' : 'its battle went another way'})`).join(', ') || 'none'} to replace (${secs()})`);

  // what a reel is missing: an opener first, the recording's shows (showreel.test.mjs), the played strikes (reel.test.mjs), then length
  const lenOf = c => { const [f] = filmed({ clips: [c] }); return (f.to - f.from) / hz; }, strikesOf = c => strikes(filmed({ clips: [c] })[0]).map(k => k.weapon);
  const wants = list => { const got = list.filter(Boolean), w = []; if (!got[0] || !got[0].opens) w.push(['opens', c => c.opens]);
    for (const n of ['pass', 'gun', 'grenade']) if (!got.some(c => c.needs.includes(n))) w.push([n, c => c.needs.includes(n)]);
    if (!got.some(c => strikesOf(c).includes('blade'))) w.push(['blade', c => strikesOf(c).includes('blade')]);
    if (!got.some(c => strikesOf(c).some(k => k === 'grenade' || k === 'throw'))) w.push(['thrown', c => strikesOf(c).some(k => k === 'grenade' || k === 'throw')]);
    if (!got.some(c => c.moments.some(m => m.kind === 'near'))) w.push(['near', c => c.moments.some(m => m.kind === 'near')]);
    const kills = got.flatMap(c => c.moments.filter(m => m.kind === 'kill')), rifle = kills.filter(k => k.weapon === 'm24');
    if (rifle.length * 2 < kills.length || rifle.reduce((n, k) => n + k.range, 0) / (rifle.length || 1) <= C.long) w.push(['rifle', c => c.by.m24 * 2 >= c.kills && c.rifleRange > C.long]);
    return w; };
  const total = list => list.filter(Boolean).reduce((n, c) => n + lenOf(c), 0);
  const fits = (list, c) => !banned.has(clipKey(c)) && !list.some(p => p && (clipKey(p) === clipKey(c) || p.story === c.story));
  // fill: the empty slots, then more at the end until the reel shows everything and runs REEL_SECONDS, at most 12 clips
  const fill = async list => {
    for (let round = 0; round < 400; round++) {
      const w = wants(list), empty = list.indexOf(null), long = total(list) >= REEL_SECONDS && list.filter(Boolean).length >= 6;
      if (!w.length && empty < 0 && long) return list;
      if (list.filter(Boolean).length >= 12 && empty < 0) return list;
      // long enough for the places left to fill the reel's length (twelve clips at most: of eight-second ones it never would), while there are any; else any length
      const need = w[0], fit = all.filter(c => fits(list, c) && (!need || need[1](c))), least = (REEL_SECONDS - total(list)) / Math.max(1, 12 - list.filter(Boolean).length), longer = fit.filter(c => lenOf(c) >= least), cands = [...longer, ...fit.filter(c => !longer.includes(c))];
      if (!cands.length) { if (need) { console.log(`no candidate left that shows ${need[0]}`); return null; } if (empty >= 0) { list.splice(empty, 1); continue; } return list; }
      // the best few judged at once, the best that passes taken
      let pick = null; for (let i = 0; !pick && i < cands.length; i += jobs) { const some = cands.slice(i, i + jobs); await judge(some); pick = some.find(c => judged.get(name(c))) || null; }
      if (!pick) { if (need) { console.log(`no candidate that shows ${need[0]} passes alone`); return null; } return list; }
      if (need && need[0] === 'opens') { if (list[0] && list[0] !== null && empty !== 0) list.unshift(pick); else list[0] = pick; } else if (empty >= 0) list[empty] = pick; else list.splice(Math.max(0, list.length - 1), 0, pick);
      console.log(`  + ${clipKey(pick)} @${pick.from}-${pick.to} (score ${pick.score}, ${lenOf(pick).toFixed(1)} s${need ? ', for ' + need[0] : ''}); ${judged.size} judged (${secs()})`);
    }
    return null;
  };

  // 4. write, run the whole reel, drop what a failure names, again
  let list = slots.slice(), lastWas = slots[slots.length - 1];
  const restore = () => { writeFileSync(DATA, dataWas); writeFileSync(LIST, listWas); };
  for (let attempt = 1; attempt <= 16; attempt++) {
    list = await fill(list); if (!list) break;
    list = list.filter(Boolean);
    // the last: the clip that was last, if kept; else a kept one not in --not-last; never a --not-last clip
    const okLast = c => !notLast.includes(clipKey(c)) && list.indexOf(c) > 0, last = list.includes(lastWas) && okLast(lastWas) ? lastWas : [...list].reverse().find(c => okLast(c) && slots.includes(c)) || [...list].reverse().find(okLast);
    if (last) { list.splice(list.indexOf(last), 1); list.push(last); }
    // the recording: the opener, then best first; each clip's hash at its end, its battle once more
    const rec = [list[0], ...list.slice(1).sort((a, b) => b.score - a.score)];
    for (const c of rec) if (!c.hash) c.hash = reelRun(c.config, c.seed, c.to, { hashAt: [c.to] }).hashes[c.to];
    const play = list.map(clipKey);
    if (has('--dry')) { console.log(`would write ${rec.length} clips, ${total(list).toFixed(1)} s, playing ${play.join(', ')}`); rmSync(tmp, { recursive: true, force: true }); return; }
    writeFileSync(DATA, reelSource(rec, hz)); writeFileSync(LIST, listWas.replace(/export const REEL_PLAY = \[[^\]]*\];/, `export const REEL_PLAY = [${play.map(k => `'${k}'`).join(', ')}];`));
    const t = await runTests(['test/reel.test.mjs', 'test/showreel.test.mjs']);
    if (t.ok) { console.log(`wrote the reel: ${rec.length} clips, ${total(list).toFixed(1)} s, playing ${play.join(', ')}; the reel tests pass (${secs()}). Kept ${list.filter(c => slots.includes(c)).map(clipKey).join(', ') || 'none'}; new ${list.filter(c => !slots.includes(c)).map(clipKey).join(', ') || 'none'}`); rmSync(tmp, { recursive: true, force: true }); return; }
    // which clip: a failure that names `clip n` (its place in the recording) drops that one; one of the reel's averages, the clip that pulls it down most (both suits at a strike, the pace of the cuts);
    // a reel too short, its shortest; anything else, the clip of the lowest score after the opener
    const errors = [...t.out.matchAll(/^\s+error: (.*)$/gm)].map(m => m[1]), named = [...new Set(errors.flatMap(e => [...e.matchAll(/clip (\d+)/g)].map(m => Number(m[1]))))].filter(n => n < rec.length);
    const rest = rec.slice(1), worst = f => rest.reduce((a, b) => f(b) < f(a) ? b : a);
    const drop = errors.some(e => / s of reel/.test(e)) ? [rest.reduce((a, b) => lenOf(b) < lenOf(a) ? b : a)] : named.length ? named.map(n => rec[n]) : errors.some(e => /both suits/.test(e)) ? [worst(c => c.both[1] ? c.both[0] / c.both[1] : 1)] : errors.some(e => /a cut every/.test(e)) ? [worst(c => c.cuts[0] ? c.cuts[1] / c.cuts[0] : 99)] : [rest[rest.length - 1] || rec[0]];
    const fails = errors.map(e => e.slice(0, 100));
    console.log(`the whole reel fails (${fails.join(' | ')}): dropping ${drop.map(clipKey).join(', ')}`);
    for (const c of drop) { banned.add(clipKey(c)); list[list.indexOf(c)] = null; const s = slots.indexOf(c); if (s >= 0) slots[s] = null; }
  }
  restore(); rmSync(tmp, { recursive: true, force: true }); console.error(`the reel could not be made to pass: the files are as they were (${secs()})`); process.exit(1);
}
