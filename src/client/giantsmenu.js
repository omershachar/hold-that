// The giants' game's own menu and its start, on the page: its screen, its picks, when it comes up. What a pick means, with no page in it, is giantsgame.js and field.js.
import { battleDef, GIANT } from '../sim/index.js';
import { SET, store, saveSettings } from './settings.js';
import { WORDS } from './words.js';
import { FIELD_MAPS, FIELD_MODES, FURY, LEVELS, mergeBots, fieldGiants, fieldHasGiants, mapIcon } from './field.js';
import { GIANTS_FIRST, GIANTS_KEY, GIANTS_FIGHTS, giantsPick, giantsFight, withFight, giantsHasBots, giantsPlan, giantsBestKey, menuOnDeath, migrateBests } from './giantsgame.js';
import { Audio } from './audio.js';
import { esc } from './util.js';
import { $ } from './page.js';
import { startBattle, lockMouse, state, releaseTouch, keys, showOnly, toTitle, togglePause, LT, world } from './main.js'; // (live, and only once the game runs: main.js loads after this file)

/* ================= the giants' game: a game of its own in the rooms with gravity (giantsgame.js, field.js) =================
   The title's Giants starts a fight at once, with what was last picked (the first time: the forest, alone, Nightmare). Its menu is this screen: it comes up
   by itself the first time you die in a visit, over the fight, which is paused under it; after that the pause and end screens of a giants' fight open it.
   Its choices are its own (GIANTS_KEY) and so are its bests (`giantsBest`); no screen of the weightless game leads here, and none of these leads there */
// GI: shown (the menu has been seen this visit), died (in this fight), over (the menu is up over a fight still going), pick (what the fight being
// played was started with), kept (the giants' fury before this game wrote its own: put back when the game ends)
export let giantsSel = giantsPick(store.get(GIANTS_KEY, null)); export const GI = { shown: false, died: false, over: false, pick: null, kept: null };
export function renderGiantsMenu() {
  const G = WORDS.giants, p = giantsSel, root = $('giants'), seg = (list, cur, name) => list.map(v => `<button data-v="${v}" aria-pressed="${v === cur}">${esc(name(v))}</button>`).join('');
  const has = fieldHasGiants(p), hunt = p.mode === 'hunt', fight = giantsFight(p); // (No giants is the fury row's fourth button, `data-v="none"`; a hunt is the giants, so there it is disabled)
  $('giantsMaps').innerHTML = FIELD_MAPS.map(m => `<button class="field-card" role="radio" data-map="${m}" aria-checked="${m === p.map}">${mapIcon(m, has)}<b>${esc(G.maps[m].name)}</b><span>${esc(G.maps[m].short({ n: has ? fieldGiants(m) : 0 }))}</span></button>`).join('');
  $('giantsMode').innerHTML = seg(GIANTS_FIGHTS, fight, m => G.modes[m].name);
  const def = battleDef(p.mode); $('giantsModeLine').textContent = G.modes[fight].line({ team: FIELD_MODES[p.mode].team, scoreTo: def.scoreTo, minutes: Math.round(def.timeLimit / 60), giants: has });
  $('giantsFury').innerHTML = seg(FURY, has ? p.fury : null, f => G.furies[f]) + `<button data-v="none" aria-pressed="${!has}"${hunt ? ' disabled' : ''}>${esc(G.none)}</button>`;
  $('giantsFuryLine').textContent = (has ? G.furyLines[p.fury] : G.noneShort) + (hunt ? ' ' + G.noneHunt : '');
  $('giantsBots').innerHTML = seg(LEVELS, p.bots, l => G.levels[l]); $('giantsBotsRow').hidden = !giantsHasBots(p);
  const best = store.get('giantsBest', {})[giantsBestKey(p)], b = root.querySelector('#giantsBest'); b.hidden = !best; if (best) b.textContent = G.best({ rank: best.rank, score: (+best.score).toLocaleString() });
}
// the fury picked on this screen is written straight into the giants' rules (GIANT.fury), and the bots' level goes in as the world's own difficulty (giantsPlan's diff): nothing passes through the tuning panel
function startGiants() { store.set(GIANTS_KEY, giantsSel); const plan = giantsPlan(giantsSel); if (GI.kept == null) GI.kept = GIANT.fury; GI.pick = { ...giantsSel }; GIANT.fury = plan.fury; startBattle(plan.battle, { ...plan.opts, ...(plan.opts.ambush ? { noIntro: true } : {}) }); lockMouse(); } // (an ambush has no intro card: they are on you at once)
// the giants' game is over (startBattle, for any battle that is not one of its own): the tuning gets back what it held before. Restart and Play again are the same game and keep it
export function giantsOver() { if (GI.kept == null) return; GIANT.fury = GI.kept; GI.kept = null; GI.pick = null; }
// the menu, over the giants' fight it was opened from: that fight stops under it (as under Pause). Start and Back drop it; over a fight still going
// (not one that has ended) Keep fighting, or Esc, goes back into it where it stopped
export function openGiants() {
  GI.shown = true; GI.over = state.mode === 'play' || state.mode === 'pause'; if (GI.over) { state.paused = true; releaseTouch(); keys.clear(); try { document.exitPointerLock && document.exitPointerLock(); } catch (e) { } }
  $('giantsKeep').hidden = !GI.over; state.mode = 'giants'; renderGiantsMenu(); showOnly('giants'); $('giants').scrollTop = 0; $('giantsLaunch').focus({ preventScroll: true });
}
export function closeGiants() { toTitle(); }
// Keep fighting: the menu away and the same fight on from where it stopped, as Resume does from Pause. What the menu was turned to meanwhile is kept for the next Start
export function keepFighting() { if (state.mode !== 'giants' || !GI.over) return; GI.over = false; state.mode = 'pause'; state.paused = true; togglePause(false); lockMouse(); }
// you died (eaten, crushed, put Out) in a hunt of the giants' game (Alone, Hunt the giants; never a duel or a team fight, where a down is one point
// of many): the first time in a visit, the menu comes up a moment later, once the death has been seen. The timer carries the battle it was set
// in: a restart or another fight inside that moment is a new world, and nothing opens over it
export function giantsDied() { if (LT.on) return;
  if (!state.giantsGame || !menuOnDeath(world.arena) || GI.shown || GI.died) return; GI.died = true; const was = world;
  setTimeout(() => { if (world === was && state.giantsGame && !GI.shown && state.mode === 'play') openGiants(); }, 1400);
}
const root_ = sel => $('giants').querySelector(sel);

