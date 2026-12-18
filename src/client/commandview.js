// Command Mode's screen and the Hagay page (the command system; the concept is Hagai's). What is seen and pressed: the room from outside drawn on a canvas, the squads,
// the marks, the orders given, the keys. The logic is command.js; orders go to the rules as the command's own `order`, one a tick, like the quick orders' keys.
// main.js gives this its few handles (initCommand's argument) and calls key, keyUp, rate and frame; everything else stays in here.
import * as THREE from 'three';
import { WORDS, say } from './words.js';
import { makeCommand, layMark, lastMark, orderFor, given, marked, before, takeBack, clockStep, clockText, markOrder, heard, fireOf, squadLabel, ladder, frozenOpens, LEVELS, GROUPS, MARK_KEYS, FREE_KEYS, CHORD, SQUADS } from './command.js';
import { orderName, isActive, GATE_Z, GATE_HALF } from '../sim/index.js';
import { actionOf, SQUAD_ACTIONS, KEY, keyName } from './keys.js';
import { store } from './settings.js';
import './command.css';

const T = WORDS.hagay, esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
// the page's colours, read from the style sheet's tokens once it is there
const css = (k, d) => (getComputedStyle(document.documentElement).getPropertyValue(k) || '').trim() || d;

/* G: { world(), me(), soldier(), can(), online(), P, keys, ops, camera, keepIn(p), lockMouse(), unlock(), toons(), tryArmies(), click(), flash(t), touch, showOnly(id), mode(m?) }
   Stage 2 adds: the leader's orders, halves of a split squad, the ladder (soldier, squad, army) and its view, the frozen rule, and Command Mode online in real time (suit) */
