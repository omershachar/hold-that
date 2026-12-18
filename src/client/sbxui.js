// The sandbox's screens, all pictures: the keyboard and the mouse drawn on the screen with the picture of what each key does, a strip of small keyboards to switch the setup by, a row of switches for the drafts, the
// edit of Yours so far by dragging a picture to another key, and the "try this" cues. Plain DOM and CSS, built once; a key lighting is one class from an event. The overlay takes no input but the strip's and the
// edit's; the keys drawn are read from the live key map, so what is drawn is what the game does. The words are one per key at most, while it is held (WORDS.sbx).
import { WORDS } from './words.js';
import { keyName } from './keys.js';
import { SETUP_IDS, setupKeys } from './keysetups.js';
import { ROWS, BOARD, FIXED, keyActions, unbound, moved } from './sbxlayout.js';
import { iconSvg, groupOf } from './sbxicons.js';
import { DRAFTS } from './sbxdrafts.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const cap = code => code === 'ShiftLeft' ? 'Shift' : code === 'CapsLock' ? 'Caps' : code === 'Space' ? '' : keyName(code);
const OFFSET = [0, 14, 22, 36, 150];                                   // a row's indent on the drawn board, the way a real one is
const MOUSE = { left: 'fire', right: 'blade', middle: 'watch', wheel: 'wheel' }, BUTTON = ['left', 'middle', 'right'];
const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// a setup as a tiny keyboard: a coloured square for each key that does something, a faint one for each that does not
const mini = map => { const on = keyActions(map); let y = 0, s = '';
  ROWS.forEach((row, r) => { let x = OFFSET[r] / 4; row.forEach(c => { const a = on.get(c) || (FIXED[c] ? 'orders' : null), w = c === 'Space' ? 24 : 5; s += `<rect x="${x}" y="${y}" width="${w}" height="4.4" rx="1" class="${a ? 'g-' + groupOf(a) : 'idle'}"/>`; x += w + 1; }); y += 5.6; });
  return `<svg viewBox="0 0 80 28" class="mini" aria-hidden="true">${s}</svg>`; };

