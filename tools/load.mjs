#!/usr/bin/env node
// What a room costs the host: `mise run load`. A matrix of scenarios (people per room x soldiers per room x rooms at once), each on
// a room server of its own, started fresh as a child process on a free port with temp folders for everything it keeps, and played by
// scripted WebSocket clients that do what the page does: join, take a side, start the battle, then send a command 30 times a second.
// Bots fill the soldiers nobody sits in. Nothing is drawn, no browser runs, and the live game's port (8790) is refused outright.
//
// What is measured, and from where:
//   CPU %           the server process's own user+system time (process.cpuUsage() read inside the child, asked over the child's IPC channel),
//                   over the window, as a share of ONE core. Same call on Linux, macOS and Windows; nothing is read from /proc or ps.
//                   The child is this file again (`--child`): it only imports server/serve.mjs and answers that one question, so
//                   the server itself has no hook for it.
//   memory          resident set: peak = process.resourceUsage().maxRSS of the child (its whole life), end = process.memoryUsage().rss
//   network         per client, on the client's own socket (what the wire carried, after the server's compression, without TCP/IP headers),
//                   and the server's own count of messages in and out (/api/status counters) per second
//   step time       the status page's health block: how long one room step took (mean, 95th, worst) and the visits of the room timer that ran late
// --noise off|light|heavy|key=rate,...  the Board, Tell us, play moments, status page and the page itself, used on the same server during the window (tools/load-noise.mjs); each combination is run quiet and then noisy, back to back
//   Also read in the window: the server thread's event-loop stall (a 10 ms timer's lateness, from node's own histogram in the child)
// --url http://host:port   measure a server that is already running (the compose stack, on test ports: never 8790 or 5174) instead of starting one. The status page's token
//   comes from HOLDTHAT_STATUS_TOKEN. CPU and memory of that server are not known to this tool (they stay empty); step time, late visits, snapshots, noise waits are.
//   Every scripted player and request sends an x-forwarded-for of its own (198.18.x.y); the server's per-address limits stay its own, and with --noise its Board must be
//   made first: `--seed-board DIR` writes the synthetic Board into DIR (the server's board folder) and DIR/seeded.json, before the server starts; --seeded DIR/seeded.json names it.
// --seconds N (20) the window of each scenario   --warm N (2) seconds of play before the window opens   --quick   a short matrix
// --humans 2,8,16  --soldiers 8,40,80  --rooms 1,4,8   the matrix   --json file   keep the run   --compare a.json b.json   two runs side by side
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import crypto from 'node:crypto';
import { fork } from 'node:child_process';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { parseNoise, seedBoard, startNoise } from './load-noise.mjs';

const REFUSED_PORTS = [8790, 5174, 5792];

const FILE = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(FILE), '..');
const LIVE_PORT = 8790;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// the child: the room server itself, in this process, and a way to ask it what it has used
const IS_CHILD = process.argv[2] === '--child';
if (IS_CHILD) {
  const port = +process.env.PORT;
  if (!Number.isInteger(port) || port < 1024 || port === LIVE_PORT || port === 5174 || port === 5792) { console.error('load: refusing port ' + process.env.PORT); process.exit(2); }
  process.argv.splice(2); // serve.mjs reads its port from argv[2] first; there must be none, so PORT is the only way
  // how late this thread's own timer runs (the event loop's stall), from node's histogram, read and restarted when asked: a timer of 10 ms that fires at 25 is 15 late
  const loop = monitorEventLoopDelay({ resolution: 10 }); loop.enable();
  process.on('message', m => { if (m && m.t === 'usage') { const u = process.cpuUsage(), late = v => Math.max(0, v / 1e6 - 10); process.send({ t: 'usage', cpuUs: u.user + u.system, rss: process.memoryUsage().rss, maxRss: process.resourceUsage().maxRSS * 1024, loop: { meanMs: late(loop.mean), p99Ms: late(loop.percentile(99)), maxMs: late(loop.max) } }); if (m.reset) loop.reset(); } });
  await import('../server/serve.mjs');
  process.send({ t: 'ready' });
}

