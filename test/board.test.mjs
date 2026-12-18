import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { applyChange, cleanChange, emptyBoard, openPlace, layOut, AREAS, BOARD, CLOTH } from '../src/net/board.js';
import { createGameServer } from '../server/app.mjs';

const at = '2026-12-17T20:00:00.000Z', add = (b, text, area = 'todo', id = 'n' + String(b.v).padStart(4, '0')) => { const r = applyChange(b, cleanChange({ op: 'add', text, area, by: 'Noa' }), { id, at }); return r.ok ? b.notes.find(n => n.id === r.id) : r; };
async function host(opts = {}) { const dir = opts.dir || fs.mkdtempSync(path.join(os.tmpdir(), 'board-')), app = createGameServer({ multiplayer: false, board: dir, ...opts }), { port } = await app.listen(0, '127.0.0.1'), url = `http://127.0.0.1:${port}/api/board`;
  return { dir, app, url, info: `http://127.0.0.1:${port}/api/info`, get: async (q = '') => { const r = await fetch(url + q); return { code: r.status, ...(r.status === 200 ? await r.json() : {}) }; }, post: async (b, type = 'application/json') => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': type }, body: typeof b === 'string' ? b : JSON.stringify(b) }); return { code: r.status, ...await r.json().catch(() => ({})) }; } }; }

test('a note is cut to what the board holds: one line, no hidden characters, a place inside its area', () => {
  const c = cleanChange({ op: 'add', text: `a\nb\u202e\u0000 c${'x'.repeat(500)}`, area: 'todo', x: 7, y: -3, by: 'n'.repeat(99), id: '../../x', at: 'now' });
  assert.equal(c.text.length, BOARD.text); assert.ok(c.text.startsWith('a b c')); assert.deepEqual([c.x, c.y], [1, 0]); assert.equal(c.by.length, BOARD.name); assert.ok(!('id' in c) && !('at' in c));
  for (const bad of [null, 'x', {}, { op: 'add', text: ' ', area: 'todo' }, { op: 'add', text: 'x', area: 'bin' }, { op: 'move', id: '../a', area: 'done' }, { op: 'edit', id: 'abcd', text: 'x' }, { op: 'wipe', id: 'abcd' }]) assert.equal(cleanChange(bad), null, JSON.stringify(bad));
});

test('a note moves, is written over only by who has read it, and one put away comes back as it was', () => {
  const b = emptyBoard(), n = add(b, 'a new menu'), go = c => applyChange(b, cleanChange(c), { id: 'zzzz', at });
  assert.ok(go({ op: 'move', id: n.id, area: 'doing', x: 0.5, y: 0.25 }).ok); assert.deepEqual([n.area, n.x, n.y, n.r], ['doing', 0.5, 0.25, 2]);
  assert.equal(go({ op: 'edit', id: n.id, text: 'late', r: 1 }).why, 'changed'); assert.equal(n.text, 'a new menu'); assert.ok(go({ op: 'edit', id: n.id, text: 'a calmer menu', r: 2 }).ok);
  assert.ok(go({ op: 'away', id: n.id }).ok); assert.equal(b.notes.length, 0); assert.equal(go({ op: 'move', id: n.id, area: 'done' }).why, 'gone'); assert.ok(go({ op: 'back', id: n.id }).ok); assert.equal(b.notes[0].text, 'a calmer menu'); assert.equal(b.notes[0].area, 'doing');
});

test('notes added with no place named do not lie on each other while there is room', () => {
  const b = emptyBoard(); for (let i = 0; i < 12; i++) add(b, 'n' + i); const spots = new Set(b.notes.map(n => `${n.x} ${n.y}`)); assert.equal(spots.size, 12); assert.equal(openPlace(b.notes, 'done').join(), '0,0'); assert.deepEqual(AREAS, ['draft', 'todo', 'doing', 'done']);
});

test('the board takes no more than it holds', () => { const b = emptyBoard(); for (let i = 0; i < BOARD.notes; i++) add(b, 'n' + i); assert.equal(add(b, 'one more').why, 'full'); assert.equal(b.notes.length, BOARD.notes); });

test('what one player writes the next one reads, and it is there after the server has started again', async () => {
  const h = await host(); assert.equal((await (await fetch(h.info)).json()).board, true); const a = await h.post({ op: 'add', text: '<b>menu</b>', area: 'todo', by: 'Noa' }); assert.equal(a.code, 200);
  const seen = await h.get(); assert.equal(seen.notes[0].text, '<b>menu</b>'); assert.equal((await h.get('?v=' + seen.v)).code, 204, 'nothing new'); assert.ok(!('away' in seen), 'what was put away is not handed out');
  // twenty at once: each is kept, none writes over another
  const many = await Promise.all(Array.from({ length: 20 }, (_, i) => h.post({ op: 'add', text: 'n' + i, area: 'doing' }))); assert.ok(many.every(r => r.code === 200)); await h.app.close();
  const again = await host({ dir: h.dir }); after(() => { again.app.close(); fs.rmSync(h.dir, { recursive: true, force: true }); }); assert.equal((await again.get()).notes.length, 21); assert.equal(fs.readFileSync(path.join(h.dir, 'history.jsonl'), 'utf8').trim().split('\n').length, 21);
});

test('the board refuses what is not a change, what another page could send, and a flood', async () => {
  const h = await host({ changesMax: 4 }); after(() => { h.app.close(); fs.rmSync(h.dir, { recursive: true, force: true }); });
  assert.equal((await h.post('{"op":"add","text":"x","area":"todo"}', 'text/plain')).code, 415); const r = await fetch(h.url); assert.equal(r.headers.get('access-control-allow-origin'), null); assert.equal((await fetch(h.url, { method: 'DELETE' })).status, 405);
  assert.equal((await h.post('not json')).code, 400); assert.equal((await h.post({ op: 'away', id: 'abcdef' })).code, 404); assert.equal((await h.post({ op: 'add', text: 'x', area: 'todo', junk: 'y'.repeat(9000) }).catch(() => ({ code: 413 }))).code, 413);
  assert.equal((await h.post({ op: 'add', text: 'x', area: 'todo' })).code, 200); assert.equal((await h.post({ op: 'add', text: 'x', area: 'todo' })).code, 429);
});

test('a board file that cannot be read is left alone, and the game runs without a board', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-')); fs.writeFileSync(path.join(dir, 'board.json'), '{"v":3,'); const was = console.error; console.error = () => { }; const h = await host({ dir }); console.error = was; after(() => { h.app.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  assert.equal((await (await fetch(h.info)).json()).board, false); assert.equal((await h.post({ op: 'add', text: 'x', area: 'todo' })).code, 405); assert.equal(fs.readFileSync(path.join(dir, 'board.json'), 'utf8'), '{"v":3,');
});

test('an answer goes under its note, oldest first, leaves the note as it was for whoever is writing on it, and the server keeps it', async () => {
  const b = emptyBoard(), n = add(b, 'the hand looks detached'), go = c => applyChange(b, cleanChange(c), { id: 'zzzz', at }), v = b.v;
  assert.ok(go({ op: 'say', id: n.id, text: ' which\nroom? ', by: 'Helm' }).ok); assert.deepEqual(n.says, [{ text: 'which room?', by: 'Helm', at }]); assert.equal(n.r, 1, 'the note itself has not changed'); assert.equal(b.v, v + 1); assert.ok(go({ op: 'edit', id: n.id, text: 'the left hand', r: 1 }).ok);
  assert.equal(cleanChange({ op: 'say', id: n.id, text: ' ' }), null); assert.equal(go({ op: 'say', id: 'nope', text: 'x' }).why, 'gone');
  for (let i = 0; i < BOARD.says + 5; i++) go({ op: 'say', id: n.id, text: 'a' + i, by: 'Dan' }); assert.equal(n.says.length, BOARD.says); assert.equal(n.says.at(-1).text, 'a' + (BOARD.says + 4));
  const h = await host(); after(() => { h.app.close(); fs.rmSync(h.dir, { recursive: true, force: true }); });
  const made = await h.post({ op: 'add', text: 'faster ropes', area: 'todo', by: 'Dan' }), said = await h.post({ op: 'say', id: made.id, text: 'on it', by: 'Helm' }); assert.equal(said.code, 200);
  assert.deepEqual((await h.get()).notes[0].says.map(s => [s.by, s.text]), [['Helm', 'on it']]); assert.match(fs.readFileSync(path.join(h.dir, 'history.jsonl'), 'utf8'), /"op":"say".*"text":"on it"/);
});

test('a draft is shown only to a page that knows the Drafts column, and a version names the parts of the game it touched', async () => {
  const h = await host(); after(() => { h.app.close(); fs.rmSync(h.dir, { recursive: true, force: true }); });
  const old = await h.post({ op: 'add', text: 'faster ropes?', area: 'draft', by: 'Dan' }); assert.equal(old.code, 200); assert.equal(old.notes.length, 0, 'the answer to a page that did not ask for drafts'); assert.equal((await h.get()).notes.length, 0); assert.equal((await h.get('?a=4')).notes[0].area, 'draft');
  const { touches } = await import('../src/client/news.js'); assert.deepEqual(touches({ items: ['The watch is off, in a battle and on the title.', 'Tell us is on the title now.', 'Nobody can freeze a battle that has another person in it.'] }), ['watch', 'menu', 'tell', 'friends']); assert.deepEqual(touches({ items: ['Watch them fight.'] }), []);
});

test('a note names who asked for it and carries a picture the host put in its folder, and no other', async () => {
  const b = emptyBoard(), go = c => applyChange(b, cleanChange(c), { id: 'aaaa', at }); go({ op: 'add', text: 'no watch', area: 'todo', by: 'Helm', from: ' Omer ' }); const n = b.notes[0]; assert.equal(n.from, 'Omer'); assert.ok(go({ op: 'from', id: n.id, from: 'Dan' }).ok); assert.equal(n.from, 'Dan'); go({ op: 'from', id: n.id, from: '' }); assert.ok(!('from' in n)); assert.equal(n.r, 1);
  for (const bad of ['../x.jpg', 'x.svg', 'x.html', 'X.JPG', 'a/b.png', 7]) assert.equal(cleanChange({ op: 'pic', id: n.id, pic: bad }), null, String(bad));
  const h = await host(); after(() => { h.app.close(); fs.rmSync(h.dir, { recursive: true, force: true }); }); const made = await h.post({ op: 'add', text: 'x', area: 'todo' }), base = h.url + '/pic/';
  assert.equal((await h.post({ op: 'pic', id: made.id, pic: 'title.jpg' })).code, 404, 'not there yet'); fs.mkdirSync(path.join(h.dir, 'pics')); fs.writeFileSync(path.join(h.dir, 'pics', 'title.jpg'), 'jpeg'); fs.writeFileSync(path.join(h.dir, 'board.json.bak'), 'secret');
  assert.equal((await h.post({ op: 'pic', id: made.id, pic: 'title.jpg' })).notes[0].pic, 'title.jpg'); const r = await fetch(base + 'title.jpg'); assert.equal(r.headers.get('content-type'), 'image/jpeg'); assert.equal(await r.text(), 'jpeg');
  for (const p of ['..%2Fboard.json', 'nope.jpg', '%2e%2e/board.json.bak']) assert.equal((await fetch(base + p)).status, 404, p); assert.ok(!('pic' in (await h.post({ op: 'pic', id: made.id, pic: '' })).notes[0]));
});

const overlap = rs => rs.some((a, i) => rs.some((b, j) => i < j && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h));
test('anybody adds a column after Done: a name, no two alike, eight at most; a note lives in it, and it is taken away only when it is empty', () => {
  const b = emptyBoard(), go = (c, id = 'q' + b.v + 'zz') => applyChange(b, cleanChange(c), { id, at });
  assert.equal(cleanChange({ op: 'lane', name: '  ' }), null); assert.equal(cleanChange({ op: 'lane', name: 'x'.repeat(40) }).name.length, BOARD.lane); assert.equal(cleanChange({ op: 'unlane', id: 'todo' }), null);
  const l = go({ op: 'lane', name: 'Ideas', by: 'Dan' }); assert.ok(l.ok); assert.deepEqual(b.lanes.map(x => [x.id, x.name, x.by]), [[l.id, 'Ideas', 'Dan']]); assert.equal(go({ op: 'lane', name: 'ideas' }).why, 'same');
  const n = add(b, 'a sketch', l.id); assert.equal(n.area, l.id); assert.equal(add(b, 'lost', 'lnothere1').why, 'lane'); assert.equal(go({ op: 'move', id: n.id, area: 'lnothere1' }).why, 'lane');
  assert.equal(go({ op: 'unlane', id: l.id }).why, 'busy'); assert.ok(go({ op: 'away', id: n.id }).ok); assert.ok(go({ op: 'unlane', id: l.id }).ok); assert.equal(b.lanes.length, 0); assert.equal(go({ op: 'unlane', id: l.id }).why, 'gone');
  assert.ok(go({ op: 'back', id: n.id }).ok); assert.equal(b.notes[0].area, 'draft', 'a note whose column has gone comes back in Drafts');
  for (let i = 0; i < BOARD.lanes; i++) assert.ok(go({ op: 'lane', name: 'c' + i }).ok); assert.equal(go({ op: 'lane', name: 'one more' }).why, 'lanes'); assert.equal(b.lanes.length, 8);
});

test('a column grows downward with no end: a place past the foot is kept, every note added finds a free one, and none is drawn on another', () => {
  assert.equal(cleanChange({ op: 'move', id: 'abcd', area: 'todo', x: 0, y: 3.5 }).y, 3.5); assert.equal(cleanChange({ op: 'add', text: 'x', area: 'todo', x: 0, y: 1e9 }).y, CLOTH.ymax);
  const b = emptyBoard(); for (let i = 0; i < BOARD.notes; i++) add(b, 'n' + i); assert.ok(Math.max(...b.notes.map(n => n.y)) > 1); assert.equal(new Set(b.notes.map(n => n.x + ' ' + n.y)).size, BOARD.notes); assert.ok(!overlap([...layOut(b.notes).values()]));
  // notes put on top of each other by hand, and ones with pictures twice as wide, still each get their own room
  const c = emptyBoard(); for (let i = 0; i < 6; i++) add(c, 'here', 'done'); c.notes.forEach((n, i) => { n.x = 0.5; n.y = 0; if (i % 2) n.pic = 'p.jpg'; }); const r = [...layOut(c.notes).values()]; assert.ok(!overlap(r)); assert.equal(r.filter(x => x.w === CLOTH.bigW).length, 3);
  const [x, y] = openPlace(c.notes, 'done', true); assert.equal(x, 0); assert.ok(!overlap([...r, { x: 0, y: y * CLOTH.yh, w: CLOTH.bigW, h: CLOTH.bigH }]));
});

test('a page from before the added columns is never sent one, nor a note in one, and sees a note past the foot at the foot; the columns are kept across a restart', async () => {
  const h = await host(); after(() => { h.app.close(); fs.rmSync(h.dir, { recursive: true, force: true }); });
  const l = await h.post({ op: 'lane', name: 'Ideas', by: 'Dan' }); assert.equal(l.code, 200); assert.ok(!('lanes' in l), 'the answer to an old page'); assert.equal((await h.post({ op: 'add', text: 'x', area: 'lnope1234' })).code, 409);
  await h.post({ op: 'add', text: 'in ideas', area: l.id }); await h.post({ op: 'add', text: 'far down', area: 'todo', x: 0, y: 4 }); await h.post({ op: 'add', text: 'a draft', area: 'draft' });
  const old = await h.get(), four = await h.get('?a=4'), now = await h.get('?a=5'); assert.deepEqual(old.notes.map(n => n.text), ['far down']); assert.equal(old.notes[0].y, 1); assert.ok(!('lanes' in old));
  assert.deepEqual(four.notes.map(n => n.text), ['far down', 'a draft']); assert.deepEqual(now.notes.map(n => [n.text, n.y]), [['in ideas', 0], ['far down', 4], ['a draft', 0]]); assert.deepEqual(now.lanes.map(x => x.name), ['Ideas']);
  await h.app.close(); const again = await host({ dir: h.dir }); after(() => again.app.close()); assert.deepEqual((await again.get('?a=5')).lanes.map(x => [x.id, x.name]), [[l.id, 'Ideas']]);
  assert.equal((await again.post({ op: 'unlane', id: l.id })).code, 409, 'not while a note is in it');
});
