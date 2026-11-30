// Tuning a room with gravity: the numbers a battle of your own can change while it runs, in plain words, in cards, with what
// each set of numbers comes to (a fall, a rope's pull, a tank). No DOM in here and nothing imported: the game's panel
// (tunepanel.js), the workbench (src/sandbox/), its relay and replay (tools/bench-*.mjs) and node --test all use it.
//
// A knob is { key, card, label, tip, min, max, step, at, show, more }.
//   key: its name in a link, a copied line and "bench set"; a number of GRAV keeps GRAV's own name.
//   at 'GRAV.pull': a number of one of the sim's data tables (TABLES), written in this page's copy of the rules only;
//   at 'world.gravity': the running world's own gravity; at 'jump': no table holds it (PUSH_MAX is a constant), so the
//   page scales its own pilot's push just after the rules made it (bots are not scaled); at 'bots': every bot's level
//   (ai.level, which the rules read; at its default nothing is written and the world's difficulty decides, as before).
//   show: how the number is said: 'x' as so many times the rules' own ("1.4x today"), 's60' ticks said as seconds,
//   '%' a share said in hundredths, 'level' a bot's level said in words, or a unit ('m', 'm/s', 's').
//   more: a number rarely wanted, folded under "More" in its card.
// A knob a set does not name is at the rules' own value.
export const TABLES = ['LINE', 'GRAV', 'TRIM', 'BOT_FOREST'];
export const CARDS = [
  { id: 'fall', title: 'Falling and jumping', what: 'How heavy the world is, and how you move on your feet and through the air.' },
  { id: 'ropes', title: 'Ropes', what: 'How hard the two ropes pull you, how far they reach and how soon a hand fires again.' },
  { id: 'gas', title: 'Gas', what: 'The tank a rope\'s pull burns, and how fast it fills again while you stand.' },
  { id: 'hurt', title: 'Getting hurt', what: 'How fast you may hit the ground or a trunk before it hurts: drag the three marks.' },
  { id: 'roll', title: 'Rolling', what: 'Tuck just before you land and you roll: how wide that moment is, and what the roll saves.' },
  { id: 'swords', title: 'Swords', what: 'How long a sword is here, and how fast a cut must be to drop a giant.' },
  { id: 'bots', title: 'Bots', what: 'How well each side\'s bots fight, and what a bot can do. Watch them to see a change play out.' },
];
const K = (card, key, label, min, max, step, show, at = 'GRAV.' + key, more = false) => ({ key, card, label, tip: at === 'GRAV.' + key ? `GRAV.${key}` : at, min, max, step, show, at, more });
const M = (card, key, label, min, max, step, show, at) => K(card, key, label, min, max, step, show, at, true);
export const KNOBS = [
  K('fall', 'g', 'How strong gravity is', 2, 20, 0.5, 'x', 'world.gravity'),
  K('fall', 'jump', 'How hard a full jump pushes', 5, 40, 1, 'm/s', 'jump'),
  K('fall', 'walk', 'Walking speed', 1, 15, 0.5, 'm/s'),
  K('fall', 'air', 'Steering in the air', 0, 30, 1, 'x', 'TRIM.acc'),
  M('fall', 'airmax', 'How much steering one flight has', 0, 40, 1, 'm/s', 'TRIM.budget'),
  K('ropes', 'pull', 'How hard a rope pulls', 10, 80, 1, 'x'),
  K('ropes', 'kick', 'The kick when a rope catches', 0, 15, 0.5, 'm/s'),
  K('ropes', 'soft', 'Top speed on ropes', 25, 60, 1, 'm/s'),
  K('ropes', 'rope', 'How far a rope reaches', 15, 120, 5, 'm', 'LINE.range'),
  K('ropes', 'refire', 'Wait before a hand fires again', 0, 2, 0.05, 's'),
  M('ropes', 'miss', 'A rope that catches nothing costs the hand', 0, 3, 0.05, 's'),
  M('ropes', 'power', 'How much the pull weakens as you speed up (higher: less)', 300, 3000, 50, 'x'),
  M('ropes', 'pullMost', 'Two ropes together pull at most', 20, 100, 1, 'x'),
  M('ropes', 'hard', 'Hard speed limit (keep it above the top speed)', 40, 90, 1, 'm/s'),
  M('ropes', 'breakG', 'A taut rope snaps on a turn this sharp', 60, 1200, 10, 'x'),
  M('ropes', 'near', 'Closer to its anchor than this a rope only holds', 0, 15, 0.5, 'm'),
  M('ropes', 'landFrom', 'Holding Grab on a rope brakes from this far out', 0, 40, 1, 'm'),
  M('ropes', 'landSpeed', 'Holding Grab brakes you down to', 2, 12, 0.5, 'm/s'),
  K('gas', 'gas', 'Tank: seconds of pull', 1, 20, 0.5, 's'),
  K('gas', 'refill', 'How fast the tank fills while you stand', 0.5, 12, 0.5, 'x'),
  K('hurt', 'hurt', 'Staggered from', 6, 25, 0.5, 'm/s'),
  K('hurt', 'hurtLegs', 'Legs hurt from', 12, 40, 0.5, 'm/s'),
  K('hurt', 'hurtFull', 'Down from', 20, 50, 0.5, 'm/s'),
  K('hurt', 'stagger', 'A stagger lasts', 0, 90, 1, 's60'),
  K('roll', 'rollBefore', 'Tuck this early before landing still rolls', 3, 30, 1, 's60'),
  K('roll', 'rollAfter', 'Tuck this late after landing still rolls', 0, 10, 1, 's60'),
  K('roll', 'rollKeep', 'Speed along the ground a roll keeps', 0.4, 1, 0.05, '%'),
  K('roll', 'rollMost', 'Too fast to roll from', 28, 60, 1, 'm/s'),
  M('roll', 'rollLock', 'A Tuck that met nothing locks the roll for', 0, 90, 1, 's60'),
  M('roll', 'rollTicks', 'A roll lasts', 6, 40, 1, 's60'),
  M('roll', 'rollBurst', 'The burst of an air or ground roll', 0.5, 15, 0.5, 'm/s'), // not down to 0: a ground roll takes rollGround / rollBurst seconds, and at 0 it never ends
  M('roll', 'rollR', 'Body size in an air roll (1.05 is full size)', 0.3, 1.05, 0.05, 'm'),
  M('roll', 'rollSmall', 'The body stays that small for', 0, 30, 1, 's60'),
  M('roll', 'rollCd', 'Wait between two bursts', 0, 6, 0.25, 's'),
  M('roll', 'rollGround', 'A ground roll goes', 1, 10, 0.5, 'm'),
  K('swords', 'sword', 'Sword length, grip to point', 2.5, 7.5, 0.25, 'm'),
  K('swords', 'giantCut', 'A cut this fast through a giant\'s neck drops it', 2, 30, 0.5, 'm/s'),
  M('swords', 'giantBack', 'A dropped giant stands again after', 1, 30, 0.5, 's'),
  M('swords', 'tapTicks', 'The guard key held shorter than this cuts with the left sword', 3, 30, 1, 's60'),
  // the bots: a level each side (ai.level on every bot of that side), and what a forest bot can do (BOT_FOREST, one table for every bot:
  // the knob is the middle level's number and the other two levels keep their own step from it)
  K('bots', 'botsK', 'Level', 0, 2, 1, 'level', 'bots.0'),
  K('bots', 'botsC', 'Level', 0, 2, 1, 'level', 'bots.1'),
  K('bots', 'early', 'How far off their swing timing is', 0, 15, 1, 's60', 'BOT_FOREST.early'),
  K('bots', 'misjudge', 'How far off they let go of a rope', 0, 8, 0.25, 'm', 'BOT_FOREST.misjudge'),
  K('bots', 'commit', 'How often they commit to a pass', 0, 1, 0.05, '%', 'BOT_FOREST.commit'),
  K('bots', 'feint', 'How often they feint a pass', 0, 1, 0.05, '%', 'BOT_FOREST.feint'),
  K('bots', 'cruise', 'Height they cruise at', 5, 45, 1, 'm', 'BOT_FOREST.cruise'),
  K('bots', 'low', 'Gas they keep before coming down', 0, 5, 0.1, 's', 'BOT_FOREST.low'),
];
export const KNOB_KEYS = KNOBS.map(k => k.key);
export const knob = key => KNOBS.find(k => k.key === key);
export const LEVEL_WORD = ['Easier', 'Your level', 'Harder'];

