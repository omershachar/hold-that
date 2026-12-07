// The giants' game: a game of its own beside the weightless one. The title's Giants starts a fight at once; its menu comes up the first
// time you die, and after that from that game's pause and end screens. What it is set up with is kept under its own key and read by nothing
// else: the room, the fight, the giants' fury and the bots' level are its own, with its own defaults. No DOM and no renderer here
// (test/giantsgame.test.mjs); main.js draws the menu and starts the battle, field.js holds the rooms and what a fight is built with.
import { fieldPick, fieldPlan, fieldHasGiants, FIELD_MODES, FIELD_MAPS } from './field.js';

// where its choices are kept (store.js adds the game's prefix). Not `fieldPick`, the old Giants screen's key, which the bots' one level was once read from
export const GIANTS_KEY = 'giantsGame';
// the menu's fights, in its order: Alone is a hunt with nobody beside you (a side of one), the rest are field.js's
export const GIANTS_FIGHTS = ['alone', ...Object.keys(FIELD_MODES)];
// the first time ever: the small forest, alone, every giant at Nightmare
export const GIANTS_FIRST = { map: 'forest', mode: 'hunt', alone: true, fury: 2, giants: true, bots: 1 };
// a pick as saved (or nothing, or anything else): every field one the menu offers. Nothing saved is the first time. Alone is only ever a hunt
export function giantsPick(p) {
  if (!p || typeof p !== 'object') return { ...GIANTS_FIRST };
  const f = fieldPick(p); return { ...f, alone: f.mode === 'hunt' && p.alone === true };
}
// the fight a pick is, as the menu names it, and the pick with another fight chosen
export const giantsFight = p => p.mode === 'hunt' && p.alone ? 'alone' : p.mode;
export const withFight = (p, fight) => giantsPick({ ...p, mode: fight === 'alone' ? 'hunt' : fight, alone: fight === 'alone' });
// whether the bots' level means anything: alone there are none
export const giantsHasBots = p => giantsFight(p) !== 'alone';
export const giantsHasGiants = p => fieldHasGiants(p);
// what a pick starts: field.js's plan (the room, two swords, the ropes, the fury and the bots' level into the tuning), a side of one when alone
// and an ambush (the giants in a ring round you, hunting at once: what Alone is for; no other fight has it),
// and the mark that makes it this game's battle
export function giantsPlan(pick) {
  const p = giantsPick(pick), plan = fieldPlan(p);
  return { battle: plan.battle, opts: { ...plan.opts, diff: giantsLevel(p), ...(p.alone ? { team: 1, ambush: true } : {}), giantsGame: true }, tune: plan.tune };
}
// the level a fight is played and scored at: the bots' own, and the middle one alone, where there are none (never the weightless game's Settings level)
export const giantsLevel = p => giantsHasBots(p) ? p.bots : 1;
// whether your death opens the menu by itself, the first time in a visit: only in a hunt (Alone, Hunt the giants), where the giants are the whole
// fight. In a duel or a team fight a down is one point of many and you are back in seconds: nothing opens over it
export const menuOnDeath = arena => arena === 'hunt';
// The tuning is shared with the weightless game, so what a giants' fight writes into it is lent, not given: `tuneKept` is what stood under the
// keys a plan writes (undefined: nothing was set), taken before the first fight, and `tuneBack` is the tuning with those put back when the game ends
export const tuneKept = (vals, tune) => Object.fromEntries(Object.keys(tune).map(k => [k, vals[k]]));
export function tuneBack(vals, kept) { const o = { ...vals }; for (const k of Object.keys(kept)) { if (kept[k] === undefined) delete o[k]; else o[k] = kept[k]; } return o; }
// bests saved before the giants' game kept its own (under `arenaStandings`, by field.js's fieldBestKey: 'duel:wilds', 'tdm:forest:nogiants'):
// each copied under this game's key for the same fight, unless a better one is already there. The old ones are left where they are
export function migrateBests(old, now) {
  const from = old && typeof old === 'object' ? old : {}, out = { ...(now && typeof now === 'object' ? now : {}) };
  for (const mode of Object.keys(FIELD_MODES)) for (const map of FIELD_MAPS) for (const tail of ['', ':nogiants']) {
    const e = from[`${mode}:${map}${tail}`], k = `giants:${mode}:${map}${tail}`; if (e && typeof e === 'object' && !(out[k] && out[k].score >= e.score)) out[k] = e; }
  return out;
}
// the key a best score is kept under: alone is not the hunt of four
export const giantsBestKey = p => `giants:${giantsFight(p)}:${p.map}${fieldHasGiants(p) ? '' : ':nogiants'}`;
