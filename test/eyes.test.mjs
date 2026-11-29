// mise run eyes: the part with no command in it, which turns what was collected into the lines a terminal shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eyesLines, checksState } from '../tools/eyes.mjs';

const full = {
  build: { version: '1.2.0', protocol: 10, commit: 'abc1234', branch: 'main', clean: true, lastTag: 'v1.1.0', mainAhead: 3 },
  live: { running: true, port: 8790, version: '1.1.0', health: 'healthy', since: 'Up 2 hours', rooms: 1, clients: 2, share: false, behind: true, statusPage: true },
  github: { pulls: [{ number: 7, title: 'A change', checks: 'passing' }], runs: [{ name: 'CI', branch: 'main', result: 'success' }], release: { tag: 'v1.1.0', date: '2026-11-29', assets: 5 },
    issues: Array.from({ length: 43 }, (_, i) => ({ number: i + 1, title: `Issue ${i + 1} ${'long '.repeat(40)}` })) },
  sizes: { built: true, pageBytes: 1_900_000, unitTestFiles: 26, browserSuites: 9 },
};

test('every part is named in plain words, and a live game older than the checkout is called behind', () => {
  const t = eyesLines(full, 100).join('\n');
  for (const s of ['version     1.2.0', 'protocol    10', 'abc1234 on main, the tree is clean', 'v1.1.0, main is 3 commits ahead of it', 'running v1.1.0, healthy, up 2 hours', '2 clients, 1 room', 'BEHIND: it runs v1.1.0, this checkout is v1.2.0',
    '#7  A change  checks passing', 'CI  main  success', 'v1.1.0  2026-11-29  5 assets', '1.90 MB in dist/assets', '26 unit test files, 9 browser suites']) assert.ok(t.includes(s), s);
});

test('issues stop at forty with a count of the rest, and no line is wider than the terminal', () => {
  const lines = eyesLines(full, 100);
  assert.equal(lines.filter(l => /^\s+#\d+\s+Issue/.test(l)).length, 40); assert.ok(lines.includes('    and 3 more'));
  for (const l of lines) assert.ok(l.length <= 100, l);
});

test('what could not be read is "not known", and a part of GitHub that did not answer is "not reachable", never a guess', () => {
  const t = eyesLines({ build: { version: null, protocol: null, commit: null, branch: null, clean: null, lastTag: null, mainAhead: null }, live: null,
    github: { pulls: null, runs: null, release: null, issues: null }, sizes: { built: false, pageBytes: null, unitTestFiles: null, browserSuites: null } }).join('\n');
  assert.equal(t.match(/not reachable/g).length, 4); assert.ok(t.includes('version     not known') && t.includes('state       not known') && t.includes('not built here'));
  assert.ok(!/undefined|null|NaN/.test(t), t);
  assert.ok(eyesLines({ ...full, live: { running: false, port: 8790 } }).includes('  state       not running'));
});

test('a pull request with one failed check is failing, one still running is running, and none is none', () => {
  assert.equal(checksState([{ conclusion: 'SUCCESS' }, { conclusion: 'FAILURE' }]), 'failing'); assert.equal(checksState([{ conclusion: 'SUCCESS' }, { status: 'IN_PROGRESS', conclusion: '' }]), 'running');
  assert.equal(checksState([{ conclusion: 'SUCCESS' }, { state: 'SUCCESS' }, { conclusion: 'SKIPPED' }]), 'passing'); assert.equal(checksState([]), 'none'); assert.equal(checksState(undefined), null);
});
