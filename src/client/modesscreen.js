// The Modes screen: the one screen a single-player battle is set up on. Moved out of main.js, code unchanged: what it needs of main.js comes in once, through initModes.
import { LOADOUTS, DEFAULT_ARMS, MAPS, cleanFireRate } from '../sim/index.js';
import { SET, store, saveSettings } from './settings.js';
import { roomPlan, roomFacts, planSvg, armsCard, weaponIcon, ROOM_IDS, ARMS_IDS } from './chooser.js';
import { MODE_IDS, cleanPick, modeFacts, startPlan, sizes, modePic, teamPic, stepTeam, TEAM_MIN, TEAM_MAX, BODY_FIGHTS, bodyStays, bodiesRow, bodiesNormal, nadesRow, RATES, rateRow } from './setupscreen.js';
import { WORDS, say, tipFor } from './words.js';
import { Audio } from './audio.js';
import { esc } from './util.js';

const $ = id => document.getElementById(id);
// what main.js gives this screen (initModes): the page's state, the world now on screen (getWorld), and the few of its functions the screen calls
let state, getWorld, startBattle, chosenMap, showOnly, MAGS, magsOf, botsWord, lockMouse, renderPlayLine, renderMatch;
export function initModes(c) {
  ({ state, getWorld, startBattle, chosenMap, showOnly, MAGS, magsOf, botsWord, lockMouse, renderPlayLine, renderMatch } = c);
$('modes').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !$('modes').contains(b) || b.disabled) return;
  const row = b.closest('[data-k]'), st = b.closest('.stepper'), k = row && row.dataset.k, v = b.dataset.v, wasMap = chosenMap(); if (!st && (!row || v == null)) return; Audio.init(); Audio.click();
  // minus and plus count from the size that is shown, stored or not: the first press of either changes it by one
  if (st) { const i = +st.dataset.side; SET.teams[i] = stepTeam(SET.teams[i], +b.dataset.d); }
  else if (k === 'mode') { MSEL.mode = cleanPick({ mode: v }).mode; store.set('modesPick', MSEL); }
  else if (k === 'side') { MSEL.side = +v === 1 ? 1 : 0; store.set('modesPick', MSEL); }
  else if (k === 'diff') SET.diff = +v;
  else if (k === 'bodies') SET.bodies = bodiesVal(v);
  else if (k === 'nades') SET.nades = v === '1';
  else if (k === 'mines') SET.mines = v === '1';
  else if (k === 'mags') SET.mags = magsOf(+v, 0);
  else if (k === 'fireRate') SET.fireRate = cleanFireRate(+v);
  else if (['map', 'arms', 'lines'].includes(k)) { SET[k] = v; if (k === 'map' && MSEL.mode === 'hull' && v !== 'hull') { MSEL.mode = 'tdm'; store.set('modesPick', MSEL); } }
  saveSettings(); renderMatch(); renderModes();
  // the room behind the menu follows the card
  if (chosenMap() !== wasMap) { startBattle(0, { attract: true }); state.mode = 'modes'; } });
// Start: the battle the picked card is, in the picked room with the picked arms
$('modesStart').addEventListener('click', () => { Audio.init(); Audio.click(); const p = startPlan(MSEL, SET.bodies, SET.nades, SET.mines); startBattle(p.battle, p.opts); lockMouse(); });
}

/* ================= Modes: the one screen a single-player battle is set up on (setupscreen.js, chooser.js) =================
   A card a mode and a card a room, each a picture drawn from code, then the two sides as figures, your side, the arms and the bots. Something is always picked, so Start is always live.
   The room, the arms, the bots, the ropes and the team sizes are stored settings (SET.map, arms, diff, lines, teams), which a multiplayer lobby's room reads too; the mode and the side are this screen's own (`modesPick`).
   What is picked here is also what the title's Play starts (startPlan), and what the first flight hands over into */
