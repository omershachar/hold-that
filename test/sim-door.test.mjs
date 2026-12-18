// One door into the sim: code outside src/sim/ imports from src/sim/index.js only, never from a file behind it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const DIRS = ['src', 'server', 'mcp', 'tools'];
// `from '../sim/x.js'`, `import('../sim/x.js')` or a bare `import '../sim/x.js'`, x anything but index
export const DEEP = /\b(?:from|import)\s*\(?\s*['"][^'"]*\bsim\/(?!index\.js['"])[^'"]+['"]/;

const files = (dir, out = []) => {
  for (const f of readdirSync(dir)) {
    if (f === 'node_modules' || f === 'sim') continue;
    const p = join(dir, f), s = statSync(p);
    if (s.isDirectory()) files(p, out); else if (/\.(m?js|cjs)$/.test(f)) out.push(p);
  }
  return out;
};

test('the matcher sees a deep import and lets index.js through', () => {
  assert.ok(DEEP.test("import { clamp } from '../sim/constants.js';"));
  assert.ok(DEEP.test("const m = await import('../src/sim/physics.js');"));
  assert.ok(!DEEP.test("import { clamp } from '../sim/index.js';"));
  assert.ok(!DEEP.test("import { x } from './simple.js';"));
});

test('nothing outside src/sim/ imports from behind src/sim/index.js', () => {
  const hits = [];
  for (const d of DIRS) for (const f of files(join(root, d))) {
    readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (DEEP.test(l)) hits.push(`${relative(root, f)}:${i + 1}: ${l.trim().slice(0, 100)}`); });
  }
  assert.deepEqual(hits, []);
});
