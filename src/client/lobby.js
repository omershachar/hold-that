// The multiplayer lobby: the connection to a room server (net), the Multiplayer screen, the room's link and the way in by one (/r/ABCD). Moved out of main.js, code unchanged:
// what it needs of main.js comes in once, through initLobby, and main.js reads net and connecting from here.
import { rookieName } from './firstminute.js';
import { isArena, LOADOUTS, DEFAULT_ARMS, MODES, MAPS, DEFAULT_MAP, cleanFireRate } from '../sim/index.js';
import { SET, store, saveSettings } from './settings.js';
import { myPick, picksFor } from './arms.js';
import { bodiesRow, botRespawnOf, nadesRow, grenadesOpt, minesOpt, rateRow } from './setupscreen.js';
import { recordSnap } from './lastkill.js';
import { input } from './keys.js';
import { WORDS } from './words.js';
import { NetClient, probeServer, roomLink } from './net.js';
import { Audio } from './audio.js';
import { esc } from './util.js';
import { bodiesSeg, bodiesVal, magsSeg, nadesSeg, minesSeg, rateSeg } from './modesscreen.js';

const $ = id => document.getElementById(id);
export let net = null; // the room server connection while a multiplayer battle runs
// what main.js gives this screen (initLobby): the page's state, the world now on screen (getWorld), and the few of its functions the screen calls
let me, getWorld, state, isTouch, jn, startBattle, matchSetup, showOnly, magsOf, arenaScore, computeScore, sideNames, flashStatus, LK, lkCost, closeBattleMenus, friendsNew, toTitle, lkFront, lkReal, renderWatchList;
export function initLobby(c) {
  ({ me, getWorld, state, isTouch, jn, startBattle, matchSetup, showOnly, magsOf, arenaScore, computeScore, sideNames, flashStatus, LK, lkCost, closeBattleMenus, friendsNew, toTitle, lkFront, lkReal, renderWatchList } = c);
$('mpBtn').addEventListener('click', () => { Audio.init(); Audio.click(); openMp(); });
$('mpConnectBtn').addEventListener('click', () => { Audio.click(); connectOnce(); });
$('mpServer').addEventListener('keydown', e => { if (e.key === 'Enter') connectOnce(); });
$('mpName').addEventListener('keydown', e => { if (e.key === 'Enter') connectOnce(); });
$('mpName').addEventListener('change', () => store.set('netName', $('mpName').value.trim())); // (kept as it is typed: Back must not lose it)
$('mpBack').addEventListener('click', () => { Audio.click(); toTitle(); });
$('mp').addEventListener('click', e => { if (e.target.closest('button')) mpStatus(''); }, true); // a new try: the last refusal is old news
$('mpDisconnect').addEventListener('click', () => { Audio.click(); leaveOnline(); mpView('mpConnect'); mpStatus(''); });
for (const [id, key] of [['mpBattle', 'battle']]) $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; MP.dojo = b.dataset.v === 'dojo'; MP[key] = MP.dojo ? 'duel' : key === 'battle' && !/^\d$/.test(b.dataset.v) ? b.dataset.v : +b.dataset.v; for (const x of $(id).querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b)); renderMpBodies(); Audio.click(); });
$('mpMags').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.dataset.v == null) return; SET.mags = magsOf(+b.dataset.v, 0); saveSettings(); renderMpBodies(); Audio.click(); });
$('mpRate').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.dataset.v == null) return; SET.fireRate = cleanFireRate(+b.dataset.v); saveSettings(); renderMpBodies(); Audio.click(); });
$('mpNades').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.dataset.v == null) return; SET.nades = b.dataset.v === '1'; saveSettings(); renderMpBodies(); Audio.click(); });
$('mpMines').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.dataset.v == null) return; SET.mines = b.dataset.v === '1'; saveSettings(); renderMpBodies(); Audio.click(); });
$('mpBodies').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.dataset.v == null) return; SET.bodies = bodiesVal(b.dataset.v); saveSettings(); renderMpBodies(); Audio.click(); });
renderMpBodies();
$('mpCreate').addEventListener('click', () => { Audio.click(); if (MP.creating || !net) return; MP.creating = true; const br = botRespawnOf(MP.battle, SET.bodies); net.send({ t: 'create', battle: MP.battle, diff: SET.diff, public: true, ...matchSetup(), ...(MP.dojo ? { map: 'dojo', arms: 'blades', team: [1, 1] } : {}), ...(br !== undefined ? { botRespawn: br } : {}), ...(grenadesOpt(MP.battle, SET.nades) ? { grenades: true } : {}), ...(minesOpt(MP.battle, SET.mines) ? { mines: true } : {}) }); });
$('mpJoin').addEventListener('click', () => { Audio.click(); joinCode($('mpCode').value.trim()); });
$('mpWatch').addEventListener('click', () => { Audio.click(); watchCode($('mpCode').value.trim()); });
$('mpCode').addEventListener('keydown', e => { if (e.key === 'Enter') joinCode($('mpCode').value.trim()); });
$('mpRooms').addEventListener('click', e => { const b = e.target.closest('button[data-code]'), v = e.target.closest('button[data-watch]'); if (b) { Audio.click(); joinCode(b.dataset.code); } else if (v) { Audio.click(); watchCode(v.dataset.watch); } });
$('mpStart').addEventListener('click', () => { Audio.click(); net && net.send({ t: 'start' }); });
$('mpSwitch').addEventListener('click', () => { Audio.click(); const mine = net && net.room && net.room.players.find(p => p.id === net.id); if (mine) net.send({ t: 'side', side: 1 - mine.side }); });
$('mpArms').addEventListener('click', e => { const b = e.target.closest('#mpArms button[data-v]'); if (!b) return; Audio.click(); SET.myArms = b.dataset.v; saveSettings(); for (const x of $('mpArms').querySelectorAll('button[data-v]')) x.setAttribute('aria-pressed', String(x === b)); });
$('mpLeave').addEventListener('click', () => { Audio.click(); net && net.send({ t: 'leave' }); });
$('mpCopyLink').addEventListener('click', () => { Audio.click(); const r = net && net.room, b = $('mpCopyLink'); if (r) shareLink(r.code, () => { b.textContent = WORDS.mp.linkCopied; setTimeout(() => { b.textContent = WORDS.mp.copyLink; }, 1500); }); });
}

