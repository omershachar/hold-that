#!/usr/bin/env node
// A clip of a bot battle, to see how the game looks and moves: `mise run clip`. The page's clock is faked and moved one
// frame at a time, so the clip plays at true game speed however slowly this machine draws (software rendering manages
// about one frame a second at top quality). Writes <out>/<name>.mp4, contact sheets a reviewer or an agent can read
// frame by frame (<name>-overview.jpg and one <name>-<shot>.jpg a shot), and <out>/index.html to watch them from.
//
//   node tools/clip.cjs <url> [--mode tdm] [--seconds 20] [--shots wide,chase,close,fp] [--name x] [--out clips]
//   node tools/clip.cjs --serve [--out clips] [--host <address>] [--port 8899] [--hours 6]   serve the folder, then stop
//
// Shots: wide (the room, orbiting), chase (behind the fastest bot), close (round one bot at 4 m: limbs and poses),
// fp (the player's own view with the HUD; the player stands still), sign (beside the soldier who signed last: the arm and the light of sim/signs.js). Outside shots hide the HUD.
// --skip s: the battle runs that many seconds, undrawn, before the clip starts (bots sign once they have picked enemies and stars).
const fs = require('fs'), path = require('path'), http = require('http'), { execFileSync } = require('child_process');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d; };
const OUT = path.resolve(arg('--out', 'clips')), FPS = 30;

