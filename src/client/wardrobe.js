// Who wears what: the dressing room's choices, kept in this browser. A soldier's suit is the army's, then his squad's, then his own, each laid over the last; you can have one of your own over all of it.
// { ours: { color, all: {..}, squads: { 0: {..} }, men: { '0-3': {..} } }, theirs: the same, me: {..} }, where {..} holds any of PARTS, COLOURS and BUILD. No DOM here
import { SUITS, KINDS } from './bodies.js';
export const PARTS = ['head', 'torso', 'pack', 'limbs'], COLOURS = ['second', 'accent'], BUILD = { bulk: [0.8, 1.3], big: [0.8, 1.3] }, SQUADS = 5, MEN = 8;
const hex = v => Number.isInteger(v) && v >= 0 && v <= 0xffffff;
export function cleanLook(o) { const out = {}; if (!o || typeof o !== 'object') return out;
  for (const k of PARTS) if (Number.isInteger(o[k]) && o[k] >= 0 && o[k] < KINDS[k].length) out[k] = o[k]; for (const k of COLOURS) if (hex(o[k])) out[k] = o[k];
  for (const k in BUILD) if (Number.isFinite(o[k])) out[k] = Math.min(BUILD[k][1], Math.max(BUILD[k][0], o[k])); return out; }
const cleanSide = o => { const out = { all: {}, squads: {}, men: {} }; if (!o || typeof o !== 'object') return out; if (hex(o.color)) out.color = o.color; out.all = cleanLook(o.all);
  for (const t in o.squads || {}) if (+t >= 0 && +t < SQUADS) out.squads[t] = cleanLook(o.squads[t]); for (const k in o.men || {}) if (/^[0-4]-[0-7]$/.test(k)) out.men[k] = cleanLook(o.men[k]); return out; };
export const cleanWardrobe = w => ({ ours: cleanSide(w && w.ours), theirs: cleanSide(w && w.theirs), me: cleanLook(w && w.me) });
// the place one choice is written to. scope: 'army', 'squad', 'man' or 'me'
export function placeOf(W, side, scope, t = 0, i = 0) { const S = W[side]; if (scope === 'me') return W.me; if (scope === 'army') return S.all; if (scope === 'squad') return S.squads[t] || (S.squads[t] = {}); const k = `${t}-${i}`; return S.men[k] || (S.men[k] = {}); }
// a piece picked for him is an outfit of pieces, worn in place of the one body (fig); a colour alone dyes that body
const picked = (...looks) => looks.some(o => o && PARTS.some(k => o[k] !== undefined));
// a saved wardrobe with its colours and none of its pieces
export function coloursOnly(w) { if (!w || typeof w !== 'object') return null; const c = cleanWardrobe(w), strip = o => { for (const k of [...PARTS, ...Object.keys(BUILD)]) delete o[k]; }; for (const S of [c.ours, c.theirs]) { strip(S.all); Object.values(S.squads).forEach(strip); Object.values(S.men).forEach(strip); } strip(c.me); return c; }
// what a soldier wears, whole: { pick: [head, torso, pack, limbs], second, accent, bulk, big }
export function suitFor(W, base, side, t, i, me = false) { const S = W[side], b = SUITS[base] || SUITS.cadet, o = { head: b.pick[0], torso: b.pick[1], pack: b.pick[2], limbs: b.pick[3], second: b.second, accent: b.accent, bulk: 1, big: 1, ...S.all, ...S.squads[t], ...S.men[`${t}-${i}`], ...(me ? W.me : null) };
  return { pick: PARTS.map(k => o[k]), second: o.second, accent: o.accent, bulk: o.bulk, big: o.big, fig: picked(S.all, S.squads[t], S.men[`${t}-${i}`], me ? W.me : null) ? undefined : b.fig }; }
export function resetAt(W, side, scope, t, i) { const S = W[side]; if (scope === 'me') W.me = {}; else if (scope === 'army') { S.all = {}; S.squads = {}; S.men = {}; delete S.color; } else if (scope === 'squad') { delete S.squads[t]; for (let k = 0; k < MEN; k++) delete S.men[`${t}-${k}`]; } else delete S.men[`${t}-${i}`]; }
export const SWATCH = { army: [0x4f9fd8, 0x2f6bff, 0x27c2b0, 0x46c35f, 0xd6c02a, 0xf08a24, 0xc8431f, 0xe0407f, 0x9b5cf0, 0xe8ecef],
  second: [0xc9ced3, 0x8b949c, 0x4a525a, 0x1d2227, 0xd8c7a0, 0x7a5c40, 0x4c5a3a, 0x2b3f5c, 0x5c2b34, 0xf2b8c6], accent: [0xffb545, 0xff5a34, 0x5ff0c0, 0x7fd6f2, 0xff7ad0, 0xffffff] };
const any = (a, r) => a[Math.floor(r() * a.length)];
export function randomLook(r = Math.random, colours = true) { const o = {}; for (const k of PARTS) o[k] = Math.floor(r() * KINDS[k].length); if (colours) { o.second = any(SWATCH.second, r); o.accent = any(SWATCH.accent, r); } o.bulk = Math.round((0.88 + r() * 0.3) * 100) / 100; o.big = Math.round((0.92 + r() * 0.2) * 100) / 100; return o; }