export const MSEL = cleanPick(store.get('modesPick', null));
const modePlans = {};
export const modePlan = (m, battle) => modePlans[`${m}:${battle}`] || (modePlans[`${m}:${battle}`] = roomPlan(m, getWorld() ? getWorld().map : null, battle));
// Bodies stay, on Modes and the multiplayer lobby's new room: Normal (stored as null) and the seconds, as buttons; a button's value back to what is stored
export const bodiesSeg = (cur, mode) => { const row = bodyStays(mode); return row.map(v => `<button data-v="${v ?? ''}" aria-pressed="${(v ?? null) === (row.includes(cur) ? cur : null)}">${esc(WORDS.modes.bodiesOpts({ s: v, normal: bodiesNormal(mode) }))}</button>`).join(''); };
export const bodiesVal = v => v === '' ? null : BODY_FIGHTS.some(m => bodyStays(m).includes(+v)) ? +v : null;
// Grenades, on the same two screens: Off and On, stored as false and true
// Magazines, on the same two screens: how many each gun starts with, the one in it too (2 to 4), or Endless, stored as 0
export const magsSeg = cur => MAGS.map(v => `<button data-v="${v}" aria-pressed="${v === magsOf(cur)}">${esc(WORDS.modes.magsOpts({ n: v }))}</button>`).join('');
// Fire rate, on the same two screens: how fast every gun in the battle fires, times Normal
export const rateSeg = cur => RATES.map(v => `<button data-v="${v}" aria-pressed="${v === cleanFireRate(cur)}">${esc(WORDS.modes.rates[v])}</button>`).join('');
export const nadesSeg = cur => [false, true].map(v => `<button data-v="${v ? 1 : ''}" aria-pressed="${v === (cur === true)}">${esc(WORDS.modes.nadesOpts({ on: v }))}</button>`).join('');
// Mines, the same: Off and On, stored as false and true, on the cards that have Grenades
export const minesSeg = cur => [false, true].map(v => `<button data-v="${v ? 1 : ''}" aria-pressed="${v === (cur === true)}">${esc(WORDS.modes.minesOpts({ on: v }))}</button>`).join('');
function renderModes() {
  const U = WORDS.modes, S = WORDS.set, root = $('modes'), F = modeFacts(MSEL.mode), def = F.def, army = MSEL.mode === 'army', N = sizes(MSEL.mode, SET.teams);
  const map = F.room || (F.rooms && !F.rooms.includes(chosenMap()) ? 'sphere' : chosenMap()), arms = F.arms || (Object.hasOwn(LOADOUTS, SET.arms) ? SET.arms : DEFAULT_ARMS);
  // a redraw takes the lit button away: it is found again by its row and its value (a stepper's by its side and its way)
  const lit = root.contains(document.activeElement) ? document.activeElement : null, litRow = lit && lit.closest('[data-k]'), litStep = lit && lit.closest('.stepper');
  const litSel = litStep ? `.stepper[data-side="${litStep.dataset.side}"] [data-d="${lit.dataset.d}"]` : litRow && lit.dataset.v != null ? `[data-k="${litRow.dataset.k}"] [data-v="${lit.dataset.v}"]` : null;
  renderPlayLine();
  $('modeCards').innerHTML = MODE_IDS.map(k => { const f = modeFacts(k);
    return `<button class="card mode${k === 'survival' ? ' horde' : ''}" role="radio" data-v="${k}" aria-checked="${k === MSEL.mode}">${modePic(k)}<span class="cap"><b>${esc(U.names[k] || f.def.name)}</b><i>${esc(U.cards[k]({ ...sizes(k, SET.teams), scoreTo: f.def.scoreTo, waves: f.def.waves }))}</i></span></button>`; }).join('');
  // what Start starts: who against whom and how it is won, then the story and the tip the briefing had
  $('modesLine').textContent = U.line[MSEL.mode]({ ...N, foes: army ? def.enemies.map(e => e.name).join(' and ') : '', scoreTo: def.scoreTo, waves: def.waves, bots: botsWord(), side: F.sides ? MSEL.side : 0 });
  $('modesText').textContent = def.text; $('modesTip').textContent = tipFor(F.battle, def);
  /* the two sides, yours first: a figure a soldier in your colour and theirs, the number beside them, and minus and plus where the card is sized (a team fight, the Hull).
     An army is a block of its forty and a duel its one, with nothing to press; the Drift has no size, it comes in waves, whichever side of it you are on */
  const sv = def.arena === 'survival', drift = sv && MSEL.side === 1;
  const trow = (i, n) => { const who = i ? U.theirs : U.yours, wave = sv && (i === 1) !== drift, a = { who: who.toLowerCase() };
    const num = wave ? `<b class="n">${esc(U.waves({ waves: def.waves }))}</b>` : !F.sized ? `<b class="n">${n}</b>`
      : `<span class="stepper" data-side="${i}"><button data-d="-1" aria-label="${esc(U.fewer(a))}"${n <= TEAM_MIN ? ' disabled' : ''}>−</button><b>${n}</b><button data-d="1" aria-label="${esc(U.more1(a))}"${n >= TEAM_MAX ? ' disabled' : ''}>+</button></span>`;
    return `<div class="trow${F.sized ? ' sized' : ''}"><span class="who">${esc(who)}</span>${num}${wave ? '' : teamPic(n, i ? 'foe' : 'ours')}</div>`; };
  $('modesTeams').innerHTML = trow(0, N.ours) + trow(1, N.theirs);
  // the rooms, each drawn with the stars this fight puts in it; under the Hull too, or a player who never leaves that card never learns there are others
  // (the Hull is fought in its own room; picking another there makes it a team fight in that one, as the watch does)
  $('modeRooms').innerHTML = ROOM_IDS.filter(m => !F.rooms || F.rooms.includes(m)).map(m => { const p = modePlan(m, F.battle);
    return `<button class="card room" role="radio" data-v="${m}" aria-checked="${m === map}">${planSvg(p)}<span class="cap"><b>${esc(MAPS[m])}</b><em>${esc(U.size(roomFacts(p)))}</em></span></button>`; }).join('');
  $('modesRoomNote').textContent = `${F.room ? `${U.roomFixed} ` : ''}${U.rooms[map] || ''}`;
  $('modesSideRow').hidden = !F.sides; $('modesSide').innerHTML = F.sides ? F.sides.map((n, i) => `<button data-v="${i}" aria-pressed="${MSEL.side === i}">${esc(n)}</button>`).join('') : '';
  const armCard = (id, cur, off) => { const c = armsCard(id); return `<button class="card arm${c.mixed ? ' mixed' : ''}" role="radio" data-v="${id}" aria-checked="${id === cur}"${off ? ' disabled' : ''}><span class="wps">${c.carries.map(weaponIcon).join('')}</span><b>${esc(c.name)}</b></button>`; };
  $('modeArms').innerHTML = ARMS_IDS.filter(id => !F.arms || id === F.arms).map(id => armCard(id, arms, false)).join(''); // (and only its arms)
  // under the arms: what the picked one carries. Mixed is nobody's to pick, the player's neither: one line says so
  // (All weapons: how one gets into your hand, in the keys as they are bound, comes first)
  { const facts = F.arms ? `${U.armsFixed} ${U.mixed}` : armsCard(arms).mixed ? U.mixed : armsCard(arms, SET.fireRate).facts.map(a => U.facts[a[0]]({ n: a[1], m: a[2] })).join(' · ');
    $('modesArmsNote').innerHTML = !F.arms && arms === 'all' ? `<span class="keys">${say(U.allNote)}</span><br>${esc(facts)}` : esc(facts); }
  const seg = (opts, cur) => Object.entries(opts).map(([v, n]) => `<button data-v="${v}" aria-pressed="${String(v) === String(cur)}">${esc(n)}</button>`).join('');
  $('modesBotsRow').hidden = F.bots === false; $('modesBots').innerHTML = seg(Object.fromEntries(S.levels.map((n, i) => [i, n])), SET.diff);
  $('modesRopes').innerHTML = seg(S.ropesOpts, Object.hasOwn(S.ropesOpts, SET.lines) ? SET.lines : 'on');
  // how long a frozen bot floats before it thaws: only the duel and the team fights have the row (setupscreen.js BODY_FIGHTS)
  $('modesBodiesRow').hidden = !bodiesRow(MSEL.mode); $('modesBodies').innerHTML = bodiesRow(MSEL.mode) ? bodiesSeg(SET.bodies, MSEL.mode) : '';
  $('modesMags').innerHTML = magsSeg(SET.mags);
  $('modesRateRow').hidden = !rateRow(arms); $('modesRate').innerHTML = rateRow(arms) ? rateSeg(SET.fireRate) : '';
  $('modesNadesRow').hidden = !nadesRow(MSEL.mode); $('modesNades').innerHTML = nadesRow(MSEL.mode) ? nadesSeg(SET.nades) : '';
  $('modesMinesRow').hidden = !nadesRow(MSEL.mode); $('modesMines').innerHTML = nadesRow(MSEL.mode) ? minesSeg(SET.mines) : '';
  // (a stepper's button that has reached its limit is off: the light goes to the one beside it)
  if (litSel) { const e = root.querySelector(litSel), o = e && e.disabled ? e.parentElement.querySelector('button:not(:disabled)') : e; if (o) o.focus({ preventScroll: true }); }
}
// opened from the title, or by a pick ({ mode, side }: the tools): Start is lit, so Enter starts what is picked
// at 'map': the title's Map choice, so the rooms are brought into view and the one picked is lit
export function openModes(pick, at) {
  if (pick) { Object.assign(MSEL, cleanPick({ ...MSEL, ...pick })); store.set('modesPick', MSEL); }
  state.mode = 'modes'; renderModes(); showOnly('modes'); $('modes').scrollTop = 0;
  const room = at === 'map' && $('modeRooms').querySelector('[aria-checked="true"]');
  if (room) { room.scrollIntoView({ block: 'center' }); room.focus({ preventScroll: true }); } else $('modesStart').focus({ preventScroll: true });
}
