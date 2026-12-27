// The noise of the load tool (tools/load.mjs --noise): what else the room server's one thread is asked while battles run. The Board (reads at the page's
// 2.5 s, notes, answers, pictures, recordings), Tell us (a note with a picture and a voice), play moments, the status page, and the page itself with its
// biggest files. Scripted HTTP clients do what src/client/ does, on the routes and bodies of server/app.mjs; nothing is drawn, nothing real is read or kept:
// the Board is a synthetic one made in the scenario's temp folder, its pictures and films are random bytes with the right names.
// Every request comes from an address of its own (x-forwarded-for, which the server believes from this machine), as many players would, so the per-address
// budgets stay the real ones; a refusal is counted and reported, never hidden.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// rates are a second: boardPages = pages with the Board open (each asks every 2.5 s, as src/client/board.js), the others are events a second
export const KEYS = ['boardPages', 'boardOpens', 'add', 'say', 'pic', 'voice', 'tell', 'journey', 'status', 'pageLoads'];
export const LEVELS = {
  off: null,
  light: { boardPages: 2, boardOpens: 0.05, add: 0.1, say: 0.1, pic: 0.05, voice: 0.05, tell: 0.03, journey: 1, status: 0.2, pageLoads: 0.1 },
  heavy: { boardPages: 12, boardOpens: 0.3, add: 0.5, say: 1, pic: 0.3, voice: 0.3, tell: 0.15, journey: 8, status: 1, pageLoads: 0.5 },
};
const ALIAS = { board: 'boardPages', opens: 'boardOpens', page: 'pageLoads', pages: 'pageLoads', moments: 'journey' };

// `off`, `light`, `heavy`, or explicit `board=12,add=0.5,voice=0.3` (anything not named is zero). Returns { name, rates } or throws
export function parseNoise(s) {
  const v = String(s ?? 'off').trim().toLowerCase();
  if (v === 'off' || v === '') return { name: 'off', rates: null };
  if (LEVELS[v]) return { name: v, rates: { ...LEVELS[v] } };
  const rates = Object.fromEntries(KEYS.map(k => [k, 0]));
  for (const part of v.split(',')) {
    const [k0, n] = part.split('='), k = ALIAS[k0] || k0;
    if (!KEYS.includes(k) || !(+n >= 0) || n === '' || n === undefined) throw new Error(`--noise: "${part}" is not off, light, heavy or key=rate with a key of: ${KEYS.join(', ')}`);
    rates[k] = +n;
  }
  return { name: 'custom', rates };
}

const rnd = n => crypto.randomBytes(n);
const WORDS = 'the cargo gate is too narrow for a full squad and the rope keeps catching on the left rail so nobody can push off cleanly when two soldiers meet there'.split(' ');
const sentence = n => Array.from({ length: n }, () => WORDS[Math.floor(Math.random() * WORDS.length)]).join(' ').slice(0, 160);
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(8)]);
const webm = n => Buffer.concat([WEBM, rnd(n)]);

// A Board shaped like the live one: about 40 notes over the columns, a quarter with a picture or a film, answers under some, a few put away, recordings, a history,
// and pictures and films worth about 19 MB on disk (the live one is about 21 MB). Written before the server starts; the server reads it as it would its own
export function seedBoard(dir) {
  const pics = path.join(dir, 'pics'), voice = path.join(dir, 'voice'); fs.mkdirSync(pics, { recursive: true }); fs.mkdirSync(voice, { recursive: true });
  const pictures = [], films = [], voices = [];
  for (let i = 0; i < 9; i++) { const n = `shot-${i}.jpg`; fs.writeFileSync(path.join(pics, n), rnd(200_000 + Math.floor(Math.random() * 300_000))); pictures.push(n); }
  for (let i = 0; i < 2; i++) { const n = `board-${i}.png`; fs.writeFileSync(path.join(pics, n), rnd(500_000)); pictures.push(n); }
  for (let i = 0; i < 3; i++) { const n = `film-${i}.webm`; fs.writeFileSync(path.join(pics, n), rnd(5_000_000)); films.push(n); }
  for (let i = 0; i < 6; i++) { const n = 'v' + rnd(8).toString('hex') + '.webm'; fs.writeFileSync(path.join(voice, n), webm(30_000 + Math.floor(Math.random() * 40_000))); voices.push(n); }
  const areas = ['draft', 'todo', 'doing', 'done'], name = ['rookie', 'helm', 'friend', 'noam'], notes = [], at = new Date().toISOString(), id = () => rnd(4).toString('hex');
  const pool = [...pictures.slice(0, 8), ...films];  // the last pictures stay free for the attach
  for (let i = 0; i < 40; i++) {
    const n = { id: id(), text: sentence(8 + Math.floor(Math.random() * 14)), area: areas[i % 4], x: Math.round(Math.random() * 600) / 1000, y: Math.round(Math.random() * 900) / 1000, by: name[i % 4], at, r: 1 + (i % 3) };
    if (i % 4 === 1 && pool.length) n.pic = pool.shift();
    if (i % 3 === 0) n.says = Array.from({ length: 1 + (i % 5) }, (_, k) => ({ text: sentence(6 + k), by: name[(i + k) % 4], at, ...(k === 0 && voices[i % 6] && i % 9 === 0 ? { voice: voices[i % 6], secs: 12 } : {}) }));
    notes.push(n);
  }
  const away = Array.from({ length: 10 }, (_, i) => ({ id: id(), text: sentence(10), area: areas[i % 4], x: 0.1, y: 0.1, by: 'helm', at, r: 1 }));
  fs.writeFileSync(path.join(dir, 'board.json'), JSON.stringify({ v: 400, notes, away, lanes: [] }));
  fs.writeFileSync(path.join(dir, 'history.jsonl'), notes.concat(notes, notes).map(n => JSON.stringify({ at, op: 'add', ...n })).join('\n') + '\n');
  return { notes: notes.map(n => n.id), free: pictures.slice(8), pics: [...pictures, ...films], film: films };
}

