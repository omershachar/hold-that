// The Slab (its name since 2027-01-01; the code still says phone and watch): the watch's one screen in a battle (the owner, 2026-12-27: everything the watch does, on the phone-shaped device). It shows what wrist.js holds, a menu of rows or a word about a note, in a body on the glass,
// and is only there while there is something on it: the watch's key (B) brings it, the wheel chooses, a click takes, the right button goes back (main.js gives the keys, as it did for the arm). A finger taps a row.
// It is the same over the title and the menus, where a pointer is free: the row under it is the chosen one. Where there is no key to bring it (a touch screen) a small tab at the edge does: o.tab.
// The first screen is a grid of apps (menu.grid), everything else a list of rows; the way back is the arrow at the top (the '<' row, or menu.back), and a level has a button on each side.
// No rules and no state of its own: draw(o) is told once a frame what the watch shows. o: what wristdraw.js's screen takes ({ face, menu, word, kept, clock, seconds, level, talk, live, free, map })
import { esc } from './util.js'; import { ICONS, HUE, iconOf } from './watchicons.js';

// the lines a face says, from the watch's own words (T: WORDS.watch)
export function faceLines(o, T, touch = false) {
  const f = o.face, two = v => Array.isArray(v) ? v : [v];
  if (f === 'listen') return o.talk ? [(o.live && (o.live.name || o.live.words)) || T.talk, o.live && o.live.name ? o.live.words || '' : ''] : ['0:' + String(Math.floor(o.seconds || 0)).padStart(2, '0'), o.free ? (touch ? T.listenTouch : T.listenFree) : T.listen];
  if (f === 'sent') return two(o.kept ? T.kept : T.sent); if (f === 'done') return two(o.kept ? T.saved : T.done); if (f === 'word') return two(o.word).slice(0, 2);
  return two(T[f] || '');
}
// what stands at the right of a row: a switch, a level with its mark, a mark, or a dot on the one in use
export const rowSide = (it, W) => it.on !== undefined && it.level === undefined ? { kind: 'switch', on: !!it.on, text: it.mark || (it.on ? W.on : W.off) } : it.level !== undefined ? { kind: 'level', level: Math.max(0, Math.min(1, it.level)), text: it.mark || '' } : { kind: 'mark', text: it.mark || (it.now ? '●' : '') };

const pic = i => i ? `<svg viewBox="0 0 24 24" aria-hidden="true">${i.d ? `<path class="l" d="${esc(i.d)}"/>` : ''}${i.f ? `<path class="f" d="${esc(i.f)}"/>` : ''}</svg>` : '';

