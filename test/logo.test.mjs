// The mark (src/client/logo.js) and the icon files drawn from it by tools/icons.cjs (`mise run icons`).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LOGO_MARK, LOGO_DRAWING, LOGO_SMALL, LOGO_TINY } from '../src/client/logo.js';

const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url));
const ice = read('src/client/style.css').toString().match(/--ice:\s*(#[0-9a-f]+)/i)[1];

test('the mark takes its ice from the style sheet\'s token, and writes no colour of its own but the posts\' white', () => {
  for (const s of [LOGO_DRAWING, LOGO_SMALL, LOGO_TINY]) { assert.match(s, /var\(--ice\)/); assert.deepEqual([...new Set(s.match(/#[0-9a-f]+/gi))], ['#fff']); }
  assert.match(LOGO_MARK, /^<svg viewBox="0 0 64 64" aria-hidden="true">/); assert.ok(LOGO_MARK.includes(LOGO_DRAWING));
});

test('the page\'s icon is the mark as it is drawn now: after a change to the mark, mise run icons', () => {
  assert.ok(read('public/icons/icon.svg').toString().includes(LOGO_DRAWING.replaceAll('var(--ice)', ice)), 'public/icons/icon.svg is behind src/client/logo.js');
});

test('every PNG is the size its name says, and the .ico holds the sizes Windows asks for', () => {
  for (const f of fs.readdirSync(new URL('../public/icons', import.meta.url)).filter(f => f.endsWith('.png'))) { const b = read(`public/icons/${f}`), n = +f.match(/(\d+)\.png$/)[1]; assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [n, n], f); }
  const ico = read('public/icons/icon.ico'), sizes = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico[6 + 16 * i] || 256);
  for (const n of [16, 32, 48, 256]) assert.ok(sizes.includes(n), `icon.ico has no ${n}`);
  const last = 6 + 16 * (sizes.length - 1); assert.equal(ico.readUInt32LE(last + 12) + ico.readUInt32LE(last + 8), ico.length, 'its last picture ends where the file does');
});
