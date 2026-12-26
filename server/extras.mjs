// Extras: an optional plug-in point for server operators. A folder named by EXTRAS_DIR may hold `server.mjs`, whose `register(api)` is called once at start (a module that fails to load is logged
// and ignored: the game runs on without it). Nothing here exists unless the folder loads: /api/info says `extras: false` and every /x/ path is a plain 404.
//
// Who may use it: a page sends one code to POST /x/unlock; the server compares a slow hash of it (scrypt) with EXTRAS_KEY_HASH, in constant time, at most 5 tries an address a ten minutes. A good code
// is answered with a short-lived token (30 minutes, for that address); the page sends it over its socket ({ t: 'x', op: 'auth', token }), and that connection is an extras connection from then on.
// A module that does not finish `register` in 5 seconds or throws is left out and the game boots without it; a hook that throws is caught, and a tick hook that throws 3 times running or takes over 5 ms 5 times running is switched off.
// Every power a module gives is applied on the server, to connections that did that, never on what a page says it may do.
//
// register(api):
//   api.sim                the simulation's public surface (src/sim/index.js)
//                          sim.editWorld(room.world, op) reshapes a live room's world with a sandbox box, dig or fell op (sim/sandbox.js): only this call does, never a player's command;
//                          every page in the room is sent the change and draws it, and one that comes in later is sent them all. They last as long as the room's world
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
import { pipeline } from 'node:stream';
import { pathToFileURL } from 'node:url';
import * as sim from '../src/sim/index.js';
import { slidingWindow, json } from './limits.mjs';

export const TOKEN_MS = 30 * 60e3, TRIES = 5, TRIES_MS = 600e3, SLOW_MS = 30e3, MAX_CODE = 512, MAX_HASHING = 2, REGISTER_MS = 5000, TICK_BAD = 3, TICK_SLOW = 5, TICK_MS = 5;
const MIME = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8' };
const PUB_TYPES = new Set(['.json', '.png', '.svg']); // what /x/pub serves to anybody: the entries' icons

// who a limit is kept for: an address, and for IPv6 its /64 (a person holds a whole /64, so a new address in it is no new person)
export function limitKey(ip) {
  const a = String(ip || ''); if (!a.includes(':')) return a;
  const [h, t = ''] = a.split('::'), head = h ? h.split(':') : [], tail = a.includes('::') && t ? t.split(':') : [], g = [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail];
  return g.slice(0, 4).map(x => (parseInt(x, 16) || 0).toString(16)).join(':') + '::/64';
}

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

