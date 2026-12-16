// What's new: the list the title screen shows and the release notes are made from.
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { NEWS } from '../src/client/news.js';
import { spawnSync } from 'node:child_process';

const notesOf = v => spawnSync(process.execPath, ['tools/release-notes.mjs', v], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
const num = v => v.split('.').map(Number), cmp = (a, b) => { const x = num(a), y = num(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };

test('the release notes of a version are its entry as markdown, and a version with no entry exits 1 with a sentence', () => {
  const notes = notesOf(`v${NEWS[0].v}`);
  assert.equal(notes.status, 0); assert.equal(notes.stdout.trim(), `## What's new\n\n${NEWS[0].items.map(t => `- ${t}`).join('\n')}`);
  const none = notesOf('0.0.1');
  assert.equal(none.status, 1); assert.equal(none.stdout, ''); assert.match(none.stderr, /no entry for version 0\.0\.1/);
});
