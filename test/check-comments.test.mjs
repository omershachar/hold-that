// The guard against code swallowed by a comment (tools/check-comments.mjs), and the repository passing it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { checkSource } from '../tools/check-comments.mjs';

const hits = src => checkSource(src).map(c => c.line);

test('src/, tools/ and test/ have no code swallowed by a comment', () => {
  assert.doesNotThrow(() => execFileSync(process.execPath, ['tools/check-comments.mjs', 'src', 'tools', 'test'], { encoding: 'utf8' }));
});
