// The hologram, the draft that can stand in for the watch: the logic only, no DOM (holoview.js draws it). It shows what the watch shows: wrist.js's menu, { app, title, items, sel, pick, back, grab, carry },
// one list for both, so nothing is listed twice. At most PER things show at a time as a ring, the rest on further pages; the chosen one is always on the page that shows.
export const PER = 6;

// the page that holds item sel of n
export function pageOf(n, sel, per = PER) {
  const pages = Math.max(1, Math.ceil(n / per)), page = Math.min(pages - 1, Math.max(0, Math.floor(sel / per))), from = page * per;
  return { page, pages, from, to: Math.min(n, from + per) };
}

// what the ring shows for this menu: the items of the chosen one's page, a word and a picture each. null: nothing to show
export function holoView(menu, per = PER) {
  if (!menu || !menu.items || !menu.items.length) return null;
  const n = menu.items.length, sel = Math.min(Math.max(0, menu.sel | 0), n - 1), p = pageOf(n, sel, per);
  const tiles = menu.items.slice(p.from, p.to).map((it, k) => ({ i: p.from + k, id: it.id, icon: it.as || it.id, label: it.label || '', dim: it.tone === 'dim', on: it.on === undefined ? null : !!it.on, level: typeof it.level === 'number' ? Math.max(0, Math.min(1, it.level)) : null, now: !!it.now, map: !!it.map, away: !!it.away }));
  return { app: menu.app || null, title: menu.title || '', sel, at: sel - p.from, page: p.page, pages: p.pages, count: n, held: !!menu.grab, carry: !!menu.carry, tiles };
}

// where tile k of count stands on the ring when tile `at` is in front: its angle in degrees (0 = front, the left of it negative) and how near it is, 1 in front to 0 at the back
export function place(k, at, count) {
  const step = 360 / Math.max(count, 5); let a = (k - at) * step; a = ((a + 540) % 360) - 180;
  return { a, near: (1 + Math.cos(a * Math.PI / 180)) / 2 };
}
// the angle a tile moves to, the nearest way round from where it was, so a tile never swings the long way when the ring turns
export function nearest(from, to) { return to + 360 * Math.round((from - to) / 360); }

// whether the hologram is up: wanted, in a battle that is going, with a menu on the watch and the menu watch over the title not in the way
export const holoShows = ({ on, mode, paused, over, menu }) => !!on && mode === 'play' && !paused && !over && !!menu && !!menu.items && menu.items.length > 0;
// Esc puts it away when it is up, before it would pause the battle
export const holoClosesOn = (code, shown) => !!shown && code === 'Escape';
