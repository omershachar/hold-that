// Command Mode (the concept is Hagai's; this is its first stage). The part with no DOM and no renderer in it, so node --test runs it:
// the marks, in five colour groups and numbered in each; who + what + where made into one order of the rules' own (the command's `order`,
// mind/orders.js: there is no second order system); the orders given, newest first, and taking the last one back; and the clock,
// slowed while Command Mode is open in a battle of your own and never in a room online.

// the mark groups: the colour is the group, the number counts its marks
export const GROUPS = [
  { id: 'A', name: 'Alpha', color: '#e6c25a' },
  { id: 'B', name: 'Bravo', color: '#ef5b7b' },
  { id: 'C', name: 'Charlie', color: '#7fd6f2' },
  { id: 'D', name: 'Delta', color: '#8fd14f' },
  { id: 'E', name: 'Echo', color: '#c792f5' },
];
// how slow the battle runs while Command Mode is open (a battle of your own only), and how many seconds it takes to get there and back
export const CLOCK = { slow: 0.15, ease: 0.4 };
// the keys while Command Mode is open (it owns the keyboard then). A mark key is held while you click; the rest act at once.
// Outside Command Mode the orders that need no place are CHORD held with the same letter (G is the grenade, thrown the moment it is pressed, so it cannot be held for a chord)
export const MARK_KEYS = { KeyQ: 'hold', KeyW: 'storm' };
export const FREE_KEYS = { KeyA: 'cover', KeyF: 'retreat', KeyE: 'go' };
export const CHORD = 'KeyP';
export const SQUADS = 5;

export function makeCommand() { return { open: false, group: 0, marks: [], counts: GROUPS.map(() => 0), given: [], clock: 1, arm: null, pick: null, chord: false }; }

// a mark of the chosen group where the click was: on a star (its index) or a spot in the room (at). Its label is the group's letter and its number in the group
export function layMark(C, { star = -1, at, t = 0 }) {
  const g = C.group, n = ++C.counts[g]; const m = { group: g, n, label: GROUPS[g].id + n, star, at: at.slice(0, 3), order: null, t };
  C.marks.push(m); return m;
}
export const lastMark = C => C.marks[C.marks.length - 1] || null;

// the star nearest a point, by index, from a list of { i, c: {x, y, z}, minor }: a squad holds a star, never a spot in the air
export function nearestStarIndex(stars, at) {
  let best = -1, bd = Infinity; for (const st of stars) { if (st.minor) continue; const d = (st.c.x - at[0]) ** 2 + (st.c.y - at[1]) ** 2 + (st.c.z - at[2]) ** 2; if (d < bd) { bd = d; best = st.i; } }
  return best;
}
/* who + what + where, as the command carries an order: { which, kind, star }. who: a squad (0..4) or 'all'. what: hold, storm (with a mark), cover, retreat,
   or go (the last mark laid, stormed). where: the mark. Null when it cannot be given: a mark order with no mark, go with none laid */
export function orderFor(C, who, what, mark, stars) {
  if (who !== 'all' && !(Number.isInteger(who) && who >= 0 && who < SQUADS)) return null;
  if (what === 'cover' || what === 'retreat') return { which: who, kind: what, star: -1 };
  if (what === 'go') { mark = lastMark(C); what = 'storm'; }
  if ((what !== 'hold' && what !== 'storm') || !mark) return null;
  const star = mark.star >= 0 ? mark.star : nearestStarIndex(stars, mark.at); return star >= 0 ? { which: who, kind: what, star } : null;
}
// what each squad an order reaches was told before it, from the army's orders ({ kind, star: a star or null }), so the order can be taken back
export function before(order, armyOrders) {
  const list = order.which === 'all' ? armyOrders.map((o, t) => [t, o]) : [[order.which, armyOrders[order.which]]];
  return list.filter(([, o]) => o).map(([t, o]) => ({ which: t, kind: o.kind, star: o.star ? o.star.i : -1 }));
}
// an order given: listed first, with the time and how it was given. laid: the mark this order laid, which goes if it is taken back
export function given(C, order, { t = 0, mark = null, laid = null, via = 'keys', was = [] } = {}) {
  const e = { order, t, label: mark ? mark.label : null, laid, via, was }; C.given.unshift(e); if (mark && order.kind) mark.order = order.kind; return e;
}
// a mark laid with no order: listed too, so Ctrl+Z takes it back as well
export function marked(C, mark, t = 0) { const e = { order: null, t, label: mark.label, laid: mark, via: 'keys', was: [] }; C.given.unshift(e); return e; }
// Ctrl+Z: the last thing given goes. Answers the orders that put each squad back as it was (sent one a tick: the command has room for one), or null with nothing to take back
export function takeBack(C) {
  const e = C.given.shift(); if (!e) return null;
  if (e.laid) { const i = C.marks.indexOf(e.laid); if (i >= 0) C.marks.splice(i, 1); if (C.counts[e.laid.group] === e.laid.n) C.counts[e.laid.group]--; }
  return { entry: e, restore: e.was.map(w => ({ which: w.which, kind: w.kind, star: w.star })) };
}
// a mark's order shown with it once it has one: the newest order that named it
export function markOrder(C, m) { for (const e of C.given) if (e.label === m.label && e.order) return e.order.kind; return null; }

/* the clock: how fast the battle runs this frame. Open in a battle of your own it eases down to CLOCK.slow and back up when closed; online it is always 1,
   whatever is open: the room keeps real time for everyone in it */
export function clockStep(C, dt, { open, online }) {
  if (online) { C.clock = 1; return 1; }
  const to = open ? CLOCK.slow : 1, step = (1 - CLOCK.slow) * Math.max(0, dt) / CLOCK.ease;
  C.clock = C.clock < to ? Math.min(to, C.clock + step) : Math.max(to, C.clock - step); return C.clock;
}
// a battle's time as the list shows it: 1:05
export const clockText = s => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
