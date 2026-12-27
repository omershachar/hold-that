// One key, several commands: which may stand on a key together, and which of them a press means. No DOM: test/keyshare.test.mjs runs it.
// Each command moves a part of you. Commands of different parts go together, all at once. Two of the same part go together only when their moments differ: the one whose moment it is happens, else the other.
// Anything else contradicts itself (Forward and Back), and keys.js moves the one that was there to another key.
//   [part, when]. when: near (a crate or a machine gun in reach), surface (mines, and something under your hand to lay one on), laid (a mine of yours is out), out (you are out of the fight), ghost (you have left your body): passing moments. gun, blade: what is in your hand
export const DOES = {
  forward: ['ahead'], back: ['ahead'], left: ['aside'], right: ['aside'], push: ['legs'], grab: ['legs'], tuck: ['knees'], lineL: ['left hand'], lineR: ['right hand'],
  stow: ['hands'], use: ['hands', 'near'], slot1: ['hands'], slot2: ['hands'], slot3: ['hands'], slot4: ['hands'], slot5: ['hands'], reload: ['hands', 'gun'], last: ['hands'], nade: ['hands'], lay: ['hands', 'surface'], detonate: ['hands', 'laid'], throw: ['hands', 'blade'],
  squad1: ['squad'], squad2: ['squad'], squad3: ['squad'], squad4: ['squad'], squad5: ['squad'], squadAll: ['squad'], follow: ['order'], hold: ['order'], gate: ['order'], spread: ['order'], lock: ['order'],
  view: ['view'], map: ['map'], mapRange: ['map'], mute: ['sound'], ghost: ['you', 'out'], replay: ['eyes', 'out'], inspect: ['eyes', 'ghost'], film: ['film', 'ghost'],
}; // (what is not here takes the whole key: Restart, the key card, the orders' list, the watch, talking)
// (whose fight is over has no use for the rest of a key: these take it whole)
export const OVER = ['ghost', 'out'], MOMENTS = ['out', 'near', 'surface', 'laid'], HANDS = ['blade', 'gun'], rank = id => { const i = [...MOMENTS, ...HANDS].indexOf(DOES[id][1]); return i < 0 ? 9 : i; };
export function clash(a, b) {
  if (a === b) return false; const A = DOES[a], B = DOES[b]; if (!A || !B) return true; if (OVER.includes(A[1]) || OVER.includes(B[1])) return A[1] === B[1]; if (A[0] !== B[0]) return false;
  if (MOMENTS.includes(A[1]) || MOMENTS.includes(B[1])) return A[1] === B[1]; return !(HANDS.includes(A[1]) && HANDS.includes(B[1]) && A[1] !== B[1]);
}
// the commands on a key by part, in the order they are asked: a passing moment before what is always so. Squads come before orders, so one press can pick a squad and order it
export function parts(ids) { const by = new Map(); for (const id of ids) if (DOES[id]) { const p = DOES[id][0]; if (!by.has(p)) by.set(p, []); by.get(p).push(id); } for (const l of by.values()) l.sort((a, b) => rank(a) - rank(b)); return [...by.entries()].sort(([a], [b]) => (a === 'order') - (b === 'order')).map(([, l]) => l); }
// what a press does now. is(when): whether it is that moment. One command alone on its key is asked nothing: it is what it always was
export function pick(ids, is) {
  if (ids.length < 2) return [...ids]; for (const m of OVER) { const o = ids.find(id => DOES[id] && DOES[id][1] === m); if (o && is(m)) return [o]; }
  const got = parts(ids.filter(id => !(DOES[id] && OVER.includes(DOES[id][1])))).map(l => l.find(id => !DOES[id][1] || is(DOES[id][1])) || (l.length === 1 && HANDS.includes(DOES[l[0]][1]) ? l[0] : null)).filter(Boolean);
  return got.length || ids.some(id => DOES[id]) ? got : [ids[0]];
}
