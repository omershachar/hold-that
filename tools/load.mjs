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
// --seconds N (20) the window of each scenario   --warm N (2) seconds of play before the window opens   --quick   a short matrix
// --humans 2,8,16  --soldiers 8,40,80  --rooms 1,4,8   the matrix   --json file   keep the run   --compare a.json b.json   two runs side by side
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import crypto from 'node:crypto';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(FILE), '..');
const LIVE_PORT = 8790;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// the child: the room server itself, in this process, and a way to ask it what it has used
const IS_CHILD = process.argv[2] === '--child';
if (IS_CHILD) {
  const port = +process.env.PORT;
  if (!Number.isInteger(port) || port < 1024 || port === LIVE_PORT || port === 5174 || port === 5792) { console.error('load: refusing port ' + process.env.PORT); process.exit(2); }
  process.argv.splice(2); // serve.mjs reads its port from argv[2] first; there must be none, so PORT is the only way
  process.on('message', m => { if (m && m.t === 'usage') { const u = process.cpuUsage(); process.send({ t: 'usage', cpuUs: u.user + u.system, rss: process.memoryUsage().rss, maxRss: process.resourceUsage().maxRSS * 1024 }); } });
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

async function startServer() {
  const port = await freePort(); if (port === LIVE_PORT) throw new Error('refusing the live port');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'holdthat-load-')), token = crypto.randomBytes(24).toString('hex');
  const sub = n => { const p = path.join(dir, n); fs.mkdirSync(p, { recursive: true }); return p; };
  // every scripted client comes from 127.0.0.1, so the per-address budgets and the caps are raised past anything a scenario holds
  const big = '1000000';
  const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', MULTIPLAYER: '1', STATUS_TOKEN: token, DIAGNOSTICS: '0', LOG_STDOUT: '0',
    INBOX_DIR: sub('inbox'), BOARD_DIR: sub('board'), JOURNEY_DIR: sub('journey'), LOG_DIR: sub('logs'),
    MAX_ROOMS: big, MAX_CLIENTS: big, MAX_CLIENTS_PER_IP: big, MAX_ROOMS_PER_IP: big, MAX_SOLDIERS: big, MAX_SOLDIERS_PER_IP: big, ALLOWED_ORIGINS: '', GIT_COMMIT: '', HOLDTHAT_LOAD_CHILD: '1' };
  const child = fork(FILE, ['--child'], { env, silent: true, execArgv: [] }), pid = child.pid; let err = '', exited = false;
  child.stderr.on('data', d => { err += d; }); child.stdout.on('data', () => { });
  child.once('exit', () => { exited = true; });
  const ready = new Promise((res, rej) => { child.once('message', m => m && m.t === 'ready' ? res() : rej(new Error('unexpected message'))); child.once('exit', code => rej(new Error(`the server exited (${code}): ${err.trim().slice(0, 300)}`))); });
  const usage = () => new Promise((res, rej) => { const on = m => { if (m && m.t === 'usage') { child.off('message', on); res(m); } }; child.on('message', on); child.send({ t: 'usage' }, e => e && rej(e)); setTimeout(() => rej(new Error('no usage answer')), GAP_MS).unref(); });
  const status = async () => { const r = await fetch(`http://127.0.0.1:${port}/api/status`, { headers: { authorization: 'Bearer ' + token } }); if (!r.ok) throw new Error('status page answered ' + r.status); return r.json(); };
  // stopped by the pid recorded when it was started, and only that one; the temp folders are the ones made above
  const stop = async () => {
    if (!exited) { child.kill(); await Promise.race([new Promise(r => child.once('exit', r)), sleep(3000)]); if (!exited) child.kill('SIGKILL'); }
    fs.rmSync(dir, { recursive: true, force: true });
  };
  let giveUp; try { await Promise.race([ready, new Promise((_, rej) => { giveUp = setTimeout(() => rej(new Error('the server did not start')), GAP_MS); })]); clearTimeout(giveUp); } catch (e) { clearTimeout(giveUp); await stop(); throw e; }
  return { port, pid, usage, status, stop };
}

// a scripted player. Messages are handled as they come; until() waits on them, not on the clock
async function connect(port, WebSocket) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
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

