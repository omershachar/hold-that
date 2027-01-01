import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { applyChange, cleanChange, emptyBoard, inOrder, slotY, slotAt, settle, settleAll, voiceKind, voiceSecs, AREAS, BOARD, CLOTH, SLOT, FIRST } from './rules.js';
import { createBoard } from './board.mjs';
import { createGameServer } from '../../../server/app.mjs';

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

test('a note added with no place goes to the end of its column, and in Done to the top: Done is newest first', () => {
  const b = emptyBoard(); for (let i = 0; i < 12; i++) { add(b, 't' + i); add(b, 'd' + i, 'done', 'd' + String(i).padStart(4, '0')); } const names = a => inOrder(b.notes, a).map(n => +n.text.slice(1)), up = [...Array(12).keys()];
  assert.deepEqual(names('todo'), up); assert.deepEqual(names('done'), [...up].reverse()); assert.deepEqual(AREAS, ['draft', 'todo', 'doing', 'done']);
  const n = b.notes.find(m => m.text === 't3'); applyChange(b, cleanChange({ op: 'move', id: n.id, area: 'done' }), { id: 'zzzz', at }); assert.equal(inOrder(b.notes, 'done')[0].id, n.id, 'what is done last is first in Done');
});

test('the board takes no more than it holds', () => { const b = emptyBoard(); for (let i = 0; i < BOARD.notes; i++) add(b, 'n' + i); assert.equal(add(b, 'one more').why, 'full'); assert.equal(b.notes.length, BOARD.notes); });

