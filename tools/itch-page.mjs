#!/usr/bin/env node
// The page on itch.io, kept in itch/: page.json (every field of its Edit form), page.html (its text) and media/. itch has no documented way to change a page's text or pictures from a program, so this says what to
// change by hand: `node tools/itch-page.mjs` checks the folder against itch's rules and lists what differs from what was last put on the page; `--applied` writes down that the page now has all of it.
// `mise run itch-page` runs it. No network but butler's, and butler only reads here.
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';

export const RULES = { tags: 10, shots: [3, 5], cover: [630, 500], picture: 3e6, short: 100 }; // tags, shots and cover are the Edit form's own words. picture: about 3 MB is what creators report, not a number of itch's docs. short: ours

// width and height of a PNG, a GIF or a JPEG, from its bytes; null for anything else
export function sizeOf(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.length > 10 && b.toString('latin1', 0, 3) === 'GIF') return [b.readUInt16LE(6), b.readUInt16LE(8)];
  if (b.length > 4 && b.readUInt16BE(0) === 0xffd8) for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) return null; const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2); }
  return null;
}
const picsIn = html => [...html.matchAll(/<img[^>]*\bsrc="([^"]+)"/g)].map(m => m[1]);

// what is wrong with a page folder, as sentences; an empty list when nothing is
export function check(dir) {
  const bad = [], p = JSON.parse(fs.readFileSync(path.join(dir, 'page.json'), 'utf8')), html = fs.readFileSync(path.join(dir, p.description), 'utf8');
  const pic = f => { const at = path.join(dir, f); if (!f.startsWith('media/') || !fs.existsSync(at)) { bad.push(`${f} is not in the folder`); return null; } const b = fs.readFileSync(at), s = sizeOf(b); if (!s) bad.push(`${f} is not a PNG, a GIF or a JPEG`); if (b.length > RULES.picture) bad.push(`${f} is ${(b.length / 1e6).toFixed(1)} MB, over ${RULES.picture / 1e6}`); return s; };
  const c = pic(p.cover); if (c && (c[0] !== RULES.cover[0] || c[1] !== RULES.cover[1])) bad.push(`the cover is ${c.join(' x ')}, not ${RULES.cover.join(' x ')}`);
  for (const f of [p.banner, p.play_background, ...p.screenshots, ...picsIn(html)]) pic(f);
  if (p.screenshots.length < RULES.shots[0] || p.screenshots.length > RULES.shots[1]) bad.push(`${p.screenshots.length} screenshots: itch asks for ${RULES.shots.join(' to ')}`);
  if (p.tags.length > RULES.tags || new Set(p.tags).size !== p.tags.length) bad.push(`the tags must be at most ${RULES.tags}, each once`);
  if (p.tags.includes(p.genre.toLowerCase()) || p.tags.some(t => t.replace(/-/g, ' ') === p.title.toLowerCase())) bad.push('a tag repeats the genre or the title');
  if (!p.short_text || p.short_text.length > RULES.short || p.short_text.toLowerCase().includes(p.title.toLowerCase())) bad.push(`the short text is missing, over ${RULES.short} letters, or repeats the title`);
  if (!p.ai || !p.ai.statement) bad.push('the AI disclosure is missing');
  if (p.video && !/^https:\/\/(www\.)?(youtube\.com|youtu\.be|vimeo\.com)\//.test(p.video)) bad.push('the video must be a YouTube or Vimeo link');
  if (/<script|<style|\son\w+=/i.test(html)) bad.push('the text holds a script or a style, which itch takes out');
  if (picsIn(html).length !== [...html.matchAll(/<img[^>]*\balt="[^"]+"/g)].length) bad.push('a picture in the text has no words for who cannot see it');
  return bad;
}
// every field with a mark of its content: a picture's is its bytes, not its name, and the text's covers the pictures in it
export function marks(dir) {
  const p = JSON.parse(fs.readFileSync(path.join(dir, 'page.json'), 'utf8')), out = {}, sha = (...xs) => { const h = createHash('sha256'); for (const x of xs) h.update(x); return h.digest('hex').slice(0, 12); }, read = f => fs.readFileSync(path.join(dir, f));
  for (const [k, v] of Object.entries(p)) if (k !== 'page' && k !== 'edit') out[k] = k === 'description' ? sha(read(v), ...picsIn(read(v).toString()).map(read)) : ['cover', 'banner', 'play_background'].includes(k) ? sha(read(v)) : k === 'screenshots' ? sha(...v.map(read)) : sha(JSON.stringify(v));
  return out;
}
export const changed = (now, was) => Object.keys(now).filter(k => now[k] !== was[k]);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), dir = path.join(root, 'itch'), at = path.join(dir, 'applied.json'), p = JSON.parse(fs.readFileSync(path.join(dir, 'page.json'), 'utf8')), version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
  const bad = check(dir); for (const b of bad) console.log('FAIL  ' + b); if (bad.length) process.exit(1); console.log("ok    the page is inside itch's rules");
  if (process.argv.includes('--applied')) { fs.writeFileSync(at, JSON.stringify(marks(dir), null, 2) + '\n'); console.log('ok    written down: the page has all of it. Commit itch/applied.json'); process.exit(0); }
  const list = changed(marks(dir), JSON.parse(fs.readFileSync(at, 'utf8'))); console.log(list.length ? `todo  on ${p.edit} change: ${list.join(', ')}. Then: mise run itch-page --applied` : 'ok    the page has all of it');
  let rows = null; try { rows = execFileSync('butler', ['status', p.page], { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { }
  if (!rows) console.log('skip  the builds: butler is not here, or not signed in');
  else for (const c of ['html5', 'windows']) { const r = rows.split('\n').find(l => l.includes(`| ${c} `)), v = r && (r.match(/\d+\.\d+\.\d+/) || [])[0]; console.log(v === version ? `ok    ${c} is ${v}` : `todo  ${c} is ${v || 'missing'}, the game is ${version}: mise run itch --push`); }
}
