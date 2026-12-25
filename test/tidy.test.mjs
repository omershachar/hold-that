// The clean-up list (tools/tidy.mjs): what it calls unused, and what it must not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readCode, unusedExports, unusedFiles, copies } from '../tools/tidy.mjs';

test('an export nobody names is unused, one only a test names is said apart, and a name in a comment is no use', () => {
  const files = {
    'src/a.js': "export const used = 1, alone = [1, 2], tested = f(3, 'x,y = 2');\n// (tidy: keep kept: a reason)\nexport const kept = 1;\nexport function self() { return self; }\n",
    'src/b.js': "import { used } from './a.js'; // alone\n// alone is gone\nuse(used);",
    'test/a.test.mjs': "import { tested } from '../src/a.js'; tested;",
  };
  assert.deepEqual(unusedExports(files), { nowhere: ['src/a.js: alone'], tests: ['src/a.js: tested'] });
  assert.deepEqual(unusedFiles(files), ['src/b.js']);
});

test('the same lines in two files are found once, whole, and a few short ones are not', () => {
  const long = Array.from({ length: 6 }, (_, i) => `const row${i} = '${'x'.repeat(60)}';`).join('\n');
  assert.deepEqual(copies({ 'src/a.js': 'one();\n' + long, 'src/b.js': long + '\ntwo();', 'src/c.js': '}\n}\n}\n}' }), [{ lines: 6, a: 'src/a.js:2', b: 'src/b.js:1' }]);
});

test('nothing in the game is unused: an export nothing names is deleted, or says in its file why it is kept', () => {
  const files = readCode(fileURLToPath(new URL('..', import.meta.url))); assert.deepEqual(unusedExports(files).nowhere, []); assert.deepEqual(unusedFiles(files), []);
});