// ---------- everything below runs in the parent ----------
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; };
const has = k => process.argv.includes(k);
const list = (k, d) => String(arg(k, d)).split(',').map(Number).filter(n => Number.isInteger(n) && n > 0);

// the real client's cadence: a command when more than 33 ms have passed since the last (src/client/net.js), so about 30 a second
const CMD_MS = 33;
const GAP_MS = 30_000; // the longest anything waits for the server; only a failure takes this long

export function skipReason(humans, soldiers, rooms) {
  if (soldiers % 2 || soldiers < 2 || soldiers > 80) return 'a battle is two equal teams of 1 to 40: soldiers must be even, 2 to 80';
  if (Math.ceil(humans / 2) > Math.min(8, soldiers / 2)) return humans > soldiers ? 'more people than soldiers' : 'a side seats at most 8 people and no more than its soldiers';
  if (rooms < 1) return 'no rooms';
  return null;
}

// a free port, never the live game's. The server is started on it with the number in its environment
async function freePort() {
  for (let i = 0; i < 20; i++) {
    const port = await new Promise((res, rej) => { const s = net.createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
    if (port !== LIVE_PORT && port !== 5174 && port !== 5792) return port;
  }
  throw new Error('no free port');
}

// the address of a server already running: the host and port of --url, and never the live game's. The token for its status page is only in the environment
export function parseUrl(u, env = process.env) {
  let x; try { x = new URL(u); } catch { throw new Error(`--url: "${u}" is not an address like http://127.0.0.1:18790`); }
  if (x.protocol !== 'http:') throw new Error('--url: http only (the server on test ports is plain http)');
  const port = +x.port || 80; if (REFUSED_PORTS.includes(port)) throw new Error(`--url: refusing port ${port}, the live game's`);
  const token = env.HOLDTHAT_STATUS_TOKEN || ''; if (token.length < 16) throw new Error('--url: the status page\'s token is needed in HOLDTHAT_STATUS_TOKEN (the server\'s STATUS_TOKEN, 16 characters or more): step time and late visits are read from it');
  return { host: x.hostname, port, base: `http://${x.host}`, token };
}
// a server that is running: nothing started, nothing stopped, nothing of its process known
async function remoteServer(r, { seeded = null } = {}) {
  const status = async () => { const res = await fetch(`${r.base}/api/status`, { headers: { authorization: 'Bearer ' + r.token } }); if (!res.ok) throw new Error('status page answered ' + res.status); return res.json(); };
  return { ...r, remote: true, pid: null, usage: async () => ({ cpuUs: null, rss: null, maxRss: null, loop: null }), status, stop: async () => { }, seeded };
}
const forgedAddr = () => `198.18.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`;

async function startServer({ seed = false } = {}) {
  const port = await freePort(); if (port === LIVE_PORT) throw new Error('refusing the live port');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'holdthat-load-')), token = crypto.randomBytes(24).toString('hex');
  const sub = n => { const p = path.join(dir, n); fs.mkdirSync(p, { recursive: true }); return p; };
  // every scripted client comes from 127.0.0.1, so the per-address budgets and the caps are raised past anything a scenario holds
  // (the Board's, Tell us's and the play moments' own budgets are an address's: the noise comes from an address a request, as many players would)
  const big = '1000000';
  const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', MULTIPLAYER: '1', STATUS_TOKEN: token, DIAGNOSTICS: '0', LOG_STDOUT: '0',
    INBOX_DIR: sub('inbox'), BOARD_DIR: sub('board'), JOURNEY_DIR: sub('journey'), LOG_DIR: sub('logs'),
    MAX_ROOMS: big, MAX_CLIENTS: big, MAX_CLIENTS_PER_IP: big, MAX_ROOMS_PER_IP: big, MAX_SOLDIERS: big, MAX_SOLDIERS_PER_IP: big, ALLOWED_ORIGINS: '', GIT_COMMIT: '', HOLDTHAT_LOAD_CHILD: '1', REPORTS_MAX: big, REPORTS_HOUR_MAX: big, REPORTS_DAY_MAX: big };
  const seeded = seed ? seedBoard(env.BOARD_DIR) : null;
  const child = fork(FILE, ['--child'], { env, silent: true, execArgv: [] }), pid = child.pid; let err = '', exited = false;
  child.stderr.on('data', d => { err += d; }); child.stdout.on('data', () => { });
  child.once('exit', () => { exited = true; });
  const ready = new Promise((res, rej) => { child.once('message', m => m && m.t === 'ready' ? res() : rej(new Error('unexpected message'))); child.once('exit', code => rej(new Error(`the server exited (${code}): ${err.trim().slice(0, 300)}`))); });
  const usage = (reset = false) => new Promise((res, rej) => { const on = m => { if (m && m.t === 'usage') { child.off('message', on); res(m); } }; child.on('message', on); child.send({ t: 'usage', reset }, e => e && rej(e)); setTimeout(() => rej(new Error('no usage answer')), GAP_MS).unref(); });
  const status = async () => { const r = await fetch(`http://127.0.0.1:${port}/api/status`, { headers: { authorization: 'Bearer ' + token } }); if (!r.ok) throw new Error('status page answered ' + r.status); return r.json(); };
  // stopped by the pid recorded when it was started, and only that one; the temp folders are the ones made above
  const stop = async () => {
    if (!exited) { child.kill(); await Promise.race([new Promise(r => child.once('exit', r)), sleep(3000)]); if (!exited) child.kill('SIGKILL'); }
    fs.rmSync(dir, { recursive: true, force: true });
  };
  let giveUp; try { await Promise.race([ready, new Promise((_, rej) => { giveUp = setTimeout(() => rej(new Error('the server did not start')), GAP_MS); })]); clearTimeout(giveUp); } catch (e) { clearTimeout(giveUp); await stop(); throw e; }
  return { port, pid, usage, status, stop, token, seeded };
}

