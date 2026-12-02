// The presets of the game's tuning (Settings → Presets): the built-in sets of tune.js and the player's saved ones, one list of tiles,
// and the one made the default, which a battle of your own starts with. No DOM here (test/presets.test.mjs): the store is anything
// with get(key, fallback) and set(key, value), the game's own (settings.js, localStorage) or a plain object in a test.
// Saved sets stay where they always were ('tuneSets'); the default is the tile's id under 'tuneDefault': 'b:<preset id>' for a
// built-in, 's:<name>' for a saved one. None, or one that no longer exists, is As built: the rules' own numbers.
import { PRESETS, KNOBS, readSets, saveSet, dropSet, onlyChanged, fullSet, knobPct } from './tune.js';

export const BUILT_ID = 'b:built';
const tile = (id, name, vals, own) => ({ id, name, vals, own });
export function makePresets(store) {
  const P = {
    saved: () => readSets(JSON.stringify(store.get('tuneSets', []))),
    // every tile: the built-ins first, in tune.js's order, then the saved sets, newest first
    all: () => [...PRESETS.map(p => tile('b:' + p.id, p.label, { ...p.vals }, false)), ...P.saved().map(s => tile('s:' + s.name, s.name, s.vals, true))],
    find: id => P.all().find(t => t.id === id) || null,
    // save what is in force under a name (a name taken is replaced); its tile's id comes back
    save(name, vals) { name = String(name || '').trim().slice(0, 40); if (!name) return null; store.set('tuneSets', saveSet(P.saved(), name, vals)); return 's:' + name; },
    // a new name for a saved set; the default follows it. A name another set has is refused (null), so a rename never loses a set
    rename(id, name) { const t = P.find(id); name = String(name || '').trim().slice(0, 40); if (!t || !t.own || !name) return null; if (name === t.name) return id; if (P.saved().some(s => s.name === name)) return null;
      const wasDefault = store.get('tuneDefault', null) === id, list = P.saved().filter(s => s.name !== name).map(s => s.name === t.name ? { name, vals: s.vals } : s); store.set('tuneSets', list);
      if (wasDefault) store.set('tuneDefault', 's:' + name); return 's:' + name; },
    // a saved set gone; if it was the default, As built is
    drop(id) { const t = P.find(id); if (!t || !t.own) return false; store.set('tuneSets', dropSet(P.saved(), t.name)); if (store.get('tuneDefault', null) === id) store.set('tuneDefault', BUILT_ID); return true; },
    defaultId: () => { const id = store.get('tuneDefault', null); return typeof id === 'string' && P.find(id) ? id : BUILT_ID; },
    makeDefault(id) { if (!P.find(id)) return false; store.set('tuneDefault', id); return true; },
    // what a battle of your own starts with: the default's numbers (As built: none, the rules' own)
    startVals: () => ({ ...(P.find(P.defaultId()) || { vals: {} }).vals }),
    // the tile whose numbers are exactly the set in force, or null
    current: (vals, def) => { const now = onlyChanged(fullSet(vals, def), def), key = v => JSON.stringify(onlyChanged(fullSet(v, def), def));
      const k = JSON.stringify(now); return (P.all().find(t => key(t.vals) === k) || {}).id || null; },
  };
  return P;
}
// a tile's small picture: the first few numbers it changes, each a bar filled to where it sits on its slider and the rules' own a notch
export function tileBars(vals, def, most = 5) { return KNOBS.filter(k => vals[k.key] != null && vals[k.key] !== def[k.key]).slice(0, most).map(k => ({ key: k.key, card: k.card, at: knobPct(k, vals[k.key]), was: knobPct(k, def[k.key]) })); }
