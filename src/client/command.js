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
// (stage 2: R watch a lane and T focus fire are marks; S suppress, D crouch, C the fire mode, Z split and X regroup need no place. Ctrl+Z stays the take-back)
export const MARK_KEYS = { KeyQ: 'hold', KeyW: 'storm', KeyR: 'watch', KeyT: 'focus' };
export const FREE_KEYS = { KeyA: 'cover', KeyF: 'retreat', KeyE: 'go', KeyS: 'suppress', KeyD: 'crouch', KeyC: 'fire', KeyZ: 'split', KeyX: 'regroup' };
// the fire modes, in the order C goes through them: free fire, on my aim, hold fire (the rules' kinds: free, aim, holdfire)
export const FIRE = ['free', 'aim', 'holdfire'];
export const nextFire = k => FIRE[(FIRE.indexOf(k) + 1) % FIRE.length];
// the orders that change how a squad fires or sits and not where it goes (the rules' POSTURE), and the two that cut a squad in two and join it again
const POSTURE = ['focus', 'suppress', 'crouch', 'free', 'aim', 'holdfire'];
// the ladder: soldier (your own suit), squad (you lead yours: it keeps shape on you, the view sits wider behind it), army (Command Mode)
export const LEVELS = ['soldier', 'squad', 'army'];
export const CHORD = 'KeyP';
export const SQUADS = 5;

export function makeCommand() { return { open: false, group: 0, marks: [], counts: GROUPS.map(() => 0), given: [], clock: 1, arm: null, pick: null, chord: false, half: null, split: new Set(), fire: {}, level: 'soldier', below: 'soldier', frozen: -1 }; }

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
/* who + what + where, as the command carries an order: { which, kind, star } and what the kind needs beside it. who: a squad (0..4) or 'all'. what: hold, storm, watch,
   focus (with a mark), cover, retreat, go (the last mark laid, stormed), suppress, crouch, fire (the next fire mode for that squad), split, regroup. where: the mark.
   x.half: one half of a split squad (0 A, 1 B). Null when it cannot be given: a mark order with no mark, go with none laid */
export function orderFor(C, who, what, mark, stars, x = {}) {
  if (who !== 'all' && !(Number.isInteger(who) && who >= 0 && who < SQUADS)) return null;
  const half = who !== 'all' && (x.half === 0 || x.half === 1) && C.split.has(who) ? { half: x.half } : {};
  if (what === 'split' || what === 'regroup') return { which: who, kind: what, star: -1 };
  if (what === 'fire') what = nextFire(fireOf(C, who, half.half));
  if (what === 'cover' || what === 'retreat' || POSTURE.includes(what) && what !== 'focus') return { which: who, kind: what, star: -1, ...half };
  if (what === 'go') { mark = lastMark(C); what = 'storm'; }
  if (!mark) return null;
  if (what === 'watch') return { which: who, kind: 'watch', star: mark.star, at: mark.at.slice(), ...half };
  if (what === 'focus') return { which: who, kind: 'focus', star: -1, at: mark.at.slice(), ...(mark.foe != null ? { id: mark.foe } : {}), ...half };
  if (what !== 'hold' && what !== 'storm') return null;
  const star = mark.star >= 0 ? mark.star : nearestStarIndex(stars, mark.at); return star >= 0 ? { which: who, kind: what, star, ...half } : null;
}
// the fire mode a squad (or a half of one) is in, as far as this page has told it
const fireKey = (who, half) => who === 'all' ? 'all' : half === 0 || half === 1 ? `${who}${'AB'[half]}` : String(who);
export const fireOf = (C, who, half) => C.fire[fireKey(who, half)] || 'free';
// what giving an order changes in what this page knows: the fire mode, and which squads are split
export function heard(C, o) {
  const each = o.which === 'all' ? [...Array(SQUADS).keys()] : [o.which];
  if (FIRE.includes(o.kind) || o.kind === 'focus' || o.kind === 'suppress') { const k = FIRE.includes(o.kind) ? o.kind : 'free'; C.fire[fireKey(o.which, o.half)] = k;
    for (const t of each) { if (o.half == null) { C.fire[String(t)] = k; C.fire[`${t}A`] = C.fire[`${t}B`] = k; } } }
  if (o.kind === 'split') for (const t of each) C.split.add(t);
  if (o.kind === 'regroup') for (const t of each) { C.split.delete(t); if (C.half != null) C.half = null; }
}
// a squad's name as the list and the map show it: 2, or 2-A and 2-B for its halves
export const squadLabel = (t, half) => `${t + 1}${half === 0 ? '-A' : half === 1 ? '-B' : ''}`;
/* what each squad an order reaches was told before it, from the army's orders, so the order can be taken back: where it was sent (kind, star), whether that was an order
   anyone gave (an opening place was not), and how it fired and sat. An order to a half reads that half */
export function before(order, armyOrders) {
  const list = order.which === 'all' ? armyOrders.map((o, t) => [t, o]) : [[order.which, armyOrders[order.which]]];
  return list.filter(([, o]) => o).map(([t, top]) => { const o = order.half != null && top.halves ? top.halves[order.half] : top;
    return { which: t, ...(order.half != null && top.halves ? { half: order.half } : {}), kind: o.kind, star: o.star ? o.star.i : -1, given: !!o.given, fire: o.fire || 'free', suppress: !!o.suppress, crouch: !!o.crouch, split: !!top.halves }; });
}
// how one squad is put back after an order is taken back: the orders that undo it, sent one a tick
function restoreOf(kind, w) {
  const h = w.half != null ? { half: w.half } : {}, put = k => ({ which: w.which, kind: k, star: -1, ...h });
  if (kind === 'split') return w.split ? [] : [put('regroup')];
  if (kind === 'regroup') return w.split ? [put('split')] : [];
  if (kind === 'crouch') return [put('crouch')];
  if (POSTURE.includes(kind)) { const out = [put(w.fire === 'aim' ? 'aim' : w.fire === 'hold' || w.fire === 'holdfire' ? 'holdfire' : 'free')]; if (w.suppress) out.push(put('suppress')); return out; }
  return [{ which: w.which, kind: w.kind, star: w.star, ...h, ...(w.given ? {} : { undo: true }) }];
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
  return { entry: e, restore: e.order ? e.was.flatMap(w => restoreOf(e.order.kind, w)) : [] };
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

/* the ladder. Wheel out (or the key) climbs, wheel in drops, Caps Lock goes to the army and back to where it came from, a tab goes straight to its level.
   Answers { from, to }: the page opens or closes Command Mode and leads the squad as the level says */
export function ladder(C, input) {
  const from = C.level, i = LEVELS.indexOf(from); let to = from;
  if (input === 'up') to = LEVELS[Math.min(LEVELS.length - 1, i + 1)];
  else if (input === 'down') to = LEVELS[Math.max(0, i - 1)];
  else if (input === 'caps') to = from === 'army' ? C.below : 'army';
  else if (LEVELS.includes(input)) to = input;
  if (to === 'army' && from !== 'army') C.below = from;
  C.level = to; return { from, to };
}
/* your suit is frozen: in a battle of your own Command Mode opens, once for that suit, to pick who to ride next (time slows with it). Online, never: the room keeps
   real time, and a jump is a battle of your own's alone */
export function frozenOpens(C, { active, online, id }) {
  if (active || online || id == null || C.frozen === id) return false;
  C.frozen = id; return true;
}