// what listens on the page, hooked up by main.js where these lines stood: who hears a key or a press first is the order they are added in
export function wireGiants() {
  // the Giants screen's own bot level, from before there was one Bots control: read into it once (a level picked there that is not the default), then never again
  if (!store.get('botsMerged', false)) { SET.diff = mergeBots(SET.diff, store.get('fieldPick', null)); saveSettings(); store.set('botsMerged', true); }
  // bests from before this game kept its own: copied in once from the weightless arena's (giantsgame.js migrateBests), the old ones left where they are
  if (!store.get('giantsBestMoved', false)) { store.set('giantsBest', migrateBests(store.get('arenaStandings', {}), store.get('giantsBest', {}))); store.set('giantsBestMoved', true); }
  $('giantsBtn').addEventListener('click', () => { Audio.init(); Audio.click(); startGiants(); });
  // About us: the giants' game as it first was, whatever was picked since: the small forest, alone, every giant in a ring round you at Nightmare. Always under Extras (the owner, 2026-12-23), whether or not the rooms with gravity are on
  $('aboutBtn').addEventListener('click', () => { Audio.init(); Audio.click(); giantsSel = giantsPick(GIANTS_FIRST); startGiants(); });
  $('pauseGiants').addEventListener('click', () => { Audio.click(); openGiants(); }); $('endGiants').addEventListener('click', () => { Audio.click(); openGiants(); });
  $('giants').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !$('giants').contains(b)) return;
    const card = b.closest('.field-card'), row = b.parentElement && b.parentElement.id;
    if (card) giantsSel.map = card.dataset.map; else if (row === 'giantsMode') giantsSel = withFight(giantsSel, b.dataset.v); else if (row === 'giantsBots') giantsSel.bots = +b.dataset.v;
    else if (row === 'giantsFury') { if (b.dataset.v === 'none') giantsSel.giants = false; else { giantsSel.fury = +b.dataset.v; giantsSel.giants = true; } } else return;
    giantsSel = giantsPick(giantsSel); store.set(GIANTS_KEY, giantsSel); renderGiantsMenu(); Audio.click();
    const lit = card ? root_(`.field-card[data-map="${giantsSel.map}"]`) : root_(`#${row} [aria-pressed="true"]`); if (lit) lit.focus(); });
  $('giantsBack').addEventListener('click', () => { Audio.click(); closeGiants(); });
  $('giantsKeep').addEventListener('click', () => { Audio.click(); keepFighting(); });
  // Start: the fury and the bots' level picked here, then the battle is built as the workbench builds it
  $('giantsLaunch').addEventListener('click', () => { Audio.init(); Audio.click(); startGiants(); });
}
