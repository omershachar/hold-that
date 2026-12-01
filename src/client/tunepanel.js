// The tuning panel: a battle of your own in a room with gravity, its numbers changed while it runs (tune.js holds the knobs, the
// cards and what the numbers come to; this is the page and the writing). It takes the right side of the screen and the battle
// stays in view and keeps running; it can hold the battle, slow it, and watch the bots with the game's watching camera.
// What it writes: the running world's gravity, the bots' levels and, for the jump, the pilot's own push (edits of the world), and
// numbers of the rules' data tables (GRAV, LINE, TRIM, BOT_FOREST, GIANT, STRIKE, and the giants' counts in FOREST, WILDS, DEEPWOOD) in this page's copy of the rules,
// and the running world's giants' arms (the reach). Every write is told to the
// listeners (the workbench records them on their tick). A battle it may not tune (weightless, online, the title's) gets the rules' own numbers.
import { GRAV, LINE, TRIM, PUSH_MAX, GIANT, FOREST, WILDS, DEEPWOOD, STRIKE } from '../sim/index.js';
import { BOT_FOREST } from '../sim/forestbot.js'; // not on the sim's public surface yet: index.js would need to export it
import { store, SET, saveSettings } from './settings.js';
import { WORDS } from './words.js';
import { KNOBS, CARDS, CARD_PRESETS, PRESETS, knob, knobDefaults, setTable, sayValue, fullSet, onlyChanged, applyPreset, presetOf, SAY, hurtFalls, HURT_TOP, TIER_WORD, BODY, LEVEL_WORD,
  readSets, saveSet, dropSet, knobLine, benchLink, botRow, newScore, tally, ropeRun, giantBase, giantWrites, DOES, UNIT, knobPct, knobMarks, knobTicks, dropFor, FURY_CARDS, perchRate } from './tune.js';

