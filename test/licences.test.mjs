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

// Voice orders' recogniser and its model are Apache-2.0, and neither package carries the licence's text: vosk.txt names both and holds the
// licence's own terms, the same words as another Apache-2.0 package the repository installs (whose copy has Windows line ends: compared without them)
test('the voice orders licence names the recogniser and its model and holds the Apache 2.0 terms', () => {
  const v = read('public/licenses/vosk.txt'), apache = read('node_modules/playwright/LICENSE').replace(/\r\n/g, '\n'), end = 'END OF TERMS AND CONDITIONS';
  assert.ok(v.includes('@lichess-org/vosk-browser') && v.includes('vosk-model-small-en-us-0.15'));
  assert.ok(v.endsWith(apache.slice(0, apache.indexOf(end) + end.length) + '\n'), 'the terms are Apache 2.0\'s own');
});

test('every font the page imports has its licence in public/licenses, and nothing else is there', () => {
  const main = read('src/client/main.js');
  for (const pkg of new Set([...main.matchAll(/^import '@fontsource\/([^/']+)/gm)].map(m => m[1]))) assert.ok(SHIPPED[`${pkg}.txt`], `@fontsource/${pkg} is imported but its licence is not shipped`);
  assert.deepEqual(fs.readdirSync(new URL('../public/licenses', import.meta.url)).sort(), [...Object.keys(SHIPPED), 'guns.txt', 'particles.txt', 'gun-moves.txt', 'vosk.txt', 'teaser.txt'].sort());
});

test('the gun models say whose they are and that they are in the public domain', () => {
  const g = read('public/licenses/guns.txt'); assert.ok(g.includes('Quaternius') && g.includes('CC0 1.0') && g.includes('https://creativecommons.org/publicdomain/zero/1.0/'));
});

// the teaser's radio voices come from a model trained on LibriTTS-R, CC BY 4.0: the attribution and the licence's address travel with the film
test('the teaser names where its voices come from and that they are CC BY 4.0', () => {
  const t = read('public/licenses/teaser.txt'); assert.ok(t.includes('LibriTTS-R') && t.includes('CC BY 4.0') && t.includes('https://creativecommons.org/licenses/by/4.0/') && t.includes('teaser/teaser.mp4'));
});
