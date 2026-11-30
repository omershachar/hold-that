// The workbench's tuning knobs: the numbers of a room with gravity that can be changed while it runs. No DOM in here and
// nothing imported: the page, the relay (tools/bench-relay.mjs), the replay (tools/bench-replay.mjs) and node --test all use it.
// A knob is { key (its name in the link and on the command line; a number of GRAV keeps GRAV's own name), label, unit, min, max, step, at, group }.
//   at 'GRAV.pull': a number in one of the sim's data tables (TABLES), written in the page's own copy of the rules only;
//   at 'world.gravity': the running world's own gravity;
//   at 'jump': no table holds it (PUSH_MAX is a constant of the rules), so the workbench scales the pilot's own push just after the
//   rules made it. Bots are not scaled.
// A knob the link does not name is at the rules' own value.
// group: the heading it is under in the drawer (GROUPS, in the drawer's order; the first is open, the rest are folded). sub: a smaller heading inside its group
export const TABLES = ['LINE', 'GRAV', 'TRIM'];
export const GROUPS = [
  { id: 'first', title: 'Start here', open: true },
  { id: 'pull', title: 'Rope pull' }, { id: 'speed', title: 'Speed limits' }, { id: 'gas', title: 'Gas' }, { id: 'refire', title: 'Re-fire' },
  { id: 'impact', title: 'Impact' }, { id: 'roll', title: 'Roll' }, { id: 'move', title: 'Jump, walking, air control, swords and giants' },
];
const K = (group, key, label, unit, min, max, step, at = 'GRAV.' + key, sub) => ({ key, label, unit, min, max, step, at, group, ...(sub ? { sub } : {}) });
const HIT = 'How fast into a surface is too fast';
export const KNOBS = [
  K('first', 'g', 'Gravity', 'm/s²', 2, 20, 0.5, 'world.gravity'),
  K('first', 'pull', 'Rope pull (while the rope is held)', 'm/s²', 10, 80, 1),
  K('first', 'kick', 'Rope kick (the jolt as it catches)', 'm/s', 0, 15, 0.5),
  K('first', 'soft', 'Top speed (a pull fades out above it)', 'm/s', 25, 60, 1),
  K('first', 'hurt', 'Staggered from', 'm/s', 6, 25, 0.5, undefined, HIT),
  K('first', 'hurtLegs', 'Legs hurt from', 'm/s', 12, 40, 0.5, undefined, HIT),
  K('first', 'hurtFull', 'Down from', 'm/s', 20, 50, 0.5, undefined, HIT),
  K('first', 'gas', 'Gas tank (seconds of pull)', 's', 1, 20, 0.5),
  K('pull', 'power', 'Pull power (the pull weakens as you speed up along the rope)', 'W/kg', 300, 3000, 50),
  K('pull', 'pullMost', 'The most two ropes pull together', 'm/s²', 20, 100, 1),
  K('pull', 'breakG', 'A taut rope breaks at this turn', 'm/s²', 60, 1200, 10),
  K('pull', 'rope', 'Rope length (how far one reaches)', 'm', 15, 120, 5, 'LINE.range'),
  K('pull', 'near', 'Nearer its anchor than this a rope holds and does not pull', 'm', 0, 15, 0.5),
  K('pull', 'landFrom', 'Grab held on a rope brakes from this far', 'm', 0, 40, 1),
  K('pull', 'landSpeed', 'Grab held on a rope brakes down to', 'm/s', 2, 12, 0.5),
  K('speed', 'hard', 'Hard cap (no pull adds speed at it; keep it above the top speed)', 'm/s', 40, 90, 1),
  K('gas', 'refill', 'Refill with footing (seconds of pull a second)', 's/s', 0.5, 12, 0.5),
  K('refire', 'refire', 'A hand fires again after its rope comes off', 's', 0, 2, 0.05),
  K('refire', 'miss', 'A shot that catches nothing costs the hand', 's', 0, 3, 0.05),
  K('impact', 'stagger', 'A stagger lasts (60 ticks are a second)', 'ticks', 0, 90, 1),
  K('roll', 'rollBefore', 'Tuck this long before a landing still rolls it', 'ticks', 3, 30, 1),
  K('roll', 'rollAfter', 'Tuck this long after a landing still rolls it', 'ticks', 0, 10, 1),
  K('roll', 'rollKeep', 'Share of the speed along the ground a landing roll keeps', '', 0.4, 1, 0.05),
  K('roll', 'rollMost', 'No roll saves a landing at this speed or over', 'm/s', 28, 60, 1),
  K('roll', 'rollLock', 'A Tuck that met nothing locks the roll for', 'ticks', 0, 90, 1),
  K('roll', 'rollTicks', 'A landing roll and an air roll last', 'ticks', 6, 40, 1),
  K('roll', 'rollBurst', 'Air roll and ground roll: the burst', 'm/s', 0.5, 15, 0.5), // not down to 0: a ground roll takes rollGround / rollBurst seconds, and at 0 it never ends
  K('roll', 'rollR', 'Body size in an air roll (1.05 is full size)', 'm', 0.3, 1.05, 0.05),
  K('roll', 'rollSmall', 'The body is that small for', 'ticks', 0, 30, 1),
  K('roll', 'rollCd', 'Wait between two bursts', 's', 0, 6, 0.25),
  K('roll', 'rollGround', 'A ground roll goes', 'm', 1, 10, 0.5),
  K('move', 'sword', 'Sword length, from the grip to the point (2.5 is a weightless room’s)', 'm', 2.5, 7.5, 0.25),
  K('move', 'giantCut', 'A giant drops to a blade through its neck at', 'm/s', 2, 30, 0.5),
  K('move', 'giantBack', 'A dropped giant stands again after', 's', 1, 30, 0.5),
  K('move', 'tapTicks', 'The guard key held shorter than this swings the left sword', 'ticks', 3, 30, 1),
  K('move', 'jump', 'Jump (a full push; yours only)', 'm/s', 5, 40, 1, 'jump'),
  K('move', 'walk', 'Walking speed', 'm/s', 1, 15, 0.5),
  K('move', 'air', 'Air control (how hard the suit steers in flight)', 'm/s²', 0, 30, 1, 'TRIM.acc'),
  K('move', 'airmax', 'Air control (how much of it one flight has)', 'm/s', 0, 40, 1, 'TRIM.budget'),
];
export const KNOB_KEYS = KNOBS.map(k => k.key);
const knob = key => KNOBS.find(k => k.key === key);

