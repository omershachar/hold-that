// The page bundles three.js and two fonts, and their licences ask that the licence travel with every copy. public/licenses/
// is copied into every build (the web page, the Docker image, the desktop app), so the texts there must be the packages' own.
// The list of what ships and why is the wiki's Credits page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = p => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const SHIPPED = { 'three.txt': 'node_modules/three/LICENSE', 'big-shoulders-display.txt': 'node_modules/@fontsource/big-shoulders-display/LICENSE', 'ibm-plex-mono.txt': 'node_modules/@fontsource/ibm-plex-mono/LICENSE', 'hold-that.txt': 'LICENSE' };

test('every licence the build ships is the same text as the package it comes from', () => {
  for (const [file, from] of Object.entries(SHIPPED)) assert.equal(read(`public/licenses/${file}`), read(from), `public/licenses/${file} differs from ${from}: copy it again`);
});

test('every font the page imports has its licence in public/licenses, and nothing else is there', () => {
  const main = read('src/client/main.js');
  for (const pkg of new Set([...main.matchAll(/^import '@fontsource\/([^/']+)/gm)].map(m => m[1]))) assert.ok(SHIPPED[`${pkg}.txt`], `@fontsource/${pkg} is imported but its licence is not shipped`);
  assert.deepEqual(fs.readdirSync(new URL('../public/licenses', import.meta.url)).sort(), Object.keys(SHIPPED).sort());
});
