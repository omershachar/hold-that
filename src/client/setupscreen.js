// Modes, the one screen a single-player battle is set up on, with no DOM in it: which cards there are, the battle each one starts, what a card leaves to choose,
// who fights whom, and each card's picture. The game has no image files: a picture is an <svg> built here. node --test loads this file (test/setupscreen.test.mjs).
import { BATTLES, MODES, ARENA_SIDES, OUR_ARMY, COMMAND_RANGE, cleanBotRespawn, BOT_RESPAWN, FIRE_RATE, cleanFireRate } from '../sim/index.js';
import { hullBattle } from './chooser.js';

// the cards, in the order they are shown: the Hull (what Play starts until something else is set up), the four fights of the rules' MODES, the Command Range, and the two armies
export const MODE_IDS = ['hull', ...Object.keys(MODES), 'command', 'army'];
// the rooms the Command Range is played in, and the one it takes when the stored room is none of them (the stored room is shared with every other card)
export const COMMAND_ROOMS = ['steel', 'sphere'];
export const DRIFT_ROOMS = ['steel', 'sphere', 'deep', 'hull']; // Dead Orbit's: its fort and its vents are made for these
export const commandRoom = m => COMMAND_ROOMS.includes(m) ? m : 'sphere';
// the battle the army card starts: the standard one, forty against forty. The rules' other two (BATTLES[1], BATTLES[2]) have no card
export const ARMY_BATTLE = 0;
// what is picked: { mode, side }. Anything stored that is no card of today's becomes the Hull, Kestrel's side; a pick stored when the army card was the drills is the army card
export const cleanPick = p => { const m = p && p.mode === 'drill' ? 'army' : p && p.mode; return { mode: MODE_IDS.includes(m) ? m : 'hull', side: p && p.side === 1 ? 1 : 0 }; };

/* ---- the size of a side ---- */
// the fights whose sides the player sizes (the Hull is the team fight on its own room), what a side is until a size is chosen, and the least and the most
export const TEAM_FIGHTS = ['tdm', 'ctf', 'comet'], TEAM_DEFAULT = 4, TEAM_MIN = 1, TEAM_MAX = 16;
// a stored size as a side's size: nothing stored is the default, and a size from the multiplayer lobby's room (up to forty) is brought inside the limits
export const teamSize = v => Number.isInteger(v) ? Math.max(TEAM_MIN, Math.min(TEAM_MAX, v)) : TEAM_DEFAULT;
// minus and plus: one soldier fewer or more from what is shown, whether or not a size was ever stored, and never past the limits
export const stepTeam = (cur, d) => Math.max(TEAM_MIN, Math.min(TEAM_MAX, teamSize(cur) + (d > 0 ? 1 : -1)));
// the sizes a world is asked for, by side ([Kestrel's, the other's]), from the stored [yours, theirs] and the side you are on: a team fight only, any other battle keeps the rules' own
export function fightTeams(battle, side, teams = [null, null]) { if (!TEAM_FIGHTS.includes(battle)) return undefined; const y = teamSize(teams[0]), t = teamSize(teams[1]); return side === 1 ? [t, y] : [y, t]; }

/* what a card is in the rules: { battle: what createWorld is asked for, def: its entry in the rules' tables, sides: the two names where the side is yours to pick,
   room / arms: fixed by the card (the Hull's) or null when the player picks, sized: the player sizes its sides, team: a side's size where they do not, foes: how many armies are against you } */