const TABLES = { GRAV, LINE, TRIM, BOT_FOREST, GIANT, FOREST, WILDS, DEEPWOOD, STRIKE };
const GIANT_DEF = giantBase(GIANT, { FOREST: FOREST.giants, WILDS: WILDS.giants, DEEPWOOD: DEEPWOOD.giants }); // the rules' own, copied before any knob writes them
const BOT_DEF = Object.fromEntries(Object.entries(BOT_FOREST).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, [...v]]));
export const DEF = knobDefaults({ GRAV, LINE, TRIM, PUSH_MAX, BOT_FOREST, GIANT, STRIKE });
const W = WORDS.tune, $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const SPEEDS = [1, 0.5, 0.25], trim2 = v => String(+v.toFixed(2));
// each card's mark: a small line drawing (24 x 24, stroked in the card's colour; the colours are style.css's, by data-card)
const ICON = {
  fall: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 20h16"/>',
  ropes: '<path d="M4 20L16 6"/><path d="M14 4h6v6"/><circle cx="4" cy="20" r="1.5"/>',
  gas: '<rect x="7" y="4" width="10" height="17" rx="2"/><path d="M10 2h4M7 14h10"/>',
  hurt: '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>',
  roll: '<path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M17 2v4h-4"/>',
  swords: '<path d="M5 19L18 6l1-3-3 1L3 17"/><path d="M4 15l5 5M3 21l2-2"/>',
  giants: '<circle cx="12" cy="6" r="3.5"/><path d="M5 22l2-9h10l2 9M7 13l-3 4M17 13l3 4"/>',
  bots: '<rect x="5" y="8" width="14" height="11" rx="2"/><path d="M12 4v4"/><circle cx="9.5" cy="13" r="1"/><circle cx="14.5" cy="13" r="1"/>',
  mine: '<path d="M6 3h12v18l-6-4-6 4z"/>',
};
const icon = id => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[id] || ''}</svg>`;

// host: what the game gives the panel. world(), ok() (may this battle be tuned), sideName(side), and the viewer: watching(), watch(on), next(d), free(), freeOn()
export function makeTuner(host) {
  const T = { vals: {}, now: { ...DEF }, open: false, card: 'fall', held: false, rate: 1, score: newScore(), jump: 1, n0: 0, v0: null, listeners: [], built: false, def: DEF };
  const tell = ev => { for (const f of T.listeners) try { f(ev); } catch (e) { console.error(e); } };
  const bots = (w, side) => { const mine = new Set(w.pilots.map(p => p.soldier)); return w.soldiers.filter(m => m.ai && !mine.has(m) && m.army.side === side); };
  // write what differs from what is in force: all of it into tables, the world and the bots when this battle may be tuned, else the rules' own
  function apply(force = false) {
    const w = host.world(), ok = host.ok(), want = ok ? fullSet(T.vals, DEF) : DEF;
    for (const k of KNOBS) { const v = want[k.key], [t, f] = k.at.split('.'); if (!force && T.now[k.key] === v) continue;
      if (t === 'world') { if (ok && w) { w.gravity = v; tell({ t: 'edit', pairs: [['gravity', v]] }); } else continue; }
      else if (t === 'jump') T.jump = v / DEF.jump;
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
    apply(); if (!host.ok() && T.open) T.close(); render(); };
  // the whole changed set, from code (the workbench, a preset, a saved set) or from the panel
  T.set = (vals, from = 'code') => { const next = onlyChanged(fullSet(vals, DEF), DEF); if (JSON.stringify(next) === JSON.stringify(T.vals)) return; T.vals = next; apply(); render(); if (from === 'ui') tell({ t: 'change', vals: { ...T.vals } }); };
  T.values = () => ({ ...T.now });
  T.listen = fn => { T.listeners.push(fn); return () => { T.listeners = T.listeners.filter(f => f !== fn); }; };
  // round every tick of this page's own world: the jump scaled just after the rules made it (yours only), and while you watch, the score
  T.before = (w, pilot) => { const s = pilot && pilot.soldier; if (!s || T.jump === 1) return; T.n0 = pilot.stats.pushes; (T.v0 || (T.v0 = s.vel.clone())).copy(s.vel); };
  T.after = (w, pilot) => { const s = pilot && pilot.soldier;
    if (s && T.jump !== 1 && T.v0 && pilot.stats.pushes > T.n0) { s.vel.sub(T.v0).multiplyScalar(T.jump).add(T.v0); tell({ t: 'edit', pairs: ['x', 'y', 'z'].map(a => [`soldiers.${s.id}.vel.${a}`, s.vel[a]]) }); }
    if (host.ok()) { const side = id => w.soldiers[id] ? w.soldiers[id].army.side : -1; let n = 0; for (const e of w.events) if (e.type === 'freeze' || e.type === 'out') { tally(T.score, e, side); n++; } if (n && T.open) drawScore(); } };

  // --- the page ---
  const root = () => $('tune');
  T.openPanel = () => { if (!host.ok()) return false; T.open = true; build(); root().hidden = false; document.body.classList.add('tuning'); render(); const f = root().querySelector('.tune-tabs [aria-selected="true"]'); if (f) f.focus({ preventScroll: true }); return true; };
  T.close = () => { if (!T.open) return; T.open = false; root().hidden = true; document.body.classList.remove('tuning'); if (host.watching() && T.watched) host.watch(false); T.watched = false; T.held = false; T.rate = 1; host.closed && host.closed(); };
  // a slider over its own scale: the scale lines up with the slider's travel (inset half a thumb each side), filled to the value in the card's colour,
  // the rules' own value a notch, known speeds and round numbers marked on it; under it what the number does, and what it was when changed
  const tick = (k, t) => `<i class="tick" style="left:${t.at.toFixed(1)}%"><b>${k.show === 's60' ? trim2(t.v / 60) : trim2(t.v)}</b></i>`;
  const row = k => `<label class="tk" data-k="${k.key}" title="${esc(k.tip)}"><span class="tk-l"><i class="dot" aria-hidden="true"></i>${esc(k.label)}${UNIT[k.key] ? ' <small class="raw"></small>' : ''}</span><output></output>
    <span class="tk-sc${knobTicks(k).length ? ' ticked' : ''}" aria-hidden="true"><span class="in"><i class="fill"></i>${knobTicks(k).map(t => tick(k, t)).join('')}<span class="marks"></span><i class="def" style="left:${knobPct(k, DEF[k.key]).toFixed(1)}%"></i></span></span>
    <input type="range" min="${k.min}" max="${k.max}" step="${k.step}" aria-label="${esc(k.label)}"><small class="does">${esc(DOES[k.key] || '')}</small><small class="was"></small></label>`;
  // the giants' fury as three cards: a face for each, the one in force lit; a card sets the fury to its own
  const FACE = ['<circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1"/><circle cx="15" cy="10" r="1"/><path d="M8.5 15.5h7"/>',
    '<circle cx="12" cy="12" r="9"/><path d="M7.5 9l3 1.5M16.5 9l-3 1.5"/><path d="M7.5 14.5h9v2.5h-9z"/><path d="M10 14.5v2.5M12 14.5v2.5M14 14.5v2.5"/>',
    '<circle cx="12" cy="12" r="9"/><path d="M6.5 8l4.5 2.5M17.5 8L13 10.5"/><path d="M6.5 13.5l2 4 1.75-3 1.75 3 1.75-3 1.75 3 2-4z"/>'];
  const furyHtml = () => `<div class="fury" role="group" aria-label="${esc(knob('fury').label)}">${FURY_CARDS.map(f => `<button type="button" data-fury="${f.v}"><svg viewBox="0 0 24 24" aria-hidden="true">${FACE[f.v]}</svg><b>${f.word}</b><small>${f.line}</small></button>`).join('')}</div>`;
  const seg = (cls, list) => `<div class="seg wrap ${cls}">${list.map(p => `<button type="button" data-p="${p.id}">${esc(p.label)}</button>`).join('')}</div>`;
  function cardHtml(c) {
    const ks = KNOBS.filter(k => k.card === c.id), main = ks.filter(k => !k.more && !(c.id === 'hurt' && k.key !== 'stagger') && !k.at.startsWith('bots.')), more = ks.filter(k => k.more);
    let vis = '';
    if (c.id === 'hurt') vis = `<div class="hbar" id="tuneHurt"><div class="hzones"><i data-z="0"></i><i data-z="1"></i><i data-z="2"></i><i data-z="3"></i></div><div class="hfalls"></div>
      ${['hurt', 'hurtLegs', 'hurtFull'].map((key, i) => `<input type="range" class="hm" data-k="${key}" data-z="${i + 1}" min="0" max="${HURT_TOP}" step="0.5" aria-label="${esc(knob(key).label)}" title="${esc(knob(key).tip)}">`).join('')}</div>
      <div class="hscale"><span>0</span><span>${HURT_TOP / 2} m/s</span><span>${HURT_TOP}</span></div><div class="hlegend"><span data-z="0"><i></i>${esc(TIER_WORD[0])} <b data-v="safe"></b></span>${['hurt', 'hurtLegs', 'hurtFull'].map((key, i) => `<span data-z="${i + 1}"><i></i>${esc(TIER_WORD[i + 1])} <b data-v="${key}"></b></span>`).join('')}</div>`;
    if (c.id === 'giants') vis = furyHtml();
    if (c.id === 'swords') vis = `<svg class="sword" id="tuneSword" viewBox="0 0 180 64" role="img" aria-label="The body and the sword to scale"></svg>`;
    if (c.id === 'ropes' || c.id === 'gas') vis = `<div class="meters" id="tuneMeters-${c.id}"></div>`;
    if (c.id === 'bots') vis = `<div class="sides">${[0, 1].map(side => `<div class="side" data-side="${side}"><b class="sname"></b><span class="tl">${W.level}</span>${seg('lv', LEVEL_WORD.map((l, i) => ({ id: String(i), label: l })))}</div>`).join('')}</div>
      <div class="watchbox"><button type="button" class="btn ghost" id="tuneWatch">${W.watch}</button><span class="row" id="tuneWatchCtl"><button type="button" data-w="-1">&#9664; ${W.prev}</button><button type="button" data-w="1">${W.next} &#9654;</button><button type="button" data-w="free">${W.free}</button></span></div>
      <p class="note">${esc(W.botsBoth)}</p>`;
    const presets = CARD_PRESETS[c.id] || [{ id: 'built', label: W.reset }, ...PRESETS.slice(1)];
    return `<section class="tune-card" data-card="${c.id}">${head(c.id, c.title, true)}<div class="tc-b" hidden><p class="what">${esc(c.what)}</p>
      <p class="say" aria-live="polite"></p>${vis}${main.map(row).join('')}
      ${more.length ? `<details class="more"><summary>${W.more({ n: more.length })}</summary>${more.map(row).join('')}</details>` : ''}
      <div class="foot"><span class="tl">${W.thisCard}</span>${seg('cp', presets)}</div></div></section>`;
  }
  // a card's head: a button that folds it open or shut (its icon, its title, how many of its numbers are changed), and its own Reset
  const head = (id, title, reset) => `<header><button type="button" class="tc-h" data-open="${id}" aria-expanded="false">${icon(id)}<h3>${esc(title)}</h3><span class="n"></span><i class="chev" aria-hidden="true"></i></button>${reset ? `<button type="button" class="tbtn tc-reset" data-reset="${id}" hidden>${W.reset}</button>` : ''}</header>`;
  function build() {
    if (T.built) return; T.built = true; const r = root();
    r.innerHTML = `<div class="tune-head"><div><div class="eyebrow">${W.eyebrow}</div><h2>${W.heading}</h2></div><button type="button" class="btn" id="tuneClose">${W.done}</button></div>
      <p class="how">${esc(W.how)}</p>
      <div class="ctl"><button type="button" class="tbtn" id="tuneHold"></button>${seg('spd', SPEEDS.map((s, i) => ({ id: String(s), label: W.speed.split('|')[i] })))}${seg('gore', W.gore.split('|').map((label, i) => ({ id: String(1 - i), label })))}</div>
      <div class="whole"><span class="tl">${W.whole}</span>${seg('wp', PRESETS)}</div>
      <div class="score" id="tuneScore" hidden></div>
      <div class="tune-tabs" role="tablist">${[...CARDS, { id: 'mine', title: W.mine }].map(c => `<button type="button" role="tab" data-c="${c.id}" data-card="${c.id}">${icon(c.id)}${esc(c.title)}<i class="dot" aria-hidden="true"></i></button>`).join('')}</div>
      ${CARDS.map(cardHtml).join('')}
      <section class="tune-card" data-card="mine">${head('mine', W.mine, false)}<div class="tc-b" hidden><p class="what">${esc(W.mineWhat)}</p>
        <div class="saveRow"><input type="text" id="tuneName" maxlength="40" placeholder="${esc(W.name)}" aria-label="${esc(W.name)}"><button type="button" class="btn" id="tuneSave">${W.save}</button></div>
        <ul class="sets" id="tuneSets"></ul>
        <h3>${W.copy}</h3><p class="what">${esc(W.copyWhat)}</p><code id="tuneLine"></code>
        <div class="row"><button type="button" class="tbtn" id="tuneCopy">${W.copyLine}</button><button type="button" class="tbtn" id="tuneCopyLink">${W.copyLink}</button></div><a id="tuneLink" target="_blank" rel="noopener"></a></div></section>`;
    r.addEventListener('input', e => { const el = e.target.closest('[data-k]'); if (!el || el.tagName !== 'LABEL' && !el.classList.contains('hm')) return; const key = el.dataset.k, k = knob(key), inp = el.tagName === 'INPUT' ? el : el.querySelector('input');
      let v = Math.min(k.max, Math.max(k.min, +inp.value));
      if (el.classList.contains('hm')) { const cur = fullSet(T.vals, DEF); if (key === 'hurt') v = Math.min(v, cur.hurtLegs - 0.5); if (key === 'hurtLegs') v = Math.max(cur.hurt + 0.5, Math.min(v, cur.hurtFull - 0.5)); if (key === 'hurtFull') v = Math.max(v, cur.hurtLegs + 0.5); }
      T.set({ ...T.vals, [key]: v }, 'ui'); });
    r.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'tuneClose') return T.close();
      if (b.id === 'tuneHold') { T.held = !T.held; return render(); }
      if (b.dataset.c) { T.card = b.dataset.c; render(); const sec = r.querySelector(`.tune-card[data-card="${T.card}"]`); if (sec) sec.scrollIntoView({ block: 'nearest' }); return; }
      if (b.dataset.open) { T.card = T.card === b.dataset.open ? null : b.dataset.open; return render(); }
      if (b.dataset.reset) { const id = b.dataset.reset; return T.set(applyPreset(T.vals, (CARD_PRESETS[id] || PRESETS)[0].id, id), 'ui'); }
      if (b.dataset.fury != null) return T.set({ ...T.vals, fury: +b.dataset.fury }, 'ui');
      const s = b.closest('.seg');
      if (s && s.classList.contains('spd')) { T.rate = +b.dataset.p; return render(); }
      if (s && s.classList.contains('gore')) { SET.gore = +b.dataset.p; saveSettings(); if (host.gore) host.gore(); return render(); } // the same setting as in Settings
      if (s && s.classList.contains('wp')) return T.set(applyPreset(T.vals, b.dataset.p), 'ui');
      if (s && s.classList.contains('cp')) return T.set(applyPreset(T.vals, b.dataset.p, b.closest('.tune-card').dataset.card), 'ui');
      if (s && s.classList.contains('lv')) { const side = +b.closest('.side').dataset.side; return T.set({ ...T.vals, [side ? 'botsC' : 'botsK']: +b.dataset.p }, 'ui'); }
      if (b.id === 'tuneWatch') { const on = !host.watching(); if (host.watch(on) === on) { T.watched = on; if (on) T.score = newScore(); } return render(); }
      if (b.dataset.w) { if (b.dataset.w === 'free') host.free(); else host.next(+b.dataset.w); return render(); }
      if (b.id === 'tuneSave') { const name = $('tuneName').value.trim(); if (!name) { $('tuneName').focus(); return; } putSets(saveSet(sets(), name, T.vals)); $('tuneName').value = ''; return render(); }
      if (b.dataset.load != null) { const s2 = sets()[+b.dataset.load]; if (s2) T.set(s2.vals, 'ui'); return render(); }
      if (b.dataset.del != null) { if (b.dataset.sure) { putSets(dropSet(sets(), sets()[+b.dataset.del].name)); return render(); } b.dataset.sure = '1'; b.textContent = W.sure; return; }
      if (b.id === 'tuneCopy' || b.id === 'tuneCopyLink') { const text = b.id === 'tuneCopy' ? knobLine(T.vals) : benchLink(location.href, T.vals); copy(text, b); }
    });
    // Esc or F2 closes it, even with a slider in hand (the game's own keys pass a focused field by)
    r.addEventListener('keydown', e => { if (e.code === 'Escape' || e.code === 'F2') { e.preventDefault(); e.stopPropagation(); T.close(); } else if (e.target.tagName === 'INPUT' && e.target.type === 'text') e.stopPropagation(); });
  }
  const sets = () => readSets(JSON.stringify(store.get('tuneSets', [])));
  const putSets = list => store.set('tuneSets', list);
  async function copy(text, b) { const was = b.textContent; try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch { } t.remove(); } b.textContent = W.copied; setTimeout(() => { b.textContent = was; }, 1400); }
  function drawScore() { const el = $('tuneScore'); if (!el) return; el.hidden = !host.watching(); if (el.hidden) return;
    el.innerHTML = `<span class="tl">${W.score}</span><table><tr><th></th>${W.scoreRow.split('|').map(h => `<th>${h}</th>`).join('')}</tr>${[0, 1].map(s => `<tr data-side="${s}"><th>${esc(host.sideName(s))}</th><td>${T.score[s].hits}</td><td>${T.score[s].downs}</td><td>${T.score[s].fell}</td></tr>`).join('')}</table>`; }
  // the swords card's drawing: a body 2.1 m tall standing on the ground, the sword held out level from the hand, and the rules' own length dashed
  function drawSword(cur) { const px = 18, g = 58, x0 = 14, hand = g - 1.3 * px, s = $('tuneSword'); if (!s) return;
    s.innerHTML = `<line x1="0" y1="${g}" x2="180" y2="${g}" class="gr"/><rect x="${x0 - 6}" y="${g - BODY * px}" width="12" height="${BODY * px}" rx="6" class="bd"/><circle cx="${x0}" cy="${g - BODY * px + 5}" r="5" class="hd"/>
      <line x1="${x0 + 4}" y1="${hand}" x2="${x0 + 4 + DEF.sword * px}" y2="${hand}" class="was"/><line x1="${x0 + 4}" y1="${hand}" x2="${x0 + 4 + cur.sword * px}" y2="${hand}" class="sw"/>
      <text x="${x0 + 8 + cur.sword * px}" y="${hand + 4}">${cur.sword} m</text><text x="${x0 + 10}" y="${g - 3}" class="sm">${BODY} m</text>`; }
  // two bars on one scale of seconds: what the card's numbers come to side by side
  function drawMeters(id, list) { const el = $('tuneMeters-' + id); if (!el) return; const top = Math.max(...list.map(m => m.v), 0.1) * 1.1;
    el.innerHTML = list.map(m => `<div class="meter"><span>${esc(m.label)}</span><i style="--w:${(m.v / top * 100).toFixed(1)}%" class="${m.cls || ''}"></i><b>${m.v.toFixed(1)} s</b></div>`).join(''); }
  function render() {
    const r = root(); if (!r || !T.built) return; const cur = fullSet(T.vals, DEF);
    for (const b of r.querySelectorAll('.tune-tabs button')) { const on = b.dataset.c === T.card; b.setAttribute('aria-selected', String(on)); b.classList.toggle('set', b.dataset.c !== 'mine' && KNOBS.some(k => k.card === b.dataset.c && T.vals[k.key] != null)); }
    for (const c of r.querySelectorAll('.tune-card')) { const on = c.dataset.card === T.card; c.classList.toggle('open', on); c.querySelector('.tc-b').hidden = !on; c.querySelector('.tc-h').setAttribute('aria-expanded', String(on)); }
    const hold = $('tuneHold'); hold.textContent = T.held ? W.held : W.run; hold.setAttribute('aria-pressed', String(T.held));
    for (const b of r.querySelectorAll('.spd button')) b.setAttribute('aria-pressed', String(+b.dataset.p === T.rate));
    for (const b of r.querySelectorAll('.gore button')) b.setAttribute('aria-pressed', String(+b.dataset.p === (SET.gore ? 1 : 0)));
    const whole = presetOf(T.vals); for (const b of r.querySelectorAll('.wp button')) b.setAttribute('aria-pressed', String(b.dataset.p === whole));
    for (const el of r.querySelectorAll('label.tk')) { const k = knob(el.dataset.k), v = cur[k.key], set = T.vals[k.key] != null, inp = el.querySelector('input');
      if (document.activeElement !== inp || +inp.value !== v) inp.value = v; el.querySelector('output').textContent = sayValue(k, v, DEF[k.key]); if (UNIT[k.key]) el.querySelector('.raw').textContent = `${trim2(v)} ${UNIT[k.key]}`; el.querySelector('.was').textContent = set ? W.was({ v: sayValue(k, DEF[k.key], DEF[k.key]) }) : ''; el.classList.toggle('set', set);
      el.style.setProperty('--p', knobPct(k, v).toFixed(1) + '%'); const mk = el.querySelector('.marks'); if (mk) mk.innerHTML = knobMarks(k, cur).map(m => `<i class="mark${m.at > 85 ? ' r' : m.at < 15 ? ' l' : ''}" style="left:${m.at.toFixed(1)}%"><b>${esc(m.label)}</b></i>`).join(''); }
    for (const card of CARDS) { const sec = r.querySelector(`.tune-card[data-card="${card.id}"]`), n = KNOBS.filter(k => k.card === card.id && T.vals[k.key] != null).length; sec.querySelector('.n').textContent = W.changed({ n }); sec.querySelector('.tc-reset').hidden = !n;
      const say = card.id === 'bots' ? SAY.bots(cur, [host.sideName(0), host.sideName(1)]) : card.id === 'giants' ? SAY.giants(cur, GIANT_DEF) : card.id === 'gas' ? SAY.gas(cur, GRAV.perch) : SAY[card.id](cur, GRAV.terminal); sec.querySelector('.say').textContent = say.text;
      if (card.id === 'fall') sec.querySelector('.say').dataset.tier = say.tier;
      const cp = presetOf(T.vals, card.id); for (const b of sec.querySelectorAll('.cp button')) b.setAttribute('aria-pressed', String(b.dataset.p === cp)); }
    // the hurt bar: four zones, the three marks, and the falls where they land
    const pc = v => (Math.min(HURT_TOP, v) / HURT_TOP * 100).toFixed(1) + '%', zs = [0, cur.hurt, cur.hurtLegs, cur.hurtFull, HURT_TOP];
    r.querySelectorAll('#tuneHurt .hzones i').forEach((z, i) => { z.style.left = pc(zs[i]); z.style.width = `calc(${pc(zs[i + 1])} - ${pc(zs[i])})`; });
    for (const m of r.querySelectorAll('#tuneHurt .hm')) if (document.activeElement !== m) m.value = cur[m.dataset.k];
    // each tier from its speed, and the drop from rest that lands at it
    for (const b of r.querySelectorAll('.hlegend b')) { const v = b.dataset.v === 'safe' ? null : cur[b.dataset.v]; b.textContent = v == null ? W.under({ v: cur.hurt, h: dropFor(cur.hurt, cur.g, GRAV.terminal).toFixed(1) }) : W.from({ v, h: dropFor(v, cur.g, GRAV.terminal).toFixed(1) }); }
    for (const b of r.querySelectorAll('.fury button')) { const f = +b.dataset.fury; b.setAttribute('aria-pressed', String(f === (cur.fury < 0.5 ? 0 : cur.fury < 1.5 ? 1 : 2))); }
    r.querySelector('#tuneHurt .hfalls').innerHTML = hurtFalls(cur, GRAV.terminal).map(f => `<span style="left:${pc(f.v)}" data-z="${f.tier}" title="${f.v.toFixed(0)} m/s: ${TIER_WORD[f.tier]}">${f.h} m</span>`).join('');
    drawSword(cur);
    const rr = ropeRun(cur); drawMeters('ropes', [{ label: `To ${cur.soft} m/s`, v: rr.reached ? rr.t : 20, cls: rr.reached ? '' : 'bad' }, { label: 'A full tank', v: cur.gas, cls: 'gas' }]);
    drawMeters('gas', [{ label: 'A full tank pulls', v: cur.gas, cls: 'gas' }, { label: 'Refill on the ground', v: cur.gas / cur.refill }, { label: 'Refill on a perch', v: cur.gas / perchRate(cur, GRAV.perch), cls: 'perch' }]);
    for (const sd of r.querySelectorAll('.side')) { const side = +sd.dataset.side, lv = cur[side ? 'botsC' : 'botsK']; sd.querySelector('.sname').textContent = host.sideName(side); for (const b of sd.querySelectorAll('button')) b.setAttribute('aria-pressed', String(+b.dataset.p === lv)); sd.classList.toggle('set', T.vals[side ? 'botsC' : 'botsK'] != null); }
    const wt = $('tuneWatch'); if (wt) { const on = host.watching(); wt.textContent = on ? W.watching : W.watch; wt.setAttribute('aria-pressed', String(on)); $('tuneWatchCtl').hidden = !on; const fb = r.querySelector('#tuneWatchCtl [data-w="free"]'); fb.setAttribute('aria-pressed', String(host.freeOn())); }
    drawScore();
    const list = sets(); $('tuneSets').innerHTML = list.length ? list.map((s, i) => `<li><b>${esc(s.name)}</b><span>${esc(knobLine(s.vals) || W.nothing)}</span><button type="button" class="tbtn" data-load="${i}">${W.load}</button><button type="button" class="tbtn" data-del="${i}">${W.del}</button></li>`).join('') : `<li class="none">${W.none}</li>`;
    const line = knobLine(T.vals); $('tuneLine').textContent = line || W.nothing; const a = $('tuneLink'); a.href = benchLink(location.href, T.vals); a.textContent = a.href;
  }
  T.render = render;
  return T;
}
