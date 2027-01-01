// The test room (mise run try): every moment stages what it promises, what is played in it replays, and the report names what a slow frame was spent on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { tryRoutes, say, whoIs } from '../tools/try.mjs';
import { playScene, replayScene, sceneOpsFit, sceneFeeder, step, setCommand, emptyCommand, stateHash, sanitizeSbx, drainEvents, isActive, SPIN } from '../src/sim/index.js';
import { CASES, caseById, NEW, dayOf, byDay, stampOf, untried, firstSeen } from '../beside/testroom/cases.js';
import { makeFrameLog, frameReport, causeOf, sayFrames, makeRec, logCommand, logHash, recording, savedLine, keyLine, placesFrom, KEEP } from '../beside/testroom/trylog.js'; import { startsAtOnce } from '../src/client/view.js';

// play a case on from where the owner takes over, with a command a tick; each(w, events) after every step
function play(c, ticks, cmd = () => emptyCommand(), each = () => { }) {
  const w = playScene(c.scene), feed = sceneFeeder(c.scene), rec = makeRec(); drainEvents(w);
  for (let i = 0; i < ticks; i++) { const p = w.pilots[0], held = p.consumed ? p.cmd : null; feed(w); setCommand(w, 0, cmd(w, i)); if (!p.consumed) logCommand(rec, w.tick, 0, p.cmd, held); step(w); logHash(rec, w, stateHash); each(w, drainEvents(w)); }
  return { w, rec };
}

test('every case opens with its own name, a line that says what to see, and you alive in a battle that goes on', () => {
  assert.equal(new Set(CASES.map(c => c.id)).size, CASES.length);
  for (const c of CASES) { assert.ok(c.title && c.look.length > 10 && c.look.length < 130, c.id); assert.ok(sceneOpsFit(c.scene), c.id);
    for (const l of Object.values(c.scene.ops)) assert.equal(sanitizeSbx(l).length, l.length, `${c.id}: an op the rules drop`);
    const w = playScene(c.scene); assert.ok(isActive(w.pilots[0].soldier), `${c.id}: you are out`); assert.ok(!w.result, c.id); }
  assert.equal(playScene(caseById('army').scene).soldiers.length, 80); assert.equal(caseById('nothing'), null);
});

test('a moment waits for the first press, unless the pointer is taken or he goes on from another with no pointer to take', () => {
  assert.equal(startsAtOnce({}), false); assert.equal(startsAtOnce({ locked: true }), true); assert.equal(startsAtOnce({ going: true }), false); assert.equal(startsAtOnce({ free: true }), false); assert.equal(startsAtOnce({ going: true, free: true }), true);
});

test('what was played replays to the same hashes from the case and the commands alone', () => {
  for (const id of ['mg', 'arms', 'sword', 'team']) { const c = caseById(id), { w, rec } = play(c, 700, (w, i) => ({ ...emptyCommand(), fire: i % 40 === 0, slash: i % 50 === 0, aim: [Math.sin(i / 90), 0, -Math.cos(i / 90)], push: i === 30 ? { dir: [0, 0, -1], power: 0.4 } : null }));
    const r = replayScene(JSON.parse(JSON.stringify(recording(c.scene, rec, w, stateHash)))); assert.ok(r.ok, `${id} diverged at ${r.diverged}`); assert.equal(r.w.tick, w.tick); }
});

test('a rope let go, or changed for the other hand\'s, on the very tick the scene does something of its own replays as it was played', () => {
  for (const [id, at] of [['spin', 420], ['sword', 300]]) { const c = caseById(id), op = Object.keys(c.scene.ops).map(Number).find(t => t >= at), t0 = playScene(c.scene).tick;
    for (const next of [0, 2]) { const { w, rec } = play(c, op - t0 + 200, (w, i) => ({ ...emptyCommand(), line: t0 + i < op - 40 ? 0 : t0 + i < op ? 1 : next })), r = replayScene(JSON.parse(JSON.stringify(recording(c.scene, rec, w, stateHash)))); assert.ok(op > t0 + 40); assert.ok(r.ok, `${id}, ${next}: left at ${r.diverged}`); assert.ok(!rec.log.some(e => e.c.sbx)); } }
});