// The page talks to the server it was loaded from when that is a game server; the desktop app (or a
// static host) asks for an address instead. Nothing about any particular host is built in
export const MP = { info: null, here: null, battle: 'versus', listTimer: 0 };
// a share link, /r/ABCD: stage is where its way in has got to ('join', then 'watch' if the room has no seat for him; '' once in, or given up)
export const LINK = { code: (location.pathname.match(/\/r\/([A-Za-z]{4})\/?$/) || [])[1]?.toUpperCase() || '', stage: '' };
const mpView = v => { for (const id of ['mpConnect', 'mpLobby', 'mpRoom']) $(id).hidden = id !== v; };
const mpStatus = (t, bad) => { const el = $('mpStatus'); el.textContent = t || ''; el.style.color = bad ? 'var(--enemy)' : ''; };
const BATTLE_NAMES = { versus: 'Versus', 0: WORDS.end.coop({ n: 1 }), 1: WORDS.end.coop({ n: 2 }), 2: WORDS.end.coop({ n: 3 }), ...Object.fromEntries(Object.entries(MODES).map(([k, d]) => [k, d.name])) };
const battleName = b => BATTLE_NAMES[b] || String(b);
export async function openMp() {
  state.mode = 'mp'; showOnly('mp'); mpStatus('');
  $('mpName').value = store.get('netName', '') || ''; $('mpServer').value = store.get('netServer', '');
  if (net && net.ws) { if (net.room) renderRoom(net.room); else showLobby(); return; }
  mpView('mpConnect');
  MP.here = location.protocol.startsWith('http') ? await probeServer(null) : null;
  $('mpServerNote').textContent = MP.here && MP.here.multiplayer ? 'Leave empty to play on this server' : 'The address of a game server, as host:port';
  $('mpServer').placeholder = MP.here && MP.here.multiplayer ? 'this server' : 'host:8790';
}
async function mpConnect() {
  const name = $('mpName').value.trim() || 'Rookie', address = $('mpServer').value.trim();
  store.set('netName', name); store.set('netServer', address); MP.creating = false;
  mpStatus('Connecting…');
  const info = await probeServer(address || null);
  if (!info) return mpStatus(address ? 'No game server answers at that address.' : 'This page was not served by a game server: enter one’s address.', true);
  if (!info.multiplayer) return mpStatus('That server has multiplayer turned off.', true);
  net = new NetClient({ rooms: renderRooms, room: onRoom, start: onNetStart, snap: onNetSnap, end: onNetEnd, gone: onNetGone, error: m => { MP.creating = false; if (LINK.stage) return linkRefused(m); mpStatus(m, true); flashStatus(m); }, closed: onNetClosed,
    lost: () => { if (state.mode === 'mp') mpStatus(WORDS.mp.lost, true); else flashStatus(WORDS.mp.lost); }, back: () => { if (state.mode === 'mp') mpStatus(''); } });
  try { await net.connect(address || null, name); } catch (e) { net = null; return mpStatus(e.message, true); }
  MP.info = info; mpStatus(''); showLobby();
}
export function showLobby() {
  mpView('mpLobby'); renderMpBodies(); net.send({ t: 'list' }); // (its rows are stored settings, which Modes and Settings may have changed since)
  $('mpServerLine').textContent = `${MP.info ? 'Server ' + MP.info.version : ''}${net.rtt ? ` · ${Math.round(net.rtt)} ms` : ''}`;
  clearInterval(MP.listTimer); MP.listTimer = setInterval(() => { if (state.mode === 'mp' && !$('mpLobby').hidden && net) net.send({ t: 'list' }); else clearInterval(MP.listTimer); }, 3000);
}
function renderRooms(list) {
  friendsNew();
  $('mpRooms').innerHTML = '<tr><th>Room</th><th>Battle</th><th>Host</th><th class="r">Players</th><th class="r">Watching</th><th></th></tr>' + (list.length ? list.map(r =>
    `<tr><td class="rk">${esc(r.code)}</td><td>${esc(battleName(r.battle))}${r.state === 'live' ? ' · live' : ''}</td><td>${esc(r.host)}</td><td class="r">${+r.players}</td><td class="r">${+r.watchers || 0}</td><td><button data-code="${esc(r.code)}">Join</button> <button data-watch="${esc(r.code)}">Watch</button></td></tr>`).join('')
    : '<tr><td colspan="6" class="small-note">No open rooms. Create one.</td></tr>');
}
let jnRoom = null; // the room whose joining was noted (journey.js)
function onRoom(r) {
  MP.creating = false; if (LINK.stage) { LINK.stage = ''; mpStatus(''); } friendsNew();
  if (!r) { if (state.mode === 'mp') showLobby(); return; }
  if (r.code !== jnRoom) { jnRoom = r.code; jn.room(r.players.length); }
  if (state.mode === 'mp') renderRoom(r);
  else if (state.watching && !$('watchlist').hidden) renderWatchList();
}
function renderRoom(r) {
  // the room's buttons appear where the lobby's were: a second tap on Create must not walk straight back out
  if ($('mpRoom').hidden && !input.pad) { for (const id of ['mpLeave', 'mpStart']) { $(id).disabled = true; setTimeout(() => { $(id).disabled = false; }, 600); } }
  mpView('mpRoom'); const meId = net.id, mine = r.players.find(p => p.id === meId), host = r.host === meId, versus = r.config.battle === 'versus' || isArena(r.config.battle);
  $('mpRoomCode').textContent = r.code; $('mpRoomMode').textContent = `${battleName(r.config.battle)} · ${MAPS[r.config.map] || MAPS[DEFAULT_MAP]} · ${(LOADOUTS[r.config.arms] || LOADOUTS[DEFAULT_ARMS]).name}${r.config.lines === false ? ` · ${WORDS.mp.noRopes}` : r.config.lines === 'endless' ? ` · ${WORDS.mp.endlessRopes}` : ''}${WORDS.modes.rates[r.config.fireRate] && r.config.fireRate !== 1 && r.config.arms !== 'blades' ? ` · ${WORDS.mp.fireRate({ name: WORDS.modes.rates[r.config.fireRate].toLowerCase() })}` : ''}${r.config.swing === true ? ` · ${WORDS.mp.swingOn}` : ''}`;
  $('mpRoomNote').textContent = (r.state === 'live' ? 'Battle in progress: joining puts you into it.' : host ? 'You host this room. Start when everyone is in. Others join with the code.' : mine ? 'Waiting for the host to start.' : 'You are watching. Waiting for the host to start.') + (r.watchers ? ` ${+r.watchers} watching.` : '');
  const sides = versus ? [0, 1] : [0];
  const names = sideNames(r.config.battle);
  $('mpSides').innerHTML = sides.map(side => `<div class="stat"><div class="k">${esc(names[side])}</div><ul class="side-list">${r.players.filter(p => p.side === side).map(p => `<li class="${p.connected ? '' : 'away'}">${esc(p.name)}${p.id === meId ? ' (you)' : ''}${p.id === r.host ? '<span class="host">host</span>' : ''}</li>`).join('') || '<li class="away">nobody yet</li>'}</ul></div>`).join('');
  { const picks = mine ? picksFor(r.config.arms) : null, row = $('mpArms'); row.hidden = !picks; if (picks) row.innerHTML = `<label>${WORDS.set.myArms}</label><div class="seg wrap" data-k="myArms">${picks.map(([v, n]) => `<button data-v="${v}" aria-pressed="${v === myPick(SET)}">${esc(n)}</button>`).join('')}</div>`; }
  $('mpStart').hidden = !host || r.state !== 'lobby'; $('mpSwitch').hidden = !versus || r.state !== 'lobby' || !mine;
}
function onNetStart(m) { lkFront(); LINK.stage = '';
  clearInterval(MP.listTimer);
  if (net.world && net.world.flags) net.world.flags.forEach(f => { f.carrier = null; }); // carriers come with the first snapshot
  const resumed = net.resumed; net.resumed = false; // a battle taken back after a drop is no new match for the journey log
  startBattle(m.config.battle, { online: { world: net.world, pilot: m.watch ? -1 : m.pilot, watch: !!m.watch, resumed } });
}
// a snapshot from the room, as it arrived: into the rolling record of the battle's last seconds (lastkill.js)
function onNetSnap(m) { if (LK.rec.on) { const t0 = performance.now(); recordSnap(LK.rec, m); lkCost(t0); } }
function onNetEnd(m) { lkFront();
  // the mirror never counted our shots: the server's totals replace them for the end screen
  lkReal(() => { if (m.stats && me()) { me().stats = m.stats; if (state.result) state.score = (getWorld().arena ? arenaScore : computeScore)(state.result.result, state.result.how); } });
}
// the room you were watching closed. On the end screen it is no news
function onNetGone(msg) { lkFront();
  if (state.mode === 'end' || state.mode === 'outro' || state.mode === 'replay') return;
  closeBattleMenus(); if (state.watching || (state.online && state.mode !== 'mp')) backToLobby(); else if (state.mode === 'mp') showLobby(); // a seat taken by the same player joining from somewhere else ends this battle here
  mpStatus(msg, true);
}
function onNetClosed() { lkFront();
  // a connection already let go of (Disconnect, perhaps a new one since) closes late and has nothing to say
  if (!net || net.ws) return;
  const was = state.online; net = null; connecting = null;
  if (was && state.mode !== 'end' && state.mode !== 'outro' && state.mode !== 'replay') { closeBattleMenus(); toTitle(); try { document.exitPointerLock && document.exitPointerLock(); } catch (e) { } $('titleNote').textContent = WORDS.mp.lostEnd; $('titleNote').hidden = false; }
  else if (state.mode === 'mp') { mpView('mpConnect'); mpStatus('Disconnected from the server.', true); }
}
// one attempt at a time: a double click must not leave a second socket open, holding a client slot
export let connecting = null; export const connectOnce = () => connecting ||= mpConnect().finally(() => { connecting = null; });
export function leaveOnline() { const n = net; net = null; state.online = false; if (n) n.close(); }
export function backToLobby() { if (state.watching && net) net.send({ t: 'leave' }); state.online = false; startBattle(0, { attract: true }); state.mode = 'mp'; if (net && net.ws) { net.world = null; net.room = null; showOnly('mp'); showLobby(); } else openMp(); for (const id of ['hud', 'frozenbanner', 'wavebanner', 'touch']) $(id).hidden = true; }
// the new room's Bodies stay: only when the battle picked is a duel or a team fight, and the same stored choice Modes writes
export function renderMpBodies() { $('mpMags').innerHTML = magsSeg(SET.mags); const guns = !MP.dojo && rateRow(SET.arms); $('mpRateRow').hidden = !guns; $('mpRate').innerHTML = guns ? rateSeg(SET.fireRate) : ''; const on = bodiesRow(MP.battle); $('mpBodiesRow').hidden = !on; $('mpBodies').innerHTML = on ? bodiesSeg(SET.bodies, MP.battle) : ''; $('mpNadesRow').hidden = !nadesRow(MP.battle); $('mpNades').innerHTML = nadesRow(MP.battle) ? nadesSeg(SET.nades) : ''; $('mpMinesRow').hidden = !nadesRow(MP.battle); $('mpMines').innerHTML = nadesRow(MP.battle) ? minesSeg(SET.mines) : ''; }
export const joinCode = code => { if (/^[a-z]{4}$/i.test(code)) { mpStatus(''); net && net.send({ t: 'join', code: code.toUpperCase() }); } else mpStatus('A room code is four letters.', true); };
export const watchCode = code => { if (/^[a-z]{4}$/i.test(code)) { mpStatus(''); net && net.send({ t: 'watch', code: code.toUpperCase() }); } else mpStatus('A room code is four letters.', true); };
// the room's link, copied (a phone offers its share sheet instead); done() once it has gone out
export async function shareLink(code, done) {
  const url = roomLink(net && net.address, code);
  if (isTouch && navigator.share) { try { await navigator.share({ title: WORDS.title.name, text: WORDS.mp.share, url }); done && done(); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); done && done(); } catch { mpStatus(url); } // no clipboard here: the link is shown to copy by hand
}
// a link's room said no: a seat it has none of is tried as a watcher; anything else ends on the title with the reason
function linkRefused(msg) {
  if (LINK.stage === 'join' && /full|Nobody left/.test(msg) && net) { LINK.stage = 'watch'; net.send({ t: 'watch', code: LINK.code }); return; }
  LINK.stage = ''; try { history.replaceState(null, '', '/'); } catch { } leaveOnline(); toTitle(); $('titleNote').textContent = /No room|over/.test(msg) ? WORDS.mp.roomGone : msg; $('titleNote').hidden = false;
}
// /r/ABCD: into that room, with a name made up if none is saved, and no menu in between
export async function enterByLink() {
  await openMp(); if (!$('mpName').value.trim()) $('mpName').value = rookieName(Math.random);
  LINK.stage = 'join'; mpStatus(WORDS.mp.joining({ code: LINK.code })); await connectOnce();
  if (!net) { LINK.stage = ''; return; } mpStatus(WORDS.mp.joining({ code: LINK.code })); net.send({ t: 'join', code: LINK.code });
}