export function modeFacts(mode) {
  if (mode === 'army') { const d = BATTLES[ARMY_BATTLE]; return { battle: ARMY_BATTLE, def: d, sides: null, room: null, arms: null, sized: false, team: 40, foes: d.enemies.length }; }
  // the Command Range: our army against still targets, in one of its own rooms; bots: false, it has no bots to set (the targets never fight)
  if (mode === 'command') return { battle: 'command', def: COMMAND_RANGE, sides: null, room: null, rooms: COMMAND_ROOMS, arms: null, sized: false, team: 40, theirs: COMMAND_RANGE.targets, foes: 1, bots: false };
  if (mode === 'hull') { const b = hullBattle(), d = MODES[b.battle]; return { battle: b.battle, def: d, sides: null, room: b.opts.map, arms: b.opts.arms, sized: true, team: TEAM_DEFAULT, foes: 1 }; }
  const d = MODES[mode], sized = TEAM_FIGHTS.includes(mode); return { battle: mode, def: d, sides: ARENA_SIDES[mode] || [OUR_ARMY.short, 'Condor'], room: null, ...(mode === 'survival' ? { rooms: DRIFT_ROOMS } : {}), arms: null, sized, team: sized ? TEAM_DEFAULT : d.team, foes: 1 };
}
/* ---- how long a frozen bot's body stays in the room ---- */
// the cards that show the row (the fights that respawn in a weightless room; the Hull keeps the rules' own), and each card's choices in seconds, shortest first: null is Normal,
// the rules' own (bodiesNormal, shown as its seconds). A duel's bot is back in 3 s, so its longer stays come after; a team fight keeps its bodies 20 s, and its longer stays come after too
export const BODY_FIGHTS = ['duel', 'tdm', 'ctf', 'comet'], BODY_STAYS = { duel: [null, 10, 20], team: [null, 60, 120] };
export const bodiesRow = mode => BODY_FIGHTS.includes(mode);
// the row's choices on a card: the duel's or the team fights'; none on a card without the row
export const bodyStays = mode => !bodiesRow(mode) ? [] : mode === 'duel' ? BODY_STAYS.duel : BODY_STAYS.team;
// what Normal is in the rules: a duel's one bot comes back after the mode's respawn, a team fight's after BOT_RESPAWN.out
export const bodiesNormal = mode => mode === 'duel' ? MODES.duel.respawn : BOT_RESPAWN.out;
// the stored choice as createWorld's botRespawn: seconds on a card with the row, undefined anywhere else (Normal, a card without it, anything stored that is no choice of the row's)
export const botRespawnOf = (mode, v) => v != null && bodyStays(mode).includes(v) && cleanBotRespawn(v) != null ? v : undefined;
/* ---- how fast the guns fire ---- */
// every battle has the row but one of blades alone, which has no gun to fire. The stored choice as createWorld's fireRate: undefined at Normal and for anything stored that is no rate of the rules'
export const RATES = FIRE_RATE.rates;
export const rateRow = arms => arms !== 'blades';
export const fireRateOf = v => cleanFireRate(v) !== 1 ? v : undefined;
/* ---- grenades for everyone ---- */
// the same cards as Bodies stay: Off (stored false) or On, which asks createWorld for `grenades: true`; anywhere else, and Off, it asks for nothing
export const nadesRow = bodiesRow;
export const grenadesOpt = (mode, v) => nadesRow(mode) && v === true ? true : undefined;
// mines, on the same cards and in the same way: On asks createWorld for `mines: true`
export const minesOpt = (mode, v) => nadesRow(mode) && v === true ? true : undefined;
// what Start and the title's Play ask startBattle for: the armies by their number, a fight by its key and your side, the Hull as the team fight on its room with its arms; bodies: the stored Bodies stay; nades: the stored Grenades; mines: the stored Mines
export function startPlan(pick, bodies = null, nades = false, mines = false) {
  const f = modeFacts(pick.mode), br = botRespawnOf(pick.mode, bodies), gr = grenadesOpt(pick.mode, nades), mn = minesOpt(pick.mode, mines);
  if (pick.mode === 'army' || pick.mode === 'command') return { battle: f.battle, opts: {} };
  if (pick.mode === 'hull') return { battle: f.battle, opts: { side: 0, ...hullBattle().opts } };
  return { battle: f.battle, opts: { side: f.sides ? pick.side : 0, ...(br !== undefined ? { botRespawn: br } : {}), ...(gr ? { grenades: true } : {}), ...(mn ? { mines: true } : {}) } };
}
// how many are on each side, yours first: the stored sizes where the card is sized (teams: [yours, theirs], null where none was chosen), else the card's own
export function sizes(mode, teams = [null, null]) { const f = modeFacts(mode); return f.sized ? { ours: teamSize(teams[0]), theirs: teamSize(teams[1]) } : { ours: f.team, theirs: f.theirs ?? f.team * f.foes }; }

