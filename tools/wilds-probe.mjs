// The wilds' numbers, measured in a real world with no browser: node tools/wilds-probe.mjs [--seed n] [--seconds s]
// The room, its boxes by part, the town, and what a tick costs in the wilds and in the forest, with the grid (grid.js) and without it (GRID.off, every star asked):
// one pilot on a rope course, a 4 v 4 of bots (forestbot.js: they fly and fight), and eight pilots all on ropes at once, the heaviest of the three.
import { createWorld, step, setCommand, emptyCommand, bind, stateHash, WILDS, GRID, H, HX, HY, STEP } from '../src/sim/index.js';

const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? Number(process.argv[i + 1]) : undefined; };
const seed = arg('--seed') ?? 7, seconds = arg('--seconds') ?? 20, MAP = process.argv.includes('--map') ? process.argv[process.argv.indexOf('--map') + 1] : 'wilds'; // --map deepwood: the deepwood (deepwood.js) instead
const w = createWorld({ map: MAP, battle: 'duel', seats: [0], seed }); bind(w);
const by = {}; for (const st of w.stars) by[st.part] = (by[st.part] || 0) + 1;
const top = Math.max(...w.stars.map(st => st.max.y)) - (MAP === 'deepwood' ? -HY : WILDS.floor), t = w.town;
const rows = [
  ['room', `${HX * 2} x ${HY * 2} x ${H * 2} m (x, y up, z)`],
  ['boxes', `${w.stars.length}: ${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(', ')}`],
  ['highest', `${top.toFixed(0)} m over the room's floor`],
  t && ['town', `middle (${t.x}, ${t.z}), wall ${t.r * 2} m across, ${t.houses} houses, towers ${t.towers.map(([, , h]) => h.toFixed(0) + ' m').join(' and ')}, square ${t.square[2] - t.square[0]} m`],
  ['starts', w.starts.map(p => `(${p.map(v => v.toFixed(0)).join(', ')})`).join(' and ')],
  ['giants', w.giants.map(g => `(${g.pos.x}, ${g.pos.z})`).join(' ')],
];
const KINDS = { pilot: 'one pilot', bots: '4 v 4 bots', ropes: '8 pilots on ropes' };
// ms a tick, after a second to settle
function time(map, kind, off) {
  GRID.off = off; const seats = kind === 'pilot' ? [0] : kind === 'ropes' ? [0, 0, 0, 0, 1, 1, 1, 1] : [];
  const v = createWorld({ map, battle: kind === 'pilot' ? 'duel' : 'tdm', team: kind === 'pilot' ? undefined : 4, seats, seed }), n = Math.round(seconds / STEP);
  const each = i => { v.pilots.forEach((p, k) => { const c = emptyCommand(), j = i + k * 37; c.line = j % 240 < 150 ? 1 : j % 240 < 200 ? -1 : 0; c.aim = [Math.sin(j / 90 + k), 0.5, -Math.cos(j / 90 + k)]; c.move = [0, 1]; setCommand(v, k, c); }); };
  for (let i = 0; i < 60; i++) { each(i); step(v); }
  const t0 = process.hrtime.bigint(); for (let i = 60; i < n; i++) { each(i); step(v); } const ms = Number(process.hrtime.bigint() - t0) / 1e6 / (n - 60);
  GRID.off = false; return { ms, hash: stateHash(v) };
}
for (const map of [MAP, 'forest']) for (const kind of Object.keys(KINDS)) {
  time(map, kind, false); time(map, kind, true); // (warm)
  const b = time(map, kind, true), a = time(map, kind, false);
  rows.push([`${map}, ${KINDS[kind]}`, `${a.ms.toFixed(3)} ms a tick with the grid, ${b.ms.toFixed(3)} without (${seconds} s; hashes ${a.hash === b.hash ? 'the same' : 'DIFFER'})`]);
}
for (const [k, v] of rows.filter(Boolean)) console.log(k.padEnd(28), v);
