// The download panel's page (#get), over What's new: what getgame.js says, drawn. main.js owns the state: it opens this and closes it.
import { firstKind, panelOf, rowOf, visitorSystem } from './getgame.js';
import { PROTOCOL } from '../net/protocol.js';
import { WORDS } from './words.js';

const $ = id => document.getElementById(id), W = WORDS.get;
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const system = () => visitorSystem(navigator, matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches);

// the Download button of a version in the list, or null for one with no installer
export function getButton(v, open) { if (!rowOf(v, __APP_VERSION__)) return null; const b = el('button', W.open, 'btn ghost'); b.type = 'button'; b.setAttribute('aria-label', W.openLabel(v)); b.dataset.v = v; b.addEventListener('click', () => open(v, b)); return b; }

export function drawGet(v, kind = null) {
  const sys = system(), row = rowOf(v, __APP_VERSION__), p = panelOf({ v, current: __APP_VERSION__, protocol: PROTOCOL, system: sys, kind: kind || firstKind(row, sys, navigator.userAgent) });
  $('getHead').textContent = W.heading(v); $('getPhone').hidden = !p.phone; $('getDesk').hidden = p.phone; if (p.phone) return;
  const seg = $('getKinds'); seg.textContent = '';
  for (const k of p.kinds) { const b = el('button', W.kinds[k]); b.type = 'button'; b.dataset.kind = k; b.setAttribute('aria-pressed', k === p.kind); b.addEventListener('click', () => { drawGet(v, k); $('getKinds').querySelector(`[data-kind="${k}"]`).focus({ preventScroll: true }); }); seg.append(b); }
  $('getMissing').textContent = p.missing; $('getMissing').hidden = !p.missing;
  $('getLink').href = p.href; $('getSize').textContent = p.size; $('getFile').textContent = p.file;
  const steps = $('getSteps'); steps.textContent = '';
  for (const st of p.steps) { const li = el('li', st.text); if (st.code) li.append(el('code', st.code)); steps.append(li); }
  $('getKnow').replaceChildren(...p.know.map(t => el('li', t)));
}
