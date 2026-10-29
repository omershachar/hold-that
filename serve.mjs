#!/usr/bin/env node
// Battle Room local server: serves the game, collects the game's diagnostic log, and streams it live.
//   node serve.mjs [port]            (default 8790, binds 0.0.0.0 so the tailnet can reach it; LOG_STDOUT=1 mirrors the log to stdout)
//   GET  /            the game
//   POST /log         JSON batches from the page -> logs/game.jsonl (raw) + logs/game.log (readable)
//   GET  /logs        last 300 readable lines (text)
//   GET  /logs/stream live tail as server-sent events (open it in a browser tab)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const LOGDIR = path.join(ROOT, 'logs'); fs.mkdirSync(LOGDIR, { recursive: true });
const RAW = path.join(LOGDIR, 'game.jsonl'), TXT = path.join(LOGDIR, 'game.log');
const PORT = +(process.argv[2] || process.env.PORT || 8790);
const STDOUT = process.env.LOG_STDOUT === '1'; // also print every log line, so `docker logs -f` carries the game log
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
const clients = new Set();
const stamp = () => new Date().toISOString();
function writeLine(line) { fs.appendFileSync(TXT, line + '\n'); if (STDOUT) console.log(line); for (const res of clients) res.write(`data: ${line}\n\n`); }
function fmt(ip, sid, e) { const { t, ev, ...rest } = e; return `${stamp()} ${ip} ${sid} +${String(t).padStart(7)}s ${ev.padEnd(14)} ${JSON.stringify(rest)}`; }
function tail(file, n) { try { const lines = fs.readFileSync(file, 'utf8').trimEnd().split('\n'); return lines.slice(-n).join('\n'); } catch (e) { return ''; } }

http.createServer((req, res) => {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').toString().replace('::ffff:', '');
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST' && url.pathname === '/log') {
    let body = ''; req.on('data', c => { body += c; if (body.length > 2e6) req.destroy(); });
    req.on('end', () => { try { const j = JSON.parse(body); fs.appendFileSync(RAW, JSON.stringify({ at: stamp(), ip, ...j }) + '\n'); for (const e of j.events || []) writeLine(fmt(ip, j.sid, e)); res.writeHead(204); res.end(); } catch (e) { res.writeHead(400); res.end('bad json'); } });
    return;
  }
  if (url.pathname === '/logs') { res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }); res.end(tail(TXT, +(url.searchParams.get('n') || 300)) + '\n'); return; }
  if (url.pathname === '/logs/stream') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    res.write(`data: --- live tail from ${stamp()} ---\n\n`); for (const l of tail(TXT, 40).split('\n')) if (l) res.write(`data: ${l}\n\n`);
    clients.add(res); req.on('close', () => clients.delete(res)); return;
  }
  let p = url.pathname === '/' ? '/index.html' : url.pathname; p = path.normalize(p).replace(/^(\.\.[/\\])+/, '');
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || file.startsWith(LOGDIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
  writeLine(`${stamp()} ${ip} -      -        http           ${JSON.stringify({ get: p, ua: (req.headers['user-agent'] || '').slice(0, 60) })}`);
}).listen(PORT, '0.0.0.0', () => { console.log(`Battle Room on http://0.0.0.0:${PORT}/  logs: ${TXT}`); });