export async function scenario({ humans, soldiers, rooms, seconds, warm }) {
  const { default: WebSocket } = await import('ws');
  const { STRIDE, PROTOCOL } = await import('../src/net/protocol.js');
  const srv = await startServer(), clients = [];
  try {
    // every room: its host makes it (two equal teams, so `soldiers` in all), the others join (the room seats each on the smaller side), everyone confirms the side they have, the host starts
    const all = await Promise.all(Array.from({ length: rooms * humans }, () => connect(srv.port, WebSocket))); clients.push(...all);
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
      const st0 = await srv.status(), u0 = await srv.usage(), t0 = performance.now(), cl0 = all.map(c => ({ r: c.ws._socket.bytesRead, w: c.ws._socket.bytesWritten, n: c.snaps }));
      await sleep(seconds * 1000);
      const st1 = await srv.status(), u1 = await srv.usage(), sec = (performance.now() - t0) / 1000, load1 = os.loadavg()[0];
      const k = all.length, mean = f => all.reduce((s, c, i) => s + f(c, cl0[i]), 0) / k;
      const live = st1.now.battles, c0 = st0.counters, c1 = st1.counters, h = st1.health;
      return {
        humans, soldiers, rooms, clients: k, soldiersSeen: seen, battlesLive: live, seconds: round(sec, 1),
        cpuPercent: round((u1.cpuUs - u0.cpuUs) / 1e6 / sec * 100, 1),
        rssPeakMb: round(u1.maxRss / 1e6, 1), rssEndMb: round(u1.rss / 1e6, 1),
        toClientBytesPerSec: Math.round(mean((c, b) => (c.ws._socket.bytesRead - b.r) / sec)), fromClientBytesPerSec: Math.round(mean((c, b) => (c.ws._socket.bytesWritten - b.w) / sec)),
        snapshotsPerSec: round(mean((c, b) => (c.snaps - b.n) / sec), 1),
        serverBytesOutPerClientPerSec: Math.round((c1.bytesOut - c0.bytesOut) / sec / k), serverBytesInPerClientPerSec: Math.round((c1.bytesIn - c0.bytesIn) / sec / k),
        msgsInPerSec: round((c1.msgsIn - c0.msgsIn) / sec, 1), msgsOutPerSec: round((c1.msgsOut - c0.msgsOut) / sec, 1),
        step: { samples: h.stepMs.samples, meanMs: h.stepMs.avg, p95Ms: h.stepMs.p95, worstMs: h.stepMs.max },
        timerBusyPercent: round((c1.busyMs - c0.busyMs) / (sec * 1000) * 100, 1), timerWorstMs: c1.busyMaxMs,
        lateVisits: { late: h.lateVisits.late, of: h.lateVisits.of },
        rateLimited: c1.rateLimited - c0.rateLimited, snapshotsSkipped: c1.snapshotsSkipped - c0.snapshotsSkipped, hostLoad1: round(load1, 2),
        protocol: PROTOCOL,
      };
    } finally { clearInterval(timer); }
  } finally {
    for (const c of clients) try { c.ws.close(); } catch { }
    await srv.stop();
  }
}

export async function machine() {
  const cpus = os.cpus(), pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')), { PROTOCOL } = await import('../src/net/protocol.js');
  return { cpu: cpus[0] ? cpus[0].model.trim() : 'unknown', cores: cpus.length || null, ramMb: Math.round(os.totalmem() / 1e6), node: process.version, os: `${os.type()} ${os.release()} ${os.arch()}`, game: { version: pkg.version, protocol: PROTOCOL }, loadAtStart: round(os.loadavg()[0], 2) };
}

const ms = v => v == null ? '' : v.toFixed(2);
const kbit = b => (b * 8 / 1000).toFixed(0);
const COLS = [['Humans', s => s.humans], ['Soldiers', s => s.soldiers], ['Rooms', s => s.rooms], ['CPU, % of a core', s => s.cpuPercent.toFixed(1)], ['Memory peak, MB', s => s.rssPeakMb.toFixed(0)], ['Memory end, MB', s => s.rssEndMb.toFixed(0)],
  ['To each client, kbit/s', s => kbit(s.toClientBytesPerSec)], ['From each client, kbit/s', s => kbit(s.fromClientBytesPerSec)], ['Msgs in /s', s => s.msgsInPerSec.toFixed(0)], ['Msgs out /s', s => s.msgsOutPerSec.toFixed(0)], ['Snapshots /s each (20 is full)', s => s.snapshotsPerSec.toFixed(1)],
  ['Step mean, ms', s => ms(s.step.meanMs)], ['Step worst, ms', s => ms(s.step.worstMs)], ['Late visits', s => `${s.lateVisits.late} of ${s.lateVisits.of}`]];
export function table(run) {
  const rows = run.scenarios.filter(s => !s.skipped && !s.error), head = `| ${COLS.map(c => c[0]).join(' | ')} |`, rule = `|${COLS.map((c, i) => i < 3 ? '---:' : '---:').join('|')}|`;
  const out = [head, rule, ...rows.map(s => `| ${COLS.map(c => c[1](s)).join(' | ')} |`)];
  const notes = run.scenarios.filter(s => s.skipped || s.error).map(s => `- ${s.humans} humans, ${s.soldiers} soldiers, ${s.rooms} rooms: ${s.skipped ? 'skipped, ' + s.skipped : 'FAILED, ' + s.error}`);
  return out.join('\n') + (notes.length ? '\n\n' + notes.join('\n') : '');
}

