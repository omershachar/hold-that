// What the sandbox holds while you are in it, no DOM: the key setup in use, Yours so far and its one undo. Everything it changes of yours (the live key map, the hologram's setting) is put back
// on leaving, and nothing is saved: your own saved keys and settings are the ones you came in with. Yours so far is kept apart, under the sandbox's own storage key.
import { SETUP_IDS, setupKeys, bindIn, makeKeyHolder, changed, NONE } from './keysetups.js';
import { watchKeyOf } from './sbxbehave.js';
import { DRAFTS, draftById } from './sbxdrafts.js';

export function makeSandbox({ KEY, store, SET, onDraft = () => { }, save = () => { } }) {
  const holder = makeKeyHolder(KEY, store);
  let setup = 'today', mine = {}, undo = null, came = null, watchAt = null;
  // every draft is read from the settings: a behaviour draft is an experiment (experiments.js), kept there and saved, never a copy of its own here
  const stateOf = () => SET;
  // the keys of the setup in force, then what the drafts that are on do to them (a draft's `keys`)
  const base = () => setupKeys(setup, holder.today, mine);
  const apply = () => holder.use(DRAFTS.reduce((m, d) => d.keys && d.get(stateOf(d)) ? d.keys(m) : m, base()));
  const api = {
    get inside() { return holder.inside; }, get setup() { return setup; }, get today() { return holder.today; }, get mine() { return mine; }, get canUndo() { return !!undo; },
    get keys() { return { ...KEY }; },
    // coming in: the keys are kept as they are, the drafts as they stand, and the setup you left on last is put on again
    enter() { if (holder.inside) return; holder.enter(); came = Object.fromEntries(DRAFTS.filter(d => !d.own).map(d => [d.id, d.get(stateOf(d))])); undo = null; mine = store.get('sbxMine', {}) || {}; const s = store.get('sbxSetup', 'today'); setup = SETUP_IDS.includes(s) ? s : 'today'; apply(); },
    leave() { if (!holder.inside) return; holder.leave(); for (const d of DRAFTS) if (!d.own) d.set(stateOf(d), came[d.id]); came = null; setup = 'today'; undo = null; watchAt = null; },
    use(id) { if (!holder.inside || !SETUP_IDS.includes(id)) return false; setup = id; store.set('sbxSetup', id); apply(); return true; },
    // the next setup in the row: what the one key does
    cycle() { return api.use(SETUP_IDS[(SETUP_IDS.indexOf(setup) + 1) % SETUP_IDS.length]); },
    // Yours so far is where keys are changed. Not yet changed, it starts as the setup you were looking at, so a layout is made from another
    seed() { if (!holder.inside) return false; if (setup !== 'mine' && !Object.keys(mine).length) { const cur = base(); mine = Object.fromEntries(changed(cur, holder.today).map(a => [a, cur[a]])); store.set('sbxMine', mine); } return api.use('mine'); },
    // a key chosen for an action in Yours so far (the swap rule of rebind); the live map follows when that is the setup in use. One step back is kept
    bindMine(action, code) { if (!holder.inside) return false; const now = setupKeys('mine', holder.today, mine), next = bindIn(now, action, code); undo = { ...mine }; mine = Object.fromEntries(changed(next, holder.today).map(a => [a, next[a]])); store.set('sbxMine', mine); if (setup === 'mine') apply(); return true; },
    undoMine() { if (!undo) return false; mine = undo; undo = null; store.set('sbxMine', mine); if (setup === 'mine') apply(); return true; },
    resetMine() { mine = {}; undo = null; store.set('sbxMine', mine); if (setup === 'mine') apply(); },
    // a draft, by its id in the table (sbxdrafts.js)
    draft(id) { const d = draftById(id); return !!d && !!d.get(stateOf(d)); },
    // the ids of the drafts that are on, in the table's order
    get drafts() { return DRAFTS.filter(d => d.get(stateOf(d))).map(d => d.id); },
    setDraft(id, v) { const d = draftById(id); if (!d || !holder.inside) return false; d.set(stateOf(d), !!v); if (d.keys) apply(); if (d.own) { save(); onDraft(id, !!v); } return true; },
    // the key the watch is on while the wheel press is the rope: the one the player chose, or the default (sbxbehave.js) when none was chosen or a setup has since given it an action
    get watch() { return watchKeyOf(KEY, watchAt); },
    get watchChosen() { return watchAt != null && watchAt === api.watch; },
    // a key chosen for the watch: any key that has no action in the keys in force. False for one that has
    chooseWatch(code) { if (!holder.inside || !code || code === NONE || Object.values(KEY).includes(code)) return false; watchAt = code; return true; },
    differs() { return holder.inside ? changed({ ...KEY }, holder.today) : []; },
  };
  return api;
}