const FOES = [4, 5, 6, 7];
test('in the white room nobody does a thing by himself, and every round puts the men back whole', () => {
  for (const id of ['mg', 'arms', 'spin']) { const c = caseById(id), ids = FOES.slice(0, id === 'spin' ? 4 : 3); let back = 0; const at = playScene(c.scene).soldiers.filter(s => ids.includes(s.id)).map(s => s.pos.clone());
    const secs = Number(Object.keys(c.scene.ops)[1]) - 60; play(c, secs + 5, undefined, (w, ev) => { assert.ok(!ev.some(e => e.type === 'shot' || e.type === 'slash'), id); if (w.tick === 60 + secs + 1) back = w.soldiers.filter(s => ids.includes(s.id) && !s.full && Object.values(s.fr).every(f => !f) && s.pos.distanceTo(at[ids.indexOf(s.id)]) < 0.3).length; }); assert.equal(back, ids.length, id); }
});
test('a burst of the machine gun throws a floating man off faster than 10 m/s, and the one holding the floor with it, once he is frozen', () => {
  const c = caseById('mg'), aimAt = (w, id) => { const g = w.guns[0], d = w.soldiers[id].pos.clone().sub(g.muzzle).normalize(); return d.toArray(); };
  for (const [id, least] of [[4, 10], [6, 7]]) { let fast = 0; const { w } = play(c, 60, (w, i) => ({ ...emptyCommand(), aim: aimAt(w, id), fire: i > 5 && i < 45 }), (w, ev) => { fast = Math.max(fast, w.soldiers[id].vel.length()); if (w.tick === 63 && id === 6) assert.ok(w.soldiers[6].grab && w.soldiers[6].contact, 'he holds the floor'); });
    assert.equal(w.pilots[0].soldier.mount, 0, 'you are on the gun'); assert.ok(fast > least, `${id}: ${fast} m/s`); }
});

test('the spinning men spin at the start, are steady within four seconds, and are thrown round again', () => {
  const c = caseById('spin'), turning = w => w.soldiers.filter(s => FOES.includes(s.id) && s.spin.length() > 1).length; assert.equal(turning(playScene(c.scene)), 4); assert.ok(6 <= SPIN.max);
  let calm = 0, again = 0; play(c, 400, undefined, w => { if (w.tick === 60 + 240) calm = turning(w); if (w.tick === 60 + 362) again = turning(w); }); assert.equal(calm, 0); assert.equal(again, 4);
});

test('the man with the sword comes within your reach every time, so a cut made as he arrives lands', () => {
  let best = 0, at = 0; for (let when = 70; when < 120; when += 4) { let hits = 0; play(caseById('sword'), 60 * 12 + 30, (w, i) => ({ ...emptyCommand(), slash: i % 240 === when }), (w, ev) => { for (const e of ev) if ((e.type === 'cut' || e.type === 'glance') && e.by === 0) hits++; }); if (hits > best) { best = hits; at = when; } } assert.ok(best >= 2, `${best} of 3 landed, cutting at ${at}`);
});

test('a second verdict in the same moment holds the battle from its start, the first one\'s is not touched by what is played after it, and both replay to their hashes', () => {
  const c = caseById('play-ground'), w = playScene(c.scene), feed = sceneFeeder(c.scene), rec = makeRec(), kept = []; drainEvents(w);
  for (let i = 0; i < 700; i++) { const p = w.pilots[0], held = p.consumed ? p.cmd : null; feed(w); setCommand(w, 0, { ...emptyCommand(), move: [0, i % 200 < 120 ? 1 : 0], jump: i % 90 === 40 }); if (!p.consumed) logCommand(rec, w.tick, 0, p.cmd, held); step(w); logHash(rec, w, stateHash); drainEvents(w);
    if (i === 250 || i === 699) kept.push({ rec: recording(c.scene, rec, w, stateHash), log: rec.log.length }); }
  const [a, b] = kept; assert.ok(b.rec.ticks === a.rec.ticks + 449 && b.log > a.log); assert.equal(a.rec.log.length, a.log); assert.deepEqual(b.rec.log.slice(0, a.log), a.rec.log);
  for (const k of kept) { const r = replayScene(JSON.parse(JSON.stringify(k.rec))); assert.ok(r.ok, `left at ${r.diverged}`); }
});
test('the line after a verdict says it was saved or that it was not, and the keys are named by what they do', () => {
  assert.equal(savedLine('good', true), 'Good, saved.'); assert.equal(savedLine('bad', true), 'Bad, saved.'); assert.match(savedLine('bad', false), /^Bad, not saved\./);
  assert.deepEqual(keyLine({ good: 'F8', bad: 'F9', remote: 'F6' }), [['F8', 'good'], ['F9', 'bad'], ['F6', 'other places']]);
});
test('the watch offers every other place once, from the one after this, and the one an agent asks for first', () => {
  const l = ['a', 'b', 'c', 'd']; assert.deepEqual(placesFrom(l, 'b'), ['c', 'd', 'a']); assert.deepEqual(placesFrom(l, 'd'), ['a', 'b', 'c']); assert.deepEqual(placesFrom(l), l); assert.deepEqual(placesFrom(l, 'b', 'a'), ['a', 'c', 'd']); assert.deepEqual(placesFrom(l, 'b', 'b'), ['c', 'd', 'a']);
});

