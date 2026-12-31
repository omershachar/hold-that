// What the watch can do, as a list of apps: the map first, then everything else, each app a ring of its own. main.js gives the doing. One list for the wheel, the pointer, the keys and the voice (watchvoice.js). No DOM here.
// my: { order: [ids], hide: [ids] }, the player's own arrangement, kept with the settings
export const HOME = ['map', 'ping', 'orders', 'play', 'freeze', 'room', 'sand', 'suit', 'friends', 'go', 'set', 'tell', 'screen', 'look', 'sound', 'exp'];
// these live inside Settings, not on the first screen
export const INSIDE = ['screen', 'look', 'sound', 'exp'];
// the Sandbox is groups, a short screen each, and two of those have a list of their own one step further in: what is inside what. Back goes one level up
export const SAND = ['places', 'people', 'world', 'me', 'cops'];
export const UNDER = { ...Object.fromEntries(INSIDE.map(id => [id, 'set'])), ...Object.fromEntries(SAND.map(id => [id, 'sand'])), kit: 'me', whom: 'cops' };
// one step over the first screen's grid: across it goes on to the next row, up and down it keeps its column and goes round; a short last row gives its last app
export function gridStep(sel, n, cols, dx, dy) {
  if (dx) return (sel + dx + n) % n; const rows = Math.ceil(n / cols), r = (Math.floor(sel / cols) + dy + rows) % rows; return Math.min(n - 1, r * cols + sel % cols);
}
export const settleHome = my => { const ok = id => HOME.includes(id), hide = new Set(((my && my.hide) || []).filter(id => ok(id) && id !== 'map')), order = [...new Set([...((my && my.order) || []).filter(ok), ...HOME])]; return { order: ['map', ...order.filter(id => id !== 'map')], hide: [...hide] }; };
// the apps as they are carried round: those on the ring, the closed eye ('|'), those behind it
export const trayOf = my => { const { order, hide } = settleHome(my), ids = order.slice(1).filter(id => !INSIDE.includes(id)); return [...ids.filter(id => !hide.includes(id)), '|', ...ids.filter(id => hide.includes(id))]; };
export const fromTray = tray => { const cut = tray.indexOf('|'); return { order: ['map', ...tray.filter(id => id !== '|')], hide: tray.slice(cut + 1) }; };
// one app carried a place on (d 1) or back (-1); it stops at the ends. Past the eye it is hidden
export function carry(my, id, d) { const t = trayOf(my), i = t.indexOf(id), j = i + d; if (i < 0 || id === '|' || j < 0 || j >= t.length) return fromTray(t); t.splice(i, 1); t.splice(j, 0, id); return fromTray(t); }

/* words: WORDS.watch.apps. lists: app id -> () => [row]. A row: { id, label, run, stay (the ring comes back after it, as it now is), on and turn(v) (a switch), mark, level (0 to 1) and nudge(d) (a level: a click takes hold of
   it, the wheel turns it, a click lets go), now (the one in use), place, to (the app it opens, inside this one: UNDER), idle (there, and does nothing where you are) }. open(menu) puts it on the watch: { app, title, items, sel, pick(id), grab(d) (the wheel does this instead), carry, back() }.
   get, set: the arrangement. has(id): that app has something to do where you are (no orders in a menu) */