// one value as text -> a number inside the knob's range, or null when it is not a number or not a knob
export function knobValue(key, text) { const k = knob(key), v = Number(text); return !k || text === '' || text == null || !Number.isFinite(v) ? null : Math.min(k.max, Math.max(k.min, +v.toFixed(3))); }
// the knobs a link names: { g: 14, pull: 55 }. get: name -> text or null (URLSearchParams.get does)
export function readKnobs(get) { const out = {}; for (const k of KNOBS) { const v = knobValue(k.key, get(k.key)); if (v !== null) out[k.key] = v; } return out; }
// the rules' own values, read off a constants module (C: GRAV, LINE, TRIM, PUSH_MAX); the bots' own level is the middle one
// (and BOT_FOREST off C.BOT_FOREST: a knob of it is the middle level's number). A bot's level is the middle one
export function knobDefaults(C) { const out = {}; for (const k of KNOBS) { const [t, f] = k.at.split('.'); out[k.key] = k.at === 'jump' ? C.PUSH_MAX : t === 'bots' ? 1 : t === 'world' ? C.GRAV.g : t === 'BOT_FOREST' ? (C.BOT_FOREST ? C.BOT_FOREST[f][1] : null) : C[t][f]; } return out; }
// a table's number set by its path ('GRAV.pull', or 'BOT_FOREST.cruise.1' for one level's), only where a number already is. Returns what was there, or undefined when nothing was written
export function setTable(tables, path, v) { const p = String(path).split('.'); let o = TABLES.includes(p[0]) ? tables[p[0]] : null; for (let i = 1; o && i < p.length - 1; i++) o = o[p[i]]; const f = p[p.length - 1];
  if (!o || p.length < 2 || typeof o !== 'object' || typeof o[f] !== 'number' || typeof v !== 'number' || !Number.isFinite(v)) return undefined; const was = o[f]; o[f] = v; return was; }
