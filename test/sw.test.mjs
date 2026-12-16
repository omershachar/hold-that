// The service worker's rule for old caches, read from src/client/sw.js itself: a new build drops the builds before it, and keeps the speech model
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { VOICE_CACHE } from '../src/client/voicemodel.js';

const line = fs.readFileSync(new URL('../src/client/sw.js', import.meta.url), 'utf8').match(/^const stale = (k => .+);$/m);
const stale = new Function('CACHE', `return ${line[1]}`)('hold-that-new');

test('a new build drops the caches of the builds before it, under both names, and keeps its own', () => {
  assert.ok(stale('hold-that-old')); assert.ok(stale('battleroom-0123')); assert.ok(!stale('hold-that-new'));
});

test('the speech model Voice orders keeps outlives every release', () => {
  assert.ok(!stale(VOICE_CACHE), `${VOICE_CACHE} would be dropped by the next release`);
});
