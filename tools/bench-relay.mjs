// The workbench's relay: how an agent on this machine drives the sandbox page the owner has open, and gets back what
// he does there. Development only. `mise run sandbox` starts it inside the sandbox's own dev server (the plugin in
// vite.config.js, with BENCH=1), so it listens where the sandbox listens and nowhere else; tools/bench.mjs talks to it.
//
//   the page:  GET  /bench/events?id=   a stream of orders (server-sent events)
//              POST /bench/tele         what it is showing, five times a second
//              POST /bench/recording    a finished recording   -> <dir>/<time>-<situation>.json
//              POST /bench/shot         one picture, a JPEG    -> <dir>/<time>-<situation>.jpg
//   the agent: GET  /bench/status       the pages connected
//              POST /bench/cmd          { cmd: load | set | say | view | speed | record | shot, ... }
//              GET  /bench/watch        a stream of the pages' telemetry
//
// It only passes on what it understands: a load must name a situation or a screen that exists, with parameters from a
// short list; files are written under its own folder with names it makes itself. A request from another site's page
// (an Origin that is not this server) is refused, so a web page the owner visits cannot drive his game.
import fs from 'node:fs';
import path from 'node:path';
import { KNOB_KEYS, knobValue } from '../src/sandbox/knobs.js';

const PARAMS = ['variant', 'style', 'bot', 'level', 'size', 'touch', 'pad', 'speed', 'paused', 'quality', 'view', 'who', ...KNOB_KEYS], WORD = /^[A-Za-z0-9._-]{1,24}$/;
const SPEEDS = [1, 0.5, 0.25, 0], VIEWS = ['play', 'free', 'follow', 'next', 'prev'];
const stamp = (d = new Date()) => d.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
const safe = s => String(s || 'none').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40) || 'none';

// what an order must look like before it is passed on. Returns { order } or { error }
export function checkCommand(m, items) {
  if (!m || typeof m !== 'object') return { error: 'not a command' };
  if (m.cmd === 'load') {
    const kind = items.situations.includes(m.id) ? 'situation' : items.screens.includes(m.id) ? 'screen' : null;
    if (!kind) return { error: `no situation or screen is called "${String(m.id).slice(0, 40)}". Situations: ${items.situations.join(', ')}. Screens: ${items.screens.join(', ')}` };
    const q = new URLSearchParams([[kind, m.id]]);
    for (const [k, v] of Object.entries(m.params || {})) { if (!PARAMS.includes(k)) return { error: `"${k}" is not a parameter. They are: ${PARAMS.join(', ')}` }; if (!WORD.test(String(v))) return { error: `"${k}" has a value that is not a plain word` }; q.set(k, String(v)); }
    return { order: { t: 'load', hash: q.toString() } };
  }
  // a tuning knob, on the scenario that is running: a number inside the knob's range, or "default" for the rules' own
  if (m.cmd === 'set') { const knobs = {}, e = Object.entries(m.params || {}); if (!e.length) return { error: `set what? The knobs: ${KNOB_KEYS.join(', ')}` };
    for (const [k, v] of e) { if (!KNOB_KEYS.includes(k)) return { error: `"${k}" is not a knob. They are: ${KNOB_KEYS.join(', ')}` }; if (v === 'default') { knobs[k] = null; continue; } const n = knobValue(k, v); if (n === null) return { error: `"${k}" takes a number, or "default"` }; knobs[k] = n; }
    return { order: { t: 'set', knobs } }; }
  if (m.cmd === 'say') { const text = typeof m.text === 'string' ? m.text.trim().slice(0, 400) : ''; return text ? { order: { t: 'say', text } } : { error: 'say what?' }; }
  if (m.cmd === 'view') { if (!VIEWS.includes(m.mode)) return { error: `view is one of: ${VIEWS.join(', ')}` }; const who = m.who == null ? null : Number(m.who); if (who !== null && !(Number.isInteger(who) && who >= 0 && who < 200)) return { error: 'follow takes a soldier number' }; return { order: { t: 'view', mode: m.mode, who } }; }
  if (m.cmd === 'speed') { const s = Number(m.speed); return SPEEDS.includes(s) ? { order: { t: 'speed', speed: s } } : { error: `speed is one of: ${SPEEDS.join(', ')} (0 pauses)` }; }
  if (m.cmd === 'step') return { order: { t: 'step' } };
  if (m.cmd === 'restart') return { order: { t: 'restart' } };
  if (m.cmd === 'record') return m.what === 'start' || m.what === 'stop' ? { order: { t: 'record', what: m.what } } : { error: 'record start, or record stop' };
  if (m.cmd === 'shot') return { order: { t: 'shot' } };
  return { error: `no command "${String(m.cmd).slice(0, 20)}"` };
}