// frames made by hand: gap and script ms
const frames = (n, f) => Array.from({ length: n }, (_, i) => ({ gap: 16.7, js: 5, ticks: 1, rules: 1, suits: 1, hud: 1, effects: 1, draw: 1, ...f(i) }));
test('the frame log keeps the last minute, gives each part its own time, and a frame the length it lasted on screen', () => {
  let t = 0; const L = makeFrameLog(() => t); for (let i = 0; i < KEEP + 5; i++) { L.begin(20); t += 3; L.mark('rules'); t += 2; L.mark('draw'); L.tick(); L.end(); }
  assert.equal(L.list.length, KEEP); const f = L.list[10]; assert.deepEqual([f.gap, f.js, f.rules, f.draw, f.hud, f.ticks], [20, 5, 3, 2, 0, 1]); L.clear(); assert.equal(L.list.length, 0);
});
test('a report says how fast it ran, how many frames came late and what they were spent on', () => {
  const r = frameReport(frames(100, i => i % 4 ? {} : { gap: 50, js: 40, suits: 35 })); assert.equal(r.late, 25); assert.deepEqual(r.why, { suits: 25 }); assert.ok(r.fps > 39 && r.fps < 41); assert.equal(r.ms.worst, 50);
  assert.equal(frameReport(frames(5, () => ({}))), null); assert.equal(frameReport(frames(100, () => ({}))).late, 0);
  assert.equal(causeOf({ gap: 50, js: 6, rules: 5, suits: 0, hud: 0, effects: 0, draw: 1 }, 45), 'graphics chip'); assert.match(causeOf({ gap: 50, js: 6, rules: 5 }, 0), /outside the game/);
});
test('a browser that draws without the graphics chip is told so, whatever its frame rate', () => {
  assert.match(sayFrames(null, 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))'), /hardware acceleration/); assert.match(sayFrames({ fps: 59.6, late: 0.4 }, 'Intel UHD'), /^60 frames a second. Smooth/);
});

