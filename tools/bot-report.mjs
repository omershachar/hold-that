// How the bots think, measured with no browser: node tools/bot-report.mjs [--battle 0,1,tdm] [--map sphere] [--seeds 10] [--from 500] [--most 180] [--minds own|even|<json>] [--root <checkout>] [--json <file>]
// Bots against bots, the battles recorded and measured the way the Bot Lab's page does it (src/lab/). --minds: `even` gives both sides the same army and level, so any gap between them is chance; `own` (the default) is the battle
// as it is, the first side led by a commander in a drill; or JSON, createWorld's minds. --root: another checkout's rules (one with createWorld's minds), for a before. --compare <file>: a --json file of an earlier run, shown beside this one
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { recordBattle } from '../src/lab/record.js';
import { measureMany, ROWS, show } from '../src/lab/measure.js';
import { shortOf } from '../src/lab/reasons.js';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const root = arg('--root', null), sim = await import(root ? pathToFileURL(path.resolve(root, 'src/sim/index.js')).href : '../src/sim/index.js');
const battles = arg('--battle', '0,1,tdm').split(','), map = arg('--map', 'sphere'), seeds = Number(arg('--seeds', 10)), from = Number(arg('--from', 500)), most = Number(arg('--most', 180)), mindsArg = arg('--minds', 'own');
const EVEN = { level: 1, preset: 'gate', doctrine: 'line' }, minds = mindsArg === 'even' ? [EVEN, EVEN] : mindsArg === 'own' ? [{ level: 1 }, { level: 1 }] : JSON.parse(mindsArg);
const old = arg('--compare', null) ? JSON.parse(fs.readFileSync(arg('--compare'), 'utf8')) : null, out = {};
for (const b of battles) {
  const battle = /^\d+$/.test(b) ? Number(b) : b, recs = []; for (let i = 0; i < seeds; i++) { const r = recordBattle(sim, { battle, map, seed: from + i * 13, minds, crouch: true, freeHands: true, handgun: true }, { most }); recs.push(r); }
  const m = out[b] = measureMany(recs), was = old && old[b], [x, y] = [recs[0].armies[0].name, recs[0].armies.filter(a => a.side === 1).map(a => a.name).join(' and ')];
  console.log(`\n## ${typeof battle === 'number' ? 'Drill ' + (battle + 1) : battle}, ${map}: ${seeds} battles, ${m.secs.toFixed(0)} s each. Ahead at the end: ${x} ${m.win[0]}, ${y} ${m.win[1]}, level ${m.win[2]}. How one-sided: ${show(m.lopsided, 'pc')}${was ? ` (was ${show(was.lopsided, 'pc')})` : ''}\n`);
  console.log(`| | ${x} | ${y} | |\n|---|---|---|---|`);
  for (const [k, name, kind, what] of ROWS) console.log(`| ${name} | ${m.sides.map((s, i) => show(s[k], kind) + (was ? ` (was ${show(was.sides[i][k] ?? NaN, kind)})` : '')).join(' | ')} | ${what} |`);
  m.sides.forEach((s, i) => console.log(`\n${[x, y][i]} spends its time: ${s.why.slice(0, 6).map(([c, n]) => `${shortOf(c)} ${show(n, 'pc')}`).join(', ')}`));
}
if (arg('--json', null)) fs.writeFileSync(arg('--json'), JSON.stringify(out, null, 1));
