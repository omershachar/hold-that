import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { WORDS } from '../src/client/words.js';
import { creditLists } from '../src/client/credits.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('the Credits page names the owner first, at its head, and the strip under the main menu names him before anything else', () => {
  const L = creditLists(WORDS); assert.equal(L.owner, 'Omer Shachar');
  const strip = html.slice(html.indexOf('<div class="title-strip">'), html.indexOf('</div>', html.indexOf('<div class="title-strip">')));
  assert.ok(strip.indexOf('credits.owner') > 0 && strip.indexOf('credits.owner') < strip.indexOf('id="creditsBtn"'), 'the owner comes before the Credits button');
  assert.ok(strip.indexOf('id="creditsBtn"') < strip.indexOf('id="helpBtn"'));
});

test('every licence the Credits page links to is a file the build carries', () => {
  const L = creditLists(WORDS);
  for (const r of [...L.people, ...L.built]) { assert.ok(r.who && r.what); if (r.href) assert.ok(existsSync(new URL(`../public/${r.href}`, import.meta.url)), r.href); }
  assert.ok(existsSync(new URL('../public/licenses/hold-that.txt', import.meta.url)));
});

test('every licence text the game ships is credited on the page', () => {
  const linked = new Set(creditLists(WORDS).built.map(r => r.href).filter(Boolean));
  for (const f of ['three', 'guns', 'gun-moves', 'particles', 'big-shoulders-display', 'vosk', 'teaser']) assert.ok(linked.has(`licenses/${f}.txt`), f);
});

test('every contributor is the same kind of row: a picture or an initial, a name and what they gave, the owner the first of them with a link to the owner\'s page', () => {
  const P = creditLists(WORDS).people;
  assert.equal(P[0].who, WORDS.credits.owner); assert.equal(P[0].page, 'https://github.com/omershachar'); assert.ok(existsSync(new URL(`../public/${P[0].pic}`, import.meta.url)));
  for (const r of P) { assert.ok(r.who && r.what); assert.ok(r.pic ? existsSync(new URL(`../public/${r.pic}`, import.meta.url)) : r.initial.length === 1, r.who); }
  const page = html.slice(html.indexOf('<div id="credits"'), html.indexOf('<div id="help"'));
  assert.ok(!page.includes('cr-owner'), 'no block of the owner\'s own above the contributors');
});
