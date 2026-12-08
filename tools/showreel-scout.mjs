#!/usr/bin/env node
// The showreel scout: all-bot battles with a star (createWorld's `star`) played with no browser, cut into clips of 8 to 20 s, and the best clips picked across every seed (src/sim/showreel.js).
//   node tools/showreel-scout.mjs [--seeds 20] [--from 1] [--battle ctf,tdm,0@8/16] [--map sphere,hull] [--diff 1] [--arms mixed] [--clips 7] [--pick 29:0@570-1669,...] [--json out.json] [--write]
// --battle and --map take lists: every pair is run for every seed, for as long as a clip may start late (REEL.clip.latest) and run. A battle may name its sides' sizes: `0@8/16` is drill 1, 8 against 16.
// A clip must have a rifle kill and a launch, the rifle making half its kills, the star whole throughout, and at most one kill at the enemy's door (REEL.clip); it is scored on kills a second, rifle kills
// and their range, the other weapons in it, a rope, the enemy's fire at the star, less victims in a heap (REEL.clipScore). The pick: the best clip that can open the reel (the star seen clear, a rifle kill
// in its first seconds) goes first; then the best clip for each thing the reel must show (a cut in flight, a grenade, a gun kill, a rope); then the best of the rest, best first. No two share a weapon
// story, and no two overlap in one battle.
// --pick names the clips to record (`29:0@570-1669`: seed, battle, first and last tick), the opener first, and the scout's own pick is not made: for a pick made with each clip's picture judged, which the
// scout cannot see (the title's camera is the client's, and test/reel.test.mjs holds every recorded clip to it).
// It prints the picked clips, the reel's totals against its targets, and for the whole battles the star's numbers and the enemy's shots aimed at it a minute.
// --write records them as the reel: src/sim/showreel-data.js, each clip's config, seed, star, from, to, moments and the hash at `to` that the test holds it to.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { reelRun, reelClips, REEL } from '../src/sim/showreel.js';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, has = k => process.argv.includes(k);
const seeds = Number(arg('--seeds', 20)), from = Number(arg('--from', 1)), want = Number(arg('--clips', 7)), diff = Number(arg('--diff', 1)), arms = arg('--arms', 'mixed');
const num = b => /^\d+$/.test(b) ? Number(b) : b, battles = arg('--battle', 'ctf').split(',').map(b => { const [name, team] = b.split('@'); return { battle: num(name), ...(team ? { team: team.includes('/') ? team.split('/').map(Number) : Number(team) } : {}) }; });
const maps = arg('--map', 'sphere').split(','), hz = REEL.hz, C = REEL.clip, ticks = C.latest + C.most * hz, NEEDS = ['pass', 'grenade', 'gun', 'swing'], all = [], tot = { n: 0, kills: 0, outs: 0, fire: 0, near: 0, by: {} };
for (const b of battles) for (const map of maps) for (let seed = from; seed < from + seeds; seed++) {
  const config = { ...b, map, diff, arms, seats: [], pilots: 0, star: true };
  const run = reelRun(config, seed, ticks);
  for (const st of run.stars) { tot.n++; tot.kills += st.kills.length; tot.outs += st.outs; tot.fire += st.fire.length; tot.near += st.moments.filter(m => m.kind === 'near').length; for (const k of st.kills) tot.by[k.weapon] = (tot.by[k.weapon] || 0) + 1;
    for (const c of reelClips(run, st)) all.push({ config, seed, ...c }); }
}
all.sort((a, b) => b.score - a.score);
// the pick
const picked = [], same = (a, b) => a.seed === b.seed && JSON.stringify(a.config) === JSON.stringify(b.config), fits = c => !picked.some(p => p.story === c.story || (same(p, c) && c.from <= p.to && p.from <= c.to));
const named = arg('--pick', null), pickKey = c => `${c.seed}:${c.config.battle}@${c.from}-${c.to}`; let opener = null;
if (named) { for (const k of named.split(',')) { const c = all.find(x => pickKey(x) === k); if (!c) { console.error(`--pick: no clip ${k} in these battles`); process.exit(1); } picked.push(c); } opener = picked[0]; }
else {
  opener = all.find(c => c.opens); if (opener) picked.push(opener);
  for (const need of NEEDS) { if (picked.length >= want || picked.some(p => p.needs.includes(need))) continue; const c = all.find(x => x.needs.includes(need) && fits(x)); if (c) picked.push(c); }
  for (const c of all) { if (picked.length >= want) break; if (fits(c)) picked.push(c); }
}
picked.sort((a, b) => (b === opener) - (a === opener) || b.score - a.score);
// the hash at each clip's end: its battle once more, to the last `to` of its clips
const groups = new Map(); for (const c of picked) { const k = JSON.stringify([c.config, c.seed]); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
let stepped = 0; for (const list of groups.values()) { const end = Math.max(...list.map(c => c.to)), run = reelRun(list[0].config, list[0].seed, end, { hashAt: list.map(c => c.to) }); stepped += end; for (const c of list) c.hash = run.hashes[c.to]; }

const pad = (v, n) => String(v).padStart(n), s1 = t => (t / hz).toFixed(1), by = o => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', ') || '-', mins = tot.n * ticks / hz / 60, name = c => `${c.battle}${c.team ? '@' + [].concat(c.team).join('/') : ''}`;
console.log(`${all.length} clips cut from ${tot.n} battles of ${ticks / hz} s (${battles.map(name).join(',')} in ${maps.join(',')}, diff ${diff}, arms ${arms}).`);
console.log(`the star, a battle: ${(tot.kills / tot.n).toFixed(1)} kills (${by(Object.fromEntries(Object.entries(tot.by).map(([k, v]) => [k, (v / tot.n).toFixed(1)])))}), out ${(tot.outs / tot.n).toFixed(1)} times; the enemy's shots aimed at it ${(tot.fire / mins).toFixed(1)} a minute, near misses (under ${REEL.near} m) ${(tot.near / mins).toFixed(1)} a minute`);
console.log(`the ${picked.length} picked, the opener first, then best first:`);
console.log('score battle  map     seed  from    to   (s) from(tick) kills rifle(m) launch fire near door heap | kills by | shows');
for (const c of picked) console.log(`${pad(c.score, 5)} ${name(c.config).padEnd(7)} ${c.config.map.padEnd(6)} ${pad(c.seed, 5)} ${pad(s1(c.from), 5)} ${pad(s1(c.to), 5)} ${pad(s1(c.to - c.from), 5)} ${pad(c.from, 10)} ${pad(c.kills, 5)} ${pad(c.rifleRange, 8)} ${pad(c.launches, 6)} ${pad(c.fire, 4)} ${pad(c.near, 4)} ${pad(c.door, 4)} ${pad(c.heap, 4)} | ${by(c.by)} | ${c.needs.join(', ')}${c.opens ? ' (can open)' : ''}`);
// the reel against its targets
const kills = picked.flatMap(c => c.moments.filter(m => m.kind === 'kill')), rifle = kills.filter(k => k.weapon === 'm24'), mean = a => a.length ? a.reduce((n, k) => n + k.range, 0) / a.length : 0, missing = NEEDS.filter(n => !picked.some(p => p.needs.includes(n)));
console.log(`the reel: ${kills.length} kills, ${rifle.length} by the rifle (${(100 * rifle.length / (kills.length || 1)).toFixed(0)}%, target 50% or more) at ${mean(rifle).toFixed(1)} m mean (target over ${C.long}), ${rifle.filter(k => k.flying).length} of them in flight; kills at the door ${picked.reduce((n, c) => n + c.door, 0)}, victims in a heap ${picked.reduce((n, c) => n + c.heap, 0)}; ${(picked.reduce((n, c) => n + c.to - c.from, 0) / hz).toFixed(0)} s in all; ${stepped} ticks to step for its test`);
console.log(`${opener && opener.opens ? 'opens on the star seen clear, with a rifle kill in its first seconds' : 'NO CLIP CAN OPEN THE REEL'}${missing.length ? `; NOT SHOWN by any picked clip: ${missing.join(', ')}` : '; shows a cut in flight, a grenade, a gun kill and a rope'}`);
const json = arg('--json', null); if (json) writeFileSync(json, JSON.stringify({ picked, top: all.slice(0, 50).map(({ moments, ...c }) => c) }, null, 1));
if (has('--write') && picked.length) {
  const line = m => `        ${JSON.stringify(m)},`, clip = c => `    { config: ${JSON.stringify(c.config)}, seed: ${c.seed}, star: ${c.star}, from: ${c.from}, to: ${c.to}, hash: ${JSON.stringify(c.hash)}, score: ${c.score}, by: ${JSON.stringify(c.by)}, shows: ${JSON.stringify(c.needs)}, opens: ${c.opens}, door: ${c.door}, heap: ${c.heap},\n      moments: [\n${c.moments.map(line).join('\n')}\n      ] },`;
  const b = picked[0], out = `// Written by the showreel scout (\`node tools/showreel-scout.mjs --write\`): do not edit by hand. A clip is a battle (its config and seed, every soldier a bot), the star's soldier id, and the ticks it is shown\n// from and to; \`moments\` is what the star did and what was done to it in the clip, by tick, for a camera to be where it happens; \`hash\` is the world's at \`to\`. The opener first, then best first.\n// config, seed, star and moments at the top are the first clip's, for a reader of the one-battle reel.\nexport const SHOWREEL = {\n  config: ${JSON.stringify(b.config)}, seed: ${b.seed}, star: ${b.star}, hz: ${hz},\n  clips: [\n${picked.map(clip).join('\n')}\n  ],\n};\nSHOWREEL.moments = SHOWREEL.clips[0].moments;\n`;
  writeFileSync(fileURLToPath(new URL('../src/sim/showreel-data.js', import.meta.url)), out); console.log(`wrote the reel: ${picked.length} clips`);
}
