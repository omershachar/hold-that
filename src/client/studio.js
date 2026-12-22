// The replay, held: a bar under the picture to step through it and, where there is somebody to send it to (the test room), a line to write what is wrong, sent with the picture as it stands.
// main.js holds the replay and its camera (LK, lkCamera); this is the bar and nothing else. d: { el, W (words.js replay.studio), hold(), step(ticks), seek(tick), close(), send(words) or null }
export function makeStudio(d) {
  const { el, W } = d, b = (id, t, label = t) => `<button type="button" data-s="${id}" title="${t}" aria-label="${t}">${label}</button>`; let busy = false;
  el.innerHTML = `<div class="st-row">${b('prev', W.prev, '&#8249;')}${b('play', W.play, W.play)}${b('next', W.next, '&#8250;')}<input type="range" step="1" aria-label="${W.where}"><output></output>${b('close', W.close)}</div>
    <form class="st-row st-note"><input type="text" maxlength="600" placeholder="${W.note}" aria-label="${W.note}"><button type="submit">${W.send}</button></form><p class="st-say" role="status"></p>`;
  const range = el.querySelector('input[type=range]'), out = el.querySelector('output'), form = el.querySelector('form'), note = form.querySelector('input'), says = el.querySelector('.st-say'), play = el.querySelector('[data-s=play]'), tell = t => { says.textContent = t; };
  el.addEventListener('click', e => { const t = e.target.closest('[data-s]'); if (!t) return; const s = t.dataset.s; if (s === 'close') d.close(); else if (s === 'play') d.hold(); else d.step(s === 'next' ? 1 : -1); });
  range.addEventListener('input', () => d.seek(+range.value));
  form.addEventListener('submit', async e => { e.preventDefault(); const words = note.value.trim(); if (busy || !words) { note.focus(); return; } busy = true; tell(W.sending); let ok = false; try { ok = await d.send(words); } catch { } busy = false; tell(ok ? W.sent : W.failed); if (ok) note.value = ''; });
  return {
    get open() { return !el.hidden; }, get typing() { return document.activeElement === note; }, note, tell,
    show(on, canSend) { el.hidden = !on; form.hidden = !canSend; if (on) tell(W.look); else note.blur(); },
    draw(P, held) { range.min = Math.ceil(P.plan.from); range.max = Math.floor(P.plan.to); if (document.activeElement !== range || !held) range.value = P.t; const s = (P.t - P.plan.hit) / 60; out.textContent = `${s < 0 ? '−' : '+'}${Math.abs(s).toFixed(2)} s`; const t = held ? W.play : W.pause; if (play.textContent !== t) { play.textContent = t; play.title = t; play.setAttribute('aria-label', t); } },
  };
}