// a BOT_FOREST knob at v: the three levels' numbers, each keeping its own step from the middle one (def: the rules' own three), inside the knob's range
export const botRow = (k, v, def) => def.map(d => Math.min(k.max, Math.max(k.min, +(d + v - def[1]).toFixed(3))));
// who is ahead while you watch: per side, the hits that froze a part, the downs it scored and the times one of its own went down with nobody to blame (a fall)
export const newScore = () => [0, 1].map(() => ({ hits: 0, downs: 0, fell: 0 }));
// e: an event of the world; sideOf(id): a soldier's side. 'freeze' is a part frozen by a hit, 'out' a soldier down
export function tally(score, e, sideOf) {
  if (e.type === 'freeze' && e.by >= 0 && e.by !== e.id) { const s = sideOf(e.by); if (score[s] && s !== sideOf(e.id)) score[s].hits++; }
  else if (e.type === 'out' && e.full !== false) { const v = sideOf(e.id); if (e.by >= 0 && e.by !== e.id && sideOf(e.by) !== v) { if (score[sideOf(e.by)]) score[sideOf(e.by)].downs++; } else if (score[v]) score[v].fell++; }
  return score;
}
// 'g 14 · pull 55', for a status line
export const knobText = vals => KNOBS.filter(k => vals[k.key] != null).map(k => `${k.key} ${vals[k.key]}`).join(' · ');
// 'g=14 pull=55': the changed set as one line, to paste to an agent or after "node tools/bench.mjs set"
export const knobLine = vals => KNOBS.filter(k => vals[k.key] != null).map(k => `${k.key}=${vals[k.key]}`).join(' ');
// a line like that read back, kept inside the ranges; what is not a knob or not a number is left out
export const readLine = text => readKnobs(k => { const m = String(text || '').match(new RegExp(`(?:^|[\\s&?#])${k}=([^\\s&]+)`)); return m ? m[1] : null; });
// only what differs from the rules' own: the set a link, a save and the panel keep
export const onlyChanged = (vals, def) => { const out = {}; for (const k of KNOBS) { const v = vals[k.key]; if (v != null && v !== def[k.key]) out[k.key] = v; } return out; };
// every knob's value in force: the set's, else the rules' own
export const fullSet = (vals, def) => Object.fromEntries(KNOBS.map(k => [k.key, vals[k.key] ?? def[k.key]]));

// a number as a player reads it. def: the rules' own value, for 'x'
const trim = (v, dp) => { const s = v.toFixed(dp); return dp ? s.replace(/\.?0+$/, '') : s; };
export function sayValue(k, v, def) {
  if (typeof k === 'string') k = knob(k); if (v == null || !k) return '';
  if (k.show === 'x') return `${trim(v / def, 2)}x today`;
  if (k.show === 's60') return `${trim(v / 60, 2)} s`;
  if (k.show === '%') return `${Math.round(v * 100)}%`;
  if (k.show === 'level') return LEVEL_WORD[v] || String(v);
  return `${trim(v, 2)} ${k.show}`;
}

