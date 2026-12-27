import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { changed, check, marks, sizeOf } from '../tools/itch-page.mjs';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'itch');
const copy = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'itch-page-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); fs.cpSync(DIR, d, { recursive: true }); return d; };
const edit = (d, f) => { const at = path.join(d, 'page.json'), p = JSON.parse(fs.readFileSync(at, 'utf8')); f(p); fs.writeFileSync(at, JSON.stringify(p)); };

test('the itch.io page in the repository is inside the rules of itch', () => assert.deepEqual(check(DIR), []));

test('the size of a PNG, a GIF and a JPEG is read from the file itself', () => {
  const s = f => sizeOf(fs.readFileSync(path.join(DIR, 'media', f)));
  assert.deepEqual(s('cover.png'), [630, 500]); assert.deepEqual(s('1-hold-that.jpg'), [1600, 900]); assert.equal(s('hand.gif')[0] >= 480, true); assert.equal(sizeOf(Buffer.from('not a picture at all, only words')), null);
});

test('a page that breaks a rule is told which one', t => {
  const d = copy(t); edit(d, p => { p.tags.push('one-too-many'); p.screenshots = p.screenshots.slice(0, 2); p.cover = 'media/1-hold-that.jpg'; p.video = 'https://example.com/film'; p.short_text = 'Hold That is a game'; });
  const said = check(d).join('\n'); for (const w of ['cover is 1600 x 900', '2 screenshots', 'at most 10', 'YouTube or Vimeo', 'repeats the title']) assert.match(said, new RegExp(w));
});

test('a picture changed under the same name is a change to the page, and nothing else is', t => {
  const d = copy(t), was = marks(d); assert.deepEqual(changed(marks(d), was), []);
  fs.appendFileSync(path.join(d, 'media', 'hand.gif'), 'x'); assert.deepEqual(changed(marks(d), was), ['description']);
  edit(d, p => { p.short_text = 'Other words'; }); assert.deepEqual(changed(marks(d), was), ['short_text', 'description']);
});
