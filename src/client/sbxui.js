// The sandbox's two screens: the keyboard and the mouse drawn small in a corner, each key labelled with what it does in the keys in force and lit while it is held, and the panel that
// switches setups and the hologram. Plain DOM and CSS, built once: a frame changes nothing here (a key lighting is one class on one element, from an event), and the overlay takes no input
// (pointer-events none); only the panel does. The keys in force are read from the live map keys.js exports, so what is drawn is what the game does.
import { WORDS } from './words.js';
import { keyName } from './keys.js';
import { NONE, SETUP_IDS, NEEDS, ALL_ACTIONS, FIGHT, STANDARD, changed } from './keysetups.js';
import { CORNERS } from './sbxstate.js';

const ROWS = [['Backquote', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'],
  ['Tab', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight'],
  ['CapsLock', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'],
  ['ShiftLeft', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash'], ['Space']];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const cap = code => code === 'ShiftLeft' ? 'Shift' : code === 'CapsLock' ? 'Caps' : code === 'Space' ? '' : keyName(code);
// the fixed keys that are not actions: what Caps and Esc do is the game's own, and said as such
const FIXED = { CapsLock: 'Orders', Escape: 'Leave' };
const W = () => WORDS.sbx;

export function makeSbxUi({ sbx, setup, holo, corner, again, leave, openKey = 'F4', moveKey = 'Insert' }) {
  const root = el('div', 'sbx-keys'), board = el('div', 'sbx-board'), mouse = el('div', 'sbx-mouse'), line = el('div', 'sbx-line'), foot = el('div', 'sbx-foot');
  root.id = 'sbxKeys'; root.hidden = true; root.setAttribute('aria-hidden', 'true'); root.append(board, mouse, line, foot);
  const keyEls = new Map(), mouseEls = {};
  for (const row of ROWS) { const r = el('div', 'sbx-row'); for (const code of row) { const k = el('div', 'sbx-key' + (code === 'Space' ? ' wide' : '')), c = el('i', '', cap(code)), a = el('b'); k.dataset.c = code; k.append(c, a); r.append(k); keyEls.set(code, k); } board.append(r); }
  for (const [id, cls] of [['left', 'l'], ['middle', 'm'], ['right', 'r']]) { const b = el('div', 'sbx-btn ' + cls); b.dataset.b = id; b.append(el('b')); mouse.append(b); mouseEls[id] = b; }
  const wheel = el('div', 'sbx-btn w'); wheel.append(el('b')); mouse.append(wheel); mouseEls.wheel = wheel;
  const panel = el('div', 'sbx-panel'); panel.id = 'sbxPanel'; panel.hidden = true; panel.setAttribute('role', 'dialog');
  document.body.append(root, panel);
  let lastWheel = 0, capturing = null, nameOf = new Map();

  // what each key of the live map does, as the short word on the key
  function refresh() {
    nameOf = new Map(); const live = sbx.keys;
    for (const id of ALL_ACTIONS) { const c = live[id]; if (c && c !== NONE && !nameOf.has(c)) nameOf.set(c, id); }
    for (const [code, k] of keyEls) { const id = nameOf.get(code), t = id ? W().short[id] : FIXED[code] || ''; k.lastChild.textContent = t; k.classList.toggle('bound', !!id); k.classList.toggle('fixed', !id && !!FIXED[code]); }
    mouseEls.left.lastChild.textContent = W().mouse.left; mouseEls.right.lastChild.textContent = W().mouse.right; mouseEls.middle.lastChild.textContent = sbx.holo ? W().mouse.holo : W().mouse.middle; mouseEls.wheel.lastChild.textContent = W().mouse.wheel;
    foot.textContent = `${W().open({ key: openKey })} · ${W().move({ key: moveKey })} · ${W().leave}`;
    root.dataset.setup = sbx.setup; root.dataset.corner = sbx.corner; root.hidden = sbx.corner === 'off' || !sbx.inside;
  }
  const say = (what, key) => { line.textContent = what ? W().last({ what, key }) : W().none; line.classList.toggle('idle', !what); };
  const keyOf = code => nameOf.get(code), nameFor = code => { const id = keyOf(code); return id ? W().short[id] : FIXED[code] || ''; };
  function down(e) {
    if (!sbx.inside) return; const k = keyEls.get(e.code); if (k) k.classList.add('on');
    if (!e.repeat) { const what = nameFor(e.code); if (what || e.code === 'Space') say(what, keyName(e.code) || e.code); }
  }
  function up(e) { const k = keyEls.get(e.code); if (k) k.classList.remove('on'); }
  const BUTTON = ['left', 'middle', 'right'];
  function mdown(e) { if (!sbx.inside) return; const id = BUTTON[e.button]; if (id && mouseEls[id]) { mouseEls[id].classList.add('on'); say(id === 'middle' && sbx.holo ? W().mouse.holo : W().mouse[id], id === 'left' ? 'LMB' : id === 'right' ? 'RMB' : 'Wheel press'); } }
  function mup(e) { const id = BUTTON[e.button]; if (id && mouseEls[id]) mouseEls[id].classList.remove('on'); }
  function wheelMoved() { if (!sbx.inside) return; wheel.classList.add('on'); const n = lastWheel = performance.now(); setTimeout(() => { if (lastWheel === n) wheel.classList.remove('on'); }, 160); say(W().mouse.wheel, 'Wheel'); }
  const clearAll = () => { for (const k of keyEls.values()) k.classList.remove('on'); for (const b of Object.values(mouseEls)) b.classList.remove('on'); };
  window.addEventListener('keydown', down, true); window.addEventListener('keyup', up, true); window.addEventListener('blur', clearAll);
  window.addEventListener('mousedown', mdown, true); window.addEventListener('mouseup', mup, true); window.addEventListener('wheel', wheelMoved, { capture: true, passive: true });

  /* ---- the panel ---- */
  const btn = (text, on, fn, cls = '') => { const b = el('button', 'sbx-chip ' + cls + (on ? ' on' : ''), text); b.type = 'button'; b.addEventListener('click', e => { e.stopPropagation(); fn(); }); return b; };
  function render() {
    panel.replaceChildren(); const S = W(), head = el('div', 'sbx-head'); head.append(el('h2', '', S.panel), btn(S.close, false, () => api.closePanel(), 'plain')); panel.append(head);
    const sec = (title, ...kids) => { const s = el('section'); s.append(el('h3', '', title), ...kids); panel.append(s); return s; };
    const row = el('div', 'sbx-seg'); for (const id of SETUP_IDS) row.append(btn(S.setups[id], sbx.setup === id, () => { setup(id); }));
    sec(S.setup, row, el('p', 'sbx-note', S.setupLines[sbx.setup]));
    // what differs from Today: the actions that took another key (new key, old struck through), and in one line those left with no key
    const diff = changed(sbx.keys, sbx.today), moved = diff.filter(a => sbx.keys[a] !== NONE), none = diff.filter(a => sbx.keys[a] === NONE), list = el('div', 'sbx-diff');
    for (const a of moved) { const r = el('div', 'sbx-d'); r.append(el('span', '', S.short[a] || a), el('kbd', '', keyName(sbx.keys[a])), el('s', '', !sbx.today[a] || sbx.today[a] === NONE ? S.none2 : keyName(sbx.today[a]))); list.append(r); }
    if (none.length) list.append(el('p', 'sbx-note', `${S.noKey}: ${none.map(a => S.short[a] || a).join(', ')}.`));
    if (!diff.length) list.append(el('p', 'sbx-note', S.same));
    if (sbx.setup !== 'today') sec(S.changed, list);
    if (sbx.setup === 'mine') {
      const grid = el('div', 'sbx-mine'); for (const id of FIGHT) { const b = el('button', 'sbx-act' + (capturing === id ? ' cap' : ''));
        b.type = 'button'; b.append(el('span', '', S.short[id]), el('kbd', '', capturing === id ? S.pressKey : sbx.keys[id] === NONE ? S.none2 : keyName(sbx.keys[id]))); b.addEventListener('click', e => { e.stopPropagation(); capturing = capturing === id ? null : id; render(); }); grid.append(b); }
      sec(S.setups.mine, grid);
    }
    if (sbx.setup === 'standard') { const w = el('ul', 'sbx-list'); for (const t of S.worksList) w.append(el('li', '', t)); sec(S.works, w); }
    if (sbx.setup === 'standard' || sbx.setup === 'mine') { const n = el('ul', 'sbx-list needs'); for (const id of NEEDS) n.append(el('li', '', S.needs[id])); sec(S.needsHead, n); }
    sec(S.holo, (() => { const r = el('div', 'sbx-seg'); r.append(btn(S.on, sbx.holo, () => holo(true)), btn(S.off, !sbx.holo, () => holo(false))); return r; })());
    sec(S.corner, (() => { const r = el('div', 'sbx-seg wrap'); CORNERS.forEach((c, i) => r.append(btn(S.corners[i], sbx.corner === c, () => corner(c)))); return r; })());
    const act = el('div', 'sbx-seg'); act.append(btn(S.again, false, () => again()), btn(S.exit, false, () => leave(), 'warn')); sec('', act);
  }
  const api = {
    root, panel, refresh, openKey, moveKey,
    get panelOpen() { return !panel.hidden; }, get capturing() { return capturing; },
    openPanel() { render(); panel.hidden = false; panel.classList.add('open'); document.body.classList.add('sbx-panel'); },
    closePanel() { capturing = null; panel.hidden = true; panel.classList.remove('open'); document.body.classList.remove('sbx-panel'); },
    togglePanel() { if (panel.hidden) api.openPanel(); else api.closePanel(); },
    update() { refresh(); if (!panel.hidden) render(); },
    // a key pressed while the panel is open and an action is waiting for one: true when it was taken
    take(code, bind) { if (!capturing) return false; if (code === 'Escape') { capturing = null; render(); return true; } if (['F4', 'Insert'].includes(code)) return false; bind(capturing, code); capturing = null; api.update(); return true; },
    show() { refresh(); }, hide() { root.hidden = true; api.closePanel(); clearAll(); say(null); },
    reset() { say(null); clearAll(); },
  };
  say(null); return api;
}
