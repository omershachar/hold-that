// The test room's page (mise run try): the list of moments to play, the phone on the glass that changes the moment while you play and holds Good and Bad (on a computer and on a phone alike; it can be put away), and the report a verdict sends.
// A verdict stops nothing and moves nobody (2026-12-26): F8 or F9 is written down under the fight, a line says so, and another moment is only ever his own press on its name.
// Only a build made with VITE_TRY=1 has this file (main.js): a released game holds none of it. What is measured and written down is trylog.js's; the moments are beside/testroom/cases.js.
// The server's end is tools/try.mjs: GET /try/state (the build, the verdicts so far, a moment an agent asks for), POST /try/report, POST /try/why (what was wrong, added to a Bad already saved).
import './tryroom.css';
import { CASES, OPENS_ON, caseById, NEW, byDay, dayOf, stampOf, untried, firstSeen } from './cases.js';
// a picture of each thing on the list, by its id (node tools/try-pics.cjs makes them)
const PICS = Object.fromEntries(Object.entries(import.meta.glob('./pics/*.webp', { eager: true, query: '?url', import: 'default' })).map(([p, u]) => [p.slice(7, -5), u]));
import { KEY } from '../../src/client/keys.js';
import { store, SET, saveSettings, resetSettings } from '../../src/client/settings.js'; import { resetKeys } from '../../src/client/keys.js'; import { askEveryone } from '../../src/client/sharepage.js';
import { frameReport, sayFrames, softwareDrawn, savedLine, keyLine, placesFrom } from './trylog.js';
export { makeFrameLog, makeRec, logCommand, logHash, recording } from './trylog.js'; // (main.js has them by this door)
import { hearing, askToHear } from '../../src/client/voice.js';
import { esc, canRecord } from '../../src/client/util.js';

const WRONG = ['Laggy', 'Sound broke', 'Did not hit', 'Looks wrong', 'Feels wrong', 'Too hard'];
const KEYS = { good: 'F8', bad: 'F9', again: 'F7', remote: 'F6', why: 'F10' };
const ROOMS = [...new Set(CASES.map(c => c.room))], BY_ROOM = ROOMS.flatMap(r => CASES.filter(c => c.room === r));

// the graphics chip's own time for a frame, where the browser tells it (EXT_disjoint_timer_query_webgl2): one query in flight at a time, read when it is ready
function gpuTimer(gl, done) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (!ext) return null; let q = null, open = false;
  return {
    begin() { if (q && !open) { if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) done(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); q = null; } else return; }
      if (!q) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); open = true; } },
    end() { if (open) { gl.endQuery(ext.TIME_ELAPSED_EXT); open = false; } },
  };
}
function gpuName(gl) { const x = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); }

