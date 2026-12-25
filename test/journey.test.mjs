// Anonymous play moments: what may be sent (src/net/journey.js), the page's notes (src/client/journey.js), the server's folder (server/journey.mjs, POST /api/journey),
// and the first-minute report (tools/journey-report.mjs).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cleanJourney, cleanMoment, makeBatch, journeyOn, JOURNEY, NAMES } from '../src/net/journey.js';
import { createJourney } from '../src/client/journey.js';
import { createJourneyLog } from '../server/journey.mjs';
import { createGameServer } from '../server/app.mjs';
import { report, format } from '../tools/journey-report.mjs';

const INST = 'abcdefghij12', SID = 'zyxwvutsrq98', tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'journey-')); after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })); return d; };
const good = [{ n: 'start', t: 0, layout: 'desk', ver: '0.58.0', back: false }, { n: 'input', t: 2 }, { n: 'match', t: 5, kind: 'tdm', room: false, humans: 1 }, { n: 'end', t: 99, kind: 'tdm', res: 'won', secs: 94 }];

test('a batch of known moments is kept, and each moment comes back as it was', () => {
  const b = cleanJourney(makeBatch(INST, SID, good)); assert.ok(b); assert.deepEqual(b.ev, good);
  for (const n of NAMES) assert.ok(n in { start: 1, input: 1, move: 1, freeze: 1, frozen: 1, match: 1, end: 1, room: 1, tutstart: 1, tutend: 1, tutskip: 1, hide: 1 });
});

test('a name that is not on the list, a missing or extra field, a wrong type and a number out of range are all refused, and one bad moment refuses the batch', () => {
  const bad = [{ n: 'login', t: 1 }, { n: 'input', t: 1, name: 'x' }, { n: 'input' }, { n: 'start', t: 0, layout: 'desk', ver: '1', back: 'no' }, { n: 'start', t: 0, layout: 'Mozilla/5.0', ver: '1', back: false },
    { n: 'match', t: 1, kind: 'a b', room: false, humans: 1 }, { n: 'match', t: 1, kind: 'tdm', room: false, humans: 0 }, { n: 'end', t: 1, kind: 'tdm', res: 'won', secs: -1 }, { n: 'end', t: 1.5, kind: 'tdm', res: 'won', secs: 1 },
    { n: 'room', t: 1, humans: 'many' }, { n: 'input', t: 99999999 }, null, 'input', [], { n: '__proto__', t: 1 }, { n: 'hasOwnProperty', t: 1 }];
  for (const m of bad) { assert.equal(cleanMoment(m), null, JSON.stringify(m)); assert.equal(cleanJourney(makeBatch(INST, SID, [{ n: 'input', t: 1 }, m])), null); }
  for (const j of [null, {}, { ...makeBatch(INST, SID, good), extra: 1 }, { ...makeBatch(INST, SID, good), v: 2 }, makeBatch('x', SID, good), makeBatch(INST, 'UPPERCASE1234', good), makeBatch(INST, SID, []), makeBatch(INST, SID, Array(JOURNEY.maxBatch + 1).fill({ n: 'input', t: 1 }))]) assert.equal(cleanJourney(j), null);
});

test('a visit with Do Not Track or Global Privacy Control starts off, the player\'s own choice rules after, and a server with no folder is never sent to', () => {
  assert.equal(journeyOn({ server: false, setting: 1 }), false);
  assert.equal(journeyOn({ server: true, setting: 1 }), true); assert.equal(journeyOn({ server: true, setting: 0 }), false);
  assert.equal(journeyOn({ server: true, setting: 1, dnt: true }), false); assert.equal(journeyOn({ server: true, setting: 1, gpc: true }), false);
  assert.equal(journeyOn({ server: true, setting: 1, dnt: true, chosen: true }), true, 'he turned it on himself'); assert.equal(journeyOn({ server: true, setting: 0, chosen: true }), false);
});

