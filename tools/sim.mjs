#!/usr/bin/env node
// Headless balance runs: every drill x a few commander strategies x many seeds, all soldiers AI.
// The pilot hangs back at the gate wall and only gives orders, so this measures what orders are worth.
//   node tools/sim.mjs [runs=10] [diff=1] [strategy...]
import { createWorld, step, setCommand, emptyCommand, countActive, outcome, BATTLES } from '../src/sim/index.js';

const STRATS = {
  passive: [],                                                   // never gives an order
  rush: [[8, 'all', 'gate']],                                    // everyone straight at the gate
  split: [[8, 0, 'gate'], [8, 1, 'gate'], [8, 2, 'spread'], [8, 3, 'spread'], [8, 4, 'spread']],
  screen: [[8, 'all', 'spread'], [40, 0, 'gate'], [40, 1, 'gate']], // fight for the middle, then send two toons
};
const [runs = 10, diff = 1] = process.argv.slice(2, 4).map(Number);
// MIND=new or MIND=old,new (ours, theirs): which mind the bots have (createWorld's minds); unset, a world's own
const MIND = process.env.MIND ? [process.env.MIND.split(',')[0], process.env.MIND.split(',').at(-1)] : null;
const pick = process.argv.slice(4); const strats = pick.length ? pick : Object.keys(STRATS);

export function playOut(battle, strat, seed, d = diff) {
  const w = createWorld({ battle, diff: d, pilots: 1, seed, map: process.env.MAP, crouch: true, freeHands: true, handgun: true, ...(MIND && { minds: [0, 1].map(i => ({ mind: MIND[i] })) }) }); const plan = STRATS[strat].slice();
  while (!w.result && w.time < w.timeLimit + 20) {
    const c = emptyCommand();
    if (plan.length && w.time >= plan[0][0]) { const [, which, kind] = plan.shift(); c.order = { which, kind, star: -1 }; }
    setCommand(w, 0, c); step(w);
  }
  return { res: w.result ? `${outcome(w, 0)}/${w.result.how}` : 'none', win: outcome(w, 0) === 'win', t: w.time, ours: countActive(w, 0), foes: countActive(w, 1) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(`difficulty ${diff}, ${runs} seeds per cell. win% · avg minutes · how`);
  for (let b = 0; b < BATTLES.length; b++) { if (process.env.DRILLS && !process.env.DRILLS.includes(b + 1)) continue; // DRILLS=13: only those
    const cells = strats.map(st => {
      const rows = []; for (let r = 0; r < runs; r++) rows.push(playOut(b, st, 1000 + r * 7));
      const how = {}; for (const x of rows) how[x.res] = (how[x.res] || 0) + 1;
      const win = Math.round(100 * rows.filter(x => x.win).length / rows.length), mins = (rows.reduce((n, x) => n + x.t, 0) / rows.length / 60).toFixed(1);
      return `${st}: ${String(win).padStart(3)}% ${mins}m ${Object.entries(how).map(([k, v]) => k.replace('win/', 'W:').replace('loss/', 'L:') + 'x' + v).join(',')}`;
    });
    console.log(`D${b + 1} ${BATTLES[b].name.padEnd(21)} | ${cells.join(' | ')}`);
  }
}
