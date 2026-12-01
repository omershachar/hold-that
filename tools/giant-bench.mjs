// One forest hunt bot against mad giants, measured with no browser: node tools/giant-bench.mjs [--seeds 10] [--giants 1] [--seconds 60] [--level 2] [--quiet]
// The bot starts perched on a trunk face over the giants' reach (giantTop), about 30 m from giant 0; the other giants beyond --giants stand still, and the other bots are parked out of the room.
// Each seed prints every change of the bot's mind (perch, wait, go, flee, dive start, cut, climb back) with its time, height and gas, and what the giants did to it; the last line is the tally.
import { createWorld, step, drainEvents, bind, giantTop, FOREST, R } from '../src/sim/index.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? Number(process.argv[i + 1]) : d; };
const seeds = arg('seeds', 10), giants = arg('giants', 1), seconds = arg('seconds', 60), level = arg('level', 2), quiet = process.argv.includes('--quiet');
const f = x => x.toFixed(1);
let kills = 0, eaten = 0, hits = 0;
for (let seed = 1; seed <= seeds; seed++) {
  const w = createWorld({ map: 'forest', battle: 'hunt', pilots: 0, seed }); bind(w);
  const g0 = w.giants[0]; w.giants.forEach((g, i) => { g.still = i >= giants; });
  const [s, ...rest] = w.soldiers; for (const o of rest) { o.dormant = true; o.pos.set(0, -500, 0); } s.ai.level = level;
  // a trunk about 30 m from giant 0, tall enough; the bot on its face away from the giant, over the giant's reach
  const tr = w.stars.filter(st => st.part === 'trunk' && st.max.y > giantTop(g0) + 10).sort((a, b) => Math.abs(Math.hypot(a.c.x - g0.pos.x, a.c.z - g0.pos.z) - 30) - Math.abs(Math.hypot(b.c.x - g0.pos.x, b.c.z - g0.pos.z) - 30))[0];
  const ax = tr.c.x - g0.pos.x, az = tr.c.z - g0.pos.z, onX = Math.abs(ax) >= Math.abs(az);
  s.pos.set(onX ? (ax > 0 ? tr.max.x + R : tr.min.x - R) : tr.c.x, giantTop(g0) + 4, onX ? tr.c.z : (az > 0 ? tr.max.z + R : tr.min.z - R)); s.vel.set(0, 0, 0); s.grab = true; s.contact = null;
  let last = '', down = 0, out = [];
  const say = (t, msg) => { if (!quiet) out.push(`  ${f(t)} s  ${msg}  (h ${f(s.pos.y - FOREST.floor)}, gas ${f(s.gas)})`); };
  for (let i = 0; i < seconds * 60; i++) {
    step(w); const F = s.ai.f, P = F && F.gp, st = F && F.strike;
    const mode = s.full ? 'down' : s.inHand ? 'held' : (P && P.mode ? P.mode : 'none') + (s.contact ? ' (on a trunk)' : ''); if (mode !== last) { say(w.time, mode); last = mode; }
    if (st && st.why && !st._y) { st._y = 1; say(w.time, `dive given up: ray ${f(st.why[0])} for ${f(st.why[1])} m, down ${st.why[2].toFixed(2)}`); }
    if (st && !st._r && st.rope) { st._r = 1; say(w.time, `dive at giant ${st.g.i}`); } if (st && !st._w && st.swung) { st._w = 1; say(w.time, 'cut'); }
    for (const e of drainEvents(w)) {
      if (e.type === 'giantDown') { down++; say(w.time, `giant ${e.giant} down at ${f(e.speed)} m/s`); }
      if (e.id === s.id && /giantGrab|giantSwat|giantCrush/.test(e.type)) { say(w.time, e.type); if (e.type === 'giantCrush') eaten++; else hits++; }
      if (e.id === s.id && e.type === 'giantWindup') say(w.time, `giant ${e.giant} winds up a ${e.kind} at it`);
      if (e.type === 'giantShake' && e.ids.includes(s.id)) say(w.time, 'shaken off its tree'); }
    if (w.giants.slice(0, giants).every(g => g.down)) break;
  }
  kills += down; console.log(`seed ${seed}: ${down} of ${giants} killed${s.full ? ', the bot Down' : ''}`); if (!quiet) console.log(out.join('\n'));
}
console.log(`${kills} giants killed in ${seeds} seeds, ${eaten} times eaten, ${hits} grabs and swats`);