export function initCommand(G) {
  const C = makeCommand(), Q = [], cam = new THREE.PerspectiveCamera(36, 1, 1, 40000), _v = new THREE.Vector3(), _r = new THREE.Raycaster(), _pl = new THREE.Plane(), _hit = new THREE.Vector3();
  let col = null, hintUntil = 0, hintWorld = null, rowsT = 0, view = null, camK = 0, led = null, hitSeen = -1, hitUntil = 0;
  const colours = () => col || (col = { ours: css('--ours', '#4f9fd8'), enemy: css('--enemy', '#c8431f'), edge: css('--edge', '#72808a'), line: css('--line', '#3d474f'), text: css('--text', '#dde4e8'), dim: css('--dim', '#8a97a1'), freeze: css('--freeze', '#bfeefc'), gold: css('--gold', '#e6c25a'), ink: css('--ink', '#06121b') });

  /* ---- the screen, built once ---- */
  const root = el('div'); root.id = 'cmd';
  const btn = el('button', 'cm-open', `<b>${esc(T.hud)}</b><kbd>Caps</kbd>`); btn.id = 'cmdBtn'; btn.hidden = true; btn.type = 'button';
  const hint = el('div', 'cm-hint'); hint.id = 'cmdHint'; hint.hidden = true;
  const marksLayer = el('div', 'cm-marks'); marksLayer.id = 'cmdMarks';
  const ov = el('div', 'cm-view'); ov.id = 'cmdView'; ov.hidden = true;
  ov.innerHTML = `<canvas class="cm-room"></canvas>
    <header class="cm-top"><div class="cm-tabs"><b class="on">${esc(T.mode)}</b>${LEVELS.map(l => `<button type="button" data-level="${l}" class="${l === 'army' ? 'on' : ''}">${esc(T.tabs[l])}</button>`).join('')}</div><p class="cm-leave"></p><p class="cm-say" hidden></p>
      <div class="cm-time"><b></b><span>${esc(T.slow)}</span></div><div class="cm-clock"></div></header>
    <aside class="cm-left"><h3>${esc(T.squads)}</h3><div class="cm-rows"></div><h3>${esc(T.groups)}</h3><div class="cm-groups">${GROUPS.map((g, i) => `<button type="button" data-g="${i}" style="--g:${g.color}"><i></i>${esc(g.name)}</button>`).join('')}</div></aside>
    <aside class="cm-right"><h3>${esc(T.given)}</h3><ol class="cm-given"></ol><p class="cm-undo"></p></aside>
    <footer class="cm-bar"></footer>`;
  // the squad level's tag over the battle (you lead your squad), and the edge that flashes when your suit is hit while you command online
  const lvl = el('div', 'cm-level'); lvl.id = 'cmdLevel'; lvl.hidden = true;
  root.append(btn, hint, marksLayer, lvl, ov); document.body.append(root);
  const $ = s => ov.querySelector(s), canvas = $('.cm-room'), ctx = canvas.getContext('2d');
  // nothing that happens over the screen reaches the battle's own handlers (the look, the fire, the touch sticks)
  for (const t of ['pointerdown', 'mousedown', 'touchstart', 'touchmove', 'touchend', 'wheel', 'contextmenu']) ov.addEventListener(t, e => e.stopPropagation(), { passive: t !== 'contextmenu' });
  // the wheel is free in here (in play it is the weapons): in drops a level, to leading your squad; out is the top already
  let wheelT = 0; ov.addEventListener('wheel', e => { const now = performance.now(); if (now - wheelT < 250 || Math.abs(e.deltaY) < 4) return; wheelT = now; if (e.deltaY < 0) climb('down'); });
  ov.addEventListener('contextmenu', e => e.preventDefault());

  const W = () => G.world(), army = () => { const p = G.me(); return p ? p.army : null; };
  const bar = () => { const b = T.bar, k = c => `<kbd>${esc(c)}</kbd>`, a = (act, key, word, on) => `<button type="button" data-act="${act}" class="${on ? 'on' : ''}">${key ? k(key) : ''}${esc(word)}</button>`;
    const fire = T.kinds[fireOf(C, G.P.selected, C.half)] || '';
    return `<span class="cm-sec">${esc(b.marks)}</span>${a('hold', 'Q', b.hold, C.arm === 'hold')}${a('storm', 'W', b.storm, C.arm === 'storm')}${a('watch', 'R', b.watch, C.arm === 'watch')}${a('focus', 'T', b.focus, C.arm === 'focus')}${a('empty', G.touch ? '' : b.emptyKey, b.empty, false)}
      <span class="cm-sec">${esc(b.orders)}</span>${a('cover', 'A', b.cover)}${a('retreat', 'F', b.retreat)}${a('go', 'E', b.go)}${a('suppress', 'S', b.suppress)}${a('crouch', 'D', b.crouch)}${a('fire', 'C', `${b.fire}: ${fire}`)}${a('split', 'Z', b.split)}${a('regroup', 'X', b.regroup)}
      <span class="cm-sec"></span>${a('undo', 'Ctrl+Z', b.undo)}${G.online() ? '' : a('jump', 'Enter', b.jump, C.pick != null)}${a('close', G.touch ? '' : 'Caps', b.close)}${G.touch ? '' : `<em>${esc(b.chord({ k: keyName(CHORD) }))}</em>`}`; };
  const paintBar = () => { $('.cm-bar').innerHTML = bar(); };
  const whoText = w => T.who({ n: w === 'all' ? 0 : w + 1 });
  // what a squad (or a half of one) is doing, in a few words: its order and its mark, then how it fires and sits. Online the room sends only the kind, so the rest is what this page gave
  const labelOf = st => { if (!st) return ''; for (let i = C.marks.length - 1; i >= 0; i--) { const m = C.marks[i]; if (m.star === st.i) return ' ' + m.label; } return ''; };
  function doing(t, half, o) {
    if (G.online()) { const e = C.given.find(g => g.order && (g.order.which === t || g.order.which === 'all') && (half == null ? g.order.half == null : g.order.half == null || g.order.half === half) && !STILL.includes(g.order.kind));
      return [e ? (T.kinds[e.order.kind] || orderName(e.order.kind)).toUpperCase() + (e.label ? ' ' + e.label : '') : T.idle, fireOf(C, t, half) !== 'free' ? T.kinds[fireOf(C, t, half)] : ''].filter(Boolean).join(' · '); }
    if (!o) return T.idle; const bits = [o.given ? (T.kinds[o.kind] || orderName(o.kind)).toUpperCase() + labelOf(o.star) : T.idle];
    if (o.fire === 'aim' || o.fire === 'hold') bits.push(T.kinds[o.fire === 'hold' ? 'holdfire' : 'aim']); if (o.focus) bits.push(T.kinds.focus); if (o.suppress) bits.push(T.suppressing); if (o.crouch) bits.push(T.crouched);
    return bits.join(' · ');
  }
  // (the orders that move nobody: how a squad fires and sits, and the split itself)
  const STILL = ['focus', 'suppress', 'crouch', 'free', 'aim', 'holdfire', 'split', 'regroup'];
  const isSplit = (a, t) => G.online() ? C.split.has(t) : !!(a.orders[t] && a.orders[t].halves);
  function paintRows() {
    const a = army(), w = W(); if (!a || !a.orders) return; const sel = G.P.selected, mine = G.soldier();
    // the page's own record of who is split follows the rules' in a battle of your own (a take-back, a regroup from the watch)
    // (adds only: a split still on its way to the rules is not undone by their not having it yet; a regroup or a take-back takes it off itself)
    if (!G.online()) for (let t = 0; t < SQUADS; t++) if (a.orders[t].halves) C.split.add(t);
    if (C.half != null && !(Number.isInteger(sel) && C.split.has(sel))) C.half = null;
    let h = '';
    for (let t = 0; t < SQUADS; t++) { const m = a.toons[t]; if (!m.length) continue; const live = m.filter(isActive).length, o = a.orders[t], on = sel === t || sel === 'all';
      h += `<button type="button" class="cm-row${on && C.half == null ? ' sel' : ''}${mine && mine.toon === t ? ' me' : ''}" data-t="${t}"><kbd>${esc(keyName(KEY[SQUAD_ACTIONS[t]]))}</kbd><b>${esc(T.squad({ n: t + 1 }))}</b><span>${live}/${m.length}</span><i>${esc(doing(t, null, o))}${isSplit(a, t) ? ' · ' + esc(T.halves) : ''}</i></button>`;
      if (isSplit(a, t)) for (const half of [0, 1]) { const hm = m.filter((x, i) => (i < Math.ceil(m.length / 2) ? 0 : 1) === half);
        h += `<button type="button" class="cm-row half${sel === t && C.half === half ? ' sel' : ''}" data-t="${t}" data-h="${half}"><kbd></kbd><b>${esc(squadLabel(t, half))}</b><span>${hm.filter(isActive).length}/${hm.length}</span><i>${esc(doing(t, half, o.halves && o.halves[half]))}</i></button>`; } }
    h += `<button type="button" class="cm-row all${sel === 'all' ? ' sel' : ''}" data-t="all"><kbd>${esc(keyName(KEY.squadAll))}</kbd><b>${esc(T.all)}</b><span>${a.soldiers.filter(isActive).length}/${a.soldiers.length}</span><i></i></button>`;
    $('.cm-rows').innerHTML = h;
    for (const b of ov.querySelectorAll('.cm-groups button')) b.classList.toggle('on', +b.dataset.g === C.group);
    $('.cm-given').innerHTML = C.given.length ? C.given.map(e => `<li><time>${clockText(e.t)}</time>${e.order ? esc(T.line({ who: e.order.which === 'all' ? whoText('all') : squadLabel(e.order.which, e.order.half), what: T.kinds[e.order.kind] || orderName(e.order.kind).toLowerCase(), where: e.label || '' })) : esc(T.markOnly({ m: e.label }))}</li>`).join('') : `<li class="none">${esc(T.none)}</li>`;
    $('.cm-undo').textContent = G.touch ? T.undoTouch : T.undo; $('.cm-leave').textContent = G.touch ? T.leaveTouch : T.leave;
    void w;
  }
  const paint = () => { paintRows(); paintBar(); };

  /* ---- giving orders ---- */
  function send(o, opts = {}) {
    const a = army(), w = W(); if (!a || !w) return; given(C, o, { t: w.time, ...opts, was: before(o, a.orders) }); heard(C, o); Q.push(o); G.click(); paint();
  }
  function free(kind) { const o = orderFor(C, G.P.selected, kind, null, W().stars, { half: C.half }); if (!o) { G.flash(T.noMark); return; } send(o, { mark: kind === 'go' ? lastMark(C) : null }); }
  function undo() { const b = takeBack(C); if (!b) return; for (const o of b.restore) { Q.push(o); heard(C, o); } G.flash(T.back); G.click(); paint(); }
  // a squad picked: its key again, on a split squad, goes through its halves (2, 2-A, 2-B, 2); a half's row picks that half
  function pickWho(t, half) { const n = t === 'all' ? 'all' : +t;
    if (half != null) C.half = +half; else if (n !== 'all' && G.P.selected === n && C.split.has(n)) C.half = C.half == null ? 0 : C.half === 0 ? 1 : null; else C.half = null;
    G.P.selected = n; G.toons(); G.click(); paint(); }
  function jump() { if (G.online()) { G.flash(T.noJumpOnline); return; } if (C.pick == null) { G.flash(T.noPick); return; } const s = W().soldiers[C.pick]; G.ops.push({ op: 'ride', id: C.pick }); C.pick = null; C.say = null; climb('caps'); if (s) G.flash(T.ridden({ n: `${s.toon + 1}-${s.idx + 1}` })); }
  function act(a) { if (MARK_KIND.includes(a)) C.arm = C.arm === a ? null : a; else if (a === 'empty') C.arm = null; else if (a === 'undo') undo(); else if (a === 'jump') jump(); else if (a === 'close') climb('caps'); else free(a); paintBar(); }
  ov.addEventListener('click', e => { const r = e.target.closest('.cm-row'); if (r) { pickWho(r.dataset.t, r.dataset.h); return; } const g = e.target.closest('[data-g]'); if (g) { C.group = +g.dataset.g; G.click(); paint(); return; } const lv = e.target.closest('[data-level]'); if (lv) { climb(lv.dataset.level); return; } const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act); });

  /* ---- the ladder: soldier, squad, army. Leading your squad sends it Follow me (to your half, when it is split) and puts back what it had when you drop to your suit ---- */
  const MARK_KIND = Object.values(MARK_KEYS);
  function climb(input) { if (!G.can() && input !== 'soldier') return; const { from, to } = ladder(C, input); if (from === to) { if (to === 'army' && !C.open) open(); return; }
    if (to === 'army') open(); else if (from === 'army') close(true);
    if (to === 'squad' && !led) lead(); if (to === 'soldier' && led) unlead();
    G.click(); paintLevel(); }
  function lead() { const a = army(), s = G.soldier(); if (!a || !s || s.toon == null || !a.orders) return; const t = s.toon, top = a.orders[t], sp = top.halves, half = sp ? (a.toons[t].indexOf(s) < Math.ceil(a.toons[t].length / 2) ? 0 : 1) : null, o = sp ? sp[half] : top;
    led = { t, half, was: { which: t, kind: o.kind, star: o.star ? o.star.i : -1, ...(half != null ? { half } : {}), ...(o.given ? {} : { undo: true }) } };
    Q.push({ which: t, kind: 'follow', star: -1, ...(half != null ? { half } : {}) }); }
  function unlead() { if (led && W() && led.was.kind !== 'follow') Q.push(led.was); led = null; }
  function paintLevel() { const on = C.level === 'squad' && !C.open && G.can(); if (lvl.hidden === on) lvl.hidden = !on; if (on && led) { const t = `${T.lead({ n: squadLabel(led.t, led.half) })} · ${T.leadKeys({ up: keyName(UP), down: keyName(DOWN) })}`; if (lvl.textContent !== t) lvl.textContent = t; }}
  const UP = 'Period', DOWN = 'Comma';

  /* ---- the room from outside: a camera of its own behind and over your gate, the whole room in its view ---- */
  function bounds(w) {
    const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (const st of w.cover) { lo.min(_v.copy(st.c).sub(st.h)); hi.max(_v.copy(st.c).add(st.h)); }
    for (const z of [GATE_Z[0], GATE_Z[1]]) { lo.min(_v.set(-GATE_HALF, -GATE_HALF, z)); hi.max(_v.set(GATE_HALF, GATE_HALF, z)); }
    if (!isFinite(lo.x)) { lo.set(-40, -40, -60); hi.set(40, 40, 60); } return { lo, hi };
  }
  function aim(w, cw, ch) {
    const { lo, hi } = view && view.w === w ? view : (view = { w, ...bounds(w) }), c = lo.clone().add(hi).multiplyScalar(0.5), ext = Math.max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z) / 2;
    const p = G.me(), f = Math.sign(GATE_Z[p ? p.side : 0]) || 1; cam.aspect = cw / ch; let d = ext * 2.6;
    const corners = []; for (let i = 0; i < 8; i++) corners.push(new THREE.Vector3(i & 1 ? hi.x : lo.x, i & 2 ? hi.y : lo.y, i & 4 ? hi.z : lo.z));
    // two passes: place it, see how much of the screen the room takes, move it in or out so it fills most of the middle
    for (let k = 0; k < 2; k++) { cam.position.set(c.x, c.y + d * 0.55, c.z + f * d * 0.84); cam.up.set(0, 1, 0); cam.lookAt(c); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      let m = 0; for (const q of corners) { _v.copy(q).project(cam); m = Math.max(m, Math.abs(_v.x) / 0.62, Math.abs(_v.y) / 0.8); } d *= Math.max(0.5, m); }
    view.c = c; view.f = f;
  }
  const proj = (p, cw, ch, out = {}) => { _v.copy(p).project(cam); out.x = (_v.x + 1) / 2 * cw; out.y = (1 - _v.y) / 2 * ch; out.z = _v.z; return out; };
  // the middle of each of your squads that is still in the fight, for its badge and the line of its order
  function middles(a) { const out = []; for (let t = 0; t < SQUADS; t++) { const live = a.toons[t].filter(isActive); if (!live.length) { out.push(null); continue; } const m = new THREE.Vector3(); for (const s of live) m.add(s.rpos || s.pos); out.push(m.divideScalar(live.length)); } return out; }
  // the middle of each half of a split squad that is still in the fight
  function halfMiddle(a, t, half) { const all = a.toons[t], live = all.filter((s, i) => (i < Math.ceil(all.length / 2) ? 0 : 1) === half && isActive(s)); if (!live.length) return null; const m = new THREE.Vector3(); for (const s of live) m.add(s.rpos || s.pos); return m.divideScalar(live.length); }
  /* every badge on the map: a squad's, or each half's when it is split, over its middle. The one picked goes first and sits right over its dots; the rest, where they would cover
     another (at the start every squad is at the gate), move aside round it and keep a thin line to their own middle */
  function badges(a, cw, ch) {
    const out = [], sel = G.P.selected;
    for (let t = 0; t < SQUADS; t++) { if (isSplit(a, t)) { for (const half of [0, 1]) { const m = halfMiddle(a, t, half); if (m) out.push({ t, half, m, text: `${t + 1}${'AB'[half]}`, on: sel === t && (C.half === half || C.half == null) || sel === 'all' }); } }
      else { const m = middles(a)[t]; if (m) out.push({ t, half: null, m, text: String(t + 1), on: sel === t || sel === 'all' }); } }
    out.sort((p, q) => (q.on && sel !== 'all') - (p.on && sel !== 'all'));
    const placed = [];
    for (const b of out) { const p = proj(b.m, cw, ch, {}); b.ax = p.x; b.ay = p.y; b.w = b.text.length > 1 ? 30 : 22; b.x = p.x; b.y = p.y;
      for (let k = 1; placed.some(q => Math.abs(q.x - b.x) < (q.w + b.w) / 2 + 2 && Math.abs(q.y - b.y) < 20) && k < 40; k++) { const ring = Math.ceil(k / 6), an = (k % 6) / 6 * Math.PI * 2 - Math.PI / 2; b.x = p.x + Math.cos(an) * 30 * ring; b.y = p.y + Math.sin(an) * 24 * ring; }
      placed.push(b); }
    return out;
  }

  function draw() {
    const w = W(), a = army(); if (!w || !a) return; const k = colours(), dpr = Math.min(2, devicePixelRatio || 1), cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch); aim(w, cw, ch); const { lo, hi } = view, P1 = {}, P2 = {};
    // the room: its twelve edges, and lines across its floor every 20 m
    ctx.lineWidth = 1.5; ctx.strokeStyle = k.edge; ctx.beginPath();
    const V = (x, y, z) => proj(_hit.set(x, y, z), cw, ch, {});
    for (const [x0, y0, z0, x1, y1, z1] of [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1], [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1]]) {
      const a0 = V(x0 ? hi.x : lo.x, y0 ? hi.y : lo.y, z0 ? hi.z : lo.z), a1 = V(x1 ? hi.x : lo.x, y1 ? hi.y : lo.y, z1 ? hi.z : lo.z); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); }
    ctx.stroke(); ctx.lineWidth = 1; ctx.strokeStyle = k.line; ctx.beginPath();
    for (let z = Math.ceil(lo.z / 20) * 20; z <= hi.z; z += 20) { const a0 = V(lo.x, lo.y, z), a1 = V(hi.x, lo.y, z); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); }
    for (let x = Math.ceil(lo.x / 20) * 20; x <= hi.x; x += 20) { const a0 = V(x, lo.y, lo.z), a1 = V(x, lo.y, hi.z); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); }
    ctx.stroke();
    // the gates, a square each, named
    for (let side = 0; side < 2; side++) { const z = GATE_Z[side], ours = side === a.side, g = GATE_HALF, q = [V(-g, -g, z), V(g, -g, z), V(g, g, z), V(-g, g, z)];
      ctx.beginPath(); q.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.fillStyle = ours ? 'rgba(79,159,216,.25)' : 'rgba(200,67,31,.25)'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = ours ? k.ours : k.enemy; ctx.stroke();
      const top = V(0, g, z); label((ours ? T.ourGate : T.theirGate).toUpperCase(), top.x, top.y - 10, ours ? k.ours : k.enemy, 12); }
    // the stars, far ones first
    const stars = w.cover.map(st => ({ st, p: proj(st.c, cw, ch, {}) })).sort((x, y) => y.p.z - x.p.z);
    for (const { st, p } of stars) { const e = proj(_hit.copy(st.c).add(_v.set(Math.max(st.h.x, st.h.y), 0, 0)), cw, ch, P1), r = Math.max(4, Math.min(40, Math.abs(e.x - p.x) * 1.25));
      ctx.beginPath(); ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x + r, p.y); ctx.lineTo(p.x, p.y + r); ctx.lineTo(p.x - r, p.y); ctx.closePath(); ctx.fillStyle = 'rgba(191,238,252,.13)'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(191,238,252,.55)'; ctx.stroke(); }
    // each squad's order (each half's, when it is split): a line from its middle to the star it was sent to (dashed for hold and cover, whole with an arrow head for a storm);
    // a lane watched, a cone from its star to the mark
    const mids = middles(a), lines = [];
    for (let t = 0; t < SQUADS; t++) { const top = a.orders && a.orders[t]; if (!top) continue; if (top.halves) top.halves.forEach((o, h) => lines.push([o, halfMiddle(a, t, h)])); else lines.push([top, mids[t]]); }
    for (const [o, m] of lines) { if (!o || !o.given || !o.star || !m) continue; const p0 = proj(m, cw, ch, P1), p1 = proj(o.star.c, cw, ch, P2);
      if (o.kind === 'watch' && o.lane) { cone(proj(o.lane.from, cw, ch, {}), proj(o.lane.to, cw, ch, {}), k.ours); continue; }
      ctx.save(); ctx.strokeStyle = o.kind === 'retreat' ? k.dim : k.ours; ctx.lineWidth = o.kind === 'storm' ? 3 : 2; ctx.setLineDash(o.kind === 'storm' ? [] : [7, 6]); ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke(); ctx.restore();
      if (o.kind === 'storm') arrowHead(p0, p1, k.ours, 13); }
    // everyone: theirs red, ours blue, frozen hollow; you a white ring, the one picked for the jump a gold one
    const me = G.soldier();
    for (const s of w.soldiers) { if (s.gone || s.dormant || s.orb) continue; const p = proj(s.rpos || s.pos, cw, ch, P1); if (p.z > 1) continue; const ours = s.army.side === a.side, on = isActive(s), r = ours ? 4 : 3.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); if (on) { ctx.fillStyle = ours ? k.ours : k.enemy; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = k.ink; ctx.stroke(); } else { ctx.lineWidth = 1.2; ctx.strokeStyle = ours ? 'rgba(79,159,216,.55)' : 'rgba(200,67,31,.55)'; ctx.stroke(); }
      if (s === me || s.id === C.pick) { ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.strokeStyle = s === me ? '#fff' : k.gold; ctx.stroke(); } }
    // the squads' badges, at their middles
    for (const b of badges(a, cw, ch)) {
      if (Math.hypot(b.x - b.ax, b.y - b.ay) > 4) { ctx.strokeStyle = 'rgba(79,159,216,.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(b.x, b.y - 12); ctx.lineTo(b.ax, b.ay); ctx.stroke(); }
      ctx.fillStyle = b.on ? k.ours : 'rgba(16,19,22,.85)'; ctx.strokeStyle = k.ours; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(b.x - b.w / 2, b.y - 30, b.w, 18, 3); ctx.fill(); ctx.stroke();
      label(b.text, b.x, b.y - 21, b.on ? k.ink : k.ours, 13, true); }
    // the marks, in the group's colour with their label; the shape says the order: a double ring holds, an arrow storms, a cone watches, a crosshair focuses, a plain ring waits.
    // A focus on an enemy rides on him
    for (const mk of C.marks) { const foe = mk.foe != null ? w.soldiers[mk.foe] : null; if (foe && isActive(foe)) mk.at = (foe.rpos || foe.pos).toArray();
      const p = proj(_hit.fromArray(mk.at), cw, ch, P1), g = GROUPS[mk.group].color, o = markOrder(C, mk); ctx.lineWidth = 2.5; ctx.strokeStyle = g;
      if (o === 'focus') { ctx.beginPath(); ctx.arc(p.x, p.y, 10, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(p.x + dx * 5, p.y + dy * 5); ctx.lineTo(p.x + dx * 16, p.y + dy * 16); } ctx.stroke(); }
      else if (o === 'watch') { ctx.beginPath(); ctx.moveTo(p.x, p.y + 10); ctx.lineTo(p.x - 13, p.y - 10); ctx.arc(p.x, p.y + 10, 23.9, -Math.PI / 2 - 0.57, -Math.PI / 2 + 0.57); ctx.closePath(); ctx.fillStyle = g + '33'; ctx.fill(); ctx.stroke(); }
      else if (o === 'storm') { ctx.beginPath(); ctx.arc(p.x, p.y, 11, 0, Math.PI * 2); ctx.stroke(); arrowHead({ x: p.x - 16, y: p.y + 16 }, { x: p.x + 4, y: p.y - 4 }, g, 12); ctx.beginPath(); ctx.moveTo(p.x - 16, p.y + 16); ctx.lineTo(p.x - 2, p.y + 2); ctx.stroke(); }
      else { ctx.beginPath(); ctx.arc(p.x, p.y, 11, 0, Math.PI * 2); ctx.stroke(); if (o === 'hold') { ctx.beginPath(); ctx.arc(p.x, p.y, 16, 0, Math.PI * 2); ctx.stroke(); } }
      label(mk.label + (o ? ' ' + (T.kinds[o] || o).toUpperCase() : ''), p.x, p.y - 26, g, 13, true); }
  }
  function arrowHead(p0, p1, c, n) { const an = Math.atan2(p1.y - p0.y, p1.x - p0.x); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p1.x - n * Math.cos(an - 0.45), p1.y - n * Math.sin(an - 0.45)); ctx.lineTo(p1.x - n * Math.cos(an + 0.45), p1.y - n * Math.sin(an + 0.45)); ctx.closePath(); ctx.fill(); }
  // a lane watched: a cone from where the squad watches to the far end of its lane, as wide there as the lane is
  function cone(p0, p1, c) { const dx = p1.x - p0.x, dy = p1.y - p0.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, wd = Math.max(14, L * 0.18);
    ctx.save(); ctx.fillStyle = 'rgba(79,159,216,.16)'; ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x + nx * wd, p1.y + ny * wd); ctx.lineTo(p1.x - nx * wd, p1.y - ny * wd); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
  function label(t, x, y, c, size = 12, bold = false) { ctx.font = `${bold ? 800 : 700} ${size}px ${css('--display', 'sans-serif')}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(6,18,27,.95)'; ctx.strokeText(t, x, y); ctx.fillStyle = c; ctx.fillText(t, x, y); }

  // what a press on the room hits: a squad's badge, one of your soldiers, a star, or a spot on the plane through the room's middle
  function hitAt(x, y) {
    const w = W(), a = army(), cw = canvas.clientWidth, ch = canvas.clientHeight, P1 = {};
    if (!C.arm) {
      for (const b of badges(a, cw, ch)) if (Math.abs(x - b.x) <= b.w / 2 + 1 && y >= b.y - 31 && y <= b.y - 11) return { squad: b.t, half: b.half };
      let best = null, bd = 10 * 10; for (const s of a.soldiers) { if (!isActive(s) || s.gone) continue; const p = proj(s.rpos || s.pos, cw, ch, P1), d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = s; } } if (best) return { soldier: best };
    }
    // a focus is on whoever is clicked: the nearest enemy to the press, within a few pixels
    if (C.arm === 'focus') { let best = null, bd = 14 * 14; for (const s of w.soldiers) { if (s.army.side === a.side || !isActive(s) || s.gone || s.dormant) continue; const p = proj(s.rpos || s.pos, cw, ch, P1), d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = s; } }
      if (best) return { star: -1, at: (best.rpos || best.pos).toArray(), foe: best.id }; }
    let st = null, bd = Infinity; for (const c of w.cover) { const p = proj(c.c, cw, ch, P1), e = proj(_hit.copy(c.c).add(_v.set(Math.max(c.h.x, c.h.y), 0, 0)), cw, ch, {}), r = Math.max(12, Math.abs(e.x - p.x) * 1.4), d = Math.hypot(p.x - x, p.y - y); if (d < r && d < bd) { bd = d; st = c; } }
    if (st) return { star: st.i, at: st.c.toArray() };
    _r.setFromCamera({ x: x / cw * 2 - 1, y: 1 - y / ch * 2 }, cam); _pl.set(_v.set(0, 1, 0), -view.c.y); if (!_r.ray.intersectPlane(_pl, _hit)) return null;
    const { lo, hi } = view; _hit.x = Math.max(lo.x, Math.min(hi.x, _hit.x)); _hit.z = Math.max(lo.z, Math.min(hi.z, _hit.z)); return { star: -1, at: _hit.toArray() };
  }
  canvas.addEventListener('pointerdown', e => {
    if (!C.open || e.button > 0) return; const r = canvas.getBoundingClientRect(), h = hitAt(e.clientX - r.left, e.clientY - r.top); if (!h) return;
    if (h.squad != null) { pickWho(h.squad, h.half); return; } if (h.soldier) { if (G.online()) { G.flash(T.noJumpOnline); return; } C.pick = h.soldier.id; G.click(); paintBar(); return; }
    const w = W(), m = layMark(C, { star: h.star, at: h.at, t: w.time }); if (h.foe != null) m.foe = h.foe;
    if (C.arm) { const o = orderFor(C, G.P.selected, C.arm, m, w.stars, { half: C.half }); if (o) send(o, { mark: m, laid: m }); if (G.touch || !C.armHeld) C.arm = null; } else { marked(C, m, w.time); G.click(); }
    paint();
  });

  /* ---- open and close ---- */
  function open() { if (C.open || !G.can()) return; if (C.level !== 'army') ladder(C, 'army'); C.open = true; C.arm = null; C.armHeld = false; C.chord = false; G.keys.clear(); G.unlock(); ov.hidden = false; btn.hidden = true; hint.hidden = true; lvl.hidden = true; hintUntil = 0; store.set('cmdSeen', true);
    const on = G.online(); $('.cm-time span').textContent = on ? T.online : T.slow; ov.classList.toggle('online', on); hitSeen = G.soldier() ? G.soldier().hitT ?? -1 : -1; G.click(); paint(); paintLevel(); }
  function close(relock) { if (!C.open) return; C.open = false; C.arm = null; C.say = null; ov.hidden = true; ov.classList.remove('hit'); G.keys.clear(); if (C.level === 'army') { C.level = C.below === 'army' ? 'soldier' : C.below; } if (relock) G.lockMouse(); paintLevel(); }
  btn.addEventListener('click', e => { e.stopPropagation(); climb('caps'); });

  /* ---- the Hagay page ---- */
  const page = document.getElementById('hagay'), pg = T.page;
  if (page) {
    const rung = r => `<li class="cm-rung ${r.state}"><b>${esc(r.name)}</b><span class="n">${esc(r.size)}</span><em>${esc(r.state === 'today' ? pg.today : r.state === 'part' ? pg.part : pg.next)}</em><p>${esc(r.text)}</p></li>`;
    page.innerHTML = `<div class="hg"><div class="hg-top"><p class="eyebrow">${esc(pg.eyebrow)}</p><h2>${esc(pg.heading)}</h2><p class="hg-credit">${esc(pg.credit)}</p><button class="btn ghost" type="button" id="hagayBack">${esc(pg.back)}</button></div>
      <p class="hg-lead">${esc(pg.lead)}</p>
      <div class="hg-cols"><section><h3>${esc(pg.ladder)}</h3><ol class="hg-ladder">${pg.rungs.slice().reverse().map(rung).join('')}</ol>
        <h3>${esc(pg.nextHead)}</h3><ul class="hg-next">${pg.nextList.map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>
      <section><h3>${esc(pg.picture)}</h3><canvas class="hg-pic" width="460" height="250"></canvas>
        <h3>${esc(pg.keys)}</h3><table class="hg-keys">${pg.keyRows.map(([k, t]) => `<tr><td><kbd>${esc(k)}</kbd></td><td>${esc(t)}</td></tr>`).join('')}</table>
        <div class="hg-try"><button class="btn" type="button" id="hagayTry">${esc(pg.try)}</button><span>${esc(pg.tryNote)}</span></div></section></div></div>`;
    page.querySelector('#hagayBack').addEventListener('click', () => { G.click(); closePage(); });
    page.querySelector('#hagayTry').addEventListener('click', () => tryIt());
  }
  const hbtn = document.getElementById('hagayBtn'); if (hbtn) hbtn.addEventListener('click', () => openPage());
  function openPage() { if (!page) return; G.click(); G.mode('hagay'); G.showOnly('hagay'); page.scrollTop = 0; picT0 = performance.now(); const b = page.querySelector('#hagayTry'); if (b) b.focus({ preventScroll: true }); }
  function closePage() { G.mode('title'); G.showOnly('title'); if (hbtn) hbtn.focus({ preventScroll: true }); }
  function tryIt() { G.click(); store.set('cmdSeen', false); G.tryArmies(); }
  // the small live picture: squad 2 at its gate, B1 laid on a far star, the order given, the dots fly to it; and again
  let picT0 = 0; const pic = page && page.querySelector('.hg-pic'), pctx = pic && pic.getContext('2d');
  const PIC = { stars: [[90, 70, 16], [210, 60, 12], [330, 80, 18], [150, 150, 14], [300, 165, 12], [230, 120, 20]], dots: Array.from({ length: 8 }, (_, i) => [70 + (i % 4) * 18, 215 + Math.floor(i / 4) * 14]), foes: [[300, 30], [340, 40], [260, 25], [380, 55]] };
  function drawPic(now) {
    const k = colours(), t = ((now - picT0) / 1000) % 6, go = Math.max(0, Math.min(1, (t - 1.6) / 3)), e = go * go * (3 - 2 * go), X = pctx; X.clearRect(0, 0, 460, 250);
    X.strokeStyle = k.line; X.lineWidth = 1; X.strokeRect(20.5, 12.5, 420, 226); X.fillStyle = 'rgba(79,159,216,.25)'; X.fillRect(40, 226, 60, 10); X.fillStyle = 'rgba(200,67,31,.25)'; X.fillRect(360, 14, 60, 10);
    for (const [x, y, r] of PIC.stars) { X.beginPath(); X.moveTo(x, y - r); X.lineTo(x + r, y); X.lineTo(x, y + r); X.lineTo(x - r, y); X.closePath(); X.fillStyle = 'rgba(191,238,252,.13)'; X.fill(); X.strokeStyle = 'rgba(191,238,252,.55)'; X.stroke(); }
    const [mx, my] = PIC.stars[2], g = GROUPS[1].color;
    if (t > 0.6) { X.lineWidth = 2.5; X.strokeStyle = g; X.beginPath(); X.arc(mx, my, 24, 0, Math.PI * 2); X.stroke(); X.font = `800 13px ${css('--display', 'sans-serif')}`; X.fillStyle = g; X.textAlign = 'center'; X.fillText(t > 1.6 ? 'B1 STORM' : 'B1', mx, my - 32); }
    if (t > 1.6) { X.strokeStyle = k.ours; X.lineWidth = 3; X.beginPath(); X.moveTo(110, 210); X.lineTo(mx - 20, my + 16); X.stroke(); }
    for (const [x, y] of PIC.foes) { X.beginPath(); X.arc(x, y, 3.5, 0, Math.PI * 2); X.fillStyle = k.enemy; X.fill(); }
    PIC.dots.forEach(([x, y], i) => { const tx = mx - 14 + (i % 4) * 9, ty = my + 22 + Math.floor(i / 4) * 9, px = x + (tx - x) * e, py = y + (ty - y) * e; X.beginPath(); X.arc(px, py, 4, 0, Math.PI * 2); X.fillStyle = k.ours; X.fill(); });
    X.fillStyle = k.dim; X.font = `500 11px ${css('--mono', 'monospace')}`; X.textAlign = 'left'; X.fillText(t < 0.6 ? '6' : t < 1.6 ? '6 · W' : '6 · W · click B1', 30, 30);
  }

  /* ---- each frame: the clock, the queue of orders, the screen, the marks over the battle ---- */
  const tags = new Map();
  function marksOver(show) {
    const cam3 = G.camera, used = new Set();
    if (show) for (const m of C.marks) { _v.fromArray(m.at).project(cam3); if (_v.z > 1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) continue; let t = tags.get(m); if (!t) { t = el('span', 'cm-tag'); t.textContent = m.label; t.style.color = GROUPS[m.group].color; marksLayer.append(t); tags.set(m, t); }
      t.style.transform = `translate(${((_v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - _v.y) / 2 * innerHeight).toFixed(1)}px)`; used.add(m); }
    for (const [m, t] of tags) if (!used.has(m)) { t.remove(); tags.delete(m); }
  }
  return {
    get open() { return C.open; }, C,
    key(e) {
      if (G.mode() === 'hagay') { if (e.code === 'Escape' && !e.repeat) { closePage(); return true; } return false; }
      if (C.open) {
        e.preventDefault(); const code = e.code;
        if (MARK_KEYS[code] && !e.ctrlKey && !e.metaKey) { if (!e.repeat) { C.arm = MARK_KEYS[code]; C.armHeld = true; paintBar(); } return true; }
        if (e.repeat) return true;
        if (code === 'CapsLock' || code === 'Escape') { climb('caps'); return true; }
        if (code === DOWN && !actionOf(code)) { climb('down'); return true; }
        if ((e.ctrlKey || e.metaKey) && code === 'KeyZ') { undo(); return true; }
        if (FREE_KEYS[code] && !e.ctrlKey && !e.metaKey) { free(FREE_KEYS[code]); return true; }
        if (code === 'Tab') { C.group = (C.group + (e.shiftKey ? GROUPS.length - 1 : 1)) % GROUPS.length; G.click(); paint(); return true; }
        if (code === 'Enter' || code === 'NumpadEnter') { jump(); return true; }
        const a = actionOf(code), n = SQUAD_ACTIONS.indexOf(a); if (n >= 0) pickWho(n === SQUADS ? 'all' : n);
        return true; // the rest of the keyboard is nothing while it is open
      }
      if (!G.can()) { C.chord = false; return false; }
      if (e.code === 'CapsLock') { e.preventDefault(); if (!e.repeat) climb('caps'); return true; }
      // the ladder in play: . climbs (soldier to squad to Command Mode), , drops. The wheel is the weapons here, so these are its keys; only while nobody has bound them
      if ((e.code === UP || e.code === DOWN) && !actionOf(e.code) && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); if (!e.repeat) climb(e.code === UP ? 'up' : 'down'); return true; }
      if (e.code === CHORD && !actionOf(CHORD)) { C.chord = true; e.preventDefault(); return true; }
      if (C.chord && FREE_KEYS[e.code]) { e.preventDefault(); if (!e.repeat) free(FREE_KEYS[e.code]); return true; }
      return false;
    },
    keyUp(e) { if (MARK_KEYS[e.code] && C.arm === MARK_KEYS[e.code] && C.armHeld) { C.arm = null; C.armHeld = false; if (C.open) paintBar(); } if (e.code === CHORD) C.chord = false; },
    // how fast the battle runs (a battle of your own: an online room is never stepped here)
    rate(dt) { return clockStep(C, dt, { open: C.open, online: G.online() }); },
    frame(dt) {
      const w = W(), can = G.can();
      if (w !== hintWorld) { hintWorld = w; C.marks.length = 0; C.given.length = 0; C.counts.fill(0); C.pick = null; Q.length = 0; view = null; C.clock = 1; hintUntil = 0; for (const [, t] of tags) t.remove(); tags.clear();
        C.split.clear(); C.fire = {}; C.half = null; C.level = 'soldier'; C.below = 'soldier'; C.frozen = -1; C.say = null; led = null; camK = 0; }
      if (C.open && !can) close(false);
      if (!can && C.level === 'squad') { C.level = 'soldier'; led = null; }
      // your suit frozen, alone: Command Mode opens by itself, once, to pick who to fly next (time slows with it). The frozen suit stays out
      const me = G.soldier();
      if (can && me && frozenOpens(C, { active: isActive(me), online: G.online(), id: me.id })) { if (!C.open) climb('caps'); C.say = T.frozen; }
      if (me && isActive(me) && C.say === T.frozen) C.say = null;
      { const say = $('.cm-say'), on = C.open && !!C.say; if (say.hidden === on) say.hidden = !on; if (on && say.textContent !== C.say) say.textContent = C.say; }
      // online, your suit is hit while you command: the screen's edge flashes
      if (C.open && G.online() && me) { const h = me.hitT ?? -1; if (h !== hitSeen) { if (hitSeen !== -1 || h > 0) { hitUntil = performance.now() + 700; G.flash(T.hit); } hitSeen = h; } }
      { const fl = C.open && performance.now() < hitUntil; if (ov.classList.contains('hit') !== fl) ov.classList.toggle('hit', fl); }
      paintLevel();
      if (Q.length && !G.P.pendingOrder && can) { G.P.pendingOrder = Q.shift(); G.toons(); }
      btn.hidden = !can || C.open;
      if (can && !C.open && !store.get('cmdSeen', false) && !hintUntil) hintUntil = performance.now() + 12000;
      const showHint = can && !C.open && hintUntil > performance.now(); if (hint.hidden === showHint) { hint.hidden = !showHint; hint.textContent = G.touch ? T.hintTouch : T.hint; }
      if (C.open) { draw(); const tm = $('.cm-time b'), x = C.clock.toFixed(2); if (tm.textContent !== T.time({ x })) tm.textContent = T.time({ x }); $('.cm-clock').textContent = clockText(w.time); const a = army(), sig = a && a.orders ? a.orders.map(o => o.kind + (o.given ? 1 : 0) + (o.star ? o.star.i : '')).join() : ''; if ((rowsT += dt) > 0.5 || sig !== C.sig) { rowsT = 0; C.sig = sig; paintRows(); } }
      marksOver(can && !C.open && C.marks.length > 0);
      if (G.mode() === 'hagay' && pctx) drawPic(performance.now());
    },
    openPage, close: relock => { if (C.open) climb('caps'); void relock; },
    // the squad level's view: wider, behind the block you lead. Eased in and out; nothing at the other levels
    view(camera) { const want = C.level === 'squad' && !C.open && G.can() ? 1 : 0; camK += (want - camK) * 0.12; if (camK < 0.002) return;
      _v.set(0, 0, 1).applyQuaternion(camera.quaternion); camera.position.addScaledVector(_v, 7 * camK); _v.set(0, 1, 0).applyQuaternion(camera.quaternion); camera.position.addScaledVector(_v, 2.4 * camK); if (G.keepIn) G.keepIn(camera.position); },
    /* your suit while you command online: no key reaches it (the clock does not stop for you), so it keeps its line, grabs the first star it meets and tucks in on it.
       A battle of your own is slowed instead, and the suit is left as it was */
    suit(c, s) { if (!C.open || !G.online() || !s) return; c.move = [0, 0]; c.fire = false; c.push = null; c.charge = 0; c.grab = true; c.autoCatch = true; c.tuck = !!(s.contact || s.hold); },
    // for the browser checks: where the stars and your soldiers are on Command Mode's screen, and its state
    probe() { const w = W(), a = army(); if (!w || !a || !C.open) return null; const cw = canvas.clientWidth, ch = canvas.clientHeight, r = canvas.getBoundingClientRect(); aim(w, cw, ch); const at = p => { const q = proj(p, cw, ch, {}); return { x: r.left + q.x, y: r.top + q.y }; };
      return { stars: w.cover.map(st => ({ i: st.i, c: st.c.toArray(), ...at(st.c) })), own: a.soldiers.filter(s => isActive(s) && !s.gone).map(s => ({ id: s.id, toon: s.toon, pilot: s.pilot, ...at(s.rpos || s.pos) })),
        foes: w.soldiers.filter(s => s.army.side !== a.side && isActive(s) && !s.gone && !s.dormant).map(s => ({ id: s.id, ...at(s.rpos || s.pos) })), badges: badges(a, cw, ch).map(b => ({ t: b.t, half: b.half, x: r.left + b.x, y: r.top + b.y - 21 })),
        clock: C.clock, marks: C.marks.map(m => m.label), given: C.given.length, queued: Q.length, list: C.given.map(e => e.order ? `${e.order.which}${e.order.half != null ? 'AB'[e.order.half] : ''}:${e.order.kind}:${e.order.star}` : 'mark'), who: G.P.selected, half: C.half, level: C.level, split: [...C.split], online: G.online(), say: C.say }; },
    get level() { return C.level; },
  };
}
