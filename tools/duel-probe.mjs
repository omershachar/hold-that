// The forest 1v1 sword duel between two bots, with no browser: node tools/duel-probe.mjs [--a 2] [--b 1] [--seeds 10] [--map forest] [--from 1] [--fury 1] [--giants 0]
// --a and --b are the two bots' levels as the menu counts them (1 Launchie, 2 Soldier, 3 Commander); A holds side 0, B side 1. Each seed is one whole duel, to its score or its time.
// It prints wins and draws, the duel's length, the cuts by outcome (glance, a limb frozen, decisive: the torso or the head, so the whole suit), the mean closing speed
// (the two suits' speed against each other at the tick of the hit, the swing not counted) of decisive cuts against glances, and the share of decisive cuts made from a standstill.
// The numbers for judging the graded strike in a room with gravity (GRAV and STRIKE in constants.js, the duel's pass in forestbot.js).
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
// --root: another checkout's rules (a baseline), else this one's
const root = arg('--root', null), { createWorld, step, drainEvents, bind, STEP, GIANT } = await import(root ? pathToFileURL(path.resolve(root, 'src/sim/index.js')).href : '../src/sim/index.js');
const A = Number(arg('--a', 2)), B = Number(arg('--b', 1)), seeds = Number(arg('--seeds', 10)), from = Number(arg('--from', 1)), map = arg('--map', 'forest');
const fury = arg('--fury', null); if (fury != null) GIANT.fury = Number(fury); // --fury: the giants' (0 calm, 1 the game's)
const noGiants = arg('--giants', '1') === '0'; // --giants 0: a duel with no giants
const STILL = 2; // m/s: a cutter moving slower than this at the hit made the cut from a standstill
const res = { a: 0, b: 0, draw: 0 }, lens = [], cuts = { glance: 0, limb: 0, decisive: 0, absorbed: 0 }, close = { glance: [], decisive: [] }; let still = 0, byFoe = 0, other = 0; const why = { fall: 0, giant: 0, other: 0 };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN, f1 = x => Number.isFinite(x) ? x.toFixed(1) : '-';
for (let seed = from; seed < from + seeds; seed++) {
  const w = createWorld({ map, battle: 'duel', seats: [], seed, giants: !noGiants }); bind(w);
  for (const s of w.soldiers) s.ai.level = Math.max(0, Math.min(2, (s.army.side ? B : A) - 1));
  const vel = w.soldiers.map(s => s.vel.clone()); // each suit's velocity as the tick began: a hit's own shove is not its closing speed
  for (let i = 0; !w.result && i < (w.timeLimit + 5) / STEP; i++) {
    w.soldiers.forEach((s, j) => vel[j].copy(s.vel)); step(w);
    const evs = drainEvents(w); for (const e of evs) {
      if (e.type === 'out') { if (e.by >= 0 && e.by !== e.id) byFoe++; else { other++; const s = w.soldiers[e.id]; why[s.byGiant || s.eaten || evs.some(x => x.type === 'giantEat' && x.victim === e.id) ? 'giant' : evs.some(x => x.type === 'impact' && x.id === e.id) ? 'fall' : 'other']++; } } // a suit Out (frozen whole, or its arms frozen): a point, by the other duellist or by the room (a fall, a giant)
      if ((e.type !== 'cut' && e.type !== 'glance') || e.id < 0 || e.giant != null || e.claw) continue;
      const cl = vel[e.by].distanceTo(vel[e.id]);
      const kind = e.type === 'glance' ? 'glance' : !e.froze ? 'absorbed' : e.whip || e.part === 'torso' || e.part === 'head' ? 'decisive' : 'limb';
      cuts[kind]++; if (close[kind]) close[kind].push(cl); if (kind === 'decisive' && vel[e.by].length() < STILL) still++; 
    }
  }
  const r = w.result; lens.push(w.time); if (!r || r.winner === -1) res.draw++; else res[r.winner ? 'b' : 'a']++;
}
lens.sort((x, y) => x - y);
const n = cuts.glance + cuts.limb + cuts.decisive + cuts.absorbed;
console.log(`${map} duel${noGiants ? ' (no giants)' : fury != null ? ` (fury ${fury})` : ''}, L${A} (A) vs L${B} (B), ${seeds} seeds from ${from}: A ${res.a}, B ${res.b}, draws ${res.draw}; length median ${f1(lens[lens.length >> 1])} s (${f1(lens[0])} to ${f1(lens[lens.length - 1])})`);
console.log(`  cuts ${n}: glance ${cuts.glance}, limb ${cuts.limb}, decisive ${cuts.decisive}, absorbed ${cuts.absorbed}; closing speed decisive ${f1(mean(close.decisive))} m/s, glance ${f1(mean(close.glance))} m/s; decisive from a standstill ${cuts.decisive ? (100 * still / cuts.decisive).toFixed(0) : '-'}%`);
console.log(`  suits put Out (the points): ${byFoe} by the other duellist, ${other} by the room: ${why.fall} falls (an impact), ${why.giant} giants (a swat, a fist, eaten), ${why.other} other; a minute of duel: ${(60 * other / lens.reduce((x, y) => x + y, 0)).toFixed(2)} by the room, ${(60 * why.giant / lens.reduce((x, y) => x + y, 0)).toFixed(2)} by giants`);
