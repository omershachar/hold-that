// What the bots do in a hunt, with no browser: node tools/hunt-probe.mjs [--map forest] [--level 2] [--seeds 4] [--seconds 180] [--fury 1,2]
// A hunt of bots only (no pilot), every bot at one level, at each fury and seed; it prints giants cut down and hunters eaten a hunt, and how full the tanks ran.
// The numbers for judging GRAV.gas and GRAV.refill/perch against the giants (forestbot.js: low, full).
import { createWorld, step, drainEvents, bind, GIANT, STEP } from '../src/sim/index.js';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const map = arg('--map', 'forest'), level = Number(arg('--level', 2)), seeds = Number(arg('--seeds', 4)), seconds = Number(arg('--seconds', 180)), furies = arg('--fury', '1,2').split(',').map(Number);
const was = GIANT.fury;
for (const fury of furies) {
  GIANT.fury = fury; let kills = 0, eaten = 0, empty = 0, n = 0; const each = [];
  for (let seed = 1; seed <= seeds; seed++) { const k0 = kills, e0 = eaten;
    const w = createWorld({ map, battle: 'hunt', pilots: 0, seed }); bind(w); for (const s of w.soldiers) s.ai.level = level;
    const ate = new Set();
    for (let i = 0; i < seconds / STEP; i++) { step(w); for (const e of drainEvents(w)) if (e.type === 'giantDown') kills++;
      for (const s of w.soldiers) { if (s.eaten && !ate.has(s)) { ate.add(s); eaten++; } else if (!s.eaten) ate.delete(s); if (!s.dormant && !s.full && s.gas <= 0) empty++; n++; } }
    each.push(`${kills - k0}/${eaten - e0}`);
  }
  console.log(`${map} fury ${fury} level ${level}: ${(kills / seeds).toFixed(2)} giants down and ${(eaten / seeds).toFixed(2)} eaten a hunt (${seeds} seeds x ${seconds} s); tanks empty ${(100 * empty / n).toFixed(1)}% of the time; down/eaten by seed ${each.join(' ')}`);
}
GIANT.fury = was;