function page(over = {}) {
  const sent = [], kv = new Map(), timers = []; let t = 1000, on = true;
  const J = createJourney({ on: () => on, post: (b, final) => sent.push({ b, final }), kv: { get: k => kv.get(k), set: (k, v) => kv.set(k, v) }, now: () => t, rand: () => 0.5, later: f => timers.push(f), day: () => '2026-12-18', layout: 'desk', version: '0.58.0', ...over });
  return { J, sent, kv, timers, tick: s => { t += s * 1000; }, off: () => { on = false; }, flush: () => timers.splice(0).forEach(f => f()), events: () => sent.flatMap(s => s.b.ev) };
}

test('the page notes each first once, the moves only when the body is somewhere else, and a second match after a first that never ended is a left', () => {
  const p = page(); p.J.start(); p.J.input(); p.J.input(); p.tick(3);
  p.J.begin({ kind: 'tdm', room: false, humans: 1 }); p.J.body({ x: 0, y: 0, z: 0 }); p.J.body({ x: 0.2, y: 0, z: 0 }); assert.ok(!p.events().some(e => e.n === 'move'));
  p.tick(2); p.J.body({ x: 0, y: 3, z: 0 }); p.J.body({ x: 0, y: 9, z: 0 }); p.J.freeze(); p.J.freeze(); p.J.frozen(); p.tick(10);
  p.J.begin({ kind: 'ctf', room: true, humans: 3 }); p.J.finish('lost'); p.J.hide(); p.J.hide();
  const e = p.sent.flatMap(s => s.b.ev); assert.deepEqual(e.map(x => x.n), ['start', 'input', 'match', 'move', 'freeze', 'frozen', 'end', 'match', 'end', 'hide']);
  assert.deepEqual(e.find(x => x.res === 'left'), { n: 'end', t: 15, kind: 'tdm', res: 'left', secs: 12 }); assert.equal(e[0].back, false);
  assert.ok(p.sent.at(-1).final, 'the last batch goes by beacon'); for (const s of p.sent) assert.ok(cleanJourney(s.b), 'whatever the page sends passes the server\'s own check');
});

test('the first minute notes its start, and its finish or its skip, once each, and the server takes them', () => {
  const p = page(); p.J.start(); p.J.begin({ kind: 'train' }); p.J.tutorial('finish'); p.J.tutorial('finish'); p.J.begin({ kind: 'tdm' });
  const q = page(); q.J.start(); q.J.begin({ kind: 'train' }); q.J.tutorial('skip'); q.J.tutorial('skip'); p.flush(); q.flush();
  assert.deepEqual(p.events().map(e => e.n), ['start', 'match', 'tutstart', 'tutend', 'end', 'match']); assert.deepEqual(q.events().map(e => e.n), ['start', 'match', 'tutstart', 'tutskip']);
  for (const s of [...p.sent, ...q.sent]) assert.ok(cleanJourney(s.b));
});

test('off means nothing is noted, nothing is sent and no number is made; on, an install that was here on another day says so', () => {
  const p = page(); p.off(); p.J.start(); p.J.input(); p.J.begin({ kind: 'tdm' }); p.J.hide(); p.flush(); assert.equal(p.sent.length, 0); assert.equal(p.kv.size, 0);
  const q = page(); q.kv.set('journey', { inst: INST, last: '2026-12-17' }); q.J.start(); q.J.flush(); assert.equal(q.sent[0].b.inst, INST); assert.equal(q.sent[0].b.ev[0].back, true); assert.equal(q.kv.get('journey').last, '2026-12-18');
  const r = page(); r.J.start(); r.J.input(); r.off(); r.flush(); assert.equal(r.sent.length, 0, 'switched off before the batch went: it does not go');
});

test('a visit sends no more than it may', () => {
  const p = page(); p.J.start(); for (let i = 0; i < 500; i++) { p.J.begin({ kind: 'tdm' }); p.J.finish('won'); } p.J.flush();
  assert.ok(p.events().length <= JOURNEY.maxSession); for (const s of p.sent) assert.ok(s.b.ev.length <= JOURNEY.maxBatch);
});

