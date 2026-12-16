// The watch where there is no arm to wear it: over the title and every menu. The same screen as the wrist's (wristdraw.js makeScreen) in a case of the page's own. Down, it is small in the title's corner and shows the time;
// up, it stands at the pointer, so the row you want is under your hand. What is on it is wrist.js's menu, as in a battle: this file only shows it and says where it was pressed.
import { makeScreen } from './wristdraw.js';

// can(): a menu is up that the watch may stand over; rest(): it is shown small; open(): puts the first list on it; wrist: wrist.js's; pick(): takes the chosen row; hover(i): the pointer is on row i; turn(d): a row on or back
export function menuWatch({ can, rest, open, wrist, pick, hover, turn, root = document.body }) {
  const el = document.createElement('div'), screen = makeScreen(); el.id = 'menuwatch'; el.hidden = true; el.innerHTML = '<i class="strap"></i><i class="crown"></i><div class="case"></div>'; el.lastChild.append(screen.canvas); root.append(el);
  const M = { up: false, x: innerWidth / 2, y: innerHeight / 2, moved: false, sx: 0, sy: 0 };
  const row = e => { const r = screen.canvas.getBoundingClientRect(); return screen.itemAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); };
  // where the pointer is, as much of it as fits
  function stand() { M.up = true; M.moved = false; M.sx = M.x; M.sy = M.y; el.hidden = false; el.classList.add('up');
    const w = el.offsetWidth, h = el.offsetHeight, in_ = (v, size, all) => Math.max(8, Math.min(all - size - 8, v - size / 2)); el.style.left = in_(M.x, w, innerWidth) + 'px'; el.style.top = in_(M.y, h, innerHeight) + 'px';
  }
  const raise = () => { if (!can()) return; stand(); open(); };
  function lower() { M.up = false; el.classList.remove('up'); el.style.left = el.style.top = ''; wrist.close(); }
  // the middle button raises it and puts it away; up, every press is its own: on it or where it was raised takes the chosen one, anywhere else puts it away
  window.addEventListener('pointerdown', e => {
    M.x = e.clientX; M.y = e.clientY; M.eat = M.take = false; if (!can()) return; const on = el.contains(e.target);
    if (e.button === 1) { e.stopPropagation(); return; } // (taken on the mousedown: a browser lets a page open sound on that and not on this)
    if (M.up && wrist.free) { e.preventDefault(); e.stopPropagation(); M.eat = true; M.send = true; return; } // a note is being said: the let-go sends it, so a finger held down while talking does what it looks like
    if (!M.up) { if (on) { e.preventDefault(); e.stopPropagation(); M.eat = true; raise(); } return; }
    e.preventDefault(); e.stopPropagation(); M.eat = true; if (e.button !== 0) { wrist.back(); return; }
    if (!on && M.moved) { lower(); return; } const i = M.moved || e.pointerType !== 'mouse' ? row(e) : -1; if (i >= 0 && e.pointerType === 'mouse') hover(i); M.at = e.pointerType === 'mouse' ? -1 : i; M.dy = e.pointerType === 'mouse' ? null : e.clientY; M.take = true;
  }, true);
  // the row is taken on the click, not on the press: a battle it starts may then take the mouse
  for (const k of ['mousedown', 'mouseup', 'click', 'auxclick', 'contextmenu']) window.addEventListener(k, e => {
    if (k === 'mousedown' && e.button === 1 && can()) { e.preventDefault(); e.stopPropagation(); M.mid = true; if (!M.up) stand(); wrist.press(true); return; } // held, you talk to it: a short press is the list, or puts it away
    if (!M.eat) return; e.preventDefault(); e.stopPropagation(); if (k === 'click' || k === 'auxclick' || k === 'contextmenu') { M.eat = false; if (M.take) { M.take = false; if (M.at >= 0) hover(M.at); pick(); } }
  }, true);
  // a finger has no wheel: dragged, it rolls the rows, and then the let-go takes nothing
  for (const k of ['pointerup', 'pointercancel']) window.addEventListener(k, e => { M.dy = null; if (M.send) { M.send = false; if (wrist.free) wrist.press(); } if (M.mid && (e.button === 1 || k === 'pointercancel')) { M.mid = false; wrist.release(k === 'pointercancel'); } }, true);
  window.addEventListener('pointermove', e => { M.x = e.clientX; M.y = e.clientY; if (!M.up) return; if (e.pointerType !== 'mouse') { if (M.dy != null && Math.abs(e.clientY - M.dy) > 34) { turn(e.clientY < M.dy === !(wrist.menu && wrist.menu.grab && !wrist.menu.carry) ? 1 : -1); M.dy = e.clientY; M.take = false; } return; } if (!M.moved && Math.hypot(M.x - M.sx, M.y - M.sy) < 6) return; M.moved = true; const i = el.contains(e.target) ? row(e) : -1; if (i >= 0) hover(i); }, true);
  return { get up() { return M.up; }, raise, show() { if (!M.up && can()) stand(); }, lower, el,
    // the wheel turns the rows: the pointer lies still again until it is moved
    still() { M.moved = false; M.sx = M.x; M.sy = M.y; },
    // once a frame
    draw(o, now) {
      const on = can(); if (M.up && (!on || wrist.face === 'rest')) lower(); const show = M.up || (on && rest()); if (el.hidden === show) el.hidden = !show; if (!show) return;
      screen.draw(M.up && !(o.face === 'open' && wrist.held) ? o : { face: 'time', clock: o.clock }, now);
    } };
}
