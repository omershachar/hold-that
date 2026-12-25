// The test room's page (mise run try): the list of moments to play, the watch's menu that changes the moment while you play and holds Good and Bad (on a phone, a remote on the glass), and the report a verdict sends.
// Only a build made with VITE_TRY=1 has this file (main.js): a released game holds none of it. What is measured and written down is trylog.js's; the moments are src/sandbox/cases.js.
// The server's end is tools/try.mjs: GET /try/state (the build, the verdicts so far, a moment an agent asks for), POST /try/report.
import './tryroom.css';
import { CASES, caseById } from '../sandbox/cases.js';
import { store, setExp, SET, saveSettings } from './settings.js';
import { frameReport, sayFrames, softwareDrawn } from './trylog.js';
import { hearing, askToHear } from './voice.js';
import { esc, canRecord } from './util.js';

const WRONG = ['Laggy', 'Sound broke', 'Did not hit', 'Looks wrong', 'Feels wrong', 'Too hard'];
const KEYS = { good: 'F8', bad: 'F9', again: 'F7', remote: 'F6' };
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
export function startTryRoom({ b, frames, hz, lockMouse, isTouch, say }) {
  // settings are kept by address, so this page never sees what the owner turned on in the live game. Hands (the wheel goes to no weapon too) is how he plays: on here from the first visit, his to turn off
  if (!store.get('tryHands', false)) { setExp('hands', true); store.set('tryHands', true); }
  // the level view is what is being tried (2026-12-25): Feet down off once, whatever this address had kept
  if (!store.get('tryLevel', false)) { SET.surface = 0; saveSettings(); store.set('tryLevel', true); }
  // the wall press is what is being tried (2026-12-26): its combo among his own once, Shift and C; ?wall=a|b|c|d opens on one way of it, and Wall on the watch goes through them
  if (!store.get('tryWall', false)) { b.wallWalk.combo(); store.set('tryWall', true); }
  { const w = new URLSearchParams(location.search).get('wall'); if (w) b.wallWalk.setWay(w); }
  const WALLS = { a: 'A press', b: 'B press, view turns', c: 'C hold', d: 'D Shift and W' }, wallNext = () => { const l = Object.keys(WALLS), to = b.wallWalk.setWay(l[(l.indexOf(b.wallWalk.way) + 1) % l.length]); say('Wall: ' + WALLS[to]); return to; }, inCity = () => !!S.at && S.at.room === 'City';
  const gl = b.renderer.getContext(), chip = gpuName(gl); frames.timer = gpuTimer(gl, ms => frames.gpu(ms));
  const S = { state: { build: '', note: '', verdicts: {} }, at: null, shot: null, open: false, order: 0, sending: false, wrong: new Set() };
  const mk = (id, cls = '') => { const e = document.createElement('div'); e.id = id; e.className = cls; e.hidden = true; e.dataset.over = '1'; document.body.appendChild(e); return e; };
  const list = mk('tryList'), strip = mk('tryRemote'), ask = mk('tryAsk');
  // in play (on): the watch carries the controls. A phone has no wheel to raise it with, so there the remote stays on the glass
  let on = false; const service = v => { on = v; strip.hidden = !v || !isTouch; };
  const away = () => b.state.mode !== 'title' && b.state.mode !== 'attract';
  // the moment being played, as long as it is the one on screen: a battle begun from a menu since is not it
  const moment = () => S.at && b.sandbox.on && b.sandbox.scene === S.at.scene.id ? S.at : null, askLock = () => { if (!navigator.userActivation || navigator.userActivation.isActive) lockMouse(); };

  /* ---- the list ---- */
  // what the watch needs before it can listen: a secure address, and the browser's yes, asked for here and never in a fight
  let may = ''; const ears = async () => { const was = may; may = await hearing(); if (may !== was && !list.hidden) drawList(); };
  const earLine = () => !canRecord() ? S.state.secure ? `<p class="try-warn">The watch cannot hear you on this address. <a href="${esc(S.state.secure)}">Open the one where it can</a></p>` : '<p class="try-warn">The watch cannot hear you on this address.</p>'
    : may === 'prompt' ? '<p class="try-note"><button type="button" data-ears>Let the watch hear you</button> Your browser asks once.</p>' : may === 'denied' ? '<p class="try-warn">Your browser blocks the microphone for this page. Allow it beside the address, then reload.</p>' : '';
  function drawList() {
    const v = S.state.verdicts, done = CASES.filter(c => v[c.id]).length, next = CASES.find(c => !v[c.id]);
    list.innerHTML = `<div class="try-in"><h1>Test room</h1><p class="try-note">${esc(S.state.note || 'Play a moment, then say if it is good or bad.')}</p>
      ${softwareDrawn(chip) ? `<p class="try-warn">${esc(sayFrames(null, chip))}</p>` : ''}
      ${earLine()}
      ${ROOMS.map(room => `<h2>${esc(room)}</h2><ol>${CASES.filter(c => c.room === room).map(c => `<li><button type="button" data-case="${c.id}" class="${c === next ? 'next' : ''}"><b>${esc(c.name)}</b><span>${esc(c.look)}</span><i data-v="${v[c.id] || ''}">${v[c.id] === 'good' ? 'Good' : v[c.id] === 'bad' ? 'Bad' : 'Play'}</i></button></li>`).join('')}</ol>`).join('')}
      <div class="try-foot"><button type="button" data-free>Play the whole game</button><span>While you play, F6 opens the watch: Good, Bad, or another moment</span><span>${done} of ${CASES.length} checked · version ${esc(S.state.build)}</span></div></div>`;
  }
  function openList() { closeAsk(); S.at = null; if (away()) b.toTitle(); if (document.pointerLockElement) document.exitPointerLock(); drawList(); list.hidden = false; ears(); service(false); up = false; b.wrist.close(); S.said = ''; const n = list.querySelector('button.next') || list.querySelector('button'); if (n) n.focus({ preventScroll: true }); }
  function play(id) {
    const c = caseById(id); if (!c) return; closeAsk(); list.hidden = true; S.at = c; S.ready = false; S.said = ''; up = false; b.wrist.close(); service(true); drawStrip('Getting it ready…');
    // (after a picture of the line above: staging a long fight takes a moment)
    requestAnimationFrame(() => requestAnimationFrame(() => { b.sandbox.load(c.scene); frames.clear(); S.at = c; S.ready = true; drawStrip(); askLock(); if (!isTouch) say(c.look); }));
  }
  list.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; if ('ears' in t.dataset) askToHear().then(ears); else if (t.dataset.case) { b.Audio.init(); play(t.dataset.case); } else if ('free' in t.dataset) { list.hidden = true; S.at = null; service(true); drawStrip(); } });

  /* ---- the watch's menu: F6 opens it (the wheel's press is the kick), the wheel chooses, a click takes: Good, Bad, Again, any other moment, the list. You go on floating, and the fight goes on, while
     you look at it. The remote below is the same thing for a phone ---- */
  const others = () => { const i = BY_ROOM.indexOf(S.at); return i < 0 ? BY_ROOM : [...BY_ROOM.slice(i + 1), ...BY_ROOM.slice(0, i)]; };
  function menuOf(to = null, title = S.at ? S.at.name : 'The whole game') {
    const items = [{ id: '/good', label: 'Good', tone: 'done' }, { id: '/bad', label: 'Bad', tone: 'live' }, ...(S.at ? [{ id: '/again', label: 'Again' }] : []), ...(inCity() ? [{ id: '/wall', label: 'Wall: ' + WALLS[b.wallWalk.way] }] : []), ...others().map(c => ({ id: c.id, label: c.name, mark: mark(c) })), { id: '/list', label: 'All moments', tone: 'dim' }];
    return { title, items, sel: Math.max(0, items.findIndex(i => to && i.id === to.id)), pick: id => { if (id[0] === '/') act(id.slice(1)); else play(id); } };
  }
  let line = null, up = false, sel = 0;
  const mark = c => { const v = S.state.verdicts[c.id]; return v === 'good' ? '✓' : v === 'bad' ? '✗' : ''; }, digit = i => i < 9 ? i + 1 : i === 9 ? 0 : '';
  function drawStrip(busy) {
    const say = busy || S.said || (S.at ? S.at.look : 'Press Bad the moment something is wrong.');
    strip.innerHTML = `<i class="rc-eye"></i><div class="rc-screen"><button type="button" class="rc-head" data-a="remote"><b>${esc(S.at ? S.at.name : 'The whole game')}</b><em id="tryFps"></em></button><p>${esc(say)}</p>
      <div class="rc-list">${ROOMS.map(r => `<h3>${esc(r)}</h3>${BY_ROOM.map((c, i) => c.room !== r ? '' : `<button type="button" data-case="${c.id}" class="${i === sel ? 'on' : ''}${S.at === c ? ' now' : ''}"><kbd>${digit(i)}</kbd><span>${esc(c.name)}</span><i data-v="${S.state.verdicts[c.id] || ''}">${mark(c)}</i></button>`).join('')}`).join('')}</div></div>
      <div class="rc-keys"><button type="button" data-a="again"${S.at ? '' : ' disabled'}>Again<kbd>${KEYS.again}</kbd></button><button type="button" data-a="good" class="good">Good<kbd>${KEYS.good}</kbd></button><button type="button" data-a="bad" class="bad">Bad<kbd>${KEYS.bad}</kbd></button></div>
      <div class="rc-foot"><button type="button" data-a="remote">${up ? 'Lower' : 'Change'}<kbd>${KEYS.remote}</kbd></button><button type="button" data-a="list">All moments</button>${inCity() ? `<button type="button" data-a="wall">Wall: ${esc(WALLS[b.wallWalk.way])}</button>` : ''}</div>`;
    line = strip.querySelector('#tryFps'); strip.classList.toggle('up', up);
  }
  // raise it on the moment in play, or on `to`
  function raise(yes, to = null) { if (!isTouch) { if (yes && on) b.wrist.open(menuOf(to, S.said || undefined)); else b.wrist.close(); S.said = ''; return; } up = yes && !strip.hidden; if (up) sel = Math.max(0, BY_ROOM.indexOf(to || S.at)); else S.said = ''; drawStrip(); }
    const act = a => { if (a === 'list') openList(); else if (a === 'remote') raise(!(isTouch ? up : b.wrist.menu)); else if (a === 'again') { if (S.at) play(S.at.id); } else if (a === 'good') { if (S.sending) return; capture(); send('good'); } else if (a === 'bad') askWhat(); else if (a === 'wall') { wallNext(); if (isTouch) drawStrip(); else if (b.wrist.menu) b.wrist.open(menuOf({ id: '/wall' })); } };
  strip.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; if (t.dataset.case) { b.Audio.init(); play(t.dataset.case); } else act(t.dataset.a); });
  b.wrist.menuFor = () => on ? menuOf() : null;
  window.addEventListener('keydown', e => {
    const a = Object.keys(KEYS).find(k => KEYS[k] === e.key); if (!ask.hidden) { if (e.key === 'Escape') { e.stopImmediatePropagation(); closeAsk(); back(); } else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); send('bad'); } if (!a) e.stopImmediatePropagation(); return; }
    if (!list.hidden) { if (!a) e.stopPropagation(); return; }
    if (!a || e.repeat || !on) return; e.preventDefault(); e.stopImmediatePropagation(); act(a);
  }, true);

  // (the mouse is given to the game a moment after it is asked for: one that arrives with the list or the question already open goes back)
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement && (!list.hidden || !ask.hidden)) document.exitPointerLock(); });

  /* ---- a verdict ---- */
  // what was going on at the press, before anything stops the battle: the frames, the commands and one picture
  function capture(most = 960) {
    const w = b.world, rep = frameReport(frames.list, frames.gpus, hz()), c = document.getElementById('c');
    const m = moment(); S.shot = { case: m ? m.id : 'free', frames: rep, rec: b.sandbox.recording(), tick: w ? w.tick : 0, mode: b.state.mode, battle: w ? { battle: w.battle, map: w.map, suits: w.soldiers.length, online: !!b.state.online } : null,
      machine: { chip, cores: navigator.hardwareConcurrency || 0, window: `${innerWidth}x${innerHeight}`, scale: devicePixelRatio, drawn: `${c.width}x${c.height}`, hz: Math.round(hz()) || 0, quality: `${b.QUALITY[b.GFX.level].name}${b.GFX.auto ? ' (Auto)' : ''}`, browser: navigator.userAgent, input: isTouch ? 'touch' : b.input.pad ? 'pad' : 'keyboard' },
      sound: b.Audio.health(), picture: null };
    S.picture = new Promise(ok => requestAnimationFrame(() => { try { const k = Math.min(1, most / c.width), o = document.createElement('canvas'); o.width = Math.round(c.width * k); o.height = Math.round(c.height * k); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); ok(o.toDataURL('image/jpeg', 0.8)); } catch { ok(null); } }));
  }
  // a note on a held replay (main.js lkHold): the picture as it stands, larger, with where in the battle it is; it is no verdict on the moment
  b.noteSend = async (words, note) => {
    if (S.sending) return false; const was = S.shot; capture(1600); const body = { ...S.shot, verdict: 'note', words, note, build: S.state.build }, pic = S.picture; S.shot = was;
    body.picture = await pic; const r = await fetch('/try/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) }); return r.ok;
  };
  function askWhat() {
    if (!ask.hidden || S.sending) return; capture(); S.picture.then(() => b.skipReplay()); S.wrong.clear(); const was = b.state.mode === 'play' && !b.state.online; S.held = was; if (was) b.setManual(true); if (document.pointerLockElement) document.exitPointerLock();
    ask.innerHTML = `<div class="try-in"><h2>What was wrong?</h2><div class="try-chips">${WRONG.map(w => `<button type="button" data-w="${esc(w)}" aria-pressed="false">${esc(w)}</button>`).join('')}</div>
      <input type="text" maxlength="300" placeholder="Anything to add? (optional)" aria-label="Anything to add"><p class="try-note">${esc(sayFrames(S.shot.frames, chip))} The last moments are sent with it.</p>
      <div class="try-foot"><button type="button" data-a="send" class="main">Send</button><button type="button" data-a="no">Back to the game</button></div></div>`;
    ask.hidden = false;
  }
  function closeAsk() { if (ask.hidden) return; ask.hidden = true; ask.innerHTML = ''; if (S.held) b.setManual(false); S.held = false; }
  function back() { if (b.state.mode === 'pause') b.togglePause(false); if (b.state.mode === 'play') lockMouse(); } // (over a menu the mouse stays yours)
  ask.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; if (t.dataset.w) { const on = !S.wrong.has(t.dataset.w); if (on) S.wrong.add(t.dataset.w); else S.wrong.delete(t.dataset.w); t.setAttribute('aria-pressed', on); } else if (t.dataset.a === 'send') send('bad'); else { closeAsk(); back(); } });
  async function send(verdict) {
    if (S.sending || !S.shot) return; S.sending = true; b.wrist.say(['Sending']); if (line) { line.textContent = 'Sending…'; S.hush = performance.now() + 25000; } const free = S.shot.case === 'free', input = ask.querySelector('input'), body = { ...S.shot, verdict, wrong: [...S.wrong], words: verdict === 'bad' && input ? input.value.trim() : '', build: S.state.build };
    let ok = false; try { body.picture = await S.picture; const r = await fetch('/try/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) }); ok = r.ok; if (ok) S.state = { ...S.state, ...await r.json() }; } catch { } S.sending = false;
    if (!ok) { const n = ask.querySelector('.try-note'); if (n) n.textContent = 'It did not arrive. Press Send again.'; b.wrist.say(['Not sent', 'Press it again']); if (line) { line.textContent = 'Not sent. Press it again.'; line.dataset.slow = true; } S.hush = performance.now() + 6000; return; }
    S.shot = null; S.wrong.clear(); S.hush = 0; if (free) { closeAsk(); back(); b.wrist.say(['Thank you']); if (line) line.textContent = 'Sent. Thank you.'; S.hush = performance.now() + 3000; }
    // still in the moment: the remote comes up on the next one not checked. The list, when the battle is over or a newer build waits (it is taken there)
    else if (S.stale || b.state.mode !== 'play' && b.state.mode !== 'pause') openList();
    else { const i = BY_ROOM.indexOf(S.at), next = [...BY_ROOM.slice(i + 1), ...BY_ROOM.slice(0, i + 1)].find(c => !S.state.verdicts[c.id]); closeAsk(); back(); S.said = next ? 'Saved. Next one?' : 'Saved. All done.'; raise(true, next || null); }
  }

  /* ---- the server: a newer build, or a moment an agent asks for ---- */
  async function poll() {
    let s = null; try { const r = await fetch('/try/state', { cache: 'no-store' }); if (r.ok) s = await r.json(); } catch { } if (!s) return;
    const first = !S.state.build, mine = first ? s.build : S.state.build; S.stale = s.build !== mine; S.state = { ...s, build: mine };
    if (S.stale && !list.hidden && !b.wrist.busy) { location.reload(); return; } // (never in the middle of a battle: the remote says it there)
    if (first) { S.order = s.order ? s.order.n : 0; const want = new URLSearchParams(location.search).get('case'); if (want && CASES.some(c => c.id === want)) play(want); else openList(); } /* (?case=<id>: a link straight into one moment) */ else if (s.order && s.order.n > S.order && ask.hidden && !S.sending && !b.state.online) { S.order = s.order.n; play(s.order.id); } // (waits while a question is open or a room online is played)
  }
  setInterval(() => { if (S.at && S.ready && on && !moment()) { S.at = null; drawStrip(); } if (!line || strip.hidden || S.hush > performance.now()) return; const r = frameReport(frames.list.slice(-120), [], hz()); line.textContent = `${r ? Math.round(r.fps) + ' fps' : ''}${S.stale ? ' · new version ready' : ''}`; line.dataset.slow = !!r && r.fps < 45; }, 500);
  poll(); setInterval(poll, 5000);
  window.__try = { raise, wall: v => b.wallWalk.setWay(v), get up() { return isTouch ? up : !!b.wrist.menu; }, get chosen() { const m = b.wrist.menu; return isTouch ? BY_ROOM[sel].id : m ? m.items[m.sel].id : null; }, play, openList, act, S, frames, chip, report: () => frameReport(frames.list, frames.gpus, hz()) };
}
