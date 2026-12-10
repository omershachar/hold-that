// The Sandbox panel: the tuning panel (#tune, tunepanel.js) grown into tabs of big tiles while a sandbox battle runs. Spawn, Weapons, Rules (the Feel
// cards themselves, tune.js), World, Scenes; a row at its foot for time, restart and undo; and the look-at card for what is under the crosshair.
// It only asks: every change goes out through host.send (an sbx op) or host.edge (the range's arm and sword), which main.js puts in your next command.
// What a tile sends and what the card says are sandbox.js's, which has no page in it.
import { WORDS } from './words.js';
import { SCENE_LIST, SIZES, FURIES, LEVELS, AHEAD, placeAt, spawnOp, lookOp, lookCard, RACK_ARMS, RACK_SWORDS, rackSend, swordNow, BOARD } from './sandbox.js';
import { STYLE_ORDER } from './keys.js';

const S = WORDS.sbx, $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const TABS = ['spawn', 'weapons', 'rules', 'world', 'scenes'];
// small line drawings, 24 x 24, stroked in the tile's colour
const ICON = {
  spawn: '<path d="M12 5v14M5 12h14"/>', weapons: '<path d="M5 19L18 6l1-3-3 1L3 17"/><path d="M4 15l5 5"/>', rules: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  world: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>', scenes: '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 9h18M8 5l-2 4M13 5l-2 4M18 5l-2 4"/>',
  giant: '<circle cx="12" cy="5" r="3"/><path d="M6 22l2-10h8l2 10M8 12l-3 5M16 12l3 5"/>', bot: '<rect x="5" y="8" width="14" height="11" rx="2"/><path d="M12 4v4"/><circle cx="9.5" cy="13" r="1"/><circle cx="14.5" cy="13" r="1"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>', mover: '<circle cx="12" cy="12" r="5"/><path d="M2 12h3M19 12h3M4 9l-2 3 2 3M20 9l2 3-2 3"/>',
  sword: '<path d="M5 19L18 6l1-3-3 1L3 17"/><path d="M4 15l5 5"/>', twin: '<path d="M4 20L16 8l1-3-3 1L2 18"/><path d="M20 20L8 8 7 5l3 1 12 12"/>',
  gun: '<path d="M3 9h14l3-2v6h-6l-2 6H8l1-6H3z"/>', rifle: '<path d="M2 13h20M2 13v4h4l1-2h5v-2"/><path d="M8 9h8v2H8z"/><path d="M10 11v2M14 11v2"/>', grenade: '<circle cx="12" cy="14" r="6"/><path d="M10 8V5h4v3M14 5h3l1 3"/>', both: '<path d="M3 7h9l2-1v4H9l-1 4H5l1-4H3z"/><path d="M10 21l8-8 1-3-3 1-8 8"/>',
  hold: '<path d="M8 5v14M16 5v14"/>', run: '<path d="M7 4l12 8-12 8z"/>', step: '<path d="M6 5l9 7-9 7z"/><path d="M18 5v14"/>', restart: '<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 3v5h5"/>', undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  save: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 21h16"/>', load: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 21h16"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  freeze: '<path d="M12 2v20M4 6l16 12M20 6L4 18"/>', truth: '<path d="M5 19L17 7"/><circle cx="12" cy="12" r="9" stroke-dasharray="3 3"/>', remove: '<path d="M5 5l14 14M19 5L5 19"/>',
};
const FACE = ['<circle cx="12" cy="12" r="9"/><path d="M8.5 15.5h7"/>', '<circle cx="12" cy="12" r="9"/><path d="M7.5 9l3 1.5M16.5 9l-3 1.5M8 16h8"/>', '<circle cx="12" cy="12" r="9"/><path d="M6.5 8l4.5 2.5M17.5 8L13 10.5M7 15l2 3 2-3 2 3 2-3 2 3"/>'];
const svg = body => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const tile = (attrs, ico, word, on) => `<button type="button" class="sbx-tile" ${attrs}${on != null ? ` aria-pressed="${!!on}"` : ''}>${svg(ico)}<b>${esc(word)}</b></button>`;
const chip = (attrs, word, on) => `<button type="button" class="sbx-chip" ${attrs} aria-pressed="${!!on}">${esc(word)}</button>`;
const GRAVITIES = [0, 7, 14, 28];

