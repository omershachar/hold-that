// What the watch can do, as a list of apps: the map first, then everything else, each app a ring of its own. main.js gives the doing. One list for the wheel, the pointer, the keys and the voice (watchvoice.js). No DOM here.
// my: { order: [ids], hide: [ids] }, the player's own arrangement, kept with the settings
export const HOME = ['map', 'freeze', 'orders', 'play', 'friends', 'room', 'sand', 'kit', 'suit', 'go', 'screen', 'look', 'sound', 'exp', 'tell'];
export const settleHome = my => { const ok = id => HOME.includes(id), hide = new Set(((my && my.hide) || []).filter(id => ok(id) && id !== 'map')), order = [...new Set([...((my && my.order) || []).filter(ok), ...HOME])]; return { order: ['map', ...order.filter(id => id !== 'map')], hide: [...hide] }; };
// the apps as they are carried round: those on the ring, the closed eye ('|'), those behind it
export const trayOf = my => { const { order, hide } = settleHome(my), ids = order.slice(1); return [...ids.filter(id => !hide.includes(id)), '|', ...ids.filter(id => hide.includes(id))]; };
export const fromTray = tray => { const cut = tray.indexOf('|'); return { order: ['map', ...tray.filter(id => id !== '|')], hide: tray.slice(cut + 1) }; };
// one app carried a place on (d 1) or back (-1); it stops at the ends. Past the eye it is hidden
export function carry(my, id, d) { const t = trayOf(my), i = t.indexOf(id), j = i + d; if (i < 0 || id === '|' || j < 0 || j >= t.length) return fromTray(t); t.splice(i, 1); t.splice(j, 0, id); return fromTray(t); }

/* words: WORDS.watch.apps. lists: app id -> () => [row]. A row: { id, label, run, stay (the ring comes back after it, as it now is), on and turn(v) (a switch), mark, level (0 to 1) and nudge(d) (a level: a click takes hold of
   it, the wheel turns it, a click lets go), now (the one in use), place }. open(menu) puts it on the watch: { app, title, items, sel, pick(id), grab(d) (the wheel does this instead), carry, back() }.
   get, set: the arrangement. has(id): that app has something to do where you are (no orders in a menu) */
export function makeApps({ words, lists, open, get, set, has = () => true }) {
  function show(app, title, items, sel = 0, more = {}) { open({ app, title, items, sel, pick: id => { const at = items.findIndex(x => x.id === id), it = items[at]; if (it && it.run) it.run(at); }, ...more }); }
  const backTo = fn => ({ id: '<', label: words.back, tone: 'dim', run: () => fn() });
  // (an app that does one thing does it at once)
  function home(from = 0) {
    const { order, hide } = settleHome(get()), items = order.filter(id => !hide.includes(id) && has(id)).map(id => ({ id, label: words[id], map: id === 'map', ...(id === 'freeze' ? (r => ({ label: r.label, as: r.id, now: r.now }))(lists[id]()[0]) : {}), run: id === 'map' ? () => { } : () => { const l = lists[id](); if (l.length === 1 && !l[0].stay) l[0].run(); else app(id); } }));
    items.push({ id: 'arrange', label: words.arrange, tone: 'dim', run: () => arrange() }); show(null, null, items, Math.max(0, typeof from === 'string' ? items.findIndex(x => x.id === from) : from));
  }
  // held: the level of that row is in hand
  function app(id, sel = 0, held = false) {
    const back = () => home(id), items = lists[id]().map(it => ({ ...it, run: at => { if (it.nudge) { app(id, at, !held); return; } it.run(); if (it.stay) app(id, at); } })); items.push(backTo(back));
    show(id, words[id], items, sel, held ? { grab: d => { lists[id]()[sel].nudge(-d); app(id, sel, true); }, back: () => app(id, sel) } : { back });
  }
  // a click picks an app up, the wheel carries it round, a click puts it down
  function arrange(sel = 0, held = null) {
    const tray = trayOf(get()), cut = tray.indexOf('|'), back = () => home('arrange'), items = tray.map((id, i) => ({ id, label: id === '|' ? words.hide : words[id], tone: id === '|' ? 'dim' : '', away: i > cut, run: at => { if (id !== '|') arrange(at, held ? null : id); } }));
    items.push(backTo(back)); const at = held ? tray.indexOf(held) : sel;
    show('arrange', words.arrange, items, at, held ? { carry: true, grab: d => { set(carry(get(), held, d)); arrange(0, held); }, back: () => arrange(at) } : { back });
  }
  // every app that has something to do here, with its rows, hidden ones too: what can be said (watchvoice.js)
  const all = () => HOME.filter(id => id !== 'map' && has(id)).map(id => ({ id, label: words[id], items: lists[id](), open: at => app(id, at) })), row = (id, it) => lists[id]().find(x => x.id === it) || null;
  return { home, app, arrange, all, row };
}
