#!/usr/bin/env node
// Battle Room server: serves the built game (dist/), collects the game's diagnostics log, streams it live.
//   node server/serve.mjs [port]   (default 8790, binds 0.0.0.0; LOG_STDOUT=1 mirrors the log to stdout)
//   GET  /             the game (dist/index.html; hashed assets are cached for a year)
//   POST /log          JSON batches from the page -> logs/game.jsonl (raw) + logs/game.log (readable)
//   GET  /logs?n=300   the last readable lines (text)
//   GET  /logs/stream  live tail as server-sent events
//   GET  /healthz      200 "ok"
// Each log file rotates to .1 at LOG_MAX_MB (default 20), so the disk cannot fill.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const LOGDIR = process.env.LOG_DIR || path.join(ROOT, 'logs'); fs.mkdirSync(LOGDIR, { recursive: true });
const RAW = path.join(LOGDIR, 'game.jsonl'), TXT = path.join(LOGDIR, 'game.log');
const PORT = +(process.argv[2] || process.env.PORT || 8790);
const STDOUT = process.env.LOG_STDOUT === '1';
const MAX_BYTES = (+process.env.LOG_MAX_MB || 20) * 1024 * 1024;
const MAX_BODY = 256 * 1024, MAX_EVENTS = 500;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

// append-only log files with size-based rotation; writes are buffered streams, never blocking the loop
function logFile(file) {
  let size = 0; try { size = fs.statSync(file).size; } catch { }
  let out = fs.createWriteStream(file, { flags: 'a' });
  return line => {
    const buf = line + '\n'; size += Buffer.byteLength(buf);
    if (size > MAX_BYTES) { out.end(); try { fs.renameSync(file, file + '.1'); } catch { } out = fs.createWriteStream(file, { flags: 'a' }); size = Buffer.byteLength(buf); }
    out.write(buf);
  };
}
const writeRaw = logFile(RAW), writeTxt = logFile(TXT);
const clients = new Set();
const stamp = () => new Date().toISOString();
// client-supplied strings go into a line-oriented log and an SSE stream: no newlines, bounded length
const clean = (v, n = 32) => String(v ?? '').replace(/[^\x20-\x7e]/g, '?').slice(0, n);
function writeLine(line) { writeTxt(line); if (STDOUT) console.log(line); for (const res of clients) res.write(`data: ${line}\n\n`); }
function fmt(ip, sid, e) { const { t, ev, ...rest } = e; return `${stamp()} ${ip} ${clean(sid, 8)} +${String(+t || 0).padStart(7)}s ${clean(ev, 14).padEnd(14)} ${JSON.stringify(rest).slice(0, 2000)}`; }
// the last n lines without reading the whole file: scan backwards from the end in chunks
function tail(file, n) {
  let fd; try { fd = fs.openSync(file, 'r'); } catch { return ''; }
  try {
    const size = fs.fstatSync(fd).size; let pos = size, text = '', lines = 0; const chunk = 64 * 1024;
    while (pos > 0 && lines <= n) { const len = Math.min(chunk, pos); pos -= len; const b = Buffer.alloc(len); fs.readSync(fd, b, 0, len, pos); text = b.toString('utf8') + text; lines = text.split('\n').length - 1; }
    return text.trimEnd().split('\n').slice(-n).join('\n');
  } finally { fs.closeSync(fd); }
}

function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname); if (p === '/') p = '/index.html';
  const file = path.resolve(DIST, '.' + path.posix.normalize(p));
  if (!file.startsWith(DIST + path.sep)) { res.writeHead(404); res.end('not found'); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); res.end('not found'); return; }
    const hashed = p.startsWith('/assets/'); // vite fingerprints everything under assets/
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache', 'x-content-type-options': 'nosniff' });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const ip = clean((req.socket.remoteAddress || '?').replace('::ffff:', ''), 45);
  let url; try { url = new URL(req.url, 'http://x'); } catch { res.writeHead(400); res.end(); return; }
  if (url.pathname === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('ok'); return; }
  if (req.method === 'POST' && url.pathname === '/log') {
    let body = '', size = 0;
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { res.writeHead(413); res.end(); req.destroy(); return; } body += c; });
    req.on('end', () => {
      if (res.writableEnded) return;
      try {
        const j = JSON.parse(body); const events = Array.isArray(j.events) ? j.events.slice(0, MAX_EVENTS) : [];
        writeRaw(JSON.stringify({ at: stamp(), ip, sid: clean(j.sid, 8), seq: +j.seq || 0, ua: clean(j.ua, 160), events }));
        for (const e of events) if (e && typeof e === 'object') writeLine(fmt(ip, j.sid, e));
        res.writeHead(204); res.end();
      } catch { res.writeHead(400); res.end('bad json'); }
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
  if (url.pathname === '/logs') { res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }); res.end(tail(TXT, Math.min(5000, +(url.searchParams.get('n') || 300))) + '\n'); return; }
  if (url.pathname === '/logs/stream') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    res.write(`data: --- live tail from ${stamp()} ---\n\n`); for (const l of tail(TXT, 40).split('\n')) if (l) res.write(`data: ${l}\n\n`);
    clients.add(res); req.on('close', () => clients.delete(res)); return;
  }
  serveStatic(req, res, url);
});
server.listen(PORT, '0.0.0.0', () => console.log(`Battle Room on http://0.0.0.0:${PORT}/  logs: ${TXT}`));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { for (const c of clients) c.end(); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 2000).unref(); });