// a scripted player. Messages are handled as they come; until() waits on them, not on the clock
async function connect(port, WebSocket, remote = null) {
  const ws = remote ? new WebSocket(`ws://${remote.host}:${remote.port}/ws`, { headers: { 'x-forwarded-for': forgedAddr() } }) : new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const c = { ws, snaps: 0, room: null, started: null, error: null, id: null, closed: false, waiters: [], t: Math.random() * 6, n: 0 };
  const poke = () => { for (const w of c.waiters.slice()) { if (c.error) { c.waiters.splice(c.waiters.indexOf(w), 1); clearTimeout(w.timer); w.rej(new Error(c.error)); } else if (w.pred()) { c.waiters.splice(c.waiters.indexOf(w), 1); clearTimeout(w.timer); w.res(); } } };
  c.until = (pred, what) => new Promise((res, rej) => { if (pred()) return res(); const w = { pred, res, rej, timer: setTimeout(() => { c.waiters.splice(c.waiters.indexOf(w), 1); rej(new Error('timed out waiting for ' + what)); }, GAP_MS) }; c.waiters.push(w); poke(); });
  ws.on('message', d => {
    const s = d.toString(); if (s.startsWith('{"t":"snap"')) { c.snaps++; return; }
    const m = JSON.parse(s);
    if (m.t === 'welcome') { c.id = m.id; ws.send(JSON.stringify({ t: 'hello', name: 'load' })); } else if (m.t === 'room') c.room = m; else if (m.t === 'start') c.started = m; else if (m.t === 'error') c.error = m.msg;
    poke();
  });
  ws.on('close', () => { c.closed = true; for (const w of c.waiters) { clearTimeout(w.timer); w.rej(new Error('the connection closed')); } c.waiters.length = 0; });
  ws.on('error', () => { });
  c.send = m => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  // what a player sends: a look that keeps turning, a shot now and then, and a full push off whatever they hold every second and a half
  c.command = () => { c.t += 0.033; c.n++; const aim = [Math.sin(c.t), 0.3 * Math.sin(c.t * 0.7), -Math.cos(c.t)], l = Math.hypot(...aim);
    c.send({ t: 'cmd', c: { q: [0, Math.sin(c.t / 2), 0, Math.cos(c.t / 2)], aim: aim.map(v => v / l), move: [0, 0], grab: false, fire: c.n % 20 === 0, tuck: false, charge: 0, autoCatch: true, trim: true, line: 0, push: c.n % 45 === 0 ? { dir: aim.map(v => v / l), power: 1 } : null } }); };
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  await c.until(() => c.id, 'the welcome');
  return c;
}

