// The front end filmed in real time, as a player meets it: the title, the first flight, the giants' start.
// `node tools/advert/front.cjs <url> <out-folder> [title,flight,giants]`. Nothing is staged and the clock is the page's own:
// the browser's screencast is the film (Playwright's recordVideo, 25 frames a second), cut and made H.264 by ffmpeg, with a contact sheet of 12 frames.
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
const { launch, wait, GPU } = require('../e2e-lib.cjs');
const url = process.argv[2], out = path.resolve(process.argv[3] || 'clips/front'), only = (process.argv[4] || 'title,flight,giants').split(',');
if (!url || new URL(url).port === '8790') { console.error('usage: node tools/advert/front.cjs <url> <out> [title,flight,giants]   a server of your own, never :8790'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const W = 1280, H = 720;
// runs in the page before its scripts: a dot where the pointer is, since a headless browser draws no cursor (it hides under pointer lock), and a count of drawn frames
const cursor = () => { addEventListener('DOMContentLoaded', () => { const d = document.createElement('div'); d.id = '__filmCursor'; d.style.cssText = 'position:fixed;z-index:99999;left:-50px;top:-50px;width:14px;height:14px;margin:-2px 0 0 -2px;border-radius:50% 50% 50% 0;transform:rotate(-135deg) translate(-4px,-4px);background:#fff;border:2px solid #000;pointer-events:none'; document.body.appendChild(d);
  addEventListener('mousemove', e => { if (!e.isTrusted) return; d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; d.style.display = document.pointerLockElement ? 'none' : ''; }, true); document.addEventListener('pointerlockchange', () => { d.style.display = document.pointerLockElement ? 'none' : ''; }); });
  window.__frames = 0; const f = () => { window.__frames++; requestAnimationFrame(f); }; requestAnimationFrame(f); };
const flown = () => { try { localStorage.setItem('hold-that.flown', 'true'); } catch { } };
const until = async (page, fn, ms = 30000) => { try { await page.waitForFunction(fn, null, { polling: 50, timeout: ms }); return true; } catch { return false; } };
// the view turned as a mouse turns it under pointer lock, where Playwright's own mouse gives no movement
const look = (page, dx, dy) => page.evaluate(([dx, dy]) => document.dispatchEvent(new MouseEvent('mousemove', { movementX: dx, movementY: dy, bubbles: true })), [dx, dy]);
const sweep = async (page, dx, dy, ms) => { const n = Math.round(ms / 33); for (let i = 0; i < n; i++) { await look(page, dx, dy); await wait(33); } };

async function film(browser, name, opts, act) {
  const tmp = path.join(out, '.raw-' + name); fs.rmSync(tmp, { recursive: true, force: true });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: tmp, size: { width: W, height: H } } });
  await ctx.addInitScript(cursor); if (opts.flown) await ctx.addInitScript(flown);
  const page = await ctx.newPage(), t0 = Date.now(), now = () => (Date.now() - t0) / 1000, notes = [], errors = [];
  const note = (what, more) => { const line = `${now().toFixed(2)}s  ${what}${more !== undefined ? '  ' + JSON.stringify(more) : ''}`; notes.push(line); console.log(`  [${name}] ${line}`); };
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const cut = await act(page, note, now) || {};
  const fps = await page.evaluate(() => { const a = window.__frames, t = performance.now(); return new Promise(r => setTimeout(() => r((window.__frames - a) / ((performance.now() - t) / 1000)), 1000)); }).catch(() => null);
  note('the page draws', { fps: fps && +fps.toFixed(1), errors: errors.slice(0, 4) }); const end = now();
  await ctx.close(); const raw = path.join(tmp, fs.readdirSync(tmp).find(f => f.endsWith('.webm')));
  const from = Math.max(0, cut.from || 0), len = (cut.to || end) - from, mp4 = path.join(out, name + '.mp4'), sheet = path.join(out, name + '.jpg');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(from), '-t', String(len), '-i', raw, '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(opts.crf || 26), '-maxrate', opts.rate || '1700k', '-bufsize', '3400k', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4]);
  const dur = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4]).toString(), rate = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=avg_frame_rate,nb_frames', '-of', 'csv=p=0', mp4]).toString().trim();
  // twelve frames spread over the film, each with its second written on it, 4 x 3
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp4, '-vf', `fps=12/${dur.toFixed(3)},drawtext=text='%{pts\\:hms}':x=10:y=10:fontsize=40:fontcolor=white:box=1:boxcolor=black@0.7,scale=640:-1,tile=4x3`, '-frames:v', '1', '-q:v', '3', sheet]);
  fs.writeFileSync(path.join(out, name + '.notes.txt'), [`cut from ${from.toFixed(2)}s of the take, ${dur.toFixed(2)}s long, ${rate}`, ...notes].join('\n') + '\n'); fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`${name}: ${mp4}  ${(fs.statSync(mp4).size / 1e6).toFixed(2)} MB  ${dur.toFixed(2)} s  ${rate}  (cut from ${from.toFixed(2)}s of the take)`);
}
const titleUp = page => until(page, () => window.__holdthat && __holdthat.state.mode === 'title' && !document.getElementById('title').hidden, 90000);
const tut = page => page.evaluate(() => { const b = __holdthat, t = b.tutorial, p = document.getElementById('prompt'); return { mode: b.state.mode, training: !!b.state.training, step: t && t.step, prompt: p && !p.hidden ? document.getElementById('promptT').textContent : null, skip: document.querySelector('#prompt #promptSkip')?.textContent, lock: !!document.pointerLockElement }; });

