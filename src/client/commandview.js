// Command Mode's screen and the Hagay page (the command system; the concept is Hagai's). What is seen and pressed: the room from outside drawn on a canvas, the squads,
// the marks, the orders given, the keys. The logic is command.js; orders go to the rules as the command's own `order`, one a tick, like the quick orders' keys.
// main.js gives this its few handles (initCommand's argument) and calls key, keyUp, rate and frame; everything else stays in here.
import * as THREE from 'three';
import { WORDS, say } from './words.js';
import { makeCommand, layMark, lastMark, orderFor, given, marked, before, takeBack, clockStep, clockText, markOrder, GROUPS, MARK_KEYS, FREE_KEYS, CHORD, SQUADS } from './command.js';
import { orderName, isActive, GATE_Z, GATE_HALF } from '../sim/index.js';
import { actionOf, SQUAD_ACTIONS, KEY, keyName } from './keys.js';
import { store } from './settings.js';
import './command.css';

const T = WORDS.hagay, esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
// the page's colours, read from the style sheet's tokens once it is there
const css = (k, d) => (getComputedStyle(document.documentElement).getPropertyValue(k) || '').trim() || d;

/* G: { world(), me(), soldier(), can(), online(), P, keys, ops, camera, lockMouse(), unlock(), toons(), tryArmies(), click(), flash(t), touch, showOnly(id), mode(m?) } */
export function initCommand(G) {
  const C = makeCommand(), Q = [], cam = new THREE.PerspectiveCamera(36, 1, 1, 40000), _v = new THREE.Vector3(), _r = new THREE.Raycaster(), _pl = new THREE.Plane(), _hit = new THREE.Vector3();
  let col = null, hintUntil = 0, hintWorld = null, rowsT = 0, view = null;
  const colours = () => col || (col = { ours: css('--ours', '#4f9fd8'), enemy: css('--enemy', '#c8431f'), edge: css('--edge', '#72808a'), line: css('--line', '#3d474f'), text: css('--text', '#dde4e8'), dim: css('--dim', '#8a97a1'), freeze: css('--freeze', '#bfeefc'), gold: css('--gold', '#e6c25a'), ink: css('--ink', '#06121b') });

  /* ---- the screen, built once ---- */
  const root = el('div'); root.id = 'cmd';
  const btn = el('button', 'cm-open', `<b>${esc(T.hud)}</b><kbd>Caps</kbd>`); btn.id = 'cmdBtn'; btn.hidden = true; btn.type = 'button';
  const hint = el('div', 'cm-hint'); hint.id = 'cmdHint'; hint.hidden = true;
  const marksLayer = el('div', 'cm-marks'); marksLayer.id = 'cmdMarks';
  const ov = el('div', 'cm-view'); ov.id = 'cmdView'; ov.hidden = true;
  ov.innerHTML = `<canvas class="cm-room"></canvas>
    <header class="cm-top"><div class="cm-tabs"><b class="on">${esc(T.mode)}</b>${T.tabs.map((t, i) => `<span class="${i === 3 ? 'on' : ''}">${esc(t)}</span>`).join('')}</div><p class="cm-leave"></p>
      <div class="cm-time"><b></b><span>${esc(T.slow)}</span></div><div class="cm-clock"></div></header>
    <aside class="cm-left"><h3>${esc(T.squads)}</h3><div class="cm-rows"></div><h3>${esc(T.groups)}</h3><div class="cm-groups">${GROUPS.map((g, i) => `<button type="button" data-g="${i}" style="--g:${g.color}"><i></i>${esc(g.name)}</button>`).join('')}</div></aside>
    <aside class="cm-right"><h3>${esc(T.given)}</h3><ol class="cm-given"></ol><p class="cm-undo"></p></aside>
    <footer class="cm-bar"></footer>`;
  root.append(btn, hint, marksLayer, ov); document.body.append(root);
  const $ = s => ov.querySelector(s), canvas = $('.cm-room'), ctx = canvas.getContext('2d');
  // nothing that happens over the screen reaches the battle's own handlers (the look, the fire, the touch sticks)
  for (const t of ['pointerdown', 'mousedown', 'touchstart', 'touchmove', 'touchend', 'wheel', 'contextmenu']) ov.addEventListener(t, e => e.stopPropagation(), { passive: t !== 'contextmenu' });
  ov.addEventListener('contextmenu', e => e.preventDefault());

  const W = () => G.world(), army = () => { const p = G.me(); return p ? p.army : null; };
  const bar = () => { const b = T.bar, k = c => `<kbd>${esc(c)}</kbd>`, a = (act, key, word, on) => `<button type="button" data-act="${act}" class="${on ? 'on' : ''}">${key ? k(key) : ''}${esc(word)}</button>`;
    return `<span class="cm-sec">${esc(b.marks)}</span>${a('hold', 'Q', b.hold, C.arm === 'hold')}${a('storm', 'W', b.storm, C.arm === 'storm')}${a('empty', G.touch ? '' : b.emptyKey, b.empty, false)}
      <span class="cm-sec">${esc(b.orders)}</span>${a('cover', 'A', b.cover)}${a('retreat', 'F', b.retreat)}${a('go', 'E', b.go)}
      <span class="cm-sec"></span>${a('undo', 'Ctrl+Z', b.undo)}${a('jump', 'Enter', b.jump, C.pick != null)}${a('close', G.touch ? '' : 'Caps', b.close)}${G.touch ? '' : `<em>${esc(b.chord({ k: keyName(CHORD) }))}</em>`}`; };
  const paintBar = () => { $('.cm-bar').innerHTML = bar(); };
  const whoText = w => T.who({ n: w === 'all' ? 0 : w + 1 });
  function paintRows() {
    const a = army(), w = W(); if (!a || !a.orders) return; const sel = G.P.selected, mine = G.soldier();
    const labelOf = st => { if (!st) return ''; for (let i = C.marks.length - 1; i >= 0; i--) { const m = C.marks[i]; if (m.star === st.i) return ' ' + m.label; } return ''; };
    let h = '';
    for (let t = 0; t < SQUADS; t++) { const m = a.toons[t]; if (!m.length) continue; const live = m.filter(isActive).length, o = a.orders[t];
      h += `<button type="button" class="cm-row${sel === t || sel === 'all' ? ' sel' : ''}${mine && mine.toon === t ? ' me' : ''}" data-t="${t}"><kbd>${esc(keyName(KEY[SQUAD_ACTIONS[t]]))}</kbd><b>${esc(T.squad({ n: t + 1 }))}</b><span>${live}/${m.length}</span><i>${o && o.given ? esc((T.kinds[o.kind] || orderName(o.kind)).toUpperCase() + labelOf(o.star)) : esc(T.idle)}</i></button>`; }
    h += `<button type="button" class="cm-row all${sel === 'all' ? ' sel' : ''}" data-t="all"><kbd>${esc(keyName(KEY.squadAll))}</kbd><b>${esc(T.all)}</b><span>${a.soldiers.filter(isActive).length}/${a.soldiers.length}</span><i></i></button>`;
    $('.cm-rows').innerHTML = h;
    for (const b of ov.querySelectorAll('.cm-groups button')) b.classList.toggle('on', +b.dataset.g === C.group);
    $('.cm-given').innerHTML = C.given.length ? C.given.map(e => `<li><time>${clockText(e.t)}</time>${e.order ? esc(T.line({ who: whoText(e.order.which), what: T.kinds[e.order.kind] || orderName(e.order.kind).toLowerCase(), where: e.label || '' })) : esc(T.markOnly({ m: e.label }))}</li>`).join('') : `<li class="none">${esc(T.none)}</li>`;
    $('.cm-undo').textContent = G.touch ? T.undoTouch : T.undo; $('.cm-leave').textContent = G.touch ? T.leaveTouch : T.leave;
    void w;
  }
  const paint = () => { paintRows(); paintBar(); };

  /* ---- giving orders ---- */
  function send(o, opts = {}) {
    const a = army(), w = W(); if (!a || !w) return; given(C, o, { t: w.time, ...opts, was: before(o, a.orders) }); Q.push(o); G.click(); paint();
  }
  function free(kind) { const o = orderFor(C, G.P.selected, kind, null, W().stars); if (!o) { G.flash(T.noMark); return; } send(o, { mark: kind === 'go' ? lastMark(C) : null }); }
  function undo() { const b = takeBack(C); if (!b) return; for (const o of b.restore) Q.push(o); G.flash(T.back); G.click(); paint(); }
  function pickWho(t) { G.P.selected = t === 'all' ? 'all' : +t; G.toons(); G.click(); paint(); }
  function jump() { if (C.pick == null) { G.flash(T.noPick); return; } const s = W().soldiers[C.pick]; G.ops.push({ op: 'ride', id: C.pick }); C.pick = null; close(true); if (s) G.flash(T.ridden({ n: `${s.toon + 1}-${s.idx + 1}` })); }
  function act(a) { if (a === 'hold' || a === 'storm') C.arm = C.arm === a ? null : a; else if (a === 'empty') C.arm = null; else if (a === 'undo') undo(); else if (a === 'jump') jump(); else if (a === 'close') close(true); else free(a); paintBar(); }
  ov.addEventListener('click', e => { const r = e.target.closest('.cm-row'); if (r) { pickWho(r.dataset.t); return; } const g = e.target.closest('[data-g]'); if (g) { C.group = +g.dataset.g; G.click(); paint(); return; } const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act); });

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
    // each squad's order: a line from its middle to the star it was sent to (dashed for hold and cover, whole with an arrow head for a storm)
    const mids = middles(a);
    for (let t = 0; t < SQUADS; t++) { const o = a.orders && a.orders[t], m = mids[t]; if (!o || !o.given || !o.star || !m) continue; const p0 = proj(m, cw, ch, P1), p1 = proj(o.star.c, cw, ch, P2);
      ctx.save(); ctx.strokeStyle = o.kind === 'retreat' ? k.dim : k.ours; ctx.lineWidth = o.kind === 'storm' ? 3 : 2; ctx.setLineDash(o.kind === 'storm' ? [] : [7, 6]); ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke(); ctx.restore();
      if (o.kind === 'storm') { const an = Math.atan2(p1.y - p0.y, p1.x - p0.x); ctx.fillStyle = k.ours; ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p1.x - 13 * Math.cos(an - 0.45), p1.y - 13 * Math.sin(an - 0.45)); ctx.lineTo(p1.x - 13 * Math.cos(an + 0.45), p1.y - 13 * Math.sin(an + 0.45)); ctx.closePath(); ctx.fill(); } }
    // everyone: theirs red, ours blue, frozen hollow; you a white ring, the one picked for the jump a gold one
    const me = G.soldier();
    for (const s of w.soldiers) { if (s.gone || s.dormant || s.orb) continue; const p = proj(s.rpos || s.pos, cw, ch, P1); if (p.z > 1) continue; const ours = s.army.side === a.side, on = isActive(s), r = ours ? 4 : 3.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); if (on) { ctx.fillStyle = ours ? k.ours : k.enemy; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = k.ink; ctx.stroke(); } else { ctx.lineWidth = 1.2; ctx.strokeStyle = ours ? 'rgba(79,159,216,.55)' : 'rgba(200,67,31,.55)'; ctx.stroke(); }
      if (s === me || s.id === C.pick) { ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.strokeStyle = s === me ? '#fff' : k.gold; ctx.stroke(); } }
    // the squads' badges, at their middles
    const sel = G.P.selected;
    const placed = [];
    for (let t = 0; t < SQUADS; t++) { const m = mids[t]; if (!m) continue; const p = badgeAt(m, cw, ch, placed); const on = sel === t || sel === 'all';
      ctx.fillStyle = on ? k.ours : 'rgba(16,19,22,.85)'; ctx.strokeStyle = k.ours; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(p.x - 11, p.y - 30, 22, 18, 3); ctx.fill(); ctx.stroke();
      label(String(t + 1), p.x, p.y - 21, on ? k.ink : k.ours, 13, true); }
    // the marks: a ring in the group's colour with its label; held, a second ring; stormed, a chevron
    for (const mk of C.marks) { const p = proj(_hit.fromArray(mk.at), cw, ch, P1), g = GROUPS[mk.group].color, o = markOrder(C, mk);
      ctx.lineWidth = 2.5; ctx.strokeStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, 11, 0, Math.PI * 2); ctx.stroke();
      if (o === 'hold') { ctx.beginPath(); ctx.arc(p.x, p.y, 16, 0, Math.PI * 2); ctx.stroke(); }
      if (o === 'storm') { ctx.beginPath(); ctx.moveTo(p.x - 7, p.y + 3); ctx.lineTo(p.x, p.y - 5); ctx.lineTo(p.x + 7, p.y + 3); ctx.stroke(); }
      label(mk.label + (o ? ' ' + (T.kinds[o] || o).toUpperCase() : ''), p.x, p.y - 24, g, 13, true); }
  }
  // a squad's badge over its middle; squads in one place (at the start, all of them at the gate) side by side, not on top of each other
  function badgeAt(m, cw, ch, placed) { const p = proj(m, cw, ch, {}); while (placed.some(q => Math.abs(q.x - p.x) < 24 && Math.abs(q.y - p.y) < 20)) p.x += 26; placed.push(p); return p; }
  function label(t, x, y, c, size = 12, bold = false) { ctx.font = `${bold ? 800 : 700} ${size}px ${css('--display', 'sans-serif')}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(6,18,27,.95)'; ctx.strokeText(t, x, y); ctx.fillStyle = c; ctx.fillText(t, x, y); }

  // what a press on the room hits: a squad's badge, one of your soldiers, a star, or a spot on the plane through the room's middle
  function hitAt(x, y) {
    const w = W(), a = army(), cw = canvas.clientWidth, ch = canvas.clientHeight, P1 = {};
    if (!C.arm) {
      const mids = middles(a), placed = []; for (let t = 0; t < SQUADS; t++) { const m = mids[t]; if (!m) continue; const p = badgeAt(m, cw, ch, placed); if (Math.abs(x - p.x) <= 12 && y >= p.y - 31 && y <= p.y - 11) return { squad: t }; }
      let best = null, bd = 10 * 10; for (const s of a.soldiers) { if (!isActive(s) || s.gone) continue; const p = proj(s.rpos || s.pos, cw, ch, P1), d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = s; } } if (best) return { soldier: best };
    }
    let st = null, bd = Infinity; for (const c of w.cover) { const p = proj(c.c, cw, ch, P1), e = proj(_hit.copy(c.c).add(_v.set(Math.max(c.h.x, c.h.y), 0, 0)), cw, ch, {}), r = Math.max(12, Math.abs(e.x - p.x) * 1.4), d = Math.hypot(p.x - x, p.y - y); if (d < r && d < bd) { bd = d; st = c; } }
    if (st) return { star: st.i, at: st.c.toArray() };
    _r.setFromCamera({ x: x / cw * 2 - 1, y: 1 - y / ch * 2 }, cam); _pl.set(_v.set(0, 1, 0), -view.c.y); if (!_r.ray.intersectPlane(_pl, _hit)) return null;
    const { lo, hi } = view; _hit.x = Math.max(lo.x, Math.min(hi.x, _hit.x)); _hit.z = Math.max(lo.z, Math.min(hi.z, _hit.z)); return { star: -1, at: _hit.toArray() };
  }
  canvas.addEventListener('pointerdown', e => {
    if (!C.open || e.button > 0) return; const r = canvas.getBoundingClientRect(), h = hitAt(e.clientX - r.left, e.clientY - r.top); if (!h) return;
    if (h.squad != null) { pickWho(h.squad); return; } if (h.soldier) { C.pick = h.soldier.id; G.click(); paintBar(); return; }
    const w = W(), m = layMark(C, { star: h.star, at: h.at, t: w.time });
    if (C.arm) { const o = orderFor(C, G.P.selected, C.arm, m, w.stars); if (o) send(o, { mark: m, laid: m }); if (G.touch || !C.armHeld) C.arm = null; } else { marked(C, m, w.time); G.click(); }
    paint();
  });

  /* ---- open and close ---- */
  function open() { if (C.open || !G.can()) return; C.open = true; C.arm = null; C.armHeld = false; C.chord = false; G.keys.clear(); G.unlock(); ov.hidden = false; btn.hidden = true; hint.hidden = true; hintUntil = 0; store.set('cmdSeen', true); G.click(); paint(); }
  function close(relock) { if (!C.open) return; C.open = false; C.arm = null; ov.hidden = true; G.keys.clear(); if (relock) G.lockMouse(); }
  btn.addEventListener('click', e => { e.stopPropagation(); open(); });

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
        if (MARK_KEYS[code]) { if (!e.repeat) { C.arm = MARK_KEYS[code]; C.armHeld = true; paintBar(); } return true; }
        if (e.repeat) return true;
        if (code === 'CapsLock' || code === 'Escape') { close(true); return true; }
        if ((e.ctrlKey || e.metaKey) && code === 'KeyZ') { undo(); return true; }
        if (FREE_KEYS[code]) { free(FREE_KEYS[code]); return true; }
        if (code === 'Tab') { C.group = (C.group + (e.shiftKey ? GROUPS.length - 1 : 1)) % GROUPS.length; G.click(); paint(); return true; }
        if (code === 'Enter' || code === 'NumpadEnter') { jump(); return true; }
        const a = actionOf(code), n = SQUAD_ACTIONS.indexOf(a); if (n >= 0) pickWho(n === SQUADS ? 'all' : n);
        return true; // the rest of the keyboard is nothing while it is open
      }
      if (!G.can()) { C.chord = false; return false; }
      if (e.code === 'CapsLock') { e.preventDefault(); if (!e.repeat) open(); return true; }
      if (e.code === CHORD && !actionOf(CHORD)) { C.chord = true; e.preventDefault(); return true; }
      if (C.chord && FREE_KEYS[e.code]) { e.preventDefault(); if (!e.repeat) free(FREE_KEYS[e.code]); return true; }
      return false;
    },
    keyUp(e) { if (MARK_KEYS[e.code] && C.arm === MARK_KEYS[e.code] && C.armHeld) { C.arm = null; C.armHeld = false; if (C.open) paintBar(); } if (e.code === CHORD) C.chord = false; },
    // how fast the battle runs (a battle of your own: an online room is never stepped here)
    rate(dt) { return clockStep(C, dt, { open: C.open, online: G.online() }); },
    frame(dt) {
      const w = W(), can = G.can();
      if (w !== hintWorld) { hintWorld = w; C.marks.length = 0; C.given.length = 0; C.counts.fill(0); C.pick = null; Q.length = 0; view = null; C.clock = 1; hintUntil = 0; for (const [, t] of tags) t.remove(); tags.clear(); }
      if (C.open && !can) close(false);
      if (Q.length && !G.P.pendingOrder && can) { G.P.pendingOrder = Q.shift(); G.toons(); }
      btn.hidden = !can || C.open;
      if (can && !C.open && !store.get('cmdSeen', false) && !hintUntil) hintUntil = performance.now() + 12000;
      const showHint = can && !C.open && hintUntil > performance.now(); if (hint.hidden === showHint) { hint.hidden = !showHint; hint.textContent = G.touch ? T.hintTouch : T.hint; }
      if (C.open) { draw(); const tm = $('.cm-time b'), x = C.clock.toFixed(2); if (tm.textContent !== T.time({ x })) tm.textContent = T.time({ x }); $('.cm-clock').textContent = clockText(w.time); const a = army(), sig = a && a.orders ? a.orders.map(o => o.kind + (o.given ? 1 : 0) + (o.star ? o.star.i : '')).join() : ''; if ((rowsT += dt) > 0.5 || sig !== C.sig) { rowsT = 0; C.sig = sig; paintRows(); } }
      marksOver(can && !C.open && C.marks.length > 0);
      if (G.mode() === 'hagay' && pctx) drawPic(performance.now());
    },
    openPage, close,
    // for the browser checks: where the stars and your soldiers are on Command Mode's screen, and its state
    probe() { const w = W(), a = army(); if (!w || !a || !C.open) return null; const cw = canvas.clientWidth, ch = canvas.clientHeight, r = canvas.getBoundingClientRect(); aim(w, cw, ch); const at = p => { const q = proj(p, cw, ch, {}); return { x: r.left + q.x, y: r.top + q.y }; };
      return { stars: w.cover.map(st => ({ i: st.i, c: st.c.toArray(), ...at(st.c) })), own: a.soldiers.filter(s => isActive(s) && !s.gone).map(s => ({ id: s.id, toon: s.toon, pilot: s.pilot, ...at(s.rpos || s.pos) })), clock: C.clock, marks: C.marks.map(m => m.label), given: C.given.length, who: G.P.selected }; },
  };
}