export function makeSbxUi({ sbx, cues, lock, unlock, leave, aim, openKey = 'F4', editKey = 'F2', cueKey = 'F3' }) {
  const root = el('div', 'sbx-keys sbx-ui'), board = el('div', 'sbx-board'), mouse = el('div', 'sbx-mouse'), tray = el('div', 'sbx-tray'), call = el('div', 'sbx-call'), tick = el('div', 'sbx-tick', iconSvg('tick', 30));
  const strip = el('div', 'sbx-strip sbx-ui'), dim = el('div', 'sbx-dim'), ghost = el('div', 'sbx-ghost');
  root.id = 'sbxKeys'; strip.id = 'sbxStrip'; root.hidden = strip.hidden = true; root.setAttribute('aria-hidden', 'true'); ghost.hidden = true; ghost.setAttribute('aria-hidden', 'true');
  root.append(board, mouse, tray, call, tick); document.body.append(dim, root, strip, ghost);
  const keyEls = new Map(), mouseEls = {};
  for (const [r, row] of ROWS.entries()) { const rowEl = el('div', 'sbx-row'); rowEl.style.marginLeft = OFFSET[r] + 'px';
    for (const code of row) { const k = el('div', 'sbx-key' + (code === 'Space' ? ' wide' : ''), `<i>${cap(code)}</i><span class="ic"></span>`); k.dataset.c = code; rowEl.append(k); keyEls.set(code, k); } board.append(rowEl); }
  const pill = el('div', 'sbx-pill'); mouse.append(el('div', 'sbx-body'));
  for (const id of ['left', 'right']) { const b = el('div', 'sbx-btn ' + id, '<span class="ic"></span>'); b.dataset.b = id; mouse.append(b); mouseEls[id] = b; }
  for (const id of ['wheel', 'middle']) { const b = el('div', 'sbx-btn ' + id, '<span class="ic"></span>'); b.dataset.b = id; pill.append(b); mouseEls[id] = b; } mouse.append(pill);
  let editing = false, sel = null, drag = null, fly = null, now = {}, ghostKind = null;

  const draftOn = d => sbx.draft(d.id), inputEl = i => i.key ? keyEls.get(i.key) : mouseEls[i.mouse];
  // what a mouse button shows: its own picture, or the picture of the draft that has taken it over
  const mouseIcon = id => { const d = DRAFTS.find(x => x.binds && x.binds.mouse === id && draftOn(x)); return d ? d.icon : MOUSE[id]; };
  function paint(node, action) { if ((node.dataset.a || '') === (action || '')) return; node.dataset.a = action || ''; node.querySelector('.ic').innerHTML = action ? iconSvg(action, 26) : ''; node.className = node.className.replace(/ ?g-\w+| ?bound/g, '') + (action ? ` g-${groupOf(action)} bound` : ''); }
  // the keys in force, drawn
  function refresh() {
    now = sbx.keys; const on = keyActions(now);
    for (const [code, k] of keyEls) { paint(k, on.get(code) || FIXED[code]); k.classList.toggle('fixed', !on.has(code) && !!FIXED[code]); k.dataset.act = on.get(code) || ''; k.classList.toggle('sel', !!sel && sel.from === code); }
    for (const [id, b] of Object.entries(mouseEls)) paint(b, mouseIcon(id));
    root.dataset.setup = sbx.setup; root.hidden = strip.hidden = !sbx.inside; root.classList.toggle('edit', editing); document.body.classList.toggle('sbx-edit', editing && sbx.inside); dim.classList.toggle('on', editing && sbx.inside);
    tray.hidden = !editing; if (editing) { tray.innerHTML = ''; for (const a of unbound(now)) { const t = el('div', `sbx-chipic g-${groupOf(a)}${sel && sel.action === a ? ' sel' : ''}`, iconSvg(a, 24)); t.dataset.a = a; tray.append(t); } }
    renderStrip(); showCue();
  }
  /* ---- the strip: the setups as small keyboards, the drafts as switches, the keys that do these ---- */
  const capEl = (code, icon) => `<span class="sbx-cap"><i>${code}</i>${iconSvg(icon, 18)}</span>`;
  function renderStrip() {
    const S = WORDS.sbx, cur = cues.current(now);
    strip.innerHTML = `<div class="sbx-group sbx-setups">${capEl(openKey, 'cycle')}${SETUP_IDS.map(id => `<button type="button" class="sbx-tile${sbx.setup === id ? ' cur' : ''}" data-s="${id}">${mini(setupKeys(id, sbx.today, sbx.mine))}<b>${S.setups[id]}</b></button>`).join('')}</div>`
      + `<div class="sbx-group sbx-drafts">${DRAFTS.map(d => `<button type="button" class="sbx-draft${draftOn(d) ? ' on' : ''}" data-d="${d.id}">${iconSvg(d.icon, 26)}<b>${S.drafts[d.id] || d.id}</b></button>`).join('')}</div>`
      + `<div class="sbx-group sbx-tools"><button type="button" class="sbx-tool${editing ? ' on' : ''}" data-t="edit">${capEl(editKey, 'edit')}</button>`
      + (editing ? `<button type="button" class="sbx-tool" data-t="undo"${sbx.canUndo ? '' : ' disabled'}>${iconSvg('undo', 22)}</button>` : '')
      + `<button type="button" class="sbx-tool" data-t="cues">${capEl(cueKey, cur ? 'skip' : 'cues')}</button><button type="button" class="sbx-tool" data-t="leave">${capEl('Esc', 'leave')}</button></div>`;
  }
  strip.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
    if (b.dataset.s) api.use(b.dataset.s); else if (b.dataset.d) api.toggleDraft(b.dataset.d); else if (b.dataset.t === 'edit') api.toggleEdit(); else if (b.dataset.t === 'undo') api.undo(); else if (b.dataset.t === 'cues') api.cueKey(); else if (b.dataset.t === 'leave') leave(); });
  strip.addEventListener('mousedown', e => e.stopPropagation());

  /* ---- keys and mouse lighting, with the one word of what was pressed ---- */
  function say(node, action) { if (!action) return; call.textContent = WORDS.sbx.short[action] || ''; const r = node.getBoundingClientRect(), b = root.getBoundingClientRect(), k = b.width / (root.offsetWidth || 1) || 1; call.style.left = ((r.left + r.width / 2 - b.left) / k) + 'px'; call.style.top = ((r.top - b.top) / k - 6) + 'px'; call.classList.remove('go'); void call.offsetWidth; call.classList.add('go'); }
  function keyDown(e) {
    if (!sbx.inside || editing) return; const k = keyEls.get(e.code); if (k) k.classList.add('on');
    if (!e.repeat) { const a = keyActions(now).get(e.code) || FIXED[e.code]; if (k && a) say(k, a); if (cues.press({ key: e.code }, now)) cueDone(k); }
  }
  const keyUp = e => { const k = keyEls.get(e.code); if (k) k.classList.remove('on'); };
  function mouseDown(e) { if (!sbx.inside || editing || e.target.closest('.sbx-ui')) return; const id = BUTTON[e.button], b = id && mouseEls[id]; if (!b) return; b.classList.add('on'); say(b, mouseIcon(id)); if (cues.press({ mouse: id }, now)) cueDone(b); }
  const mouseUp = e => { const id = BUTTON[e.button]; if (id && mouseEls[id]) mouseEls[id].classList.remove('on'); };
  let lastWheel = 0;
  function wheelMoved() { if (!sbx.inside || editing) return; const w = mouseEls.wheel; w.classList.add('on'); say(w, 'wheel'); const n = lastWheel = performance.now(); setTimeout(() => { if (lastWheel === n) w.classList.remove('on'); }, 160); }
  const clearAll = () => { for (const k of keyEls.values()) k.classList.remove('on'); for (const b of Object.values(mouseEls)) b.classList.remove('on'); };
  window.addEventListener('keydown', keyDown, true); window.addEventListener('keyup', keyUp, true); window.addEventListener('blur', clearAll);
  window.addEventListener('mousedown', mouseDown, true); window.addEventListener('mouseup', mouseUp, true); window.addEventListener('wheel', wheelMoved, { capture: true, passive: true });

  /* ---- the cues: the next input pulses on the drawn keys, and the thing it is for is ringed in the room ---- */
  function showCue() {
    for (const n of root.querySelectorAll('.cue')) n.classList.remove('cue');
    const c = sbx.inside && !editing ? cues.current(now) : null; ghostKind = c && c.world || null;
    if (c) { const n = inputEl(c.input); if (n) n.classList.add('cue'); ghost.dataset.k = ghostKind || ''; ghost.innerHTML = ghostKind ? iconSvg(ghostKind === 'dummy' ? 'fire' : ghostKind === 'crate' ? 'use' : 'grab', 30) : ''; }
    if (!ghostKind) ghost.hidden = true;
  }
  function cueDone(node) { if (node) { const r = node.getBoundingClientRect(), b = root.getBoundingClientRect(); tick.style.left = (r.left + r.width / 2 - b.left) + 'px'; tick.style.top = (r.top + r.height / 2 - b.top) + 'px'; tick.classList.remove('go'); void tick.offsetWidth; tick.classList.add('go'); } showCue(); renderStrip(); }
  // every frame, from the page: where the thing a cue is for is on the screen (aim(kind) gives pixels or null)
  function frame() {
    if (!ghostKind || !sbx.inside || editing) { ghost.hidden = true; return; }
    const p = aim(ghostKind); if (!p) { ghost.hidden = true; return; }
    ghost.hidden = false; ghost.classList.toggle('edge', !!p.edge); ghost.style.transform = `translate(${p.x.toFixed(0)}px,${p.y.toFixed(0)}px) translate(-50%,-50%)`;
  }

  /* ---- a setup switched, or a key moved: the pictures that moved glide from the old key to the new, and glow where they land ---- */
  function glide(prev) {
    const next = sbx.keys;
    for (const [a, from, to] of moved(prev, next)) {
      const f = keyEls.get(from), t = keyEls.get(to); if (!f || !t) continue;
      const r0 = f.getBoundingClientRect(), r1 = t.getBoundingClientRect(), fl = el('div', `sbx-fly g-${groupOf(a)}`, iconSvg(a, 28)); fl.style.cssText = `left:${r0.left + r0.width / 2}px;top:${r0.top + r0.height / 2}px`;
      document.body.append(fl); t.classList.add('arriving');
      const end = () => { fl.remove(); t.classList.remove('arriving'); t.classList.add('glow'); setTimeout(() => t.classList.remove('glow'), 700); };
      if (still() || !fl.animate) { end(); continue; }
      fl.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 0.2 }, { transform: 'translate(-50%,-50%) scale(1.5)', opacity: 1, offset: 0.25 }, { transform: `translate(calc(-50% + ${r1.left - r0.left}px),calc(-50% + ${r1.top - r0.top}px)) scale(1)`, opacity: 1 }], { duration: 650, easing: 'cubic-bezier(.3,.7,.3,1)' }).onfinish = end;
    }
  }
  function change(fn) { const prev = sbx.keys; fn(); refresh(); glide(prev); }
  /* ---- editing Yours so far: drag a picture to a key, or click it and press the key ---- */
  function bindTo(code) { if (!sel) return; const a = sel.action, had = keyActions(now).get(code); sel = null; change(() => sbx.bindMine(a, code)); if (had && had !== a) { const k = keyEls.get(code); k.classList.add('clash'); setTimeout(() => k.classList.remove('clash'), 700); } }
  function down(e) {
    if (!editing || e.button !== 0) return; const t = e.target.closest('.sbx-key,.sbx-chipic'); if (!t) return;
    const action = t.dataset.a && t.classList.contains('sbx-chipic') ? t.dataset.a : (t.dataset.c && keyActions(now).get(t.dataset.c)) || null;
    if (!action) { if (sel && t.dataset.c) { e.preventDefault(); bindTo(t.dataset.c); } return; }
    e.preventDefault(); drag = { action, from: t.dataset.c || null, x: e.clientX, y: e.clientY, moved: false, t };
  }
  function move(e) {
    if (!drag) return; if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
    if (!drag.moved) { drag.moved = true; fly = el('div', `sbx-fly held g-${groupOf(drag.action)}`, iconSvg(drag.action, 34)); document.body.append(fly); drag.t.classList.add('lifted'); }
    fly.style.left = e.clientX + 'px'; fly.style.top = e.clientY + 'px';
  }
  function up(e) {
    if (!drag) return; const d = drag; drag = null; if (fly) { fly.remove(); fly = null; } d.t.classList.remove('lifted');
    if (d.moved) { const k = document.elementFromPoint(e.clientX, e.clientY), t = k && k.closest('.sbx-key'); sel = { action: d.action, from: d.from }; if (t && t.dataset.c !== d.from) bindTo(t.dataset.c); else { sel = null; refresh(); } return; }
    // a click: pick the picture up, or put the picked one here
    if (sel && sel.action !== d.action) { bindTo(d.from); return; }
    sel = sel && sel.action === d.action ? null : { action: d.action, from: d.from }; refresh();
  }
  root.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  root.addEventListener('mousedown', e => e.stopPropagation());

  const api = {
    root, strip, refresh, openKey, editKey, cueKey, frame,
    get editing() { return editing; },
    // a key pressed while inside, before the game sees it: true when the sandbox took it
    key(e) {
      if (!sbx.inside) return false;
      if (e.code === openKey) { if (!e.repeat && !editing) api.cycle(); return true; }
      if (e.code === editKey) { if (!e.repeat) api.toggleEdit(); return true; }
      if (e.code === cueKey) { if (!e.repeat) api.cueKey(); return true; }
      if (!editing) return false;
      if (e.code === 'Escape') { if (!e.repeat) { if (sel) { sel = null; refresh(); } else api.toggleEdit(); } return true; }
      if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey)) { if (!e.repeat) api.undo(); return true; }
      if (sel && BOARD.includes(e.code) && !e.repeat) bindTo(e.code);
      return true;
    },
    use(id) { change(() => sbx.use(id)); },
    cycle() { change(() => sbx.cycle()); },
    toggleDraft(id) { const d = DRAFTS.find(x => x.id === id); if (!d) return; sbx.setDraft(id, !draftOn(d)); refresh(); if (draftOn(d) && d.binds) { const n = inputEl(d.binds); if (n) { n.classList.add('hint'); setTimeout(() => n.classList.remove('hint'), 3000); } } },
    toggleEdit() { editing = !editing; sel = null; if (editing) { clearAll(); change(() => sbx.seed()); unlock(); } else { refresh(); lock(); } },
    undo() { change(() => sbx.undoMine()); },
    cueKey() { if (cues.finished) cues.restart(); else cues.skip(); refresh(); },
    show() { refresh(); },
    hide() { document.body.classList.remove('sbx-edit'); root.hidden = strip.hidden = true; ghost.hidden = true; dim.classList.remove('on'); editing = false; sel = null; clearAll(); },
    reset() { clearAll(); editing = false; sel = null; },
  };
  return api;
}