// host: world(), me() (your suit), eye(out), dir(out): the camera; send(op), edge(k, v); tuner (the Feel panel, T); restart(), undo(), step(), canUndo(),
// truth() / setTruth(on): the sword lab's overlay and readout; scene() (the id in play), loadScene(id), save(), load(text, name); style() / setStyle(name) / styleOn(); hits (the board, newest first); sideName(side); watch(): the bots' camera
export function makeSandboxPanel(host) {
  const P = { tab: 'spawn', on: false, pick: { size: 1, fury: 1, side: 1, level: 1 }, look: null, lookKey: '', busy: '' };
  let el = null, body = null, foot = null, tabs = null, card = null, fileIn = null;
  const T = host.tuner;
  function build() {
    if (el) return; const r = $('tune'); const head = r.querySelector('.tune-head'); if (!head) return;
    tabs = document.createElement('nav'); tabs.className = 'sbx-tabs'; tabs.setAttribute('role', 'tablist');
    tabs.innerHTML = TABS.map(t => `<button type="button" role="tab" data-tab="${t}">${svg(ICON[t])}<b>${esc(S.tabs[t])}</b></button>`).join('');
    body = document.createElement('div'); body.className = 'sbx-body'; body.id = 'sbxBody';
    foot = document.createElement('div'); foot.className = 'sbx-foot'; foot.id = 'sbxFoot';
    head.after(tabs); tabs.after(body); r.appendChild(foot); el = r;
    fileIn = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json', hidden: true }); fileIn.id = 'sbxFile'; r.appendChild(fileIn);
    fileIn.addEventListener('change', async () => { const f = fileIn.files && fileIn.files[0]; if (!f) return; host.load(await f.text(), f.name); fileIn.value = ''; });
    tabs.addEventListener('click', e => { const b = e.target.closest('button[data-tab]'); if (!b) return; P.tab = b.dataset.tab; render(); });
    body.addEventListener('click', onClick); foot.addEventListener('click', onClick);
    card = document.createElement('div'); card.id = 'sbxLook'; card.hidden = true; document.body.appendChild(card); card.addEventListener('click', onCard);
  }
  // where a spawn goes: ahead along the look, level with your feet (or the eye, with no suit)
  const _e = [0, 0, 0], _d = [0, 0, -1];
  function ahead(d) { host.eye(_e); host.dir(_d); const s = host.me(); return placeAt(_e, _d, d, s ? s.pos.y : _e[1] - 1.5); }
  function onClick(e) {
    const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a, v = b.dataset.v, w = host.world(); if (!a || !w) return;
    if (a === 'size' || a === 'fury' || a === 'side' || a === 'level') { P.pick[a] = +v; return render(); }
    if (a === 'giant') { host.eye(_e); host.dir(_d); host.send(spawnOp.giant(ahead(AHEAD.giant[P.pick.size]), P.pick.size, P.pick.fury, _d)); return; }
    if (a === 'bot') { host.send(spawnOp.bot(ahead(AHEAD.bot), P.pick.side, P.pick.level)); return; }
    if (a === 'target') { host.send(spawnOp.target(ahead(v === 'mover' ? AHEAD.mover : AHEAD.target), v === 'mover')); return; }
    if (a === 'weapon') { host.send(spawnOp.weapon(ahead(AHEAD.weapon))); return; }
    if (a === 'arms' || a === 'sword') { const me = host.me(), x = rackSend(w, me ? me.id : 0, a, a === 'arms' ? v : +v); if (x.edge) host.edge(...x.edge); else host.send(x.op); setTimeout(render, 120); return; }
    if (a === 'style') { host.setStyle(v); return render(); }
    if (a === 'gravity') { host.send({ op: 'gravity', g: +v }); setTimeout(render, 120); return; }
    if (a === 'watch') { host.watch(); return render(); }
    if (a === 'truth') { host.setTruth(!host.truth()); return render(); }
    if (a === 'scene') { host.loadScene(v); return; }
    if (a === 'save') { host.save(); return; }
    if (a === 'load') { fileIn.click(); return; }
    if (a === 'hold') { T.held = !T.held; return renderFoot(); }
    if (a === 'rate') { T.rate = +v; T.held = false; return renderFoot(); }
    if (a === 'step') { if (!T.held) T.held = true; host.step(); return renderFoot(); }
    if (a === 'restart') { host.restart(); return; }
    if (a === 'undo') { host.undo(); return; }
  }
  function onCard(e) {
    const b = e.target.closest('button'); if (!b || !P.look) return; const p = P.look, a = b.dataset.a;
    if (a === 'freeze') host.send(lookOp.freeze(p, b.dataset.v === '1'));
    if (a === 'fury') host.send(lookOp.fury(p, +b.dataset.v));
    if (a === 'level') host.send(lookOp.level(p, +b.dataset.v));
    if (a === 'arm') host.send(lookOp.arm(p, b.dataset.v));
    if (a === 'remove') { host.send(lookOp.remove(p)); P.look = null; card.hidden = true; return; }
    P.lookKey = ''; setTimeout(() => look(P.look), 60);
  }
  function spawnHtml(w) {
    const k = P.pick, range = w.arena === 'range', grav = w.gravity > 0;
    return `<section class="sbx-sec"><h4>${esc(S.giant)}</h4>${grav ? `<div class="sbx-row">${SIZES.map(i => chip(`data-a="size" data-v="${i}"`, S.sizes[i], k.size === i)).join('')}</div>
        <div class="sbx-row">${FURIES.map(i => `<button type="button" class="sbx-chip face" data-a="fury" data-v="${i}" aria-pressed="${k.fury === i}" title="${esc(S.furies[i])}">${svg(FACE[i])}<b>${esc(S.furies[i])}</b></button>`).join('')}</div>
        <div class="sbx-tiles">${tile('data-a="giant" id="sbxGiant"', ICON.giant, `+ ${S.giant}`)}</div>` : `<p class="sbx-note">${esc(S.noGiant)}</p>`}</section>
      <section class="sbx-sec"><h4>${esc(S.bot)}</h4><div class="sbx-row">${[0, 1].map(i => chip(`data-a="side" data-v="${i}" data-side="${i}"`, host.sideName(i), k.side === i)).join('')}</div>
        <div class="sbx-row">${LEVELS.map(i => chip(`data-a="level" data-v="${i}"`, S.levels[i], k.level === i)).join('')}</div>
        <div class="sbx-tiles">${tile('data-a="bot" id="sbxBot"', ICON.bot, `+ ${S.bot}`)}</div></section>
      <section class="sbx-sec"><h4>${esc(range ? S.target : S.weapon)}</h4><div class="sbx-tiles">${range ? tile('data-a="target" data-v="still"', ICON.target, S.still) + tile('data-a="target" data-v="mover"', ICON.mover, S.mover) : ''}${tile('data-a="weapon"', ICON.sword, `+ ${S.weapon}`)}</div></section>
      <p class="sbx-note">${esc(S.place)}</p>`;
  }
  function weaponsHtml(w) {
    const len = swordNow(w), hits = host.hits;
    return `<section class="sbx-sec"><div class="sbx-tiles">${RACK_ARMS.map(x => tile(`data-a="arms" data-v="${x.id}"`, ICON[x.icon], S.arms[x.id])).join('')}</div></section>
      <section class="sbx-sec"><h4>${esc(S.sword)}</h4><div class="sbx-row lens">${RACK_SWORDS.map(v => `<button type="button" class="sbx-chip len" data-a="sword" data-v="${v}" aria-pressed="${Math.abs(len - v) < 0.01}"><i style="--l:${(v / 15 * 100).toFixed(0)}%"></i><b>${v} m</b></button>`).join('')}</div></section>
      ${host.styleOn() ? `<section class="sbx-sec"><h4>${esc(S.style)}</h4><div class="sbx-row">${STYLE_ORDER.map(st => chip(`data-a="style" data-v="${st}"`, S.styles[st], host.style() === st)).join('')}</div></section>` : ''}
      <section class="sbx-sec"><h4>${esc(S.hits)}</h4><div id="sbxHits">${hitsHtml(hits)}</div></section>`;
  }
  const hitsHtml = hits => hits.length ? `<table class="sbx-hits"><tr>${S.hitHead.split('|').map(h => `<th>${esc(h)}</th>`).join('')}</tr>${hits.slice(0, BOARD).map(h => `<tr><td>${esc(h.what)}</td><td>${esc(h.where)}</td><td>${esc(h.speed)}</td><td data-bite="${esc(h.bite)}">${esc(h.bite)}</td><td>${esc(h.result)}</td></tr>`).join('')}</table>` : `<p class="sbx-note">${esc(S.noHits)}</p>`;
  function worldHtml(w) {
    const g = w.gravity, n = counts(w);
    return `<section class="sbx-sec"><h4>${esc(S.gravity)}</h4><div class="sbx-row">${GRAVITIES.map((v, i) => chip(`data-a="gravity" data-v="${v}"`, `${S.gravities[i]} · ${v}`, Math.abs(g - v) < 0.01)).join('')}</div></section>
      <section class="sbx-sec"><div class="sbx-tiles">${tile('data-a="watch"', ICON.eye, S.watch, host.watching())}${tile('data-a="truth" id="sbxTruth"', ICON.truth, S.truth, host.truth())}</div></section><p class="sbx-note" id="sbxCount">${esc(S.count(n))}</p>`;
  }
  function scenesHtml() {
    const now = host.scene(), groups = [];
    for (const s of SCENE_LIST) { let g = groups.find(x => x.id === s.group); if (!g) groups.push(g = { id: s.group, list: [] }); g.list.push(s); }
    return `<section class="sbx-sec"><div class="sbx-tiles">${tile('data-a="save" id="sbxSave"', ICON.save, S.save)}${tile('data-a="load" id="sbxLoad"', ICON.load, S.load)}</div></section>`
      + groups.map(g => `<section class="sbx-sec"><h4>${esc(g.id)}</h4><div class="sbx-scenes">${g.list.map(s => `<button type="button" class="sbx-scene" data-a="scene" data-v="${esc(s.id)}" aria-pressed="${s.id === now}">${esc(s.title)}</button>`).join('')}</div></section>`).join('');
  }
  const counts = w => { let bots = 0, targets = 0; for (const s of w.soldiers) if (!s.gone && s.pilot == null) { if (s.army && s.army.name === 'Targets') targets++; else bots++; } return { giants: (w.giants || []).filter(g => !g.gone && !g.dead).length, bots, targets, tick: w.tick }; };
  function renderFoot() {
    if (!foot) return;
    foot.innerHTML = `<div class="sbx-time">${tile('data-a="hold" id="sbxHold"', T.held ? ICON.run : ICON.hold, T.held ? S.run : S.hold, T.held)}${chip('data-a="rate" data-v="0.5"', S.half, !T.held && T.rate === 0.5)}${chip('data-a="rate" data-v="0.25"', S.quarter, !T.held && T.rate === 0.25)}${tile('data-a="step" id="sbxStep"', ICON.step, S.step)}
      ${tile('data-a="restart" id="sbxRestart"', ICON.restart, S.restart)}${tile(`data-a="undo" id="sbxUndo"${host.canUndo() ? '' : ' disabled'}`, ICON.undo, S.undo)}</div>${P.busy ? `<p class="sbx-note">${esc(P.busy)}</p>` : ''}`;
  }
  function render() {
    if (!P.on) return; build(); const w = host.world(); if (!w || !body) return;
    el.querySelector('.tune-head h2').textContent = S.heading;
    for (const b of tabs.querySelectorAll('button')) b.setAttribute('aria-selected', String(b.dataset.tab === P.tab));
    const rules = P.tab === 'rules'; for (const id of ['tuneDock', 'tuneSets']) $(id).hidden = !rules; el.querySelector('.ctl').hidden = true; body.hidden = rules;
    body.dataset.tab = P.tab; body.innerHTML = rules ? '' : P.tab === 'spawn' ? spawnHtml(w) : P.tab === 'weapons' ? weaponsHtml(w) : P.tab === 'world' ? worldHtml(w) : scenesHtml();
    renderFoot();
  }
  // the sandbox side of the panel on or off: on while a sandbox battle runs and the panel is open, off (the plain Feel panel) otherwise
  P.show = on => { P.on = !!on; if (on) return render(); if (!el) return; tabs.hidden = true; body.hidden = true; foot.hidden = true; card.hidden = true; $('tuneDock').hidden = false; $('tuneSets').hidden = false; el.querySelector('.ctl').hidden = false; el.querySelector('.tune-head h2').textContent = WORDS.tune.heading; };
  P.render = () => { if (P.on && el) { tabs.hidden = false; foot.hidden = false; render(); } };
  P.hit = () => { if (P.on && P.tab === 'weapons') { const h = $('sbxHits'); if (h) h.innerHTML = hitsHtml(host.hits); } };
  P.tick = () => { if (!P.on || !body) return; const c = $('sbxCount'); if (c) c.textContent = S.count(counts(host.world())); renderFoot(); }; // (after an op: Undo may have something to take back now)
  P.setBusy = t => { P.busy = t || ''; renderFoot(); };
  // the look-at card: what is under the crosshair, and what can be done to it. Redrawn only when the thing or its state changes
  function look(pick) {
    const w = host.world(); P.look = pick ? { kind: pick.kind, id: pick.id } : null; if (!card) return;
    const c = pick && P.on ? lookCard(w, pick) : null; if (!c) { card.hidden = true; P.lookKey = ''; return; }
    const key = `${c.kind}${c.id}${c.frozen}${c.fury}${c.level}`; if (key === P.lookKey && !card.hidden) return; P.lookKey = key;
    const L = S.look;
    card.dataset.kind = c.kind;
    card.innerHTML = `<b class="sbx-name">${esc(c.name)}</b><div class="sbx-row">${chip(`data-a="freeze" data-v="${c.frozen ? 0 : 1}"`, c.frozen ? L.thaw : L.freeze, c.frozen)}${c.pilot ? '' : chip('data-a="remove"', L.remove, false)}</div>
      ${c.verbs.includes('fury') ? `<div class="sbx-row">${FURIES.map(i => `<button type="button" class="sbx-chip face" data-a="fury" data-v="${i}" aria-pressed="${c.fury === i}" title="${esc(S.furies[i])}">${svg(FACE[i])}<b>${esc(S.furies[i])}</b></button>`).join('')}</div>` : ''}
      ${c.verbs.includes('level') ? `<div class="sbx-row">${LEVELS.map(i => chip(`data-a="level" data-v="${i}"`, S.levels[i], (c.level ?? 1) === i)).join('')}</div>` : ''}
      ${c.verbs.includes('arm') ? `<div class="sbx-row"><span class="sbx-k">${esc(L.give)}</span>${RACK_ARMS.filter(x => ['twin', 'blades', 'guns'].includes(x.id)).map(x => `<button type="button" class="sbx-chip" data-a="arm" data-v="${x.id}" title="${esc(S.arms[x.id])}">${svg(ICON[x.icon])}</button>`).join('')}</div>` : ''}`;
    card.hidden = false;
  }
  P.look = null; P.lookAt = look;
  return P;
}
