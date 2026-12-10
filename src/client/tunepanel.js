// The tuning: a battle of your own in a room with gravity, its numbers changed (tune.js holds the knobs, the cards and what the numbers
// come to; this is the page). One body of cards on the right side of the screen (F2) with the battle in view and running, where it can
// also hold the battle, slow it, and watch the bots with the game's watching camera. Settings has no tuning in it.
// The sets fold at the panel's foot: the built-in sets and the saved ones as tiles (presets.js keeps them and the default).
// What it writes: the running world's gravity and the bots' levels (edits of the world), and
// numbers of the rules' data tables (GRAV, LINE, TRIM, BOT_FOREST, GIANT, STRIKE, TUCK, the two clash rules of TUNE, and the giants' counts in FOREST, WILDS, DEEPWOOD) in this page's copy of the rules,
// and the running world's giants' arms (the reach). Every write is told to the
// listeners (the workbench records them on their tick). A battle it may not tune (weightless, online, the title's) gets the rules' own numbers.
import { GRAV, LINE, TRIM, PUSH_MAX, GIANT, FOREST, WILDS, DEEPWOOD, STRIKE, TUCK, SHOT, TUNE } from '../sim/index.js';
import { BOT_FOREST } from '../sim/forestbot.js'; // not on the sim's public surface yet: index.js would need to export it
import { store } from './settings.js';
import { WORDS } from './words.js';
import { KNOBS, CARDS, PRESETS, CARD_PRESETS, benchLink, knob, knobDefaults, setTable, sayValue, fullSet, onlyChanged, applyPreset, presetOf, SAY, hurtFalls, HURT_TOP, TIER_WORD, BODY, LEVEL_WORD,
  knobLine, botRow, newScore, tally, ropeRun, giantBase, giantWrites, knobPct, knobMarks, knobTicks, dropFor, FURY_CARDS, FURY_SAY, perchRate, jumpRise, cardOn, inForce } from './tune.js';
import { makePresets, tileBars } from './presets.js';
import { KEY } from './keys.js';

const TABLES = { GRAV, LINE, TRIM, BOT_FOREST, GIANT, FOREST, WILDS, DEEPWOOD, STRIKE, TUCK, SHOT, TUNE };
const GIANT_DEF = giantBase(GIANT, { FOREST: FOREST.giants, WILDS: WILDS.giants, DEEPWOOD: DEEPWOOD.giants }); // the rules' own, copied before any knob writes them
const BOT_DEF = Object.fromEntries(Object.entries(BOT_FOREST).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, [...v]]));
export const DEF = knobDefaults({ GRAV, LINE, TRIM, PUSH_MAX, BOT_FOREST, GIANT, STRIKE, TUCK, SHOT, TUNE });
export const PRESET = makePresets(store);
const W = WORDS.tune, F = WORDS.feel, PW = WORDS.presets, $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const SPEEDS = [1, 0.5, 0.25], trim2 = v => String(+v.toFixed(2));
// each card's mark, and a knob's own where one says more than its card's: small line drawings (24 x 24, stroked in the card's colour; the colours are style.css's, by data-card)
const ICON = {
  fall: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 20h16"/>',
  ropes: '<path d="M4 20L16 6"/><path d="M14 4h6v6"/><circle cx="4" cy="20" r="1.5"/>',
  gas: '<rect x="7" y="4" width="10" height="17" rx="2"/><path d="M10 2h4M7 14h10"/>',
  hurt: '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>',
  roll: '<path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M17 2v4h-4"/>',
  swords: '<path d="M5 19L18 6l1-3-3 1L3 17"/><path d="M4 15l5 5M3 21l2-2"/>',
  tuck: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  giants: '<circle cx="12" cy="6" r="3.5"/><path d="M5 22l2-9h10l2 9M7 13l-3 4M17 13l3 4"/>',
  bots: '<rect x="5" y="8" width="14" height="11" rx="2"/><path d="M12 4v4"/><circle cx="9.5" cy="13" r="1"/><circle cx="14.5" cy="13" r="1"/>',
  up: '<path d="M12 20V6M7 11l5-5 5 5"/><path d="M4 21h16"/>', walk: '<circle cx="12" cy="4.5" r="2"/><path d="M12 7v6l-3 8M12 13l3 8M8 10h8"/>',
  air: '<path d="M3 8h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 18h7"/>', speed: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l5-6"/>',
  reach: '<path d="M3 12h18M3 8v8M21 8v8"/>', clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M10 2h4"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', hand: '<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7c-3 0-5-2-6-4l-2-4"/>',
  tree: '<path d="M12 22V12M12 3l6 9H6z"/>', count: '<circle cx="7" cy="8" r="2.5"/><circle cx="17" cy="8" r="2.5"/><path d="M3 20l2-7h4l2 7M13 20l2-7h4l2 7"/>',
  percent: '<path d="M5 19L19 5"/><circle cx="7" cy="7" r="2"/><circle cx="17" cy="17" r="2"/>',
};
// which drawing a knob gets: its own where it has one, else its card's
const KNOB_ICON = { jump: 'up', walk: 'walk', air: 'air', airmax: 'air', soft: 'speed', hard: 'speed', landSpeed: 'speed', rope: 'reach', near: 'reach', landFrom: 'reach', rollGround: 'reach', sword: 'reach', cruise: 'up',
  refire: 'clock', miss: 'clock', stagger: 'clock', reelFor: 'clock', rollBefore: 'clock', rollAfter: 'clock', rollLock: 'clock', rollTicks: 'clock', rollSmall: 'clock', rollCd: 'clock', hold: 'hand', tapTicks: 'clock', clashWindow: 'clock', cutWindup: 'clock', early: 'clock',
  sight: 'eye', sprint: 'speed', reach2: 'reach', fell: 'tree', count: 'count', rollKeep: 'percent', commit: 'percent', feint: 'percent', limb: 'speed', decide: 'speed', fly: 'speed', giantCut: 'speed', rollMost: 'speed', shotKick: 'speed', shotMg: 'speed', shotM24: 'speed', shotMgSpin: 'percent', shotSpin: 'percent', tuckLift: 'up' };