test('the folder: a line a moment in the day\'s file with the day and the time and nothing of the sender, a day on from the last in a file of its own', () => {
  const dir = tmp(); let now = Date.parse('2026-12-18T10:20:30Z'); const log = createJourneyLog(dir, { now: () => now });
  assert.ok(log.keep(cleanJourney(makeBatch(INST, SID, good)))); now = Date.parse('2026-12-19T00:00:05Z'); assert.ok(log.keep(cleanJourney(makeBatch(INST, SID, [good[1]]))));
  assert.deepEqual(log.files(), ['journey-2026-12-18.jsonl', 'journey-2026-12-19.jsonl']);
  const lines = fs.readFileSync(path.join(dir, 'journey-2026-12-18.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)); assert.equal(lines.length, 4);
  assert.deepEqual(lines[1], { day: '2026-12-18', at: '10:20:30', inst: INST, sid: SID, n: 'input', t: 2 });
});

test('past the cap the oldest days go first, and when today alone is over nothing more is kept', () => {
  const dir = tmp(); fs.writeFileSync(path.join(dir, 'journey-2026-12-01.jsonl'), 'x'.repeat(600 * 1024)); fs.writeFileSync(path.join(dir, 'journey-2026-12-02.jsonl'), 'x'.repeat(600 * 1024));
  fs.writeFileSync(path.join(dir, 'notes.txt'), 'mine'); const log = createJourneyLog(dir, { maxMb: 1, now: () => Date.parse('2026-12-18T10:00:00Z') });
  assert.ok(log.keep(cleanJourney(makeBatch(INST, SID, good)))); assert.deepEqual(log.files(), ['journey-2026-12-02.jsonl', 'journey-2026-12-18.jsonl'], 'the oldest went, one file was enough'); assert.ok(fs.existsSync(path.join(dir, 'notes.txt')), 'a file that is not its own is left');
  let kept = 0; while (log.keep(cleanJourney(makeBatch(INST, SID, Array(24).fill({ n: 'input', t: 1 })))) && kept < 100000) kept++;
  assert.ok(kept < 100000 && log.size() <= 1048576, 'full: refused, and the folder is not over'); assert.ok(log.files().includes('journey-2026-12-18.jsonl'), 'today is never deleted by its own growth');
});

async function host(opts = {}) {
  const dir = opts.journey ?? tmp(), app = createGameServer({ multiplayer: false, journey: dir, ...opts }), { port } = await app.listen(0, '127.0.0.1'); after(() => app.close());
  const url = `http://127.0.0.1:${port}/api/journey`, post = (b, type = 'application/json') => fetch(url, { method: 'POST', headers: { 'content-type': type }, body: typeof b === 'string' ? b : JSON.stringify(b) });
  return { dir, url, post, info: async () => (await fetch(`http://127.0.0.1:${port}/api/info`)).json() };
}
const lines = dir => fs.readdirSync(dir).filter(f => f.startsWith('journey-')).flatMap(f => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)));

test('the server keeps a batch as lines, says so in /api/info, and writes no address and no browser name', async () => {
  const h = await host(); assert.equal((await h.info()).journey, true);
  const r = await fetch(h.url, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'SecretBrowser/9.9', 'x-forwarded-for': '203.0.113.77' }, body: JSON.stringify(makeBatch(INST, SID, good)) });
  assert.equal(r.status, 204); const l = lines(h.dir); assert.equal(l.length, 4); assert.ok(l.every(x => /^\d{4}-\d{2}-\d{2}$/.test(x.day) && /^\d\d:\d\d:\d\d$/.test(x.at)));
  const all = fs.readdirSync(h.dir).map(f => fs.readFileSync(path.join(h.dir, f), 'utf8')).join(''); assert.ok(!/203\.0\.113|127\.0\.0\.1|SecretBrowser|::1|"ip"/.test(all), 'nothing of the sender');
});

