// Extras: an optional plug-in point for server operators. A folder named by EXTRAS_DIR may hold `server.mjs`, whose `register(api)` is called once at start (a module that fails to load is logged
// and ignored: the game runs on without it). Nothing here exists unless the folder loads: /api/info says `extras: false` and every /x/ path is a plain 404.
//
// Who may use it: a page sends one code to POST /x/unlock; the server compares a slow hash of it (scrypt) with EXTRAS_KEY_HASH, in constant time, at most 5 tries an address a ten minutes. A good code
// is answered with a short-lived token (30 minutes, for that address); the page sends it over its socket ({ t: 'x', op: 'auth', token }), and that connection is an extras connection from then on.
// Every power a module gives is applied on the server, to connections that did that, never on what a page says it may do.
//
// register(api):
//   api.sim                the simulation's public surface (src/sim/index.js)
//   api.log(text)          a line in the host's log
//   api.allow(fn)          fn(req) -> boolean: gates the static files of `<folder>/public/` (they are served, under /x/, only with a good token and when this says yes; no fn: yes)
//   api.route(fn)          fn(req, res, url, { ip, authed }) -> true when it answered; asked for any /x/ path the core does not own
//   api.tick(fn)           fn(room) each time a room with an extras connection in it is stepped: { code, world, seats: [{ id, name, pilot, soldier, extras }], timeScale(k), send(msg) }
//   api.message(fn)        fn(who, msg) for each { t: 'x', ... } message from an extras connection: who = { id, name, pilot, soldier, room, send(msg) }; room as in tick, or null
//   api.entry({ section, id, icon })  a locked entry for a section of the watch ('dressing'), drawn from the icon at /x/pub/<name>.json ({ d, f }: line and fill paths in a 24 box); pressed, the page asks for the code, and once it is in, the module's own handler (page side) runs
//   api.left(fn)           fn(who, room) when an extras connection leaves a room or goes away: put the room back as it was
// A file `<folder>/public/pub/<name>` is served to anybody (the icons of entries). A file `<folder>/public/look/<id>.mjs` is served to anybody (a page asks for it when a soldier in its room carries that look id, `sim/extras.js`).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as sim from '../src/sim/index.js';
import { slidingWindow, json } from './limits.mjs';

export const TOKEN_MS = 30 * 60e3, TRIES = 5, TRIES_MS = 600e3, MAX_CODE = 512;
const MIME = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8' };

// EXTRAS_KEY_HASH is `scrypt$N$r$p$salt$hash` (base64 parts); tools/extras-hash.mjs makes one from a code read on stdin
export const hashCode = (code, { N = 16384, r = 8, p = 1, salt = crypto.randomBytes(16) } = {}) => new Promise((res, rej) =>
  crypto.scrypt(code, salt, 32, { N, r, p, maxmem: 128 * N * r * 2 }, (e, k) => e ? rej(e) : res(['scrypt', N, r, p, salt.toString('base64'), k.toString('base64')].join('$'))));
export async function checkCode(code, stored) {
  try {
    const [kind, N, r, p, salt, hash] = String(stored).split('$'); if (kind !== 'scrypt' || !hash) return false;
    const want = Buffer.from(hash, 'base64'), got = await new Promise((res, rej) => crypto.scrypt(String(code), Buffer.from(salt, 'base64'), want.length, { N: +N, r: +r, p: +p, maxmem: 128 * +N * +r * 2 }, (e, k) => e ? rej(e) : res(k)));
    return want.length === got.length && crypto.timingSafeEqual(want, got);
  } catch { return false; }
}

