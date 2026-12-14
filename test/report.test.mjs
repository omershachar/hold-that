import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createWorld } from '../src/sim/index.js';
import { makeReport, cleanReport, battleMeta, briefOf, reportId } from '../src/net/report.js';
import { createGameServer } from '../server/app.mjs';

const SHOT = 'data:image/jpeg;base64,' + Buffer.from('not really a jpeg').toString('base64'), VOICE = 'data:audio/webm;base64,' + Buffer.from('not really opus').toString('base64');

test('a report carries the battle the player was in: mode, map and both sides counted from their side', () => {
  const w = createWorld({ battle: 'tdm', map: 'steel', team: [3, 5], seats: [0], seed: 11 });
  const m = battleMeta(w, 0); assert.equal(m.battle, 'tdm'); assert.equal(m.map, 'steel'); assert.equal(m.ours, 3); assert.equal(m.theirs, 5); assert.equal(m.seed, 11);
  assert.deepEqual([battleMeta(w, 1).ours, battleMeta(w, 1).theirs], [5, 3]);
});

test('the server keeps only what a report may hold: no markup in a data URL, no empty report, long words cut', () => {
  assert.equal(cleanReport({ v: 1, text: '' }), null, 'nothing said');
  assert.equal(cleanReport({ v: 2, text: 'hi' }), null, 'another version');
  const r = cleanReport({ v: 1, kind: 'rm -rf', text: 'x'.repeat(5000), name: 'a\nb', shot: 'data:text/html;base64,PHNjcmlwdD4=', voice: VOICE, meta: { ours: '4', theirs: 'lots' } });
  assert.equal(r.kind, 'other'); assert.equal(r.text.length, 1000); assert.equal(r.name, 'a b'); assert.equal(r.shot, null); assert.equal(r.voice, VOICE); assert.equal(r.meta.ours, 4); assert.equal(r.meta.theirs, 0);
});

test('a brief names a feature branch, the seed to reproduce with, and credits the player as co-author', () => {
  const w = createWorld({ battle: 'ctf', map: 'sphere', team: 4, seed: 3 });
  const r = cleanReport(makeReport({ kind: 'idea', text: 'Grapple hook on walls', name: 'Dana', contact: 'dana-gh', world: w, ctx: { version: '0.30.0', branch: 'main' } }));
  const id = reportId(new Date('2026-12-14T10:00:00Z'), () => 0), b = briefOf(id, r);
  assert.equal(id, '20261214-aaaa'); assert.match(b, /feature\/20261214-aaaa-grapple-hook-on-walls/); assert.match(b, /Co-Authored-By: Dana <dana-gh>/); assert.match(b, /ctf on sphere, 4 against 4/); assert.match(b, /seed 3/);
});

test('POST /api/report files a report in the inbox, and the agent\'s question comes back to the player under its id', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inbox-')), app = createGameServer({ multiplayer: false, inbox: dir }), { port } = await app.listen(0, '127.0.0.1');
  after(() => { app.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const url = `http://127.0.0.1:${port}`, info = await (await fetch(`${url}/api/info`)).json(); assert.equal(info.inbox, true);
  const body = makeReport({ kind: 'bug', text: 'my rope went through the wall', name: 'Noa', shot: SHOT, voice: VOICE, world: createWorld({ battle: 'tdm', map: 'steel', team: 2 }), ctx: { version: '0.30.0' } });
  const res = await fetch(`${url}/api/report`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); assert.equal(res.status, 201);
  const { id } = await res.json(), files = fs.readdirSync(path.join(dir, id)).sort();
  assert.deepEqual(files, ['brief.md', 'report.json', 'shot.jpg', 'status.json', 'voice.webm']);
  assert.equal(fs.readFileSync(path.join(dir, id, 'shot.jpg'), 'utf8'), 'not really a jpeg');
  execFileSync(process.execPath, ['tools/inbox.mjs', 'ask', id, 'Which wall, the cube or the hull?'], { env: { ...process.env, INBOX_DIR: dir } });
  const back = await (await fetch(`${url}/api/report/${id}`)).json(); assert.equal(back.status, 'asked'); assert.equal(back.questions[0].q, 'Which wall, the cube or the hull?');
  assert.equal((await fetch(`${url}/api/report`, { method: 'POST', body: '{"v":1}' })).status, 400);
});

test('words in Hebrew arrive whole when the body comes in pieces that cut a letter in two', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inbox-')), app = createGameServer({ multiplayer: false, inbox: dir }), { port } = await app.listen(0, '127.0.0.1');
  after(() => { app.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const text = 'החבל עבר דרך הקיר', body = Buffer.from(JSON.stringify(makeReport({ text }))), cut = body.indexOf(Buffer.from('ח')) + 1;
  const id = await new Promise((ok, no) => { const r = http.request({ port, host: '127.0.0.1', path: '/api/report', method: 'POST' }, res => { let s = ''; res.on('data', c => s += c); res.on('end', () => ok(JSON.parse(s).id)); }); r.on('error', no); r.write(body.subarray(0, cut)); setTimeout(() => r.end(body.subarray(cut)), 60); });
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, id, 'report.json'), 'utf8')).text, text);
});

test('a server with no inbox offers no report', async () => {
  const app = createGameServer({ multiplayer: false }), { port } = await app.listen(0, '127.0.0.1'); after(() => app.close());
  assert.equal((await (await fetch(`http://127.0.0.1:${port}/api/info`)).json()).inbox, false);
  assert.notEqual((await fetch(`http://127.0.0.1:${port}/api/report`, { method: 'POST', body: '{}' })).status, 201);
});
