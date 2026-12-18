// What the sandbox holds while you are in it, no DOM: the key setup in use, the hologram, which corner the keys are drawn in. Everything it changes of yours (the live key map, the hologram switch) is
// put back on leaving, and nothing is saved: your own saved keys and settings are the ones you came in with. Yours so far is kept apart, under the sandbox's own storage key.
import { SETUP_IDS, setupKeys, bindIn, makeKeyHolder, changed } from './keysetups.js';

export const CORNERS = ['tl', 'tr', 'bl', 'br', 'off'];
export function makeSandbox({ KEY, store, SET }) {
  const holder = makeKeyHolder(KEY, store);
  let setup = 'today', mine = {}, holo = null, corner = store.get('sbxCorner', 'tr');
  if (!CORNERS.includes(corner)) corner = 'br';
  const api = {
    get inside() { return holder.inside; }, get setup() { return setup; }, get corner() { return corner; }, get holo() { return !!SET.holo; }, get today() { return holder.today; }, get mine() { return mine; },
    get keys() { return holder.inside ? { ...KEY } : { ...KEY }; },
    // coming in: the keys are kept as they are, and the setup you left on last is put on again
    enter() { if (holder.inside) return; holder.enter(); holo = SET.holo; mine = store.get('sbxMine', {}) || {}; setup = SETUP_IDS.includes(store.get('sbxSetup', 'today')) ? store.get('sbxSetup', 'today') : 'today'; holder.use(setupKeys(setup, holder.today, mine)); },
    leave() { if (!holder.inside) return; holder.leave(); SET.holo = holo; holo = null; setup = 'today'; },
    use(id) { if (!holder.inside || !SETUP_IDS.includes(id)) return false; setup = id; store.set('sbxSetup', id); holder.use(setupKeys(id, holder.today, mine)); return true; },
    // a key chosen for an action in Yours so far (the swap rule of rebind); the live map follows when that is the setup in use
    bindMine(action, code) { if (!holder.inside) return false; const now = setupKeys('mine', holder.today, mine), next = bindIn(now, action, code); mine = Object.fromEntries(changed(next, holder.today).map(a => [a, next[a]])); store.set('sbxMine', mine); if (setup === 'mine') holder.use(setupKeys('mine', holder.today, mine)); return true; },
    resetMine() { mine = {}; store.set('sbxMine', mine); if (setup === 'mine') holder.use(setupKeys('mine', holder.today, mine)); },
    setHolo(v) { SET.holo = v ? 1 : 0; },
    setCorner(c) { if (CORNERS.includes(c)) { corner = c; store.set('sbxCorner', c); } },
    cycleCorner() { api.setCorner(CORNERS[(CORNERS.indexOf(corner) + 1) % CORNERS.length]); return corner; },
    differs() { return holder.inside ? changed({ ...KEY }, holder.today) : []; },
  };
  return api;
}