test('the test room\'s server takes a verdict from its own page only, names the file itself, and remembers which moments of this build are checked', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tryroom-')), dist = path.join(dir, 'dist'); fs.mkdirSync(dist); fs.writeFileSync(path.join(dist, 'build.json'), '{"id":"b1","note":"look"}');
  const out = path.join(dir, 'out'), handle = tryRoutes({ dir: out, dist, cases: ['army'], names: ['my.box'] }), srv = http.createServer((q, r) => { if (!handle(q, r)) { r.writeHead(404); r.end(); } }); await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const send = (headers, body, url = '/try/report', method = 'POST') => new Promise((ok, no) => { const q = http.request({ port: srv.address().port, host: '127.0.0.1', path: url, method, headers: { 'content-type': 'application/json', ...headers } }, r => { let t = ''; r.on('data', d => t += d); r.on('end', () => ok({ code: r.statusCode, body: t ? JSON.parse(t) : null })); }); q.on('error', no); q.end(body); });
  const good = JSON.stringify({ verdict: 'bad', case: 'army', build: 'b1', n: '../../x', at: 5, wrong: ['Laggy'], words: 'slow', picture: 'data:image/jpeg;base64,AAAA' });
  try {
    assert.equal((await send({ origin: 'http://evil.example' }, good)).code, 403); assert.equal((await send({ host: 'evil.example' }, good)).code, 403); assert.equal((await send({ 'content-type': 'text/plain' }, good)).code, 404);
    assert.equal((await send({}, JSON.stringify({ verdict: 'bad', case: '../x' }))).code, 400); assert.equal((await send({}, '{')).code, 400); assert.ok(!fs.existsSync(out));
    const r = await send({ host: 'my.box:5175', origin: 'http://my.box:5175' }, good); assert.equal(r.code, 200); assert.deepEqual(r.body.verdicts, { army: 'bad' }); assert.equal(r.body.n, 1); assert.deepEqual(fs.readdirSync(out).sort(), ['1.jpg', '1.json']);
    const kept = JSON.parse(fs.readFileSync(path.join(out, '1.json'), 'utf8')); assert.equal(kept.n, 1); assert.equal(typeof kept.at, 'string'); assert.ok(!kept.picture); assert.match(say(kept), /^#1 BAD army · Laggy · "slow"/);
    const note = await send({}, JSON.stringify({ verdict: 'note', case: 'army', build: 'b1', words: 'the arm', tick: 90, note: { tick: 90, hit: 120, by: 1, id: 0 } })); assert.equal(note.code, 200); assert.deepEqual(note.body.verdicts, { army: 'bad' }, 'a note on a replay is no verdict'); assert.match(say(JSON.parse(fs.readFileSync(path.join(out, '2.json'), 'utf8'))), /#2 NOTE army · "the arm"[\s\S]*-0\.50 s from the hit \(tick 90\): suit 1 on suit 0/);
    assert.equal((await send({}, '{"n":1,"wrong":["Laggy","Too hard"]}', '/try/why')).code, 200); assert.equal((await send({}, '{"n":1,"words":"near the wall"}', '/try/why')).code, 200); for (const n of [2, 9, '"../1"']) assert.equal((await send({}, `{"n":${n},"words":"x"}`, '/try/why')).code, 400);
    { const r = JSON.parse(fs.readFileSync(path.join(out, '1.json'), 'utf8')); assert.deepEqual([r.wrong, r.words, r.verdict], [['Laggy', 'Too hard'], 'slow near the wall', 'bad']); }
    assert.equal((await send({}, '{"id":"nothing"}', '/try/open')).code, 400); await send({}, '{"id":"army"}', '/try/open'); assert.deepEqual((await send({}, '', '/try/state', 'GET')).body.order, { n: 1, id: 'army' });
  } finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }
});
test('the test room starts from the live game\'s settings, and from what it last said when it does not answer', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'try-live-')), card = { holdThat: 'settings', settings: { fov: 68 }, keys: {} }; let up = true;
  const live = http.createServer((q, r) => { if (!up || q.url !== '/api/setup') { r.writeHead(500); r.end(); return; } r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ setup: card, host: true })); }); await new Promise(ok => live.listen(0, '127.0.0.1', ok));
  const at = l => tryRoutes({ dir, dist: dir, cases: [], live: l }), srv = http.createServer((q, r) => { if (!handle(q, r)) { r.writeHead(404); r.end(); } }); let handle = at(`http://127.0.0.1:${live.address().port}`); await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${srv.address().port}/api/setup`, ask = async o => { const r = await fetch(url, o); return r.ok ? r.json() : r.status; };
  assert.deepEqual(await ask(), { setup: card, host: false }); up = false; assert.deepEqual(await ask(), { setup: card, host: false }); assert.equal(await ask({ method: 'PUT' }), 404, 'nothing is set through it'); handle = at(''); assert.equal(await ask(), 404, 'with no live game named it is left to the server behind');
  srv.close(); live.close(); srv.closeAllConnections(); live.closeAllConnections(); fs.rmSync(dir, { recursive: true, force: true });
});

test('the list stands by days, the newest first, and every moment and every new thing is in it once', () => {
  for (const c of [...CASES, ...NEW]) assert.match(dayOf(c), /^\d{4}-\d\d-\d\d$/, c.id);
  const L = byDay(), days = L.map(d => d.day); assert.deepEqual(days, [...days].sort().reverse()); assert.equal(new Set(days).size, days.length);
  assert.equal(L.reduce((n, d) => n + d.items.length, 0), CASES.length + NEW.length); assert.ok(L.some(d => d.items.some(c => c.id === 'talk')));
  for (const d of L) { const t = d.items.map(c => c.time || ''); assert.deepEqual(t, [...t].sort().reverse(), d.day + ': the newest of a day stands first'); }
  for (const c of [...CASES, ...NEW]) assert.ok(fs.existsSync(new URL(`../beside/testroom/pics/${c.id}.webp`, import.meta.url)), `${c.id} has no picture: node tools/try-pics.cjs <url> --only ${c.id}`);
});

test('an item is untried until its stamp is seen, a changed hour makes it untried again, and firstSeen leaves only the newest day untried', () => {
  const sample = [
    { id: 'old', day: '2026-12-29' },
    { id: 'early', day: '2026-12-31', time: '01:15' },
    { id: 'late', day: '2026-12-31', time: '09:30' },
    { id: 'notime', day: '2026-12-31' },
  ];
  assert.equal(stampOf(sample[0]), '2026-12-29');
  assert.equal(stampOf(sample[2]), '2026-12-31 09:30');
  assert.deepEqual(untried({}, sample, []).map(c => c.id), ['late', 'early', 'notime', 'old'], 'newest day and hour first');
  const seen = { late: stampOf(sample[2]), old: stampOf(sample[0]) };
  assert.deepEqual(untried(seen, sample, []).map(c => c.id), ['early', 'notime']);
  const updated = sample.map(c => c.id === 'late' ? { ...c, time: '10:00' } : c);
  assert.deepEqual(untried(seen, updated, []).map(c => c.id), ['late', 'early', 'notime'], 'a new hour makes it untried again');
  const first = firstSeen(sample, []);
  assert.deepEqual(first, { old: '2026-12-29' });
  assert.deepEqual(untried(first, sample, []).map(c => c.id), ['late', 'early', 'notime']);
  const live = byDay();
  assert.deepEqual(untried(firstSeen()).map(c => c.id), live[0].items.map(c => c.id), 'on real CASES and NEW, firstSeen leaves only the newest day untried');
});

test('two play in one test room: a verdict carries the name Tailscale gives, each sees his own marks, and a page cannot name itself from another machine', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'try-who-')), dist = fs.mkdtempSync(path.join(os.tmpdir(), 'try-dist-')); fs.writeFileSync(path.join(dist, 'build.json'), JSON.stringify({ id: 'b1', note: '' }));
  const from = (ip, login) => ({ socket: { remoteAddress: ip, localAddress: '100.1.1.1' }, headers: login ? { 'tailscale-user-login': login } : {} });
  assert.equal(whoIs(from('127.0.0.1', 'ann@example.com')), 'ann'); assert.equal(whoIs(from('127.0.0.1')), null);
  assert.equal(whoIs(from('100.9.9.1', 'ann@example.com'), () => 'bob@example.com'), 'bob', 'from another machine the header is not believed'); assert.equal(whoIs(from('100.9.9.2'), () => { throw new Error('nobody'); }), null);
  const routes = tryRoutes({ dir, dist, cases: [CASES[0].id] }), srv = http.createServer((q, s) => { if (!routes(q, s)) s.end(); }); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const at = `http://127.0.0.1:${srv.address().port}`, as = l => ({ 'tailscale-user-login': l + '@example.com' });
  try { const p = await fetch(at + '/try/report', { method: 'POST', headers: { 'content-type': 'application/json', origin: at, ...as('ann') }, body: JSON.stringify({ case: CASES[0].id, verdict: 'good', build: 'b1', by: 'bob' }) }); assert.equal(p.status, 200);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, '1.json'), 'utf8')).by, 'ann');
    const marks = async l => (await (await fetch(at + '/try/state', { headers: as(l) })).json()).verdicts; assert.deepEqual(await marks('ann'), { [CASES[0].id]: 'good' }); assert.deepEqual(await marks('bob'), {});
  } finally { srv.close(); for (const d of [dir, dist]) fs.rmSync(d, { recursive: true, force: true }); }
});
