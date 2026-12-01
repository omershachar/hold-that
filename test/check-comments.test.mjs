// The guard against code swallowed by a comment (tools/check-comments.mjs), and the repository passing it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { checkSource } from '../tools/check-comments.mjs';

const hits = src => checkSource(src).map(c => c.line);

test('a statement after a comment on the same line is found, and a note that only reads like prose is not', () => {
  assert.deepEqual(hits('a(); // the note b();\n'), [1]);
  assert.deepEqual(hits('x = 1;\ny = 2; // why it is two r.vn = r.hasN ? vn : 0;\n'), [2]);
  assert.deepEqual(hits('f(); // then const k = 3\n'), [1]);
  assert.deepEqual(hits('f(); // (the hand is drawn 0.45 m along it; see fury())\n'), []);
  assert.deepEqual(hits('// const w = createWorld(); step(w);   on a line of its own: an example\n'), []);
});

test('code meant as text goes in backticks, and a line can say it is deliberate', () => {
  assert.deepEqual(hits('f(); // as in `a(); b();`\n'), []);
  assert.deepEqual(hits('f(); // b(); comments: ok\n'), []);
});

test('slashes in strings, templates and regular expressions are not comments', () => {
  assert.deepEqual(hits('const u = "http://x"; g(u); /* a(); */ h();\n'), []);
  assert.deepEqual(hits('const t = `a // ${b("c // d();")} e();`; f();\n'), []);
  assert.deepEqual(hits('const r = /\\/\\/ x();/; s.replace(r, ""); // a note b();\n'), [1]);
});

test('src/, tools/ and test/ have no code swallowed by a comment', () => {
  assert.doesNotThrow(() => execFileSync(process.execPath, ['tools/check-comments.mjs', 'src', 'tools', 'test'], { encoding: 'utf8' }));
});