const TAKES = {
  // a fresh load to the title, then the pointer down the menu and back to Play; no click
  title: { fn: async (page, note) => {
    await page.goto(url, { waitUntil: 'commit' }); note('the page answered'); await titleUp(page); note('the title is up');
    await wait(1800);
    const items = await page.evaluate(() => [...document.querySelectorAll('#title button')].map(b => { const r = b.getBoundingClientRect(); return { id: b.id, text: b.textContent.trim().slice(0, 24), x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }).filter(b => b.w > 0 && b.h > 0 && b.y > 0 && b.y < innerHeight));
    note('the buttons on the title', items.map(b => `${b.text}@${Math.round(b.x)},${Math.round(b.y)}`));
    await page.mouse.move(W * 0.75, H * 0.3, { steps: 4 });
    for (const b of items) { await page.mouse.move(b.x, b.y, { steps: 10 }); await wait(330); }
    const play = items.find(b => b.id === 'startBtn'); if (play) { await page.mouse.move(play.x, play.y, { steps: 20 }); await wait(900); }
    note('the pointer is back on Play');
  } },
  // nothing stored: Play is the first flight. Look, push off the wall, let it run, then Enter skips into the drill
  flight: { fn: async (page, note, now) => {
    await page.goto(url); await titleUp(page); note('the title is up'); await wait(1500);
    const from = now() - 1; await page.click('#title #startBtn'); note('Play clicked');
    await until(page, () => __holdthat.state.mode === 'play', 30000); note('playing', await tut(page));
    await wait(2500); note('before looking', await tut(page));
    await sweep(page, 9, 0, 1200); await sweep(page, -9, -3, 1500); await sweep(page, 5, 4, 1000); note('after looking', await tut(page));
    await wait(2000); note('before the push', await tut(page));
    await page.keyboard.down('Space'); await wait(700); await page.keyboard.up('Space'); note('pushed', await tut(page));
    await wait(2500); await sweep(page, 4, 0, 1500); await wait(3000); note('in the air', await tut(page));
    await sweep(page, -4, 1, 1500); await wait(1500); note('before Enter', await tut(page));
    await page.keyboard.press('Enter'); note('Enter pressed'); await until(page, () => __holdthat.state.mode === 'play' && !__holdthat.state.training, 15000); note('the drill', await tut(page));
    await wait(4500); note('the end', await page.evaluate(() => ({ time: +__holdthat.world.time.toFixed(2), battle: __holdthat.state.battle, up: ['title', 'modes', 'end', 'introcard'].filter(id => !document.getElementById(id).hidden) })));
    return { from };
  } },
  // a player who has flown clicks Giants: the forest at once, the giants coming. The pilot only looks around, until he is Out and the menu comes
  giants: { flown: true, fn: async (page, note, now) => {
    await page.goto(url); await titleUp(page); note('the title is up'); await wait(1500);
    const from = now() - 1; await page.evaluate(() => document.getElementById('giantsBtn').click()); note('Giants clicked'); const t = now();
    await until(page, () => __holdthat.state.mode === 'play', 30000);
    const read = () => page.evaluate(() => { const b = __holdthat, w = b.world, s = b.player, g = (w.giants || []).filter(g => !g.down); return { mode: b.state.mode, map: w.map, ambush: w.ambush, giants: g.length, nearest: g.length ? +Math.min(...g.map(g => g.pos.distanceTo(s.pos))).toFixed(1) : null, out: !!s.full, menu: !document.getElementById('giants').hidden, lock: !!document.pointerLockElement }; });
    note('playing', await read()); let dead = null, menu = null, n = 0;
    while (now() - t < 30) { const r = await read(); if (!dead && r.out) { dead = now(); note('the pilot is Out', r); } if (r.menu) { menu = now(); note('the giants\' menu is up', { afterDeath: dead && +(menu - dead).toFixed(2) }); break; }
      if (!dead) await sweep(page, n % 2 ? -3 : 3, 0, 900); else await wait(60); if (++n % 4 === 0 && !dead) note('still alive', r); }
    if (!dead) note('NOT dead after 30 s', await read()); else if (menu) await wait(3000);
    return { from };
  } },
};

(async () => {
  console.log(`GPU ${GPU}`); const browser = await launch();
  for (const name of only) { const k = TAKES[name]; if (!k) { console.error('no take ' + name); continue; } await film(browser, { title: 'title', flight: 'first-flight', giants: 'giants' }[name], k, k.fn); }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
