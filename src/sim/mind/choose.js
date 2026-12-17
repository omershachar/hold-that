// How the new mind chooses (createWorld's minds, mind: 'new'): every option gets a score, those far below the best are dropped, and the dice pick among the rest by weight. So it never does something silly, and it is not the same every time
import { rand } from '../ctx.js';

export const thinksNew = s => s.army.mind !== 'old'; // ('squad' is the new mind whose squads also work together: commander.js TEAM)
// options: [[score, thing]...]. keep: how close to the best an option has to be to stand a chance. The dice are whoever's turn it is: a soldier's own, or his commander's (commander.js)
export function choose(options, keep = 0.85) {
  let top = 0; for (const o of options) if (o[0] > top) top = o[0]; if (!(top > 0)) return null;
  const floor = top * keep; let sum = 0; for (const o of options) if (o[0] >= floor) sum += o[0];
  let r = rand(sum), last = null; for (const o of options) if (o[0] >= floor) { last = o[1]; r -= o[0]; if (r <= 0) break; }
  return last;
}
// 1 at `want` metres, a half at `width` metres off it, less beyond
export const fit = (d, want, width) => { const x = (d - want) / width; return 1 / (1 + x * x); };
