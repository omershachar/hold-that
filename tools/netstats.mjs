#!/usr/bin/env node
// What a game costs to host: `mise run stats`. A server of its own on localhost, two players in a room for each
// kind of battle, sending commands as the page does (30 a second), and what crossed each player's socket is counted
// on the socket itself, so it is the compressed size that a network carries (without TCP/IP or TLS headers: add about 10%).
// Nothing leaves this machine. --seconds N: how long to watch each battle (default 10). --json: one object.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { createGameServer } from '../server/app.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SECONDS = Math.max(2, +arg('--seconds', 10) || 10), json = process.argv.includes('--json');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BATTLES = [['Duel', 'duel'], ['Team Deathmatch', 'tdm'], ['Capture the Flag', 'ctf'], ['Dead Orbit', 'survival'], ['Versus, army against army', 'versus'], ['Co-op drill', 0]];
const sleep = ms => new Promise(r => setTimeout(r, ms));

function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), c = { ws, snaps: 0, raw: 0, room: null, started: null, t: 0 };
  ws.on('message', d => { const s = d.toString();
    if (s.startsWith('{"t":"snap"')) { c.snaps++; c.raw += d.length; return; }
    const m = JSON.parse(s);
    if (m.t === 'welcome') ws.send(JSON.stringify({ t: 'hello', name: 'stats' })); else if (m.t === 'room') c.room = m; else if (m.t === 'start') c.started = m; });
  c.until = async (f, what) => { for (let i = 0; i < 500; i++) { if (f()) return; await sleep(20); } throw new Error('timed out waiting for ' + what); };
  // what the page sends, from someone who plays: a look that keeps turning, a shot now and then, and a full push off whatever they hold every second and a half, so they are in flight most of the time
  c.play = () => setInterval(() => { c.t += 0.033; c.n = (c.n || 0) + 1; const aim = [Math.sin(c.t), 0.3 * Math.sin(c.t * 0.7), -Math.cos(c.t)], l = Math.hypot(...aim).valueOf(); aim.forEach((v, i) => { aim[i] = v / l; });
    if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'cmd', c: { q: [0, Math.sin(c.t / 2), 0, Math.cos(c.t / 2)], aim, move: [0, 0], grab: false, fire: c.n % 20 === 0, tuck: false, charge: 0, autoCatch: true, trim: true, line: 0, push: c.n % 45 === 0 ? { dir: aim, power: 1 } : null } })); }, 33);
  return c;
}

async function measure(port, battle) {
  const a = client(port), b = client(port);
  await a.until(() => a.ws.readyState === 1 && b.ws.readyState === 1, 'the sockets'); await sleep(100);
  a.ws.send(JSON.stringify({ t: 'create', battle, public: false })); await a.until(() => a.room, 'the room');
  b.ws.send(JSON.stringify({ t: 'join', code: a.room.code })); await b.until(() => b.room, 'the join');
  a.ws.send(JSON.stringify({ t: 'start' })); await a.until(() => a.started && b.started, 'the start');
  const timers = [a.play(), b.play()]; await sleep(1000); // past the opening second
  const s = a.ws._socket, r0 = s.bytesRead, w0 = s.bytesWritten, n0 = a.snaps, raw0 = a.raw, cpu0 = process.cpuUsage(), t0 = performance.now();
  await sleep(SECONDS * 1000);
  const sec = (performance.now() - t0) / 1000, cpu = process.cpuUsage(cpu0), down = (s.bytesRead - r0) / sec, up = (s.bytesWritten - w0) / sec, snaps = a.snaps - n0;
  timers.forEach(clearInterval); a.ws.close(); b.ws.close(); await sleep(150);
  return { soldiers: a.started.snap.s.length / 15, downKbps: down * 8 / 1000, upKbps: up * 8 / 1000, mbPerHour: (down + up) * 3600 / 1e6,
    snapshotBytes: Math.round((a.raw - raw0) / snaps), snapshotOnWire: Math.round(down / (snaps / sec)), cpuPercent: (cpu.user + cpu.system) / 1e4 / sec };
}

// the page itself: what a first visit downloads. After that the service worker serves it from the browser. Voice orders' recogniser (dist/voice, the worker, the WebAssembly) comes only when a player turns voice on, so it is not counted
const voiceFile = p => /(^|\/)voice\//.test(path.relative(path.join(ROOT, 'dist'), p).replaceAll(path.sep, '/') + '/') || /voiceworker-[\w-]+\.js$|\.wasm$/.test(p);
function page() {
  const dist = path.join(ROOT, 'dist'); let files = 0, bytes = 0, gz = 0;
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (voiceFile(p)) continue; else if (e.isDirectory()) walk(p); else { const b = fs.readFileSync(p); files++; bytes += b.length; gz += zlib.gzipSync(b).length; } } };
  try { walk(dist); } catch { return null; }
  return { files, mb: bytes / 1e6, gzipMb: gz / 1e6 };
}

const app = createGameServer({ multiplayer: true }), { port } = await app.listen(0, '127.0.0.1'), rows = [];
if (!json) console.log(`Measuring ${BATTLES.length} battles, ${SECONDS} s each, two players in each...\n`);
for (const [name, battle] of BATTLES) rows.push({ battle: name, ...await measure(port, battle) });
const mem = Math.round(process.memoryUsage().rss / 1e6); await app.close();
const out = { seconds: SECONDS, perPlayer: rows, page: page(), serverMemoryMb: mem };

if (json) console.log(JSON.stringify(out, null, 2));
else {
  const f = (v, n = 0) => v.toFixed(n), cols = ['Battle', 'Soldiers', 'Down kbit/s', 'Up kbit/s', 'MB an hour', 'Snapshot', 'On the wire', 'Server CPU'];
  const table = rows.map(r => [r.battle, String(r.soldiers), f(r.downKbps), f(r.upKbps), f(r.mbPerHour), `${r.snapshotBytes} B`, `${r.snapshotOnWire} B`, `${f(r.cpuPercent)}%`]);
  const w = cols.map((c, i) => Math.max(c.length, ...table.map(t => t[i].length)));
  const line = t => t.map((c, i) => i ? c.padStart(w[i]) : c.padEnd(w[i])).join('   ');
  console.log(line(cols)); console.log(w.map(n => '-'.repeat(n)).join('   ')); table.forEach(t => console.log(line(t)));
  console.log('\nEvery number is for ONE player, as seen from that player. The host carries the sum of its players:');
  console.log('two players in a duel cost the host twice the duel row, in both directions.');
  console.log('Server CPU is of one core, with both players\' sockets included. Memory after all six: ' + mem + ' MB.');
  if (out.page) console.log(`\nThe page: ${f(out.page.mb, 1)} MB in ${out.page.files} files on a first visit (${f(out.page.gzipMb, 1)} MB wherever it is compressed on the way).\nLater visits load it from the browser and download nothing.`);
  else console.log('\nThe page: not built yet (npm run build), so its size is not here.');
}
