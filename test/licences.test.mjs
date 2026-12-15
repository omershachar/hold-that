// The page bundles three.js and two fonts, and their licences ask that the licence travel with every copy. public/licenses/
// is copied into every build (the web page, the Docker image, the desktop app), so the texts there must be the packages' own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = p => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const SHIPPED = { 'three.txt': 'node_modules/three/LICENSE', 'big-shoulders-display.txt': 'node_modules/@fontsource/big-shoulders-display/LICENSE', 'ibm-plex-mono.txt': 'node_modules/@fontsource/ibm-plex-mono/LICENSE', 'hold-that.txt': 'LICENSE' };

test('every licence the build ships is the same text as the package it comes from', () => {
  for (const [file, from] of Object.entries(SHIPPED)) assert.equal(read(`public/licenses/${file}`), read(from), `public/licenses/${file} differs from ${from}: copy it again`);
});

test('every package the page imports is named in CREDITS.md, and every shipped licence has a file', () => {
  const credits = read('CREDITS.md'), main = read('src/client/main.js');
  for (const pkg of new Set([...main.matchAll(/^import '(@fontsource\/[^/']+)/gm)].map(m => m[1]))) assert.ok(credits.includes(pkg), `${pkg} is not in CREDITS.md`);
  assert.ok(credits.includes('[three](https://threejs.org)'), 'three is not in CREDITS.md');
  assert.deepEqual(fs.readdirSync(new URL('../public/licenses', import.meta.url)).sort(), Object.keys(SHIPPED).sort());
});
