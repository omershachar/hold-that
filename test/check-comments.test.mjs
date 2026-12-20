// The guard against code swallowed by a comment (tools/check-comments.mjs), and the repository passing it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { checkSource } from '../tools/check-comments.mjs';

const hits = src => checkSource(src).map(c => c.line);

test('src/, tools/ and test/ have no code swallowed by a comment', () => {
  assert.doesNotThrow(() => execFileSync(process.execPath, ['tools/check-comments.mjs', 'src', 'tools', 'test'], { encoding: 'utf8' }));
});

test('an object entry whose value is a call, swallowed after a comment in a one-line object, is found; a prose colon is not', () => {
  assert.deepEqual(hits("const h = { clock: 1, // why ours: count(w, side), them: count(w, 1),\n};"), [1]);
  assert.deepEqual(hits('const x = 1; // note: the value is small, kept here'), []);
});
