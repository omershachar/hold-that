// Items: a sword as data, held by one soldier. A world made with `items` has a table of them by name and version (w.items, 'hold:long_sword@1'); a soldier's `item` names the one his sword is, and `mine` the one he is given again whenever he is issued a sword.
// The rules know no item by name. They have pieces (PIECES), and an item says which of them it does; a piece they do not have is refused. An item in the table never changes: a changed one is a new version, so a sword in a hand stays what it was.
// With none in his hand a soldier's sword is the world's (bladeOf, swordOf in constants.js), and a world made without `items` plays and hashes as it always did
import { ARC, TOUCH, bladeOf, swordOf, clamp } from './constants.js';

export const PIECES = ['cut', 'stab', 'block'];
// length: metres, hand to point (the usual sword: 1). weight: kg of the sword alone (the usual: 1). most: how many a world's table holds
export const ITEM = { length: [0.4, 2.2], weight: [0.3, 5], version: [1, 9999], most: 200 };
// what it looks like, in metres: [least, most, left out]. taper: how much of its width is gone at the point (1: all). curve: metres the middle of it stands off the straight line from hand to point, toward the edge or (under 0) the back: both its ends are where the rules have them
const LOOK = { width: [0.015, 0.16, 0.07], taper: [0, 1, 0.5], curve: [-0.25, 0.25, 0] };
const PARTS = { guard: { width: [0, 0.5, 0.2], color: '#2a3136' }, grip: { length: [0.1, 0.45, 0.2], color: '#2a3136' }, pommel: { size: [0, 0.09, 0.03], color: '#2a3136' } };
const COLOR = /^#[0-9a-f]{6}$/i, NAME = /^[a-z][a-z0-9-]{1,19}:[a-z][a-z0-9_]{1,39}$/, isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

export const itemKey = it => it.name + '@' + it.version;
// An item as somebody sent it: { item, faults }. faults: one { field, why } for every field that is wrong; item: clean, its fields always in the same order, or null when there is a fault
export function checkItem(raw) {
  const faults = [], bad = (field, why) => { faults.push({ field, why }); }; if (!isObject(raw)) return { item: null, faults: [{ field: '', why: 'an item is an object, { "name": ..., "version": ... }' }] };
  const number = (v, [a, b], field, unit) => { if (typeof v !== 'number' || !Number.isFinite(v)) bad(field, v === undefined ? `is missing: a number from ${a} to ${b}${unit}` : `must be a number from ${a} to ${b}${unit}`); else if (v < a || v > b) bad(field, `is ${v}: it must be from ${a} to ${b}${unit}`); return v; };
  const known = (o, names, at) => { for (const k of Object.keys(o)) if (!names.includes(k)) bad(at + k.slice(0, 40), `is not a field here; there are ${names.join(', ')}`); };
  const color = (v, field, other) => { if (v === undefined) return other; if (typeof v !== 'string' || !COLOR.test(v)) bad(field, 'must be a colour such as "#9fb4c8"'); return String(v).toLowerCase(); };
  known(raw, ['name', 'version', 'length', 'weight', 'does', 'look'], '');
  if (typeof raw.name !== 'string' || !NAME.test(raw.name)) bad('name', 'must be two words of small letters such as "hold:long_sword"');
  if (!Number.isInteger(raw.version) || raw.version < ITEM.version[0] || raw.version > ITEM.version[1]) bad('version', `must be a whole number from ${ITEM.version[0]} to ${ITEM.version[1]}`);
  const length = number(raw.length, ITEM.length, 'length', ' metres, hand to point'), weight = number(raw.weight, ITEM.weight, 'weight', ' kg');
  let does = []; if (!Array.isArray(raw.does) || !raw.does.length) bad('does', `must be a list of what it does: ${PIECES.join(', ')}`);
  else { raw.does.slice(0, 20).forEach((p, i) => { if (!PIECES.includes(p)) bad(`does[${i}]`, `${JSON.stringify(p === undefined ? null : p).slice(0, 40)} is not something the game can do; there are ${PIECES.join(', ')}`); }); does = PIECES.filter(p => raw.does.includes(p)); if (raw.does.length > does.length && !faults.some(f => f.field.startsWith('does'))) bad('does', 'names the same thing twice'); else if (!does.includes('cut') && !does.includes('stab') && !faults.some(f => f.field.startsWith('does'))) bad('does', 'must have cut or stab: a sword that does neither strikes nobody'); }
  const L = raw.look === undefined ? {} : raw.look, look = {}; if (!isObject(L)) bad('look', 'must be an object');
  else {
    known(L, [...Object.keys(LOOK), 'color', ...Object.keys(PARTS)], 'look.'); for (const [k, r] of Object.entries(LOOK)) look[k] = L[k] === undefined ? r[2] : number(L[k], r, 'look.' + k, k === 'taper' ? '' : ' metres'); look.color = color(L.color, 'look.color', '#c3d0d8');
    for (const [k, P] of Object.entries(PARTS)) { const v = L[k] === undefined ? {} : L[k]; if (!isObject(v)) { bad('look.' + k, `must be an object with ${Object.keys(P).join(' and ')}`); continue; } known(v, Object.keys(P), `look.${k}.`); look[k] = {}; for (const [n, r] of Object.entries(P)) look[k][n] = n === 'color' ? color(v.color, `look.${k}.color`, r) : v[n] === undefined ? r[2] : number(v[n], r, `look.${k}.${n}`, ' metres'); }
  }
  return faults.length ? { item: null, faults } : { item: { name: raw.name, version: raw.version, length, weight, does, look }, faults };
}
// a world's table as its option says: a list of items, those that are wrong left out. null: a world that has no items at all
export function itemTable(list) { if (!Array.isArray(list)) return null; const t = {}; for (const raw of list.slice(0, ITEM.most)) { const { item } = checkItem(raw); if (item) putItem(t, item); } return t; }
// a checked item into the table: null when it went in or was there just so, else why not
export function putItem(t, item) {
  const k = itemKey(item), was = Object.hasOwn(t, k) ? t[k] : null; if (was) return JSON.stringify(was) === JSON.stringify(item) ? null : `${item.name} version ${item.version} is there already and is another sword: send the changed one as version ${nextVersion(t, item.name)}`;
  if (Object.keys(t).length >= ITEM.most) return `the table holds ${ITEM.most} items`; t[k] = item; return null;
}
export const nextVersion = (t, name) => Object.values(t).reduce((n, i) => i.name === name ? Math.max(n, i.version) : n, 0) + 1;