// `now`, `tokenMs`, `slowMs`, `registerMs`, `maxHashing` are the tests' to change
export async function loadExtras({ dir, keyHash, log = () => { }, now = Date.now, tokenMs = TOKEN_MS, slowMs = SLOW_MS, registerMs = REGISTER_MS, maxHashing = MAX_HASHING } = {}) {
  if (!dir) return null;
  dir = path.resolve(dir);
  if (!keyHash) { log('extras: EXTRAS_DIR is set without EXTRAS_KEY_HASH, so nobody can unlock it: off'); return null; }
  const hooks = { allow: null, routes: [], tick: [], message: [], left: [], entries: [] }, wrap = (list, fn) => list.push({ fn, bad: 0, slow: 0, off: false });
  const api = { sim, log: t => log(`extras: ${String(t).slice(0, 200)}`), allow: fn => { hooks.allow = fn; }, route: fn => wrap(hooks.routes, fn), tick: fn => wrap(hooks.tick, fn), message: fn => wrap(hooks.message, fn), left: fn => wrap(hooks.left, fn),
    entry: e => { if (e && /^x[a-z0-9]{1,12}$/.test(e.id) && e.section === 'dressing' && /^\/x\/pub\/[\w.-]+\.json$/.test(e.icon || '')) hooks.entries.push({ section: e.section, id: e.id, icon: e.icon }); } };
  // register is raced against a clock: a module that never answers must not hold the game's boot
  let timer; try {
    await Promise.race([(async () => { const mod = await import(pathToFileURL(path.join(dir, 'server.mjs')).href); await mod.register(api); })(), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`register took more than ${registerMs} ms`)), registerMs); })]);
  } catch (e) { log(`extras: not loaded: ${e && e.message}`); return null; } finally { clearTimeout(timer); }

  const tokens = new Map(), fails = slidingWindow(TRIES, TRIES_MS), slowAt = new Map(), pub = path.join(dir, 'public'); let hashing = 0, noise = 0;
  const say = t => { if (noise++ < 20) log(`extras: ${t}`); };
  const good = (t, ip) => { const k = tokens.get(String(t || '')); if (!k) return null; if (k.exp <= now()) { tokens.delete(t); return null; } return k.ip === ip ? k : null; };
  const sweep = () => { const t = now(); for (const [k, v] of tokens) if (v.exp <= t) tokens.delete(k); if (slowAt.size > 64) for (const [k, v] of slowAt) if (t - v > slowMs) slowAt.delete(k); };
  // a hook called so that nothing it does reaches the game loop; a tick hook is also timed, and switched off when it fails or drags
  const call = (h, kind, ...args) => {
    if (h.off) return undefined; const t0 = performance.now();
    try { const r = h.fn(...args); h.bad = 0; if (kind === 'tick') { if (performance.now() - t0 > TICK_MS) { if (++h.slow >= TICK_SLOW) { h.off = true; say('a tick hook took too long, too often: off'); } } else h.slow = 0; } return r; }
    catch (e) { say(`${kind}: ${e && e.message}`); if (kind === 'tick' && ++h.bad >= TICK_BAD) { h.off = true; say('a tick hook failed repeatedly: off'); } return undefined; }
  };
  const live = c => !!c.xok && c.xexp > now(); // an extras connection: it sent a good token, and the token's time is not up
  const roomView = (r, io) => r && ({ code: r.code, world: r.world, state: r.state, seats: r.players.map(p => ({ id: p.client.id, name: p.name, pilot: p.pilot, soldier: p.pilot != null && r.world ? r.world.pilots[p.pilot].soldier : null, extras: live(p.client) })),
    timeScale: k => { r.scale = k > 0 && k < 1 ? k : null; }, send: m => io.broadcast(r, { ...m, t: 'x' }) });
  const who = (c, io, r = c.room) => { const p = r && r.players.find(x => x.client === c); return { id: c.id, name: c.name, pilot: p ? p.pilot : null, soldier: p && p.pilot != null && r.world ? r.world.pilots[p.pilot].soldier : null, room: roomView(r, io), send: m => io.send(c, { ...m, t: 'x' }) }; };
  const left = (c, r, io) => { const w = who(c, io, r); for (const h of hooks.left) call(h, 'left', w, w.room); };
  const body = (req, res, max, then) => { const parts = []; let size = 0; req.on('data', d => { size += d.length; if (size > max) { if (!res.writableEnded) json(res, 413, { error: 'too big' }); req.destroy(); return; } parts.push(d); }); req.on('end', () => { if (!res.writableEnded) then(Buffer.concat(parts).toString('utf8')); }); };

  return {
    dir, hooks, entries: hooks.entries, live,
    // true when the request was answered here
    http(req, res, url, ip, headers = {}) {
      const p = url.pathname; if (!p.startsWith('/x/')) return false;
      if (p === '/x/unlock') {
        if (req.method !== 'POST') { json(res, 405, { error: 'POST' }, headers); return true; }
        body(req, res, 2048, async text => {
          let code; try { code = JSON.parse(text).code; } catch { } if (typeof code !== 'string' || !code || code.length > MAX_CODE) return json(res, 400, { error: 'no' }, headers); // (nothing is counted for a body that is no code)
          const key = limitKey(ip); sweep();
          if (hashing >= maxHashing) return json(res, 429, { error: 'wait' }, headers);
          if (fails.full(key)) { const last = slowAt.get(key) ?? -Infinity; if (now() - last < slowMs) return json(res, 429, { error: 'wait' }, headers); slowAt.set(key, now()); } // locked: one try every slowMs, so a right code still gets in
          hashing++; let ok; try { ok = await checkCode(code, keyHash); } finally { hashing--; }
          if (!ok) { fails.add(key, now()); return json(res, 401, { error: 'no' }, headers); }
          const token = crypto.randomBytes(24).toString('hex'); tokens.set(token, { ip, exp: now() + tokenMs });
          json(res, 200, { token, module: `/x/client.mjs?t=${token}`, ttl: tokenMs / 1000 }, headers);
        });
        return true;
      }
      const get = req.method === 'GET' || req.method === 'HEAD', m = /^\/x\/look\/([a-z0-9]{1,24})\.mjs$/.exec(p);
      if (m && get) { serve(req, res, path.join(pub, 'look', m[1] + '.mjs'), pub, headers); return true; }
      const pu = /^\/x\/pub\/([\w.-]+)$/.exec(p); if (pu && get) { if (PUB_TYPES.has(path.extname(pu[1]))) serve(req, res, path.join(pub, 'pub', pu[1]), pub, headers); else { res.writeHead(404, headers); res.end('not found'); } return true; }
      const ok = !!good(url.searchParams.get('t'), ip);
      for (const h of hooks.routes) if (call(h, 'route', req, res, url, { ip, authed: ok })) return true;
      if (get && ok) {
        let allowed = true; if (hooks.allow) { try { allowed = !!hooks.allow(req); } catch { allowed = false; } }
        const file = path.resolve(pub, '.' + path.posix.normalize(p.slice(2)));
        if (allowed && file.startsWith(pub + path.sep)) { serve(req, res, file, pub, headers); return true; }
      }
      res.writeHead(404, headers); res.end('not found'); return true;
    },
    // a { t: 'x' } message from a connection `c` (its `id`, `name`, `ip`, `room` are the room server's)
    message(c, m, io) {
      if (m.op === 'auth') { const k = good(m.token, c.ip); if (k) { c.xok = true; c.xexp = k.exp; io.send(c, { t: 'x', op: 'ok' }); } else io.send(c, { t: 'x', op: 'no' }); return; }
      if (c.xok && !live(c)) { c.xok = false; if (c.room) left(c, c.room, io); return; } // its token ran out: it is as any other connection until it sends a new one
      if (!c.xok) return; const w = who(c, io); for (const h of hooks.message) call(h, 'message', w, m);
    },
    tick(r, io) {
      for (const p of r.players) if (p.client.xok && !live(p.client)) { p.client.xok = false; left(p.client, r, io); }
      if (!hooks.tick.length || !r.world || !r.players.some(p => live(p.client))) return; const v = roomView(r, io); for (const h of hooks.tick) call(h, 'tick', v);
    },
    left(c, r, io) { if (c.xok) left(c, r, io); },
  };
}
// a kept file, but only one that is still inside the folder once links are followed
function serve(req, res, file, root, headers) {
  fs.realpath(file, (e1, real) => fs.realpath(root, (e2, base) => {
    if (e1 || e2 || !real.startsWith(base + path.sep)) { res.writeHead(404, headers); res.end('not found'); return; }
    fs.stat(real, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404, headers); res.end('not found'); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(real)] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-store', ...headers }); if (req.method === 'HEAD') { res.end(); return; }
      pipeline(fs.createReadStream(real), res, () => { }); // closes the file when the client hangs up, and a file gone since the stat is not a crash
    });
  }));
}