const pct = (sorted, q) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)] : 0;
const r1 = v => Math.round(v * 10) / 10;

// start the noise against a server. Gives { stop(): the report }. dist: the built page's folder, or null (then the page and its files are not asked for)
export function startNoise({ port, token, rates, seeded, dist, base: at = null }) {
  const base = at || `http://127.0.0.1:${port}`, ac = new AbortController(), timers = new Set(), stat = new Map(), t0 = performance.now();
  let live = true, board = { v: -1, ids: [...seeded.notes] }, free = [...seeded.free], inflight = new Set();
  const addr = () => `198.18.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`; // the benchmarking range: no proxy in front takes it for one of its own (a private address is skipped over as a proxy's)
  // the page itself and its biggest files, found in the built folder
  let assets = [], staticSkipped = true;
  if (dist && rates.pageLoads > 0) try {
    const dir = path.join(dist, 'assets'), all = fs.readdirSync(dir).map(f => ({ f, size: fs.statSync(path.join(dir, f)).size })).sort((a, b) => b.size - a.size);
    if (fs.existsSync(path.join(dist, 'index.html')) && all.length) { assets = all.slice(0, 4).map(a => '/assets/' + a.f); staticSkipped = false; }
  } catch { }
  const rec = (tag, status, ms, up, down, err) => {
    if (!live) return; let s = stat.get(tag); if (!s) stat.set(tag, s = { n: 0, ok: 0, refused: 0, errors: 0, bytesUp: 0, bytesDown: 0, ms: [], codes: {} });
    s.n++; s.bytesUp += up; s.bytesDown += down; s.ms.push(ms);
    if (err) s.errors++; else { s.codes[status] = (s.codes[status] || 0) + 1; if (status >= 400) s.refused++; else s.ok++; }
  };
  async function hit(tag, method, p, { headers = {}, body } = {}) {
    const t = performance.now(); let status = 0, buf = null, err = false, p1;
    const run = (async () => { try { const r = await fetch(base + p, { method, headers: { 'x-forwarded-for': addr(), ...headers }, body, signal: ac.signal }); status = r.status; buf = Buffer.from(await r.arrayBuffer()); } catch (e) { err = !ac.signal.aborted; if (ac.signal.aborted) status = -1; } })();
    inflight.add(p1 = run); await run; inflight.delete(p1);
    if (status !== -1) rec(tag, status, performance.now() - t, body ? Buffer.byteLength(body) : 0, buf ? buf.length : 0, err);
    return { status, buf };
  }
  const json = r => { try { return JSON.parse(r.buf.toString('utf8')); } catch { return null; } };
  const take = o => { if (o && Array.isArray(o.notes) && o.v >= board.v) { board = { v: o.v, ids: o.notes.map(n => n.id) }; } };
  const change = async (tag, body) => { const r = await hit(tag, 'POST', '/api/board', { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, by: 'noise' }) }); take(json(r)); return r; };
  const some = () => board.ids[Math.floor(Math.random() * board.ids.length)];
  const every = (rate, fn) => { if (!(rate > 0)) return; const next = () => { if (!live) return; const t = setTimeout(() => { timers.delete(t); fn().catch(() => { }); next(); }, -Math.log(1 - Math.random()) / rate * 1000); timers.add(t); }; next(); };

  // a page with the Board open: asks, waits 2.5 s from the answer, asks again, with the version it has (a 204 when nothing is new)
  for (let i = 0; i < Math.round(rates.boardPages); i++) {
    let v = -1; const look = async () => { if (!live) return; const r = await hit('board read', 'GET', `/api/board?a=5${v >= 0 ? '&v=' + v : ''}`, { headers: { 'cache-control': 'no-store' } }); const o = r.status === 200 ? json(r) : null; if (o) { v = o.v; take(o); } if (live) { const t = setTimeout(() => { timers.delete(t); look(); }, 2500); timers.add(t); } };
    const t = setTimeout(() => { timers.delete(t); look(); }, Math.random() * 2500); timers.add(t);
  }
  // the Board is opened: the cloth, then the pictures and films it shows
  every(rates.boardOpens, async () => { const r = await hit('board read', 'GET', '/api/board?a=5', { headers: { 'cache-control': 'no-store' } }); take(json(r));
    const pics = [...seeded.pics].sort(() => Math.random() - 0.5).slice(0, 6); await Promise.all(pics.map(n => hit('board picture', 'GET', '/api/board/pic/' + n, /webm$/.test(n) ? { headers: { range: 'bytes=0-' } } : {}))); });
  every(rates.add, () => change('board change', { op: 'add', text: sentence(10), area: ['draft', 'todo', 'doing'][Math.floor(Math.random() * 3)] }));
  every(rates.say, () => board.ids.length ? change('board change', { op: 'say', id: some(), text: sentence(7) }) : Promise.resolve());
  every(rates.pic, () => board.ids.length && free.length ? change('board change', { op: 'pic', id: some(), pic: free[Math.floor(Math.random() * free.length)] }) : Promise.resolve());
  // a recording: 15 s of Opus is about 45 KB; sent, then named in a note or an answer
  every(rates.voice, async () => { const secs = 5 + Math.floor(Math.random() * 20), r = await hit('board voice', 'POST', `/api/board/voice?s=${secs}&by=noise`, { headers: { 'content-type': 'audio/webm' }, body: webm(secs * 3000) }), o = r.status === 201 ? json(r) : null;
    if (o && o.voice) await (Math.random() < 0.5 && board.ids.length ? change('board change', { op: 'say', id: some(), text: '', voice: o.voice, secs: o.secs }) : change('board change', { op: 'add', text: '', area: 'draft', voice: o.voice, secs: o.secs })); });
  // Tell us: a note with the screen's picture (a JPEG of about 150 KB) and a voice of 15 s, as data URLs, like src/client/main.js sends them
  const shot = 'data:image/jpeg;base64,' + rnd(150_000).toString('base64'), voice = 'data:audio/webm;base64,' + webm(45_000).toString('base64');
  every(rates.tell, () => hit('tell us', 'POST', '/api/report', { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ v: 1, nid: crypto.randomBytes(8).toString('hex'), kind: 'bug', text: sentence(18), name: 'noise', contact: '', shot, voice, meta: { battle: 'versus', map: 'sphere', ours: 20, theirs: 20, pilots: 4, time: 61.2, tick: 3672, seed: 7, gravity: 0, arms: 'rifle', grenades: false }, build: { version: '0.0.0', branch: 'main', online: true, room: 'ABCD', ua: 'noise', screen: '1920x1080' } }) }));
  // play moments: one batch the way the page builds it (src/net/journey.js)
  every(rates.journey, () => hit('play moments', 'POST', '/api/journey', { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ v: 1, inst: crypto.randomBytes(8).toString('hex'), sid: crypto.randomBytes(8).toString('hex'), ev: [{ n: 'start', t: 0, layout: 'desk', ver: '0.0.0', back: true }, { n: 'input', t: 2 }, { n: 'match', t: 9, kind: 'versus', room: true, humans: 8 }] }) }));
  every(rates.status, () => hit('status page', 'GET', '/api/status', { headers: { authorization: 'Bearer ' + token } }));
  every(rates.pageLoads, async () => { await hit('page', 'GET', '/'); await hit('page', 'GET', '/api/info'); if (!staticSkipped) await Promise.all(assets.map(a => hit('page files', 'GET', a))); });

  return {
    // stops, and gives what was asked and answered inside the window
    async stop() {
      const sec = (performance.now() - t0) / 1000; live = false; for (const t of timers) clearTimeout(t); timers.clear(); ac.abort(); await Promise.race([Promise.allSettled([...inflight]), new Promise(r => setTimeout(r, 2000))]);
      const by = {}; let n = 0, up = 0, down = 0, refused = 0, errors = 0, slowest = 0, slowTag = '';
      for (const [tag, s] of stat) { const ms = s.ms.sort((a, b) => a - b); by[tag] = { requests: s.n, perSec: r1(s.n / sec), bytesUp: s.bytesUp, bytesDown: s.bytesDown, meanMs: r1(ms.reduce((a, b) => a + b, 0) / (ms.length || 1)), p95Ms: r1(pct(ms, 0.95)), slowestMs: r1(ms[ms.length - 1] || 0), refused: s.refused, errors: s.errors, codes: s.codes };
        n += s.n; up += s.bytesUp; down += s.bytesDown; refused += s.refused; errors += s.errors; if ((ms[ms.length - 1] || 0) > slowest) { slowest = ms[ms.length - 1]; slowTag = tag; } }
      return { requests: n, requestsPerSec: r1(n / sec), bytesUp: up, bytesDown: down, bytesPerSec: Math.round((up + down) / sec), slowestMs: r1(slowest), slowestIs: slowTag, refused, errors, staticSkipped, byEndpoint: by };
    },
  };
}
