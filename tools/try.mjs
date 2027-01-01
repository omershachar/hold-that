#!/usr/bin/env node
// The test room: the owner plays short moments of a change and says Good or Bad; an agent reads one short report a verdict and plays the same moment again here.
//   node tools/try.mjs up [--port 5175] [--note "what changed"]   build this checkout and serve it, the game server behind it, on the tailnet address (mise run try)
//        --peer <address>                                         the same test room on another machine: the Board and the verdicts of both are kept the same, and brought together when one was away (tools/try-sync.mjs)
//   node tools/try.mjs peer                                      is the other one there, and do both hold the same
//   node tools/try.mjs build [--note "what changed"]              build again: an open page takes it by itself, never in the middle of a battle
//   node tools/try.mjs report [--all]                             the verdicts since the last time it was asked, a few lines each
//   node tools/try.mjs replay <n> [--last 10]                     verdict n's battle in plain Node: the same hashes, and what happened to the player in its last seconds
//   node tools/try.mjs open <case>                                the open page offers that moment first, by its name; going there is the player's own press
//   node tools/try.mjs check [--only a,b] [--cpu 2]               every moment in a browser here, by itself: it starts, it runs, its verdict arrives and replays. A row each
// Verdicts are files in clips/try/ (n.json, n.jpg). The page is beside/testroom/tryroom.js, the moments beside/testroom/cases.js.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeSync, peerSays } from './try-sync.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), DIST = path.join(ROOT, 'dist-try'), [cmd, ...argv] = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, die = m => { console.error('try: ' + m); process.exit(2); };
const DIR = process.env.TRY_DIR || path.join(ROOT, 'clips/try'), git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
const json = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }, nums = () => fs.existsSync(DIR) ? fs.readdirSync(DIR).map(f => /^(\d+)\.json$/.exec(f)).filter(Boolean).map(m => +m[1]).sort((a, b) => a - b) : [];
const read = n => json(path.join(DIR, n + '.json'));
// who presses, so that two can play in one test room and each verdict says whose it is: the name before the @ of the login Tailscale gives. Over https `tailscale serve` calls from this machine and
// writes it in a header; a page opened straight on the port is asked for by its address, once. Nobody Tailscale knows: null
const known = new Map();
export function whoIs(req, ask = ip => JSON.parse(execFileSync('tailscale', ['whois', '--json', ip], { encoding: 'utf8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] })).UserProfile.LoginName) {
  const ip = String(req.socket.remoteAddress || '').replace(/^::ffff:/, ''), home = ip === '127.0.0.1' || ip === '::1' || ip === req.socket.localAddress?.replace(/^::ffff:/, ''), short = l => typeof l === 'string' && l.split('@')[0].replace(/[^\w.-]/g, '').slice(0, 40) || null;
  if (home) return short(req.headers['tailscale-user-login']); if (!known.has(ip)) { if (known.size > 200) known.clear(); let l = null; try { l = short(ask(ip)); } catch { } known.set(ip, l); } return known.get(ip);
}
// the live game's address: TRY_LIVE, or the one line of clips/try/live.txt (not in the repository). Neither: the test room has the game's own defaults
const liveAt = () => { let a = process.env.TRY_LIVE || ''; if (!a) try { a = fs.readFileSync(path.join(DIR, 'live.txt'), 'utf8').trim(); } catch { } return /^https?:\/\//.test(a) ? a : ''; };

// the version a person is told: the last release, and how many changes this has on top of it
function versionOf() { const v = json(path.join(ROOT, 'package.json')).version; let n = 0; try { n = +git('rev-list', '--count', '--no-merges', `v${v}..HEAD`); } catch { /* (the release has no tag here) */ } return n ? `${v} + ${n} ${n === 1 ? 'change' : 'changes'}` : v; }
// built beside the one being served and put in its place whole, so a page never loads half a build
async function build(note, dist = DIST) {
  // what the owner tests holds everything that is on main: a build behind it is not made (2026-12-22). With no network the last fetch is what it is measured by, and says so
  try { git('fetch', '--quiet', 'origin', 'main'); } catch { console.error('try: could not reach GitHub, measured against the last fetch'); }
  { let n = 0; try { n = +git('rev-list', '--count', 'HEAD..origin/main'); } catch { } if (n) die(`this checkout is ${n} commits behind main: merge origin/main first`); }
  const next = dist + '-next', t = new Date(), id = `${git('rev-parse', '--short', 'HEAD')}${git('status', '--porcelain') ? '+' : ''}-${String(t.getHours()).padStart(2, '0')}${String(t.getMinutes()).padStart(2, '0')}${String(t.getSeconds()).padStart(2, '0')}`;
  execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', next, '--emptyOutDir', '--logLevel', 'error'], { cwd: ROOT, env: { ...process.env, VITE_TRY: '1', VITE_TRY_VERSION: versionOf() }, stdio: ['ignore', 'ignore', 'inherit'] });
  const was = json(path.join(dist, 'build.json')); fs.writeFileSync(path.join(next, 'build.json'), JSON.stringify({ id, note: note ?? (was && was.note) ?? '', at: t.toISOString() })); fs.rmSync(dist, { recursive: true, force: true }); fs.renameSync(next, dist); return id;
}

// the routes the page talks to, in front of the game server's own
// names: the host names this page is opened by, beside plain addresses. Another name that points here is another site's trick (DNS rebinding)
// secure(): the https address of the same page, or null. The watch's microphone opens only there
// live: the address of the live game, whose everyone's default (/api/setup) is the test room's too, so what is tried there starts as a player has it. What it last said is kept, for when it does not answer
export function tryRoutes({ dir, dist, cases, names = [], secure = () => null, live = '', sync = null }) {
  const keptSetup = path.join(dir, 'live-setup.json'), setupNow = async () => { try { const r = await fetch(new URL('/api/setup', live), { signal: AbortSignal.timeout(4000) }), o = r.ok ? await r.json() : null; if (o && 'setup' in o) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(keptSetup, JSON.stringify({ setup: o.setup })); return o.setup; } } catch { } const k = json(keptSetup); return k ? k.setup : null; };
  let order = null, busy = false; const buildNow = () => json(path.join(dist, 'build.json')) || { id: '', note: '' };
  const list = () => fs.existsSync(dir) ? fs.readdirSync(dir).map(f => /^(\d+)\.json$/.exec(f)).filter(Boolean).map(m => +m[1]).sort((a, b) => a - b) : [];
  // (read once, then kept: an open page asks every five seconds, and a verdict holds a whole battle)
  const brief = r => ({ build: r.build, case: r.case, verdict: r.verdict, by: r.by || null }), given = list().map(n => json(path.join(dir, n + '.json'))).filter(Boolean).map(brief); if (sync) sync.onVerdict = r => given.push(brief(r));
  // each sees his own marks; a verdict from before they had names is everybody's
  const verdicts = (id, by) => { const v = {}; for (const r of given) if (r.build === id && r.case !== 'free' && r.verdict !== 'note' && (!r.by || r.by === by)) v[r.case] = r.verdict; return v; };
  const state = by => { const b = buildNow(); return { build: b.id, note: b.note, verdicts: verdicts(b.id, by), order, secure: secure() }; };
  const wrongs = l => (Array.isArray(l) ? l : []).slice(0, 8).map(w => String(w).slice(0, 40));
  const answer = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(JSON.stringify(body)); return true; };
  return function handle(req, res) {
    const url = new URL(req.url, 'http://x'); if (live && req.method === 'GET' && url.pathname === '/api/setup') { setupNow().then(setup => answer(res, 200, { setup, host: false })); return true; } if (!url.pathname.startsWith('/try/')) return false;
    { const h = String(req.headers.host || '').replace(/:\d+$/, '').toLowerCase(); if (!/^(\d+\.\d+\.\d+\.\d+|\[[0-9a-f:]+\]|localhost)$/.test(h) && !names.includes(h)) return answer(res, 403, { error: 'this page only' }); }
    // another site's page may not write here, nor drive the game
    const origin = req.headers.origin; if (origin) { let h = ''; try { h = new URL(origin).host; } catch { } if (h !== req.headers.host) return answer(res, 403, { error: 'this page only' }); }
    if (sync && req.method === 'GET' && url.pathname.startsWith('/try/sync')) return sync.answer(req, res, url, whoIs(req));
    if (req.method === 'GET' && url.pathname === '/try/state') return answer(res, 200, state(whoIs(req)));
    if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) return answer(res, 404, { error: 'nothing here' });
    const parts = []; let size = 0, big = false;
    req.on('data', c => { size += c.length; if (size > 64e6) { if (!big) { big = true; answer(res, 413, { error: 'too big' }); req.destroy(); } } else parts.push(c); });
    req.on('end', () => { if (big) return; try {
      const m = JSON.parse(Buffer.concat(parts).toString('utf8'));
      if (url.pathname === '/try/open') { if (!cases.includes(m.id)) return answer(res, 400, { error: `no case "${String(m.id).slice(0, 30)}". Cases: ${cases.join(', ')}` }); order = { n: (order ? order.n : 0) + 1, id: m.id }; return answer(res, 200, { ok: true }); }
      // why a verdict was bad, said after it was saved: added to it, by its number
      if (url.pathname === '/try/why') { const f = path.join(dir, `${m.n}.json`), r = Number.isInteger(m.n) && m.n > 0 ? json(f) : null; if (!r || r.verdict !== 'bad') return answer(res, 400, { error: 'no such verdict' }); fs.writeFileSync(f, JSON.stringify({ ...r, wrong: Array.isArray(m.wrong) ? wrongs(m.wrong) : r.wrong, words: m.words ? [r.words, String(m.words)].filter(Boolean).join(' ').slice(0, 600) : r.words })); return answer(res, 200, { ok: true }); }
      if (url.pathname !== '/try/report') return answer(res, 404, { error: 'nothing here' });
      if (!['good', 'bad', 'note'].includes(m.verdict) || !(cases.includes(m.case) || m.case === 'free')) return answer(res, 400, { error: 'not a verdict' });
      fs.mkdirSync(dir, { recursive: true }); const by = whoIs(req), n = (list().pop() || 0) + 1, pic = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(m.picture || ''); if (pic) fs.writeFileSync(path.join(dir, n + '.jpg'), Buffer.from(pic[1], 'base64'));
      delete m.picture; fs.writeFileSync(path.join(dir, n + '.json'), JSON.stringify({ ...m, n, by, at: new Date().toISOString(), build: String(m.build || '').slice(0, 40), wrong: wrongs(m.wrong), words: String(m.words || '').slice(0, 600) })); given.push(brief({ ...m, by })); return answer(res, 200, { ...state(by), n });
    } catch { if (!res.headersSent) answer(res, 400, { error: 'not a verdict' }); } });
    return true;
  };
}
export async function serve({ port, host, dir = DIR, dist = DIST, names = [], secure = () => null, live = '', peer = '', every }) {
  if ([8790, 5174].includes(+port)) throw new Error('that port is the live game\'s');
  const { createGameServer } = await import('../server/app.mjs'), { CASES } = await import('../beside/testroom/cases.js'), sync = makeSync({ dir, peer, every }), app = createGameServer({ dist, lendBoard: b => { sync.board = b; }, inbox: path.join(dir, 'inbox'), reportsMax: 200, board: path.join(dir, 'board'), hosted: true, talkFor: process.env.TALK_FOR || '', secure }), own = app.server.listeners('request'), handle = tryRoutes({ dir, dist, cases: CASES.map(c => c.id), names, secure, live, sync });
  app.server.removeAllListeners('request'); app.server.on('request', (req, res) => { let done = false; try { done = handle(req, res); } catch { res.writeHead(400); res.end(); return; } if (!done) for (const f of own) f.call(app.server, req, res); });
  const a = await app.listen(port, host); sync.start(); app.server.on('close', () => sync.stop()); return { app, port: a.port, sync };
}

const chipShort = s => String(s || '?').replace(/^ANGLE \(/, '').replace(/ ?\(0x[0-9A-Fa-f]+\)/g, '').replace(/ (Direct3D|OpenGL|Vulkan).*$/, '').slice(0, 70);
const browserShort = s => { const b = /(Edg|OPR|Firefox|Chrome|Version)\/(\d+)/.exec(String(s || '').replace(/.*(Edg|OPR)\//, '$1/')) || [], o = /Windows|Android|iPhone|iPad|Mac OS|Linux/.exec(s || ''); return `${{ Edg: 'Edge', OPR: 'Opera', Version: 'Safari' }[b[1]] || b[1] || '?'} ${b[2] || ''} on ${o ? o[0] : '?'}`; };
export function say(r) {
  const f = r.frames, m = r.machine || {}, out = [`#${r.n} ${r.verdict.toUpperCase()} ${r.case}${r.by ? ' by ' + r.by : ''}${(r.wrong || []).length ? ' · ' + r.wrong.join(', ') : ''}${r.words ? ` · "${r.words}"` : ''}  (version ${r.build}, ${r.at.slice(5, 16).replace('T', ' ')})`];
  if (f) out.push(`  ${f.fps} fps over ${f.seconds} s · ms a frame: median ${f.ms.median}, p95 ${f.ms.p95}, worst ${f.ms.worst} · late ${f.late}%${f.late ? ': ' + Object.entries(f.why).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') : ''}`,
    `  script ${f.script.median} ms (p95 ${f.script.p95}): ${Object.entries(f.parts).map(([k, v]) => `${k} ${v}`).join(', ')} · graphics chip ${f.gpu ? `${f.gpu.median} ms (p95 ${f.gpu.p95})` : 'not told'}`);
  out.push(`  ${chipShort(m.chip)} · ${m.cores} cores · ${m.window} at ${m.scale} drawn ${m.drawn}, ${m.quality}, ${m.hz} Hz · ${browserShort(m.browser)} · ${m.input}`);
  if (r.sound) { const a = r.sound; out.push(`  sound: ${a.state}${a.off ? ', ' + a.off : ''}, ${a.rate} Hz, ${a.buffer} ms buffer · holes ${a.holes ?? 'not told'}${a.lost ? ` (${Math.round(a.lost * 1000) / 1000} s)` : ''} · music bars skipped ${a.skippedBars}`); }
  if (r.verdict === 'note' && r.note) out.push(`  on the replay, ${((r.note.tick - r.note.hit) / 60).toFixed(2)} s from the hit (tick ${r.note.tick}): suit ${r.note.by} on suit ${r.note.id}`);
  if (r.verdict !== 'good') { if (r.battle) out.push(`  ${r.battle.suits} suits, ${r.battle.map}${r.battle.online ? ', online' : ''}, tick ${r.tick}${r.tuning ? ' · tuned: ' + JSON.stringify(r.tuning) : ''}`); if (fs.existsSync(path.join(DIR, r.n + '.jpg'))) out.push(`  picture: ${path.relative(process.cwd(), path.join(DIR, r.n + '.jpg'))}${r.rec ? `   the battle: node tools/try.mjs replay ${r.n}` : ''}`); }
  return out.join('\n');
}

const TAIL = new Set(['hit', 'shot', 'freeze', 'cut', 'glance', 'slash', 'clash', 'guard', 'stagger', 'thaw', 'takeover', 'burst', 'deny']);
async function replay(n, secs) {
  const r = read(n); if (!r) die(`no verdict ${n} in ${DIR}`); if (!r.rec) die(`verdict ${n} holds no battle (the whole game, or a room online): its picture and its frames are all there is`);
  const S = await import('../src/sim/index.js'), want = new Map(r.rec.hashes), from = r.rec.ticks - secs * 60, lines = []; let off = null;
  S.playScene(r.rec.world, r.rec.log, { tick: r.rec.ticks, seed: r.rec.seed, each: w => {
    if (off == null && want.has(w.tick) && want.get(w.tick) !== S.stateHash(w)) off = w.tick; const me = w.pilots[0].soldier;
    for (const e of S.drainEvents(w)) if (w.tick > from && TAIL.has(e.type) && ([e.id, e.by, e.a, e.b, e.hit].includes(me.id) || (e.type === 'deny' && e.pilot === 0))) lines.push(`  ${((w.tick - r.rec.ticks) / 60).toFixed(2)} s  ${e.type}${e.by === me.id || (e.type === 'shot' || e.type === 'slash') && e.id === me.id ? ' by the player' : ''}${e.id != null && e.id !== me.id ? ` on ${e.id}` : ''}${e.hit != null ? ` hit ${e.hit < 0 ? 'nobody' : e.hit}` : ''}${e.part ? ` ${e.part}` : ''}${e.why ? `: ${e.why}` : ''}${e.froze != null ? (e.froze ? ' froze' : ' held') : ''}`);
  } });
  console.log(`${off == null ? 'The same battle, to the hash' : `NOT the same battle: it leaves at tick ${off} (the rules changed since version ${r.build}${r.tuning ? ', or the tuning did it' : ''})`}: ${r.case}, ${(r.rec.ticks / 60).toFixed(0)} s. The player's last ${secs} s:`); console.log(lines.slice(-40).join('\n') || '  nothing hit, shot or cut'); if (off != null) process.exitCode = 1;
}

async function address() {
  try { const s = JSON.parse(execFileSync('tailscale', ['status', '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); if (s.BackendState === 'Running') return { host: s.TailscaleIPs[0], name: (s.Self.DNSName || '').replace(/\.$/, '') || s.TailscaleIPs[0] }; } catch { } return { host: '127.0.0.1', name: '127.0.0.1' };
}

/* the same page over https, for the microphone: Tailscale on this machine holds the certificate and passes SECURE on to the test room, for the owner's own network and nobody else's.
   Only that one port is touched, and only when nothing else has it; taken away again when the test room stops. null: no Tailscale here, or the port is somebody's */
const SECURE = 8444;
const tail = (...a) => execFileSync('tailscale', a, { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'ignore'] });
function secureOn(host, port, name) {
  if (host === '127.0.0.1') return null; const target = `http://${host}:${port}`;
  try { const web = JSON.parse(tail('serve', 'status', '--json')).Web || {}, had = Object.entries(web).find(([k]) => k.endsWith(`:${SECURE}`)); if (had && had[1].Handlers?.['/']?.Proxy !== target) return null;
    if (!had) tail('serve', '--bg', `--https=${SECURE}`, target); return `https://${name}:${SECURE}/`; } catch { return null; }
}
// taken away only while it is still this test room's
const secureOff = (host, port) => { try { const web = JSON.parse(tail('serve', 'status', '--json')).Web || {}, own = Object.entries(web).find(([k]) => k.endsWith(`:${SECURE}`)); if (own && own[1].Handlers?.['/']?.Proxy === `http://${host}:${port}`) tail('serve', `--https=${SECURE}`, 'off'); } catch { } };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (cmd === 'up') {
    let secure = null; const port = +opt('--port', 5175), hours = +opt('--hours', 12), { host, name } = await address(), id = await build(opt('--note')), s = await serve({ port, host, live: liveAt(), peer: opt('--peer', process.env.TRY_PEER || ''), secure: () => secure, names: [name.toLowerCase(), name.split('.')[0].toLowerCase()] }).catch(e => die(e.code === 'EADDRINUSE' ? `port ${port} is in use (another test room?)` : e.message));
    secure = secureOn(host, port, name); fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(path.join(DIR, 'server.txt'), `http://${host}:${port}`); console.log(`http://${name}:${port}/   version ${id}, for ${hours} hours or until it is stopped${secure ? `\n${secure}   the same, where the watch can hear` : ''}`);
    const stop = () => { if (secure) secureOff(host, port); fs.rmSync(path.join(DIR, 'server.txt'), { force: true }); s.app.close().then(() => process.exit(0)); setTimeout(() => process.exit(0), 2000).unref(); }; setTimeout(stop, hours * 3600e3); for (const g of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(g, stop);
  } else if (cmd === 'build') console.log(`version ${await build(opt('--note'))}: an open page takes it when it is back at the list`);
  else if (cmd === 'report') {
    const mark = path.join(DIR, 'read.txt'), seen = argv.includes('--all') ? 0 : +(fs.existsSync(mark) && fs.readFileSync(mark, 'utf8')) || 0, l = nums().filter(n => n > seen); if (!l.length) console.log('No new verdict.'); for (const n of l) { try { console.log(say(read(n))); } catch (e) { console.log(`#${n} cannot be read: ${e.message}`); } } if (l.length) fs.writeFileSync(mark, String(l[l.length - 1]));
  } else if (cmd === 'peer') { const f = path.join(DIR, 'server.txt'); if (!fs.existsSync(f)) die('no test room is up: mise run try'); const r = await peerSays(fs.readFileSync(f, 'utf8')); console.log(r.text); if (!r.ok) process.exitCode = 1;
  } else if (cmd === 'replay') await replay(+argv[0] || die('replay which? node tools/try.mjs replay 3'), +opt('--last', 10));
  else if (cmd === 'open') { const f = path.join(DIR, 'server.txt'); if (!fs.existsSync(f)) die('no test room is up: mise run try'); const r = await fetch(fs.readFileSync(f, 'utf8') + '/try/open', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: argv[0] }) }), j = await r.json(); if (!r.ok) die(j.error); console.log(`The open page offers ${argv[0]} first within five seconds; the player goes there himself`); }
  else if (cmd === 'check') {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'try-')), own = DIST + '-check', id = await build('', own), s = await serve({ port: 0, host: '127.0.0.1', dir, dist: own }); /* (a build of its own: the one being played is not touched) */ console.log(`version ${id}`);
    const p = spawn(process.execPath, [path.join(ROOT, 'tools/try-check.cjs'), `http://127.0.0.1:${s.port}/`, ...argv], { stdio: 'inherit', env: { ...process.env, TRY_DIR: dir } }); p.on('close', async code => { await s.app.close(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(code ?? 1); });
  } else die('commands: up, build, peer, report, replay <n>, open <case>, check. The top of tools/try.mjs says what each does');
}