const round = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;

export async function scenario({ humans, soldiers, rooms, seconds, warm, noise = parseNoise('off'), remote = null, seeded = null }) {
  const { default: WebSocket } = await import('ws');
  const { STRIDE, PROTOCOL } = await import('../src/net/protocol.js');
  const srv = remote ? await remoteServer(remote, { seeded }) : await startServer({ seed: !!noise.rates }), clients = [];
  let hum = null;
  try {
    // every room: its host makes it (two equal teams, so `soldiers` in all), the others join (the room seats each on the smaller side), everyone confirms the side they have, the host starts
    const all = await Promise.all(Array.from({ length: rooms * humans }, () => connect(srv.port, WebSocket, remote))); clients.push(...all);
    const rs = [];
    for (let r = 0; r < rooms; r++) rs.push(all.slice(r * humans, (r + 1) * humans));
    await Promise.all(rs.map(async group => {
      const host = group[0];
      host.send({ t: 'create', battle: 'versus', diff: 1, team: [soldiers / 2, soldiers / 2], public: false });
      await host.until(() => host.room, 'the room');
      const code = host.room.code;
      for (const c of group.slice(1)) { c.send({ t: 'join', code }); }
      await Promise.all(group.slice(1).map(c => c.until(() => c.room && c.room.code === code, 'the join')));
      await host.until(() => host.room.players.length === humans, 'everyone in the room');
      for (const c of group) { const mine = host.room.players.find(p => p.id === c.id); c.send({ t: 'side', side: mine ? mine.side : 0 }); }
      await sleep(50);
      host.send({ t: 'start' });
      await Promise.all(group.map(c => c.until(() => c.started, 'the start')));
    }));
    const seen = Math.max(...all.map(c => c.started.snap.s.length / STRIDE));
    // one loop for every player: the page's own cadence
    const timer = setInterval(() => { for (const c of all) c.command(); }, CMD_MS);
    try {
      await sleep(warm * 1000);
      const st0 = await srv.status(), u0 = await srv.usage(true), t0 = performance.now(), cl0 = all.map(c => ({ r: c.ws._socket.bytesRead, w: c.ws._socket.bytesWritten, n: c.snaps }));
      hum = noise.rates ? startNoise({ port: srv.port, token: srv.token, rates: noise.rates, seeded: srv.seeded, dist: path.join(ROOT, 'dist'), base: remote ? remote.base : null }) : null;
      await sleep(seconds * 1000);
      const st1 = await srv.status(), u1 = await srv.usage(), sec = (performance.now() - t0) / 1000, load1 = os.loadavg()[0];
      const noiseReport = hum ? await hum.stop() : null; hum = null;
      const k = all.length, mean = f => all.reduce((s, c, i) => s + f(c, cl0[i]), 0) / k;
      const live = st1.now.battles, c0 = st0.counters, c1 = st1.counters, h = st1.health;
      return {
        humans, soldiers, rooms, noiseLevel: noise.name, noiseRates: noise.rates, clients: k, soldiersSeen: seen, battlesLive: live, seconds: round(sec, 1),
        cpuPercent: remote ? null : round((u1.cpuUs - u0.cpuUs) / 1e6 / sec * 100, 1),
        rssPeakMb: remote ? null : round(u1.maxRss / 1e6, 1), rssEndMb: remote ? null : round(u1.rss / 1e6, 1), remote: !!remote,
        toClientBytesPerSec: Math.round(mean((c, b) => (c.ws._socket.bytesRead - b.r) / sec)), fromClientBytesPerSec: Math.round(mean((c, b) => (c.ws._socket.bytesWritten - b.w) / sec)),
        snapshotsPerSec: round(mean((c, b) => (c.snaps - b.n) / sec), 1),
        serverBytesOutPerClientPerSec: Math.round((c1.bytesOut - c0.bytesOut) / sec / k), serverBytesInPerClientPerSec: Math.round((c1.bytesIn - c0.bytesIn) / sec / k),
        msgsInPerSec: round((c1.msgsIn - c0.msgsIn) / sec, 1), msgsOutPerSec: round((c1.msgsOut - c0.msgsOut) / sec, 1),
        eventLoop: u1.loop, noise: noiseReport,
        step: { samples: h.stepMs.samples, meanMs: h.stepMs.avg, p95Ms: h.stepMs.p95, worstMs: h.stepMs.max },
        timerBusyPercent: round((c1.busyMs - c0.busyMs) / (sec * 1000) * 100, 1), timerWorstMs: c1.busyMaxMs,
        lateVisits: { late: h.lateVisits.late, of: h.lateVisits.of },
        rateLimited: c1.rateLimited - c0.rateLimited, snapshotsSkipped: c1.snapshotsSkipped - c0.snapshotsSkipped, hostLoad1: round(load1, 2),
        protocol: PROTOCOL,
      };
    } finally { clearInterval(timer); if (hum) await hum.stop().catch(() => { }); }
  } finally {
    for (const c of clients) try { c.ws.close(); } catch { }
    await srv.stop();
  }
}