export async function loadExtras({ dir, keyHash, log = () => { } } = {}) {
  if (!dir) return null;
  dir = path.resolve(dir);
  if (!keyHash) { log('extras: EXTRAS_DIR is set without EXTRAS_KEY_HASH, so nobody can unlock it: off'); return null; }
  const hooks = { allow: null, routes: [], tick: [], message: [], left: [], entries: [] };
  const api = { sim, log: t => log(`extras: ${String(t).slice(0, 200)}`), allow: fn => { hooks.allow = fn; }, route: fn => hooks.routes.push(fn), tick: fn => hooks.tick.push(fn), message: fn => hooks.message.push(fn), left: fn => hooks.left.push(fn), entry: e => { if (e && /^x[a-z0-9]{1,12}$/.test(e.id) && e.section === 'dressing' && /^\/x\/pub\/[\w.-]+\.json$/.test(e.icon || '')) hooks.entries.push({ section: e.section, id: e.id, icon: e.icon }); } };
  try { const mod = await import(pathToFileURL(path.join(dir, 'server.mjs')).href); await mod.register(api); } catch (e) { log(`extras: not loaded: ${e && e.message}`); return null; }

  const tokens = new Map(), tries = slidingWindow(TRIES, TRIES_MS), pub = path.join(dir, 'public');
  const good = (t, ip) => { const k = tokens.get(String(t || '')); if (!k) return false; if (k.exp < Date.now()) { tokens.delete(t); return false; } return k.ip === ip; };
  const sweep = () => { const now = Date.now(); for (const [t, k] of tokens) if (k.exp < now) tokens.delete(t); };
  const roomView = (r, io) => r && ({ code: r.code, world: r.world, state: r.state, seats: r.players.map(p => ({ id: p.client.id, name: p.name, pilot: p.pilot, soldier: p.pilot != null && r.world ? r.world.pilots[p.pilot].soldier : null, extras: !!p.client.xok })),
    timeScale: k => { r.scale = k > 0 && k < 1 ? k : null; }, send: m => io.broadcast(r, { t: 'x', ...m }) });
  const who = (c, io) => { const r = c.room, p = r && r.players.find(x => x.client === c); return { id: c.id, name: c.name, pilot: p ? p.pilot : null, soldier: p && p.pilot != null && r.world ? r.world.pilots[p.pilot].soldier : null, room: roomView(r, io), send: m => io.send(c, { t: 'x', ...m }) }; };
  const body = (req, res, max, then) => { const parts = []; let size = 0; req.on('data', d => { size += d.length; if (size > max) { if (!res.writableEnded) json(res, 413, { error: 'too big' }); req.destroy(); return; } parts.push(d); }); req.on('end', () => { if (!res.writableEnded) then(Buffer.concat(parts).toString('utf8')); }); };

  return {
    dir, hooks, entries: hooks.entries,
    // true when the request was answered here
    http(req, res, url, ip, headers = {}) {
      const p = url.pathname; if (!p.startsWith('/x/')) return false;
      if (p === '/x/unlock') {
        if (req.method !== 'POST') { json(res, 405, { error: 'POST' }, headers); return true; }
        if (!tries.hit(ip)) { json(res, 429, { error: 'wait' }, headers); return true; }
        body(req, res, 2048, async text => {
          let code; try { code = JSON.parse(text).code; } catch { } if (typeof code !== 'string' || !code || code.length > MAX_CODE) return json(res, 400, { error: 'no' }, headers);
          if (!(await checkCode(code, keyHash))) return json(res, 401, { error: 'no' }, headers);
          sweep(); const token = crypto.randomBytes(24).toString('hex'); tokens.set(token, { ip, exp: Date.now() + TOKEN_MS });
          json(res, 200, { token, module: `/x/client.mjs?t=${token}`, ttl: TOKEN_MS / 1000 }, headers);
        });
        return true;
      }
      const m = /^\/x\/look\/([a-z0-9]{1,24})\.mjs$/.exec(p);
      if (m && (req.method === 'GET' || req.method === 'HEAD')) { serve(req, res, path.join(pub, 'look', m[1] + '.mjs'), headers); return true; }
      const pu = /^\/x\/pub\/([\w.-]+)$/.exec(p); if (pu && (req.method === 'GET' || req.method === 'HEAD')) { serve(req, res, path.join(pub, 'pub', pu[1]), headers); return true; }
      const ok = good(url.searchParams.get('t'), ip);
      for (const fn of hooks.routes) { let hit = false; try { hit = fn(req, res, url, { ip, authed: ok }); } catch { } if (hit) return true; }
      if ((req.method === 'GET' || req.method === 'HEAD') && ok) {
        let allowed = true; try { allowed = !hooks.allow || !!hooks.allow(req); } catch { allowed = false; }
        const file = path.resolve(pub, '.' + path.posix.normalize(p.slice(2)));
        if (allowed && file.startsWith(pub + path.sep)) { serve(req, res, file, headers); return true; }
      }
      res.writeHead(404, headers); res.end('not found'); return true;
    },
    // a { t: 'x' } message from a connection `c` (its `send`, `ip`, `id`, `name`, `room` are the room server's)
    message(c, m, io) {
      if (m.op === 'auth') { if (good(m.token, c.ip)) { c.xok = true; io.send(c, { t: 'x', op: 'ok' }); } else io.send(c, { t: 'x', op: 'no' }); return; }
      if (!c.xok) return; const w = who(c, io); for (const fn of hooks.message) try { fn(w, m); } catch (e) { log(`extras: message: ${e && e.message}`); }
    },
    tick(r, io) { if (!hooks.tick.length || !r.world || !r.players.some(p => p.client.xok)) return; const v = roomView(r, io); for (const fn of hooks.tick) try { fn(v); } catch (e) { log(`extras: tick: ${e && e.message}`); } },
    left(c, r, io) { if (!c.xok) return; const w = who(c, io); w.room = roomView(r, io); for (const fn of hooks.left) try { fn(w, w.room); } catch (e) { log(`extras: left: ${e && e.message}`); } },
  };
}
function serve(req, res, file, headers) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, headers); res.end('not found'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-store', ...headers }); if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(file).pipe(res);
  });
}
