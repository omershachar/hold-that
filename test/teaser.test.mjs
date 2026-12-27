// A teaser in the menu: the hat on the title is there for a new player, goes once its film is watched, and the Settings switch brings it back.
// The page itself (index.html) is read for what it carries: the main menu as it was, one line over the film, and a film not fetched on load.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SET } from '../src/client/settings.js';
import { teaserShown, teaserWatched, TEASER_SRC } from '../src/client/teaser.js';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('a new player has the hat on the title', () => {
  assert.equal(SET.teaser, 1); assert.ok(teaserShown(SET));
});

test('watching the film hides the hat, and the switch turned back on shows it again', () => {
  const set = { ...SET }; teaserWatched(set); assert.equal(set.teaser, 0); assert.ok(!teaserShown(set));
  set.teaser = 1; assert.ok(teaserShown(set));
});

test('the main menu has its items in order, Mode and Map each with arrows either side, Run from the police and Playground on it, Sandbox and City under Training and the extras under Extras, and neither the gear (it is in the strip under the menu) nor the hat is one of them', () => {
  const nav = html.slice(html.indexOf('<nav class="menu" aria-label="Main menu">'), html.indexOf('</nav>'));
  const ids = [...nav.matchAll(/<button[^>]* id="(\w+)"/g)].map(m => m[1]);
  assert.deepEqual(ids, ['startBtn', 'modePrev', 'modesBtn', 'modeNext', 'mapPrev', 'mapBtn', 'mapNext', 'mpBtn', 'chaseBtn', 'playgroundBtn', 'trainMenu', 'firstBtn', 'trainBtn', 'practiceBtn', 'swordBtn', 'sandboxBtn', 'cityBtn', 'boardBtn', 'extrasMenu', 'aboutBtn', 'labBtn', 'giantsBtn']);
  assert.ok(!nav.includes('teaser')); assert.ok(!nav.includes('settingsBtn'));
});

test('the film screen has one line of words, and the film is not fetched until the hat is pressed', () => {
  const box = html.slice(html.indexOf('<div id="teaser"'), html.indexOf('</div>', html.indexOf('<div id="teaser"')));
  const words = box.replace(/<span class="vh"[^>]*>[^<]*<\/span>/g, '').replace(/<[^>]+>/g, ' ').trim().split(/\s{2,}/).filter(Boolean);
  assert.deepEqual(words, ['It has been spotted.']);
  assert.match(box, /<video id="teaserFilm" playsinline preload="none"><\/video>/);
  assert.ok(fs.existsSync(new URL(`../public/${TEASER_SRC}`, import.meta.url)), 'the film ships in public/');
  assert.ok(fs.statSync(new URL(`../public/${TEASER_SRC}`, import.meta.url)).size <= 8 * 1024 * 1024, 'the film stays under 8 MB');
});