// items: { situations: [ids], screens: [ids] }; dir: where recordings and pictures go; wait: ms to wait for a page to send a file back
export function createRelay({ items, dir, wait = 20000, log = () => { } }) {
  const pages = new Map(), watchers = new Set(), waiting = new Set(); let seq = 0;
  const json = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); return true; };
  const read = (req, max) => new Promise((ok, no) => { const parts = []; let n = 0; req.on('data', c => { n += c.length; if (n > max) { no(new Error('too big')); req.destroy(); } else parts.push(c); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch { no(new Error('not JSON')); } }); req.on('error', no); });
  const sse = res => { res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' }); res.write(': hello\n\n'); };
  const send = (res, m) => { try { res.write(`data: ${JSON.stringify(m)}\n\n`); } catch { } };
  const status = () => ({ pages: [...pages.values()].map(p => ({ id: p.id, since: p.since, ...p.info })) });
  const save = (name, data) => { fs.mkdirSync(dir, { recursive: true }); const file = path.join(dir, name); fs.writeFileSync(file, data); log(`saved ${file}`); return file; };
  // a file a page was asked for: whoever asked is told as each one comes, and stops waiting when every page has answered
  const expect = (kind, n) => new Promise(ok => { const w = { kind, files: [], left: n, done: () => { clearTimeout(t); waiting.delete(w); ok(w.files); } }, t = setTimeout(w.done, wait); waiting.add(w); });
  const arrived = (kind, file) => { for (const w of [...waiting]) if (w.kind === kind) { w.files.push(file); if (--w.left <= 0) w.done(); } };
  const keep = setInterval(() => { for (const p of pages.values()) try { p.res.write(': still here\n\n'); } catch { } for (const w of watchers) try { w.write(': still here\n\n'); } catch { } }, 15000); keep.unref();

  async function handle(req, res) {
    const url = new URL(req.url, 'http://x'); if (!url.pathname.startsWith('/bench/')) return false;
    const origin = req.headers.origin; if (origin) { let host = ''; try { host = new URL(origin).host; } catch { } if (host !== req.headers.host) return json(res, 403, { error: 'this relay answers its own page and the command line only' }); }
    const at = url.pathname.slice(7);
    try {
      if (req.method === 'GET' && at === 'status') return json(res, 200, status());
      if (req.method === 'GET' && at === 'events') {
        const id = safe(url.searchParams.get('id')) + '-' + (++seq); sse(res); const p = { id, res, since: new Date().toISOString(), info: {} }; pages.set(id, p); send(res, { t: 'hello', id }); log(`page ${id} connected`);
        req.on('close', () => { pages.delete(id); log(`page ${id} left`); }); return true;
      }
      if (req.method === 'GET' && at === 'watch') { sse(res); watchers.add(res); req.on('close', () => watchers.delete(res)); return true; }
      if (req.method !== 'POST') return json(res, 404, { error: 'nothing here' });
      if (!/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 415, { error: 'send JSON' });
      if (at === 'tele') { const m = await read(req, 64e3), p = pages.get(m.id); if (!p) return json(res, 410, { error: 'not connected' }); if (m.info && typeof m.info === 'object') p.info = m.info; for (const w of watchers) send(w, { id: p.id, ...m.tele }); return json(res, 200, { ok: true }); }
      if (at === 'recording') { const m = await read(req, 96e6), rec = m.rec; if (!pages.has(m.id)) return json(res, 410, { error: 'not connected' }); if (!rec || rec.kind !== 'battleroom-bench' || !Array.isArray(rec.steps)) return json(res, 400, { error: 'not a recording' });
        const file = save(`${stamp()}-${safe(rec.situation)}.json`, JSON.stringify(rec)); arrived('recording', file); return json(res, 200, { ok: true, file }); }
      if (at === 'shot') { const m = await read(req, 8e6), d = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(m.jpeg || ''); if (!pages.has(m.id)) return json(res, 410, { error: 'not connected' }); if (!d) return json(res, 400, { error: 'not a JPEG' });
        const file = save(`${stamp()}-${safe(m.situation)}.jpg`, Buffer.from(d[1], 'base64')); arrived('shot', file); return json(res, 200, { ok: true, file }); }
      if (at === 'cmd') {
        const c = checkCommand(await read(req, 64e3), items); if (c.error) return json(res, 400, { error: c.error });
        const n = pages.size; if (!n) return json(res, 409, { error: 'no page is connected: open the sandbox link in a browser first' });
        const back = c.order.t === 'shot' ? expect('shot', n) : c.order.t === 'record' && c.order.what === 'stop' ? expect('recording', n) : null;
        for (const p of pages.values()) send(p.res, c.order); log(`${c.order.t} to ${n} page${n === 1 ? '' : 's'}`);
        return json(res, 200, { ok: true, pages: n, order: c.order, ...(back ? { files: await back } : {}) });
      }
      return json(res, 404, { error: 'nothing here' });
    } catch (e) { return json(res, 400, { error: String(e.message || e) }); }
  }
  return { handle, status, close() { clearInterval(keep); for (const p of pages.values()) p.res.end(); for (const w of watchers) w.end(); for (const w of [...waiting]) w.done(); } };
}
