import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NEWS } from '../src/client/news.js';
import { released, has, fileUrl, pageUrl, detect, STEPS, picture, NO_RELEASE, FILES } from '../src/client/downloads.js';
import { WORDS } from '../src/client/words.js';

test('the list is every version of What\'s new that has a release, newest first, and the newest one is there', () => {
  const l = released(NEWS); assert.equal(l[0].v, NEWS[0].v);
  assert.ok(l.every(n => !NO_RELEASE.includes(n.v) && parseInt(n.v.split('.')[1]) >= 30));
  assert.ok(NO_RELEASE.every(v => NEWS.some(n => n.v === v)), 'a version named as having no release is one of the news');
});
test('files carry the names the release workflow gives them, and a Mac one only from the first version that had one', () => {
  assert.equal(fileUrl('win', '0.68.0'), 'https://github.com/omershachar/hold-that/releases/download/v0.68.0/HoldThat-0.68.0-win-x64.exe');
  assert.equal(fileUrl('mac', '0.68.0').split('/').pop(), 'HoldThat-0.68.0-mac-arm64.dmg');
  assert.equal(pageUrl('0.68.0'), 'https://github.com/omershachar/hold-that/releases/tag/v0.68.0');
  assert.ok(has('mac', '0.37.0') && !has('mac', '0.36.0') && has('win', '0.30.0') && !has('win', '0.29.0') && !has('win', '0.61.0'));
  assert.ok(Object.keys(FILES).every(k => FILES[k].name('1.2.3').includes('1.2.3')));
});
test('the system comes from the browser\'s words: a phone and an iPad are none of the three', () => {
  assert.equal(detect('Mozilla/5.0 (Windows NT 10.0; Win64; x64)').sys, 'win');
  assert.equal(detect('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0).sys, 'mac');
  assert.equal(detect('Mozilla/5.0 (X11; Linux x86_64)').sys, 'linux');
  assert.equal(detect('Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile').phone, true);
  assert.equal(detect('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5).phone, true);
});
test('every guide step has a sentence and a picture', () => {
  for (const [k, steps] of Object.entries(STEPS)) { assert.equal(steps.length, WORDS.downloads.steps[k].length, k); assert.ok(steps.length >= 3 && steps.length <= 5); for (const [t, i, p] of steps) assert.ok(t && WORDS.downloads.steps[k][i] && picture(p).startsWith('<svg'), `${k} ${i}`); }
});
