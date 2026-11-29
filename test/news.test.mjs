// What's new: the list the title screen shows and the release notes are made from.
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { NEWS } from '../src/client/news.js';
import { spawnSync } from 'node:child_process';

const notesOf = v => spawnSync(process.execPath, ['tools/release-notes.mjs', v], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
const num = v => v.split('.').map(Number), cmp = (a, b) => { const x = num(a), y = num(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };

test('versions are newest first with no duplicates, and every entry has a date and at least one sentence', () => {
  for (const [i, n] of NEWS.entries()) {
    assert.match(n.v, /^\d+\.\d+\.\d+$/); assert.match(n.date, /^\d{4}-\d\d-\d\d$/, n.v); assert.ok(n.items.length > 0, n.v);
    for (const t of n.items) assert.ok(typeof t === 'string' && t.length > 3 && !/#\d|\.js\b|\.mjs\b/.test(t), `${n.v}: ${t}`);
    if (i) assert.ok(cmp(NEWS[i - 1].v, n.v) > 0, `${NEWS[i - 1].v} comes before ${n.v}`);
  }
});

test('the first entry is this version or the next one, so a release cannot ship with a stale list', () => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')), [a, b, c] = num(version);
  assert.ok([version, `${a}.${b}.${c + 1}`, `${a}.${b + 1}.0`, `${a + 1}.0.0`].includes(NEWS[0].v), `package.json says ${version} and the list starts at ${NEWS[0].v}: add the release's entry to src/client/news.js before the bump`);
});

test('the release notes of a version are its entry as markdown, and a version with no entry exits 1 with a sentence', () => {
  const notes = notesOf(`v${NEWS[0].v}`);
  assert.equal(notes.status, 0); assert.equal(notes.stdout.trim(), `## What's new\n\n${NEWS[0].items.map(t => `- ${t}`).join('\n')}`);
  const none = notesOf('0.0.1');
  assert.equal(none.status, 1); assert.equal(none.stdout, ''); assert.match(none.stderr, /no entry for version 0\.0\.1/);
});