export async function machine() {
  const cpus = os.cpus(), pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')), { PROTOCOL } = await import('../src/net/protocol.js');
  return { cpu: cpus[0] ? cpus[0].model.trim() : 'unknown', cores: cpus.length || null, ramMb: Math.round(os.totalmem() / 1e6), node: process.version, os: `${os.type()} ${os.release()} ${os.arch()}`, game: { version: pkg.version, protocol: PROTOCOL }, loadAtStart: round(os.loadavg()[0], 2) };
}

const ms = v => v == null ? '' : v.toFixed(2), f1 = (v, d = 1) => v == null ? '' : (+v).toFixed(d);
const kbit = b => (b * 8 / 1000).toFixed(0);
const nz = s => s.noiseLevel || 'off', nreq = s => s.noise ? s.noise.requestsPerSec.toFixed(1) : '';
const COLS = [['Humans', s => s.humans], ['Soldiers', s => s.soldiers], ['Rooms', s => s.rooms], ['Noise', nz], ['CPU, % of a core', s => s.cpuPercent == null ? '' : s.cpuPercent.toFixed(1)], ['Memory peak, MB', s => s.rssPeakMb == null ? '' : s.rssPeakMb.toFixed(0)], ['Memory end, MB', s => s.rssEndMb == null ? '' : s.rssEndMb.toFixed(0)],
  ['To each client, kbit/s', s => kbit(s.toClientBytesPerSec)], ['From each client, kbit/s', s => kbit(s.fromClientBytesPerSec)], ['Msgs in /s', s => s.msgsInPerSec.toFixed(0)], ['Msgs out /s', s => s.msgsOutPerSec.toFixed(0)], ['Snapshots /s each (20 is full)', s => s.snapshotsPerSec.toFixed(1)],
  ['Step mean, ms', s => ms(s.step.meanMs)], ['Step p95, ms', s => ms(s.step.p95Ms)], ['Step worst, ms', s => ms(s.step.worstMs)], ['Late visits', s => `${s.lateVisits.late} of ${s.lateVisits.of}`],
  ['Loop stall worst, ms', s => s.eventLoop ? ms(s.eventLoop.maxMs) : ''], ['Noise req/s', nreq], ['Noise kB/s', s => s.noise ? (s.noise.bytesPerSec / 1000).toFixed(0) : ''], ['Noise slowest, ms', s => s.noise ? s.noise.slowestMs.toFixed(0) : ''], ['Noise refused', s => s.noise ? s.noise.refused : '']];
