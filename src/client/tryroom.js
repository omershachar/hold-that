// The test room's page (mise run try): the list of moments to play, the strip over the game with Good and Bad on it, and the report a verdict sends.
// Only a build made with VITE_TRY=1 has this file (main.js): a released game holds none of it. What is measured and written down is trylog.js's; the moments are src/sandbox/cases.js.
// The server's end is tools/try.mjs: GET /try/state (the build, the verdicts so far, a moment an agent asks for), POST /try/report.
import './tryroom.css';
import { CASES, caseById } from '../sandbox/cases.js';
import { frameReport, sayFrames, softwareDrawn } from './trylog.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const WRONG = ['Laggy', 'Sound broke', 'Did not hit', 'Looks wrong', 'Feels wrong', 'Too hard'];
const KEYS = { good: 'F8', bad: 'F9', again: 'F7' };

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
export function startTryRoom({ b, frames, hz, lockMouse, isTouch }) {
  const gl = b.renderer.getContext(), chip = gpuName(gl); frames.timer = gpuTimer(gl, ms => frames.gpu(ms));
  const S = { state: { build: '', note: '', verdicts: {} }, at: null, shot: null, open: false, order: 0, sending: false, wrong: new Set() };
  const mk = (id, cls = '') => { const e = document.createElement('div'); e.id = id; e.className = cls; e.hidden = true; e.dataset.over = '1'; document.body.appendChild(e); return e; };
  const list = mk('tryList'), strip = mk('tryStrip'), ask = mk('tryAsk');
  const away = () => b.state.mode !== 'title' && b.state.mode !== 'attract';
  // the moment being played, as long as it is the one on screen: a battle begun from a menu since is not it
  const moment = () => S.at && b.sandbox.on && b.sandbox.scene === S.at.scene.id ? S.at : null, askLock = () => { if (!navigator.userActivation || navigator.userActivation.isActive) lockMouse(); };

  /* ---- the list ---- */
  function drawList() {
    const v = S.state.verdicts, done = CASES.filter(c => v[c.id]).length, next = CASES.find(c => !v[c.id]);
    list.innerHTML = `<div class="try-in"><h1>Test room</h1><p class="try-note">${esc(S.state.note || 'Play a moment, then say if it is good or bad.')}</p>
      ${softwareDrawn(chip) ? `<p class="try-warn">${esc(sayFrames(null, chip))}</p>` : ''}
      <ol>${CASES.map(c => `<li><button type="button" data-case="${c.id}" class="${c === next ? 'next' : ''}"><b>${esc(c.title)}</b><span>${esc(c.look)}</span><i data-v="${v[c.id] || ''}">${v[c.id] === 'good' ? 'Good' : v[c.id] === 'bad' ? 'Bad' : 'Play'}</i></button></li>`).join('')}</ol>
      <div class="try-foot"><button type="button" data-free>Play the whole game</button><span>${done} of ${CASES.length} checked · version ${esc(S.state.build)}</span></div></div>`;
  }
  function openList() { closeAsk(); S.at = null; if (away()) b.toTitle(); if (document.pointerLockElement) document.exitPointerLock(); drawList(); list.hidden = false; strip.hidden = true; const n = list.querySelector('button.next') || list.querySelector('button'); if (n) n.focus({ preventScroll: true }); }
  function play(id) {
    const c = caseById(id); if (!c) return; closeAsk(); list.hidden = true; S.at = c; S.ready = false; strip.hidden = false; drawStrip('Getting it ready…');
    // (after a picture of the line above: staging a long fight takes a moment)
    requestAnimationFrame(() => requestAnimationFrame(() => { b.sandbox.load(c.scene); frames.clear(); S.at = c; S.ready = true; drawStrip(); askLock(); }));
  }
  list.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; if (t.dataset.case) { b.Audio.init(); play(t.dataset.case); } else if ('free' in t.dataset) { list.hidden = true; S.at = null; drawStrip(); } });

  /* ---- the strip over the game ---- */
  let line = null;
  function drawStrip(busy) {
    strip.innerHTML = `<button type="button" data-a="list" title="All moments">☰</button><div class="try-say"><b>${esc(S.at ? S.at.title : 'The whole game')}</b><span>${esc(busy || (S.at ? S.at.look : 'Press Bad the moment something is wrong.'))}</span></div><em id="tryFps"></em>
      ${S.at ? `<button type="button" data-a="again">Again <kbd>${KEYS.again}</kbd></button>` : ''}<button type="button" data-a="good">Good <kbd>${KEYS.good}</kbd></button><button type="button" data-a="bad">Bad <kbd>${KEYS.bad}</kbd></button>`;
    line = strip.querySelector('#tryFps');
  }
  const act = a => { if (a === 'list') openList(); else if (a === 'again') { if (S.at) play(S.at.id); } else if (a === 'good') { if (S.sending) return; capture(); send('good'); } else if (a === 'bad') askWhat(); };
  strip.addEventListener('click', e => { const t = e.target.closest('button'); if (t) act(t.dataset.a); });
  window.addEventListener('keydown', e => {
    const a = Object.keys(KEYS).find(k => KEYS[k] === e.key); if (!ask.hidden) { if (e.key === 'Escape') { e.stopImmediatePropagation(); closeAsk(); back(); } else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); send('bad'); } if (!a) e.stopImmediatePropagation(); return; }
    if (!list.hidden) { if (!a) e.stopPropagation(); return; } if (!a || e.repeat || strip.hidden) return; e.preventDefault(); e.stopImmediatePropagation(); act(a);
  }, true);

  // (the mouse is given to the game a moment after it is asked for: one that arrives with the list or the question already open goes back)
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement && (!list.hidden || !ask.hidden)) document.exitPointerLock(); });

  /* ---- a verdict ---- */
  // what was going on at the press, before anything stops the battle: the frames, the commands and one picture
  function capture() {
    const w = b.world, rep = frameReport(frames.list, frames.gpus, hz()), c = document.getElementById('c');
    const m = moment(); S.shot = { case: m ? m.id : 'free', frames: rep, rec: b.sandbox.recording(), tick: w ? w.tick : 0, mode: b.state.mode, battle: w ? { battle: w.battle, map: w.map, suits: w.soldiers.length, online: !!b.state.online } : null,
      machine: { chip, cores: navigator.hardwareConcurrency || 0, window: `${innerWidth}x${innerHeight}`, scale: devicePixelRatio, drawn: `${c.width}x${c.height}`, hz: Math.round(hz()) || 0, quality: `${b.QUALITY[b.GFX.level].name}${b.GFX.auto ? ' (Auto)' : ''}`, browser: navigator.userAgent, input: isTouch ? 'touch' : b.input.pad ? 'pad' : 'keyboard' },
      sound: b.Audio.health(), tuning: Object.keys(b.tune.vals || {}).length ? b.tune.vals : null, picture: null };
    S.picture = new Promise(ok => requestAnimationFrame(() => { try { const k = Math.min(1, 960 / c.width), o = document.createElement('canvas'); o.width = Math.round(c.width * k); o.height = Math.round(c.height * k); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); ok(o.toDataURL('image/jpeg', 0.8)); } catch { ok(null); } }));
  }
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
    if (S.sending || !S.shot) return; S.sending = true; if (line) { line.textContent = 'Sending…'; S.hush = performance.now() + 25000; } const free = S.shot.case === 'free', input = ask.querySelector('input'), body = { ...S.shot, verdict, wrong: [...S.wrong], words: verdict === 'bad' && input ? input.value.trim() : '', build: S.state.build };
    let ok = false; try { body.picture = await S.picture; const r = await fetch('/try/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) }); ok = r.ok; if (ok) S.state = { ...S.state, ...await r.json() }; } catch { } S.sending = false;
    if (!ok) { const n = ask.querySelector('.try-note'); if (n) n.textContent = 'It did not arrive. Press Send again.'; if (line) { line.textContent = 'Not sent. Press it again.'; line.dataset.slow = true; } S.hush = performance.now() + 6000; return; }
    S.shot = null; S.wrong.clear(); S.hush = 0; if (free) { closeAsk(); back(); if (line) line.textContent = 'Sent. Thank you.'; S.hush = performance.now() + 3000; } else openList();
  }

  /* ---- the server: a newer build, or a moment an agent asks for ---- */
  async function poll() {
    let s = null; try { const r = await fetch('/try/state', { cache: 'no-store' }); if (r.ok) s = await r.json(); } catch { } if (!s) return;
    const first = !S.state.build, mine = first ? s.build : S.state.build; S.stale = s.build !== mine; S.state = { ...s, build: mine };
    if (S.stale && !list.hidden) { location.reload(); return; } // (never in the middle of a battle: the strip says it there)
    if (first) { S.order = s.order ? s.order.n : 0; openList(); } else if (s.order && s.order.n > S.order && ask.hidden && !S.sending && !b.state.online) { S.order = s.order.n; play(s.order.id); } // (waits while a question is open or a room online is played)
  }
  setInterval(() => { if (S.at && S.ready && !strip.hidden && !moment()) { S.at = null; drawStrip(); } if (!line || strip.hidden || S.hush > performance.now()) return; const r = frameReport(frames.list.slice(-120), [], hz()); line.textContent = `${r ? Math.round(r.fps) + ' fps' : ''}${S.stale ? ' · new version ready' : ''}`; line.dataset.slow = !!r && r.fps < 45; }, 500);
  poll(); setInterval(poll, 5000);
  window.__try = { play, openList, act, S, frames, chip, report: () => frameReport(frames.list, frames.gpus, hz()) };
}
