// What the watch can do, as a list of apps: the map first, then everything else, each app a list of its own. main.js gives the doing (do: id -> what happens, and now(): what is on). One list for the wheel, the
// keys and, later, the voice: an app says its own words in `say`. No DOM here.
// my: { order: [ids], hide: [ids] }, the player's own arrangement, kept with the settings
export const HOME = ['map', 'orders', 'play', 'go', 'screen', 'look', 'sound', 'tell'];
export const settleHome = my => { const ok = id => HOME.includes(id), hide = new Set(((my && my.hide) || []).filter(id => ok(id) && id !== 'map')), order = [...new Set([...((my && my.order) || []).filter(ok), ...HOME])]; return { order: ['map', ...order.filter(id => id !== 'map')], hide: [...hide] }; };
// one place up or down, round the end; the map stays first
export function moveApp(my, id, d) { const { order, hide } = settleHome(my), a = order.slice(1), i = a.indexOf(id); if (i < 0) return { order, hide }; const j = (i + d + a.length) % a.length; a.splice(i, 1); a.splice(j, 0, id); return { order: ['map', ...a], hide }; }
export function toggleApp(my, id) { const m = settleHome(my); if (id === 'map') return m; return { order: m.order, hide: m.hide.includes(id) ? m.hide.filter(x => x !== id) : [...m.hide, id] }; }

/* words: WORDS.watch.apps. lists: app id -> () => [{ id, label, mark, run, stay }] (stay: the list comes back after it, with the new mark). open(menu): puts it on the watch. get, set: the arrangement. has(id): that app has something to do where you are (no orders in a menu) */
export function makeApps({ words, lists, open, get, set, has = () => true }) {
  const back = () => ({ id: '<', label: words.back, tone: 'dim', run: home, list: true });
  function show(title, items, sel = 0) { open({ title, items, sel, pick: id => { const at = items.findIndex(x => x.id === id), it = items[at]; if (it && it.run) it.run(at); } }); }
  // (an app that does one thing does it at once)
  function home(sel = 0) {
    const { order, hide } = settleHome(get()), items = order.filter(id => !hide.includes(id) && has(id)).map(id => ({ id, label: words[id], map: id === 'map', run: id === 'map' ? () => { } : () => { const l = lists[id](); if (l.length === 1 && !l[0].stay) l[0].run(); else app(id); } }));
    items.push({ id: 'arrange', label: words.arrange, tone: 'dim', run: () => arrange() }); show(null, items, typeof sel === 'number' ? sel : 0);
  }
  function app(id, sel = 0) { const items = lists[id]().map(it => ({ ...it, run: at => { it.run(); if (it.stay) app(id, at); } })); items.push(back()); show(words[id], items, sel); }
  // pick an app, then say what happens to it
  function arrange(sel = 0) { const { order, hide } = settleHome(get()), ids = order.slice(1); show(words.arrange, [...ids.map(id => ({ id, label: words[id], mark: hide.includes(id) ? words.off : '', run: at => one(id, at) })), back()], sel); }
  function one(id, at) {
    const go = (next, sel) => { set(next); arrange(sel); }, hid = settleHome(get()).hide.includes(id), n = HOME.length - 1;
    show(words[id], [{ id: 'up', label: words.up, run: () => go(moveApp(get(), id, -1), (at - 1 + n) % n) }, { id: 'down', label: words.down, run: () => go(moveApp(get(), id, 1), (at + 1) % n) }, { id: 'hide', label: hid ? words.show : words.hide, run: () => go(toggleApp(get(), id), at) }, { id: '<', label: words.back, tone: 'dim', run: () => arrange(at) }]);
  }
  // every app that has something to do here, with its rows, hidden ones too: what can be said (watchvoice.js)
  const all = () => HOME.filter(id => id !== 'map' && has(id)).map(id => ({ id, label: words[id], items: lists[id](), open: at => app(id, at) })), row = (id, it) => lists[id]().find(x => x.id === it) || null;
  return { home, app, arrange, all, row };
}