export function table(run) {
  const rows = run.scenarios.filter(s => !s.skipped && !s.error), head = `| ${COLS.map(c => c[0]).join(' | ')} |`, rule = `|${COLS.map((c, i) => i === 3 ? ':---' : '---:').join('|')}|`;
  const out = [head, rule, ...rows.map(s => `| ${COLS.map(c => c[1](s)).join(' | ')} |`)];
  const notes = run.scenarios.filter(s => s.skipped || s.error).map(s => `- ${s.humans} humans, ${s.soldiers} soldiers, ${s.rooms} rooms${s.noiseLevel && s.noiseLevel !== 'off' ? ', noise ' + s.noiseLevel : ''}: ${s.skipped ? 'skipped, ' + s.skipped : 'FAILED, ' + s.error}`);
  return out.join('\n') + (notes.length ? '\n\n' + notes.join('\n') : '');
}

// the table and what to read it with, from a run kept or made
export function report(run) {
  const m = run.machine, noisy = run.scenarios.some(s => s.noise), slow = run.scenarios.filter(s => !s.skipped && !s.error && (s.snapshotsPerSec < 19 || s.snapshotsSkipped > 0));
  return `${table(run)}\n\nMachine: ${m.cpu}, ${m.cores} cores, ${Math.round(m.ramMb / 1000)} GB, ${m.os}, node ${m.node}; game ${m.game.version}, protocol ${m.game.protocol}; load average at start ${m.loadAtStart}.\nEach scenario: ${run.seconds} s measured after ${run.warmSeconds} s of play, on a fresh server. CPU is the server process only, as a share of one core: above 100 it is using more than one (compression and the garbage collector can run on other threads). The scripted clients run beside it on the same machine and are not in it, but they take cores from it.\nNetwork is per client, on its socket, after compression, without TCP/IP headers. Step time is one room's step, from the status page. Late visits are of the room timer's 120 a second, counted from the server's start.${noisy ? `\nNoise: while the battles run, scripted clients also use the Board, Tell us, play moments, the status page and the page's files on the same server (tools/load-noise.mjs), each request from an address of its own${run.scenarios.some(s => s.noise && s.noise.staticSkipped) ? '; the page and its files were NOT asked for (no build in dist/)' : ''}. Loop stall is how late a 10 ms timer ran on the server's thread. The clients are in this machine's CPU too.` : ''}${slow.length ? `\nThe server fell behind (fewer than 19 snapshots a second to a client, or snapshots skipped for a slow client) in: ${slow.map(s => `${s.humans}/${s.soldiers}/${s.rooms}`).join(', ')} (humans/soldiers/rooms).` : ''}`;
}