/* ---- one soldier's sword ---- */
// the item his sword is, or null: the usual one (or no sword)
export const itemOf = (w, s) => w && w.items && s && s.blade && s.item && Object.hasOwn(w.items, s.item) ? w.items[s.item] : null;
// does his sword do this piece? The usual one does all of them
export const can = (w, s, piece) => { const it = itemOf(w, s); return !it || it.does.includes(piece); };
// metres of it, hand to point, and shoulder to point
export const bladeFor = (w, s) => { const it = itemOf(w, s); return it ? it.length : bladeOf(w); };
export const swordFor = (w, s) => { const it = itemOf(w, s); return it ? swordOf(w) - bladeOf(w) + it.length : swordOf(w); };
// kg of arm and sword swung about the shoulder (ARC.mass: an arm and the usual sword), and behind a stab (TOUCH.arm)
export const swungMass = (w, s) => { const it = itemOf(w, s); return ARC.mass + (it ? it.weight - 1 : 0); };
export const stabMass = (w, s) => { const it = itemOf(w, s); return TOUCH.arm + (it ? it.weight - 1 : 0); };
// How many times as long it takes him as the usual sword would: the same arm and the same work, so a sweep's turn goes as one over the root of its moment of inertia (a rod about the shoulder, m L^2 / 3), and a stab's speed as one over the root of its mass.
// So a long or a heavy one is slower and strikes with more behind it, and a light one the other way about, and nothing else says so
export function slowness(w, s, stab = false) { const it = itemOf(w, s); if (!it) return 1; if (stab) return Math.sqrt(stabMass(w, s) / TOUCH.arm); const L = swordFor(w, s), L0 = swordOf(w); return clamp(Math.sqrt(swungMass(w, s) * L * L / (ARC.mass * L0 * L0)), 0.5, 3); }
// what a hash folds in: nothing while the table is empty
export function itemsMix(w, mix) {
  const keys = Object.keys(w.items); if (!keys.length) return; const at = k => k ? keys.indexOf(k) + 2 : 1;
  for (const k of keys) { const t = JSON.stringify(w.items[k]); for (let i = 0; i < t.length; i++) mix(t.charCodeAt(i)); }
  for (const s of w.soldiers) if (s.item || s.mine) { mix(-43); mix(s.id); mix(at(s.item)); mix(at(s.mine)); } for (const b of w.blades) if (b.item) { mix(-47); mix(b.id); mix(at(b.item)); }
}