test('what one player writes the next one reads, and it is there after the server has started again', async () => {
  const h = await host(); assert.equal((await (await fetch(h.info)).json()).board, true); const a = await h.post({ op: 'add', text: '<b>menu</b>', area: 'todo', by: 'Noa' }); assert.equal(a.code, 200);
  const seen = await h.get(); assert.equal(seen.notes[0].text, '<b>menu</b>'); assert.equal((await h.get('?v=' + seen.v)).code, 204, 'nothing new'); assert.ok(!('away' in seen), 'what was put away is not handed out');
  // twenty at once: each is kept, none writes over another
  const many = await Promise.all(Array.from({ length: 20 }, (_, i) => h.post({ op: 'add', text: 'n' + i, area: 'doing' }))); assert.ok(many.every(r => r.code === 200)); await h.app.close();
  const again = await host({ dir: h.dir }); after(async () => { await again.app.close(); fs.rmSync(h.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }); assert.equal((await again.get()).notes.length, 21); assert.equal(fs.readFileSync(path.join(h.dir, 'history.jsonl'), 'utf8').trim().split('\n').length, 21);
});

test('the board refuses what is not a change, what another page could send, and a flood', async () => {
  const h = await host({ changesMax: 4 }); after(async () => { await h.app.close(); fs.rmSync(h.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); });
  assert.equal((await h.post('{"op":"add","text":"x","area":"todo"}', 'text/plain')).code, 415); const r = await fetch(h.url); assert.equal(r.headers.get('access-control-allow-origin'), null); assert.equal((await fetch(h.url, { method: 'DELETE' })).status, 405);
  assert.equal((await h.post('not json')).code, 400); assert.equal((await h.post({ op: 'away', id: 'abcdef' })).code, 404); assert.equal((await h.post({ op: 'add', text: 'x', area: 'todo', junk: 'y'.repeat(9000) }).catch(() => ({ code: 413 }))).code, 413);
  assert.equal((await h.post({ op: 'add', text: 'x', area: 'todo' })).code, 200); assert.equal((await h.post({ op: 'add', text: 'x', area: 'todo' })).code, 429);
});

test('a board file that cannot be read is left alone, and the game runs without a board', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-')); fs.writeFileSync(path.join(dir, 'board.json'), '{"v":3,'); const was = console.error; console.error = () => { }; const h = await host({ dir }); console.error = was; after(async () => { await h.app.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); });
  assert.equal((await (await fetch(h.info)).json()).board, false); assert.equal((await h.post({ op: 'add', text: 'x', area: 'todo' })).code, 405); assert.equal(fs.readFileSync(path.join(dir, 'board.json'), 'utf8'), '{"v":3,');
});

test('an answer goes under its note, oldest first, leaves the note as it was for whoever is writing on it, and the server keeps it', async () => {
  const b = emptyBoard(), n = add(b, 'the hand looks detached'), go = c => applyChange(b, cleanChange(c), { id: 'zzzz', at }), v = b.v;
  assert.ok(go({ op: 'say', id: n.id, text: ' which\nroom? ', by: 'Helm' }).ok); assert.deepEqual(n.says, [{ text: 'which room?', by: 'Helm', at }]); assert.equal(n.r, 1, 'the note itself has not changed'); assert.equal(b.v, v + 1); assert.ok(go({ op: 'edit', id: n.id, text: 'the left hand', r: 1 }).ok);
  assert.equal(cleanChange({ op: 'say', id: n.id, text: ' ' }), null); assert.equal(go({ op: 'say', id: 'nope', text: 'x' }).why, 'gone');
  for (let i = 0; i < BOARD.says + 5; i++) go({ op: 'say', id: n.id, text: 'a' + i, by: 'Dan' }); assert.equal(n.says.length, BOARD.says); assert.equal(n.says.at(-1).text, 'a' + (BOARD.says + 4));
  const h = await host(); after(async () => { await h.app.close(); fs.rmSync(h.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); });
  const made = await h.post({ op: 'add', text: 'faster ropes', area: 'todo', by: 'Dan' }), said = await h.post({ op: 'say', id: made.id, text: 'on it', by: 'Helm' }); assert.equal(said.code, 200);
  assert.deepEqual((await h.get()).notes[0].says.map(s => [s.by, s.text]), [['Helm', 'on it']]); assert.match(fs.readFileSync(path.join(h.dir, 'history.jsonl'), 'utf8'), /"op":"say".*"text":"on it"/);
});

test('a draft is shown only to a page that knows the Drafts column, and a version names the parts of the game it touched', async () => {
  const h = await host(); after(async () => { await h.app.close(); fs.rmSync(h.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); });
  const old = await h.post({ op: 'add', text: 'faster ropes?', area: 'draft', by: 'Dan' }); assert.equal(old.code, 200); assert.equal(old.notes.length, 0, 'the answer to a page that did not ask for drafts'); assert.equal((await h.get()).notes.length, 0); assert.equal((await h.get('?a=4')).notes[0].area, 'draft');
  const { touches } = await import('../news/news.js'); assert.deepEqual(touches({ items: ['The watch is off, in a battle and on the title.', 'Tell us is on the title now.', 'Nobody can freeze a battle that has another person in it.'] }), ['watch', 'menu', 'tell', 'friends']); assert.deepEqual(touches({ items: ['Watch them fight.'] }), []);
});

test('a note names who asked for it and carries a picture the host put in its folder, and no other', async () => {
  const b = emptyBoard(), go = c => applyChange(b, cleanChange(c), { id: 'aaaa', at }); go({ op: 'add', text: 'no watch', area: 'todo', by: 'Helm', from: ' Omer ' }); const n = b.notes[0]; assert.equal(n.from, 'Omer'); assert.ok(go({ op: 'from', id: n.id, from: 'Dan' }).ok); assert.equal(n.from, 'Dan'); go({ op: 'from', id: n.id, from: '' }); assert.ok(!('from' in n)); assert.equal(n.r, 1);
  for (const bad of ['../x.jpg', 'x.svg', 'x.html', 'X.JPG', 'a/b.png', 7]) assert.equal(cleanChange({ op: 'pic', id: n.id, pic: bad }), null, String(bad));
  const h = await host(); after(async () => { await h.app.close(); fs.rmSync(h.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }); const made = await h.post({ op: 'add', text: 'x', area: 'todo' }), base = h.url + '/pic/';
  assert.equal((await h.post({ op: 'pic', id: made.id, pic: 'title.jpg' })).code, 404, 'not there yet'); fs.mkdirSync(path.join(h.dir, 'pics')); fs.writeFileSync(path.join(h.dir, 'pics', 'title.jpg'), 'jpeg'); fs.writeFileSync(path.join(h.dir, 'board.json.bak'), 'secret');
  assert.equal((await h.post({ op: 'pic', id: made.id, pic: 'title.jpg' })).notes[0].pic, 'title.jpg'); const r = await fetch(base + 'title.jpg'); assert.equal(r.headers.get('content-type'), 'image/jpeg'); assert.equal(await r.text(), 'jpeg');
  for (const p of ['..%2Fboard.json', 'nope.jpg', '%2e%2e/board.json.bak']) assert.equal((await fetch(base + p)).status, 404, p); assert.ok(!('pic' in (await h.post({ op: 'pic', id: made.id, pic: '' })).notes[0]));
});

test('anybody adds a column after Done: a name, no two alike, eight at most; a note lives in it, and it is taken away only when it is empty', () => {
  const b = emptyBoard(), go = (c, id = 'q' + b.v + 'zz') => applyChange(b, cleanChange(c), { id, at });
  assert.equal(cleanChange({ op: 'lane', name: '  ' }), null); assert.equal(cleanChange({ op: 'lane', name: 'x'.repeat(40) }).name.length, BOARD.lane); assert.equal(cleanChange({ op: 'unlane', id: 'todo' }), null);
  const l = go({ op: 'lane', name: 'Ideas', by: 'Dan' }); assert.ok(l.ok); assert.deepEqual(b.lanes.map(x => [x.id, x.name, x.by]), [[l.id, 'Ideas', 'Dan']]); assert.equal(go({ op: 'lane', name: 'ideas' }).why, 'same');
  const n = add(b, 'a sketch', l.id); assert.equal(n.area, l.id); assert.equal(add(b, 'lost', 'lnothere1').why, 'lane'); assert.equal(go({ op: 'move', id: n.id, area: 'lnothere1' }).why, 'lane');
  assert.equal(go({ op: 'unlane', id: l.id }).why, 'busy'); assert.ok(go({ op: 'away', id: n.id }).ok); assert.ok(go({ op: 'unlane', id: l.id }).ok); assert.equal(b.lanes.length, 0); assert.equal(go({ op: 'unlane', id: l.id }).why, 'gone');
  assert.ok(go({ op: 'back', id: n.id }).ok); assert.equal(b.notes[0].area, 'draft', 'a note whose column has gone comes back in Drafts');
  for (let i = 0; i < BOARD.lanes; i++) assert.ok(go({ op: 'lane', name: 'c' + i }).ok); assert.equal(go({ op: 'lane', name: 'one more' }).why, 'lanes'); assert.equal(b.lanes.length, 8);
});

// puts a note in slot i of a column as the page does, and gives the column's texts back
const drop = (b, n, area, i) => { const r = applyChange(b, cleanChange({ op: 'move', id: n.id, area, x: 0, y: slotY(inOrder(b.notes, area).filter(m => m !== n), area, i) }), { id: 'zzzz', at }); assert.ok(r.ok); return inOrder(b.notes, area).map(m => m.text); };
test('a note put in a slot lands in that slot, and every other note keeps its order, however often it is done and in every column', () => {
  for (const area of ['todo', 'done']) { const b = emptyBoard(); for (let i = 0; i < 9; i++) add(b, 'n' + i, area); let seed = 7; const pick = k => (seed = (seed * 48271) % 2147483647) % k;
    for (let k = 0; k < 600; k++) { const n = b.notes[pick(9)], i = k % 3 ? pick(9) : k % 2 ? 0 : 8, rest = inOrder(b.notes, area).filter(m => m !== n).map(m => m.text); rest.splice(i, 0, n.text); assert.deepEqual(drop(b, n, area, i), rest, area + ' move ' + k); } }
  const b = emptyBoard(); for (let i = 0; i < 4; i++) { add(b, 'a' + i); add(b, 'b' + i, 'done', 'd' + i + 'xyz'); } const n = b.notes.find(m => m.text === 'a1');
  assert.deepEqual(drop(b, n, 'done', 2), ['b3', 'b2', 'a1', 'b1', 'b0']); assert.deepEqual(inOrder(b.notes, 'todo').map(m => m.text), ['a0', 'a2', 'a3']); assert.deepEqual(drop(b, n, 'todo', 1), ['a0', 'a1', 'a2', 'a3']); assert.deepEqual(drop(b, n, 'doing', 0), ['a1']);
});
test('a move changes no other note, but for the numbers of a column that has run out of room between two', () => {
  const b = emptyBoard(); for (let i = 0; i < 5; i++) add(b, 'n' + i); const was = structuredClone(b.notes), n = b.notes[4]; drop(b, n, 'todo', 1); for (const m of b.notes) if (m !== n) assert.deepEqual(m, was.find(q => q.id === m.id));
  const rs = b.notes.filter(m => m !== n).map(m => m.r); for (let k = 0; k < 40; k++) drop(b, n, 'todo', k % 2 ? 1 : 2); assert.deepEqual(b.notes.filter(m => m !== n).map(m => m.r), rs, 'nobody writing on another note is told it changed');
});
test('notes from before the slots, on one spot or a hair apart, open in the order they had and get numbers of their own; nothing else on the board changes', () => {
  const old = { v: 9, lanes: [{ id: 'labcd', name: 'x' }], away: [{ id: 'gone1', area: 'todo', x: 1, y: 0 }], notes: [['a', 1, 0], ['b', 1, 0], ['c', 0, 0], ['d', 0.5, 0.0005], ['e', 0.9, 3]].map(([text, x, y]) => ({ id: text + '000', text, area: 'todo', x, y, r: 4, says: [{ text: 'hi' }], pic: 'p.jpg' })) };
  const b = settleAll(structuredClone(old)); assert.deepEqual(inOrder(b.notes, 'todo').map(n => n.text), ['c', 'a', 'b', 'd', 'e']); assert.deepEqual(inOrder(b.notes, 'todo').map(n => n.y), [0, 1, 2, 3, 4].map(i => Math.round((FIRST + i * SLOT) * 1000) / 1000));
  const bare = o => ({ ...o, notes: o.notes.map(({ x, y, ...n }) => n) }); assert.deepEqual(bare(b), bare(old)); const again = structuredClone(b); settleAll(again); assert.deepEqual(again, b, 'once is enough');
  const roomy = [{ id: 'q', area: 'todo', x: 0.3, y: 0.2 }, { id: 'w', area: 'todo', x: 1, y: 0.7 }], same = structuredClone(roomy); settle(roomy, 'todo'); assert.deepEqual(roomy, same, 'a column with room is left as it is');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-')); fs.writeFileSync(path.join(dir, 'board.json'), JSON.stringify(old)); const k = createBoard(dir); assert.deepEqual(k.shown().notes, b.notes); assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'board.json'), 'utf8')), old, 'opening a board writes nothing'); k.release(); fs.rmSync(dir, { recursive: true, force: true });
});
test('an Undo is refused when somebody changed the note since; a move that names no version is taken, as from an older page', () => {
  const b = emptyBoard(), n = add(b, 'x'), go = c => applyChange(b, cleanChange(c), { id: 'zzzz', at }); go({ op: 'move', id: n.id, area: 'doing' }); const r = n.r; go({ op: 'say', id: n.id, text: 'an answer is no change' }); go({ op: 'move', id: n.id, area: 'done' });
  assert.equal(go({ op: 'move', id: n.id, area: 'todo', x: 0, y: 0.05, r }).why, 'changed'); assert.equal(n.area, 'done'); assert.ok(go({ op: 'move', id: n.id, area: 'todo', x: 0, y: 0.05, r: n.r }).ok); assert.ok(go({ op: 'move', id: n.id, area: 'doing' }).ok);
});
test('the slot under the pointer: each as high as a note and its gap, the free one at the foot the last', () => {
  const step = CLOTH.h + CLOTH.gap; assert.deepEqual([-50, 0, step - 10, step, 2.5 * step, 99 * step].map(y => slotAt(y, 3)), [0, 0, 0, 1, 2, 3]); assert.equal(slotAt(500, 0), 0);
});
test('a column holds every note there may be, each at a y of its own', () => {
  assert.equal(cleanChange({ op: 'move', id: 'abcd', area: 'todo', x: 0, y: 3.5 }).y, 3.5); assert.equal(cleanChange({ op: 'add', text: 'x', area: 'todo', x: 0, y: 1e9 }).y, CLOTH.ymax);
  const b = emptyBoard(); add(b, 'far down'); b.notes[0].y = CLOTH.ymax; for (let i = 1; i < BOARD.notes; i++) add(b, 'n' + i); assert.equal(new Set(b.notes.map(n => n.y)).size, BOARD.notes); assert.equal(inOrder(b.notes, 'todo')[0].text, 'far down'); assert.equal(inOrder(b.notes, 'todo').at(-1).text, 'n' + (BOARD.notes - 1));
});

test('a page from before the added columns is never sent one, nor a note in one, and sees a note past the foot at the foot; the columns are kept across a restart', async () => {
  const h = await host(); after(async () => { await h.app.close(); fs.rmSync(h.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); });
  const l = await h.post({ op: 'lane', name: 'Ideas', by: 'Dan' }); assert.equal(l.code, 200); assert.ok(!('lanes' in l), 'the answer to an old page'); assert.equal((await h.post({ op: 'add', text: 'x', area: 'lnope1234' })).code, 409);
  await h.post({ op: 'add', text: 'in ideas', area: l.id }); await h.post({ op: 'add', text: 'far down', area: 'todo', x: 0, y: 4 }); await h.post({ op: 'add', text: 'a draft', area: 'draft' });
  const old = await h.get(), four = await h.get('?a=4'), now = await h.get('?a=5'); assert.deepEqual(old.notes.map(n => n.text), ['far down']); assert.equal(old.notes[0].y, 1); assert.ok(!('lanes' in old));
  assert.deepEqual(four.notes.map(n => n.text), ['far down', 'a draft']); assert.deepEqual(now.notes.map(n => [n.text, n.y]), [['in ideas', FIRST], ['far down', 4], ['a draft', FIRST]]); assert.deepEqual(now.lanes.map(x => x.name), ['Ideas']);
  await h.app.close(); const again = await host({ dir: h.dir }); after(() => again.app.close()); assert.deepEqual((await again.get('?a=5')).lanes.map(x => [x.id, x.name]), [[l.id, 'Ideas']]);
  assert.equal((await again.post({ op: 'unlane', id: l.id })).code, 409, 'not while a note is in it');
});

// voice notes (0.51.0): an upload from the open internet, held to its limits on the server
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(2000, 7)]), OGG = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(500, 1)]), M4A = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypM4A '), Buffer.alloc(500, 2)]);
test('a recording is known by its first bytes and by what it was called; nothing else is taken', () => {
  assert.equal(voiceKind(WEBM, 'audio/webm;codecs=opus'), 'webm'); assert.equal(voiceKind(OGG, 'audio/ogg'), 'ogg'); assert.equal(voiceKind(M4A, 'audio/mp4'), 'm4a');
  assert.equal(voiceKind(WEBM, 'audio/ogg'), null, 'called one thing, is another'); assert.equal(voiceKind(Buffer.from('<script>alert(1)</script>'), 'audio/webm'), null); assert.equal(voiceKind(WEBM, 'text/html'), null);
  assert.equal(voiceKind(Buffer.concat([WEBM, Buffer.alloc(BOARD.voiceBytes)]), 'audio/webm'), null, 'too big'); assert.equal(voiceKind(Buffer.alloc(4), 'audio/webm'), null);
  assert.equal(voiceSecs(0), 0); assert.equal(voiceSecs(61), 0); assert.equal(voiceSecs('x'), 0); assert.equal(voiceSecs(12.4), 12);
});
test('a note or an answer can be said aloud: a voice alone is enough, a name the server did not make is dropped', () => {
  const good = 'v0123456789abcdef.webm', c = cleanChange({ op: 'add', text: '', area: 'todo', voice: good, secs: 9, by: 'Noa' }); assert.deepEqual([c.voice, c.secs, c.text], [good, 9, '']);
  assert.equal(cleanChange({ op: 'add', text: '', area: 'todo', voice: '../../etc/passwd', secs: 9 }), null); assert.equal(cleanChange({ op: 'add', text: '', area: 'todo', voice: 'v0123456789abcdef.exe' }), null);
  assert.equal(cleanChange({ op: 'add', text: 'hi', area: 'todo', voice: 'x.webm' }).voice, undefined); assert.equal(cleanChange({ op: 'add', text: 'hi', area: 'todo', voice: good, secs: 900 }).secs, 1);
  const b = emptyBoard(), r = applyChange(b, c, { id: 'n0001', at }); assert.ok(r.ok); assert.equal(b.notes[0].voice, good); assert.equal(b.notes[0].secs, 9);
  const s = cleanChange({ op: 'say', id: 'n0001', text: '', voice: good, secs: 4, by: 'Dan' }); assert.ok(applyChange(b, s, { id: 'q', at }).ok); assert.deepEqual(b.notes[0].says[0], { text: '', by: 'Dan', at, voice: good, secs: 4 });
  assert.equal(cleanChange({ op: 'say', id: 'n0001', text: ' ' }), null);
});
test('the server takes recordings only within its limits, names them itself, serves them by GET, HEAD and Range, and writes them in the history', async () => {
  const h = await host({ voicesMax: 5 }); after(async () => { await h.app.close(); fs.rmSync(h.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); });
  const up = (body, type = 'audio/webm', q = '?s=5') => fetch(h.url + '/voice' + q, { method: 'POST', headers: { 'content-type': type }, body }).then(async r => ({ code: r.status, ...(await r.json().catch(() => ({}))) }));
  assert.equal((await up(WEBM, 'text/html')).code, 415); assert.equal((await up(WEBM, 'application/json')).code, 415); assert.equal((await up(WEBM, 'audio/webm', '')).code, 400, 'no length'); assert.equal((await up(WEBM, 'audio/webm', '?s=61')).code, 400, 'too long');
  assert.equal((await up(Buffer.concat([WEBM, Buffer.alloc(BOARD.voiceBytes)]))).code, 413, 'too big'); assert.equal((await up(Buffer.from('not audio at all, no')) ).code, 400, 'bytes that are not a recording'); assert.equal((await up(OGG, 'audio/webm')).code, 400);
  assert.equal((await fetch(h.url + '/voice')).status, 404, 'no listing'); assert.equal(fs.existsSync(path.join(h.dir, 'voice')) ? fs.readdirSync(path.join(h.dir, 'voice')).length : 0, 0, 'nothing refused was kept');
  const a = await up(WEBM, 'audio/webm;codecs=opus'); assert.equal(a.code, 201); assert.match(a.voice, /^v[a-f0-9]{16}\.webm$/); assert.equal(a.secs, 5);
  for (const method of ['GET', 'HEAD']) { const r = await fetch(`${h.url}/voice/${a.voice}`, { method }); assert.equal(r.status, 200, method); assert.equal(r.headers.get('content-type'), 'audio/webm'); assert.equal(+r.headers.get('content-length'), WEBM.length); assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); }
  const part = await fetch(`${h.url}/voice/${a.voice}`, { headers: { range: 'bytes=0-9' } }); assert.equal(part.status, 206); assert.equal((await part.arrayBuffer()).byteLength, 10); assert.equal(part.headers.get('content-range'), `bytes 0-9/${WEBM.length}`);
  assert.equal((await fetch(`${h.url}/voice/${a.voice}`, { headers: { range: 'bytes=99999-' } })).status, 416); assert.equal((await fetch(`${h.url}/voice/..%2Fboard.json`)).status, 404); assert.equal((await fetch(`${h.url}/voice/v0000000000000000.webm`)).status, 404);
  assert.equal((await h.post({ op: 'add', text: '', area: 'todo', voice: 'v0000000000000000.webm', secs: 3 })).code, 404, 'a note cannot name a recording that is not there');
  const n = await h.post({ op: 'add', text: '', area: 'todo', voice: a.voice, secs: 5, by: 'Noa' }); assert.equal(n.code, 200); assert.equal((await h.get('?a=5')).notes[0].voice, a.voice);
  const b = await up(M4A, 'audio/mp4'); assert.equal(b.code, 201); assert.match(b.voice, /\.m4a$/); assert.notEqual(a.voice, (await up(OGG, 'audio/ogg')).voice); assert.equal((await up(WEBM)).code, 429, 'an address may send only so many in ten minutes');
  const log = fs.readFileSync(path.join(h.dir, 'history.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)); assert.ok(log.some(l => l.op === 'voice-upload' && l.voice === a.voice && l.bytes === WEBM.length)); assert.ok(log.some(l => l.op === 'add' && l.voice === a.voice));
});
test('a board that is closed has written everything down first, and only then gives its folder up', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-')); after(() => fs.rmSync(dir, { recursive: true, force: true })); const b = createBoard(dir), names = []; for (let i = 0; i < 4; i++) names.push(await b.keepVoice(WEBM, 'webm', 1, 'T'));
  const closing = b.close(); assert.ok(fs.existsSync(path.join(dir, 'board.lock')), 'still its own while it writes'); await closing; assert.ok(!fs.existsSync(path.join(dir, 'board.lock')));
  const log = fs.readFileSync(path.join(dir, 'history.jsonl'), 'utf8'); for (const n of names) assert.ok(log.includes(n));
});
test('a board picture answers HEAD as it answers GET', async () => {
  const h = await host(); after(async () => { await h.app.close(); fs.rmSync(h.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }); fs.mkdirSync(path.join(h.dir, 'pics')); fs.writeFileSync(path.join(h.dir, 'pics', 'a.png'), Buffer.alloc(100, 1));
  for (const method of ['GET', 'HEAD']) { const r = await fetch(h.url + '/pic/a.png', { method }); assert.equal(r.status, 200, method); assert.equal(+r.headers.get('content-length'), 100); } assert.equal((await fetch(h.url + '/pic/b.png', { method: 'HEAD' })).status, 404);
});

test('a read of the board is made once for each version, and an address may only read so often', async () => {
  const h = await host({ boardReadsMax: 4 }); after(async () => { await h.app.close(); fs.rmSync(h.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); });
  await h.post({ op: 'add', text: 'first', area: 'todo', by: 'Noa' });
  const text = async q => { const r = await fetch(h.url + q); return [r.status, await r.text()]; };
  const [c1, one] = await text('?a=5'), [c2, two] = await text('?a=5'); assert.equal(c1, 200); assert.equal(c2, 200); assert.equal(one, two, 'one version, one body');
  assert.equal(JSON.parse(one).notes.length, 1); assert.ok('lanes' in JSON.parse(one)); assert.ok(!('lanes' in JSON.parse((await text('?a=4'))[1])), 'an older page still gets its own shape');
  await h.post({ op: 'add', text: 'second', area: 'todo', by: 'Noa' });
  const [, three] = await text('?a=5'); assert.notEqual(three, one, 'a change is a new body'); assert.equal(JSON.parse(three).notes.length, 2);
  assert.equal((await text('?a=5'))[0], 429, 'four reads are all this address gets in a minute');
});

test('a recording nobody attached is swept after an hour; one a note or an answer names, or a young one, never is', async () => {
  const { createBoard } = await import('./board.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-')); after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  const b = createBoard(dir), webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(40, 1)]), hour = 3600e3;
  const keep = () => b.keepVoice(webm, 'webm', 3, 'T'), age = (v, by) => { const t = new Date(Date.now() - by); fs.utimesSync(path.join(dir, 'voice', v), t, t); }; // (aged after they are all made: each upload sweeps too)
  const onNote = await keep(), onAnswer = await keep(), onAway = await keep(), loose = await keep(), young = await keep();
  const n1 = await b.change(cleanChange({ op: 'add', text: 'a', area: 'todo', by: 'T', voice: onNote, secs: 3 })), n2 = await b.change(cleanChange({ op: 'add', text: 'b', area: 'todo', by: 'T' })), n3 = await b.change(cleanChange({ op: 'add', text: 'c', area: 'todo', by: 'T', voice: onAway, secs: 3 }));
  assert.ok(n1.ok && n2.ok && n3.ok); await b.change(cleanChange({ op: 'say', id: n2.id, text: '', by: 'T', voice: onAnswer, secs: 3 })); await b.change(cleanChange({ op: 'away', id: n3.id }));
  for (const v of [onNote, onAnswer, onAway, loose]) age(v, 3 * hour); age(young, hour / 2);
  assert.equal(await b.sweepVoices(), 1); const left = fs.readdirSync(path.join(dir, 'voice')).sort();
  assert.deepEqual(left, [onNote, onAnswer, onAway, young].sort(), 'only the loose old one went'); assert.ok(!left.includes(loose));
  assert.equal(await b.sweepVoices(Date.now() + 2 * hour), 1, 'the young one is swept once it is old, unattached'); assert.ok(!fs.readdirSync(path.join(dir, 'voice')).includes(young));
  assert.equal((await b.change(cleanChange({ op: 'add', text: 'late', area: 'todo', by: 'T', voice: loose, secs: 3 }))).why, 'gone', 'a note cannot name a recording that was swept');
});

const card = settings => ({ holdThat: 'settings', name: 'Omer', game: '0.82.0', settings });
test('a note on the Board carries settings, cleaned, and an ordinary note has none', () => {
  const b = emptyBoard(), at = '2026-12-27T00:00:00Z'; applyChange(b, cleanChange({ op: 'add', text: 'mine', area: 'todo', by: 'Omer', setup: card({ fov: 95, bad: 1 }) }), { id: 'aaaa1', at }); applyChange(b, cleanChange({ op: 'add', text: 'x', area: 'todo', setup: { evil: 1 } }), { id: 'aaaa2', at });
  assert.deepEqual(b.notes[0].setup, card({ fov: 95 })); assert.ok(!('setup' in b.notes[1]));
});