// --- what the numbers come to: the line under each card's title. vals: every knob's value in force (fullSet) ---
export const TIER_WORD = ['Safe', 'Staggered', 'Legs hurt', 'Down'];
// what a speed straight into a surface does: 0 nothing, 1 a stagger, 2 legs hurt, 3 down (the rules' tiers, IMPACT_TIERS)
export const tierAt = (v, G) => v >= G.hurtFull ? 3 : v >= G.hurtLegs ? 2 : v >= G.hurt ? 1 : 0;
// a fall from h metres under gravity g, from rest: how long it takes and how fast it lands, no faster than the rules' terminal speed
export function fall(h, g, terminal = 60) { const free = Math.sqrt(2 * g * h); if (free <= terminal) return { t: free / g, v: free };
  const t0 = terminal / g, h0 = terminal * terminal / (2 * g); return { t: t0 + (h - h0) / terminal, v: terminal }; }
// how high a jump straight up rises
export const jumpRise = (v, g) => v * v / (2 * g);
// the fall the card speaks of, and the three on the hurt bar
export const FALLS = [10, 20, 40];
export function fallSay(vals, terminal = 60) { const f = fall(20, vals.g, terminal);
  return { t: f.t, v: f.v, tier: tierAt(f.v, vals), rise: jumpRise(vals.jump, vals.g), text: `A 20 m fall takes ${f.t.toFixed(1)} s and lands at ${f.v.toFixed(0)} m/s: ${TIER_WORD[tierAt(f.v, vals)]}. A full jump rises ${jumpRise(vals.jump, vals.g).toFixed(1)} m.` }; }
// from standing, a rope that catches and keeps pulling straight along itself (gravity aside), as the rules have it: the kick,
// then the pull, no more than power over the speed along the rope, fading from the top speed to the hard limit. When does it reach
// 95% of the top speed, and what gas does that burn (the kick burns kick / pull seconds of it)
export function ropeRun(vals, dt = 1 / 60) {
  const goal = 0.95 * vals.soft; let v = vals.kick, t = 0, gas = vals.pull > 0 ? vals.kick / vals.pull : 0;
  while (v < goal && t < 20) { let a = v > 0 ? Math.min(vals.pull, vals.power / v) : vals.pull; a = Math.min(a, vals.pullMost); if (v > vals.soft) a *= Math.max(0, (vals.hard - v) / (vals.hard - vals.soft)); if (a <= 1e-6) break; v = Math.min(v + a * dt, vals.hard); t += dt; gas += dt; if (v >= vals.hard) break; } // (no body goes faster than the hard limit)
  return { t, v, reached: v >= goal, gas };
}
export function ropeSay(vals) { const r = ropeRun(vals);
  return { ...r, text: `${r.reached ? `From standing to ${vals.soft} m/s in ${r.t.toFixed(1)} s` : `A rope never gets you to ${vals.soft} m/s`}; a rope reaches ${vals.rope} m and a hand fires again after ${vals.refire.toFixed(2).replace(/0$/, '')} s.` }; }
export function gasSay(vals) { const full = vals.gas / vals.refill;
  return { full, text: `A full tank pulls for ${trim(vals.gas, 1)} s; standing, it is full again after ${full.toFixed(1)} s.` }; }
// where the falls land on the hurt bar (0 to `top` m/s): each fall's speed and tier
export const HURT_TOP = 50;
export function hurtFalls(vals, terminal = 60) { return FALLS.map(h => { const f = fall(h, vals.g, terminal); return { h, v: f.v, tier: tierAt(f.v, vals) }; }); }
export function hurtSay(vals, terminal = 60) { const fs = hurtFalls(vals, terminal);
  return { falls: fs, text: `${fs.map(f => `${f.h} m: ${TIER_WORD[f.tier].toLowerCase()}`).join(' · ')}. A stagger lasts ${trim(vals.stagger / 60, 2)} s.` }; }
export function rollSay(vals) { const win = (vals.rollBefore + vals.rollAfter) / 60, most = vals.rollMost * vals.rollMost / (2 * vals.g);
  return { win, text: `Tuck in a window of ${win.toFixed(2)} s round the landing; a roll keeps ${Math.round(vals.rollKeep * 100)}% of your speed and saves no landing from ${vals.rollMost} m/s up (a fall of ${most.toFixed(0)} m).` }; }
// a soldier stands about 2.1 m tall (twice the rules' radius R, 1.05 m); the drawing puts the sword beside it to scale
export const BODY = 2.1;
export function swordSay(vals) { const k = vals.sword / BODY;
  return { k, text: `The sword is ${trim(vals.sword, 2)} m, ${k.toFixed(1)} times your height. A giant drops to a cut of ${trim(vals.giantCut, 1)} m/s through its neck.` }; }
