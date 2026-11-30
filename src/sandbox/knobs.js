// The workbench's tuning knobs: the numbers of a room with gravity that can be changed while it runs. No DOM in here and
// nothing imported: the page, the relay (tools/bench-relay.mjs), the replay (tools/bench-replay.mjs) and node --test all use it.
// A knob is { key (its name in the link and on the command line), label, unit, min, max, step, at }.
//   at 'LINE.reel': a number in one of the sim's data tables (TABLES), written in the page's own copy of the rules only;
//   at 'world.gravity': the running world's own gravity;
//   at 'jump': no table holds it (PUSH_MAX is a constant of the rules), so the workbench scales the pilot's own push just after the
//   rules made it. Bots are not scaled.
// A knob the link does not name is at the rules' own value.
export const TABLES = ['LINE', 'GRAV', 'TRIM'];
export const KNOBS = [
  { key: 'g', label: 'Gravity', unit: 'm/s²', min: 2, max: 20, step: 0.5, at: 'world.gravity' },
  { key: 'reel', label: 'Rope reel speed (while Tuck is held)', unit: 'm/s', min: 2, max: 40, step: 1, at: 'LINE.reel' },
  { key: 'rope', label: 'Rope length (how far one reaches)', unit: 'm', min: 15, max: 120, step: 5, at: 'LINE.range' },
  { key: 'jump', label: 'Jump (a full push; yours only)', unit: 'm/s', min: 5, max: 40, step: 1, at: 'jump' },
  { key: 'walk', label: 'Walking speed', unit: 'm/s', min: 1, max: 15, step: 0.5, at: 'GRAV.walk' },
  { key: 'air', label: 'Air control (how hard the suit steers in flight)', unit: 'm/s²', min: 0, max: 30, step: 1, at: 'TRIM.acc' },
  { key: 'airmax', label: 'Air control (how much of it one flight has)', unit: 'm/s', min: 0, max: 40, step: 1, at: 'TRIM.budget' },
];
export const KNOB_KEYS = KNOBS.map(k => k.key);
const knob = key => KNOBS.find(k => k.key === key);

// one value as text -> a number inside the knob's range, or null when it is not a number or not a knob
export function knobValue(key, text) { const k = knob(key), v = Number(text); return !k || text === '' || text == null || !Number.isFinite(v) ? null : Math.min(k.max, Math.max(k.min, +v.toFixed(3))); }
// the knobs a link names: { g: 14, reel: 20 }. get: name -> text or null (URLSearchParams.get does)
export function readKnobs(get) { const out = {}; for (const k of KNOBS) { const v = knobValue(k.key, get(k.key)); if (v !== null) out[k.key] = v; } return out; }
// the rules' own values, read off a constants module (C) and the jump the rules have (PUSH_MAX)
export function knobDefaults(C) { const out = {}; for (const k of KNOBS) { const [t, f] = k.at.split('.'); out[k.key] = k.at === 'jump' ? C.PUSH_MAX : t === 'world' ? C.GRAV.g : C[t][f]; } return out; }
// a table's number set by its path ('LINE.reel'), only where a number already is: what the page and the replay both do. Returns what was there, or undefined when nothing was written
export function setTable(tables, path, v) { const [t, f] = String(path).split('.'), o = TABLES.includes(t) ? tables[t] : null; if (!o || typeof o[f] !== 'number' || typeof v !== 'number' || !Number.isFinite(v)) return undefined; const was = o[f]; o[f] = v; return was; }
// 'g 14 · reel 20', for a status line
export const knobText = vals => KNOBS.filter(k => vals[k.key] != null).map(k => `${k.key} ${vals[k.key]}`).join(' · ');