// extra(): apps of somebody else's on the first screen, after the player's own (the test room's): [{ id, label, run }]
export function makeApps({ words, lists, open, get, set, has = () => true, extra = () => [] }) {
  function show(app, title, items, sel = 0, more = {}) { open({ app, title, items, sel, pick: id => { const at = items.findIndex(x => x.id === id), it = items[at]; if (it && it.run) it.run(at); }, ...more }); }
  const backTo = fn => ({ id: '<', label: words.back, tone: 'dim', run: () => fn() });
  // (an app that does one thing does it at once)
  // the rows of an app. The Sandbox's are its groups, those with something in them
  const rowsOf = id => id === 'sand' ? SAND.filter(g => has(g) && rowsOf(g).length).map(g => ({ id: g, label: words[g], more: true, to: g, mute: true })) : lists[id] ? lists[id]() : [];
  // the first screen: a grid of apps (grid: true)
  function home(from = 0) {
    const { order, hide } = settleHome(get()), items = order.filter(id => !hide.includes(id) && !INSIDE.includes(id) && has(id)).map(id => ({ id, label: words[id], ...(id === 'freeze' ? (r => ({ label: r.label, as: r.id, now: r.now }))(lists[id]()[0]) : {}), run: () => { if (id === 'map' || id === 'set') { app(id); return; } const l = rowsOf(id); if (l.length === 1 && !l[0].stay && !l[0].to) l[0].run(); else app(id); } }));
    items.push(...extra()); show(null, null, items, Math.max(0, typeof from === 'string' ? items.findIndex(x => x.id === from) : from), { grid: true });
  }
  // Settings: the apps that set something, the way to all the rest, and the order of the first screen
  function settings(from = 0) {
    const back = () => home('set'), { hide } = settleHome(get()), items = [...INSIDE.filter(id => !hide.includes(id) && has(id)).map(id => ({ id, label: words[id], more: true, run: () => app(id) })), ...(lists.set ? lists.set() : []), { id: 'arrange', label: words.arrange, more: true, run: () => arrange() }, backTo(back)];
    show('set', words.set, items, Math.max(0, typeof from === 'string' ? items.findIndex(x => x.id === from) : from), { back });
  }
  // at: the row the light is on, by its id (or its place in the list). held: the level of that row is in hand. It is always found again by its id, for what a row does may take away another or put one in: the hand stays on what it holds.
  // near: the place it had, for a row that is gone (then the hand is empty)
  // (the map has one level, how far it reaches, and the wheel has it from the start: back is out of the map)
  function app(id, at = 0, held = id === 'map', near = 0) {
    if (id === 'set') { settings(at); return; }
    const rows = rowsOf(id), found = typeof at === 'string' ? rows.findIndex(x => x.id === at) : Math.min(at, rows.length), sel = found < 0 ? Math.max(0, Math.min(near, rows.length - 1)) : found, me = rows[sel]; if (found < 0 || !me || !me.nudge) held = false;
    const up = UNDER[id], back = () => up === 'set' ? settings(id) : up ? app(up, id) : home(id), live = x => rowsOf(id).find(r => r.id === x), again = (x, h = held, i = sel) => app(id, x, h, i);
    const side = (i, d) => { const it = items[i] && live(items[i].id); if (!it || it.idle || !it.nudge && !it.turn) return false; if (it.nudge) it.nudge(d); else it.turn(d > 0); again(it.id, held, i); return true; };
    const items = rows.map(it => ({ ...it, ...(it.idle ? { tone: 'dim' } : {}), run: i => { if (it.idle) { again(it.id, false, i); return; } if (it.to) { app(it.to); return; } if (it.nudge) { again(it.id, !held, i); return; } it.run(); if (it.stay) again(it.id, false, i); } })); items.push(backTo(back));
    show(id, words[id], items, sel, held ? { grab: d => { const it = live(me.id); if (it && it.nudge && !it.idle) it.nudge(-d); again(me.id, true); }, side, back: id === 'map' ? back : () => again(me.id, false) } : { back, side });
  }
  // a click picks an app up, the wheel carries it round, a click puts it down
  function arrange(sel = 0, held = null) {
    const tray = trayOf(get()), cut = tray.indexOf('|'), back = () => settings('arrange'), items = tray.map((id, i) => ({ id, label: id === '|' ? words.hide : words[id], tone: id === '|' ? 'dim' : '', away: i > cut, run: at => { if (id !== '|') arrange(at, held ? null : id); } }));
    items.push(backTo(back)); const at = held ? tray.indexOf(held) : sel;
    show('arrange', words.arrange, items, at, held ? { carry: true, grab: d => { set(carry(get(), held, d)); arrange(0, held); }, back: () => arrange(at) } : { back });
  }
  // every app that has something to do here, with its rows, hidden ones too: what can be said (watchvoice.js). A row that only opens another app is that app
  const all = () => [...HOME, ...SAND, 'kit', 'whom'].filter(id => id !== 'map' && has(id) && (HOME.includes(id) || rowsOf(id).length)).map(id => { const items = rowsOf(id).filter(r => !r.idle); return { id, label: words[id], items, open: at => app(id, items[at] ? items[at].id : 0) }; }), row = (id, it) => rowsOf(id).find(x => x.id === it) || null;
  return { home, app, arrange, all, row };
}