// b: the debug hook. frames: the frame log. hz(): the display's rate. lockMouse(): the mouse back to the game
// waitFor(going): the moment just loaded stands still until his first press, unless he is in play already. waiting(): it still does
let secureOf = () => ''; export const secureAddress = () => secureOf(); // (this server's https address, where a page may have the microphone)
export function startTryRoom({ b, frames, hz, lockMouse, isTouch, say, waitFor, waiting }) {
  // it is the live game's settings and keys that are tried (2026-12-28, the owner): the server here answers /api/setup with the live game's (tools/try.mjs). Settings are kept by address, so what this one had kept of its own is put by once, under tryBefore, and from then on a change made here sticks
  if (!store.get('tryLive', false)) askEveryone().then(o => { if (!o || !o.setup) return; store.set('tryBefore', Object.fromEntries(['settings', 'keys', 'keysV', 'keysMine', 'everyone'].map(k => [k, store.get(k, null)])));
    store.set('everyone', o.setup); resetSettings(); SET.teaser = 0; saveSettings(); resetKeys(); store.set('tryLive', true); if (b.state.mode !== 'play') location.reload(); });
    const gl = b.renderer.getContext(), chip = gpuName(gl); frames.timer = gpuTimer(gl, ms => frames.gpu(ms));
  const S = { state: { build: '', note: '', verdicts: {} }, at: null, order: 0, asked: null, bad: null };
  // what this browser has tried, by id -> stampOf(c): a first visit marks every earlier day seen, and opening any item saves its current stamp (read fresh so two tabs do not undo each other)
  if (store.get('trySeen', null) === null) store.set('trySeen', firstSeen());
  const tried = c => { const s = store.get('trySeen', null) || {}; s[c.id] = stampOf(c); store.set('trySeen', s); };
  secureOf = () => S.state.secure || '';
  const mk = (id, cls = '') => { const e = document.createElement('div'); e.id = id; e.className = cls; e.hidden = true; e.dataset.over = '1'; document.body.appendChild(e); return e; };
  const list = mk('tryList'), strip = mk('tryRemote'), tab = mk('tryTab'), saidAt = mk('trySaid'), why = mk('tryWhy');
  saidAt.setAttribute('role', 'status');
  why.innerHTML = '<input type="text" maxlength="300" placeholder="What was wrong? Enter saves it." aria-label="What was wrong">'; const words = why.querySelector('input');
  const showKeys = () => { if (!why.hidden && b.state.mode !== 'play') closeWhy(); };
  let hush = 0; const tell = (text, { sub = '', ms = 2500, wrong = false } = {}) => { clearTimeout(hush); saidAt.innerHTML = `<b>${esc(text)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`; saidAt.dataset.wrong = wrong; saidAt.hidden = false; hush = setTimeout(() => { saidAt.hidden = true; }, ms); };
  // the phone (2026-12-27): on a computer as on a phone. It is folded until he opens it (2026-12-28, and kept in this browser): only its small button is left, with no key named on the screen. F6 or a tap on that brings the moments, and closing them leaves it folded
  let on = false, away_ = !!store.get('tryPhoneFold', true); const service = v => { on = v; strip.hidden = !v || away_; tab.hidden = !v || !away_; showKeys(); };
  const hide = yes => { away_ = yes; store.set('tryPhoneFold', yes); if (yes) raise(false); drawStrip(); service(on); };
  const away = () => b.state.mode !== 'title' && b.state.mode !== 'attract';
  // the moment being played, as long as it is the one on screen: a battle begun from a menu since is not it
  const moment = () => S.at && b.sandbox.on && b.sandbox.scene === S.at.scene.id ? S.at : null, askLock = () => { if (!navigator.userActivation || navigator.userActivation.isActive) lockMouse(); };

  /* ---- the list ---- */
  // what the watch needs before it can listen: a secure address, and the browser's yes, asked for here and never in a fight
  let may = ''; const ears = async () => { const was = may; may = await hearing(); if (may !== was && !list.hidden) drawList(); };
  const earLine = () => !canRecord() ? S.state.secure ? `<p class="try-warn">The watch cannot hear you on this address. <a href="${esc(S.state.secure)}">Open the one where it can</a></p>` : '<p class="try-warn">The watch cannot hear you on this address.</p>'
    : may === 'prompt' ? '<p class="try-note"><button type="button" data-ears>Let the watch hear you</button> Your browser asks once.</p>' : may === 'denied' ? '<p class="try-warn">Your browser blocks the microphone for this page. Allow it beside the address, then reload.</p>' : '';
  // the days he opened or shut stay so while the page is open. all: every day open, for the checks
  const unfolded = new Set(), all = store.get('tryAll', false) === true; let shutTop = false;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const whenOf = c => { const [, m, d] = dayOf(c).split('-'); return `${+d} ${MONTHS[+m - 1]}${c.time ? `, ${c.time}` : ''}`; };
  const topDay = () => { const d = byDay()[0]; return d ? d.day : ''; };
  const dayName = day => new Date(day + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  list.addEventListener('toggle', e => { const d = e.target.dataset && e.target.dataset.day; if (!d || !e.target.isConnected) return; if (d === topDay()) shutTop = !e.target.open; else if (e.target.open) unfolded.add(d); else unfolded.delete(d); }, true);
  // what is new and no staged moment: the game itself, opened at it
  function openNew(id) {
    const to = NEW.find(n => n.id === id); if (!to) return; if (S.stale) { location.replace(pageAt('list')); return; }
    tried(to);
    if (to.opens === 'talk') { if (!canRecord() && S.state.secure) { location.href = S.state.secure + '?case=play-ground'; return; } b.Audio.init(); play('play-ground'); return; }
    list.hidden = true; S.at = null; S.bad = null; service(true); drawStrip(); document.getElementById(to.opens === 'two' ? 'pairBtn' : 'sandboxBtn').click();
  }
  const noteCards = notes => `<details class="case-log"><summary><b>Upgrade log (${notes.length})</b></summary><div class="case-notes">${notes.map(e => `<article class="case-note"><div class="case-when">${esc(e.when)}</div><h3>${esc(e.title)}</h3><p><b>What changed:</b> ${esc(e.what)}</p><p><b>How it was built:</b> ${esc(e.how)}</p></article>`).join('')}</div></details>`;
  const tile = (c, v, next, isNew) => { const said = v[c.id] || '', pic = PICS[c.id]; return `<li class="${c.notes ? 'case-item' : ''}"><button type="button" ${c.opens ? `data-new="${c.id}"` : `data-case="${c.id}"`} class="${c === next ? 'next' : ''}" title="${esc(c.look)}"><span class="pic">${pic ? `<img src="${pic}" alt="" loading="lazy" width="320" height="180">` : ''}${isNew ? '<em>New</em>' : ''}${said === 'good' || said === 'bad' ? `<i data-v="${said}">${said === 'good' ? 'Good' : 'Bad'}</i>` : ''}</span><b>${esc(c.name)}</b><time>${esc(whenOf(c))}</time><span class="look">${esc(c.look)}</span></button>${c.notes ? noteCards(c.notes) : ''}</li>`; };
  function drawList() {
    const v = S.state.verdicts, done = CASES.filter(c => v[c.id]).length, next = S.asked || CASES.find(c => !v[c.id]);
    const fresh = untried(store.get('trySeen', null) || {}), freshIds = new Set(fresh.map(c => c.id)), days = byDay(), top = days[0] ? days[0].day : '';
    const newSec = fresh.length ? `<section class="try-new"><h2>New for you</h2><ol>${fresh.map(c => tile(c, v, next, true)).join('')}</ol></section>` : '';
    const daySecs = days.map(({ day, items }) => { const left = items.filter(c => !freshIds.has(c.id)); if (!left.length) return ''; const open = unfolded.has(day) || all || !!S.asked && left.includes(S.asked) || day === top && !shutTop; return `<details data-day="${day}"${open ? ' open' : ''}><summary><b>${esc(dayName(day))}</b><span class="peek">${left.filter(c => PICS[c.id]).slice(0, 9).map(c => `<img src="${PICS[c.id]}" alt="" width="57" height="32">`).join('')}</span><span>${left.length}</span></summary><ol>${left.map(c => tile(c, v, next, false)).join('')}</ol></details>`; }).join('');
    list.innerHTML = `<div class="try-in"><p class="try-ver"><b>Version ${esc(import.meta.env.VITE_TRY_VERSION || S.state.build)}</b> built ${esc(S.state.build.replace(/^.*-(\d\d)(\d\d)\d\d$/, '$1:$2'))}, the newest</p><h1>Test room</h1><p class="try-note try-say">${esc(S.state.note || 'Play a moment, then say if it is good or bad.')}</p>
      ${softwareDrawn(chip) ? `<p class="try-warn">${esc(sayFrames(null, chip))}</p>` : ''}
      ${earLine()}
      ${newSec}${daySecs}
      <div class="try-foot"><button type="button" data-free>Play the whole game</button><span>While you play: ${keyLine(KEYS).map(k => k.join(' ')).join(', ')}</span><span>${done} of ${CASES.length} checked · version ${esc(S.state.build)}</span></div></div>`;
  }
  function openList() { closeWhy(); S.bad = null; S.at = null; if (away()) b.toTitle(); if (document.pointerLockElement) document.exitPointerLock(); drawList(); list.hidden = false; ears(); service(false); b.wrist.close(); const n = list.querySelector('.try-new button.next') || list.querySelector('.try-new button') || list.querySelector('details[open] button.next') || list.querySelector('details[open] button') || list.querySelector('button'); if (n) n.focus({ preventScroll: true }); }
  function play(id) {
    const c = caseById(id); if (!c) return;
    // a newer build waits: the page takes it on the way, and opens on the moment he pressed
    if (S.stale) { location.replace(pageAt(id)); return; }
    tried(c); if (new URLSearchParams(location.search).get('case') === 'list') history.replaceState(null, '', pageAt(null)); // (the list was asked for once)
    const going = on && away() && !waiting(); closeWhy(); S.bad = null; if (S.asked === c) S.asked = null; list.hidden = true; S.at = c; S.ready = false; b.wrist.close(); service(true); drawStrip('Getting it ready…');
    // (after a picture of the line above: staging a long fight takes a moment)
    requestAnimationFrame(() => requestAnimationFrame(() => { b.sandbox.load(c.scene); waitFor(going); frames.clear(); S.at = c; S.ready = true; drawStrip(); askLock(); }));
  }
  list.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; if ('ears' in t.dataset) askToHear().then(ears); else if (t.dataset.new) openNew(t.dataset.new); else if (t.dataset.case) { b.Audio.init(); play(t.dataset.case); } else if ('free' in t.dataset) { list.hidden = true; S.at = null; S.bad = null; service(true); drawStrip(); } });
  // this page's own address, with a moment to open on or none
  const pageAt = id => { const q = new URLSearchParams(location.search); q.delete('case'); if (id) q.set('case', id); const t = q.toString(); return location.pathname + (t ? '?' + t : ''); };

  /* ---- the phone. Low, it is a small body on the glass that names the moment and holds Again, Good and Bad. F6 (or a tap on it) raises it: then it is the game's own phone (phone.js, the one B brings), with the
     moments on it: the wheel chooses, a click, a tap or a number takes, the right button lowers it, and the fight goes on. Back is the phone's first screen, where Test room is one app of many ---- */
  const others = () => placesFrom(BY_ROOM, S.at, S.asked), mark = c => { const v = S.state.verdicts[c.id]; return v === 'good' ? '✓' : v === 'bad' ? '✗' : ''; };
  const whyRows = (pre = '') => WRONG.map((w, i) => ({ id: pre + w, label: w, mark: S.bad.wrong.has(w) ? '✓' : '', head: i ? '' : 'What was wrong?' })).concat({ id: '/write', label: 'Write it', tone: 'dim' });
  // what is on it, top to bottom: Again, Good and Bad, what was wrong (after a Bad), the moments under their rooms, the list, Hide. It opens on the first other place (a phone: on the one being played)
  function menuOf() {
    const first = others()[0], items = [...(S.bad ? whyRows('w:') : []), ...BY_ROOM.map((c, i) => ({ id: c.id, label: c.name, mark: mark(c), now: S.at === c, head: !i || BY_ROOM[i - 1].room !== c.room ? c.room : '' })), { id: '/list', label: 'All moments', tone: 'dim', head: 'Test room' }, { id: '/hide', label: away_ ? 'Show the buttons' : 'Hide the buttons', tone: 'dim' }, { id: '<', label: 'Back', tone: 'dim' }];
    items.unshift(...(S.at ? [{ id: '/again', label: 'Again', as: 'again' }] : []), { id: '/good', label: 'Good', as: 'yes', tone: 'done' }, { id: '/bad', label: 'Bad', as: 'no', tone: 'live' });
    return { test: true, ms: 600000, back: () => b.wrist.home(), title: S.at ? S.at.name : 'The whole game', items, sel: Math.max(0, items.findIndex(i => i.id === (isTouch ? S.at && S.at.id : first && first.id))), pick: id => { if (id === '<') b.wrist.home(); else if (id[0] === '/') act(id.slice(1)); else if (id.startsWith('w:')) because(id.slice(2)); else { b.Audio.init(); play(id); } } };
  }
  const isUp = () => !!(b.wrist.menu && b.wrist.menu.test);
  let line = null;
  function drawStrip(busy) {
    const say = busy || (S.at ? S.at.look : 'Press Bad the moment something is wrong.');
    strip.innerHTML = `<i class="rc-eye"></i><div class="rc-screen"><button type="button" class="rc-fold" data-a="hide" aria-label="Fold">×</button><button type="button" class="rc-head" data-a="remote"><b>${esc(S.at ? S.at.name : 'The whole game')}</b><em id="tryFps"></em></button><p>${esc(say)}</p></div>
      <div class="rc-keys"><button type="button" data-a="again"${S.at ? '' : ' disabled'}>Again<kbd>${KEYS.again}</kbd></button><button type="button" data-a="good" class="good">Good<kbd>${KEYS.good}</kbd></button><button type="button" data-a="bad" class="bad">Bad<kbd>${KEYS.bad}</kbd></button></div>
      <div class="rc-foot"><button type="button" data-a="remote">Change<kbd>${KEYS.remote}</kbd></button></div>`;
    line = strip.querySelector('#tryFps');
  }
  tab.innerHTML = `<button type="button" aria-label="Show the phone"><i></i></button>`; tab.addEventListener('click', () => { if (b.state.mode === 'play') b.wrist.home(); else raise(true); }); // (one phone: the button is the game's, and the moments are an app on it)
  function raise(yes, why = false) {
    if (!yes) { if (isUp()) b.wrist.close(); return; }
    if (on && (b.state.mode === 'end' || b.state.mode === 'replay')) { openList(); return; } // (the battle is over: the list itself)
    if (on && b.state.mode === 'play') b.wrist.open(why && S.bad ? { test: true, ms: 60000, title: 'What was wrong?', items: whyRows(), sel: 0, pick: because } : menuOf());
  }
  const act = a => { if (a === 'list') openList(); else if (a === 'hide') { b.wrist.close(); hide(!away_); } else if (a === 'more') b.wrist.home(); else if (a === 'remote') raise(!isUp()); else if (a === 'again') { if (S.at) play(S.at.id); } else if (a === 'good' || a === 'bad') verdict(a); else if (a === 'why') askWhy(); };
  strip.addEventListener('click', e => { const t = e.target.closest('button'); if (t) act(t.dataset.a); });
  // (the phone is there in the test room whatever Settings say, and a short press of its own key is the game's list: the moments are F6's)
  b.wrist.menuFor = () => null;
  b.wrist.more = () => list.hidden ? [{ id: 'test', label: 'Test room', run: () => { if (on && b.state.mode === 'play') raise(true); else openList(); } }] : [];
  window.addEventListener('keydown', e => {
    const a = Object.keys(KEYS).find(k => KEYS[k] === e.key);
    // the words are typed over the fight, which goes on: the keys are the line's until Enter or Escape
    if (!why.hidden && document.activeElement === words && !a) { e.stopImmediatePropagation(); if (e.key === 'Enter') { e.preventDefault(); const t = words.value.trim(); if (t) addWhy({ words: t }); else closeWhy(); } else if (e.key === 'Escape') closeWhy(); return; }
    // (over the list the phone's key is the phone's, and while it is up every key is)
    if (!list.hidden) { if (!a && e.code !== KEY.watch && !b.wrist.menu) e.stopPropagation(); return; }
    if (!a || e.repeat || !on) return; e.preventDefault(); e.stopImmediatePropagation(); act(a);
  }, true);

  // (the mouse is given to the game a moment after it is asked for: one that arrives with the list already open goes back)
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement && !list.hidden) document.exitPointerLock(); });

  /* ---- a verdict ---- */
  // what was going on at the press: the frames, the commands from the moment's start (so a second verdict in it holds the first one's battle and what came after, and each replays by itself) and one picture
  function capture(most = 960) {
    const w = b.world, rep = frameReport(frames.list, frames.gpus, hz()), c = document.getElementById('c');
    const m = moment(), shot = { case: m ? m.id : 'free', frames: rep, rec: b.sandbox.recording(), tick: w ? w.tick : 0, mode: b.state.mode, battle: w ? { battle: w.battle, map: w.map, suits: w.soldiers.length, online: !!b.state.online } : null,
      machine: { chip, cores: navigator.hardwareConcurrency || 0, window: `${innerWidth}x${innerHeight}`, scale: devicePixelRatio, drawn: `${c.width}x${c.height}`, hz: Math.round(hz()) || 0, quality: `${b.QUALITY[b.GFX.level].name}${b.GFX.auto ? ' (Auto)' : ''}`, browser: navigator.userAgent, input: isTouch ? 'touch' : b.input.pad ? 'pad' : 'keyboard' },
      sound: b.Audio.health(), picture: null };
    return { shot, picture: new Promise(ok => requestAnimationFrame(() => { try { const k = Math.min(1, most / c.width), o = document.createElement('canvas'); o.width = Math.round(c.width * k); o.height = Math.round(c.height * k); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); ok(o.toDataURL('image/jpeg', 0.8)); } catch { ok(null); } })) };
  }
  /* what this browser keeps for this address (settings, keys, layouts), with a verdict: how he has the game set is part of what he judged, and settings are kept by address */
  const keptNow = () => { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), v = localStorage.getItem(k); if (v != null && v.length < 20000) o[k] = v; } } catch { } return o; };
  const post = (to, body) => fetch(to, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  // a note on a held replay (main.js lkHold): the picture as it stands, larger, with where in the battle it is; it is no verdict on the moment
  b.noteSend = async (words, note) => {
    const { shot, picture } = capture(1600); return (await post('/try/report', { ...shot, verdict: 'note', words, note, build: S.state.build, picture: await picture })).ok;
  };
  // written down while he plays on. Each press is a verdict of its own, whatever the one before is still waiting for
  async function verdict(v) {
    const name = S.at ? S.at.name : '', at = S.at, { shot, picture } = capture(), slow = setTimeout(() => tell('Saving…', { ms: 25000 }), 600); let got = null;
    try { const r = await post('/try/report', { ...shot, verdict: v, wrong: [], words: '', build: S.state.build, kept: keptNow(), picture: await picture }); if (r.ok) got = await r.json(); } catch { } clearTimeout(slow);
    if (!got) { tell(savedLine(v, false), { sub: S.at === at ? `Press ${KEYS[v]} again.` : name, ms: 6000, wrong: true }); return; }
    S.state = { ...S.state, verdicts: got.verdicts }; if (S.at === at && list.hidden) S.bad = v === 'bad' ? { n: got.n, wrong: new Set() } : null; drawStrip(); if (!list.hidden) drawList();
    tell(savedLine(v, true), { sub: S.bad && !isTouch ? `${KEYS.why} to say why` : '' });
  }
  // why it was bad: a word from the watch, or typed on one line, added to the verdict already saved
  function askWhy() {
    if (!S.bad || isTouch || b.state.mode !== 'play') return; if (!why.hidden) { closeWhy(); return; }
    raise(true, true);
  }
  function because(id) { if (!S.bad) return; if (id === '/write') { words.value = ''; why.hidden = false; words.focus({ preventScroll: true }); } else addWhy({ wrong: [...S.bad.wrong, id] }); }
  function closeWhy() { if (why.hidden) return; words.blur(); why.hidden = true; }
  async function addWhy(more) {
    const bad = S.bad; if (!bad) return; let ok = false; try { ok = (await post('/try/why', { n: bad.n, ...more })).ok; } catch { }
    if (!ok) { tell('Not added.', { sub: 'The test room did not answer. Try again.', ms: 6000, wrong: true }); return; } // (what was typed stays in its line)
    if (more.words) closeWhy(); for (const w of more.wrong || []) bad.wrong.add(w); drawStrip(); tell('Added.');
  }

  /* ---- the server: a newer build, or a moment an agent asks for ---- */
  async function poll() {
    let s = null; try { const r = await fetch('/try/state', { cache: 'no-store' }); if (r.ok) s = await r.json(); } catch { } if (!s) return;
    const first = !S.state.build, mine = first ? s.build : S.state.build; S.stale = s.build !== mine; S.state = { ...s, build: mine };
    if (S.stale && !list.hidden && !b.wrist.busy) { location.replace(pageAt('list')); return; } // (never in the middle of a battle, and back at the list: a link's moment is not opened twice by itself)
    if (first) { S.order = s.order ? s.order.n : 0; const want = new URLSearchParams(location.search).get('case') || OPENS_ON; if (CASES.some(c => c.id === want)) play(want); else openList(); } /* (?case=<id>: a link straight into one moment; list: the list) */ 
    // an agent's "try this one" is an offer, first on the list and on the watch: going there is his own press
    else if (s.order && s.order.n > S.order) { S.order = s.order.n; S.asked = caseById(s.order.id); if (S.asked && !list.hidden) { drawList(); list.querySelector('button.next').focus(); } else if (S.asked) tell(`Next to try: ${S.asked.name}`, { sub: isTouch ? 'Press Change to go there.' : `${KEYS.remote} to go there.`, ms: 6000 }); }
  }
  setInterval(() => { if (S.at && S.ready && on && !moment()) { S.at = null; drawStrip(); } if (!line || strip.hidden) return; const r = frameReport(frames.list.slice(-120), [], hz()); line.textContent = `${r ? Math.round(r.fps) + ' fps' : ''}${S.stale ? ' · new version ready' : ''}`; line.dataset.slow = !!r && r.fps < 45; }, 500);
  // (something begun from the phone over the list: the list is out of its way)
  setInterval(() => { showKeys(); if (!list.hidden && !S.at && away()) { list.hidden = true; S.bad = null; service(true); drawStrip(); } }, 200);
  poll(); setInterval(poll, 5000);
  window.__try = { raise, get up() { return isUp(); }, get said() { return saidAt.hidden ? '' : saidAt.textContent; }, get waiting() { return waiting(); }, get chosen() { const m = b.wrist.menu; return isUp() ? m.items[m.sel].id : null; }, get away() { return away_; }, play, openList, act, rows: () => menuOf().items.map(i => i.id), S, frames, chip, report: () => frameReport(frames.list, frames.gpus, hz()) };
}
