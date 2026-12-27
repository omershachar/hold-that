// The short: a 14 second joke film about the game (typed lines, little soldiers, one big card), drawn by tools/advert/short.html and filmed here frame by frame, with sounds made here too.
//   node tools/advert/short.cjs [--out clips/short] [--shot <picture of the game for the screen in it>] [--fps 30]        about a minute; needs ffmpeg. CHROME=<path> picks the browser
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process'), { chromium } = require('playwright');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, ROOT = path.join(__dirname, '../..');
const out = path.resolve(arg('--out', path.join(ROOT, 'clips/short'))), fps = +arg('--fps', 30), shot = path.resolve(arg('--shot', path.join(ROOT, 'desktop/art/kick.png'))), frames = path.join(out, 'frames');
// the sounds, as one wave: a tick is a short high blip, a cut a soft thump, the hit a low boom with a burst of noise. Its dice are seeded, so the film is the same every time
function wave(cues, secs, rate = 44100) {
  const n = Math.ceil(secs * rate), a = new Float32Array(n); let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
  const add = (at, len, fn) => { const i0 = Math.round(at * rate); for (let i = 0; i < len * rate && i0 + i < n; i++) a[i0 + i] += fn(i / rate); };
  for (const [at, kind] of cues) {
    if (kind === 'tick') { const f = 1500 + rnd() * 260; add(at, 0.05, t => Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 90) * 0.22 + rnd() * Math.exp(-t * 400) * 0.1); }
    else if (kind === 'cut') add(at, 0.25, t => Math.sin(2 * Math.PI * (110 - 150 * t) * t) * Math.exp(-t * 18) * 0.5);
    else if (kind === 'hit') add(at, 1.4, t => Math.sin(2 * Math.PI * (58 - 9 * t) * t) * Math.exp(-t * 3.2) * 0.8 + rnd() * Math.exp(-t * 14) * 0.35 + Math.sin(2 * Math.PI * 440 * t) * Math.exp(-t * 5) * 0.08);
  }
  const b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, a[i])) * 32767), 44 + i * 2); return b;
}
(async () => {
  fs.rmSync(frames, { recursive: true, force: true }); fs.mkdirSync(frames, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined }), page = await browser.newPage({ viewport: { width: 896, height: 504 } });
  await page.goto('file://' + path.join(__dirname, 'short.html')); if (fs.existsSync(shot)) await page.evaluate(src => window.setShot(src), 'data:image/' + (shot.endsWith('.jpg') ? 'jpeg' : 'png') + ';base64,' + fs.readFileSync(shot).toString('base64'));
  const secs = await page.evaluate(() => window.LENGTH), cues = await page.evaluate(() => window.CUES), n = Math.round(secs * fps), c = page.locator('#c');
  for (let i = 0; i < n; i++) { await page.evaluate(t => window.frame(t), i / fps); await c.screenshot({ path: path.join(frames, String(i).padStart(4, '0') + '.png') }); }
  await browser.close(); fs.writeFileSync(path.join(out, 'sound.wav'), wave(cues, secs));
  const mp4 = path.join(out, 'hold-that-short.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(frames, '%04d.png'), '-i', path.join(out, 'sound.wav'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'slow', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', mp4]);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', mp4, '-vf', `fps=${(24 / secs).toFixed(4)},scale=448:-1,tile=6x4`, '-frames:v', '1', path.join(out, 'sheet.jpg')]);
  fs.rmSync(frames, { recursive: true, force: true }); console.log(`${mp4}  ${n} frames, ${secs} s; sheet.jpg beside it`);
})().catch(e => { console.error(e); process.exit(1); });
