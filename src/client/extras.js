// The page's side of a server's extras (server/extras.mjs). Only where GET /api/info says `extras: true`, and lists `entries` (what the server declares: a section of the watch, an id, the address of its icon): the watch
// shows each in that section. Pressed before the code is known it opens one small field; the code goes to POST /x/unlock, and a good one is answered with a token and the address of the server's own client module,
// which the page imports and hands `api`. The page keeps the code in this browser, so it is typed once; after that a press is the module's.
// Nothing is on the screen, in the watch or in the page's files for a server without extras. What a module may do is only what api offers; its powers are the server's, checked there by the token.
import * as THREE from 'three';
import { registerLook, lookReady, looksMessage } from './looks.js';
import { xhook } from './net.js';
import { HOME } from './watchapps.js';
import { ICONS } from './watchicons.js';
import { WORDS } from './words.js';

const KEY = 'hold-that.xk';
export const XAPPS = { lists: {}, ids: [], show: {}, entries: [], press: {}, on: {}, rows: section => XAPPS.entries.filter(e => e.section === section).map(e => ({ id: e.id, label: '', stay: true, now: !!(XAPPS.on[e.id] && XAPPS.on[e.id]()), run: () => pressed(e.id) })) }; // the watch apps a module added (main.js reads them)
const S = { on: false, token: '', at: 0, ttl: 0, mod: null, msg: [], frame: [], step: [], loaded: false, busy: null }, ctx = {};
const saved = { get: () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } }, set: v => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch { } } };

// the token is kept for the tab (sessionStorage), so a reload does not ask the server for another; the code itself is kept in clear in this browser's localStorage, on purpose: it is typed once
const TKEY = 'hold-that-x', MODULE = /^\/x\/client\.mjs\?t=[0-9a-f]{48}$/;
export const moduleOk = a => typeof a === 'string' && MODULE.test(a); // the one address a page will import a module from
export function cachedToken(store, nowMs) { try { const j = JSON.parse(store.getItem(TKEY) || 'null'); return j && moduleOk(j.module) && j.exp > nowMs + 60000 ? j : null; } catch { return null; } }
async function unlock(code) {
  const r = await fetch('/x/unlock', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) });
  if (!r.ok) return r.status === 401 ? 'no' : 'wait';
  const j = await r.json(); if (!moduleOk(j.module) || typeof j.token !== 'string') return 'wait';
  S.token = j.token; S.at = performance.now(); S.ttl = (j.ttl || 1800) * 1000; S.module = j.module; try { sessionStorage.setItem(TKEY, JSON.stringify({ token: j.token, module: j.module, exp: Date.now() + S.ttl })); } catch { } return 'ok';
}
// a token this tab already has, if it still has time
function reuse() { const j = cachedToken(sessionStorage, Date.now()); if (!j) return false; S.token = j.token; S.module = j.module; S.ttl = j.exp - Date.now(); S.at = performance.now(); return true; }
// the token a connection should present: a new one when the old is nearly out of time
async function fresh() { if (S.token && performance.now() - S.at < S.ttl - 60000) return S.token; if (reuse() && performance.now() - S.at < S.ttl - 60000) return S.token; const c = saved.get(); if (c && (await unlock(c)) === 'ok') return S.token; return ''; }
const auth = async n => { const t = await fresh(); if (t && n && n.ws && n.ws.readyState === 1) n.send({ t: 'x', op: 'auth', token: t }); };

function addApp({ id, icon, icons = {}, label = '', rows, show = () => true }) {
  if (!/^x[a-z0-9]{1,12}$/.test(id) || XAPPS.ids.includes(id)) return; XAPPS.ids.push(id); XAPPS.lists[id] = rows; XAPPS.show[id] = show; HOME.push(id); Object.assign(ICONS, icons); ICONS[id] = icon || { d: 'M12 3l2.6 6 6.4.6-4.800 4.300 1.400 6.300L12 17l-5.600 3.200 1.400-6.300L3 9.600 9.400 9z' }; WORDS.watch.apps[id] = label;
}
// what a module is handed. ops: sandbox ops (sim/sandbox.js) queued into the page's own battle, sanitized there as any; play: a staged scene (sim/scenes.js) opened as the watch's room list does,
// and play(id, { seat: true }) gives the player his seat in it even where the scene would have him watch (its seats far from the middle).
// Both only in a battle of your own: online they do nothing and say false
const OPS_MOST = 64;
export function pageApi() {
  const off = () => !!(ctx.net && ctx.net());
  return { THREE, look: registerLook, watch: addApp, token: () => S.token, online: () => !!(ctx.net && ctx.net()), world: () => ctx.world(), me: () => ctx.me(), camera: ctx.camera, scene: ctx.scene,
    preload: id => lookReady(id), deliver: m => looksMessage(m), sim: ctx.sim, entry: (id, press, on) => { XAPPS.press[id] = press; XAPPS.on[id] = on; },
    send: m => { const n = ctx.net && ctx.net(); if (n) n.send({ ...m, t: 'x' }); }, onMessage: fn => S.msg.push(fn), frame: fn => S.frame.push(fn), step: fn => S.step.push(fn),
    ops: (...l) => { if (off() || !ctx.ops) return false; l = l.filter(o => o && typeof o === 'object').slice(0, OPS_MOST); if (l.length) ctx.ops(...l); return true; },
    play: (id, o) => !off() && typeof id === 'string' && !!ctx.play && ctx.play(id, o && o.seat === true ? { seat: true } : undefined) === true };
}
async function load() {
  if (S.loaded) return true;
  const api = pageApi();
  if (!moduleOk(S.module)) return false;
  try { const mod = await import(/* @vite-ignore */ S.module); await mod.default(api); S.loaded = true; auth(ctx.net && ctx.net()); setInterval(() => auth(ctx.net && ctx.net()), 10 * 60e3); return true; } catch (e) { console.warn('extras', e && e.message); return false; }
}
xhook.message = m => { for (const fn of S.msg) try { fn(m); } catch { } looksMessage(m); };
xhook.welcome = n => { if (S.on && S.loaded) auth(n); };

