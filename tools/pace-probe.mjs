// How fast a battle plays, with no browser: node tools/pace-probe.mjs [--battle duel,tdm,ctf] [--seeds 12] [--map sphere,steel] [--out 60,20,8] [--rate 0.5,1,2] [--from 1] [--root <checkout>]
// All bots. --out: seconds a frozen bot stays out (createWorld's botRespawn), one row each; `rule` is the battle's own default. --root: another checkout's rules, for a before.
// --rate: how fast the guns fire (createWorld's fireRate, 1 Normal), one row each. shots: shots a minute from each suit in play, bots all.
// first: seconds to the first freeze of a whole suit. outs: suits put out a minute, both sides. gap: the longest wait between two outs, the median battle's. up: the share of the suits in play, over the whole battle.
// empty: the share of the battle in which one side or the other has at most one suit in play. foe: metres from a suit in play to the nearest foe in play, the median. seen: the share of the time a suit in play has a
// foe in play in sight within 50 m. speed: the median speed (m/s) of a suit in play. still: the share of the time it moves slower than 1 m/s. min: minutes a battle lasts. clock: the share of battles ended by the clock
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const root = arg('--root', null), { createWorld, step, drainEvents, bind, los, STEP } = await import(root ? pathToFileURL(path.resolve(root, 'src/sim/index.js')).href : '../src/sim/index.js');
const battles = arg('--battle', 'duel,tdm,ctf').split(','), maps = arg('--map', 'sphere').split(','), outs = arg('--out', 'rule').split(','), rates = arg('--rate', '1').split(',').map(Number), seeds = Number(arg('--seeds', 12)), from = Number(arg('--from', 1));
const mid = a => a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : NaN, f1 = x => Number.isFinite(x) ? x.toFixed(1) : '-', pc = x => Number.isFinite(x) ? Math.round(100 * x) + '%' : '-';
console.log('| Battle | Room | Bot out s | Fire rate | first s | shots/min | outs/min | longest gap s | up | empty | foe m | seen | speed | still | min | clock |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const battle of battles) for (const map of maps) for (const out of outs) for (const rate of rates) {
  const first = [], gaps = [], lens = [], speed = [], foe = []; let n = 0, shots = 0, up = 0, suits = 0, empty = 0, ticks = 0, seen = 0, still = 0, alive = 0, clock = 0, time = 0;
  for (let seed = from; seed < from + seeds; seed++) {
    const w = createWorld({ battle, map, seats: [], seed, crouch: true, freeHands: true, handgun: true, fireRate: rate, ...(out === 'rule' ? {} : { botRespawn: Number(out) }) }); let last = 0, gap = 0, f = NaN;
    for (let i = 0; !w.result && i < (w.timeLimit + 5) / STEP; i++) {
      step(w); for (const e of drainEvents(w)) if (e.type === 'shot') shots++; else if (e.type === 'out') { if (!Number.isFinite(f)) f = w.time; gap = Math.max(gap, w.time - last); last = w.time; n++; }
      if (i % 30) continue; // twice a second is enough for the rest
      bind(w); const on = w.soldiers.filter(s => !s.dormant && !s.disabled && !s.full), side = [0, 0]; for (const s of on) side[s.army.side]++;
      ticks++; up += on.length; suits += w.soldiers.length; if (Math.min(...side) <= 1) empty++;
      for (const s of on) {
        let d = Infinity, see = false; for (const o of on) { if (o.army.side === s.army.side) continue; const q = s.pos.distanceTo(o.pos); d = Math.min(d, q); if (!see && q < 50 && los(s.pos, o.pos)) see = true; }
        const v = s.vel.length(); alive++; if (see) seen++; if (v < 1) still++; speed.push(v); if (Number.isFinite(d)) foe.push(d);
      }
    }
    gap = Math.max(gap, w.time - last); first.push(f); gaps.push(gap); lens.push(w.time); time += w.time; if (w.time >= w.timeLimit - 0.5) clock++;
  }
  console.log(`| ${battle} | ${map} | ${out} | ${rate} | ${f1(mid(first))} | ${f1(shots / (alive / 120))} | ${f1(60 * n / time)} | ${f1(mid(gaps))} | ${pc(up / suits)} | ${battle === 'duel' ? '-' : pc(empty / ticks)} | ${f1(mid(foe))} | ${pc(seen / alive)} | ${f1(mid(speed))} | ${pc(still / alive)} | ${f1(mid(lens) / 60)} | ${pc(clock / seeds)} |`);
}