// one value as text -> a number inside the knob's range, or null when it is not a number or not a knob
export function knobValue(key, text) { const k = knob(key), v = Number(text); return !k || text === '' || text == null || !Number.isFinite(v) ? null : Math.min(k.max, Math.max(k.min, +v.toFixed(3))); }
// the knobs a link names: { g: 14, pull: 55 }. get: name -> text or null (URLSearchParams.get does)
export function readKnobs(get) { const out = {}; for (const k of KNOBS) { const v = knobValue(k.key, get(k.key)); if (v !== null) out[k.key] = v; } return out; }
// the rules' own values, read off a constants module (C) and the jump the rules have (PUSH_MAX)
export function knobDefaults(C) { const out = {}; for (const k of KNOBS) { const [t, f] = k.at.split('.'); out[k.key] = k.at === 'jump' ? C.PUSH_MAX : t === 'world' ? C.GRAV.g : C[t][f]; } return out; }
// a table's number set by its path ('GRAV.pull'), only where a number already is: what the page and the replay both do. Returns what was there, or undefined when nothing was written
export function setTable(tables, path, v) { const [t, f] = String(path).split('.'), o = TABLES.includes(t) ? tables[t] : null; if (!o || typeof o[f] !== 'number' || typeof v !== 'number' || !Number.isFinite(v)) return undefined; const was = o[f]; o[f] = v; return was; }
// 'g 14 · pull 55', for a status line
export const knobText = vals => KNOBS.filter(k => vals[k.key] != null).map(k => `${k.key} ${vals[k.key]}`).join(' · ');
// 'g=14 pull=55': the changed set as one line, to paste to an agent or after "node tools/bench.mjs set"
export const knobLine = vals => KNOBS.filter(k => vals[k.key] != null).map(k => `${k.key}=${vals[k.key]}`).join(' ');