// the table and what to read it with, from a run kept or made
export function report(run) {
  const m = run.machine, slow = run.scenarios.filter(s => s.cpuPercent != null && (s.snapshotsPerSec < 19 || s.snapshotsSkipped > 0));
  return `${table(run)}\n\nMachine: ${m.cpu}, ${m.cores} cores, ${Math.round(m.ramMb / 1000)} GB, ${m.os}, node ${m.node}; game ${m.game.version}, protocol ${m.game.protocol}; load average at start ${m.loadAtStart}.\nEach scenario: ${run.seconds} s measured after ${run.warmSeconds} s of play, on a fresh server. CPU is the server process only, as a share of one core: above 100 it is using more than one (compression and the garbage collector can run on other threads). The scripted clients run beside it on the same machine and are not in it, but they take cores from it.\nNetwork is per client, on its socket, after compression, without TCP/IP headers. Step time is one room's step, from the status page. Late visits are of the room timer's 120 a second, counted from the server's start.${slow.length ? `\nThe server fell behind (fewer than 19 snapshots a second to a client, or snapshots skipped for a slow client) in: ${slow.map(s => `${s.humans}/${s.soldiers}/${s.rooms}`).join(', ')} (humans/soldiers/rooms).` : ''}`;
}

function compare(a, b) {
  const key = s => `${s.humans}/${s.soldiers}/${s.rooms}`, byB = new Map(b.scenarios.filter(s => !s.skipped && !s.error).map(s => [key(s), s]));
  const m = r => `${r.machine.cpu}, ${r.machine.cores} cores, ${Math.round(r.machine.ramMb / 1000)} GB, ${r.machine.os}, node ${r.machine.node}, game ${r.machine.game.version} (protocol ${r.machine.game.protocol}), ${r.seconds} s a scenario`;
  const lines = [`A: ${m(a)}`, `B: ${m(b)}`, '', '| Humans/Soldiers/Rooms | CPU % A | CPU % B | Mem peak MB A | Mem peak MB B | kbit/s to client A | kbit/s to client B | Step mean ms A | Step mean ms B | Step worst ms A | Step worst ms B |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|'];
  for (const s of a.scenarios.filter(x => !x.skipped && !x.error)) { const t = byB.get(key(s)); if (!t) continue;
    lines.push(`| ${key(s)} | ${s.cpuPercent.toFixed(1)} | ${t.cpuPercent.toFixed(1)} | ${s.rssPeakMb.toFixed(0)} | ${t.rssPeakMb.toFixed(0)} | ${kbit(s.toClientBytesPerSec)} | ${kbit(t.toClientBytesPerSec)} | ${ms(s.step.meanMs)} | ${ms(t.step.meanMs)} | ${ms(s.step.worstMs)} | ${ms(t.step.worstMs)} |`); }
  return lines.join('\n');
}

async function run() {
  if (process.env.HOLDTHAT_LOAD_CHILD) throw new Error('load: a load run started inside the server it started; refusing');
  if (has('--help') || has('-h')) { console.log('node tools/load.mjs [--quick] [--seconds 20] [--warm 2] [--humans 2,8,16] [--soldiers 8,40,80] [--rooms 1,4,8] [--json file] | --compare a.json b.json'); return; }
  const ci = process.argv.indexOf('--compare');
  if (ci > 0) { const [a, b] = [process.argv[ci + 1], process.argv[ci + 2]].map(f => JSON.parse(fs.readFileSync(f, 'utf8'))); console.log(compare(a, b)); return; }
  const quick = has('--quick'), seconds = Math.max(1, +arg('--seconds', quick ? 5 : 20) || 20), warm = Math.max(0, +arg('--warm', quick ? 1 : 2)),
    humans = list('--humans', quick ? '2,8' : '2,8,16'), soldiers = list('--soldiers', quick ? '8,40' : '8,40,80'), rooms = list('--rooms', quick ? '1,2' : '1,4,8');
  const run = { machine: await machine(), seconds, warmSeconds: warm, limits: 'raised past any scenario: every client comes from 127.0.0.1', scenarios: [] };
  console.error(`load: ${humans.length * soldiers.length * rooms.length} scenarios, ${seconds} s each (+${warm} s warm-up), each on a fresh server of its own`);
  for (const r of rooms) for (const s of soldiers) for (const h of humans) {
    const why = skipReason(h, s, r);
    if (why) { run.scenarios.push({ humans: h, soldiers: s, rooms: r, skipped: why }); console.error(`load: ${h} humans, ${s} soldiers, ${r} rooms: skipped, ${why}`); continue; }
    try { const res = await scenario({ humans: h, soldiers: s, rooms: r, seconds, warm }); run.scenarios.push(res); console.error(`load: ${h} humans, ${s} soldiers, ${r} rooms: ${res.cpuPercent}% of a core, ${res.rssPeakMb} MB`); }
    catch (e) { run.scenarios.push({ humans: h, soldiers: s, rooms: r, error: String(e && e.message) }); console.error(`load: ${h} humans, ${s} soldiers, ${r} rooms: FAILED, ${e && e.message}`); }
  }
  run.markdown = table(run); console.log(report(run));
  const jf = arg('--json', null); if (jf) fs.writeFileSync(jf, JSON.stringify(run, null, 2));
  if (run.scenarios.some(s => s.error)) process.exitCode = 1;
}

if (!IS_CHILD && path.resolve(process.argv[1] || '') === FILE) await run();
