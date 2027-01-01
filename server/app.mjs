// The game server as a library: static files for the built client, the multiplayer room server on
// /ws, and an optional diagnostics log. server/serve.mjs is the command-line entry point.
//
//   GET  /              the game (dist/; hashed assets are cached for a year)
//   GET  /api/info      { name, version, protocol, multiplayer, diagnostics }: what this server offers
//   GET  /healthz       200 "ok"
//   GET  /status        the host's status page                    (only with a status token, and only to who has it)
//   GET  /api/status    what that page shows, as JSON             (the same rule; see beside/services/status/status.mjs)
//   WS   /ws            multiplayer rooms (see src/net/protocol.js)
//   WS   /ws/pair       two players on two computers, a session of their own (see pair.mjs)
//   POST /log           diagnostics batches from the page        (only with diagnostics on)
//   GET  /logs?n=300    the last readable log lines               (only with diagnostics on; token if set)
//   GET  /logs/stream   live tail as server-sent events           (only with diagnostics on; token if set)
//   POST /api/journey   a batch of anonymous play moments (beside/services/counts/moments.js), kept in a daily file; only with a journey folder
//   POST /api/report    a player's report from the game (F5): words or voice, a picture, the battle (only with an inbox)
//   GET  /api/report/:id what became of it: the agent's questions to the player and the branch to play (only with an inbox)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createRooms } from './rooms.mjs';
import { createPairs } from './pair.mjs';
import { knows, parsePeople } from './known.mjs';
import { openServices } from './beside.mjs';
import { PROTOCOL } from '../src/net/protocol.js';
import { createSetup } from './setup.mjs'; import { cleanShare, forEveryone } from '../src/net/share.js';
import { json as reply, same } from './limits.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm', '.zip': 'application/zip', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.mp4': 'video/mp4' };
// everything the page needs is served from here: no third-party hosts. connect-src allows any host so a
// player can join a room on another server: the page asks that server's /api/info first, then opens its socket
const ROOM_LINK = /^\/r\/[A-Za-z]{4}\/?$/; // the share link of a room: the game's page, which reads the code
const SECURITY = {
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' http: https: ws: wss:; worker-src 'self'; manifest-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
};
// Voice orders' worker (beside/services/voice/voiceworker.js) runs Vosk, which is WebAssembly, and its glue (Emscripten's embind) also builds functions from
// strings: that script, and nothing else, may compile both. A worker runs under the policy sent with its own script, so the page keeps the one above.
// desktop/main.cjs does the same
const VOICE_WORKER = /^\/assets\/voiceworker-[\w-]+\.js$/, WORKER_CSP = { 'content-security-policy': SECURITY['content-security-policy'].replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'") };
const MAX_BODY = 256 * 1024, MAX_EVENTS = 500, MAX_STREAM_BACKLOG = 1024 * 1024;

// append-only log files with size-based rotation; writes are buffered streams, never blocking the loop
function logFile(file, maxBytes) {
  let size = 0; try { size = fs.statSync(file).size; } catch { }
  const open = () => fs.createWriteStream(file, { flags: 'a' }).on('error', () => { }); // a log that cannot be written (its folder gone) is lost, it never takes the server down
  let out = open();
  return {
    write(line) {
      const buf = line + '\n'; size += Buffer.byteLength(buf);
      if (size > maxBytes) { out.end(); try { fs.renameSync(file, file + '.1'); } catch { } out = open(); size = Buffer.byteLength(buf); }
      out.write(buf);
    },
    end() { out.end(); },
  };
}
// the last n lines without reading the whole file: scan backwards from the end in chunks
function tail(file, n) {
  let fd; try { fd = fs.openSync(file, 'r'); } catch { return ''; }
  try {
    const size = fs.fstatSync(fd).size; let pos = size, text = '', lines = 0; const chunk = 64 * 1024;
    while (pos > 0 && lines <= n) { const len = Math.min(chunk, pos); pos -= len; const b = Buffer.alloc(len); fs.readSync(fd, b, 0, len, pos); text = b.toString('utf8') + text; lines = text.split('\n').length - 1; }
    return text.trimEnd().split('\n').slice(-n).join('\n');
  } finally { fs.closeSync(fd); }
}
// client-supplied strings go into a line-oriented log and an SSE stream: no newlines, bounded length
const clean = (v, n = 32) => String(v ?? '').replace(/[^\x20-\x7e]/g, '?').slice(0, n);
const stamp = () => new Date().toISOString();
// Who is asking. The game is often served behind a proxy on the same machine (Tailscale Funnel, a Cloudflare tunnel, Docker's port forward), where every request's peer is the proxy and the
// real address is only in the header the proxy adds. That header is believed only when the peer is this machine or a Docker bridge's gateway (a .1 in 172.16.0.0/12): anyone else could write it
// themselves. The proxy appends the address it saw to x-forwarded-for, so the last entry is the one to take, not the first
const peerOf = req => String(req.socket.remoteAddress || '?').replace('::ffff:', '');
const trustedPeer = a => a === '::1' || /^127\./.test(a) || /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.1$/.test(a);
// Also believed: the proxies the host names (TRUSTED_PROXIES, IPv4 addresses or a.b.c.d/n, e.g. the file server in front, which sits on Docker's network at an address that is not a gateway's). Each is [network, mask] as unsigned numbers
const v4 = a => { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(a); return m && m.slice(1).every(n => +n < 256) ? ((+m[1] << 24 | +m[2] << 16 | +m[3] << 8 | +m[4]) >>> 0) : null; };
export function parseProxies(list) {
  const out = [];
  for (const raw of String(list || '').split(',').map(s => s.trim()).filter(Boolean)) {
    const [a, bits = '32'] = raw.split('/'), n = v4(a), b = /^\d{1,2}$/.test(bits) ? +bits : -1;
    if (n === null || b < 0 || b > 32) throw new Error(`TRUSTED_PROXIES: "${raw}" is not an IPv4 address or a.b.c.d/bits`);
    const mask = b === 0 ? 0 : (0xffffffff << (32 - b)) >>> 0; out.push([(n & mask) >>> 0, mask]);
  }
  return out;
}
export const trusting = proxies => a => trustedPeer(a) || (proxies.length > 0 && (n => n !== null && proxies.some(([net, mask]) => ((n & mask) >>> 0) === net))(v4(a)));
function clientIp(req, trusted = trustedPeer) {
  const peer = peerOf(req), fwd = req.headers['x-forwarded-for'];
  if (trusted(peer) && typeof fwd === 'string') { const last = fwd.split(',').pop().trim().replace('::ffff:', ''); if (/^[\da-fA-F:.]{2,45}$/.test(last)) return last; }
  return clean(peer, 45);
}
// whether clientIp took the address from the proxy's header (so the proxy in front does pass real addresses), for a count on the status page, never the address
const forwarded = (req, trusted = trustedPeer) => { const fwd = req.headers['x-forwarded-for']; return trusted(peerOf(req)) && typeof fwd === 'string' && /^[\da-fA-F:.]{2,45}$/.test(fwd.split(',').pop().trim().replace('::ffff:', '')); };

export function createGameServer({
  dist = path.join(ROOT, 'dist'), multiplayer = true, diagnostics = false, logDir = path.join(ROOT, 'logs'), logMaxMb = 20, logStdout = false, logsToken = '',
  maxRooms, maxClients, allowedOrigins = [], events = false, statusToken = '', board = '', hosted = false, maxClientsPerIp, maxRoomsPerIp, maxSoldiers, maxSoldiersPerIp, holdMs, extras = null, trustedProxies = [], talkFor = '', secure = () => null, ...theirs // theirs: the settings of what stands beside the game (beside/services/): inbox, journey and the limits
} = {}) {
  const trusted = trusting(trustedProxies); // hosted: whoever has the page open is its host (the test room, on the owner's own network)
  dist = path.resolve(dist);
  const sseClients = new Set();
  let writeRaw = null, writeTxt = null;
  const TXT = path.join(logDir, 'game.log');
  if (diagnostics) {
    fs.mkdirSync(logDir, { recursive: true });
    writeRaw = logFile(path.join(logDir, 'game.jsonl'), logMaxMb * 1024 * 1024); writeTxt = logFile(TXT, logMaxMb * 1024 * 1024);
  }
  function writeLine(line) { if (writeTxt) writeTxt.write(line); if (logStdout) console.log(line); for (const res of sseClients) { if (res.writableLength > MAX_STREAM_BACKLOG) { sseClients.delete(res); res.destroy(); } else res.write(`data: ${line}\n\n`); } } // a reader that stopped reading is dropped, not buffered for
  // what the host watches (mise run logs, mise run console): one short line a room event. With diagnostics on stdout the long line below already says it
  const say = (ev, data) => {
    if (!beside.watched && !(events && !logStdout)) return;
    const line = `${clean(ev, 14)} ${Object.entries(data).map(([k, v]) => `${k}=${clean(typeof v === 'string' ? v : JSON.stringify(v), 200)}`).join(' ')}`;
    beside.hear(`${stamp()} ${line}`);
    if (events && !logStdout) console.log(`${stamp().slice(11, 19)} ${line}`);
  };
  const serverLog = (ev, data) => { say(ev, data); writeLine(`${stamp()} server   -        +      0s ${clean(ev, 14).padEnd(14)} ${JSON.stringify(data).slice(0, 2000)}`); };
  const beside = openServices({ statusToken, board, extras, ...theirs }, { SECURITY, serverLog, logFile, clean, stamp, root: ROOT, facts: () => facts() });
  // everyone's default settings (setup.mjs) are kept in the Board's folder, and only while the Board has it open
  const everyone = beside.board ? createSetup(path.resolve(board)) : null;
  const pairs = multiplayer ? createPairs({ allowedOrigins, log: serverLog, known: knows(parsePeople(talkFor)), secure }) : null; // two players on two computers (pair.mjs)
  const rooms = multiplayer ? createRooms({ maxRooms, maxClients, maxClientsPerIp, maxRoomsPerIp, maxSoldiers, maxSoldiersPerIp, holdMs, allowedOrigins, version: PKG.version, log: serverLog, health: beside.watched, extras }) : null;

  function serveStatic(req, res, url) {
    let p; try { p = decodeURIComponent(url.pathname); } catch { res.writeHead(400); res.end(); return; }
    if (p.includes('\0')) { res.writeHead(400); res.end(); return; } // fs throws on a NUL rather than calling back
    // a share link, /r/ABCD: the game's own page, told to read its files from the root (the page names them with relative paths), and the page reads the code from the address
    if (ROOM_LINK.test(p)) {
      fs.readFile(path.join(dist, 'index.html'), 'utf8', (err, html) => {
        if (err) { res.writeHead(404); res.end('not found'); return; }
        const body = Buffer.from(html.replace('<head>', '<head><base href="/">'));
        res.writeHead(200, { 'content-type': MIME['.html'], 'content-length': body.length, 'cache-control': 'no-cache', ...SECURITY, 'content-security-policy': SECURITY['content-security-policy'].replace("base-uri 'none'", "base-uri 'self'") });
        res.end(req.method === 'HEAD' ? undefined : body);
      });
      return;
    }
    if (p === '/') p = '/index.html';
    const file = path.resolve(dist, '.' + path.posix.normalize(p));
    if (!file.startsWith(dist + path.sep)) { res.writeHead(404); res.end('not found'); return; }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404); res.end('not found'); return; }
      const hashed = p.startsWith('/assets/'); // vite fingerprints everything under assets/
      const h = { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'content-length': st.size, 'cache-control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache', ...SECURITY, ...(VOICE_WORKER.test(p) ? WORKER_CSP : {}) };
      // a film (the menu's teaser) is asked for in parts: Safari will not play a video that cannot be, and a seek asks for the part it needs
      let a = 0, b = st.size - 1, code = 200; const m = path.extname(file) === '.mp4' && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      if (path.extname(file) === '.mp4') h['accept-ranges'] = 'bytes';
      if (m && (m[1] || m[2])) { if (m[1]) { a = +m[1]; if (m[2]) b = Math.min(b, +m[2]); } else a = Math.max(0, st.size - +m[2]); if (a > b || a >= st.size) { res.writeHead(416, { 'content-range': `bytes */${st.size}`, ...SECURITY }); res.end(); return; } code = 206; h['content-range'] = `bytes ${a}-${b}/${st.size}`; h['content-length'] = b - a + 1; }
      res.writeHead(code, h);
      if (req.method === 'HEAD') { res.end(); return; }
      pipeline(code === 206 ? fs.createReadStream(file, { start: a, end: b }) : fs.createReadStream(file), res, () => { }); // closes both ends when the client hangs up or the file goes away
    });
  }
  // what the status page shows of the game. A secret is shown as set or not set, never as its value
  const facts = () => {
    const a = server.address(), isSet = v => v ? 'set' : 'not set';
    return { name: 'hold-that', version: PKG.version, protocol: PROTOCOL,
      settings: { port: a && a.port, host: a && a.address, multiplayer: !!rooms, diagnostics: !!diagnostics, logStdout: !!logStdout, logMaxMb, allowedOrigins, statusToken: isSet(statusToken), logsToken: isSet(logsToken) },
      ...(rooms ? rooms.status() : { limits: null, now: null, counters: null, ring: null, rooms: [] }) };
  };
  // compared as the status page's token is, in the same time whatever was sent
  const authorized = (req, url) => { if (!logsToken) return true; const q = url.searchParams.get('token'), a = req.headers.authorization; return (q != null && same(q, logsToken)) || (typeof a === 'string' && a.startsWith('Bearer ') && same(a.slice(7), logsToken)); };

  // everyone's default settings: anybody reads them, and is told whether the button that sets them is his; only who is let into the status page sets them. null takes them back
  function setupApi(req, res, url) {
    const json = (code, o) => reply(res, code, o, SECURITY), host = hosted || beside.host(req, url);
    if (req.method === 'GET') return json(200, { setup: everyone.get(), host });
    if (req.method !== 'PUT') return json(405, { error: 'GET the default, or PUT one' }); if (!host) return json(403, { error: 'only the host sets it' }); if (!/^application\/json\b/.test(req.headers['content-type'] || '')) return json(415, { error: 'send JSON' });
    const parts = []; let size = 0; req.on('data', c => { size += c.length; if (size > 8192) { if (!res.writableEnded) json(413, { error: 'too big' }); req.destroy(); return; } parts.push(c); });
    req.on('end', () => { if (res.writableEnded) return; let v; try { v = JSON.parse(Buffer.concat(parts).toString('utf8')).setup; } catch { } const got = v === null ? null : cleanShare(v), setup = got && forEveryone(got); if (v !== null && !setup) return json(400, { error: 'not settings' });
      try { everyone.set(setup); serverLog('everyone', { settings: setup ? Object.keys(setup.settings).length : 0 }); json(200, { setup, host }); } catch (e) { serverLog('everyone-failed', { why: e.code || e.message }); json(500, { error: 'it could not be kept' }); } });
  }

  function handle(req, res) {
    const ip = clientIp(req, trusted);
    let url; try { url = new URL(req.url, 'http://x'); } catch { res.writeHead(400); res.end(); return; }
    if (url.pathname === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('ok'); return; }
    if (url.pathname === '/api/info') {
      // public and credential-free, so a game page from anywhere (the desktop app, a static host) may ask
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*', ...SECURITY });
      res.end(JSON.stringify({ name: 'hold-that', version: PKG.version, protocol: PROTOCOL, multiplayer: !!rooms, diagnostics: !!diagnostics, ...beside.info(), ...(rooms ? rooms.stats() : {}) })); return;
    }
    if (everyone && url.pathname === '/api/setup') { setupApi(req, res, url); return; }
    if (beside.handle(req, res, url, ip)) return;
    if (diagnostics && req.method === 'POST' && url.pathname === '/log') {
      let body = '', size = 0;
      req.on('data', c => { size += c.length; if (size > MAX_BODY) { res.writeHead(413); res.end(); req.destroy(); return; } body += c; });
      req.on('end', () => {
        if (res.writableEnded) return;
        try {
          const j = JSON.parse(body); const events = Array.isArray(j.events) ? j.events.slice(0, MAX_EVENTS) : [];
          writeRaw.write(JSON.stringify({ at: stamp(), ip, sid: clean(j.sid, 8), seq: +j.seq || 0, ua: clean(j.ua, 160), events }));
          for (const e of events) if (e && typeof e === 'object') { const { t, ev, ...rest } = e; writeLine(`${stamp()} ${ip} ${clean(j.sid, 8)} +${String(+t || 0).padStart(7)}s ${clean(ev, 14).padEnd(14)} ${JSON.stringify(rest).slice(0, 2000)}`); }
          res.writeHead(204); res.end();
        } catch { res.writeHead(400); res.end('bad json'); }
      });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
    if (diagnostics && (url.pathname === '/logs' || url.pathname === '/logs/stream')) {
      if (!authorized(req, url)) { res.writeHead(401, { 'content-type': 'text/plain' }); res.end('token required'); return; }
      if (url.pathname === '/logs') { res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }); res.end(tail(TXT, Math.max(1, Math.min(5000, +(url.searchParams.get('n')) || 300))) + '\n'); return; }
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      res.write(`data: --- live tail from ${stamp()} ---\n\n`); for (const l of tail(TXT, 40).split('\n')) if (l) res.write(`data: ${l}\n\n`);
      sseClients.add(res); req.on('close', () => sseClients.delete(res)); return;
    }
    serveStatic(req, res, url);
  }
  // nothing a request does may take the process, and every room on it, down with it
  const server = http.createServer((req, res) => {
    try { handle(req, res); } catch (e) { serverLog('error', { where: 'http', msg: String(e && e.message) }); if (!res.headersSent) res.writeHead(500); res.end(); }
  });
  server.on('upgrade', (req, socket, head) => {
    let pathname = ''; try { pathname = new URL(req.url, 'http://x').pathname; } catch { }
    if (rooms && pathname === '/ws') rooms.upgrade(req, socket, head, clientIp(req, trusted), forwarded(req, trusted)); else if (pairs && pathname === '/ws/pair') pairs.upgrade(req, socket, head, clientIp(req, trusted)); else socket.destroy();
  });

  return {
    server, rooms,
    listen(port = 0, host = '0.0.0.0') { return new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, () => resolve(server.address())); }); },
    close() {
      return new Promise(resolve => {
        for (const c of sseClients) c.end(); if (rooms) rooms.close(); if (pairs) pairs.close(); if (writeTxt) { writeTxt.end(); writeRaw.end(); } const done = beside.close();
        server.close(() => resolve(done)); server.closeAllConnections?.();
      });
    },
  };
}
