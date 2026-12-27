// The game server as a library: static files for the built client, the multiplayer room server on
// /ws, and an optional diagnostics log. server/serve.mjs is the command-line entry point.
//
//   GET  /              the game (dist/; hashed assets are cached for a year)
//   GET  /api/info      { name, version, protocol, multiplayer, diagnostics }: what this server offers
//   GET  /healthz       200 "ok"
//   GET  /status        the host's status page                    (only with a status token, and only to who has it)
//   GET  /api/status    what that page shows, as JSON             (the same rule; see server/status.mjs)
//   WS   /ws            multiplayer rooms (see src/net/protocol.js)
//   POST /log           diagnostics batches from the page        (only with diagnostics on)
//   GET  /logs?n=300    the last readable log lines               (only with diagnostics on; token if set)
//   GET  /logs/stream   live tail as server-sent events           (only with diagnostics on; token if set)
//   POST /api/journey   a batch of anonymous play moments (src/net/journey.js), kept in a daily file; only with a journey folder
//   POST /api/report    a player's report from the game (F5): words or voice, a picture, the battle (only with an inbox)
//   GET  /api/report/:id what became of it: the agent's questions to the player and the branch to play (only with an inbox)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createRooms } from './rooms.mjs';
import { createStatus, MIN_TOKEN, same } from './status.mjs';
import { PROTOCOL } from '../src/net/protocol.js';
import { cleanReport, MAX_REPORT } from '../src/net/report.js';
import { keepReport, INBOX_MB } from './inbox.mjs';
import { createJourneyLog } from './journey.mjs';
import { cleanJourney, JOURNEY } from '../src/net/journey.js';
import { createBoard } from './board.mjs';
import { createSetup } from './setup.mjs'; import { cleanShare, forEveryone } from '../src/net/share.js';
import { slidingWindow, json as reply } from './limits.mjs';
import { AREAS, BOARD, cleanChange, isPic, isVoice, voiceKind, voiceSecs } from '../src/net/board.js';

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
// Voice orders' worker (src/client/voiceworker.js) runs Vosk, which is WebAssembly, and its glue (Emscripten's embind) also builds functions from
// strings: that script, and nothing else, may compile both. A worker runs under the policy sent with its own script, so the page keeps the one above.
// desktop/main.cjs does the same
const VOICE_WORKER = /^\/assets\/voiceworker-[\w-]+\.js$/, WORKER_CSP = { 'content-security-policy': SECURITY['content-security-policy'].replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'") };
const MAX_BODY = 256 * 1024, MAX_EVENTS = 500, MAX_STREAM_BACKLOG = 1024 * 1024, RECENT = 50;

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
function clientIp(req) {
  const peer = peerOf(req), fwd = req.headers['x-forwarded-for'];
  if (trustedPeer(peer) && typeof fwd === 'string') { const last = fwd.split(',').pop().trim().replace('::ffff:', ''); if (/^[\da-fA-F:.]{2,45}$/.test(last)) return last; }
  return clean(peer, 45);
}
// whether clientIp took the address from the proxy's header (so the proxy in front does pass real addresses), for a count on the status page, never the address
const forwarded = req => { const fwd = req.headers['x-forwarded-for']; return trustedPeer(peerOf(req)) && typeof fwd === 'string' && /^[\da-fA-F:.]{2,45}$/.test(fwd.split(',').pop().trim().replace('::ffff:', '')); };

export function createGameServer({
  dist = path.join(ROOT, 'dist'), multiplayer = true, diagnostics = false, logDir = path.join(ROOT, 'logs'), logMaxMb = 20, logStdout = false, logsToken = '',
  maxRooms, maxClients, allowedOrigins = [], events = false, statusToken = '', inbox = '', board = '', journey = '', journeyMaxMb = JOURNEY.maxMb, journeyHitsMax = JOURNEY.hitsMax, changesMax = 150, voicesMax = 30, boardReadsMax = 600, hosted = false, inboxMaxMb = INBOX_MB, reportsMax = 6, reportsHourMax = 30, reportsDayMax = 120, triesMaxBytes = 1048576, maxClientsPerIp, maxRoomsPerIp, maxSoldiers, maxSoldiersPerIp, holdMs, extras = null,
} = {}) {
  // hosted: whoever has the page open is its host (the test room, on the owner's own network)
  if (inbox) inbox = path.resolve(inbox);
  // play moments (journey.mjs): a folder of daily files, off when no folder is named or it cannot be made. The address is only the key of the window below and is never written
  let moments = null; if (journey) try { fs.mkdirSync(path.resolve(journey), { recursive: true }); moments = createJourneyLog(path.resolve(journey), { maxMb: journeyMaxMb }); } catch (e) { console.error(`Play moments are OFF: ${e.message}`); }
  const momentsBy = slidingWindow(journeyHitsMax, 600e3); // an address's batches: journeyHitsMax a ten minutes
  // the board (board.mjs). One that cannot be opened is said in the log and is not there: the game goes on without it
  let notes = null; if (board) try { notes = createBoard(path.resolve(board)); } catch (e) { console.error(`The board is OFF: ${e.message}`); } const everyone = notes ? createSetup(path.resolve(board)) : null;
  const voicesBy = slidingWindow(voicesMax, 600e3); // an address's recordings sent to the board: voicesMax a ten minutes
  const readsBy = slidingWindow(boardReadsMax, 60e3); // an address's reads of the board: boardReadsMax a minute (a page asks every 2.5 s, 24 a minute; 600 is 25 pages behind one address)
  const shownBody = new Map(); // what a read of the board is answered with, made once for each version of it and for each kind of page (?a=): the board changes far less often than it is read
  const changesBy = slidingWindow(changesMax, 600e3); // an address's changes to the board: changesMax a ten minutes
  const reportsBy = slidingWindow(reportsMax, 600e3); // an address's reports: reportsMax a ten minutes
  const ALL = ''; // the one key of the two windows below: every report of the server, whoever sent it: reportsHourMax an hour and reportsDayMax a day, however many addresses (a public address is one proxy for many players)
  const reportsHour = slidingWindow(reportsHourMax, 3600e3), reportsDay = slidingWindow(reportsDayMax, 86400e3);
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
  // the status page shows the last of the same lines, kept here: a line a room event, so nothing a tick does adds to it
  const status = statusToken.length >= MIN_TOKEN ? createStatus({ token: statusToken, root: ROOT }) : null, recent = [], started = Date.now();
  const say = (ev, data) => {
    if (!status && !(events && !logStdout)) return;
    const line = `${clean(ev, 14)} ${Object.entries(data).map(([k, v]) => `${k}=${clean(typeof v === 'string' ? v : JSON.stringify(v), 200)}`).join(' ')}`;
    if (status) { recent.push(`${stamp()} ${line}`); if (recent.length > RECENT) recent.shift(); }
    if (events && !logStdout) console.log(`${stamp().slice(11, 19)} ${line}`);
  };
  const serverLog = (ev, data) => { say(ev, data); writeLine(`${stamp()} server   -        +      0s ${clean(ev, 14).padEnd(14)} ${JSON.stringify(data).slice(0, 2000)}`); };
  const rooms = multiplayer ? createRooms({ maxRooms, maxClients, maxClientsPerIp, maxRoomsPerIp, maxSoldiers, maxSoldiersPerIp, holdMs, allowedOrigins, version: PKG.version, log: serverLog, health: !!status, extras }) : null;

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
  // a secret is shown as set or not set, never as its value
  const statusBody = () => {
    const a = server.address(), isSet = v => v ? 'set' : 'not set';
    return JSON.stringify({ name: 'hold-that', version: PKG.version, protocol: PROTOCOL, commit: status.commit, node: process.version, at: stamp(), started: new Date(started).toISOString(), uptime: Math.round((Date.now() - started) / 1000),
      memoryMb: Math.round(process.memoryUsage.rss() / 1048576),
      settings: { port: a && a.port, host: a && a.address, multiplayer: !!rooms, diagnostics: !!diagnostics, logStdout: !!logStdout, logMaxMb, allowedOrigins, statusToken: isSet(statusToken), logsToken: isSet(logsToken) },
      ...(rooms ? rooms.status() : { limits: null, now: null, counters: null, ring: null, rooms: [] }), recent });
  };
  // compared as the status page's token is, in the same time whatever was sent
  const authorized = (req, url) => { if (!logsToken) return true; const q = url.searchParams.get('token'), a = req.headers.authorization; return (q != null && same(q, logsToken)) || (typeof a === 'string' && a.startsWith('Bearer ') && same(a.slice(7), logsToken)); };

  let triesLog = null; // tries.log of the inbox, opened by the first try (logFile)
  const nids = new Map(); // the notes' own numbers, and what each was kept as
  // the inbox: one folder a report (report.json, brief.md, shot.jpg, voice.webm), read by tools/inbox.mjs. Answers carry no secrets, so any page may send
  function report(req, res, url, ip) {
    const json = (code, o) => reply(res, code, o, { 'access-control-allow-origin': '*', ...SECURITY });
    const id = url.pathname.slice('/api/report/'.length);
    // every try leaves a line beside the notes, taken or not, so a note somebody says they sent can be looked for
    const tried = (code, o, size) => { try { (triesLog ??= (fs.mkdirSync(inbox, { recursive: true }), logFile(path.join(inbox, 'tries.log'), triesMaxBytes))).write(`${new Date().toISOString()} ${code} ${Math.round(size / 1024)} KB ${clean(o.id || o.error || '', 80)}`); } catch { } json(code, o); }; // (a refusal for too many is not written: a flood would fill the file; past triesMaxBytes it is kept once as tries.log.1)
    if (req.method === 'GET' && /^\d{8}-[a-z0-9]{4}$/.test(id)) {
      const dir = path.join(inbox, id); if (!fs.existsSync(dir)) return json(404, { error: 'no such report' });
      const read = f => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return null; } };
      const st = read('status.json') || {}; return json(200, { id, status: st.status || 'new', branch: st.branch || null, pr: st.pr || null, questions: read('questions.json') || [] });
    }
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' }); res.end(); return; }
    if (req.method !== 'POST' || url.pathname !== '/api/report') return json(405, { error: 'POST a report' });
    const TOO_MANY = 'Too many notes right now. Put it on the Board instead.';
    if (reportsBy.full(ip) || reportsDay.full(ALL) || reportsHour.full(ALL)) return json(429, { error: TOO_MANY });
    const parts = []; let size = 0; // joined once at the end: a letter of two bytes may be cut by the edge of a chunk
    req.on('data', c => { size += c.length; if (size > MAX_REPORT) { if (!res.writableEnded) tried(413, { error: 'too big' }, size); req.destroy(); return; } parts.push(c); });
    req.on('end', async () => {
      if (res.writableEnded) return;
      let r; try { r = cleanReport(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch { } if (!r) return tried(400, { error: 'nothing in it: words, or a recording of more than a moment' }, size);
      if (r.nid && nids.has(r.nid)) return tried(200, { id: await nids.get(r.nid) }, size);
      reportsBy.add(ip); reportsDay.add(ALL); reportsHour.add(ALL);
      let id; try { id = await keepReport(inbox, r, { maxMb: inboxMaxMb }); } catch (e) { serverLog('report-failed', { why: e.code || e.message }); return tried(500, { error: 'the report could not be kept' }, size); }
      if (!id) return tried(507, { error: 'the inbox is full' }, size);
      serverLog('report', { id, kind: r.kind, name: r.name, text: (r.text || '(voice)').slice(0, 80), battle: r.meta.battle, map: r.meta.map });
      if (r.nid) { nids.set(r.nid, id); if (nids.size > 500) nids.delete(nids.keys().next().value); } tried(201, { id }, size);
    });
  }

  // play moments: POST one batch (src/net/journey.js), JSON only, kept whole or refused. Same page only: no CORS header, so another site cannot post one from a browser
  function journeyApi(req, res, ip) {
    const json = (code, o) => reply(res, code, o, SECURITY);
    if (req.method !== 'POST') return json(405, { error: 'POST a batch' }); if (!/^application\/json\b/.test(req.headers['content-type'] || '')) return json(415, { error: 'send JSON' });
    if (momentsBy.full(ip)) return json(429, { error: 'too many' });
    const parts = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > JOURNEY.maxBody) { if (!res.writableEnded) json(413, { error: 'too big' }); req.destroy(); return; } parts.push(c); });
    req.on('end', () => {
      if (res.writableEnded) return; momentsBy.add(ip);
      let b; try { b = cleanJourney(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch { } if (!b) return json(400, { error: 'not a batch' });
      try { if (!moments.keep(b)) return json(507, { error: 'full' }); } catch (e) { serverLog('journey-failed', { why: e.code || e.message }); return json(500, { error: 'not kept' }); }
      res.writeHead(204, { 'cache-control': 'no-store', ...SECURITY }); res.end();
    });
  }

  // the board: GET gives all of it (nothing new: 204 to ?v=<the one you have>), POST makes one change (src/net/board.js) and gives it back. Only the game's own page may write from a browser: no other origin is allowed here,
  // and a change must say it is JSON, which another page cannot send without asking first
  function boardApi(req, res, url, ip) {
    // a page from before the Drafts column would break on a note there: it is shown them only when it says it knows four areas, ?a=4. One from before the added columns (?a=5) and the cloth is never sent
    // a column, nor a note in one, and a note further down than its column was then (y past 1) is shown at the foot of it
    const knows = +url.searchParams.get('a') || 0, see = o => { if (knows >= 5 || !Array.isArray(o.notes)) return o; const { lanes, ...rest } = o; return { ...rest, notes: o.notes.filter(n => AREAS.includes(n.area) && (knows >= 4 || n.area !== 'draft')).map(n => n.y > 1 ? { ...n, y: 1 } : n) }; };
    const json = (code, o) => reply(res, code, o, SECURITY);
    if (req.method === 'GET') {
      if (!readsBy.hit(ip)) return json(429, { error: 'too many reads, wait a moment' });
      const all = notes.shown(); if (url.searchParams.get('v') === String(all.v)) { res.writeHead(204, { 'cache-control': 'no-store' }); res.end(); return; }
      const kind = knows >= 5 ? 5 : knows >= 4 ? 4 : 0; let body = shownBody.get(kind); if (!body || body.v !== all.v) { body = { v: all.v, text: JSON.stringify(see(all)) }; shownBody.set(kind, body); }
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', ...SECURITY }); res.end(body.text); return; }
    if (req.method !== 'POST') return json(405, { error: 'GET the board or POST a change' }); if (!/^application\/json\b/.test(req.headers['content-type'] || '')) return json(415, { error: 'send JSON' });
    if (!changesBy.hit(ip)) return json(429, { error: 'too many changes, wait a few minutes' });
    const parts = []; let size = 0; req.on('data', c => { size += c.length; if (size > 4096) { if (!res.writableEnded) json(413, { error: 'too big' }); req.destroy(); return; } parts.push(c); });
    req.on('end', async () => { if (res.writableEnded) return; let c = null; try { c = cleanChange(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch { } if (!c) return json(400, { error: 'not a change' }); if (c.op === 'pic' && c.pic && !notes.picFile(c.pic)) return json(404, { error: 'no such picture' }); if (c.voice && !notes.voiceFile(c.voice)) return json(404, { error: 'no such recording' });
      try { const r = await notes.change(c); json(r.ok ? 200 : r.why === 'gone' ? 404 : 409, see(r)); } catch (e) { serverLog('board-failed', { why: e.code || e.message }); json(500, { error: 'it could not be kept' }); } });
  }

  // everyone's default settings: anybody reads them, and is told whether the button that sets them is his; only who is let into the status page sets them. null takes them back
  function setupApi(req, res, url) {
    const json = (code, o) => reply(res, code, o, SECURITY), host = hosted || !!status && ['cookie', 'bearer'].includes(status.allowed(req, url));
    if (req.method === 'GET') return json(200, { setup: everyone.get(), host });
    if (req.method !== 'PUT') return json(405, { error: 'GET the default, or PUT one' }); if (!host) return json(403, { error: 'only the host sets it' }); if (!/^application\/json\b/.test(req.headers['content-type'] || '')) return json(415, { error: 'send JSON' });
    const parts = []; let size = 0; req.on('data', c => { size += c.length; if (size > 8192) { if (!res.writableEnded) json(413, { error: 'too big' }); req.destroy(); return; } parts.push(c); });
    req.on('end', () => { if (res.writableEnded) return; let v; try { v = JSON.parse(Buffer.concat(parts).toString('utf8')).setup; } catch { } const got = v === null ? null : cleanShare(v), setup = got && forEveryone(got); if (v !== null && !setup) return json(400, { error: 'not settings' });
      try { everyone.set(setup); serverLog('everyone', { settings: setup ? Object.keys(setup.settings).length : 0 }); json(200, { setup, host }); } catch (e) { serverLog('everyone-failed', { why: e.code || e.message }); json(500, { error: 'it could not be kept' }); } });
  }

  // a kept file, whole or by Range (Safari will not play a recording that cannot be asked for in parts), the same for GET and HEAD
  function sendFile(req, res, f, type) {
    const size = fs.statSync(f).size, h = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=86400', ...SECURITY }, m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    let a = 0, b = size - 1, code = 200;
    if (m && (m[1] || m[2])) { if (m[1]) { a = +m[1]; if (m[2]) b = Math.min(b, +m[2]); } else { a = Math.max(0, size - +m[2]); } if (a > b || a >= size) { res.writeHead(416, { 'content-range': `bytes */${size}`, ...SECURITY }); res.end(); return; } code = 206; h['content-range'] = `bytes ${a}-${b}/${size}`; }
    h['content-length'] = b - a + 1; res.writeHead(code, h); if (req.method === 'HEAD') { res.end(); return; } pipeline(fs.createReadStream(f, { start: a, end: b }), res, () => { }); // a seek or a closed page aborts the download: pipeline closes the file too, and a file gone since the stat is an error here, not a crash
  }
  // a recording for a note or an answer: the body is the audio itself, its length in seconds is ?s=. Cut to what the board holds before anything is written: size, seconds, type, the first bytes, and how many an address may send
  function voiceApi(req, res, url, ip) {
    const json = (code, o) => reply(res, code, o, SECURITY);
    if (req.method !== 'POST') return json(405, { error: 'POST a recording' }); const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (!/^audio\/(webm|ogg|mp4|x-m4a)$/.test(type)) return json(415, { error: 'send audio: webm, ogg or mp4' });
    const secs = voiceSecs(url.searchParams.get('s')); if (!secs) return json(400, { error: `a recording of 1 to ${BOARD.voiceSecs} seconds` });
    if (+req.headers['content-length'] > BOARD.voiceBytes) return json(413, { error: 'too big' });
    if (!voicesBy.hit(ip)) return json(429, { error: 'too many recordings, wait a few minutes' });
    const parts = []; let size = 0; req.on('data', c => { size += c.length; if (size > BOARD.voiceBytes) { if (!res.writableEnded) json(413, { error: 'too big' }); req.destroy(); return; } parts.push(c); });
    req.on('end', async () => { if (res.writableEnded) return; const buf = Buffer.concat(parts), ext = voiceKind(buf, type); if (!ext) return json(400, { error: 'not a recording' });
      try { const name = await notes.keepVoice(buf, ext, secs, String(url.searchParams.get('by') || '').slice(0, 20)); if (!name) return json(507, { error: 'the board holds as many recordings as it can' }); json(201, { ok: true, voice: name, secs }); } catch (e) { serverLog('board-failed', { why: e.code || e.message }); json(500, { error: 'it could not be kept' }); } });
  }

  function handle(req, res) {
    const ip = clientIp(req);
    let url; try { url = new URL(req.url, 'http://x'); } catch { res.writeHead(400); res.end(); return; }
    if (url.pathname === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('ok'); return; }
    if (url.pathname === '/api/info') {
      // public and credential-free, so a game page from anywhere (the desktop app, a static host) may ask
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*', ...SECURITY });
      res.end(JSON.stringify({ name: 'hold-that', version: PKG.version, protocol: PROTOCOL, multiplayer: !!rooms, diagnostics: !!diagnostics, inbox: !!inbox, board: !!notes, journey: !!moments, extras: !!extras, ...(extras && extras.entries.length ? { entries: extras.entries } : {}), ...(rooms ? rooms.stats() : {}) })); return;
    }
    if (extras && url.pathname.startsWith('/x/') && extras.http(req, res, url, ip, SECURITY)) return; // an operator's extras (extras.mjs)
    if (notes && url.pathname.startsWith('/api/board/pic/')) { const name = url.pathname.slice(15), f = isPic(name) && notes.picFile(name); if (!f || (req.method !== 'GET' && req.method !== 'HEAD')) { res.writeHead(404, SECURITY); res.end(); return; }
      sendFile(req, res, f, { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', webm: 'video/webm', mp4: 'video/mp4' }[name.split('.').pop()]); return; }
    if (notes && url.pathname === '/api/board/voice' && req.method !== 'GET' && req.method !== 'HEAD') { voiceApi(req, res, url, ip); return; }
    if (notes && url.pathname.startsWith('/api/board/voice/')) { const name = url.pathname.slice(17), f = isVoice(name) && notes.voiceFile(name); if (!f || (req.method !== 'GET' && req.method !== 'HEAD')) { res.writeHead(404, SECURITY); res.end(); return; }
      sendFile(req, res, f, { webm: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4' }[name.split('.').pop()]); return; }
    if (everyone && url.pathname === '/api/setup') { setupApi(req, res, url); return; }
    if (notes && url.pathname === '/api/board') { boardApi(req, res, url, ip); return; }
    if (moments && url.pathname === '/api/journey') { journeyApi(req, res, ip); return; }
    if (inbox && url.pathname.startsWith('/api/report')) { report(req, res, url, ip); return; }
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
    // with no status token (or one too short to keep), or to a request that does not carry it, these two are paths with no file behind them: the same 404
    if (status && (url.pathname === '/status' || url.pathname === '/api/status')) {
      const how = status.allowed(req, url);
      if (how) {
        const cookie = how === 'query' ? { 'set-cookie': status.cookie(req) } : {}, api = url.pathname === '/api/status';
        if (how === 'query' && !api) { res.writeHead(302, { location: '/status', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', ...cookie }); res.end(); return; } // the token leaves the address bar
        res.writeHead(200, { ...(api ? status.jsonHeaders : status.pageHeaders), ...cookie }); res.end(req.method === 'HEAD' ? undefined : api ? statusBody() : status.page); return;
      }
    }
    serveStatic(req, res, url);
  }
  // nothing a request does may take the process, and every room on it, down with it
  const server = http.createServer((req, res) => {
    try { handle(req, res); } catch (e) { serverLog('error', { where: 'http', msg: String(e && e.message) }); if (!res.headersSent) res.writeHead(500); res.end(); }
  });
  server.on('upgrade', (req, socket, head) => {
    let pathname = ''; try { pathname = new URL(req.url, 'http://x').pathname; } catch { }
    if (rooms && pathname === '/ws') rooms.upgrade(req, socket, head, clientIp(req), forwarded(req)); else socket.destroy();
  });

  return {
    server, rooms,
    listen(port = 0, host = '0.0.0.0') { return new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, () => resolve(server.address())); }); },
    close() {
      return new Promise(resolve => {
        for (const c of sseClients) c.end(); if (rooms) rooms.close(); if (writeTxt) { writeTxt.end(); writeRaw.end(); } if (triesLog) triesLog.end(); if (notes) notes.release();
        server.close(() => resolve()); server.closeAllConnections?.();
      });
    },
  };
}