function serve() {
  const tail = (() => { try { return JSON.parse(execFileSync('tailscale', ['status', '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { return null; } })();
  // the tailnet's address when there is one, so the clips are not on any other network; else this machine only
  const host = arg('--host', tail && tail.BackendState === 'Running' && tail.TailscaleIPs ? tail.TailscaleIPs[0] : '127.0.0.1'), port = +arg('--port', 8899), hours = +arg('--hours', 6);
  const name = host !== '127.0.0.1' && tail && tail.Self && tail.Self.DNSName ? tail.Self.DNSName.replace(/\.$/, '') : host;
  const TYPES = { '.html': 'text/html; charset=utf-8', '.mp4': 'video/mp4', '.jpg': 'image/jpeg' };
  http.createServer((req, res) => {
    const f = path.join(OUT, path.basename(decodeURIComponent(req.url.split('?')[0])) || 'index.html');
    fs.stat(f, (e, st) => { if (e || !st.isFile()) { res.writeHead(404); return res.end(); }
      // byte ranges, so the video can be scrubbed
      const h = { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-store' }, m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
      if (m) { const a = m[1] ? +m[1] : 0, b = m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1; res.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${st.size}`, 'content-length': b - a + 1 }); fs.createReadStream(f, { start: a, end: b }).pipe(res); }
      else { res.writeHead(200, { ...h, 'content-length': st.size }); fs.createReadStream(f).pipe(res); } });
  }).listen(port, host, () => console.log(`http://${name}:${port}/   (for ${hours} h, or until Ctrl-C)`));
  setTimeout(() => process.exit(0), hours * 3600e3);
}

// the page that lists every clip in the folder, newest first
function index() {
  // a folder that holds a page of its own (a report served with --out) keeps it: only a page this wrote is written again
  try { if (!fs.readFileSync(path.join(OUT, 'index.html'), 'utf8').includes('<title>Hold That clips</title>')) return; } catch { }
  const clips = fs.readdirSync(OUT).filter(f => f.endsWith('.mp4')).map(f => ({ f, t: fs.statSync(path.join(OUT, f)).mtimeMs })).sort((a, b) => b.t - a.t);
  const note = f => { try { return fs.readFileSync(path.join(OUT, f.replace(/\.mp4$/, '.txt')), 'utf8'); } catch { return ''; } };
  fs.writeFileSync(path.join(OUT, 'index.html'), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hold That clips</title>
<style>body{margin:0;background:#0b0e14;color:#cfd6e4;font:15px system-ui;padding:16px}video,img{width:100%;max-width:1280px;display:block;margin:0 auto 8px}p,h2{max-width:1280px;margin:8px auto}h2{font-size:17px;margin-top:28px}a{color:#8ab4ff}</style>
${clips.map(({ f }, i) => `<h2>${f}</h2><video src="${f}" controls muted loop playsinline${i ? ' preload="none"' : ' autoplay'}></video><p>${note(f)} <a href="${f.replace(/\.mp4$/, '-overview.jpg')}">frames</a></p>`).join('\n') || '<p>No clips yet: mise run clip</p>'}
<p>Paused, the , and . keys step one frame (Chrome).</p>`);
}

// Pause the page's faked clock so that every step of it draws one frame. The caller holds the world first
// (setManual(true)) and lets it go after: otherwise the battle runs on by itself while the browser fights a busy machine
// for the processor, and the scene starts late. tools/advert/film.cjs uses this too.
async function holdClock(page, fps = FPS) {
  const drawn = () => page.evaluate(() => { if (window.__drawn === undefined) { window.__drawn = 0; const count = () => { window.__drawn++; requestAnimationFrame(count); }; requestAnimationFrame(count); } return window.__drawn; });
  await drawn();
  await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 120000)); // far enough ahead that a busy machine cannot have passed it already
  // after the jump the page may not draw for a while of its own clock: run that out in big steps (the world is held), then make sure small steps draw
  for (let k = 0, d0 = await drawn(); ; k++) { await page.clock.runFor(1000); if (await drawn() > d0) break; if (k > 900) throw new Error('the page never drew'); }
  for (let k = 0, d0 = await drawn(); ; k++) { await page.clock.runFor(1000 / fps); if (await drawn() >= d0 + 3) break; if (k > 900) throw new Error('the page stopped drawing'); }
}

async function record() {
  const url = argv[0], mode = arg('--mode', 'tdm'), seconds = Math.max(2, +arg('--seconds', 20)), shots = arg('--shots', 'wide,chase,close,fp').split(',').filter(Boolean);
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, ''), name = arg('--name', `${mode}-${stamp}`), frames = path.join(OUT, `.${name}-frames`), N = Math.round(seconds * FPS);
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { console.error('a clip needs ffmpeg on the PATH (apt install ffmpeg)'); process.exit(2); }
  fs.mkdirSync(frames, { recursive: true });
  const { chromium } = require('playwright'), { ARGS } = require('./e2e-lib.cjs');
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ARGS });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  page.setDefaultTimeout(180000); // the first frame at top quality compiles every shader: half a minute with no GPU
  page.on('pageerror', e => console.log('page error:', e.message));
  await page.clock.install();
  await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 120000 });
  await page.addStyleTag({ content: 'html.clip-outside body > :not(#c) { visibility: hidden !important; }' });
  const skip = +arg('--skip', 0);
  const info = await page.evaluate(([mode, skip]) => {
    const b = __holdthat; b.GFX.auto = false; try { b.applyQuality(b.QUALITY.length - 1, 'clip'); } catch { } b.startBattle(/^\d+$/.test(mode) ? +mode : mode, { side: 0 }); b.skipIntro(); b.setManual(true); if (skip > 0) { b.step(Math.round(skip * 60)); b.world.events.length = 0; }
    const V = b.THREE.Vector3, st = { id: -1, cam: null, since: 0, kind: '' };
    const alive = s => !s.full && !s.dormant && s !== b.player;
    // whoever is moving fastest, kept for six seconds or until they are out, so a shot follows one body through what it does
    const pick = (w, t) => { const c = w.soldiers.filter(alive).sort((x, y) => y.vel.length() - x.vel.length()), s = c[0] || w.soldiers[0]; st.id = s.id; st.since = t; return s; };
    window.__shot = (kind, t) => {
      document.documentElement.classList.toggle('clip-outside', kind !== 'fp');
      if (kind === 'fp') { b.freecam(null); return 'first person'; }
      const w = b.world; let s = w.soldiers[st.id]; if (!s || !alive(s) || t - st.since > 6 || st.kind !== kind) s = pick(w, t);
      let p, look = s.pos.clone();
      if (kind === 'sign') { // the newest sign: from 5 m to the side of the signer, looking between him and what he shows
        let g = null; for (const m of w.soldiers) if (m.fxSign && (!g || m.fxSign.t > g.fxSign.t)) g = m;
        if (g) { s = g; st.id = g.id; st.since = t; const aim = g.fxSign.aim, at = aim ? (aim.c || aim.rpos || aim.pos) : null; look = at ? g.pos.clone().lerp(at, Math.min(0.5, 6 / Math.max(1, g.pos.distanceTo(at)))) : g.pos.clone();
          const side = new V(0, 1, 0).cross(at ? at.clone().sub(g.pos) : g.fwd.clone()); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); p = g.pos.clone().addScaledVector(side.normalize(), 5).add(new V(0, 1.2, 0)).addScaledVector(look.clone().sub(g.pos).normalize(), -2.5); } }
      if (p) { /* placed */ } else if (kind === 'wide') { const c = new V(); w.soldiers.forEach(m => c.add(m.pos)); c.multiplyScalar(1 / w.soldiers.length); const a = t * 0.25; p = new V(c.x + Math.cos(a) * 42, c.y + 14, c.z + Math.sin(a) * 42); look = c; }
      else if (kind === 'chase') { const d = s.vel.length() > 0.5 ? s.vel.clone().normalize() : s.fwd.clone(); p = s.pos.clone().addScaledVector(d, -7).add(new V(0, 2, 0)); }
      else { const a = t * 0.4; p = s.pos.clone().add(new V(Math.cos(a) * 4, 0.8, Math.sin(a) * 4)); }
      // the chase camera eases after its place, except across a cut. The close one is rigid, so the body stays the same size however fast it goes
      st.cam = st.cam && kind === 'chase' && st.kind === kind && st.cam.distanceTo(p) < 15 ? st.cam.lerp(p, 0.25) : p.clone(); st.kind = kind;
      b.freecam(st.cam.toArray(), look.toArray()); return `${kind}, soldier ${s.id} at ${s.vel.length().toFixed(1)} m/s`;
    };
    return { quality: b.GFX.level, soldiers: b.world.soldiers.length, version: document.title };
  }, [mode, skip]);
  await holdClock(page);
  const tick0 = await page.evaluate(() => { __holdthat.setManual(false); return __holdthat.world.tick; }); console.log(`the clip starts at tick ${tick0} of the battle`);
  const per = Math.floor(N / shots.length), t0 = Date.now(); let k = 0; const cuts = [];
  for (const kind of shots) { cuts.push([kind, k]); for (let i = 0; i < per; i++, k++) {
    const note = await page.evaluate(([kind, t]) => window.__shot(kind, t), [kind, k / FPS]);
    await page.clock.runFor(1000 / FPS);
    await page.screenshot({ path: path.join(frames, `f${String(k).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 88 });
    if (k % 30 === 0) console.log(`${String(k).padStart(4)}/${per * shots.length}  ${note}  (${Math.round((Date.now() - t0) / 1000)} s)`);
  } }
  const end = await page.evaluate(() => ({ tick: __holdthat.world.tick, time: +__holdthat.world.time.toFixed(1), score: __holdthat.world.score || null }));
  console.log(`${end.tick - tick0} ticks in ${k} frames (true speed is ${k * 2})`);
  await browser.close();
  const ff = a => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]), src = path.join(frames, 'f%05d.jpg'), base = path.join(OUT, name);
  ff(['-framerate', String(FPS), '-i', src, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', `${base}.mp4`]);
  // contact sheets: the whole clip in twelve frames, then each shot in twelve frames of its own
  ff(['-i', src, '-vf', `select='not(mod(n\\,${Math.max(1, Math.floor(k / 12))}))',scale=480:-1,tile=4x3`, '-frames:v', '1', '-q:v', '4', `${base}-overview.jpg`]);
  for (const [kind, at] of cuts) ff(['-start_number', String(at), '-i', src, '-vf', `select='lt(n\\,${per})*not(mod(n\\,${Math.max(1, Math.ceil(per / 12))}))',scale=640:-1,tile=4x3`, '-frames:v', '1', '-q:v', '4', `${base}-${kind}.jpg`]);
  fs.rmSync(frames, { recursive: true, force: true });
  fs.writeFileSync(`${base}.txt`, `${mode}, bots only, ${k / FPS} s at true game speed, quality ${info.quality}. Shots in order, ${per / FPS} s each: ${shots.join(', ')}.`);
  index();
  console.log(`\n${base}.mp4  (${k / FPS} s; the battle reached ${end.time} s${end.score ? `, score ${end.score.join('-')}` : ''})\nframes to read: ${base}-overview.jpg and ${shots.map(s => `${name}-${s}.jpg`).join(', ')}\nwatch from another machine: mise run clip --serve`);
}

module.exports = { holdClock };
if (require.main !== module) { /* required for holdClock: record nothing */ }
else if (argv.includes('--serve')) { fs.mkdirSync(OUT, { recursive: true }); index(); serve(); }
else if (!argv[0] || argv[0].startsWith('--')) { console.error('usage: node tools/clip.cjs <url> [--mode tdm] [--seconds 20] [--shots wide,chase,close,fp] | --serve'); process.exit(1); }
else record().catch(e => { console.error(e); process.exit(1); });
