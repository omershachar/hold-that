// The title's showreel filmed in real time, as a player meets it, with the menu over it, and measured while it plays.
// `node tools/advert/reel.cjs <url> <out-folder> [desk,side,up]`. Nothing is staged and the clock is the page's own (the browser's screencast, 25 frames a second), as front.cjs films.
//   desk  1280x720, a fresh load left alone until the six clips have played: the take is cut into clip-1 .. clip-n (mp4, GIF, contact sheets) and load-30s.mp4
//   side  844x390 with touch, up  390x844 with touch: clips 1 and 2 as the load gives them, then clip 4 by reel.jump(3); mp4 and contact sheets, and a GIF of clip 1 upright
// A probe in the page writes a row a drawn frame: the frame's length, the clip, the tick, the shot, where the star and the other suit of the shot are on the screen and how far, and the camera.
// From the rows: frames a second, the longest frame at each cut, ticks against seconds (true speed is 60), how much of a clip the star is on the screen or under the menu, how fast the camera turns.
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
const { launch, wait, GPU } = require('../e2e-lib.cjs');
const url = process.argv[2], out = path.resolve(process.argv[3] || 'clips/showreel'), only = (process.argv[4] || 'desk,side,up').split(',');
if (!url || new URL(url).port === '8790') { console.error('usage: node tools/advert/reel.cjs <url> <out> [desk,side,up]   a server of your own, never :8790'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const SUIT = 1.8; // metres, to turn a distance into a height on the screen

// runs in the page before its scripts, so its frame callback comes before the game's: it reads the picture the last frame drew
const probe = () => {
  const F = window.__F = []; let last = performance.now(), V = null, D = null, M = null, mv = -1;
  // the page's clock drawn into the corner of the picture, 16 bits of 40 ms as 8 px squares between a white square and a parity square: the film is read back against it,
  // because the browser's screencast does not keep true time (a take of 135 s came back 152 s long, and every cut made by the clock held the wrong pictures, played slow)
  const mark = t => { const v = Math.round(t / 40) & 65535; if (v === mv) return; if (!M) { if (!document.body) return; M = document.createElement('div'); M.style.cssText = 'position:fixed;right:0;bottom:0;width:144px;height:8px;z-index:2147483647;pointer-events:none;display:flex;background:#000'; for (let i = 0; i < 18; i++) { const c = document.createElement('i'); c.style.cssText = 'flex:0 0 8px;height:8px;background:#000'; M.appendChild(c); } document.body.appendChild(M); } mv = v; let par = 0; M.children[0].style.background = '#fff'; for (let i = 0; i < 16; i++) { const on = (v >> (15 - i)) & 1; par ^= on; M.children[1 + i].style.background = on ? '#fff' : '#000'; } M.children[17].style.background = par ? '#fff' : '#000'; };
  const f = () => {
    const t = performance.now(), dt = t - last; last = t; requestAnimationFrame(f); try { mark(t); } catch { }
    try {
      const b = window.__battleroom; if (!b || !b.world || !b.camera || !b.reel) return; const r = b.reel, w = b.world, cam = b.camera; V = V || new b.THREE.Vector3(); D = D || new b.THREE.Vector3();
      const at = s => { if (!s) return [null, null, 0, null]; const p = s.rpos || s.pos; V.copy(p).applyMatrix4(cam.matrixWorldInverse); const front = V.z < 0 ? 1 : 0; V.copy(p).project(cam); return [Math.round((V.x + 1) / 2 * innerWidth), Math.round((1 - V.y) / 2 * innerHeight), front, +cam.position.distanceTo(p).toFixed(2)]; };
      // (the star is the clip's own: a clip may star another soldier than the first)
      const sid = ((r.clips || [])[r.clip] || {}).star ?? 1, star = w.soldiers[sid], oid = r.look != null && r.look !== sid ? r.look : r.on != null && r.on !== sid ? r.on : null; cam.getWorldDirection(D);
      F.push([+t.toFixed(1), +dt.toFixed(1), r.clip, r.tick, r.kind, oid, ...at(star), ...at(oid != null ? w.soldiers[oid] : null), +cam.fov.toFixed(1), +D.x.toFixed(4), +D.y.toFixed(4), +D.z.toFixed(4), +cam.position.length().toFixed(1)]);
    } catch { }
  };
  requestAnimationFrame(f);
};
const until = async (page, fn, ms = 30000) => { try { await page.waitForFunction(fn, null, { polling: 50, timeout: ms }); return true; } catch { return false; } };
const ff = a => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]), MB = f => +(fs.statSync(f).size / 1e6).toFixed(2);
// from and len are the page's seconds; sync turns them into the film's and the cut is played back at true speed, with the clock in the corner painted out
const mp4Of = (raw, from, len, file, sync) => ff(['-ss', Math.max(0, sync.k * from + sync.c).toFixed(3), '-t', (sync.k * len).toFixed(3), '-i', raw, '-vf', `setpts=(PTS-STARTPTS)/${sync.k.toFixed(5)},drawbox=x=iw-144:y=ih-8:w=144:h=8:color=black:t=fill`, '-r', '30', '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file]);
// a GIF with a palette of its own, made smaller until it is under `most` MB
function gifOf(mp4, file, most = 8) {
  for (const [w, fps, cols] of [[640, 15, 128], [640, 15, 64], [640, 12, 64], [560, 12, 64], [560, 12, 40], [480, 12, 40], [480, 10, 32], [400, 10, 32]]) {
    ff(['-i', mp4, '-vf', `fps=${fps},scale='min(${w},iw)':-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=${cols}:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, file]);
    if (MB(file) <= most) return `${w}px ${fps}fps ${cols} colours ${MB(file)} MB`;
  }
  return `still ${MB(file)} MB at the smallest setting`;
}
// the film against the page's clock: every frame's corner read back, and the line through them (film second = k x page second + c)
function syncOf(raw) {
  const buf = require('node:child_process').spawnSync('ffmpeg', ['-loglevel', 'error', '-i', raw, '-vf', 'crop=144:8:iw-144:ih-8,scale=18:1:flags=area,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 }).stdout, pts = [];
  for (let i = 0; i * 18 + 18 <= buf.length; i++) { const b = [...buf.subarray(i * 18, i * 18 + 18)]; if (b.some(x => x > 80 && x < 175) || b[0] < 175) continue; let v = 0, par = 0; for (let j = 1; j <= 16; j++) { const on = b[j] > 127 ? 1 : 0; v = v * 2 + on; par ^= on; } if (par !== (b[17] > 127 ? 1 : 0)) continue; pts.push([v * 0.04, i / 25]); }
  if (pts.length < 50) return { k: 1, c: 0, read: pts.length, frames: buf.length / 18, bad: 'THE CLOCK IN THE CORNER WAS NOT READ' };
  const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n, k = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0), c = my - k * mx;
  return { k: +k.toFixed(5), c: +c.toFixed(3), read: n, frames: buf.length / 18, worstMs: Math.round(Math.max(...pts.map(p => Math.abs(k * p[0] + c - p[1]))) * 1000) };
}
// contact sheets: a frame every `every` seconds with its second on it, `cols` x `rows` a page, each frame `fw` wide. Returns the pages
function sheets(mp4, base, every, cols, rows, fw) {
  for (const f of fs.readdirSync(path.dirname(base))) if (f.startsWith(path.basename(base) + '-p') && f.endsWith('.jpg')) fs.rmSync(path.join(path.dirname(base), f));
  ff(['-i', mp4, '-vf', `fps=1/${every},drawtext=text='%{pts\\:hms}':x=6:y=6:fontsize=30:fontcolor=white:box=1:boxcolor=black@0.7,scale=${fw}:-2,tile=${cols}x${rows}`, '-q:v', '3', base + '-p%d.jpg']);
  return fs.readdirSync(path.dirname(base)).filter(f => f.startsWith(path.basename(base) + '-p') && f.endsWith('.jpg')).sort().map(f => path.join(path.dirname(base), f));
}
const med = a => { const s = a.filter(x => x != null && isFinite(x)).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; }, pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : null; };

// what the rows say about one clip. rows: [t, dt, clip, tick, kind, other, sx, sy, sfront, sdist, ox, oy, ofront, odist, fov, dx, dy, dz, camR]
function measure(rows, c, plan, kills, vw, vh, menu) {
  const n = rows.length, secs = (rows[n - 1][0] - rows[0][0]) / 1000, px = (d, fov) => d ? Math.round(SUIT / d / Math.tan(fov * Math.PI / 360) * vh / 2) : null;
  const on = r => r[8] && r[6] >= 0 && r[6] <= vw && r[7] >= 0 && r[7] <= vh, under = r => on(r) && menu && r[6] >= menu.x && r[6] <= menu.x + menu.w && r[7] >= menu.y && r[7] <= menu.y + menu.h;
  const oon = r => r[12] && r[10] >= 0 && r[10] <= vw && r[11] >= 0 && r[11] <= vh, ounder = r => oon(r) && menu && r[10] >= menu.x && r[10] <= menu.x + menu.w && r[11] >= menu.y && r[11] <= menu.y + menu.h;
  // how fast the camera turns, degrees a second, inside a shot (the frame of a cut is left out)
  const turn = []; let worst = null;
  for (let i = 1; i < n; i++) { const a = rows[i - 1], b = rows[i]; if (a[4] !== b[4] || plan.some(s => s.t0 > a[3] && s.t0 <= b[3])) continue; const d = Math.acos(Math.max(-1, Math.min(1, a[15] * b[15] + a[16] * b[16] + a[17] * b[17]))) * 180 / Math.PI / Math.max(0.001, b[1] / 1000); turn.push(d); if (!worst || d > worst.d) worst = { d: Math.round(d), at: +((b[3] - c.from) / 60).toFixed(2), kind: b[4] }; }
  const byKind = {}; for (const r of rows) { const k = byKind[r[4]] || (byKind[r[4]] = { n: 0, on: 0, under: 0, px: [] }); k.n++; if (on(r)) { k.on++; k.px.push(px(r[9], r[14])); } if (under(r)) k.under++; }
  return {
    seconds: +secs.toFixed(2), frames: n, fps: +(n / secs).toFixed(1), longestFrameMs: Math.max(...rows.slice(1).map(r => r[1])), ticksASecond: +((rows[n - 1][3] - rows[0][3]) / secs).toFixed(1),
    starOnScreen: +(rows.filter(on).length / n).toFixed(2), starUnderMenu: +(rows.filter(under).length / n).toFixed(2), starHeightPx: med(rows.filter(on).map(r => px(r[9], r[14]))), cameraOutsideRoom: +(rows.filter(r => r[18] > 60).length / n).toFixed(2),
    turnDegS: { median: Math.round(med(turn)), p95: Math.round(pct(turn, 0.95)), worst },
    shots: plan.map(s => { const k = byKind[s.kind]; return `${((s.t0 - c.from) / 60).toFixed(1)}-${((s.t1 - c.from) / 60).toFixed(1)} ${s.kind}${s.kills.length ? ' x' + s.kills.length : ''}`; }),
    byShot: Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, { share: +(v.n / n).toFixed(2), starOn: +(v.on / v.n).toFixed(2), starUnderMenu: +(v.under / v.n).toFixed(2), starPx: med(v.px) }])),
    // at each kill: the shot, the star and the victim as the frame before the kill had them
    kills: kills.map(k => { const r = rows.find(r => r[3] >= k.t) || rows[n - 1], vic = r[5] === k.on; return { at: +((k.t - c.from) / 60).toFixed(1), weapon: k.weapon, shot: r[4], star: on(r) ? `${r[6]},${r[7]} ${px(r[9], r[14])}px${under(r) ? ' UNDER MENU' : ''}` : 'OFF SCREEN', victim: !vic ? 'not the shot\'s suit' : oon(r) ? `${r[10]},${r[11]} ${px(r[13], r[14])}px ${Math.round(r[13])}m${ounder(r) ? ' UNDER MENU' : ''}` : 'OFF SCREEN' }; }),
  };
}

async function take(browser, name, vw, vh, touch, all) {
  let data = all;
  const tmp = path.join(out, '.raw-' + name); fs.rmSync(tmp, { recursive: true, force: true });
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: touch, isMobile: touch, recordVideo: { dir: tmp, size: { width: vw, height: vh } } });
  await ctx.addInitScript(probe);
  const page = await ctx.newPage(), t0 = Date.now(), now = () => (Date.now() - t0) / 1000, errors = [], notes = [];
  const note = (what, more) => { const line = `${now().toFixed(2)}s  ${what}${more !== undefined ? '  ' + JSON.stringify(more) : ''}`; notes.push(line); console.log(`  [${name}] ${line}`); };
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'commit' }); note('the page answered');
  await until(page, () => window.__battleroom && __battleroom.state.mode === 'title' && !document.getElementById('title').hidden, 90000); note('the title is up');
  const started = await until(page, () => __battleroom.reel.playing && __battleroom.reel.clip === 0, 30000); note(started ? 'the reel plays by itself' : 'THE REEL DID NOT START', await page.evaluate(() => { const r = __battleroom.reel; return { clip: r.clip, kind: r.kind, tick: r.tick, touch: document.body.classList.contains('touch') }; }));
  const menu = await page.evaluate(() => { const r = document.querySelector('#title .title-col').getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }); note('the menu column', menu);
  // where the page's opening went, as the game times it (reel.times.boot), with the browser's own marks beside it
  const boot = await page.evaluate(() => ({ ...__battleroom.reel.times.boot, paint: Object.fromEntries(performance.getEntriesByType('paint').map(p => [p.name, Math.round(p.startTime)])), nav: (n => n ? { responseEnd: Math.round(n.responseEnd), domContentLoaded: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd) } : null)(performance.getEntriesByType('navigation')[0]) })); note('the opening', boot);
  // the clips the page plays, in its order: the reel may leave some of the data's clips out
  const played = await page.evaluate(() => __battleroom.reel.clips), ix = played.map(p => all.clips.findIndex(c => c.from === p.from && c.to === p.to && c.star === p.star));
  if (ix.length && ix.every(i => i >= 0)) data = { clips: ix.map(i => all.clips[i]), plans: ix.map(i => all.plans[i]), kills: ix.map(i => all.kills[i]) }; note('the reel plays the data\'s clips', ix.map(i => i + 1));
  const read = () => page.evaluate(() => { const r = __battleroom.reel; return { clip: r.clip, playing: r.playing, kind: r.kind, tick: r.tick }; });
  // desk: all six, left alone. A phone: clip 1 left alone, then clip 4 asked for
  const want = touch ? [0, 1, 3] : data.clips.map((c, i) => i); let seen = -1, shot = null;
  for (const n of want) {
    if (touch && n > seen + 1) note('jump(' + n + ')', await page.evaluate(n => __battleroom.reel.jump(n), n));
    const end = now() + 40; let was = false;
    while (now() < end) { const r = await read(); if (r.clip === n) { if (!was) { was = true; seen = n; note('clip ' + (n + 1) + ' is on', r); } if (r.kind !== shot) shot = r.kind; } else if (was) break; await wait(50); }
    if (!was) note('CLIP ' + (n + 1) + ' NEVER CAME');
  }
  await wait(1200); note('after the last clip', await read());
    const rows = await page.evaluate(() => window.__F), fps = await page.evaluate(() => __battleroom.fps); note('the page says', { fps: fps && +(+fps).toFixed(1), rows: rows.length, errors: errors.slice(0, 4) });
  const times = await page.evaluate(() => JSON.parse(JSON.stringify(__battleroom.reel.times)));
  await ctx.close(); const raw = path.join(tmp, fs.readdirSync(tmp).find(f => f.endsWith('.webm')));
  const sync = syncOf(raw); console.log(`  [${name}] the film against the page's clock: ` + JSON.stringify(sync));
  const res = { name, size: `${vw}x${vh}`, touch, menu, sync, times: { ...times, boot: { ...times.boot, paint: boot.paint, nav: boot.nav } }, clips: {}, cuts: [] }, pre = touch ? name + '-' : '';
  for (const n of want) {
    // the clip's first showing only: the reel comes round to it again
    const c = data.clips[n], i0 = rows.findIndex(r => r[2] === n && r[3] >= c.from); let i1 = i0; while (i0 >= 0 && i1 < rows.length && rows[i1][2] === n) i1++;
    const rs = i0 < 0 ? [] : rows.slice(i0, i1); if (rs.length < 10) continue;
    const from = rs[0][0] / 1000, len = (rs[rs.length - 1][0] - rs[0][0]) / 1000, base = path.join(out, `${pre}clip-${n + 1}`), mp4 = base + '.mp4';
    mp4Of(raw, from, len, mp4, sync); const m = measure(rs, c, data.plans[n], data.kills[n], vw, vh, menu); m.pageFrom = +from.toFixed(2); m.mp4 = mp4;
    m.sheets = touch ? (vh > vw ? sheets(mp4, base, 1, 6, 2, 312) : sheets(mp4, base, 1, 3, 5, 640)) : sheets(mp4, base, 0.5, 4, 4, 480);
    if (!touch || (vh > vw && n === 0)) m.gif = gifOf(mp4, base + '.gif');
    res.clips[n + 1] = m; console.log(`${pre}clip-${n + 1}: ${len.toFixed(2)} s from ${from.toFixed(2)} s of the page, ${m.fps} fps, ${m.ticksASecond} ticks a second, ${m.sheets.length} sheets${m.gif ? ', gif ' + m.gif : ''}`);
  }
  // each cut between clips: the longest frame within a third of a second of it, and (desk) every frame of the film for 0.32 s each side
  for (let i = 1; i < rows.length; i++) { const a = rows[i - 1], b = rows[i]; if (a[2] === b[2] || a[2] < 0 || b[2] < 0) continue; const near = rows.filter(r => Math.abs(r[0] - b[0]) <= 333), at = b[0] / 1000;
    const cut = { from: a[2] + 1, to: b[2] + 1, take: +at.toFixed(2), longestFrameMs: Math.max(...near.map(r => r[1])), frameOfTheCutMs: b[1] }; res.cuts.push(cut);
 }
  if (!touch) {
    fs.copyFileSync(raw, path.join(out, 'take-desk.webm')); // the whole take as the browser gave it, to cut again without filming again
    const load =path.join(out, 'load-30s.mp4'); mp4Of(raw, 0, 30, load, sync); res.load = { mp4: load, gif: gifOf(load, path.join(out, 'load-30s.gif')), sheets: sheets(load, path.join(out, 'load-30s'), 1.5, 5, 4, 384) };
    // the page's first 2.4 s, a frame every 100 ms at true time (the clock in the corner is left in)
    ff(['-i', raw, '-t', (2.4 * sync.k + Math.max(0, sync.c)).toFixed(3), '-vf', `setpts=PTS/${sync.k.toFixed(5)},fps=10,drawtext=text='%{pts\\:hms}':x=6:y=6:fontsize=30:fontcolor=white:box=1:boxcolor=black@0.7,scale=480:-2,tile=6x4`, '-frames:v', '1', '-q:v', '3', path.join(out, 'first-2s.jpg')]);
    // black or stuck pictures in the whole take, as ffmpeg finds them (the screencast repeats a frame the page did not redraw)
    const det = f => { try { return execFileSync('ffmpeg', ['-hide_banner', '-i', raw, '-vf', f, '-an', '-f', 'null', '-'], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' }); } catch (e) { return String(e.stderr || ''); } };
    const grab = (f, re) => { const r = require('node:child_process').spawnSync('ffmpeg', ['-hide_banner', '-i', raw, '-vf', f, '-an', '-f', 'null', '-'], { encoding: 'utf8' }); return (r.stderr.match(re) || []); }; void det;
    res.black = grab('blackdetect=d=0.04:pix_th=0.08', /black_start:\S+ black_end:\S+ black_duration:\S+/g); res.stuck = grab('freezedetect=n=0.001:d=0.15', /freeze_(start|duration): \S+/g);
  }
  res.notes = notes; fs.writeFileSync(path.join(out, name + '.numbers.json'), JSON.stringify(res, null, 1)); fs.writeFileSync(path.join(out, name + '.rows.json'), JSON.stringify(rows)); fs.rmSync(tmp, { recursive: true, force: true });
  return res;
}

(async () => {
  // the clips, their films and the star's kills, from the rules' own data
  const root = path.resolve(__dirname, '../..'), { SHOWREEL } = await import(path.join(root, 'src/sim/showreel-data.js')), R = await import(path.join(root, 'src/client/reel.js'));
  const clips = R.reelClips(SHOWREEL), data = { clips, plans: clips.map(c => R.makeDirector(c).shots), kills: clips.map(c => c.moments.filter(m => m.kind === 'kill' && m.by === c.star)) };
  console.log(`GPU ${GPU}; ${clips.length} clips: ${clips.map(c => `${(c.from / 60).toFixed(1)}-${(c.to / 60).toFixed(1)}`).join(', ')}`);
  const browser = await launch(), SIZES = { desk: [1280, 720, false], side: [844, 390, true], up: [390, 844, true] };
  for (const name of only) { if (!SIZES[name]) { console.error('no take ' + name); continue; } const r = await take(browser, name, ...SIZES[name], data);
    for (const [n, m] of Object.entries(r.clips)) console.log(`${name} clip ${n}: ` + JSON.stringify({ ...m, sheets: m.sheets.length, mp4: undefined }));
    console.log(`${name} cuts: ` + JSON.stringify(r.cuts.map(c => ({ ...c, sheet: undefined })))); if (r.black) console.log(`${name} black: ${JSON.stringify(r.black)}  stuck: ${JSON.stringify(r.stuck)}`); }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
