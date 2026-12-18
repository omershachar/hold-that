// The sliding window and the JSON answer the server's limits share (server/limits.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slidingWindow, json } from '../server/limits.mjs';

test('a window takes max in ms and refuses the next, for each key on its own', () => {
  const w = slidingWindow(3, 1000);
  for (let i = 0; i < 3; i++) assert.equal(w.hit('a', 100 + i), true);
  assert.equal(w.hit('a', 500), false, 'full');
  assert.equal(w.hit('b', 500), true, 'another key is not held to it');
  assert.equal(w.hit('a', 1099), false, 'the first one is still inside the window');
  assert.equal(w.hit('a', 1100), true, 'and once it is out, room again');
});

test('full does not record and add does', () => {
  const w = slidingWindow(1, 1000);
  assert.equal(w.full('a', 0), false); assert.equal(w.full('a', 0), false);
  w.add('a', 0); assert.equal(w.full('a', 10), true); assert.equal(w.full('a', 1000), false);
});

test('a refused hit is not recorded, so waiting out the window is enough', () => {
  const w = slidingWindow(1, 1000); w.hit('a', 0);
  for (let i = 1; i < 50; i++) assert.equal(w.hit('a', i * 10), false);
  assert.equal(w.hit('a', 1000), true);
});

test('addresses with nothing in the window are forgotten past 64 keys', () => {
  const w = slidingWindow(1, 1000);
  for (let i = 0; i < 100; i++) w.add('k' + i, 0);
  assert.equal(w.size(), 100); w.full('x', 5000); assert.equal(w.size(), 0, 'all were out of the window');
});

test('json writes the code, the type, no-store and the caller\'s headers', () => {
  let seen; const res = { writeHead: (c, h) => { seen = { c, h }; }, end: b => { seen.body = b; } };
  json(res, 429, { error: 'x' }, { 'x-a': '1' });
  assert.deepEqual(seen, { c: 429, h: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-a': '1' }, body: '{"error":"x"}' });
});