// the one field: a key, and nothing to read. Enter sends, Esc puts it away; a wrong code shakes it
function field(done) {
  if (document.getElementById('xk')) return; const box = document.createElement('div'); box.id = 'xk';
  box.style.cssText = 'position:fixed;left:50%;top:60%;transform:translateX(-50%);z-index:99;display:flex;align-items:center;gap:10px;padding:8px 12px;background:#0b1217ee;border:1px solid #51616b;border-radius:12px';
  box.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#f2f7f9" stroke-width="2" stroke-linecap="round"><circle cx="8" cy="12" r="4.5"/><path d="M12.500 12H22M18 12v4M21 12v3"/></svg><input type="password" autocomplete="off" spellcheck="false" style="width:200px;background:#070c10;color:#f2f7f9;border:1px solid #51616b;border-radius:8px;padding:8px 10px;font:16px monospace">';
  const inp = box.querySelector('input'), bye = () => { box.remove(); window.removeEventListener('keydown', esc, true); }, esc = e => { if (e.code === 'Escape') { e.stopPropagation(); bye(); } };
  inp.addEventListener('keydown', async e => { e.stopPropagation(); if (e.code === 'Escape') { bye(); return; } if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return; e.preventDefault();
    const code = inp.value; inp.value = ''; if (!code) return; const r = await unlock(code);
    if (r === 'ok') { saved.set(code); bye(); if (await load() && done) done(); } else { box.animate([{ transform: 'translateX(-50%) translateX(-8px)' }, { transform: 'translateX(-50%) translateX(8px)' }, { transform: 'translateX(-50%)' }], { duration: 220 }); setTimeout(bye, 230); } });
  inp.addEventListener('keyup', e => e.stopPropagation()); window.addEventListener('keydown', esc, true); document.body.append(box); inp.focus();
}
// a watch entry the server declared was pressed: the module's, once it is in; before, the field
function pressed(id) { if (S.loaded && XAPPS.press[id]) XAPPS.press[id](); else field(() => XAPPS.press[id] && XAPPS.press[id]()); }
// main.js: world() the world being played, me() its player's soldier, net() the room connection or null, camera, scene, cancelHold() lets go of a wheel press the watch took for a talk,
// ops(...o) queues sandbox ops into your own battle, play(id, { seat }) opens a staged scene (true when it did), seat: true taking the player's seat in it
export async function startExtras(c) {
  Object.assign(ctx, c); if (!/^https?:$/.test(location.protocol)) return;
  let info = null; try { info = await (await fetch('/api/info', { cache: 'no-store' })).json(); S.on = !!(info && info.extras); } catch { }
  if (!S.on) return;
  for (const e of (info.entries || [])) if (e && /^x[a-z0-9]{1,12}$/.test(e.id) && e.section === 'dressing' && /^\/x\/pub\/[\w.-]+\.json$/.test(e.icon || '')) { try { ICONS[e.id] = await (await fetch(e.icon)).json(); XAPPS.entries.push({ section: e.section, id: e.id }); } catch { } }
  const code = saved.get(); if (code) { if (reuse() && await load()) return; try { sessionStorage.removeItem(TKEY); } catch { } const r = await unlock(code); if (r === 'ok') await load(); else if (r === 'no') saved.set(''); }
}
export const extrasFrame = dt => { for (const fn of S.frame) try { fn(dt); } catch { } };
export const extrasStep = w => { for (const fn of S.step) try { fn(w); } catch { } };