const icon = id => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[id] || ''}</svg>`;
const knobIcon = k => icon(k.key === 'reach' ? 'reach' : KNOB_ICON[k.key] || k.card);

// host: what the game gives the panel. world(), ok() (may this battle be tuned: yours, in a room with gravity), own() (is it yours, with gravity or without: the cards used without it are tune.js's WEIGHTLESS_CARDS; ok() when not given), panel() (may the side panel open: a sandbox's may, weightless too; ok() when not given), sideName(side), and the viewer: watching(), watch(on), next(d), free(), freeOn()
export function makeTuner(host) {
  const T = { vals: {}, now: { ...DEF }, open: false, card: 'fall', held: false, rate: 1, score: newScore(), listeners: [], built: false, def: DEF, el: null, pick: null };
  const tell = ev => { for (const f of T.listeners) try { f(ev); } catch (e) { console.error(e); } };
  const bots = (w, side) => { const mine = new Set(w.pilots.map(p => p.soldier)); return w.soldiers.filter(m => m.ai && !mine.has(m) && m.army.side === side); };
  // where this battle is: yours or not, with gravity or not (tune.js cardOn)
  const where = () => { const ok = host.ok(); return { own: host.own ? host.own() : ok, gravity: ok }; };
  // write what differs from what is in force: all of it into tables, the world and the bots when this battle may be tuned, the shield's alone in a weightless battle of your own, else the rules' own
  function apply(force = false) {
    const w = host.world(), ok = host.ok(), want = inForce(T.vals, DEF, where());
    for (const k of KNOBS) { const v = want[k.key], [t, f] = k.at.split('.'); if (!force && T.now[k.key] === v) continue;
      if (t === 'world') { if (ok && w) { w.gravity = v; tell({ t: 'edit', pairs: [['gravity', v]] }); } else continue; }
      else if (t === 'bots') { if (!ok || !w) continue; const pairs = []; for (const m of bots(w, +f)) { m.ai.level = v === DEF[k.key] ? undefined : v; pairs.push([`soldiers.${m.id}.ai.level`, m.ai.level]); } if (pairs.length) tell({ t: 'edit', pairs }); }
      else if (k.at === 'giant.reach') { if (!ok || !w) continue; const pairs = []; for (const g of w.giants || []) { g.L = g.kind.arm * g.h * v; pairs.push([`giants.${g.i}.L`, g.L]); } if (pairs.length) tell({ t: 'edit', pairs }); } // each giant's arms, from what it was built with
      else if (k.at === 'giant.count') { /* written only while a world of your own is built: prepare() */ }
      else if (t === 'giant') { for (const [path, x] of giantWrites(k.key, v, GIANT_DEF)) if (setTable(TABLES, path, x) !== undefined) tell({ t: 'table', path, v: x }); }
      else if (t === 'BOT_FOREST') botRow(k, v, BOT_DEF[f]).forEach((x, i) => { if (setTable(TABLES, `${k.at}.${i}`, x) !== undefined) tell({ t: 'table', path: `${k.at}.${i}`, v: x }); });
      else if (setTable(TABLES, k.at, v) !== undefined) tell({ t: 'table', path: k.at, v });
      T.now[k.key] = v; }
  }
  // just before a battle of your own is built: how many giants it gets (the maps' counts), put back to the rules' own once it is built (battle()),
  // so a world built from anything else (a room on a server, whose mirror must match it box for box) never sees them
  const counts = v => { for (const [path, x] of giantWrites('count', v, GIANT_DEF)) setTable(TABLES, path, x); };
  T.prepare = () => counts(T.vals.count ?? 1);
  // a new battle: tuned with the set in force if it may be, else the rules' own (only rewritten when something was changed)
  T.battle = () => { counts(1); T.score = newScore(); T.held = false; T.rate = 1; for (const k of KNOBS) if (k.at === 'world.gravity' || k.at.startsWith('bots.') || k.at === 'giant.reach') T.now[k.key] = DEF[k.key]; // a new world has its own gravity, bots and giants
    const w = host.world(); if (w && host.ok() && w.gravity !== DEF.g) T.now.g = w.gravity;
    apply(); if (!(host.panel ? host.panel() : host.ok()) && T.open) T.close(); render(); };
  // the whole changed set, from code (the workbench, a preset, a saved set) or from the panel
  T.set = (vals, from = 'code') => { const next = onlyChanged(fullSet(vals, DEF), DEF); if (JSON.stringify(next) === JSON.stringify(T.vals)) return; T.vals = next; apply(); render(); if (from === 'ui') tell({ t: 'change', vals: { ...T.vals } }); };
  T.values = () => ({ ...T.now });
  T.ok = () => host.ok();
  T.listen = fn => { T.listeners.push(fn); return () => { T.listeners = T.listeners.filter(f => f !== fn); }; };
  // round every tick of this page's own world: while you watch, the score (the jump is GRAV.jump now, a rule like the rest)
  T.before = () => {};
  T.after = (w, pilot) => {
    if (host.ok()) { const side = id => w.soldiers[id] ? w.soldiers[id].army.side : -1; let n = 0; for (const e of w.events) if (e.type === 'freeze' || e.type === 'out') { tally(T.score, e, side); n++; } if (n && T.open) drawScore(); } };

  // --- the page: the side panel (#tune: its head, the battle's controls) and the cards' body, moved between it and Settings → Feel ---
  const side = () => $('tune');
  // put the cards where they are shown: the side panel, or a host in Settings
  T.mount = parent => { build(); if (T.el.parentElement !== parent) parent.appendChild(T.el); render(); };
  T.openPanel = () => { if (!(host.panel ? host.panel() : host.ok())) return false; T.open = true; { const wh = where(); if (wh.own && !cardOn(T.card, wh)) T.card = (CARDS.find(c => cardOn(c.id, wh)) || {}).id || T.card; } build(); T.mount($('tuneDock')); side().hidden = false; document.body.classList.add('tuning'); render(); const f = T.el.querySelector('.tune-tabs [aria-selected="true"]'); if (f) f.focus({ preventScroll: true }); return true; };
  T.close = () => { if (!T.open) return; T.open = false; side().hidden = true; document.body.classList.remove('tuning'); if (host.watching() && T.watched) host.watch(false); T.watched = false; T.held = false; T.rate = 1; host.closed && host.closed(); };
  // a slider over its own scale: the scale lines up with the slider's travel (inset half a thumb each side), filled to the value in the card's colour,
  // the rules' own value a notch, known speeds and round numbers marked on it. Its icon and short name; its long name and what it does in a tooltip
  const tick = (k, t) => `<i class="tick" style="left:${t.at.toFixed(1)}%"><b>${k.show === 's60' ? trim2(t.v / 60) : trim2(t.v)}</b></i>`;
  const tip = text => `<span class="tip" role="tooltip">${esc(text)}</span>`;
  const row = k => `<label class="tk" data-k="${k.key}" data-at="${esc(k.tip)}"><span class="tk-l">${knobIcon(k)}<i class="dot" aria-hidden="true"></i>${esc(F.names[k.key] || k.label)}</span><output></output>
    <span class="tk-sc${knobTicks(k).length ? ' ticked' : ''}" aria-hidden="true"><span class="in"><i class="fill"></i>${knobTicks(k).map(t => tick(k, t)).join('')}<span class="marks"></span><i class="def" style="left:${knobPct(k, DEF[k.key]).toFixed(1)}%"></i></span></span>
    <input type="range" min="${k.min}" max="${k.max}" step="${k.step}" aria-label="${esc(F.names[k.key] || k.label)}">${tip(k.label)}</label>`;
  // the giants' fury as three faces, the one in force lit; a face sets the fury to its own
  const FACE = ['<circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1"/><circle cx="15" cy="10" r="1"/><path d="M8.5 15.5h7"/>',
    '<circle cx="12" cy="12" r="9"/><path d="M7.5 9l3 1.5M16.5 9l-3 1.5"/><path d="M7.5 14.5h9v2.5h-9z"/><path d="M10 14.5v2.5M12 14.5v2.5M14 14.5v2.5"/>',
    '<circle cx="12" cy="12" r="9"/><path d="M6.5 8l4.5 2.5M17.5 8L13 10.5"/><path d="M6.5 13.5l2 4 1.75-3 1.75 3 1.75-3 1.75 3 2-4z"/>'];
  const furyHtml = () => `<div class="fury" role="group" aria-label="${esc(knob('fury').label)}">${FURY_CARDS.map(f => `<button type="button" data-fury="${f.v}" title="${esc(FURY_SAY[f.v])}"><svg viewBox="0 0 24 24" aria-hidden="true">${FACE[f.v]}</svg><b>${f.word}</b></button>`).join('')}</div>`;
  const seg = (cls, list) => `<div class="seg wrap ${cls}">${list.map(p => `<button type="button" data-p="${p.id}">${esc(p.label)}</button>`).join('')}</div>`;
  function cardHtml(c) {
    const ks = KNOBS.filter(k => k.card === c.id), main = ks.filter(k => !k.more && !(c.id === 'hurt' && k.key !== 'stagger') && !k.at.startsWith('bots.') && !(c.id === 'giants' && k.key === 'fury')), more = ks.filter(k => k.more);
    let vis = '';
    if (c.id === 'hurt') vis = `<div class="hbar" id="tuneHurt"><div class="hzones"><i data-z="0"></i><i data-z="1"></i><i data-z="2"></i><i data-z="3"></i></div><div class="hfalls"></div>
      ${['hurt', 'hurtLegs', 'hurtFull'].map((key, i) => `<input type="range" class="hm" data-k="${key}" data-z="${i + 1}" min="0" max="${HURT_TOP}" step="0.5" aria-label="${esc(knob(key).label)}" title="${esc(knob(key).label)}">`).join('')}</div>
      <div class="hscale"><span>0</span><span>${HURT_TOP / 2} m/s</span><span>${HURT_TOP}</span></div><div class="hlegend"><span data-z="0"><i></i>${esc(TIER_WORD[0])} <b data-v="safe"></b></span>${['hurt', 'hurtLegs', 'hurtFull'].map((key, i) => `<span data-z="${i + 1}"><i></i>${esc(TIER_WORD[i + 1])} <b data-v="${key}"></b></span>`).join('')}</div>`;
    if (c.id === 'giants') vis = furyHtml();
    if (c.id === 'swords') vis = `<svg class="sword" id="tuneSword" viewBox="0 0 180 64" role="img" aria-label="The body and the sword to scale"></svg>`;
    if (c.id === 'ropes' || c.id === 'gas' || c.id === 'fall' || c.id === 'roll' || c.id === 'tuck') vis = `<div class="meters" id="tuneMeters-${c.id}"></div>`;
    // which side is stronger: three small buttons between the side columns, an arrow to the stronger (CARD_PRESETS.bots)
    if (c.id === 'bots') vis = `<div class="seg side-strong cp" role="group">${['kestrel', 'even', 'condor'].map(id => `<button type="button" data-p="${id}" title="${esc(CARD_PRESETS.bots.find(p => p.id === id).label)}" aria-label="${esc(CARD_PRESETS.bots.find(p => p.id === id).label)}">${F.strong[id]}</button>`).join('')}</div><div class="sides">${[0, 1].map(side => `<div class="side" data-side="${side}"><b class="sname"></b>${seg('lv', LEVEL_WORD.map((l, i) => ({ id: String(i), label: l })))}</div>`).join('')}</div>
      <div class="watchbox"><button type="button" class="btn ghost" id="tuneWatch">${W.watch}</button><span class="row" id="tuneWatchCtl"><button type="button" data-w="-1">&#9664; ${W.prev}</button><button type="button" data-w="1">${W.next} &#9654;</button><button type="button" data-w="free">${W.free}</button></span></div>`;
    // the picture first, and what the numbers come to in its tooltip (the say line)
    return `<section class="tune-card" data-card="${c.id}">${head(c.id, F.cards[c.id] || c.title)}<div class="tc-b" hidden><p class="tc-off" hidden>${esc(F.cardOff)}</p><div class="pic" tabindex="0">${vis}<p class="say tip" role="tooltip" aria-live="polite"></p></div>${main.map(row).join('')}
      ${more.length ? `<details class="more"><summary>${esc(F.advanced)} <small>${more.length}</small></summary>${more.map(row).join('')}</details>` : ''}</div></section>`;
  }
  // a card's head: a button that folds it open or shut (its icon, its name, how many of its numbers are changed), and its own Reset
  const head = (id, title) => `<header><button type="button" class="tc-h" data-open="${id}" aria-expanded="false">${icon(id)}<h3>${esc(title)}</h3><span class="n"></span><i class="chev" aria-hidden="true"></i></button><button type="button" class="tbtn tc-reset" data-reset="${id}" hidden title="${esc(F.reset)}">&#8634;</button></header>`;
  function build() {
    if (T.built) return; T.built = true; const r = side();
    // the side panel's own: its head (Feel, Done), the battle's speed, the score while you watch, and a place for the cards
    r.classList.add('tunebox');
    r.innerHTML = `<div class="tune-head"><h2>${esc(W.heading)}</h2><button type="button" class="btn" id="tuneClose">${W.done}</button></div>
      <div class="ctl"><button type="button" class="tbtn" id="tuneHold"></button>${seg('spd', SPEEDS.map((s, i) => ({ id: String(s), label: W.speed.split('|')[i] })))}</div>
      <div class="score" id="tuneScore" hidden></div><div id="tuneDock"></div><details class="more tune-sets" id="tuneSets"><summary>${esc(PW.heading)}</summary><div id="presetHost"></div></details>`;
    T.el = document.createElement('div'); T.el.className = 'tune-body';
    T.el.innerHTML = `<div class="tune-tabs" role="tablist">${CARDS.map(c => `<button type="button" role="tab" data-c="${c.id}" data-card="${c.id}">${icon(c.id)}${esc(F.cards[c.id] || c.title)}<i class="dot" aria-hidden="true"></i></button>`).join('')}</div>
      ${CARDS.map(cardHtml).join('')}`;
    const el = T.el;
    el.addEventListener('input', e => { const l = e.target.closest('[data-k]'); if (!l || l.tagName !== 'LABEL' && !l.classList.contains('hm')) return; const key = l.dataset.k, k = knob(key), inp = l.tagName === 'INPUT' ? l : l.querySelector('input');
      let v = Math.min(k.max, Math.max(k.min, +inp.value));
      if (l.classList.contains('hm')) { const cur = fullSet(T.vals, DEF); if (key === 'hurt') v = Math.min(v, cur.hurtLegs - 0.5); if (key === 'hurtLegs') v = Math.max(cur.hurt + 0.5, Math.min(v, cur.hurtFull - 0.5)); if (key === 'hurtFull') v = Math.max(v, cur.hurtLegs + 0.5); }
      T.set({ ...T.vals, [key]: v }, 'ui'); });
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.c) { T.card = b.dataset.c; render(); const sec = el.querySelector(`.tune-card[data-card="${T.card}"]`); if (sec) sec.scrollIntoView({ block: 'nearest' }); return; }
      if (b.dataset.open) { T.card = T.card === b.dataset.open ? null : b.dataset.open; return render(); }
      if (b.dataset.reset) return T.set(applyPreset(T.vals, 'built', b.dataset.reset), 'ui');
      if (b.dataset.fury != null) return T.set({ ...T.vals, fury: +b.dataset.fury }, 'ui');
      const s = b.closest('.seg');
      if (s && s.classList.contains('cp')) return T.set(applyPreset(T.vals, b.dataset.p, 'bots'), 'ui');
      if (s && s.classList.contains('lv')) { const sd = +b.closest('.side').dataset.side; return T.set({ ...T.vals, [sd ? 'botsC' : 'botsK']: +b.dataset.p }, 'ui'); }
      if (b.id === 'tuneWatch') { const on = !host.watching(); if (host.watch(on) === on) { T.watched = on; if (on) T.score = newScore(); } return render(); }
      if (b.dataset.w) { if (b.dataset.w === 'free') host.free(); else host.next(+b.dataset.w); return render(); }
    });
    r.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || T.el.contains(b)) return;
      if (b.id === 'tuneClose') return T.close();
      if (b.id === 'tuneHold') { T.held = !T.held; return render(); }
      const s = b.closest('.seg'); if (s && s.classList.contains('spd')) { T.rate = +b.dataset.p; return render(); } });
    // Esc or the panel's key (F2 unless rebound) closes the side panel, even with a slider in hand (the game's own keys pass a focused field by)
    r.addEventListener('keydown', e => { if (e.code === 'Escape' || e.code === KEY.tune) { e.preventDefault(); e.stopPropagation(); T.close(); } });
    T.mount($('tuneDock')); T.presets($('presetHost'));
  }
  function drawScore() { const el = $('tuneScore'); if (!el) return; el.hidden = !host.watching(); if (el.hidden) return;
    el.innerHTML = `<span class="tl">${W.score}</span><table><tr><th></th>${W.scoreRow.split('|').map(h => `<th>${h}</th>`).join('')}</tr>${[0, 1].map(s => `<tr data-side="${s}"><th>${esc(host.sideName(s))}</th><td>${T.score[s].hits}</td><td>${T.score[s].downs}</td><td>${T.score[s].fell}</td></tr>`).join('')}</table>`; }
  // the swords card's drawing: a body 2.1 m tall standing on the ground, the sword held out level from the hand, and the rules' own length dashed
  function drawSword(cur) { const px = 18, g = 58, x0 = 14, hand = g - 1.3 * px, s = $('tuneSword'); if (!s) return;
    s.innerHTML = `<line x1="0" y1="${g}" x2="180" y2="${g}" class="gr"/><rect x="${x0 - 6}" y="${g - BODY * px}" width="12" height="${BODY * px}" rx="6" class="bd"/><circle cx="${x0}" cy="${g - BODY * px + 5}" r="5" class="hd"/>
      <line x1="${x0 + 4}" y1="${hand}" x2="${x0 + 4 + DEF.sword * px}" y2="${hand}" class="was"/><line x1="${x0 + 4}" y1="${hand}" x2="${x0 + 4 + cur.sword * px}" y2="${hand}" class="sw"/>
      <text x="${x0 + 8 + cur.sword * px}" y="${hand + 4}">${cur.sword} m</text><text x="${x0 + 10}" y="${g - 3}" class="sm">${BODY} m</text>`; }
  // bars on one scale: what the card's numbers come to side by side (seconds unless a unit is given); a bar with its own top is on its own scale
  function drawMeters(id, list, unit = 's') { const el = $('tuneMeters-' + id); if (!el) return; const top = Math.max(...list.map(m => m.v), 0.1) * 1.1;
    el.innerHTML = list.map(m => `<div class="meter"><span>${esc(m.label)}</span><i style="--w:${Math.min(100, m.v / (m.top || top) * 100).toFixed(1)}%" class="${m.cls || ''}"></i><b>${m.v.toFixed(m.unit === '%' ? 0 : 1)} ${m.unit || unit}</b></div>`).join(''); }
  function render() {
    renderPresets(); const r = T.el; if (!r || !T.built) return; const cur = fullSet(T.vals, DEF);
    for (const b of r.querySelectorAll('.tune-tabs button')) { const on = b.dataset.c === T.card; b.setAttribute('aria-selected', String(on)); b.classList.toggle('set', KNOBS.some(k => k.card === b.dataset.c && T.vals[k.key] != null)); }
    // a card this battle does not use (a weightless battle of your own uses the shield's only): struck through on its tab, and said in the card
    const wh = where(), unused = id => wh.own && !cardOn(id, wh);
    for (const b of r.querySelectorAll('.tune-tabs button')) { const off = unused(b.dataset.c); b.classList.toggle('off', off); if (off) b.title = F.cardOff; else b.removeAttribute('title'); }
    for (const c of r.querySelectorAll('.tune-card')) { const on = c.dataset.card === T.card; c.classList.toggle('off', unused(c.dataset.card)); c.querySelector('.tc-off').hidden = !unused(c.dataset.card); c.classList.toggle('open', on); c.querySelector('.tc-b').hidden = !on; c.querySelector('.tc-h').setAttribute('aria-expanded', String(on)); }
    const hold = $('tuneHold'); if (hold) { hold.textContent = T.held ? W.held : W.run; hold.setAttribute('aria-pressed', String(T.held)); }
    for (const b of side().querySelectorAll('.spd button')) b.setAttribute('aria-pressed', String(+b.dataset.p === T.rate));
    for (const el of r.querySelectorAll('label.tk')) { const k = knob(el.dataset.k), v = cur[k.key], set = T.vals[k.key] != null, inp = el.querySelector('input');
      if (document.activeElement !== inp || +inp.value !== v) inp.value = v; el.querySelector('output').textContent = sayValue(k, v, DEF[k.key]); el.classList.toggle('set', set);
      el.style.setProperty('--p', knobPct(k, v).toFixed(1) + '%'); const mk = el.querySelector('.marks'); if (mk) mk.innerHTML = knobMarks(k, cur).map(m => `<i class="mark${m.at > 85 ? ' r' : m.at < 15 ? ' l' : ''}" style="left:${m.at.toFixed(1)}%"><b>${esc(m.label)}</b></i>`).join(''); }
    for (const card of CARDS) { const sec = r.querySelector(`.tune-card[data-card="${card.id}"]`), n = KNOBS.filter(k => k.card === card.id && T.vals[k.key] != null).length; sec.querySelector('.n').textContent = n || ''; sec.querySelector('.tc-reset').hidden = !n;
      const say = card.id === 'bots' ? SAY.bots(cur, [host.sideName(0), host.sideName(1)]) : card.id === 'giants' ? SAY.giants(cur, GIANT_DEF) : card.id === 'gas' ? SAY.gas(cur, GRAV.perch) : SAY[card.id](cur, GRAV.terminal); sec.querySelector('.say').textContent = say.text;
      if (card.id === 'fall') sec.querySelector('.pic').dataset.tier = say.tier; }
    // the hurt bar: four zones, the three marks, and the falls where they land
    const pc = v => (Math.min(HURT_TOP, v) / HURT_TOP * 100).toFixed(1) + '%', zs = [0, cur.hurt, cur.hurtLegs, cur.hurtFull, HURT_TOP];
    r.querySelectorAll('#tuneHurt .hzones i').forEach((z, i) => { z.style.left = pc(zs[i]); z.style.width = `calc(${pc(zs[i + 1])} - ${pc(zs[i])})`; });
    for (const m of r.querySelectorAll('#tuneHurt .hm')) if (document.activeElement !== m) m.value = cur[m.dataset.k];
    // each tier from its speed, and the drop from rest that lands at it
    for (const b of r.querySelectorAll('.hlegend b')) { const v = b.dataset.v === 'safe' ? null : cur[b.dataset.v]; b.textContent = v == null ? W.under({ v: cur.hurt, h: dropFor(cur.hurt, cur.g, GRAV.terminal).toFixed(1) }) : W.from({ v, h: dropFor(v, cur.g, GRAV.terminal).toFixed(1) }); }
    for (const b of r.querySelectorAll('.fury button')) { const f = +b.dataset.fury; b.setAttribute('aria-pressed', String(f === (cur.fury < 0.5 ? 0 : cur.fury < 1.5 ? 1 : 2))); }
    r.querySelector('#tuneHurt .hfalls').innerHTML = hurtFalls(cur, GRAV.terminal).map(f => `<span style="left:${pc(f.v)}" data-z="${f.tier}" title="${f.v.toFixed(0)} m/s: ${TIER_WORD[f.tier]}">${f.h} m</span>`).join('');
    drawSword(cur); const M = F.meter;
    drawMeters('fall', [{ label: M.jump, v: jumpRise(cur.jump, cur.g) }, { label: M.body, v: BODY, cls: 'gas' }], 'm'); // how high a full jump rises, beside a body
    const rr = ropeRun(cur); drawMeters('ropes', [{ label: M.pull, v: rr.reached ? rr.t : 20, cls: rr.reached ? '' : 'bad' }, { label: M.tank, v: cur.gas, cls: 'gas' }]);
    drawMeters('gas', [{ label: M.tank, v: cur.gas, cls: 'gas' }, { label: M.ground, v: cur.gas / cur.refill }, { label: M.perch, v: cur.gas / perchRate(cur, GRAV.perch), cls: 'perch' }]);
    drawMeters('roll', [{ label: M.window, v: (cur.rollBefore + cur.rollAfter) / 60, top: 40 / 60 }, { label: F.names.rollKeep, v: cur.rollKeep * 100, unit: '%', cls: 'perch', top: 100 }]); // the tuck's window on the widest the sliders allow, and the speed kept out of all of it
    { const ts = SAY.tuck(cur); drawMeters('tuck', [{ label: M.cover, v: ts.deg, unit: '°', top: 60 }, { label: M.shove, v: ts.kick, unit: 'm/s', cls: 'gas', top: 12 }, { label: M.mgShove, v: ts.mg, unit: 'm/s', cls: 'perch', top: 20 }]); } // the cone on the widest the slider allows, and the two shoves on one scale
    { const cp = presetOf(T.vals, 'bots'); for (const b of r.querySelectorAll('.side-strong button')) b.setAttribute('aria-pressed', String(b.dataset.p === cp)); }
    for (const sd of r.querySelectorAll('.side')) { const s = +sd.dataset.side, lv = cur[s ? 'botsC' : 'botsK']; sd.querySelector('.sname').textContent = host.sideName(s); for (const b of sd.querySelectorAll('button')) b.setAttribute('aria-pressed', String(+b.dataset.p === lv)); sd.classList.toggle('set', T.vals[s ? 'botsC' : 'botsK'] != null); }
    const wt = $('tuneWatch'); if (wt) { const on = host.watching(); wt.textContent = on ? W.watching : W.watch; wt.setAttribute('aria-pressed', String(on)); $('tuneWatchCtl').hidden = !on; const fb = r.querySelector('#tuneWatchCtl [data-w="free"]'); fb.setAttribute('aria-pressed', String(host.freeOn())); }
    drawScore();
  }
  T.render = render;

  // --- Settings → Presets: a tile a set, the one in force lit, the default starred; a tile picked loads it, and the row under the tiles acts on it ---
  let presetsEl = null, sure = null;
  T.presets = el => { presetsEl = el; if (!el.dataset.built) { el.dataset.built = '1'; el.classList.add('tunebox');
    el.innerHTML = `<div class="ptiles" id="presetTiles" role="radiogroup"></div>
      <div class="prow"><button type="button" class="tbtn" id="presetDefault">${esc(PW.makeDefault)}</button><button type="button" class="tbtn" id="presetRename">${esc(PW.rename)}</button><button type="button" class="tbtn" id="presetDel">${esc(PW.del)}</button><button type="button" class="tbtn" id="tuneCopy">${esc(PW.copy)}</button>${window.self !== window.top ? `<button type="button" class="tbtn" id="tuneCopyLink" title="${esc(W.copyLink)}" aria-label="${esc(W.copyLink)}">${F.link}</button>` : ''}</div>
      <div class="saveRow"><input type="text" id="tuneName" maxlength="40" placeholder="${esc(PW.name)}" aria-label="${esc(PW.name)}"><button type="button" class="btn" id="tuneSave">${esc(PW.save)}</button></div><code id="tuneLine" hidden></code>`;
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const id = T.pick;
      if (b.dataset.id) { T.pick = b.dataset.id; sure = null; const t = PRESET.find(b.dataset.id); if (t) T.set(t.vals, 'ui'); return render(); }
      if (b.id === 'presetDefault') { if (id) PRESET.makeDefault(id); return render(); }
      if (b.id === 'presetRename') { const name = $('tuneName').value.trim(), t = PRESET.find(id); if (!t || !t.own) return; if (!name) { $('tuneName').value = t.name; $('tuneName').focus(); return; } T.pick = PRESET.rename(id, name) || id; $('tuneName').value = ''; return render(); }
      if (b.id === 'presetDel') { if (sure !== id) { sure = id; b.textContent = PW.sure; return; } PRESET.drop(id); sure = null; T.pick = null; return render(); }
      if (b.id === 'tuneSave') { const name = $('tuneName').value.trim(); if (!name) { $('tuneName').focus(); return; } T.pick = PRESET.save(name, T.vals); $('tuneName').value = ''; return render(); }
      if (b.id === 'tuneCopy') copy(knobLine(T.vals), b);
      if (b.id === 'tuneCopyLink') copy(benchLink(location.href, T.vals), b); });
    }
    renderPresets(); };
  async function copy(text, b) { const was = b.textContent; try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch { } t.remove(); } b.textContent = PW.copied; setTimeout(() => { b.textContent = was; }, 1400); }
  function renderPresets() {
    const el = presetsEl; if (!el) return; const now = PRESET.current(T.vals, DEF), def = PRESET.defaultId(); if (!T.pick || !PRESET.find(T.pick)) T.pick = now;
    el.querySelector('#presetTiles').innerHTML = PRESET.all().map(t => `<button type="button" class="ptile${t.own ? ' own' : ''}" role="radio" data-id="${esc(t.id)}" aria-checked="${t.id === T.pick}"${t.id === now ? ' data-now="1"' : ''}>
      <b>${t.id === def ? '<i class="star" aria-label="default">★</i>' : ''}${esc(t.name)}</b><span class="bars">${tileBars(t.vals, DEF).map(x => `<i data-card="${x.card}" style="--a:${x.at.toFixed(0)}%;--w:${x.was.toFixed(0)}%"></i>`).join('')}</span></button>`).join('');
    const t = PRESET.find(T.pick), own = !!(t && t.own);
    el.querySelector('#presetDefault').disabled = !t || T.pick === def; el.querySelector('#presetRename').hidden = el.querySelector('#presetDel').hidden = !own;
    if (sure !== T.pick) el.querySelector('#presetDel').textContent = PW.del;
    el.querySelector('#tuneLine').textContent = knobLine(T.vals);
  }
  return T;
}
