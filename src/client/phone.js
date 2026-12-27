// The phone: the watch's one screen in a battle (the owner, 2026-12-27: everything the watch does, on the phone-shaped device). It shows what wrist.js holds, a menu of rows or a word about a note, in a body on the glass,
// and is only there while there is something on it: the watch's key (B) brings it, the wheel chooses, a click takes, the right button goes back (main.js gives the keys, as it did for the arm). A finger taps a row.
// It is the same over the title and the menus, where a pointer is free: the row under it is the chosen one. Where there is no key to bring it (a touch screen) a small tab at the edge does: o.tab.
// No rules and no state of its own: draw(o) is told once a frame what the watch shows. o: what wristdraw.js's screen takes ({ face, menu, word, kept, clock, seconds, level, talk, live, free, map })
import { esc } from './util.js';

// the lines a face says, from the watch's own words (T: WORDS.watch)
export function faceLines(o, T, touch = false) {
  const f = o.face, two = v => Array.isArray(v) ? v : [v];
  if (f === 'listen') return o.talk ? [(o.live && (o.live.name || o.live.words)) || T.talk, o.live && o.live.name ? o.live.words || '' : ''] : ['0:' + String(Math.floor(o.seconds || 0)).padStart(2, '0'), o.free ? (touch ? T.listenTouch : T.listenFree) : T.listen];
  if (f === 'sent') return two(o.kept ? T.kept : T.sent); if (f === 'done') return two(o.kept ? T.saved : T.done); if (f === 'word') return two(o.word).slice(0, 2);
  return two(T[f] || '');
}
// what stands at the right of a row: a switch, a level with its mark, a mark, or a dot on the one in use
export const rowSide = (it, W) => it.on !== undefined && it.level === undefined ? { kind: 'switch', on: !!it.on, text: it.mark || (it.on ? W.on : W.off) } : it.level !== undefined ? { kind: 'level', level: Math.max(0, Math.min(1, it.level)), text: it.mark || '' } : { kind: 'mark', text: it.mark || (it.now ? '●' : '') };

export function makePhone({ words: T, isTouch = false, pick, hover, close, back = close, tap = () => { }, open = () => { }, root = document.body }) {
  const el = document.createElement('div'); el.id = 'phone'; el.hidden = true; el.dataset.over = '1'; el.innerHTML = '<i class="ph-eye"></i><div class="ph-screen"><div class="ph-head"><b></b><em></em><button type="button" class="ph-x" aria-label="Close">×</button></div><canvas class="ph-map" width="220" height="220" hidden></canvas><div class="ph-body"></div></div>'; root.append(el);
  const tab = document.createElement('button'); tab.id = 'phoneTab'; tab.type = 'button'; tab.hidden = true; tab.dataset.over = '1'; tab.setAttribute('aria-label', T.apps.show); tab.innerHTML = '<i></i>'; root.append(tab); tab.addEventListener('click', e => { e.stopPropagation(); open(); });
  const head = el.querySelector('.ph-head b'), clock = el.querySelector('.ph-head em'), body = el.querySelector('.ph-body'), map = el.querySelector('.ph-map'), mx = map.getContext('2d'), W = T.apps; let drawn = '', mapAt = 0, up = false;
  const label = it => it.label || W[it.as || it.id] || (it.id === '|' ? W.hide : it.id === '<' ? W.back : it.id);
  function rows(m) {
    const held = !!m.grab && !m.carry;
    return m.items.map((it, i) => { const s = rowSide(it, W), on = i === m.sel, side = s.kind === 'switch' ? `<i class="ph-sw" data-on="${s.on}">${esc(s.text)}</i>` : s.kind === 'level' ? `<i class="ph-lv"><u style="width:${Math.round(s.level * 100)}%"></u></i><i>${esc(s.text)}</i>` : `<i>${esc(s.text)}</i>`;
      return `${it.head ? `<h3>${esc(it.head)}</h3>` : ''}<button type="button" data-i="${i}" class="${on ? 'on' : ''}${on && held ? ' held' : ''}${on && m.carry ? ' carry' : ''}${it.tone === 'dim' || it.away || it.on === false ? ' dim' : ''}" data-tone="${it.tone || ''}"><kbd>${isTouch || i > 8 ? '' : i + 1}</kbd><span>${esc(label(it))}</span>${side}</button>`; }).join('');
  }
  el.addEventListener('click', e => { const t = e.target.closest('button[data-i]'); if (t) { hover(+t.dataset.i); pick(); } else if (e.target.closest('.ph-x')) close(); else if (e.target.closest('.ph-say')) tap(); });
  // where the pointer is free (over a menu): the row under it is the chosen one, and the right button steps back
  el.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const t = e.target.closest('button[data-i]'); if (t) hover(+t.dataset.i); });
  el.addEventListener('contextmenu', e => { e.preventDefault(); back(); });
  return { el, tab, get up() { return up; },
    draw(o, now) {
      up = o.face !== 'rest'; if (el.hidden === up) { el.hidden = !up; document.body.classList.toggle('phoneup', up); if (!up) drawn = ''; } const t = !!o.tab && !up; if (tab.hidden === t) tab.hidden = !t; if (!up) return;
      const m = o.face === 'menu' ? o.menu : null, lines = m ? null : faceLines(o, T, isTouch), key = m ? JSON.stringify([m.app, m.title, m.sel, !!m.grab, !!m.carry, m.items.map(it => [it.id, it.label, it.mark, it.on, it.level, it.now, it.away, it.head])]) : o.face + '|' + lines.join('|');
      if (key !== drawn) { drawn = key; el.dataset.face = o.face;
        if (m) { head.textContent = m.title || (m.app && W[m.app]) || ''; body.innerHTML = `<div class="ph-rows">${rows(m)}</div>`; const s = body.querySelector('.on'); if (s) s.scrollIntoView({ block: 'nearest' }); }
        else { head.textContent = ''; body.innerHTML = `<div class="ph-say"><i class="ph-dot"></i><b>${esc(lines[0] || '')}</b><span>${esc(lines[1] || '')}</span><i class="ph-level"><u></u></i></div>`; } }
      clock.textContent = o.clock || '';
      if (o.face === 'listen') { const u = body.querySelector('.ph-level u'); if (u) u.style.width = Math.round(Math.min(1, o.level || 0) * 100) + '%'; }
      // the map, on the row that is the map: the screen's own, drawn here a few times a second
      const show = !!(m && m.items[m.sel] && m.items[m.sel].map && o.map); if (map.hidden === show) map.hidden = !show;
      if (show && now - mapAt > 60) { mapAt = now; mx.fillStyle = '#12394a'; mx.fillRect(0, 0, 220, 220); mx.drawImage(o.map, 0, 0, 220, 220); }
    } };
}
