// Tuning a room with gravity: the numbers a battle of your own can change while it runs, in plain words, in cards, with what
// each set of numbers comes to (a fall, a rope's pull, a tank). No DOM in here and nothing imported: the game's panel
// (tunepanel.js), the replay (tools/bench-replay.mjs) and node --test all use it.
//
// A knob is { key, card, label, tip, min, max, step, at, show, more }.
//   key: its name in a link and a copied line; a number of GRAV keeps GRAV's own name.
//   at 'GRAV.pull': a number of one of the sim's data tables (TABLES), written in this page's copy of the rules only;
//   at 'world.gravity': the running world's own gravity; at 'bots': every bot's level
//   (ai.level, which the rules read; at its default nothing is written and the world's difficulty decides, as before).
//   show: how the number is said: 'x' as so many times the rules' own ("1.4x as built"), 's60' ticks said as seconds,
//   '%' a share said in hundredths, 'deg' a cosine said as its angle in degrees, 'level' a bot's level said in words, 'fury' the giants' fury with its word, or a unit ('m', 'm/s', 's').
//   at 'giant.run', 'giant.hold', 'giant.count': one number the page spreads over several of the giants' (giantWrites); at 'giant.reach':
//   the running world's giants' arms (g.L), as a share of what the rules built them with.
//   more: a number rarely wanted, folded under "More" in its card. zero: the word said for 0 where 0 turns a rule off.
// A knob a set does not name is at the rules' own value.
export const TABLES = ['LINE', 'GRAV', 'TRIM', 'BOT_FOREST', 'GIANT', 'FOREST', 'WILDS', 'DEEPWOOD', 'STRIKE', 'TUCK', 'SHOT', 'TUNE'];
export const CARDS = [
  { id: 'fall', title: 'Falling and jumping', what: 'How heavy the world is, and how you move on your feet and through the air.' },
  { id: 'ropes', title: 'Ropes', what: 'How hard the two ropes pull you, how far they reach and how soon a hand fires again.' },
  { id: 'gas', title: 'Gas', what: 'The tank a rope\'s pull burns, and how fast it fills again while you stand.' },
  { id: 'hurt', title: 'Getting hurt', what: 'How fast you may hit the ground or a trunk before it hurts: drag the three marks.' },
  { id: 'roll', title: 'Rolling', what: 'Tuck just before you land and you roll: how wide that moment is, and what the roll saves.' },
  { id: 'swords', title: 'Swords', what: 'How long a sword is here, what makes a cut bite or decide, and how fast a cut must be to drop a giant.' },
  { id: 'tuck', title: 'Leg shield', what: 'Legs tucked up in front of you take what lands on them, and frozen they are a shield: how much they cover; and every hit kicks you: how hard, and how much it spins you.' },
  { id: 'giants', title: 'Giants', what: 'How mad the giants are, and the numbers that change a fight with one most. All but how many act at once; how many is from the next battle.' },
  { id: 'bots', title: 'Bots', what: 'How well each side\'s bots fight, and what a bot can do. Watch them to see a change play out.' },
];
const K = (card, key, label, min, max, step, show, at = 'GRAV.' + key, more = false) => ({ key, card, label, tip: at === 'GRAV.' + key ? `GRAV.${key}` : at, min, max, step, show, at, more });
const M = (card, key, label, min, max, step, show, at) => K(card, key, label, min, max, step, show, at, true);
export const KNOBS = [
  K('fall', 'g', 'How strong gravity is', 2, 20, 0.5, 'x', 'world.gravity'),
  K('fall', 'jump', 'How hard a full jump pushes', 5, 40, 1, 'm/s'),
  K('fall', 'walk', 'Walking speed', 1, 15, 0.5, 'm/s'),
  K('fall', 'air', 'Steering in the air', 0, 30, 1, 'x'),
  M('fall', 'airmax', 'How much steering one flight has', 0, 40, 1, 'm/s', 'TRIM.budget'),
  K('ropes', 'pull', 'How hard a rope pulls', 10, 80, 1, 'x'),
  K('ropes', 'kick', 'The kick when a rope catches', 0, 15, 0.5, 'm/s'),
  K('ropes', 'soft', 'Top speed on ropes', 25, 60, 1, 'm/s'),
  K('ropes', 'rope', 'How far a rope reaches', 15, 120, 5, 'm'),
  K('ropes', 'refire', 'Wait before a hand fires again', 0, 2, 0.05, 's'),
  M('ropes', 'miss', 'A rope that catches nothing costs the hand', 0, 3, 0.05, 's'),
  M('ropes', 'power', 'How much the pull weakens with speed', 300, 3000, 50, 'x'),
  M('ropes', 'pullMost', 'Two ropes together pull at most', 20, 100, 1, 'x'),
  M('ropes', 'hard', 'Hard speed limit', 40, 90, 1, 'm/s'),
  M('ropes', 'breakG', 'A taut rope snaps on a turn this sharp', 60, 1200, 10, 'x'),
  M('ropes', 'near', 'Closer than this, a rope only holds', 0, 15, 0.5, 'm'),
  M('ropes', 'landFrom', 'Grab on a rope brakes from this far', 0, 40, 1, 'm'),
  M('ropes', 'landSpeed', 'Holding Grab brakes you down to', 2, 12, 0.5, 'm/s'),
  K('gas', 'gas', 'Tank: seconds of pull', 1, 20, 0.5, 's'),
  K('gas', 'refill', 'How fast the tank fills while you stand', 0.5, 12, 0.5, 'x'),
  K('hurt', 'hurt', 'Staggered from', 6, 40, 0.5, 'm/s'),
  K('hurt', 'hurtLegs', 'Legs hurt from', 12, 60, 0.5, 'm/s'),
  K('hurt', 'hurtFull', 'Down from', 20, 80, 0.5, 'm/s'),
  K('hurt', 'stagger', 'A stagger lasts', 0, 90, 1, 's60'),
  K('roll', 'rollBefore', 'Tuck this early before landing still rolls', 3, 30, 1, 's60'),
  K('roll', 'rollAfter', 'Tuck this late after landing still rolls', 0, 10, 1, 's60'),
  K('roll', 'rollKeep', 'Speed along the ground a roll keeps', 0.4, 1, 0.05, '%'),
  K('roll', 'rollMost', 'Too fast to roll from', 28, 60, 1, 'm/s'),
  M('roll', 'rollLock', 'A Tuck that met nothing locks the roll for', 0, 90, 1, 's60'),
  M('roll', 'rollTicks', 'A roll lasts', 6, 40, 1, 's60'),
  M('roll', 'rollBurst', 'The burst of an air or ground roll', 0.5, 15, 0.5, 'm/s'), // not down to 0: a ground roll takes rollGround / rollBurst seconds, and at 0 it never ends
  M('roll', 'rollR', 'Body size in an air roll', 0.3, 1.05, 0.05, 'm'),
  M('roll', 'rollSmall', 'The body stays that small for', 0, 30, 1, 's60'),
  M('roll', 'rollCd', 'Wait between two bursts', 0, 6, 0.25, 's'),
  M('roll', 'rollGround', 'A ground roll goes', 1, 10, 0.5, 'm'),
  K('swords', 'sword', 'Sword length, grip to point', 2.5, 12, 0.25, 'm'),
  K('swords', 'limb', 'A cut this fast hurts instead of glancing', 2, 30, 0.5, 'm/s', 'STRIKE.limb'),
  K('swords', 'decide', 'A cut this fast puts a foe down', 15, 60, 1, 'm/s', 'STRIKE.decide'),
  K('swords', 'fly', 'Coming in this fast lets a cut put a foe down', 4, 30, 0.5, 'm/s', 'STRIKE.fly'),
  K('swords', 'reelFor', 'How long a hurt foe reels', 0, 1.5, 0.05, 's', 'STRIKE.stagger'),
  K('swords', 'giantCut', 'A cut this fast through a giant\'s neck drops it', 2, 30, 0.5, 'm/s'),
  // the two clash rules of the open decision (#108), off at 0 as the rules have them: here so the owner can switch each on and feel it in a duel
  { ...K('swords', 'clashWindow', 'Two cuts this close together clash', 0, 15, 1, 's60', 'TUNE.clashWindow'), zero: 'Off' },
  { ...K('swords', 'cutWindup', 'A cut lands this long after you swing', 0, 15, 1, 's60', 'TUNE.cutWindup'), zero: 'Off' },
  M('swords', 'tapTicks', 'A shorter guard press cuts with the left sword', 3, 30, 1, 's60'),
  // the tuck (TUCK, combat.js): knees drawn up in front of the chest. The cover is a cosine in the rules, said here as its angle: further right is narrower
  K('tuck', 'tuckCone', 'Tucked legs shield (right: less)', 0.5, 0.99, 0.01, 'deg', 'TUCK.cone'),
  // every hit kicks (SHOT, combat.js): a body is pushed along the shot and turned by where it landed
  K('tuck', 'shotKick', 'A hit kicks you', 0, 12, 0.1, 'm/s', 'SHOT.kick'),
  K('tuck', 'shotMg', 'A machine gun bullet kicks you', 0, 3, 0.05, 'm/s', 'SHOT.mg'),
  K('tuck', 'shotM24', 'An M24 hit kicks you', 0, 20, 0.5, 'm/s', 'SHOT.m24'),
  K('tuck', 'shotSpin', 'A hit off your middle spins you', 0, 2, 0.05, '%', 'SHOT.spin'),
  K('tuck', 'shotMgSpin', 'Machine gun spin', 0, 4, 0.05, '%', 'SHOT.mgSpin'),
  M('tuck', 'tuckLift', 'How far above straight ahead the legs are held', 0, 0.6, 0.02, '%', 'TUCK.lift'),
  // the giants (GIANT, giants.js): fury is the one the rules call by that name; the rest are said for a 15 m giant at the fury the game has (hungry)
  K('giants', 'fury', 'How mad they are', 0, 2, 0.1, 'fury', 'GIANT.fury'),
  K('giants', 'sight', 'How far off one sees you', 30, 300, 5, 'm', 'GIANT.sight'),
  K('giants', 'sprint', 'How fast a 15 m giant sprints', 5, 35, 0.5, 'm/s', 'giant.run'),
  K('giants', 'reach', 'How far its arms reach', 0.5, 2, 0.05, 'x', 'giant.reach'),
  K('giants', 'hold', 'In its hand this long before it eats you', 0.5, 10, 0.25, 's', 'giant.hold'),
  K('giants', 'fell', 'Wait before it tears down another tree', 2, 60, 1, 's', 'GIANT.fellCd'),
  K('giants', 'count', 'How many giants, from the next battle', 0, 3, 0.25, 'x', 'giant.count'),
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
// where a card's numbers are used. where: { own, gravity }: a battle of your own (not a room on a server, not the title's), and whether its room has gravity.
// Every card is used in a room with gravity; the tucked legs' shield is used in a weightless one too, where the guns are
export const WEIGHTLESS_CARDS = ['tuck'];
// is a battle one of your own to tune. s: the game's state { online, attract, training, practice }. Not a room on a server, not the title's, and not a lesson
// (the first flight and the full training are training that is not practice: a lesson's numbers are the rules' own, and its screen has no room for the panel)
export const ownBattle = s => !!s && !s.online && !s.attract && !(s.training && !s.practice);
export const cardOn = (id, where) => !!where && !!where.own && (!!where.gravity || WEIGHTLESS_CARDS.includes(id));
// every knob's value in force in such a battle: the set's where its card is used there, else the rules' own
export const inForce = (vals, def, where) => Object.fromEntries(KNOBS.map(k => [k.key, cardOn(k.card, where) ? vals[k.key] ?? def[k.key] : def[k.key]]));
export const KNOB_KEYS = KNOBS.map(k => k.key);
export const knob = key => KNOBS.find(k => k.key === key);
export const LEVEL_WORD = ['Easy', 'Even', 'Hard']; // the bots' skill, the same three words as Settings, Play (words.js set.levels)

// one value as text -> a number inside the knob's range, or null when it is not a number or not a knob
export function knobValue(key, text) { const k = knob(key), v = Number(text); return !k || text === '' || text == null || !Number.isFinite(v) ? null : Math.min(k.max, Math.max(k.min, +v.toFixed(3))); }
// the knobs a link names: { g: 14, pull: 55 }. get: name -> text or null (URLSearchParams.get does)
export function readKnobs(get) { const out = {}; for (const k of KNOBS) { const v = knobValue(k.key, get(k.key)); if (v !== null) out[k.key] = v; } return out; }
// the rules' own values, read off a constants module (C: GRAV, LINE, TRIM, PUSH_MAX); the bots' own level is the middle one
// (and BOT_FOREST off C.BOT_FOREST: a knob of it is the middle level's number). A bot's level is the middle one
// (and GIANT off C.GIANT: a knob spread over several of its numbers starts at the one it is said as; STRIKE off C.STRIKE, TUCK off C.TUCK, SHOT off C.SHOT, TUNE off C.TUNE, else off)
export function knobDefaults(C) { const out = {}; for (const k of KNOBS) { const [t, f] = k.at.split('.'); out[k.key] = t === 'bots' ? 1 : t === 'world' ? C.GRAV.g : t === 'BOT_FOREST' ? (C.BOT_FOREST ? C.BOT_FOREST[f][1] : null)
  : t === 'giant' ? (f === 'run' ? (C.GIANT ? C.GIANT.mad.run[1][1] : null) : f === 'hold' ? (C.GIANT ? C.GIANT.mad.hold[1] : null) : 1) : t === 'GIANT' ? (C.GIANT ? C.GIANT[f] : null) : t === 'STRIKE' ? (C.STRIKE ? C.STRIKE[f] : null) : t === 'TUCK' ? (C.TUCK ? C.TUCK[f] : null) : t === 'SHOT' ? (C.SHOT ? C.SHOT[f] : null) : t === 'TUNE' ? (C.TUNE ? C.TUNE[f] : 0) : C[t][f]; } return out; }
// the giants' own numbers the card starts from, copied before anything is written (G: GIANT; counts: how many giants each map has, { FOREST, WILDS, DEEPWOOD })
export const giantBase = (G, counts) => ({ walk: G.walk[1], hold: G.hold, sight: G.sight, reach: G.reach, arm: G.vary.arm.slice(), run: G.mad.run.map(c => c && c.slice()), madHold: G.mad.hold.slice(), counts: { ...counts } });
// one giant knob at v -> the table numbers it stands for, as [path, value]: the sprint scales every size's at hungry and nightmare (the 15 m giant's at hungry is v);
// the hold scales calm, hungry and nightmare (hungry's is v); how many scales each map's count. b: giantBase
export function giantWrites(key, v, b) {
  const r = x => +x.toFixed(3);
  if (key === 'sprint') { const k = v / b.run[1][1]; return [1, 2].flatMap(c => b.run[c].map((x, s) => [`GIANT.mad.run.${c}.${s}`, r(x * k)])); }
  if (key === 'hold') { const k = v / b.madHold[1]; return [['GIANT.hold', r(b.hold * k)], ['GIANT.mad.hold.1', r(v)], ['GIANT.mad.hold.2', r(b.madHold[2] * k)]]; }
  if (key === 'count') return Object.entries(b.counts).map(([t, n]) => [`${t}.giants`, Math.round(n * v)]);
  return [];
}
// a table's number set by its path ('GRAV.pull', or 'BOT_FOREST.cruise.1' for one level's), only where a number already is. Returns what was there, or undefined when nothing was written
// TUNE holds development switches too (TUNE.swing): of it only the numbers a knob names may be written
export function setTable(tables, path, v) { const p = String(path).split('.'); let o = TABLES.includes(p[0]) && (p[0] !== 'TUNE' || KNOBS.some(k => k.at === path)) ? tables[p[0]] : null; for (let i = 1; o && i < p.length - 1; i++) o = o[p[i]]; const f = p[p.length - 1];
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
// 'g=14 pull=55': the changed set as one line, to paste to an agent
export const knobLine = vals => KNOBS.filter(k => vals[k.key] != null).map(k => `${k.key}=${vals[k.key]}`).join(' ');
// a line like that read back, kept inside the ranges; what is not a knob or not a number is left out
export const readLine = text => readKnobs(k => { const m = String(text || '').match(new RegExp(`(?:^|[\\s&?#])${k}=([^\\s&]+)`)); return m ? m[1] : null; });
// only what differs from the rules' own: the set a link, a save and the panel keep
export const onlyChanged = (vals, def) => { const out = {}; for (const k of KNOBS) { const v = vals[k.key]; if (v != null && v !== def[k.key]) out[k.key] = v; } return out; };
// every knob's value in force: the set's, else the rules' own
export const fullSet = (vals, def) => Object.fromEntries(KNOBS.map(k => [k.key, vals[k.key] ?? def[k.key]]));

// a number as a player reads it. def: the rules' own value, for 'x'
// a cone the rules keep as a cosine, as the angle from its middle line to its edge, in degrees
export const coneDeg = cos => Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI;
const trim = (v, dp) => { const s = v.toFixed(dp); return dp ? s.replace(/\.?0+$/, '') : s; };
export function sayValue(k, v, def) {
  if (typeof k === 'string') k = knob(k); if (v == null || !k) return '';
  if (k.zero && v === 0) return k.zero;
  if (k.show === 'x') return `${trim(v / def, 2)}x as built`;
  if (k.show === 's60') return `${trim(v / 60, 2)} s`;
  if (k.show === '%') return `${Math.round(v * 100)}%`;
  if (k.show === 'deg') return `${Math.round(coneDeg(v))}°`;
  if (k.show === 'level') return LEVEL_WORD[v] || String(v);
  if (k.show === 'fury') return `${trim(v, 1)} · ${furyWord(v)}`;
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
export const FALLS = [20, 40, 60]; // (under the rules' g 14 and hurt marks: safe, staggered, legs)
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
// perch: the refill on a perch (a trunk, a bough, a roof: GRAV.perch where the rules have it). Rules without one are taken as
// filling there three times as fast as on the ground, the ratio the perch refill was built with (GRAV.perch 9 over refill 3)
export const PERCH_X = 3;
export const perchRate = (vals, perch) => perch != null && Number.isFinite(perch) ? perch : vals.refill * PERCH_X;
export function gasSay(vals, perch) { const full = vals.gas / vals.refill, p = perchRate(vals, perch), up = vals.gas / p, x = p / vals.refill;
  return { full, up, x, text: `A full tank pulls for ${trim(vals.gas, 1)} s. On the ground it is full again after ${full.toFixed(1)} s; on a perch (a trunk, a bough, a roof) about ${trim(x, 1)}x faster, ${up.toFixed(1)} s.` }; }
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
  return { k, text: `The sword is ${trim(vals.sword, 2)} m, ${k.toFixed(1)} times your height. A cut bites from ${trim(vals.limb, 1)} m/s and puts a foe down from ${trim(vals.decide, 1)} m/s, coming in at ${trim(vals.fly, 1)} m/s or more. A giant drops to a cut of ${trim(vals.giantCut, 1)} m/s through its neck.${clashSay(vals)}` }; }
// the two clash rules (#108), said only when one is on
const clashSay = v => [v.clashWindow > 0 ? ` Two cuts ${trim(v.clashWindow / 60, 2)} s apart clash.` : '', v.cutWindup > 0 ? ` A cut lands ${trim(v.cutWindup / 60, 2)} s after the swing.` : ''].join('');
export function botSay(vals, names = ['Kestrel', 'Condor']) { const lv = [vals.botsK, vals.botsC];
  return { text: `${names[0]}: ${LEVEL_WORD[lv[0]].toLowerCase()}, ${names[1]}: ${LEVEL_WORD[lv[1]].toLowerCase()}${lv[0] === lv[1] ? ', an even fight' : `, ${names[lv[0] > lv[1] ? 0 : 1]} stronger`}. At the middle level a bot's swing is off by up to ${trim(vals.early / 60, 2)} s and it commits to ${Math.round(vals.commit * 100)}% of its passes.` }; }
// the tucked legs: the cone they cover, and what a shot they stop does to the one behind them (a suited soldier holding nothing: the rules give a heavier one less)
const mgSecond = v => 40 * (1 - Math.max(0, 1 - v / 40) ** 14); // (14 bullets a second, each pushing less the nearer he is to MG.top, 40 m/s)
export function tuckSay(vals) { const deg = coneDeg(vals.tuckCone);
  return { deg, kick: vals.shotKick, mg: mgSecond(vals.shotMg), text: `Tucked legs take what lands within ${deg.toFixed(0)}° of the line they are held along. Every hit kicks you along the shot: ${trim(vals.shotKick, 2)} m/s a hit, ${trim(vals.shotM24, 2)} m/s from the M24, and a machine gun pushes ${trim(mgSecond(vals.shotMg), 0)} m/s in the first second, less after.` }; }
// the giants' fury in a word, and what each means
export const FURY_WORD = ['calm', 'hungry', 'nightmare'];
export const furyWord = v => FURY_WORD[v < 0.5 ? 0 : v < 1.5 ? 1 : 2];
export const FURY_SAY = ['Calm: they walk, swat and grab, and never sprint, eat or tear down a tree.', 'Hungry: they sprint, smell you, eat whoever they hold and tear down the trees you hide in.', 'Nightmare: faster still, quicker blows, keener noses, and they hold you a shorter while.'];
// a number of the giants' at a fury: in a straight line from calm (0) to hungry (1) to nightmare (2), as the rules read them
const atFury = (f, c0, c1, c2) => { f = Math.max(0, Math.min(2, f)); return f <= 1 ? c0 + (c1 - c0) * f : c1 + (c2 - c1) * (f - 1); };
// what the giants' card comes to for a 15 m giant. b: giantBase (the rules' own numbers)
export function giantSay(vals, b) {
  const f = vals.fury, k = vals.sprint / b.run[1][1], run = atFury(f, b.walk, vals.sprint, b.run[2][1] * k), hk = vals.hold / b.madHold[1], hold = atFury(f, b.hold * hk, vals.hold, b.madHold[2] * hk);
  const reach = 15 * (f > 0 ? (b.arm[0] + b.arm[1]) / 2 : b.reach) * vals.reach, n = Object.fromEntries(Object.entries(b.counts).map(([t, c]) => [t, Math.round(c * vals.count)]));
  return { run, hold, reach, text: `${FURY_SAY[f < 0.5 ? 0 : f < 1.5 ? 1 : 2]} A 15 m giant ${f > 0 ? 'runs' : 'walks'} 40 m in ${(40 / run).toFixed(1)} s, sees you from ${trim(vals.sight, 0)} m, reaches ${reach.toFixed(0)} m and ${f > 0 ? `eats you after ${hold.toFixed(1)} s in its hand` : `puts you down after ${hold.toFixed(1)} s in its hand`}${f > 0 ? `; it tears down a tree every ${trim(vals.fell, 0)} s at most` : ''}. Next battle: ${n.FOREST} in the forest, ${n.WILDS} in the wilds, ${n.DEEPWOOD} in the deepwood.` };
}
// --- the pictures: what a slider's scale shows. No DOM: the panel draws these ---
// one line under each slider: what the number does, in plain words
export const DOES = {
  g: 'Pulls you down. Heavier: falls are faster and jumps lower.', jump: 'Your speed off the ground at a full jump.', walk: 'How fast your feet carry you on the ground.',
  air: 'How hard you can steer while flying, with no rope.', airmax: 'The steering one flight has, until you touch something again.',
  pull: 'How hard a rope reels you in.', kick: 'The jolt of speed the moment a rope catches.', soft: 'Ropes stop adding speed past this.', rope: 'How far a rope flies before it gives up.',
  refire: 'The pause before a hand can shoot again.', miss: 'The extra pause after a shot that hit nothing.', power: 'Higher keeps the pull strong at speed.', pullMost: 'The cap on two ropes pulling at once.',
  hard: 'Nobody flies faster than this.', breakG: 'Swing round a corner too sharply and the rope snaps.', near: 'This close to the anchor a rope stops pulling and only holds.',
  landFrom: 'Grab on a rope starts braking this far from the anchor.', landSpeed: 'The speed Grab brakes you to before you land.',
  gas: 'How long the ropes can pull before the tank is empty.', refill: 'How fast gas comes back while you stand on something.',
  hurt: 'Land faster than this and you stagger.', hurtLegs: 'Land faster than this and your legs are hurt.', hurtFull: 'Land faster than this and you are down.',
  stagger: 'A hard landing leaves you unable to rope, push or cut this long.',
  rollBefore: 'Tuck this soon before landing and you still roll.', rollAfter: 'Tuck this late after landing and you still roll.', rollKeep: 'The speed along the ground you keep out of a roll.',
  rollMost: 'From this speed a landing is too hard to roll out of.', rollLock: 'A Tuck that rolled nothing waits this long before the next.', rollTicks: 'How long a roll lasts.',
  rollBurst: 'The push a roll gives in the air or on the ground.', rollR: 'How small you curl in an air roll.', rollSmall: 'How long you stay curled up.', rollCd: 'The wait between two roll bursts.', rollGround: 'How far a roll carries you along the ground.',
  sword: 'From grip to point. Longer reaches further.',
  limb: 'Slower than this a blade glances off and only shoves.', decide: 'A cut this hard freezes the whole suit and goes through a guard.',
  fly: 'A cut puts a foe down only when you close on them this fast.', reelFor: 'After a cut that bites but does not decide, the foe cannot cut back this long.', giantCut: 'A slower cut through the neck does not drop a giant.',
  clashWindow: 'A cut that meets the other\'s cut made this soon before it clashes: blades part, nobody freezes.', cutWindup: 'Your cut is on its way this long before it lands, and two cuts on their way clash.', tapTicks: 'A tap of guard shorter than this cuts with the left sword.',
  tuckCone: 'The angle round the tucked legs in which a hit is theirs. Wider covers more of you.', shotKick: 'The speed one hit gives you, along the shot.', shotMg: 'Each machine gun bullet; it fires 14 a second.', shotM24: 'The speed an M24 hit gives you.',
  shotSpin: 'Higher, and a hit off your middle turns you more.', shotMgSpin: 'How hard machine gun hits off your middle spin you.', tuckLift: 'The legs sit a little above your middle: higher covers the chest, lower the belly.',
  fury: 'Calm giants wander; hungry ones hunt; nightmares hunt hard.', sight: 'Further than this a giant does not notice you.', sprint: 'A 15 m giant at a run, when hungry.',
  reach: 'How far its hands get, against how it was built.', hold: 'How long you have to cut free once a giant has you.', fell: 'The least time between two trees it tears down.', count: 'More or fewer giants in each wood, from the next battle.',
  early: 'How badly a bot times its cut.', misjudge: 'How far off a bot lets go of a rope.', commit: 'How often a bot goes through with a pass.', feint: 'How often a bot fakes a pass.',
  cruise: 'How high bots fly while they look for you.', low: 'Gas a bot keeps before it lands to fill up.',
};
// a raw unit beside an 'x' number, so "1.4x as built" also says what it is
export const UNIT = { g: 'm/s²', pull: 'm/s²', air: 'm/s²', pullMost: 'm/s²', breakG: 'm/s²' };
// where a value sits on its knob's slider, 0 to 100
export const knobPct = (k, v) => Math.max(0, Math.min(100, (v - k.min) / (k.max - k.min) * 100));
// speeds to measure a speed against: each knob's own number in force, said by name
export const SPEED_REFS = [['walk', 'walk'], ['sprint', 'giant'], ['soft', 'rope top']];
// the marks on a speed's scale: the known speeds inside its range (not itself), as { at, v, label }
export function knobMarks(k, vals) {
  if (k.show !== 'm/s' || k.card === 'hurt') return [];
  return SPEED_REFS.filter(([key]) => key !== k.key && vals[key] != null && vals[key] >= k.min && vals[key] <= k.max).map(([key, label]) => ({ at: knobPct(k, vals[key]), v: vals[key], label: `${label} ${trim(vals[key], 1)}` }));
}
// the numbered ticks of the scales that are a measure (the tank in seconds, a length in metres): a round step, a dozen at most
const NICE = [0.5, 1, 2, 5, 10, 20, 25, 50, 100];
export const TICKED = ['gas', 'rope', 'sight', 'cruise', 'sword'];
export function knobTicks(k) { if (!TICKED.includes(k.key)) return [];
  const step = NICE.find(s => (k.max - k.min) / s <= 12) || 100, out = []; for (let v = Math.ceil(k.min / step - 1e-9) * step; v <= k.max + 1e-9; v += step) out.push({ v: +v.toFixed(3), at: knobPct(k, v) }); return out; }
// the drop that lands at a speed, from rest: v² / 2g (none lands faster than the terminal speed)
export const dropFor = (v, g, terminal = 60) => v >= terminal ? Infinity : v * v / (2 * g);
// the giants' three furies as cards
export const FURY_CARDS = [{ v: 0, word: 'Calm', line: 'Walk, swat, grab' }, { v: 1, word: 'Hungry', line: 'Sprint, eat, fell trees' }, { v: 2, word: 'Nightmare', line: 'Faster, keener, crueller' }];
export const SAY = { fall: fallSay, ropes: ropeSay, gas: gasSay, hurt: hurtSay, roll: rollSay, swords: swordSay, tuck: tuckSay, giants: giantSay, bots: botSay };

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
    vals: { g: 7, air: 12, pull: 45, kick: 9, soft: 45, gas: 15, hurt: 32, hurtLegs: 46, hurtFull: 62, rollBefore: 18 } },
  { id: 'classic', label: 'Classic', note: 'The rules before 2 December: Earth\'s gravity, a 4 m/s walk, gentler ropes that reach 45 m, a 2.5 m sword.',
    vals: { g: 9.81, jump: 15, walk: 4, air: 6, pull: 40, kick: 8, soft: 45, rope: 45, refire: 0.35, power: 1200, pullMost: 50, hard: 60, gas: 10, refill: 3, hurt: 16, hurtLegs: 24, hurtFull: 32, sword: 2.5, giantCut: 12 } },
  { id: 'brutal', label: 'Brutal', note: 'Heavier gravity, landings hurt sooner and longer, a small tank, a tight roll and harder bots.',
    vals: { g: 18, hurt: 14, hurtLegs: 22, hurtFull: 32, stagger: 45, rollBefore: 8, rollKeep: 0.7, gas: 5, refill: 3, botsC: 2 } },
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
// the link that opens the sandbox's forest with a set (main.js reads it as the page loads): base is the page's own address
export const benchLink = (base, vals) => { const q = new URLSearchParams({ sandbox: 'forest' }); for (const k of KNOBS) if (vals[k.key] != null) q.set(k.key, vals[k.key]); return new URL('#' + q.toString(), base).href; };