const keyOf = s => `${s.humans}/${s.soldiers}/${s.rooms}`, noiseOf = s => s.noiseLevel || 'off', machineLine = r => `${r.machine.cpu}, ${r.machine.cores} cores, ${Math.round(r.machine.ramMb / 1000)} GB, ${r.machine.os}, node ${r.machine.node}, game ${r.machine.game.version} (protocol ${r.machine.game.protocol}), ${r.seconds} s a scenario`;
function compare(a, b) {
  const kn = s => `${keyOf(s)} ${noiseOf(s)}`, byB = new Map(b.scenarios.filter(s => !s.skipped && !s.error).map(s => [kn(s), s]));
  const lines = [`A: ${machineLine(a)}`, `B: ${machineLine(b)}`, '', '| Humans/Soldiers/Rooms | Noise | CPU % A | CPU % B | Mem peak MB A | Mem peak MB B | kbit/s to client A | kbit/s to client B | Step mean ms A | Step mean ms B | Step worst ms A | Step worst ms B |', '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|'];
  for (const s of a.scenarios.filter(x => !x.skipped && !x.error)) { const t = byB.get(kn(s)); if (!t) continue;
    lines.push(`| ${keyOf(s)} | ${noiseOf(s)} | ${f1(s.cpuPercent)} | ${f1(t.cpuPercent)} | ${f1(s.rssPeakMb, 0)} | ${f1(t.rssPeakMb, 0)} | ${kbit(s.toClientBytesPerSec)} | ${kbit(t.toClientBytesPerSec)} | ${ms(s.step.meanMs)} | ${ms(t.step.meanMs)} | ${ms(s.step.worstMs)} | ${ms(t.step.worstMs)} |`); }
  return lines.join('\n');
}
// one run, quiet beside noisy: each scenario that was run both ways, back to back, each on a fresh server
function compareNoise(r) {
  const ok = r.scenarios.filter(s => !s.skipped && !s.error), quiet = new Map(ok.filter(s => noiseOf(s) === 'off').map(s => [keyOf(s), s])), f = (v, d = 1) => v == null ? '' : (+v).toFixed(d);
  const lines = [`Run: ${machineLine(r)}`, '', '| Humans/Soldiers/Rooms | Noise | CPU % quiet | CPU % noisy | Mem peak MB quiet | Mem peak MB noisy | Snapshots/s each quiet | Snapshots/s each noisy | Step mean ms quiet | Step mean ms noisy | Step p95 ms quiet | Step p95 ms noisy | Step worst ms quiet | Step worst ms noisy | Late visits quiet | Late visits noisy | Loop stall worst ms quiet | Loop stall worst ms noisy | Noise req/s | Noise kB/s | Noise slowest ms | Refused |', '|---|---|' + '---:|'.repeat(20)];
  for (const n of ok.filter(s => noiseOf(s) !== 'off' && s.noise)) { const q = quiet.get(keyOf(n)); if (!q) continue;
    lines.push(`| ${keyOf(n)} | ${noiseOf(n)} | ${f(q.cpuPercent)} | ${f(n.cpuPercent)} | ${f(q.rssPeakMb, 0)} | ${f(n.rssPeakMb, 0)} | ${f(q.snapshotsPerSec)} | ${f(n.snapshotsPerSec)} | ${ms(q.step.meanMs)} | ${ms(n.step.meanMs)} | ${ms(q.step.p95Ms)} | ${ms(n.step.p95Ms)} | ${ms(q.step.worstMs)} | ${ms(n.step.worstMs)} | ${q.lateVisits.late} of ${q.lateVisits.of} | ${n.lateVisits.late} of ${n.lateVisits.of} | ${q.eventLoop ? ms(q.eventLoop.maxMs) : ''} | ${n.eventLoop ? ms(n.eventLoop.maxMs) : ''} | ${f(n.noise.requestsPerSec)} | ${f(n.noise.bytesPerSec / 1000, 0)} | ${f(n.noise.slowestMs, 0)} | ${n.noise.refused} |`); }
  const per = ok.filter(s => s.noise).map(s => `- ${keyOf(s)} ${noiseOf(s)}: ` + Object.entries(s.noise.byEndpoint).map(([k, e]) => `${k} ${e.perSec}/s, mean ${e.meanMs} ms, p95 ${e.p95Ms}, slowest ${e.slowestMs}${e.refused ? `, refused ${e.refused}` : ''}${e.errors ? `, errors ${e.errors}` : ''}`).join('; '));
  return lines.join('\n') + (per.length ? '\n\nWhat each kind of request cost the one asking (its own wait, not the rooms\'):\n' + per.join('\n') : '');
}