export function botSay(vals, names = ['Kestrel', 'Condor']) { const lv = [vals.botsK, vals.botsC];
  return { text: `${names[0]}: ${LEVEL_WORD[lv[0]].toLowerCase()}, ${names[1]}: ${LEVEL_WORD[lv[1]].toLowerCase()}${lv[0] === lv[1] ? ', an even fight' : `, ${names[lv[0] > lv[1] ? 0 : 1]} stronger`}. At the middle level a bot's swing is off by up to ${trim(vals.early / 60, 2)} s and it commits to ${Math.round(vals.commit * 100)}% of its passes.` }; }
export const SAY = { fall: fallSay, ropes: ropeSay, gas: gasSay, hurt: hurtSay, roll: rollSay, swords: swordSay, bots: botSay };

// --- whole sets: the rules' own and three to start from. A preset names only what it changes ---
// a card's own presets where the whole set's mean nothing to it (the bots: which side is stronger)
export const CARD_PRESETS = { bots: [
  { id: 'even', label: 'Even', vals: {} },
  { id: 'kestrel', label: 'Kestrel stronger', vals: { botsK: 2, botsC: 0 } },
  { id: 'condor', label: 'Condor stronger', vals: { botsK: 0, botsC: 2 } },
] };
export const PRESETS = [
  { id: 'built', label: 'As built', note: 'The rules\' own numbers.', vals: {} },
  { id: 'floaty', label: 'Floaty', note: 'Half the gravity, softer ropes, a bigger tank, and you may land harder.',
    vals: { g: 5, air: 10, airmax: 10, pull: 30, kick: 6, soft: 40, gas: 9, hurt: 14, hurtLegs: 24, hurtFull: 34, rollBefore: 18 } },
  { id: 'fast', label: 'Fast', note: 'Ropes that pull harder and reach further, a higher top speed, quicker hands, faster walking.',
    vals: { walk: 7, pull: 60, kick: 12, soft: 55, hard: 75, power: 2000, pullMost: 70, rope: 60, refire: 0.2, gas: 8, refill: 5 } },
  { id: 'brutal', label: 'Brutal', note: 'Heavier gravity, landings hurt sooner and longer, a small tank, a tight roll and harder bots.',
    vals: { g: 14, hurt: 9, hurtLegs: 15, hurtFull: 22, stagger: 45, rollBefore: 8, rollKeep: 0.7, gas: 4, refill: 2, botsC: 2 } },
];
// a preset put on the set `vals`: the whole set, or one card only (its numbers become the preset's, the rest stay as they were)
export function applyPreset(vals, id, card = null) {
  const p = (card && CARD_PRESETS[card] || PRESETS).find(p => p.id === id); if (!p) return { ...vals }; if (!card) return { ...p.vals };
  const out = { ...vals }; for (const k of KNOBS) if (k.card === card) { if (p.vals[k.key] != null) out[k.key] = p.vals[k.key]; else delete out[k.key]; } return out;
}
// which presets a card's numbers are exactly now (the card's slice of the set equals the preset's slice)
export function presetOf(vals, card = null) {
  const keys = KNOBS.filter(k => !card || k.card === card).map(k => k.key);
  const p = (card && CARD_PRESETS[card] || PRESETS).find(p => keys.every(key => (vals[key] ?? null) === (p.vals[key] ?? null))); return p ? p.id : null;
}

// --- My sets: saved under a name, as the panel keeps them (localStorage holds this list as JSON) ---
// a list read back from storage: only well-formed entries, each set kept inside the ranges
export function readSets(json) { let a; try { a = JSON.parse(json || '[]'); } catch { return []; } if (!Array.isArray(a)) return [];
  return a.filter(s => s && typeof s.name === 'string' && s.name.trim() && s.vals && typeof s.vals === 'object').map(s => ({ name: s.name.trim().slice(0, 40), vals: readKnobs(k => s.vals[k] == null ? null : String(s.vals[k])) })); }
// save under a name: a set of the same name is replaced, and the newest is first
export function saveSet(list, name, vals) { name = String(name || '').trim().slice(0, 40); if (!name) return list; return [{ name, vals: { ...vals } }, ...list.filter(s => s.name !== name)]; }
export const dropSet = (list, name) => list.filter(s => s.name !== name);
// the link that opens the workbench's forest with a set: base is the page's own address
export const benchLink = (base, vals) => { const q = new URLSearchParams({ situation: 'forest' }); for (const k of KNOBS) if (vals[k.key] != null) q.set(k.key, vals[k.key]); return new URL('sandbox.html#' + q.toString(), base).href; };
