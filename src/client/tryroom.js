// The test room's page (mise run try): the list of moments to play, the phone on the glass that changes the moment while you play and holds Good and Bad (on a computer and on a phone alike; it can be put away), and the report a verdict sends.
// A verdict stops nothing and moves nobody (2026-12-26): F8 or F9 is written down under the fight, a line says so, and another moment is only ever his own press on its name.
// Only a build made with VITE_TRY=1 has this file (main.js): a released game holds none of it. What is measured and written down is trylog.js's; the moments are src/sandbox/cases.js.
// The server's end is tools/try.mjs: GET /try/state (the build, the verdicts so far, a moment an agent asks for), POST /try/report, POST /try/why (what was wrong, added to a Bad already saved).
import './tryroom.css';
import { CASES, caseById } from '../sandbox/cases.js';
import { store, setExp, SET, saveSettings } from './settings.js';
import { frameReport, sayFrames, softwareDrawn, savedLine, keyLine, placesFrom } from './trylog.js';
import { hearing, askToHear } from './voice.js';
import { esc, canRecord } from './util.js';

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
export function startTryRoom({ b, frames, hz, lockMouse, isTouch, say, waitFor, waiting }) {
  // settings are kept by address, so this page never sees what the owner turned on in the live game. Hands (the wheel goes to no weapon too) is how he plays: on here from the first visit, his to turn off
  if (!store.get('tryHands', false)) { setExp('hands', true); store.set('tryHands', true); }
  // the level view is what is being tried (2026-12-25): Feet down off once, whatever this address had kept
  if (!store.get('tryLevel', false)) { SET.surface = 0; saveSettings(); store.set('tryLevel', true); }
  // the wall press (2026-12-26): its combo among his own once, Shift, Ctrl and C; one kept from the day it was Shift and C moves there, once
  if (!store.get('tryWall', false)) { b.wallWalk.combo(); store.set('tryWall', true); }
  if (!store.get('tryWall2', false)) { b.wallWalk.rekey(); store.set('tryWall2', true); }
  // and the wall as the floor: Shift and V
  if (!store.get('tryView', false)) { b.wallWalk.combo('view'); store.set('tryView', true); }
    const gl = b.renderer.getContext(), chip = gpuName(gl); frames.timer = gpuTimer(gl, ms => frames.gpu(ms));
  const S = { state: { build: '', note: '', verdicts: {} }, at: null, order: 0, asked: null, bad: null };
  const mk = (id, cls = '') => { const e = document.createElement('div'); e.id = id; e.className = cls; e.hidden = true; e.dataset.over = '1'; document.body.appendChild(e); return e; };
  const list = mk('tryList'), strip = mk('tryRemote'), tab = mk('tryTab'), keysAt = mk('tryKeys'), saidAt = mk('trySaid'), why = mk('tryWhy');
  keysAt.innerHTML = keyLine(KEYS).map(([k, t]) => `<span><kbd>${k}</kbd>${esc(t)}</span>`).join(''); saidAt.setAttribute('role', 'status');
  why.innerHTML = '<input type="text" maxlength="300" placeholder="What was wrong? Enter saves it." aria-label="What was wrong">'; const words = why.querySelector('input');
  // the keys are on the screen while a moment is played, and after it has ended: a pause and the menus have words of their own
  const showKeys = () => { keysAt.hidden = isTouch || !on || !away_ || !['play', 'end', 'replay'].includes(b.state.mode) || !!b.state.paused; if (!why.hidden && b.state.mode !== 'play') closeWhy(); };
  let hush = 0; const tell = (text, { sub = '', ms = 2500, wrong = false } = {}) => { clearTimeout(hush); saidAt.innerHTML = `<b>${esc(text)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`; saidAt.dataset.wrong = wrong; saidAt.hidden = false; hush = setTimeout(() => { saidAt.hidden = true; }, ms); };
  // the phone (2026-12-27): on a computer as on a phone. It can be put away (kept in this browser): then only its small button is left, and F6 or a tap on that brings it back
  let on = false, away_ = !!store.get('tryPhoneAway', false); const service = v => { on = v; strip.hidden = !v || away_; tab.hidden = !v || !away_; showKeys(); };
  const hide = yes => { away_ = yes; store.set('tryPhoneAway', yes); if (yes) raise(false); drawStrip(); service(on); };
  const away = () => b.state.mode !== 'title' && b.state.mode !== 'attract';
  // the moment being played, as long as it is the one on screen: a battle begun from a menu since is not it
  const moment = () => S.at && b.sandbox.on && b.sandbox.scene === S.at.scene.id ? S.at : null, askLock = () => { if (!navigator.userActivation || navigator.userActivation.isActive) lockMouse(); };

  /* ---- the list ---- */
  // what the watch needs before it can listen: a secure address, and the browser's yes, asked for here and never in a fight
  let may = ''; const ears = async () => { const was = may; may = await hearing(); if (may !== was && !list.hidden) drawList(); };
  const earLine = () => !canRecord() ? S.state.secure ? `<p class="try-warn">The watch cannot hear you on this address. <a href="${esc(S.state.secure)}">Open the one where it can</a></p>` : '<p class="try-warn">The watch cannot hear you on this address.</p>'
    : may === 'prompt' ? '<p class="try-note"><button type="button" data-ears>Let the watch hear you</button> Your browser asks once.</p>' : may === 'denied' ? '<p class="try-warn">Your browser blocks the microphone for this page. Allow it beside the address, then reload.</p>' : '';
  function drawList() {
    const v = S.state.verdicts, done = CASES.filter(c => v[c.id]).length, next = S.asked || CASES.find(c => !v[c.id]);
    list.innerHTML = `<div class="try-in"><h1>Test room</h1><p class="try-note">${esc(S.state.note || 'Play a moment, then say if it is good or bad.')}</p>
      ${softwareDrawn(chip) ? `<p class="try-warn">${esc(sayFrames(null, chip))}</p>` : ''}
      ${earLine()}
      ${ROOMS.map(room => `<h2>${esc(room)}</h2><ol>${CASES.filter(c => c.room === room).map(c => `<li><button type="button" data-case="${c.id}" class="${c === next ? 'next' : ''}"><b>${esc(c.name)}</b><span>${esc(c.look)}</span><i data-v="${v[c.id] || ''}">${v[c.id] === 'good' ? 'Good' : v[c.id] === 'bad' ? 'Bad' : 'Play'}</i></button></li>`).join('')}</ol>`).join('')}
      <div class="try-foot"><button type="button" data-free>Play the whole game</button><span>While you play: ${keyLine(KEYS).map(k => k.join(' ')).join(', ')}</span><span>${done} of ${CASES.length} checked · version ${esc(S.state.build)}</span></div></div>`;
  }
  function openList() { closeWhy(); S.bad = null; S.at = null; if (away()) b.toTitle(); if (document.pointerLockElement) document.exitPointerLock(); drawList(); list.hidden = false; ears(); service(false); b.wrist.close(); const n = list.querySelector('button.next') || list.querySelector('button'); if (n) n.focus({ preventScroll: true }); }
  function play(id) {
    const c = caseById(id); if (!c) return;
    // a newer build waits: the page takes it on the way, and opens on the moment he pressed
    if (S.stale) { location.replace(pageAt(id)); return; }
    const going = on && away() && !waiting(); closeWhy(); S.bad = null; if (S.asked === c) S.asked = null; list.hidden = true; S.at = c; S.ready = false; b.wrist.close(); service(true); drawStrip('Getting it ready…');
    // (after a picture of the line above: staging a long fight takes a moment)
    requestAnimationFrame(() => requestAnimationFrame(() => { b.sandbox.load(c.scene); waitFor(going); frames.clear(); S.at = c; S.ready = true; drawStrip(); askLock(); }));
  }
  list.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; if ('ears' in t.dataset) askToHear().then(ears); else if (t.dataset.case) { b.Audio.init(); play(t.dataset.case); } else if ('free' in t.dataset) { list.hidden = true; S.at = null; S.bad = null; service(true); drawStrip(); } });
  // this page's own address, with a moment to open on or none
  const pageAt = id => { const q = new URLSearchParams(location.search); q.delete('case'); if (id) q.set('case', id); const t = q.toString(); return location.pathname + (t ? '?' + t : ''); };

  /* ---- the phone. Low, it is a small body on the glass that names the moment and holds Again, Good and Bad. F6 (or a tap on it) raises it: then it is the game's own phone (phone.js, the one B brings), with the
     moments on it: the wheel chooses, a click, a tap or a number takes, the right button lowers it, and the fight goes on. Its last row, More, is everything else the phone does ---- */
  const others = () => placesFrom(BY_ROOM, S.at, S.asked), mark = c => { const v = S.state.verdicts[c.id]; return v === 'good' ? '✓' : v === 'bad' ? '✗' : ''; };
  const whyRows = (pre = '') => WRONG.map((w, i) => ({ id: pre + w, label: w, mark: S.bad.wrong.has(w) ? '✓' : '', head: i ? '' : 'What was wrong?' })).concat({ id: '/write', label: 'Write it', tone: 'dim' });
  // what is on it, top to bottom: what was wrong (after a Bad), the moments under their rooms, the list, Hide, More. It opens on the first other place (a phone: on the one being played)
  function menuOf() {
    const first = others()[0], items = [...(S.bad ? whyRows('w:') : []), ...BY_ROOM.map((c, i) => ({ id: c.id, label: c.name, mark: mark(c), now: S.at === c, head: !i || BY_ROOM[i - 1].room !== c.room ? c.room : '' })), { id: '/list', label: 'All moments', tone: 'dim', head: 'Test room' }, { id: '/hide', label: 'Hide', tone: 'dim' }, { id: '/more', label: 'More', tone: 'dim' }];
    return { test: true, ms: 60000, title: S.at ? S.at.name : 'The whole game', items, sel: Math.max(0, items.findIndex(i => i.id === (isTouch ? S.at && S.at.id : first && first.id))), pick: id => { if (id[0] === '/') act(id.slice(1)); else if (id.startsWith('w:')) because(id.slice(2)); else { b.Audio.init(); play(id); } } };
  }
  const isUp = () => !!(b.wrist.menu && b.wrist.menu.test);
  let line = null;
  function drawStrip(busy) {
    const say = busy || (S.at ? S.at.look : 'Press Bad the moment something is wrong.');
    strip.innerHTML = `<i class="rc-eye"></i><div class="rc-screen"><button type="button" class="rc-head" data-a="remote"><b>${esc(S.at ? S.at.name : 'The whole game')}</b><em id="tryFps"></em></button><p>${esc(say)}</p></div>
      <div class="rc-keys"><button type="button" data-a="again"${S.at ? '' : ' disabled'}>Again<kbd>${KEYS.again}</kbd></button><button type="button" data-a="good" class="good">Good<kbd>${KEYS.good}</kbd></button><button type="button" data-a="bad" class="bad">Bad<kbd>${KEYS.bad}</kbd></button></div>
      <div class="rc-foot"><button type="button" data-a="remote">Change<kbd>${KEYS.remote}</kbd></button></div>`;
    line = strip.querySelector('#tryFps');
  }
  tab.innerHTML = `<button type="button" aria-label="Show the phone"><i></i>${isTouch ? '' : `<kbd>${KEYS.remote}</kbd>`}</button>`; tab.addEventListener('click', () => { hide(false); raise(true); });
  function raise(yes, why = false) {
    if (!yes) { if (isUp()) b.wrist.close(); return; }
    if (on && (b.state.mode === 'end' || b.state.mode === 'replay')) { openList(); return; } // (the battle is over: the list itself)
    if (away_) hide(false); if (on && b.state.mode === 'play') b.wrist.open(why && S.bad ? { test: true, ms: 60000, title: 'What was wrong?', items: whyRows(), sel: 0, pick: because } : menuOf());
  }
  const act = a => { if (a === 'list') openList(); else if (a === 'hide') hide(true); else if (a === 'more') b.wrist.home(); else if (a === 'remote') raise(!isUp()); else if (a === 'again') { if (S.at) play(S.at.id); } else if (a === 'good' || a === 'bad') verdict(a); else if (a === 'why') askWhy(); };
  strip.addEventListener('click', e => { const t = e.target.closest('button'); if (t) act(t.dataset.a); });
  // (the phone is there in the test room whatever Settings say, and a short press of its own key is the game's list: the moments are F6's)
  b.wrist.menuFor = () => null;
  window.addEventListener('keydown', e => {
    const a = Object.keys(KEYS).find(k => KEYS[k] === e.key);
    // the words are typed over the fight, which goes on: the keys are the line's until Enter or Escape
    if (!why.hidden && document.activeElement === words && !a) { e.stopImmediatePropagation(); if (e.key === 'Enter') { e.preventDefault(); const t = words.value.trim(); if (t) addWhy({ words: t }); else closeWhy(); } else if (e.key === 'Escape') closeWhy(); return; }
    if (!list.hidden) { if (!a) e.stopPropagation(); return; }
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
    if (S.stale && !list.hidden && !b.wrist.busy) { location.replace(pageAt(null)); return; } // (never in the middle of a battle, and back at the list: a link's moment is not opened twice by itself)
    if (first) { S.order = s.order ? s.order.n : 0; const want = new URLSearchParams(location.search).get('case'); if (want && CASES.some(c => c.id === want)) play(want); else openList(); } /* (?case=<id>: a link straight into one moment) */ 
    // an agent's "try this one" is an offer, first on the list and on the watch: going there is his own press
    else if (s.order && s.order.n > S.order) { S.order = s.order.n; S.asked = caseById(s.order.id); if (S.asked && !list.hidden) { drawList(); list.querySelector('button.next').focus(); } else if (S.asked) tell(`Next to try: ${S.asked.name}`, { sub: isTouch ? 'Press Change to go there.' : `${KEYS.remote} to go there.`, ms: 6000 }); }
  }
  setInterval(() => { if (S.at && S.ready && on && !moment()) { S.at = null; drawStrip(); } if (!line || strip.hidden) return; const r = frameReport(frames.list.slice(-120), [], hz()); line.textContent = `${r ? Math.round(r.fps) + ' fps' : ''}${S.stale ? ' · new version ready' : ''}`; line.dataset.slow = !!r && r.fps < 45; }, 500);
  setInterval(showKeys, 200);
  poll(); setInterval(poll, 5000);
  window.__try = { raise, get up() { return isUp(); }, get said() { return saidAt.hidden ? '' : saidAt.textContent; }, get waiting() { return waiting(); }, get chosen() { const m = b.wrist.menu; return isUp() ? m.items[m.sel].id : null; }, get away() { return away_; }, play, openList, act, rows: () => menuOf().items.map(i => i.id), S, frames, chip, report: () => frameReport(frames.list, frames.gpus, hz()) };
}