async function run() {
  if (process.env.HOLDTHAT_LOAD_CHILD) throw new Error('load: a load run started inside the server it started; refusing');
  if (has('--help') || has('-h')) { console.log('node tools/load.mjs [--quick] [--seconds 20] [--warm 2] [--humans 2,8,16] [--soldiers 8,40,80] [--rooms 1,4,8] [--noise off|light|heavy|key=rate,...] [--json file] [--url http://host:port [--seeded DIR/seeded.json]] | --seed-board DIR | --compare a.json [b.json]'); return; }
  const ci = process.argv.indexOf('--compare');
  if (ci > 0) { const files = [process.argv[ci + 1], process.argv[ci + 2]].filter(f => f && !f.startsWith('--')).map(f => JSON.parse(fs.readFileSync(f, 'utf8'))); console.log(files.length > 1 ? compare(files[0], files[1]) : compareNoise(files[0])); return; }
  const sb = arg('--seed-board', null);
  if (sb) { const seeded = seedBoard(path.resolve(sb)); fs.writeFileSync(path.join(path.resolve(sb), 'seeded.json'), JSON.stringify(seeded)); console.log(`load: a synthetic Board in ${path.resolve(sb)}, and seeded.json beside its notes: start the server on it, then --url ... --seeded ${path.join(path.resolve(sb), 'seeded.json')}`); return; }
  const quick = has('--quick'), seconds = Math.max(1, +arg('--seconds', quick ? 5 : 20) || 20), warm = Math.max(0, +arg('--warm', quick ? 1 : 2)),
    humans = list('--humans', quick ? '2,8' : '2,8,16'), soldiers = list('--soldiers', quick ? '8,40' : '8,40,80'), rooms = list('--rooms', quick ? '1,2' : '1,4,8'), noise = parseNoise(arg('--noise', 'off'));
  const uArg = arg('--url', null), remote = uArg ? parseUrl(uArg) : null, sf = arg('--seeded', null);
  if (remote && noise.rates && !sf) throw new Error('--url with --noise: the server\'s Board must be one this tool made (--seed-board DIR before the server starts), and --seeded DIR/seeded.json names it');
  const seeded = remote && sf ? JSON.parse(fs.readFileSync(sf, 'utf8')) : null;
  const run = { machine: await machine(), ...(remote ? { url: remote.base, note: 'a server already running: its CPU and memory are not known to this tool' } : {}), seconds, warmSeconds: warm, limits: 'raised past any scenario: every client comes from 127.0.0.1', noise: noise.name, noiseRates: noise.rates, scenarios: [] };
  console.error(`load: ${humans.length * soldiers.length * rooms.length * (noise.rates ? 2 : 1)} scenarios${noise.rates ? ' (each quiet, then with ' + noise.name + ' noise, back to back)' : ''}, ${seconds} s each (+${warm} s warm-up), ${remote ? 'on the running server at ' + remote.base + ' (its CPU and memory are not known here; its step and late-visit windows are its own last minute)' : 'each on a fresh server of its own'}`);
  for (const r of rooms) for (const s of soldiers) for (const h of humans) {
    const why = skipReason(h, s, r);
    if (why) { run.scenarios.push({ humans: h, soldiers: s, rooms: r, noiseLevel: noise.name, skipped: why }); console.error(`load: ${h} humans, ${s} soldiers, ${r} rooms: skipped, ${why}`); continue; }
    for (const nz of noise.rates ? [parseNoise('off'), noise] : [noise]) {
      const tag = `${h} humans, ${s} soldiers, ${r} rooms${nz.rates ? ', ' + nz.name + ' noise' : ''}`;
      try { const res = await scenario({ humans: h, soldiers: s, rooms: r, seconds, warm, noise: nz, remote, seeded }); run.scenarios.push(res); console.error(`load: ${tag}: ${remote ? 'step ' + res.step.meanMs + ' ms mean, ' + res.snapshotsPerSec + ' snapshots/s' : res.cpuPercent + '% of a core, ' + res.rssPeakMb + ' MB'}`); }
      catch (e) { run.scenarios.push({ humans: h, soldiers: s, rooms: r, noiseLevel: nz.name, error: String(e && e.message) }); console.error(`load: ${tag}: FAILED, ${e && e.message}`); }
    }
  }
  run.markdown = table(run); console.log(report(run));
  const jf = arg('--json', null); if (jf) fs.writeFileSync(jf, JSON.stringify(run, null, 2));
  if (run.scenarios.some(s => s.error)) process.exitCode = 1;
}

if (!IS_CHILD && path.resolve(process.argv[1] || '') === FILE) await run();
