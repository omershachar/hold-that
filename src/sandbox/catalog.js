// Everything the workbench's drawer can open, as one list: sections (gravity rooms, weightless rooms, battles, screens), a group a heading,
// and in each group its entries by their rank, the screens it cannot open yet last. The order is the data's (situations.js, screens.js); this
// only puts it together, and says whether an entry matches what is typed in the drawer's filter. No DOM here: test/sandbox-catalog.test.mjs runs it.
import { SITUATIONS, SITUATION_GROUPS } from './situations.js';
import { SCREENS, MISSING, SCREEN_GROUPS } from './screens.js';

const byRank = (a, b) => a.rank - b.rank;
export function catalog() {
  const sit = SITUATION_GROUPS.map(g => ({ ...g, kind: 'situation', rows: SITUATIONS.filter(s => s.group === g.id).sort(byRank).map(item => ({ kind: 'situation', item })) }));
  const scr = SCREEN_GROUPS.map(g => ({ ...g, kind: 'screen', rows: [...SCREENS.filter(s => s.group === g.id).sort(byRank).map(item => ({ kind: 'screen', item })), ...MISSING.filter(m => m.group === g.id).sort(byRank).map(item => ({ kind: 'missing', item }))] }));
  return [...sit, ...scr];
}
// what the filter reads of an entry: its title, its id, its room and its group's heading
export const words = (row, group) => [row.item.title, row.item.id || '', row.item.map || '', group.title, group.section].join(' ').toLowerCase();
// every word typed must be somewhere in those
export const matches = (row, group, text) => { const w = words(row, group); return String(text || '').toLowerCase().split(/\s+/).filter(Boolean).every(t => w.includes(t)); };