test('the server refuses what is not a batch, what is not JSON, and what is too big, and writes nothing for them', async () => {
  const h = await host();
  assert.equal((await h.post('{"v":1,')).status, 400); assert.equal((await h.post({ v: 1, inst: INST, sid: SID, ev: [{ n: 'x', t: 1 }] })).status, 400);
  assert.equal((await h.post({ ...makeBatch(INST, SID, good), note: 'hi' })).status, 400); assert.equal((await h.post(makeBatch(INST, SID, good), 'text/plain')).status, 415);
  assert.equal((await h.post(JSON.stringify({ ...makeBatch(INST, SID, good), pad: 'x'.repeat(JOURNEY.maxBody) }))).status, 413);
  assert.equal((await fetch(h.url)).status, 405); assert.equal(lines(h.dir).length, 0);
});

test('an address that sends more than its window is answered 429', async () => {
  const h = await host({ journeyHitsMax: 3 });
  for (let i = 0; i < 3; i++) assert.equal((await h.post(makeBatch(INST, SID, [{ n: 'input', t: i }]))).status, 204);
  assert.equal((await h.post(makeBatch(INST, SID, [{ n: 'input', t: 9 }]))).status, 429); assert.equal(lines(h.dir).length, 3);
});

test('with no folder named the server has no route, says journey false, and writes nothing', async () => {
  const app = createGameServer({ multiplayer: false }), { port } = await app.listen(0, '127.0.0.1'); after(() => app.close());
  assert.equal((await (await fetch(`http://127.0.0.1:${port}/api/info`)).json()).journey, false);
  const r = await fetch(`http://127.0.0.1:${port}/api/journey`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(makeBatch(INST, SID, good)) }); assert.notEqual(r.status, 204);
});

test('the report counts visits, the first minute\'s steps, desk and phone, and installs seen on more than one day', () => {
  const dir = tmp(), w = (day, rows) => fs.appendFileSync(path.join(dir, `journey-${day}.jsonl`), rows.map(r => JSON.stringify({ day, at: '10:00:00', ...r }) + '\n').join(''));
  const v = (inst, sid, layout, ev) => [{ inst, sid, n: 'start', t: 0, layout, ver: '1', back: false }, ...ev.map(e => ({ inst, sid, ...e }))];
  w('2026-12-16', [...v('aaaaaaaaaaaa', 's00000000001', 'desk', [{ n: 'input', t: 1 }, { n: 'match', t: 10 }, { n: 'move', t: 12 }, { n: 'freeze', t: 60 }, { n: 'match', t: 200 }]), ...v('bbbbbbbbbbbb', 's00000000002', 'phone', [])]);
  w('2026-12-17', [...v('aaaaaaaaaaaa', 's00000000003', 'desk', [{ n: 'input', t: 1 }, { n: 'match', t: 5 }, { n: 'freeze', t: 120 }]), ...v('cccccccccccc', 's00000000004', 'desk', [{ n: 'input', t: 1 }])]);
  w('2026-12-18', [...v('aaaaaaaaaaaa', 's00000000005', 'phone', [{ n: 'input', t: 1 }])]);
  const r = report(dir); assert.deepEqual(r.days.map(d => [d.day, d.sessions]), [['2026-12-16', 2], ['2026-12-17', 2], ['2026-12-18', 1]]);
  assert.deepEqual(r.days[0], { day: '2026-12-16', sessions: 2, input: 50, move: 50, freeze90: 50, second: 50, desk: 1, phone: 1 });
  assert.deepEqual(r.total, { sessions: 5, input: 80, move: 20, freeze90: 20, second: 20, desk: 3, phone: 2, installs: 3, installs2: 1, installs3: 1 });
  assert.equal(report(dir, { days: 1 }).total.sessions, 1); assert.match(format(r), /installs: 3, seen on 2\+ days: 1, on 3\+ days: 1/);
});
