// The experiments: everything in the game that is not settled yet, one on/off each, all in one list and all off until a player turns one on (the watch's
// Experiments app). The rest of the game is core: always on, no switch. A row is { id }; its word is WORDS.exp.names[id]. What is on is kept with the
// settings (SET.exp, settings.js), as { id: true }, and nowhere else. No DOM here (test/experiments.test.mjs).
//   grabuse .. capstalk: behaviours of the keys and the mouse (rules in sbxbehave.js, main.js behaveKey), in any battle of your own, never online
//   brace: Grab in free flight brings the other hand to the weapon (src/sim/brace.js), single player only
//   prone: Tuck held on a floor with gravity lies you flat (src/sim/world.js proneRule), single player only
//   firstMinute: a new player's first minute (firstminute.js)
//   gravity: the rooms with gravity (forest, wilds, deepwood) and the giants' game: offered by the watch only when it is on (About us, under Extras, is there always)
export const EXPERIMENTS = ['grabuse', 'hands', 'wheel', 'mines', 'brace', 'prone', 'capstalk', 'firstMinute', 'gravity'].map(id => ({ id }));
export const EXP_IDS = EXPERIMENTS.map(e => e.id);
export const isExp = id => EXP_IDS.includes(id);
// on and set, on a settings object S (the page's SET, or a plain one in a test). An id not in the list is never on, and cannot be set
export const expOn = (S, id) => isExp(id) && !!(S && S.exp && S.exp[id] === true);
export function expSet(S, id, v) { if (!isExp(id)) return false; const next = { ...(S.exp && typeof S.exp === 'object' ? S.exp : {}) }; if (v) next[id] = true; else delete next[id]; S.exp = next; return true; }
// a stored settings object from before this list: brace and firstMinute were switches of their own (Settings, Extras). Moved in once, and the old keys
// dropped; anything in exp that is not an experiment (one taken out of the list later) is dropped too
export function expMigrate(S) {
  const exp = {}; if (S.exp && typeof S.exp === 'object') for (const id of EXP_IDS) if (S.exp[id] === true) exp[id] = true;
  for (const id of ['brace', 'firstMinute']) { if (Object.hasOwn(S, id)) { if (S[id]) exp[id] = true; delete S[id]; } }
  S.exp = exp; return S;
}
