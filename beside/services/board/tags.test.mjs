// The tags of the Board and the script that waits for one (tools/board.mjs), against a real server on a port of its own
import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { tagsIn, tagParts } from './rules.js';
import { fresh, wait, send } from '../../../tools/board.mjs';
import { createGameServer } from '../../../server/app.mjs';

const note = (id, text, by = 'Omer', says = []) => ({ id, text, by, area: 'todo', at: '2026-12-31T00:00:00Z', says }), tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tags-')); after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })); return d; };

test('a tag is one of the four names after an @, in any case, and nothing that only looks like one', () => {
  assert.deepEqual(tagsIn('@Claude and @gemini, look. @claude!'), ['claude', 'gemini']);
  for (const t of ['claude', 'me@claude', '@claude-mamanruben', '@claudette', '@bob', '', null]) assert.deepEqual(tagsIn(t), [], String(t));
  assert.deepEqual(tagParts('hi @Omer, ok'), ['hi ', { tag: 'omer', text: '@Omer' }, ', ok']); assert.deepEqual(tagParts('plain'), ['plain']);
});

test('only a new note or answer with the agent\'s own tag, written by somebody else, is news to it', () => {
  const seen = new Set(), b = { notes: [note('n0001', 'for @gemini'), note('n0002', 'for @claude'), note('n0003', 'a bug', 'Hillel', [{ text: '@claude yours?', by: 'Hillel', at: 'a' }, { text: 'I ask @claude too', by: 'Claude', at: 'b' }])] };
  const got = fresh(b, 'claude', seen); assert.deepEqual(got.map(g => [g.id, g.by, g.answer]), [['n0002', 'Omer', false], ['n0003', 'Hillel', true]]); assert.equal(got[1].note, 'a bug');
  assert.deepEqual(fresh(b, 'claude', seen), [], 'told once'); b.notes[1].area = 'done'; assert.deepEqual(fresh(b, 'claude', seen), [], 'a note moved is not a new one');
  b.notes[1].text = 'for @claude, and quickly'; assert.equal(fresh(b, 'claude', seen).length, 1, 'a note rewritten is');
});

test('the wait sleeps through notes for others and ends on its own tag; what came while nobody waited is told at the next wait', async () => {
  const dir = tmp(), state = path.join(tmp(), 'seen.json'), app = createGameServer({ board: dir }), { port } = await app.listen(0, '127.0.0.1'), url = `http://127.0.0.1:${port}`; after(() => app.close());
  const go = (ms = 5000) => wait({ url, tag: 'claude', ms, every: 30, state });
  assert.equal((await go(150)).code, 1, 'nothing there');
  const w = go(); let ended = false; w.then(() => { ended = true; });
  const id = await send(url, { op: 'add', text: 'for @gemini', area: 'draft', by: 'Omer' }); await new Promise(r => setTimeout(r, 200)); assert.equal(ended, false, 'not its tag');
  await send(url, { op: 'say', id, text: 'and @claude', by: 'Hillel' }); const r = await w; assert.equal(r.code, 0); assert.deepEqual(r.news.map(n => [n.id, n.text, n.note]), [[id, 'and @claude', 'for @gemini']]);
  await send(url, { op: 'say', id, text: '@claude again', by: 'Omer' }); assert.deepEqual((await go()).news.map(n => n.text), ['@claude again']); assert.equal((await go(150)).code, 1);
});

test('a board that does not answer ends the wait with a code of its own, and a text too long is refused, not cut', async () => {
  assert.equal((await wait({ url: 'http://127.0.0.1:9', tag: 'claude', ms: 5000, every: 5, state: path.join(tmp(), 's.json') })).code, 2);
  await assert.rejects(send('http://127.0.0.1:9', { op: 'add', text: 'x'.repeat(161), area: 'draft', by: 'Claude' }), /161 characters/);
});
