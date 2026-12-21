// The giants' screen (the title's Giants): which room with gravity, which fight, how mad the giants are and how good the bots, and what
// a battle of those is built with. Single player only: no room server holds these maps. No DOM and no renderer here (test/field.test.mjs);
// main.js draws the screen, writes the giants' fury into GIANT.fury and starts the battle with the bots' level as its own difficulty.
import { GRAVITY_ARMS, FOREST, WILDS, DEEPWOOD } from '../sim/index.js';

// the rooms, in the order the screen shows them, and how many giants each holds (the rules' own counts)
export const FIELD_MAPS = ['forest', 'wilds', 'deepwood'];
export const fieldGiants = map => map === 'wilds' ? WILDS.giants : map === 'deepwood' ? DEEPWOOD.giants : FOREST.giants;
// the fights: the arena mode each is, and the size of a side (the hunt's other side is the giants, nobody)
export const FIELD_MODES = { hunt: { team: 4 }, duel: { team: 1 }, tdm: { team: 4 } };
// the giants' fury (GIANT.fury, the tuning panel's slider): calm, hungry (the game's), nightmare. The bots' level: easier, the same, harder
export const FURY = [0, 1, 2], LEVELS = [0, 1, 2];
// giants: false is the fury row's fourth choice, No giants: a duel or a team fight in an empty room (createWorld's giants: false). The
// fury is kept beside it, so picking a fury again brings back the one that was picked. A hunt is the giants: it always has them
export const FIELD_DEFAULT = { map: 'forest', mode: 'hunt', fury: 1, giants: true, bots: 1 };
// whether a pick's battle has giants: every hunt does, whatever was picked
export const fieldHasGiants = p => p.mode === 'hunt' || p.giants !== false;

// the bots' one level (Settings → Play, SET.diff) with the Giants screen's old own level read into it: a level picked there that is not the default wins
export const mergeBots = (diff, pick) => pick && typeof pick === 'object' && LEVELS.includes(pick.bots) && pick.bots !== FIELD_DEFAULT.bots ? pick.bots : diff;
// a pick as saved (or anything else): every field one the screen offers, else its default
export function fieldPick(p) {
  const o = p && typeof p === 'object' ? p : {}, one = (v, list, d) => list.includes(v) ? v : d;
  return { map: one(o.map, FIELD_MAPS, FIELD_DEFAULT.map), mode: one(o.mode, Object.keys(FIELD_MODES), FIELD_DEFAULT.mode), fury: one(o.fury, FURY, FIELD_DEFAULT.fury), giants: o.giants !== false, bots: one(o.bots, LEVELS, FIELD_DEFAULT.bots) };
}
// what a pick starts: the battle (an arena mode), startBattle's options (the room, a side's size, two swords and the ropes on whatever
// the weightless menus have set, giants: false for No giants, and diff: the bots' level as this world's own difficulty, so a bot at the middle
// level, which the tuning writes as no level of its own, plays this pick's level and not the weightless game's Settings one) and the tuning
// panel's values (the fury, and one level for the bots of both sides)
export function fieldPlan(pick) {
  const p = fieldPick(pick);
  return { battle: p.mode, opts: { side: 0, map: p.map, team: FIELD_MODES[p.mode].team, arms: GRAVITY_ARMS, lines: true, diff: p.bots, ...(fieldHasGiants(p) ? {} : { giants: false }) }, tune: { fury: p.fury, botsK: p.bots, botsC: p.bots } };
}
// the key a best score is kept under: a fight in a room with gravity is not the weightless arena's fight of the same name, and a fight
// with no giants (giants false; never a hunt) is not the same fight with them
export const fieldBestKey = (mode, map, giants = true) => `${mode}:${map}${giants === false && mode !== 'hunt' ? ':nogiants' : ''}`;

/* each room's small picture, drawn from code as an SVG (96 x 56): pale lines on the screen's dark panel, a giant among the trees in orange.
   The forest is a square wood of straight trunks with boughs; the wilds, hills round a walled town; the deepwood, two huge trunks on spread roots */
const n = v => +v.toFixed(1);
const giant = (x, base, h) => `<g class="gi"><circle cx="${n(x)}" cy="${n(base - h + h * 0.12)}" r="${n(h * 0.12)}"/><path d="M${n(x)} ${n(base - h * 0.76)}V${n(base - h * 0.32)}M${n(x - h * 0.16)} ${n(base)}L${n(x)} ${n(base - h * 0.32)}L${n(x + h * 0.16)} ${n(base)}M${n(x - h * 0.2)} ${n(base - h * 0.42)}L${n(x)} ${n(base - h * 0.7)}L${n(x + h * 0.22)} ${n(base - h * 0.5)}"/></g>`;
function forestIcon() {
  let s = '<path class="gr" d="M2 50H94"/>';
  for (let i = 0; i < 6; i++) { const x = 9 + i * 15.6, top = 6 + (i * 7 % 5) * 2; s += `<path class="tr" d="M${n(x)} 50V${top}"/><path class="bo" d="M${n(x)} ${top + 14}l${i % 2 ? 6 : -6} -3"/>`; }
  return s + giant(53, 50, 22);
}
function wildsIcon() {
  let s = '<path class="gr" d="M2 44C14 36 22 38 30 42S44 50 56 44 76 34 94 40"/>';
  s += '<path class="tr" d="M34 44V30H62V44M34 30v-3h4v3m4 0v-3h4v3m4 0v-3h4v3m4 0v-3h4v3"/><path class="bo" d="M40 44v-7l4-4 4 4v7M51 44v-9l4-3 4 3v9"/>';
  for (const [x, b] of [[8, 39], [17, 37], [80, 37], [88, 39]]) s += `<path class="tr" d="M${x} ${b}V${b - 18}"/><circle class="lf" cx="${x}" cy="${b - 20}" r="4"/>`;
  return s + giant(72, 39, 18);
}
function deepIcon() {
  let s = '<path class="gr" d="M2 50H94"/>';
  for (const [x, w] of [[22, 7], [70, 9]]) s += `<path class="tr" d="M${x - w / 2} 50V2M${x + w / 2} 50V2"/><path class="bo" d="M${x - w / 2} 50q-6 0-9 0M${x + w / 2} 50q6 0 9 0M${x - w / 2} 46q-4 2-7 4M${x + w / 2} 46q4 2 7 4M${x + w / 2} 16l12 -6M${x - w / 2} 22l-10 -5"/>`;
  for (const x of [42, 50, 88]) s += `<path class="tr thin" d="M${x} 50V30"/>`;
  return s + giant(46, 50, 16);
}
const ICONS = { forest: forestIcon, wilds: wildsIcon, deepwood: deepIcon };
// giants === false (No giants picked): the room as it is drawn, but with no giant in it
export const mapIcon = (map, giants = true) => { const s = (ICONS[map] || forestIcon)(); return `<svg class="field-pic" viewBox="0 0 96 56" aria-hidden="true">${giants !== false ? s : s.replace(/<g class="gi">.*?<\/g>/g, '')}</svg>`; };