// step(i, d): a level's button, d 1 is more
export function makePhone({ words: T, isTouch = false, pick, hover, step = () => { }, close, back = close, tap = () => { }, open = () => { }, root = document.body }) {
  const W = T.apps, el = document.createElement('div'); el.id = 'phone'; el.hidden = true; el.dataset.over = '1';
  el.innerHTML = `<i class="ph-eye"></i><div class="ph-screen"><div class="ph-head"><button type="button" class="ph-back" aria-label="${esc(W.back)}">${pic({ d: 'M14.5 5L7.5 12l7 7' })}</button><b></b><em></em><button type="button" class="ph-x" aria-label="${esc(W.shut)}">×</button></div><canvas class="ph-map" width="220" height="220" hidden></canvas><div class="ph-body"></div></div><div class="ph-keys" hidden></div>`; root.append(el);
  const tab = document.createElement('button'); tab.id = 'phoneTab'; tab.type = 'button'; tab.hidden = true; tab.dataset.over = '1'; tab.setAttribute('aria-label', W.show); tab.innerHTML = '<i></i>'; root.append(tab); tab.addEventListener('click', e => { e.stopPropagation(); open(); });
  const $ = s => el.querySelector(s), head = $('.ph-head b'), clock = $('.ph-head em'), body = $('.ph-body'), map = $('.ph-map'), arrow = $('.ph-back'), keys = $('.ph-keys'), mx = map.getContext('2d'); let drawn = '', mapAt = 0, up = false, menu = null, said = null;
  const label = it => it.label || W[it.as || it.id] || (it.id === '|' ? W.hide : it.id === '<' ? W.back : it.id), low = matchMedia('(max-height:640px)'), cols = () => low.matches ? 6 : 3;
  const hue = (it, app) => esc(it.hue || HUE[it.id] || HUE[app] || '#9fd8ff'), num = i => isTouch || i > 8 ? '' : i + 1;
  const grid = m => `<div class="ph-grid">${m.items.map((it, i) => `<button type="button" data-i="${i}" class="${i === m.sel ? 'on' : ''}${it.now ? ' now' : ''}" style="--h:${hue(it)}"><i class="ph-app">${pic(iconOf(it.as || it.id))}</i><kbd>${num(i)}</kbd><span>${esc(label(it))}</span></button>`).join('')}</div>`;
  function rows(m) {
    const held = !!m.grab && !m.carry && m.app !== 'map';
    return m.items.map((it, i) => { if (it.id === '<') return ''; const s = rowSide(it, W), on = i === m.sel, name = esc(label(it)), p = it.draw ? pic(it.draw) : ICONS[it.as || it.id] ? pic(ICONS[it.as || it.id]) : ''; /* (draw: a picture of its own, { d, f } as in watchicons.js) */
      const side = s.kind === 'switch' ? `<i class="ph-sw" data-on="${s.on}" title="${esc(s.text)}"></i>` : s.kind === 'mark' ? `<i class="ph-mark">${it.more ? '›' : esc(s.text)}</i>` : '';
      const lv = s.kind === 'level' ? `<div class="ph-lv"><button type="button" data-s="${i}" data-d="-1" aria-label="${name}: ${esc(W.less)}">−</button><u><s style="width:${Math.round(s.level * 100)}%"></s></u><i>${esc(s.text)}</i><button type="button" data-s="${i}" data-d="1" aria-label="${name}: ${esc(W.more)}">+</button></div>` : '';
      return `${it.head ? `<h3>${esc(it.head)}</h3>` : ''}<div class="ph-row${on ? ' on' : ''}${on && held ? ' held' : ''}${on && m.carry ? ' carry' : ''}${it.tone === 'dim' || it.away ? ' dim' : ''}" data-tone="${it.tone || ''}" style="--h:${hue(it, m.app)}"><button type="button" data-i="${i}"><kbd>${num(i)}</kbd>${p}<span>${name}</span>${side}</button>${lv}</div>`; }).join('');
  }
  const backAt = m => m ? m.items.findIndex(it => it.id === '<') : -1, goBack = () => { const i = backAt(menu); if (i >= 0 && !menu.grab) { hover(i); pick(); } else back(); };
  el.addEventListener('click', e => { const s = e.target.closest('button[data-s]'), t = e.target.closest('button[data-i]'); if (s) { hover(+s.dataset.s); step(+s.dataset.s, +s.dataset.d); } else if (t) { hover(+t.dataset.i); if (!(menu && menu.items[t.dataset.i] && menu.items[t.dataset.i].nudge)) pick(); /* (a level is set by its two buttons, or the wheel's click: a pointer takes hold of nothing) */ } else if (e.target.closest('.ph-back')) goBack(); else if (e.target.closest('.ph-x')) close(); else if (e.target.closest('.ph-say')) tap(); });
  // where the pointer is free (over a menu): the row under it is the chosen one, and the right button steps back
  el.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const t = e.target.closest('button[data-i],button[data-s]'); if (t) hover(+(t.dataset.i ?? t.dataset.s)); });
  el.addEventListener('contextmenu', e => { e.preventDefault(); back(); });
  return { el, tab, cols, get up() { return up; },
    // o.hint: 'key' or 'pad', the way round it, while it is new to him
    draw(o, now) {
      up = o.face !== 'rest'; if (el.hidden === up) { el.hidden = !up; document.body.classList.toggle('phoneup', up); if (!up) drawn = ''; } const t = !!o.tab && !up; if (tab.hidden === t) tab.hidden = !t; if (!up) return;
      const m = menu = o.face === 'menu' ? o.menu : null, lines = m ? null : faceLines(o, T, isTouch), key = m ? JSON.stringify([m.app, m.title, m.sel, !!m.grab, !!m.carry, m.items.map(it => [it.id, it.label, it.mark, it.on, it.level, it.now, it.away, it.head, it.hue])]) : o.face + '|' + lines.join('|');
      if (key !== drawn) { drawn = key; el.dataset.face = o.face; el.toggleAttribute('data-grid', !!(m && m.grid));
        const bi = backAt(m); arrow.hidden = !(m && !m.grid && (bi >= 0 || m.back)); arrow.classList.toggle('on', !!m && bi >= 0 && bi === m.sel);
        if (m) { head.textContent = m.title || (m.app && W[m.app]) || ''; body.innerHTML = m.grid ? grid(m) : `<div class="ph-rows">${rows(m)}</div>`; const s = body.querySelector('.on'); if (s) s.scrollIntoView({ block: 'nearest' }); }
        else { head.textContent = ''; body.innerHTML = `<div class="ph-say"><i class="ph-dot"></i><b>${esc(lines[0] || '')}</b><span>${esc(lines[1] || '')}</span><i class="ph-level"><u></u></i></div>`; } }
      if (clock.textContent !== (o.clock || '')) clock.textContent = o.clock || '';
      const hint = m && o.hint && T.keys[o.hint] ? o.hint + (m.grab ? '+' : '') : ''; if (hint !== said) { said = hint; keys.hidden = !hint; keys.innerHTML = hint ? T.keys[o.hint](!!m.grab).map(([k, does]) => `<span><kbd>${esc(k)}</kbd> ${esc(does)}</span>`).join('') : ''; }
      if (o.face === 'listen') { const u = body.querySelector('.ph-level u'); if (u) u.style.width = Math.round(Math.min(1, o.level || 0) * 100) + '%'; }
      // the map, an app of its own: the screen's own, drawn here a few times a second
      const show = !!(m && m.app === 'map' && o.map); if (map.hidden === show) map.hidden = !show;
      if (show && now - mapAt > 60) { mapAt = now; mx.fillStyle = '#12394a'; mx.fillRect(0, 0, 220, 220); mx.drawImage(o.map, 0, 0, 220, 220); }
    } };
}