// the title's Sword duel: one against one in the dojo, blades only, one bot; the bot level is the player's own (no diff here)
export const swordDuel = () => ({ battle: 'duel', opts: { side: 0, map: 'dojo', team: 1, arms: 'blades' } });

/* ---- the pictures: one small scene a card, 120 by 60, in the game's colours (style.css gives the classes their colours) ---- */
// a suit in the air: a head, a body, two arms, two legs
const suit = (x, y, cls, rot = 0, s = 1, flip = 1) => `<g class="${cls}" transform="translate(${x} ${y}) rotate(${rot}) scale(${s * flip} ${s})"><circle cy="-7" r="3"/><path d="M0-4v8M0-2l-5 3M0-2l5-3M0 4l-3 7M0 4l4 6"/></g>`;
const star = (x, y, r) => `<path class="st" d="M${x - r} ${y}L${x} ${y - r}L${x + r} ${y}L${x} ${y + r}Z"/>`;
const gates = '<rect class="ours" x="1" y="21" width="3" height="18"/><rect class="foe" x="116" y="21" width="3" height="18"/>';
const block = (x0, cls) => { let s = ''; for (let c = 0; c < 4; c++) for (let r = 0; r < 5; r++) s += `<circle class="${cls}" cx="${x0 + c * 7}" cy="${12 + r * 9}" r="2.4"/>`; return s; };
const SQUAD = [[12, 16], [28, 30], [12, 44], [36, 50], [40, 12], [48, 32]];
const PICS = {
  // two armies in their ranks, a gate behind each
  army: () => gates + block(12, 'ours') + block(87, 'foe') + star(52, 18, 4) + star(66, 34, 6) + star(54, 48, 3.5),
  // two suits facing, a blade out
  duel: () => star(60, 50, 4) + suit(36, 32, 'ours', 20, 2) + suit(84, 30, 'foe', -20, 2, -1) + '<path class="blade" d="M47 25L66 13"/>',
  // two squads of six
  tdm: () => star(60, 30, 6) + '<path class="shot" d="M50 31L72 29M44 13L74 16M40 49L76 46"/>' + SQUAD.map(([x, y]) => suit(x, y, 'ours', 15, 0.85) + suit(120 - x, y, 'foe', -15, 0.85, -1)).join(''),
  // their flag in the mouth of their gate, and one of ours on the way to it
  ctf: () => '<rect class="ours" x="1" y="21" width="3" height="18"/><rect class="box" x="90" y="8" width="24" height="44"/><path class="pole" d="M102 14V46"/><path class="flag" d="M102 14L88 20L102 26Z"/><path class="trail" d="M12 30H34M18 38H32M20 22H30"/>' + suit(58, 31, 'ours', 75, 1.9),
  // three of their rings, the comet on its way through one with its tail behind it, one of ours who threw it, and the firefly above
  comet: () => '<ellipse class="ring" cx="98" cy="14" rx="4" ry="9"/><ellipse class="ring" cx="104" cy="32" rx="4" ry="9"/><ellipse class="ring" cx="98" cy="50" rx="4" ry="9"/>'
    + '<path class="trail" d="M46 36L84 33M50 31L80 30M52 40L80 36"/><circle class="comet" cx="89" cy="32" r="3.6"/><circle class="fly" cx="62" cy="10" r="1.8"/>' + suit(34, 36, 'ours', 70, 1.8) + suit(70, 52, 'foe', -30, 0.9, -1),
  // they come out of the vents; the survivors hold a star in the middle
  survival: () => '<rect class="wallp" x="0" y="0" width="120" height="5"/><rect class="vent" x="14" y="1" width="16" height="6"/><rect class="vent" x="52" y="1" width="16" height="6"/><rect class="vent" x="90" y="1" width="16" height="6"/>'
    + suit(22, 16, 'drift', 180, 1.1) + suit(60, 21, 'drift', 170, 1.1) + suit(98, 15, 'drift', 190, 1.1) + suit(40, 27, 'drift', 200, 0.9) + suit(82, 29, 'drift', 160, 0.9) + star(60, 49, 7) + suit(44, 47, 'ours', -10, 1) + suit(77, 47, 'ours', 10, 1, -1),
  // our squads on the left, and still targets on stars across the room, an order's line to one
  command: () => star(78, 16, 5) + star(98, 34, 6) + star(74, 48, 4) + '<path class="trail" d="M30 30L68 18"/>' + [[14, 18], [24, 30], [14, 42], [30, 46]].map(([x, y]) => suit(x, y, 'ours', 15, 0.85)).join('')
    + suit(78, 9, 'foe', 0, 0.8, -1) + suit(98, 26, 'foe', 0, 0.8, -1) + suit(74, 42, 'foe', 0, 0.8, -1),
  // the top of a ship from above: the hull, the bridge, the cargo, the gun, and the dark round it
  hull: () => [[8, 8], [22, 52], [40, 6], [70, 55], [98, 8], [112, 44], [104, 54], [14, 30]].map(([x, y]) => `<circle class="st" cx="${x}" cy="${y}" r="0.9"/>`).join('')
    + '<path class="ship" d="M16 30L30 18H94L106 30L94 42H30Z"/><rect class="cargo" x="34" y="24" width="9" height="5"/><rect class="cargo" x="34" y="32" width="9" height="5"/><rect class="cargo" x="80" y="27" width="9" height="6"/><rect class="bridge" x="52" y="23" width="18" height="14"/><circle class="mg" cx="61" cy="30" r="3"/><path class="mgx" d="M55 30H67M61 24V36"/>'
    + suit(30, 9, 'ours', 60, 0.8) + suit(92, 51, 'foe', -120, 0.8),
};
// a card's picture as an <svg>, or nothing for a card there is not
export const modePic = id => PICS[id] ? `<svg class="mpic ${id}" viewBox="0 0 120 60" aria-hidden="true">${PICS[id]()}</svg>` : '';
/* a side as a picture, in the cards' own drawing: one figure a soldier, eight to a row (cls: `ours`, `foe` or `drift`; theirs face the other way).
   A side too big to count by figures (an army: more than TEAM_MAX) is a block of dots in its ranks, eight to a row, as on the army's card */
const CELL = 13, ROW = 25, DOT = 7;
export function teamPic(n, cls) {
  n = Math.max(0, n | 0); const cols = Math.min(n, 8), rows = Math.ceil(n / 8); if (!n) return '';
  if (n > TEAM_MAX) { let s = ''; for (let i = 0; i < n; i++) s += `<circle class="${cls}" cx="${3.5 + (i % 8) * DOT}" cy="${3.5 + (i / 8 | 0) * DOT}" r="2.4"/>`;
    return `<svg class="tpic block" width="${cols * DOT}" height="${rows * DOT}" viewBox="0 0 ${cols * DOT} ${rows * DOT}" aria-hidden="true">${s}</svg>`; }
  let s = ''; for (let i = 0; i < n; i++) s += suit(6.5 + (i % 8) * CELL, 11.5 + (i / 8 | 0) * ROW, cls, 0, 1, cls === 'ours' ? 1 : -1);
  return `<svg class="tpic" width="${cols * CELL}" height="${rows * ROW}" viewBox="0 0 ${cols * CELL} ${rows * ROW}" aria-hidden="true">${s}</svg>`;
}
