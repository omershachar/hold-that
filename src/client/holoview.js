// The hologram, drawn (holo.js has the logic): light stood in the room above the hand, a ring of pictures with a word each that turns to bring the chosen one to the front. It is plain DOM and CSS (style.css, "the hologram"),
// no canvas: a lit base, a beam, a ring in perspective, scan lines, and a lean that follows the head a little. Closed it is not on the page at all.
import { holoView, place, nearest } from './holo.js';
import { iconOf, HUE } from './watchicons.js';

const TILT = 20, SVG = 'http://www.w3.org/2000/svg';
const icon = (id, app) => { const { d, f } = iconOf(id, app), s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  for (const [k, v] of [['d', d], ['f', f]]) { if (!v) continue; const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', v); if (k === 'd') { p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '1.7'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round'); } else p.setAttribute('fill', 'currentColor'); s.append(p); }
  return s; };

// hand: { hover(i), pick(i), page(d), close(), down(), up() }, what the pointer or a finger does; still(): true when motion is not wanted
export function makeHoloView({ hand, still = () => false, root = document.body }) {
  const el = document.createElement('div'); el.id = 'holo'; el.hidden = true; el.setAttribute('role', 'menu');
  el.innerHTML = '<i class="hbeam"></i><i class="hbase"></i><div class="hlean"><div class="hscene"><div class="hring"></div></div></div><i class="hscan"></i><div class="hname"><b></b><span></span></div><div class="hpages"></div>';
  const ring = el.querySelector('.hring'), nameB = el.querySelector('.hname b'), nameS = el.querySelector('.hname span'), pages = el.querySelector('.hpages'), lean = el.querySelector('.hlean');
  root.append(el); const S = { hot: -1, key: '', ang: [], shown: false, out: 0, lx: 0, ly: 0, tx: 0, ty: 0 };
  // the lean: where the head turns, the light follows a little behind it and settles
  window.addEventListener('mousemove', e => { if (!S.shown) return; S.tx = Math.max(-1, Math.min(1, S.tx + (e.movementX || 0) / 220)); S.ty = Math.max(-1, Math.min(1, S.ty + (e.movementY || 0) / 220)); }, { passive: true });
  el.querySelector('.hbase').addEventListener('click', e => { e.stopPropagation(); hand.close(); }); // (a tap on the lit base puts it away: a phone has no Esc)
  for (const k of ['pointerdown', 'mousedown', 'mouseup']) el.addEventListener(k, e => e.stopPropagation());
  el.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
  // (a click on the light is the light's: it must not fire the gun or take the chosen one again)

  function build(v) {
    // (the pointer only lights a tile: the ring does not turn under it, so a target never slides away)
    ring.textContent = ''; S.ang = []; const kids = v.tiles.map((t, k) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'htile'; b.dataset.i = t.i; b.setAttribute('role', 'menuitem'); b.setAttribute('aria-label', t.label);
      b.style.setProperty('--hue', HUE[t.id] || HUE[v.app] || '#7fe9ff'); b.style.setProperty('--k', k); if (t.dim) b.classList.add('dim'); if (t.away) b.classList.add('away');
      const gem = document.createElement('i'); gem.className = 'hgem'; gem.append(icon(t.icon, v.app));
      if (t.level !== null) { const g = document.createElementNS(SVG, 'svg'); g.setAttribute('class', 'hlevel'); g.setAttribute('viewBox', '0 0 40 40'); g.innerHTML = '<circle cx="20" cy="20" r="18" pathLength="100"/><circle class="fill" cx="20" cy="20" r="18" pathLength="100"/>'; gem.append(g); }
      const w = document.createElement('span'); w.textContent = t.label; b.append(gem, w);
      b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { S.hot = k; hand.hover(t.i); } }); b.addEventListener('pointerleave', () => { if (S.hot === k) S.hot = -1; }); b.addEventListener('click', e => { e.stopPropagation(); hand.pick(t.i); });
      ring.append(b); return b; }); return kids;
  }
  function pose(v, kids, fresh) {
    v.tiles.forEach((t, k) => { const { a, near } = place(k, v.at, v.tiles.length), b = kids[k], was = S.ang[k] === undefined ? a : S.ang[k], to = fresh ? a : nearest(was, a); S.ang[k] = to; const R = 'var(--hr)', sc = 0.62 + 0.38 * near;
      b.style.transform = `rotateY(${to}deg) translateZ(${R}) rotateY(${-to}deg) rotateX(${TILT}deg) scale(${sc.toFixed(3)})`; b.style.opacity = (0.42 + 0.58 * near ** 1.3).toFixed(3); b.style.zIndex = Math.round(near * 10); b.classList.toggle('sel', k === v.at); b.classList.toggle('hot', k === S.hot); b.classList.toggle('front', near > 0.6);
      b.classList.toggle('on', t.on === true); b.classList.toggle('off', t.on === false); b.classList.toggle('now', t.now); b.tabIndex = k === v.at ? 0 : -1;
      if (t.level !== null) b.querySelector('.fill').style.strokeDasharray = `${(t.level * 100).toFixed(1)} 100`; });
  }
  function words(v, fresh) { const t = v.tiles[S.hot >= 0 && v.tiles[S.hot] ? S.hot : v.at]; nameB.textContent = t ? t.label : ''; nameS.textContent = v.title && t && v.title !== t.label ? v.title : ''; nameS.hidden = !nameS.textContent;
    if (!fresh) return; pages.textContent = ''; pages.hidden = v.pages < 2; if (v.pages < 2) return;
    const more = (d, ch) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'hmore'; b.textContent = ch; b.setAttribute('aria-label', d < 0 ? 'Back' : 'More'); b.addEventListener('click', e => { e.stopPropagation(); hand.page(d); }); return b; };
    pages.append(more(-1, '‹')); for (let p = 0; p < v.pages; p++) { const d = document.createElement('i'); if (p === v.page) d.className = 'on'; pages.append(d); } pages.append(more(1, '›')); }

  // a phone has no wheel: one small ring of light at the hand opens it, shown only while the hologram is wanted and closed
  const btn = document.createElement('button'); btn.id = 'holoBtn'; btn.type = 'button'; btn.hidden = true; btn.setAttribute('aria-label', 'Hologram'); btn.innerHTML = '<i></i>'; root.append(btn);
  btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); hand.down(); }); for (const k of ['pointerup', 'pointercancel']) btn.addEventListener(k, e => { e.stopPropagation(); hand.up(); });
  let kids = [];
  // once a frame: menu is wrist.js's, or null; shown says whether it is wanted now
  return { el, get up() { return S.shown; }, opener(on) { if (btn.hidden === on) btn.hidden = !on; },
    update(menu, shown, now = performance.now()) {
      const v = shown ? holoView(menu) : null;
      if (!v) { if (S.shown) { S.shown = false; el.classList.remove('open'); if (still()) { el.hidden = true; S.key = ''; } else { el.classList.add('closing'); clearTimeout(S.out); S.out = setTimeout(() => { el.classList.remove('closing'); if (!S.shown) { el.hidden = true; S.key = ''; } }, 200); } } return; }
      const key = `${v.app}|${v.title}|${v.page}|${v.tiles.map(t => t.id + t.label).join()}`;
      if (!S.shown) { clearTimeout(S.out); el.classList.remove('closing'); el.hidden = false; S.shown = true; S.tx = S.ty = 0; void el.offsetWidth; el.classList.add('open'); el.classList.toggle('still', still()); S.key = ''; }
      const fresh = key !== S.key; if (fresh) { S.key = key; S.hot = -1; kids = build(v); el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap'); }
      pose(v, kids, fresh); words(v, fresh);
      if (v.tiles.length) { el.style.setProperty('--ac', HUE[v.tiles[v.at].id] || HUE[v.app] || '#7fe9ff'); }
      // the lean, eased
      S.lx += (S.tx - S.lx) * 0.12; S.ly += (S.ty - S.ly) * 0.12; S.tx *= 0.97; S.ty *= 0.97; const amp = still() ? 0 : 1; lean.style.transform = `rotateY(${(S.lx * 9 * amp).toFixed(2)}deg) rotateX(${(-S.ly * 5 * amp).toFixed(2)}deg)`;
      el.style.setProperty('--scan', `${((now / 40) % 100).toFixed(1)}px`);
    } };
}
