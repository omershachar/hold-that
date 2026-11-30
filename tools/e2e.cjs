#!/usr/bin/env node
// End-to-end browser checks against a running server (default http://localhost:8790/).
// Drives real keyboard/mouse input where a headless browser allows it, and the debug hook elsewhere.
//   npx playwright install chromium   (once)
//   npm run e2e -- [url] [shots-dir]      CHROME=<binary> uses another Chromium
// The server must have multiplayer on (the default) for the multiplayer checks.
// Software rendering is slow (~8 fps): checks step the sim by hand with setManual(true) + step(n).
const { launch, wait, frames, seedSettings } = require('./e2e-lib.cjs');
const URL_ = process.argv[2] || 'http://localhost:8790/';
const SHOTS = process.argv[3] || null;

const results = []; let failed = 0;
function check(name, ok, detail) { results.push({ name, ok: !!ok, detail }); if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  ' + JSON.stringify(detail) : ''}`); }

(async () => {
  const browser = await launch();
  // every page starts at Low graphics unless a test saved its own settings: the checks are about the game, not the GPU
  // and after the first page, which plays as a new player would, they ask for the cube they were written against; the sphere has its own checks and the soak
  let firstPage = true;
  const _newPage = browser.newPage.bind(browser), _newContext = browser.newContext.bind(browser);
  browser.newContext = async o => { const c = await _newContext(o); await c.addInitScript(seedSettings, firstPage ? { quality: 0 } : { quality: 0, map: 'steel' }); firstPage = false; return c; };
  browser.newPage = async o => { const c = await browser.newContext(o); return c.newPage(); };
  const errors = [];
  const watch = page => { page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); page.on('response', r => { if (r.status() >= 400 && !r.url().includes('/log')) errors.push(`HTTP ${r.status()} ${r.url()}`); }); };
  const shot = (page, n) => SHOTS ? page.screenshot({ path: `${SHOTS}/${n}.png`, timeout: 90000 }).catch(e => console.log(`(screenshot ${n} skipped: ${e.message.split('\n')[0]})`)) : null; // a debugging aid, never a failure
  const B = (page, fn, arg) => page.evaluate(fn, arg);

  /* ---------- desktop ---------- */
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); watch(page);
  await page.goto(URL_); await page.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 90000 }); await wait(1000);
  check('title screen with attract battle behind it', await B(page, () => __battleroom.state.mode === 'title' && __battleroom.state.attract && !document.getElementById('title').hidden));
  check('three drill chips and standings render', await B(page, () => document.querySelectorAll('#battleChips .chip').length === 3 && document.querySelectorAll('#standings tr').length === 4));
  await shot(page, '01-title');
  const shownVersion = await B(page, () => { const e = document.getElementById('gameVersion'), r = e.getBoundingClientRect(), p = e.closest('.plate').getBoundingClientRect(); return { text: e.textContent, inPlate: r.width > 0 && r.left >= p.left && r.right <= p.right && r.top >= p.top && r.bottom <= p.bottom }; });
  const pkgVersion = require('../package.json').version;
  check('the title plate shows the version in package.json', shownVersion.text === `v${pkgVersion}` && shownVersion.inPlate, { shownVersion, pkgVersion });
  check('a new player gets The Sphere, and it is picked on the menu', await B(page, () => __battleroom.world.map === 'sphere' && document.querySelector('#title .match [data-k="map"] button[data-v="sphere"]').getAttribute('aria-pressed') === 'true'));
  // the music: heard through the live chain, then off by the slider, by the switch, and still off after a reload
  await page.click('#settingsBtn'); await wait(4000);
  const listen = () => B(page, async () => { let peak = 0; for (let i = 0; i < 12; i++) { peak = Math.max(peak, __battleroom.Music.level()); await new Promise(r => setTimeout(r, 120)); } return peak; });
  const loud = await listen();
  await page.fill('#sMusic', '0'); await page.dispatchEvent('#sMusic', 'input'); await wait(300); const atZero = await listen();
  await page.fill('#sMusic', '70'); await page.dispatchEvent('#sMusic', 'input'); await wait(2500); const back = await listen();
  await page.click('#sMusicOn button[data-v="0"]'); await wait(300); const switched = await listen();
  check('the title plays music; the slider at 0 and the Off switch each silence it completely', loud > 0.005 && atZero === 0 && back > 0.005 && switched === 0, { loud, atZero, back, switched });
  await page.click('#settingsClose'); await page.reload(); await wait(3000);
  await page.click('#settingsBtn'); await wait(1500);
  check('music Off persists across a reload, and stays silent', await B(page, () => __battleroom.SET.musicOn === 0 && document.querySelector('#sMusicOn button[data-v="0"]').getAttribute('aria-pressed') === 'true') && await listen() === 0);
  await page.click('#sMusicOn button[data-v="1"]'); await page.click('#settingsClose');
  // an offline render of the music through the game's chain: title, a battle rising to full tension, a win
  const music = await B(page, async () => { const r = await __battleroom.Music.render(14, t => t < 3 ? { mode: 'title', tension: 0 } : t < 12 ? { mode: 'battle', tension: Math.min(1, (t - 3) / 7) } : { mode: 'title', tension: 0, sting: 'win' }); let peak = 0, sum = 0; for (const v of r.left) { peak = Math.max(peak, Math.abs(v)); sum += v * v; } return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / r.left.length).toFixed(4), voices: r.voices }; });
  check('the music renders offline: not silent, not clipping', music.peak < 1 && music.rms > 0.01, music);
  // it is background: quiet, slow, inside the key and free of jumps, on the title and at the hottest a battle gets, and through every change of mode
  const heard = await B(page, async () => {
    const hear = async (secs, plan) => { const r = await __battleroom.Music.render(secs, plan); let peak = 0, sum = 0, step = 0; for (const d of [r.left, r.right]) for (let i = 0; i < d.length; i++) { peak = Math.max(peak, Math.abs(d[i])); sum += d[i] * d[i]; if (i) step = Math.max(step, Math.abs(d[i] - d[i - 1])); } const key = new Set([2, 4, 6, 7, 9, 11, 1]); return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / r.left.length / 2).toFixed(4), step: +step.toFixed(4), perSecond: +(r.log.length / secs).toFixed(2), outOfKey: r.log.filter(n => !key.has(n.m % 12)).length }; };
    const title = await hear(30, () => ({ mode: 'title', tension: 0 })), battle = await hear(30, () => ({ mode: 'battle', tension: 1 }));
    const changes = await hear(44, t => t < 8 ? { mode: 'title', tension: 0 } : t < 20 ? { mode: 'battle', tension: 1 } : t < 28 ? { mode: 'title', tension: 0, sting: 'win' } : t < 32 ? { mode: 'off', tension: 0, sting: 'win' } : t < 36 ? { mode: 'battle', tension: .6, sting: 'win' } : { mode: 'off', tension: 0, sting: 'lose' });
    return { title, battle, changes };
  });
  for (const [n, h] of Object.entries(heard)) check(`the music stays in the background (${n}): peak under 0.3, no jumps, in the key, under 6 notes a second`, h.peak < .3 && h.rms > .005 && h.rms < .05 && h.step < .02 && h.outOfKey === 0 && h.perSecond < 6, h);
  check('the title is sparser than a hot battle', heard.title.perSecond < heard.battle.perSecond && heard.title.perSecond < 1.5, { title: heard.title.perSecond, battle: heard.battle.perSecond });
  // a stalled main thread: nothing is ever scheduled after its time; 500 ms changes nothing at all, and a longer stall skips rather than crams
  const stalled = await B(page, async () => {
    const M = __battleroom.Music, spin = ms => { const t = performance.now(); while (performance.now() - t < ms); }, sleep = ms => new Promise(r => setTimeout(r, ms));
    const offline = (o) => M.render(20, () => ({ mode: 'battle', tension: 1 }), o).then(r => JSON.stringify(r.log.map(n => [n.kind, n.m, n.at])));
    const same = (await offline()) === (await offline({ stall: { at: 9.75, dur: .5 } }));
    const skipped0 = M.skipped, from = M.log.length ? M.log[M.log.length - 1].at : 0;
    for (let i = 0; i < 10; i++) { spin(500); await sleep(600); }
    const fresh = M.log.filter(n => n.at > from), late = fresh.filter(n => n.at < n.by).length, BEAT = 60 / 66, off = Math.max(0, ...fresh.map(n => { const x = (n.at - fresh[0].at) / BEAT; return Math.abs(x - Math.round(x)); }));
    const skippedShort = M.skipped - skipped0; const mark = M.log.length ? M.log[M.log.length - 1].at : 0;
    spin(5000); await sleep(4500); const after = M.log.filter(n => n.at > mark);
    return { same, late, notes: fresh.length, off: +off.toFixed(6), skippedShort, lateLong: after.filter(n => n.at < n.by).length, notesLong: after.length, skippedLong: M.skipped - skipped0 };
  });
  check('a 500 ms stall leaves the schedule untouched: same notes, none late, on the grid, no bar skipped', stalled.same && stalled.late === 0 && stalled.notes >= 5 && stalled.off < 1e-3 && stalled.skippedShort === 0, stalled);
  check('a 5 s stall crams nothing in late, and the music carries on', stalled.lateLong === 0 && stalled.notesLong > 0, stalled);
  // the music sits under the effects, at default volumes on their own buses
  const sfxPeak = await B(page, async () => { const A = __battleroom.Audio; let peak = 0; for (let i = 0; i < 40; i++) { if (i % 8 === 0) A.zap(1, 0); peak = Math.max(peak, A.sfxLevel()); await new Promise(r => setTimeout(r, 30)); } return peak; }), musicPeak = await listen();
  check('the music is quieter than a shot', musicPeak > .005 && musicPeak < sfxPeak * .75, { musicPeak, sfxPeak });
  // the battles below are written against the cube's flat walls and stars; the sphere has its own section
  await page.click('#title .match [data-k="map"] button[data-v="steel"]'); await wait(500);

  // settings persist across a reload
  await page.click('#settingsBtn'); await page.click('#sDiff button[data-v="2"]'); await page.click('#sPreview button[data-v="0"]');
  await page.fill('#sFov', '95'); await page.dispatchEvent('#sFov', 'input'); await page.click('#settingsClose');
  await page.reload(); await wait(3000);
  const set = await B(page, () => __battleroom.SET);
  check('settings persist (difficulty, preview, fov)', set.diff === 2 && set.preview === 0 && set.fov === 95, set);
  await page.click('#settingsBtn'); await page.click('#sDiff button[data-v="1"]'); await page.click('#sPreview button[data-v="1"]'); await page.fill('#sFov', '80'); await page.dispatchEvent('#sFov', 'input'); await page.click('#settingsClose');

  // Reset to defaults: change one of everything by hand, then two real clicks
  const seeded = await B(page, () => { const st = __battleroom.store, keep = { standings: st.get('standings', {}), arenaStandings: st.get('arenaStandings', {}), unlocked: st.get('unlocked', 1), netName: st.get('netName', ''), netServer: st.get('netServer', ''), live: __battleroom.state.unlocked }; st.set('standings', { 0: { score: 1234, rank: 'Ace', time: 60, how: 'gate', result: 'win', diff: 1, medals: [] } }); st.set('arenaStandings', { tdm: { score: 77, rank: 'Vet' } }); st.set('unlocked', 3); st.set('netName', 'Bean'); st.set('netServer', 'wss://example.test'); __battleroom.state.unlocked = 3; return keep; });
  await page.click('#title .match [data-k="map"] button[data-v="deep"]'); await page.click('#title .match [data-k="arms"] button[data-v="guns"]'); await page.click('#title .match .stepper[data-side="0"] button[data-d="1"]'); await wait(500);
  await page.click('#settingsBtn');
  for (const [id, v] of [['sSens', '2'], ['sPadLook', '2'], ['sFov', '100'], ['sMusic', '30'], ['sSfx', '0']]) { await page.fill('#' + id, v); await page.dispatchEvent('#' + id, 'input'); }
  for (const [id, v] of [['sInvert', 1], ['sDiff', 2], ['sMotion', 0], ['sAutoCatch', 0], ['sTrim', 0], ['sHints', 0], ['sPreview', 0], ['sMusicOn', 0]]) await page.click(`#${id} button[data-v="${v}"]`);
  await page.click('#settings details.keys summary'); await page.click('#keymap [data-act="follow"]'); await page.keyboard.press('KeyN'); await page.click('#keymap [data-act="push"]'); await page.keyboard.press('KeyJ');
  await wait(300);
  const changed = await B(page, () => ({ fov: __battleroom.SET.fov, q: __battleroom.GFX.level, auto: __battleroom.GFX.auto, music: __battleroom.Music.level(), sfx: __battleroom.Audio.sfxLevel(), follow: document.querySelector('#keymap [data-act="follow"]').textContent, order: document.querySelector('#orders button[data-order="follow"] kbd').textContent }));
  check('before the reset: the changes took effect (fov, music and effects silent, key moved)', changed.fov === 100 && changed.music === 0 && changed.sfx === 0 && changed.q === 0 && !changed.auto && changed.follow === 'N' && changed.order === 'N', changed);
  const label = () => B(page, () => document.getElementById('resetSettings').textContent);
  check('the reset button starts as "Reset to defaults"', await label() === 'Reset to defaults');
  await page.click('#resetSettings');
  const armed = { label: await label(), fov: await B(page, () => __battleroom.SET.fov), dialogs: 0 };
  check('one click only arms it: it asks for a second and changes nothing', armed.label === 'Click again to reset' && armed.fov === 100, armed);
  await wait(4600);
  check('left alone it reverts and still changes nothing', await label() === 'Reset to defaults' && await B(page, () => __battleroom.SET.fov === 100));
  await page.click('#resetSettings'); await page.click('#resetSettings'); await frames(page, 2); await wait(2500);
  const afterReset = await B(page, async () => { const R = __battleroom, S = R.SET, on = id => document.querySelector(`#${id} button[aria-pressed="true"]`).dataset.v, $ = id => document.getElementById(id), blocks = [...document.querySelectorAll('.match')]; let music = 0, sfx = 0; for (let i = 0; i < 12; i++) { music = Math.max(music, R.Music.level()); sfx = Math.max(sfx, R.Audio.sfxLevel()); await new Promise(r => setTimeout(r, 120)); }
    return { set: { sens: S.sens, padLook: S.padLook, fov: S.fov, invert: S.invert, diff: S.diff, quality: S.quality, motion: S.motion, music: S.music, musicOn: S.musicOn, sfx: S.sfx, preview: S.preview, autoCatch: S.autoCatch, trim: S.trim, hints: S.hints, arms: S.arms, teams: S.teams, map: S.map },
      level: R.GFX.level, auto: R.GFX.auto, ratio: R.renderer.getPixelRatio(), wantRatio: R.QUALITY[2].scale, note: $('qualityNote').textContent, music, sfx, label: $('resetSettings').textContent, world: R.world.map, modeNow: R.state.mode,
      ui: { sens: $('sSens').value, sensV: $('sSensV').textContent, padLook: $('sPadLook').value, fov: $('sFov').value, fovV: $('sFovV').textContent, music: $('sMusic').value, musicV: $('sMusicV').textContent, sfx: $('sSfx').value, sfxV: $('sSfxV').textContent, invert: on('sInvert'), diff: on('sDiff'), quality: on('sQuality'), motion: on('sMotion'), catch: on('sAutoCatch'), trim: on('sTrim'), hints: on('sHints'), preview: on('sPreview'), musicOn: on('sMusicOn') },
      keys: { follow: document.querySelector('#keymap [data-act="follow"]').textContent, push: document.querySelector('#keymap [data-act="push"]').textContent, order: document.querySelector('#orders button[data-order="follow"] kbd').textContent, stored: R.store.get('keys', {}).push },
      blocks: { n: blocks.length, maps: blocks.map(b => b.querySelector('[data-k="map"] [aria-pressed="true"]').dataset.v), arms: blocks.map(b => b.querySelector('[data-k="arms"] [aria-pressed="true"]').dataset.v), teams: blocks.flatMap(b => [...b.querySelectorAll('.stepper b')].map(e => e.textContent)) },
      kept: { standings: R.store.get('standings', {})[0]?.score, arena: R.store.get('arenaStandings', {}).tdm?.score, unlocked: R.store.get('unlocked', 1), live: R.state.unlocked, name: R.store.get('netName', ''), server: R.store.get('netServer', '') } }; });
  const D = afterReset.set;
  check('reset: every stored setting is back to its default', D.sens === 1 && D.padLook === 1 && D.fov === 80 && D.invert === 0 && D.diff === 1 && D.quality === -1 && D.motion === 1 && D.music === 70 && D.musicOn === 1 && D.sfx === 80 && D.preview === 1 && D.autoCatch === 1 && D.trim === 1 && D.hints === 1 && D.arms === 'standard' && D.teams[0] === null && D.teams[1] === null && D.map === undefined, D);
  check('reset: it took effect, not only in storage (quality, music and effects audible, the room behind the menu)', afterReset.level === 2 && afterReset.auto === true && afterReset.ratio === afterReset.wantRatio && /\(auto\)/.test(afterReset.note) && afterReset.music > .005 && afterReset.sfx > 0 && afterReset.world === 'sphere' && afterReset.modeNow === 'settings' && afterReset.label === 'Reset to defaults', afterReset);
  const U = afterReset.ui; check('reset: the Settings screen shows the defaults', +U.sens === 1 && U.sensV === '1.0' && +U.padLook === 1 && U.fov === '80' && U.fovV === '80' && U.music === '70' && U.musicV === '70' && U.sfx === '80' && U.sfxV === '80' && U.invert === '0' && U.diff === '1' && U.quality === '-1' && U.motion === '1' && U.catch === '1' && U.trim === '1' && U.hints === '1' && U.preview === '1' && U.musicOn === '1', U);
  check('reset: the rebound keys are back, on the keymap, the orders bar and in storage', afterReset.keys.follow === 'Z' && afterReset.keys.push === 'Space' && afterReset.keys.order === 'Z' && afterReset.keys.stored === 'Space', afterReset.keys);
  const Bk = afterReset.blocks; check('reset: every match-setup block shows the defaults', Bk.n >= 2 && Bk.maps.every(m => m === 'sphere') && Bk.arms.every(a => a === 'standard') && Bk.teams.length === Bk.n * 2 && Bk.teams.every(t => t === 'Auto'), Bk);
  const keptOk = k => k.standings === 1234 && k.arena === 77 && k.unlocked === 3 && k.live === 3 && k.name === 'Bean' && k.server === 'wss://example.test';
  check('reset: standings, unlocked drills, the name and the server address survive', keptOk(afterReset.kept), afterReset.kept);
  await page.click('#settingsClose'); await page.reload(); await wait(3000);
  const reloaded = await B(page, () => ({ fov: __battleroom.SET.fov, musicOn: __battleroom.SET.musicOn, map: __battleroom.world.map, rank: document.querySelector('#battleChips .chip[data-i="0"] .rank')?.textContent, standings: __battleroom.store.get('standings', {})[0]?.score, unlocked: __battleroom.state.unlocked }));
  check('after a reload the defaults and the standings are both still there', reloaded.fov === 80 && reloaded.musicOn === 1 && reloaded.map === 'sphere' && reloaded.standings === 1234 && reloaded.rank === 'Ace' && reloaded.unlocked === 3, reloaded);
  // from the pause menu it applies at once, and the battle keeps the room it is in
  await page.click('#title .match [data-k="map"] button[data-v="steel"]'); await wait(300);
  await B(page, () => { __battleroom.startBattle(0); __battleroom.skipIntro(); __battleroom.togglePause(true); }); await wait(300);
  await page.click('#pauseSettings'); await page.fill('#sFov', '100'); await page.dispatchEvent('#sFov', 'input'); const raised = await B(page, () => __battleroom.camera.fov); await page.click('#resetSettings'); await page.click('#resetSettings'); await frames(page, 3); // the camera behind the title menu has its own fixed view: in a battle is where this setting shows
  const paused = await B(page, () => ({ fov: __battleroom.camera.fov, set: __battleroom.SET.fov, world: __battleroom.world.map, picked: __battleroom.SET.map, mode: __battleroom.state.mode, attract: __battleroom.state.attract }));
  await page.click('#settingsClose');
  check('reset from the pause menu: applied at once, the battle in progress is left alone, and Back goes back to pause', raised === 100 && paused.fov === 80 && paused.set === 80 && paused.world === 'steel' && paused.picked === undefined && !paused.attract && await B(page, () => __battleroom.state.mode === 'pause' && !document.getElementById('pause').hidden), paused);
  await B(page, () => __battleroom.toTitle()); await wait(500);
  // back to what the rest of these checks were written against
  await B(page, k => { const st = __battleroom.store; st.set('standings', k.standings); st.set('arenaStandings', k.arenaStandings); st.set('unlocked', k.unlocked); st.set('netName', k.netName); st.set('netServer', k.netServer); __battleroom.state.unlocked = k.live; }, seeded);
  await page.click('#title .match [data-k="map"] button[data-v="steel"]'); await page.click('#settingsBtn'); await page.click('#sQuality button[data-v="0"]'); await page.click('#settingsClose'); await wait(500);

  // brief -> launch via the real buttons
  await page.click('#startBtn');
  check('brief screen shows drill 1', await B(page, () => !document.getElementById('brief').hidden && document.getElementById('briefName').textContent === 'Standard Army'));
  await page.click('#launchBtn'); await wait(300);
  check('intro card plays', await B(page, () => __battleroom.state.mode === 'intro' && !document.getElementById('introcard').hidden));
  await page.keyboard.press('KeyK'); await wait(300);
  check('any key skips the intro into play', await B(page, () => __battleroom.state.mode === 'play'));
  await B(page, () => __battleroom.setManual(true));

  // real keyboard: hold Space to charge, release to push
  await page.mouse.click(640, 360); await wait(200); // takes the controls (pointer lock or drag-look fallback)
  await B(page, () => { const b = __battleroom; b.step(20); });
  await page.keyboard.down('Space'); await wait(800);
  await B(page, () => __battleroom.step(1)); await frames(page); // let frames draw the HUD
  const charging = await B(page, () => ({ ring: document.getElementById('charge').classList.contains('on'), full: document.getElementById('charge').classList.contains('full'), eta: document.getElementById('eta').hidden ? null : document.getElementById('eta').textContent }));
  check('holding Space shows the charge ring at full and a landing ETA', charging.ring && charging.full && /m\/s/.test(charging.eta || ''), charging);
  await shot(page, '02-charging');
  await page.keyboard.up('Space'); await B(page, () => __battleroom.step(3));
  const v = await B(page, () => +__battleroom.player.vel.length().toFixed(2));
  check('releasing a full charge pushes at 15 m/s', v > 14.5 && v < 15.5, v);
  // momentum: drifting keeps velocity
  const drift = await B(page, () => { const b = __battleroom, s = b.player; b.step(10); const a = s.vel.clone(); b.step(20); return s.contact ? 'contact' : +s.vel.distanceTo(a).toFixed(6); });
  check('drift conserves velocity', drift === 0 || drift === 'contact', drift);
  await B(page, () => __battleroom.setManual(false));
  check('drifting shows where you will land', await page.waitForFunction(() => { const e = document.getElementById('eta'); return !e.hidden && /in [\d.]+ s/.test(e.textContent); }, null, { polling: 50, timeout: 2500 }).then(() => true, () => false)); await wait(300);
  await shot(page, '03-drift');
  await B(page, () => __battleroom.setManual(true));

  // Shift catch: fly into the nearest star holding Shift
  const caught = await (async () => {
    await B(page, () => { const b = __battleroom, w = b.world, s = b.player; const st = w.stars.slice().sort((x, y) => x.c.distanceTo(s.pos) - y.c.distanceTo(s.pos))[0];
      s.pos.set(st.c.x, st.c.y, st.max.z + 4); s.vel.set(0, 0, -6); s.contact = null; s.grab = false; });
    await page.keyboard.down('ShiftLeft'); await B(page, () => __battleroom.step(60)); const r = await B(page, () => { const s = __battleroom.player; return { contact: s.contact && s.contact.kind, grab: s.grab, speed: +s.vel.length().toFixed(2) }; });
    await page.keyboard.up('ShiftLeft'); await B(page, () => __battleroom.step(2)); return r;
  })();
  check('holding Shift on arrival catches the star (no bounce)', caught.contact === 'star' && caught.grab && caught.speed < 0.01, caught);
  // WASD crawl on the star
  const crawl = await (async () => { const p0 = await B(page, () => __battleroom.player.pos.toArray()); await page.keyboard.down('KeyD'); await B(page, () => __battleroom.step(40)); await page.keyboard.up('KeyD'); await B(page, () => __battleroom.step(2));
    return B(page, p0 => { const s = __battleroom.player; return { moved: +Math.hypot(s.pos.x - p0[0], s.pos.y - p0[1], s.pos.z - p0[2]).toFixed(2), contact: !!s.contact }; }, p0); })();
  check('WASD crawls along the surface and stays on it', crawl.moved > 1 && crawl.contact, crawl);
  // tuck, set down (a setting: off as it comes, where R does nothing), toon select, orders via keys
  await page.keyboard.press('KeyR'); const rOff = await B(page, () => __battleroom.P.setDowns); await B(page, () => { __battleroom.SET.rollKeys = 1; });
  await page.keyboard.press('KeyC'); await page.keyboard.press('KeyR'); await page.keyboard.press('Digit3'); await page.keyboard.press('KeyG'); await B(page, () => __battleroom.step(50));
  const keysR = await B(page, () => { const b = __battleroom; return { tucked: b.player.tucked, setDowns: b.P.setDowns, selected: b.P.selected, order3: b.world.armies[0].orders[2].kind, orders: b.pilot.stats.orders }; });
  await B(page, () => { __battleroom.SET.rollKeys = 0; });
  check('C tucks, R sets down only with its setting on, 3 selects toon 3, G orders it to the gate', rOff === 0 && keysR.tucked && keysR.setDowns === 1 && keysR.selected === 2 && keysR.order3 === 'gate' && keysR.orders === 1, keysR);
  await page.keyboard.press('Digit6');
  // F freezes nothing any more; with legs frozen by a hit, Space on a star only lets go, a slow drift off it
  await page.keyboard.press('KeyF'); await B(page, () => __battleroom.step(2)); const ownF = await B(page, () => __battleroom.player.fr.legs); await B(page, () => { __battleroom.freezeLegs(); __battleroom.step(2); });
  await page.keyboard.down('Space'); await page.keyboard.up('Space'); await B(page, () => __battleroom.step(2)); await frames(page);
  const legs = await B(page, () => ({ legs: __battleroom.player.fr.legs, v: +__battleroom.player.vel.length().toFixed(2) }));
  check('F does not freeze your own legs; with legs frozen, Space on a star only drifts you off it', !ownF && legs.legs && legs.v > 1 && legs.v < 3, legs);
  // fire: aim at the nearest visible enemy and click
  const fire = await B(page, () => { const b = __battleroom, w = b.world, s = b.player, T = b.THREE;
    const e = w.armies[1].soldiers.filter(x => !x.full)[0]; s.pos.copy(e.pos).add(new T.Vector3(0, 0, 3)); s.vel.set(0, 0, 0); // close enough that nobody drifts between
    // face it: camera looks down -Z by default, enemy is straight ahead
    b.P.bodyQ.identity(); b.P.pitch = 0; b.P.setDown = null; const shots = b.pilot.stats.shots; return { shots, target: e.id }; });
  // the click queues the shot; the view is reset in the same call that steps, so no frame (a slow set-down
  // animation from an earlier check, say) can turn it in between
  await page.mouse.down(); await page.mouse.up(); await B(page, () => { const b = __battleroom; b.P.setDown = null; b.P.bodyQ.identity(); b.P.pitch = 0; b.step(2); });
  const fired = await B(page, f => { const b = __battleroom, e = b.world.soldiers[f.target], ls = b.lastShot;
    return { shots: b.pilot.stats.shots - f.shots, hits: b.pilot.stats.hits, frozen: Object.entries(e.fr).filter(([, v]) => v).map(([k]) => k), target: f.target, shot: ls && { hit: ls.hit, part: ls.part, absorbed: ls.absorbed, from: ls.from.map(v => +v.toFixed(1)), to: ls.to.map(v => +v.toFixed(1)) }, targetAt: e.pos.toArray().map(v => +v.toFixed(1)) }; }, fire);
  check('left click fires; a point-blank shot freezes a part', fired.shots === 1 && fired.hits >= 1 && fired.frozen.length >= 1, fired);
  // pause / resume with the buttons (Esc is swallowed by pointer lock in real browsers)
  await B(page, () => { __battleroom.setManual(false); __battleroom.togglePause(true); }); await wait(300);
  check('pausing releases pointer lock so Resume is clickable', await B(page, () => !document.pointerLockElement));
  check('pause screen shows and the sim stops', await B(page, async () => { const t = __battleroom.world.time; await new Promise(r => setTimeout(r, 600)); return __battleroom.state.paused && !document.getElementById('pause').hidden && __battleroom.world.time === t; }));
  await page.click('#resumeBtn'); await wait(600);
  check('resume continues the battle', await B(page, () => __battleroom.state.mode === 'play'));
  await B(page, () => __battleroom.setManual(true));

  // takeover through the real Space key
  const tk = await (async () => {
    await B(page, () => { const b = __battleroom; window.__first = b.player; b.world.armies[0].soldiers.forEach(() => {}); });
    await B(page, () => { const b = __battleroom, w = b.world; const s = b.player; const { freezePart } = window.__simForTest || {}; s.fr = { head: true, torso: true, arms: true, legs: true }; s.full = true; s.disabled = true; s.outT = w.time; b.step(90); });
    await frames(page);
    const before = await B(page, () => ({ banner: !document.getElementById('frozenbanner').hidden, hint: document.getElementById('takeHint').textContent }));
    await page.keyboard.down('Space'); await page.keyboard.up('Space'); await B(page, () => __battleroom.step(2));
    return Object.assign(before, await B(page, () => ({ switched: __battleroom.player !== window.__first, takeovers: __battleroom.pilot.stats.takeovers, lead: __battleroom.world.armies[0].lead === __battleroom.player })));
  })();
  check('frozen: banner + hint, Space jumps into a toonmate who becomes the leader', tk.banner && /take over/.test(tk.hint) && tk.switched && tk.takeovers === 1 && tk.lead, tk);
  await shot(page, '04-after-takeover');

  // end screens: win by freeze, loss, draw, gate
  const endWith = async (setup, label) => {
    await B(page, () => { const b = __battleroom; b.startBattle(0); b.skipIntro(); b.setManual(true); });
    await B(page, setup); await B(page, () => { __battleroom.step(40); __battleroom.setManual(false); });
    await page.waitForFunction(() => __battleroom.state.mode === 'end', null, { polling: 250, timeout: 60000 }).catch(() => { }); // the outro runs on real frames
    return B(page, () => ({ mode: __battleroom.state.mode, verdict: document.getElementById('verdict').textContent, how: document.getElementById('endHow').textContent, stats: document.querySelectorAll('#endStats .stat').length, medals: document.querySelectorAll('#medals .medal').length }));
  };
  const freezeAll = side => b => b.world.soldiers.filter(s => s.army.side === side).forEach(s => { s.fr = { head: true, torso: true, arms: true, legs: true }; s.full = true; s.disabled = true; s.outT = 0; });
  let r = await endWith(() => __battleroom.world.soldiers.filter(s => s.army.side === 1).forEach(s => { s.full = s.disabled = true; s.fr = { head: true, torso: true, arms: true, legs: true }; s.outT = 0; }));
  check('freezing every enemy -> Victory screen with stats and medals', r.mode === 'end' && r.verdict === 'Victory' && r.stats === 10 && r.medals === 7, { ...r, how: r.how.slice(0, 40) });
  await shot(page, '05-victory');
  check('a drill win unlocks the next drill', await B(page, () => __battleroom.state.unlocked >= 2 && !document.getElementById('nextBtn').hidden));
  r = await endWith(() => __battleroom.world.soldiers.filter(s => s.army.side === 0).forEach(s => { s.full = s.disabled = true; s.fr = { head: true, torso: true, arms: true, legs: true }; s.outT = 0; }));
  check('your whole army frozen -> Frozen screen', r.mode === 'end' && r.verdict === 'Frozen', { mode: r.mode, verdict: r.verdict });
  r = await endWith(() => { __battleroom.world.time = 479.9; });
  check('time limit with no rout -> Draw', r.mode === 'end' && r.verdict === 'Draw' && /draw/.test(r.how), { mode: r.mode, verdict: r.verdict });
  await shot(page, '06-draw');
  r = await (async () => {
    await B(page, () => { const b = __battleroom; b.startBattle(0); b.skipIntro(); b.setManual(true); const w = b.world; const ours = w.armies[0].soldiers.filter(s => s.pilot == null);
      const C = [[-4, -4], [4, -4], [-4, 4], [4, 4]], R = 1.05; window.__hold = () => C.forEach(([x, y], i) => { const s = ours[i]; s.pos.set(x - Math.sign(x) * R, y - Math.sign(y) * R, -60 - R); s.vel.set(0, 0, 0); });
      for (let i = 0; i < 100; i++) { window.__hold(); b.step(1); } const run = ours[6]; run.pos.set(0, 0, -63); run.vel.set(0, 0, -2); for (let i = 0; i < 20; i++) { window.__hold(); b.step(1); } b.setManual(false); });
    await page.waitForFunction(() => __battleroom.state.mode === 'end', null, { polling: 250, timeout: 60000 }).catch(() => { }); return B(page, () => ({ mode: __battleroom.state.mode, verdict: document.getElementById('verdict').textContent }));
  })();
  check('four corners + a fifth through -> Gate screen', r.mode === 'end' && r.verdict === 'Gate', r);
  // the end-screen buttons
  await page.click('#retryBtn'); check('Play again -> brief', await B(page, () => __battleroom.state.mode === 'brief'));
  await page.click('#briefBack'); check('Back -> title', await B(page, () => __battleroom.state.mode === 'title'));
  check('standings table records the runs', await B(page, () => document.getElementById('standings').textContent.includes('gate rule') || document.getElementById('standings').textContent.includes('clean sweep')));

  // every drill boots, runs a while and has the expected armies
  for (const n of [0, 1, 2]) {
    const d = await B(page, n => { const b = __battleroom; b.startBattle(n); b.skipIntro(); b.setManual(true); b.step(600); const w = b.world; b.setManual(false);
      return { soldiers: w.soldiers.length, armies: w.armies.length, stars: w.stars.length, nan: w.soldiers.some(s => !Number.isFinite(s.pos.x + s.pos.y + s.pos.z)), inRoom: w.soldiers.every(s => Math.abs(s.pos.x) < 61 && Math.abs(s.pos.y) < 61 && Math.abs(s.pos.z) < 68) }; }, n);
    check(`drill ${n + 1} boots and runs 10 s cleanly`, d.soldiers === (n === 2 ? 120 : 80) && !d.nan && d.inRoom, d);
    await wait(800); await shot(page, `07-drill${n + 1}`);
  }

  // the arena: the menu, every mode on either side boots and runs, and the blade cuts and throws from the keyboard
  await B(page, () => __battleroom.toTitle()); await wait(300); await page.click('#arenaBtn');
  check('arena menu: four modes and a side choice', await B(page, () => !document.getElementById('arena').hidden && document.querySelectorAll('#modeCards .mode-card').length === 4 && document.querySelectorAll('#arenaSide button').length === 2));
  await page.click('#modeCards [data-m="survival"]');
  check('Dead Orbit offers Survivors or the Drift', await B(page, () => document.getElementById('arenaSide').textContent.includes('The Drift')));
  for (const [mode, side] of [['duel', 0], ['tdm', 1], ['ctf', 0], ['survival', 0], ['survival', 1]]) {
    const d = await B(page, ([mode, side]) => { const b = __battleroom; b.startBattle(mode, { side }); b.skipIntro(); b.setManual(true); b.step(600); const w = b.world; b.setManual(false);
      return { arena: w.arena, side: b.pilot.side, zombie: !!b.player.zombie, hud: document.body.classList.contains('arena'), nan: w.soldiers.some(s => !Number.isFinite(s.pos.x + s.pos.y + s.pos.z + s.q.w)),
        inRoom: w.soldiers.every(s => s.dormant || (Math.abs(s.pos.x) < 61 && Math.abs(s.pos.y) < 61 && Math.abs(s.pos.z) < 68)), wave: w.sv ? w.sv.wave : null }; }, [mode, side]);
    check(`arena ${mode} as side ${side} boots and runs 10 s cleanly`, d.arena && d.side === side && d.hud && !d.nan && d.inRoom && d.zombie === (mode === 'survival' && side === 1) && (mode !== 'survival' || d.wave >= 1), d);
    await wait(500); await shot(page, `08-arena-${mode}-${side}`);
  }
  const blade = await B(page, async () => {
    const b = __battleroom; b.startBattle('duel', { side: 0 }); b.skipIntro(); b.setManual(true); b.step(2);
    const me = b.player, foe = b.world.soldiers.find(s => s !== me);
    me.pos.set(0, 20, 10); me.vel.set(0, 0, 0); me.grab = false; me.contact = null; foe.pos.set(0, 20, 7.6); foe.vel.set(0, 0, 0); foe.grab = false; foe.contact = null; foe.ai.think = 99; foe.shieldT = -99;
    b.step(1); return { me: me.id };
  });
  await B(page, () => __battleroom.bladeSlash()); await B(page, () => __battleroom.step(2));
  const cut = await B(page, () => { const b = __battleroom, w = b.world, foe = w.soldiers.find(s => s !== b.player); return { cut: Object.values(foe.fr).some(Boolean), shoved: foe.vel.length() > 0.5, cuts: b.pilot.stats.cuts }; });
  check('a cut draws the blade and lands on the body in front: a part freezes and it is shoved away', cut.cut && cut.shoved && cut.cuts === 1, cut);
  // the blade is out now: the same button is the guard, for as long as it is held
  await B(page, () => { __battleroom.P.dragLook = true; __battleroom.step(40); }); await page.mouse.move(400, 225); await page.mouse.down({ button: 'right' }); const gUp = await B(page, () => { const b = __battleroom; b.step(2); return { guard: b.player.guard, cd: b.player.slashCd > 0 }; });
  await page.mouse.up({ button: 'right' }); const gDown = await B(page, () => { const b = __battleroom; b.step(2); return b.player.guard; });
  check('with the blade out a held right click is the guard, not a cut, and letting go lowers it', gUp.guard && !gUp.cd && !gDown, { gUp, gDown });
  await page.keyboard.press('KeyT'); await B(page, () => __battleroom.step(2));
  const thrown = await B(page, () => { const b = __battleroom; return { blade: b.player.blade, inFlight: b.world.blades.length, label: document.getElementById('bladeV').textContent, recoil: b.player.vel.z }; });
  check('T throws the blade: it flies, you recoil, and the suit shows it gone', !thrown.blade && thrown.inFlight === 1 && thrown.recoil > 0.3, thrown);
  // with none left, a frozen body's blade: the hint points at it on the way in, touching it moves the blade and says so.
  // The HUD does not run under the freecam, so it is read first and the camera only goes behind the body for the picture
  const near = await B(page, async () => { const b = __battleroom, w = b.world, me = b.player, foe = w.soldiers.find(s => s !== me), hint = document.getElementById('hint'); w.blades.length = 0; me.vel.set(0, 0, 0); foe.full = true; foe.vel.set(0, 0, 0); foe.spin.set(0, 0, 0); foe.pos.set(0, 20, me.pos.z - 4.5); b.step(1); for (let i = 0; i < 150 && !/take its blade/.test(hint.textContent); i++) await new Promise(r => setTimeout(r, 100)); return { hint: hint.textContent, blade: me.blade, body: foe.blade }; });
  check('with no blade, a frozen body nearby that has one raises the hint', /take its blade/.test(near.hint) && !near.blade && near.body, near);
  const behind = () => { const b = __battleroom, foe = b.world.soldiers.find(s => s !== b.player), c = new b.THREE.Vector3(0.6, 0.5, -2.6).applyQuaternion(foe.q).add(foe.pos); b.freecam(c.toArray(), foe.pos.toArray()); };
  await B(page, behind); await wait(800); await shot(page, '09-loot-before'); await B(page, () => __battleroom.freecam(null));
  const took = await B(page, async () => { const b = __battleroom, w = b.world, me = b.player, foe = w.soldiers.find(s => s !== me), hint = document.getElementById('hint'), lab = document.getElementById('bladeV'); foe.pos.set(0, 20, me.pos.z - 1.5); b.step(1); const feed = document.getElementById('feed').textContent; for (let i = 0; i < 150 && (/take its blade/.test(hint.textContent) || lab.textContent === 'None'); i++) await new Promise(r => setTimeout(r, 100)); return { blade: me.blade, body: foe.blade, feed, hint: hint.textContent, label: lab.textContent, stat: b.pilot.stats.pickups }; });
  check('touching it moves the blade off the body, with a message and the stat', took.blade && !took.body && /Blade taken off a frozen enemy/.test(took.feed) && !/take its blade/.test(took.hint) && took.label !== 'None' && took.stat === 1, took);
  await B(page, behind); await wait(800); await shot(page, '09-loot-after');
  await B(page, () => __battleroom.freecam(null));
  await B(page, () => __battleroom.setManual(false));

  // the whole training course, step by step, by its own checks
  const train = await B(page, async () => {
    const b = __battleroom; b.startBattle('train'); b.skipIntro(); b.setManual(true);
    const T = b.THREE, w = () => b.world, s = () => b.player, seen = [];
    const steps = b.tutorial.steps, air = () => { s().contact = null; s().grab = false; s().crawl = null; s().absorb = null; s().swing = null; if (s().hold) s().holdS.until = 0; };
    for (let guard = 0; guard < 60 && !b.tutorial.done; guard++) {
      const st = steps[b.tutorial.step]; seen.push(st.t); const nearStar = w().stars.slice().sort((x, y) => y.h.x - x.h.x)[2];
      switch (st.t) {
        case 'Look around': b.look(400, 0); break;
        case 'Push off the wall': case 'A long push': air(); s().pos.set(0, -7, 58.9); s().vel.set(0, 0, 0); s().grab = true; b.step(3); b.pushDown(); await new Promise(r => setTimeout(r, st.t === 'A long push' ? 650 : 10)); b.step(1); b.pushUp(); break;
        case 'Catch a star': air(); s().pos.set(nearStar.c.x, nearStar.c.y, nearStar.max.z + 2); s().vel.set(0, 0, -3); b.step(60); break;
        case 'Crawl along it': b.keys.add('KeyD'); b.step(120); b.keys.delete('KeyD'); break;
        case 'Trim your flight': air(); s().pos.set(0, 20, 0); s().vel.set(0, 0, 2); b.keys.add('KeyW'); b.step(40); b.keys.delete('KeyW'); break;
        case 'Kick through': air(); s().pos.set(nearStar.c.x, nearStar.c.y, nearStar.max.z + 2.5); s().vel.set(0, 0, -5); for (let i = 0; i < 40 && !s().absorb; i++) b.step(1); b.pushDown(); b.step(2); break;
        case 'Swing round a star': { air(); s().pos.set(nearStar.max.x + 2, nearStar.c.y, nearStar.max.z + 14); s().vel.set(0, 0, -9); b.keys.add('ShiftLeft'); for (let i = 0; i < 120 && !s().swing; i++) b.step(1); b.step(10); b.keys.delete('ShiftLeft'); break; }
        // the keys are real events on the page; the room around them is placed, somewhere a rope reaches
        case 'Two ropes': case 'Cut a rope': { air(); b.P.bodyQ.identity(); b.P.pitch = 0; s().vel.set(0, 0, 0); b.step(1); s().lines = 2; let spot = false;
          for (let y = -24; y <= 24 && !spot; y += 8) for (let x = -24; x <= 24 && !spot; x += 8) { s().pos.set(x, y, -30); spot = w().stars.every(c => c.c.distanceTo(s().pos) > 14 + c.h.x) && !!b.pickAnchor(s(), w()); }
          s().vel.set(0, 0, 0); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); b.step(1); if (st.t === 'Two ropes') { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' })); b.step(30); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyQ' })); } else { b.bladeSlash(); b.step(30); } window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); b.step(2); break; }
        case 'Fire a rope': case 'The whip': { air(); b.P.bodyQ.identity(); b.P.pitch = 0; s().vel.set(0, 0, 0); b.step(1); s().lines = 2; let spot = false;
          for (let y = -24; y <= 24 && !spot; y += 8) for (let x = -24; x <= 24 && !spot; x += 8) { s().pos.set(x, y, -30); spot = w().stars.every(c => c.c.distanceTo(s().pos) > 14 + c.h.x) && !!b.pickAnchor(s(), w()); }
          s().vel.set(0, st.t === 'The whip' ? 20 : 0, 0); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); b.step(20); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); b.step(2); break; }
        case 'The flying balls': b.pilot.stats.kills = 5; break;
        case 'Kick off a ball': { air(); const o = w().armies[1].soldiers[0]; s().pos.copy(o.pos); s().pos.z += 2; s().vel.set(0, 0, 0); b.step(1); s().pos.copy(o.pos); s().pos.z += 2; b.pushDown(); b.step(2); break; }
        case 'Hold a body as a shield': { air(); const o = w().armies[1].soldiers[1]; s().vel.set(0, 0, 0); s().pos.copy(o.pos); s().pos.z += 2; s().vel.copy(o.vel); b.keys.add('ShiftLeft'); b.step(3); b.keys.delete('ShiftLeft'); break; }
        case 'Knees up': b.toggleTuck(true); break;
        case 'Draw your blade': b.bladeSlash(); b.step(2); break;
        case 'Guard': if (s().hand !== 'blade') { b.swapWeapon(); b.step(2); } b.P.bladeHold = 1; b.step(3); b.P.bladeHold = null; break;
        case 'Both hands free': window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyY' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyY' })); break;
        case 'Give an order': b.orderFromPlayer('hold'); break;
        case 'Through the far gate': air(); s().pos.set(0, 0, -62); s().vel.set(0, 0, -1); break;
      }
      b.step(40);
    }
    b.setManual(false);
    return { done: b.tutorial.done, seen: seen.length, total: steps.length, stuck: b.tutorial.done ? null : seen[seen.length - 1] };
  });
  await page.waitForFunction(() => __battleroom.state.mode === 'end', null, { polling: 250, timeout: 60000 }).catch(() => { });
  const trainEnd = await B(page, () => ({ mode: __battleroom.state.mode, verdict: document.getElementById('verdict').textContent }));
  check('training: all steps complete and the course clears', train.done && trainEnd.verdict === 'Cleared', { ...train, ...trainEnd });

  // the sphere: pick it on the title screen; it stands up behind the menu, plays, and trims
  await B(page, () => __battleroom.toTitle()); await wait(300); await page.click('#mapPick button[data-v="sphere"]');
  const sph = await B(page, () => { const b = __battleroom, w0 = b.world.map; b.startBattle(0); b.skipIntro(); b.setManual(true); const s = b.player; b.step(2); const onHub = !!s.contact, o = s.pos.clone();
    b.pushDown(); b.step(1); b.pushUp(); b.step(20); const v0 = s.vel.clone(); b.keys.add('KeyD'); b.step(30); b.keys.delete('KeyD'); const trim = document.getElementById('trimV').textContent;
    return { w0, map: b.world.map, octa: b.world.stars.every(st => st.s > 0), onHub, flew: s.pos.distanceTo(o), steered: s.vel.distanceTo(v0), trim }; });
  await frames(page);
  check('the sphere: chosen on the title, stars are octahedra, you start on a hub, a push flies and WASD steers', sph.w0 === 'sphere' && sph.map === 'sphere' && sph.octa && sph.onHub && sph.flew > 2 && sph.steered > 1.5, sph);
  await shot(page, '02-sphere');
  // the room carries the armies' colours: start two real battles and read the bright pixels of the enemy's half off the buffer (Low draws straight to it).
  // The gate is out of frame and the neon and lamps are unlit, so only the baked colours can change them; on a room without them they are the same white
  const halfColor = n => B(page, n => new Promise(done => { const b = __battleroom; b.startBattle(n); b.skipIntro(); b.setManual(true); b.freecam([0, 0, -20], [50, 0, -50]); let k = 4;
    const f = () => { if (--k > 0) return requestAnimationFrame(f); const gl = b.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4), sum = [0, 0, 0];
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let i = 0; i < px.length; i += 4) if (Math.max(px[i], px[i + 1], px[i + 2]) > 150) for (let c = 0; c < 3; c++) sum[c] += px[i + c];
      b.freecam(null); done(sum); }; requestAnimationFrame(f); }), n);
  const halfOrange = await halfColor(0), halfPurple = await halfColor(2), redOverBlue = c => c[0] / c[2];
  check('the enemy\'s half of the room takes the enemy army\'s colour: redder against orange than against purple', redOverBlue(halfOrange) > redOverBlue(halfPurple) * 1.1, { halfOrange, halfPurple });
  await B(page, () => { const b = __battleroom; b.setManual(false); b.toTitle(); }); await wait(300); await page.click('#mapPick button[data-v="steel"]');
  check('the cube comes back when picked', await B(page, () => __battleroom.world.map === 'steel'));

  // a swing, the way a player does it: fly close past a star holding Shift, turn the corner, let go, keep flying
  const sw = await B(page, () => { const b = __battleroom; b.SET.map = 'sphere'; b.startBattle('train', { practice: true }); b.skipIntro(); b.setManual(true); const s = b.player, st = b.world.cover.slice().sort((x, y) => y.s - x.s).find(x => Math.abs(x.c.z) < 30) || b.world.cover[0];
    s.pos.set(st.max.x + 2, st.c.y, st.c.z + 16); s.vel.set(0, 0, -10); s.contact = null; s.grab = false; b.step(1); b.keys.add('ShiftLeft'); let swung = false, maxTurn = 0; for (let i = 0; i < 200; i++) { b.step(1); if (s.swing) swung = true; if (swung) maxTurn = Math.max(maxTurn, Math.acos(Math.max(-1, Math.min(1, -s.vel.z / (s.vel.length() || 1)))));  if (maxTurn > 0.8) break; } b.keys.delete('ShiftLeft'); b.step(3); const r = { swung, turn: +(maxTurn * 57.3).toFixed(0), after: +s.vel.length().toFixed(1), still: !!s.swing, hint: document.getElementById('hint').textContent }; b.setManual(false); b.SET.map = 'steel'; return r; });
  check('a swing: Shift past a star catches, turns you round it, and letting go flies on at speed', sw.swung && sw.turn > 40 && sw.after > 8 && !sw.still, sw);

  // keys, help and the match setup
  await B(page, () => { const b = __battleroom; b.toTitle(); b.openSettings('title'); }); await wait(200);
  await page.evaluate(() => document.querySelector('details.keys').open = true);
  await page.click('.keybtn[data-act="tuck"]'); await page.keyboard.press('KeyJ');
  const bound = await B(page, () => { const txt = document.querySelector('.keybtn[data-act="tuck"]').textContent; __battleroom.closeSettings(); __battleroom.startBattle(0); __battleroom.skipIntro(); return txt; });
  await wait(300); const tk0 = await B(page, () => __battleroom.P.tucked); await page.keyboard.press('KeyJ'); const tk1 = await B(page, () => __battleroom.P.tucked); await page.keyboard.press('KeyC'); const tk2 = await B(page, () => __battleroom.P.tucked);
  check('a rebound key works, and the old key no longer does', bound === 'J' && tk1 !== tk0 && tk2 === tk1, { bound, tk0, tk1, tk2 });
  await B(page, () => { __battleroom.openSettings('title'); document.getElementById('keysReset').click(); __battleroom.closeSettings(); });
  await B(page, () => { const b = __battleroom; b.startBattle(0); b.skipIntro(); }); await wait(300); await page.keyboard.press('KeyH');
  const help = await B(page, () => ({ mode: __battleroom.state.mode, shown: !document.getElementById('help').hidden, keys: document.querySelectorAll('#helpKeys kbd').length, paused: __battleroom.state.paused }));
  check('H opens quick help over a paused battle, listing the keys', help.mode === 'help' && help.shown && help.keys > 15 && help.paused, help);
  await shot(page, '02-help'); await page.keyboard.press('KeyH'); check('H closes it and play resumes', await B(page, () => __battleroom.state.mode === 'play' && !__battleroom.state.paused));
  await B(page, () => { __battleroom.toTitle(); }); await wait(200); await page.click('#mapPick [data-k="map"] button[data-v="deep"]'); await page.click('#mapPick [data-k="arms"] button[data-v="blades"]'); for (let i = 0; i < 3; i++) await page.click('#mapPick .stepper[data-side="0"] button[data-d="1"]');
  const deep = await B(page, () => { const b = __battleroom; b.startBattle('tdm'); b.skipIntro(); b.setManual(true); b.step(3); const w = b.world; const r = { map: w.map, ours: w.armies[0].soldiers.length, arms: w.arms, hand: b.player.hand }; b.setManual(false); return r; });
  check('the menus set the room, the arms and a team size', deep.map === 'deep' && deep.arms === 'blades' && deep.hand === 'blade' && deep.ours === 10, deep);
  await wait(300); await shot(page, '02-deep');
  await B(page, () => { __battleroom.toTitle(); }); await wait(200); await page.click('#mapPick [data-k="map"] button[data-v="steel"]'); await page.click('#mapPick [data-k="arms"] button[data-v="standard"]'); await B(page, () => { __battleroom.SET.teams[0] = null; __battleroom.SET.teams[1] = null; });

  // narrow screens
  await page.setViewportSize({ width: 400, height: 800 }); await B(page, () => __battleroom.toTitle()); await wait(800);
  const ovf = () => B(page, () => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('.plate')].filter(p => !p.closest('[hidden]')).some(p => p.scrollWidth > p.clientWidth + 1));
  check('no horizontal overflow at 400 px: title', !(await ovf()));
  for (const px of [360, 320]) { await page.setViewportSize({ width: px, height: 700 }); await wait(200); check(`no horizontal overflow at ${px} px: title`, !(await ovf())); }
  await page.setViewportSize({ width: 400, height: 800 }); await wait(200);
  await B(page, () => __battleroom.openSettings('title')); check('no horizontal overflow at 400 px: settings', !(await ovf()));
  await page.setViewportSize({ width: 320, height: 700 }); await wait(200); await B(page, () => { document.querySelector('details.keys').open = true; }); await wait(100); check('no horizontal overflow at 320 px: settings, keys open', !(await ovf())); await B(page, () => { document.querySelector('details.keys').open = false; __battleroom.closeSettings(); __battleroom.openHelp('title'); }); await wait(100); check('no horizontal overflow at 320 px: help', !(await ovf())); await B(page, () => { __battleroom.closeHelp(); __battleroom.openArena(); }); await wait(100); check('no horizontal overflow at 320 px: arena', !(await ovf())); await B(page, () => { __battleroom.toTitle(); __battleroom.openSettings('title'); }); await page.setViewportSize({ width: 400, height: 800 }); await wait(200);
  // the armed reset button has the longest words on the screen: it must fit, on the plate, at the narrowest phone
  await page.click('#resetSettings');
  for (const px of [400, 320]) { await page.setViewportSize({ width: px, height: 700 }); await wait(200); const fit = await B(page, () => { const b = document.getElementById('resetSettings'), r = b.getBoundingClientRect(), p = b.closest('.plate').getBoundingClientRect(); return { text: b.textContent, inPlate: r.left >= p.left - 1 && r.right <= p.right + 1, w: Math.round(r.width), plate: Math.round(p.width) }; }); check(`the armed reset button fits at ${px} px`, !(await ovf()) && fit.inPlate && fit.text === 'Click again to reset', fit); }
  await page.setViewportSize({ width: 400, height: 800 }); await wait(200);
  await B(page, () => { __battleroom.closeSettings(); __battleroom.startBattle(0); __battleroom.skipIntro(); }); await wait(600); check('no horizontal overflow at 400 px: HUD', !(await ovf()));
  await page.close();

  /* ---------- phone (touch) ---------- */
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const phone = await ctx.newPage(); watch(phone);
  await phone.goto(URL_); await wait(4000);
  check('touch mode detected on a phone', await B(phone, () => document.body.classList.contains('touch')));
  await phone.tap('#trainBtn'); await wait(300); await B(phone, () => __battleroom.skipIntro()); await wait(500);
  check('touch controls appear in play', await B(phone, () => !document.getElementById('touch').hidden));
  await B(phone, () => __battleroom.setManual(true));
  const tp = await (async () => {
    const box = await phone.locator('#tPush').boundingBox();
    await phone.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await B(phone, () => __battleroom.step(3));
    return B(phone, () => ({ pushes: __battleroom.pilot.stats.pushes, v: +__battleroom.player.vel.length().toFixed(1) }));
  })();
  check('tapping Push pushes off', tp.pushes === 1 && tp.v > 5, tp);
  await B(phone, () => __battleroom.setManual(false)); await wait(1000); await shot(phone, '08-phone-play');
  // the arena on a phone, upright and on its side: no control under another or under the HUD; tap Blade cuts, hold it throws;
  // a thumb dragging on Fire turns the view
  const overlaps = () => B(phone, () => {
    const vis = el => el && !el.closest('[hidden]') && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
    const ctl = [...document.querySelectorAll('#touch button, #stick')].filter(vis), hud = [...document.querySelectorAll('#hud .hud-box, #gatehud, #feed div, #killfeed div')].filter(vis);
    const r = el => el.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const out = []; ctl.forEach((a, i) => { for (const b of ctl.slice(i + 1)) if (hit(r(a), r(b))) out.push(a.id + '/' + b.id); for (const b of hud) if (hit(r(a), r(b))) out.push(a.id + '/' + (b.id || b.className || b.textContent.slice(0, 12))); });
    const off = ctl.filter(a => { const b = r(a); return b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight; }).map(a => a.id);
    return { out, off, n: ctl.length };
  });
  for (const vp of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
    await phone.setViewportSize(vp);
    await B(phone, () => { const b = __battleroom; b.startBattle('tdm', { side: 0 }); b.skipIntro(); }); await wait(900);
    const o = await overlaps(); check(`phone ${vp.width > vp.height ? 'landscape' : 'portrait'}: every control in reach, none under another or under the HUD`, o.n >= 6 && !o.out.length && !o.off.length, o);
  }
  await B(phone, () => { const b = __battleroom; b.setManual(true); const me = b.player, foe = b.world.soldiers.find(s => s.army.side === 1);
    me.pos.set(0, 20, 10); me.vel.set(0, 0, 0); me.grab = false; me.contact = null; foe.pos.set(0, 20, 7.6); foe.vel.set(0, 0, 0); foe.grab = false; foe.contact = null; foe.ai.think = 99; foe.shieldT = -99;
    for (const s of b.world.soldiers) if (s !== me && s !== foe) s.pos.set(40, 50, s.id * 3); b.P.bodyQ.identity(); b.P.pitch = 0; b.step(1); });
  const bb = await phone.locator('#tBlade').boundingBox(), bx = bb.x + bb.width / 2, by = bb.y + bb.height / 2;
  const cdp = await ctx.newCDPSession(phone);
  // touches carry their own timestamps: a slow software-rendered frame between two dispatches must not stretch a tap into a hold
  const touch = (type, x, y, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }], ...(at ? { timestamp: at } : {}) });
  const t0 = Date.now() / 1000;
  await touch('touchStart', bx, by, t0); await touch('touchEnd', 0, 0, t0 + 0.06); await B(phone, () => __battleroom.step(2));
  const tc = await B(phone, () => ({ cuts: __battleroom.pilot.stats.cuts, blade: __battleroom.player.blade }));
  check('phone: a tap on Blade cuts', tc.cuts === 1 && tc.blade, tc);
  // the blade is out now: holding the button is the guard, and Throw is the throw
  await touch('touchStart', bx, by); const held = await B(phone, () => { __battleroom.step(2); return __battleroom.player.guard; });
  await frames(phone, 2); const db = await phone.locator('#tThrow').boundingBox(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bx, y: by, id: 1 }, { x: db.x + db.width / 2, y: db.y + db.height / 2, id: 2 }] }); await touch('touchEnd', 0, 0); await B(phone, () => __battleroom.step(2));
  const th = await B(phone, () => ({ blade: __battleroom.player.blade, flying: __battleroom.world.blades.filter(b => b.owner === __battleroom.player.id).length, label: document.getElementById('tBlade').firstChild.textContent }));
  check('phone: holding Blade guards, Throw throws, and the button says it is gone', held && !th.blade && th.flying === 1, { held, ...th });
  const fb = await phone.locator('#tFire').boundingBox(), fx = fb.x + fb.width / 2, fy = fb.y + fb.height / 2;
  const q0 = await B(phone, () => __battleroom.P.bodyQ.toArray());
  await touch('touchStart', fx, fy); for (let k = 1; k <= 6; k++) await touch('touchMove', fx - k * 12, fy); await touch('touchEnd');
  const q1 = await B(phone, () => ({ q: __battleroom.P.bodyQ.toArray(), shots: __battleroom.pilot.stats.shots }));
  check('phone: dragging a thumb across Fire turns the view while it fires', q1.q.some((v, i) => Math.abs(v - q0[i]) > 0.02), { q0, ...q1 });
  await B(phone, () => __battleroom.setManual(false)); await wait(600); await shot(phone, '09-phone-arena');
  { // these names stay in this block: the file's one scope is crowded
  // the words on a phone name the buttons on it: every briefing, arena text, tutorial step and help line, reached by thumb where a thumb can
  const keyWord = s => (/\bWASD\b|left click|right click|\bclick\b|\bmouse\b|\bSpace\b|\bShift\b|\bEsc\b|\bRMB\b|\bLMB\b/i.exec(s) || /<kbd>[A-Z0-9]<\/kbd>|\bPress [A-Z]\b|\bwith [A-Z]\b|\([A-Z]\)/.exec(s) || [null])[0];
  const said = id => B(phone, id => document.getElementById(id).innerHTML, id);
  const words = async (name, texts) => { const bad = texts.filter(keyWord).map(t => [keyWord(t), t.slice(0, 80)]); check(`phone words: ${name} name no key (${texts.length} read)`, texts.length && texts.every(t => t.trim()) && !bad.length, bad.length ? bad : undefined); };
  await phone.setViewportSize({ width: 390, height: 844 }); await B(phone, () => { const b = __battleroom; b.setManual(false); b.toTitle(); }); await wait(300);
  await words('the title screen', [await B(phone, () => document.getElementById('title').innerText)]);
  const briefs = []; for (let i = 0, n = await B(phone, () => __battleroom.BATTLES.length); i < n; i++) { await phone.tap(`#battleChips .chip[data-i="${i}"]`); await phone.tap('#startBtn'); briefs.push(await said('briefText'), await said('briefTip')); await phone.tap('#briefBack'); }
  await words('every drill briefing and tip', briefs); check('phone words: a drill tip names its button, and none of them Set down', /Tap Tuck/.test(briefs[1]) && /\(Orders\)/.test(briefs[1]) && !briefs.some(t => /Set down|own legs/i.test(t)), briefs[1]);
  await phone.tap('#arenaBtn'); const arenas = []; for (const m of await B(phone, () => Object.keys(__battleroom.MODES))) { await phone.tap(`#modeCards [data-m="${m}"]`); arenas.push(await said('arenaText'), await said('arenaTip')); }
  await words('every arena text and tip', arenas); check('phone words: the survival tip says Grab, in its own sentence', arenas.some(t => /Hold Grab next to/.test(t)), arenas[7]); await phone.tap('#arenaBack');
  await phone.tap('#trainBtn'); await wait(300); await B(phone, () => { const b = __battleroom; b.skipIntro(); b.setManual(true); });
  const steps = await B(phone, () => { const b = __battleroom, out = []; for (let i = 0; i < b.tutorial.steps.length; i++) { out.push(document.getElementById('promptS').innerHTML); if (i < b.tutorial.steps.length - 1) b.tutorialNext(); } return out; });
  await words('every tutorial step', steps); check('phone words: tutorial steps name the buttons, and no roll', steps.length === 21 && /<kbd>Rope L<\/kbd>/.test(steps[8]) && /<kbd>Move stick<\/kbd>/.test(steps[3]) && !/roll\./.test(steps[3]) && /<kbd>Push<\/kbd>/.test(steps[1]) && /Tap <kbd>Fire<\/kbd>/.test(steps[11]) && !steps.some(t => /Frz legs|Set down|own legs/i.test(t)) && /Fire<\/kbd> jumps you/.test(steps[20]), steps[3]);
  await B(phone, () => __battleroom.setManual(false));
  await phone.tap('#tPause'); await wait(200); await phone.tap('#pauseHelp'); await wait(200); await words('the help screen', [await B(phone, () => document.getElementById('help').innerText), await said('helpKeys'), await said('helpFlow')]); await phone.tap('#helpClose'); await wait(100);
  await phone.tap('#pauseSettings'); await wait(200); await words('Settings', [await B(phone, () => document.getElementById('settings').innerText)]); check('phone: no key bindings in Settings', await B(phone, () => getComputedStyle(document.querySelector('details.keys')).display === 'none')); await phone.tap('#settingsClose'); await wait(100); await phone.tap('#resumeBtn'); await wait(300);
  // a thumb opens Orders: no letters on the panel, and an order taken from it counts
  await phone.tap('#tOrders'); await wait(200); check('phone: the orders panel shows no keys', await B(phone, () => [...document.querySelectorAll('#orders button kbd')].every(k => getComputedStyle(k).display === 'none')));
  await B(phone, () => __battleroom.setManual(true)); const ord0 = await B(phone, () => __battleroom.pilot.stats.orders); await phone.tap('#orders button[data-order="hold"]'); await B(phone, () => __battleroom.step(2)); const ord1 = await B(phone, () => __battleroom.pilot.stats.orders); check('phone: tapping an order on the panel gives it', ord1 > ord0, { ord0, ord1 });
  // a pad in a phone's hand keeps the pad's words, and pulling it hands them back to the buttons. The pad is a stub, as in tools/e2e-pad.cjs
  await B(phone, () => { const b = __battleroom; b.startBattle('train'); b.skipIntro(); b.setManual(false); while (b.tutorial.step < 7) b.tutorialNext(); window.__tb = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })); window.__tp = [{ id: 'stub', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: __tb }, null, null, null]; Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => __tp }); });
  await frames(phone, 2); await B(phone, () => { Object.assign(__tb[0], { pressed: true, touched: true, value: 1 }); }); await phone.waitForFunction(() => __battleroom.input.pad, null, { polling: 50, timeout: 20000 }).catch(() => { }); await B(phone, () => { Object.assign(__tb[0], { pressed: false, touched: false, value: 0 }); }); await frames(phone, 3);
  const padded = await B(phone, () => ({ pad: __battleroom.input.pad, s: document.getElementById('promptS').innerHTML })); check('phone with a pad: the tutorial names the pad', padded.pad && /<kbd>LB<\/kbd>/.test(padded.s) && !/<kbd>Grab<\/kbd>/.test(padded.s), padded);
  check('phone with a pad: the look speed for a stick is offered', await B(phone, () => !document.getElementById('sPadLook').closest('.setting').hidden));
  await B(phone, () => { __tp[0] = null; }); await frames(phone, 3); const unpad = await B(phone, () => ({ pad: __battleroom.input.pad, s: document.getElementById('promptS').innerHTML })); check('phone, pad pulled: the tutorial names the buttons again', !unpad.pad && /<kbd>Grab<\/kbd>/.test(unpad.s), unpad);
  check('phone, pad pulled: the look speed for a stick is gone', await B(phone, () => document.getElementById('sPadLook').closest('.setting').hidden));
  // the hint line is on: its longest line never on the crosshair or a control, at the smallest phone too, and out of the way of a prompt
  const clearRoom = b => { for (const o of b.world.soldiers) if (o !== b.player) o.pos.set(40, 50, o.id * 3); };
  for (const vp of [{ width: 844, height: 390 }, { width: 390, height: 844 }, { width: 568, height: 320 }]) {
    const tag = `${vp.width}x${vp.height}`; await phone.setViewportSize(vp); await wait(200);
    await B(phone, () => { const b = __battleroom; b.startBattle('train'); b.skipIntro(); b.setManual(true); b.step(2); }); await frames(phone, 2);
    const under = await B(phone, () => ({ prompt: !document.getElementById('prompt').hidden, hint: !document.getElementById('hint').hidden })); check(`phone ${tag}: the hint gives way to a tutorial prompt`, under.prompt && !under.hint, under);
    await B(phone, () => { const b = __battleroom; b.startBattle(0); b.skipIntro(); b.setManual(true); b.step(2); }); await frames(phone, 2); await B(phone, `(${clearRoom})(__battleroom)`);
    await phone.tap('#tPush'); await B(phone, `(${clearRoom})(__battleroom)`); await B(phone, () => __battleroom.step(4)); await frames(phone, 2);
    const hint = await B(phone, () => { const h = document.getElementById('hint'), r = h.getBoundingClientRect(), hit = (e, x = r) => { const q = e.getBoundingClientRect(); return getComputedStyle(e).display !== 'none' && q.width && q.left < x.right && q.right > x.left && q.top < x.bottom && q.bottom > x.top; }, cross = document.getElementById('cross'), feed = document.getElementById('feed'); return { shown: !h.hidden, text: h.innerHTML, top: Math.round(r.top), bottom: Math.round(r.bottom), on: [...document.querySelectorAll('#touch button, #stick, #cross, #charge')].filter(e => hit(e)).map(e => e.id), feedOnCross: hit(feed, cross.getBoundingClientRect()) }; });
    check(`phone ${tag}: the long flight hint names the buttons, clear of the crosshair and every control`, hint.shown && /<kbd>Move stick<\/kbd> trim/.test(hint.text) && /<kbd>Push<\/kbd>/.test(hint.text) && !keyWord(hint.text) && !hint.on.length && !hint.feedOnCross, hint);
    await B(phone, () => { __battleroom.freezeLegs(); __battleroom.step(2); }); await frames(phone, 2);
    const legs = await B(phone, () => ({ legs: __battleroom.player.fr.legs, off: document.getElementById('tPush').classList.contains('off'), text: document.getElementById('hint').innerHTML })); check(`phone ${tag}: legs frozen, the hint stops offering Push`, legs.legs && legs.off && !/Push/.test(legs.text) && /<kbd>Grab<\/kbd>/.test(legs.text), legs);
  }
  // in a clinch with the blade in hand, the hint's button is the one that cuts: two real thumbs, Grab held and the button that reads Cut tapped
  const setClinch = () => B(phone, () => { const b = __battleroom, me = b.player, foe = b.world.soldiers.find(s => s.army.side === 1); me.pos.set(0, 20, 10); me.vel.set(0, 0, 0); me.grab = false; me.contact = null; foe.pos.set(0, 20, 8.6); foe.vel.set(0, 0, 0); foe.grab = false; foe.contact = null; foe.ai.think = 99; foe.shieldT = -99; b.P.bodyQ.identity(); b.P.pitch = 0; window.__foe = foe; b.step(1); });
  const center = async id => { const r = await phone.locator(id).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  const startIn = async (mode, arms) => { await B(phone, `(b => { b.SET.arms = '${arms}'; b.startBattle('${mode}', { side: 0 }); b.skipIntro(); b.setManual(true); b.step(2); (${clearRoom})(b); })(__battleroom)`); await frames(phone, 2); };
  const inClinch = async () => { const gp = { ...(await center('#tGrab')), id: 1 }; await setClinch(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [gp] }); await B(phone, () => __battleroom.step(3)); await frames(phone, 2); return gp; };
  const hintNow = () => B(phone, () => ({ hand: __battleroom.player.hand, held: __battleroom.player.hold === __foe, cuts: __battleroom.pilot.stats.cuts, text: document.getElementById('hint').innerHTML, fire: document.getElementById('tFire').textContent }));
  await startIn('tdm', 'standard'); const gunClinch = await inClinch().then(hintNow); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); check('phone: in a clinch with the gun in hand, the hint says Blade cuts', gunClinch.held && gunClinch.hand === 'gun' && /<kbd>Blade<\/kbd> cut/.test(gunClinch.text), gunClinch);
  await startIn('tdm', 'standard'); await phone.tap('#tBlade'); await B(phone, () => __battleroom.step(60)); const gp = await inClinch();
  const clinch = await hintNow(); check('phone: in a clinch with the blade in hand, the hint names Cut, the button reading it', clinch.held && clinch.hand === 'blade' && clinch.fire === 'Cut' && /tap <kbd>Cut<\/kbd>/.test(clinch.text) && !/<kbd>(Blade|Fire)<\/kbd>/.test(clinch.text), clinch);
  const fp = { ...(await center('#tFire')), id: 2 }; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [gp, fp] }); await B(phone, () => __battleroom.step(3)); const cutDone = await B(phone, () => ({ cuts: __battleroom.pilot.stats.cuts, foe: __foe.fr })); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  check('phone: and a tap on it does cut the one you hold', cutDone.cuts > clinch.cuts, { before: clinch.cuts, ...cutDone });
  // out of action the button reads Fire, as the take-over words say
  await B(phone, () => { const b = __battleroom; b.SET.arms = 'standard'; b.startBattle(0); b.skipIntro(); b.setManual(true); b.step(2); }); await frames(phone, 2); await phone.tap('#tBlade'); await B(phone, () => __battleroom.step(2)); const drawn = await B(phone, () => __battleroom.player.hand);
  await B(phone, () => { const b = __battleroom, s = b.player; s.fr.head = s.fr.torso = s.fr.arms = s.fr.legs = true; s.full = s.disabled = true; s.outT = b.world.time; b.step(90); }); await frames(phone, 2);
  const outed = await B(phone, () => ({ fire: document.getElementById('tFire').textContent, take: document.getElementById('takeHint').textContent, shown: !document.getElementById('takeHint').hidden })); check('phone: frozen with the blade in hand, the button reads Fire and the take-over words say Tap Fire', drawn === 'blade' && outed.fire === 'Fire' && outed.shown && /^Tap Fire · take over/.test(outed.take), { drawn, ...outed });
  // a flag carrier with the blade in hand: the button says tap: gun, and the words' hold still throws the flag
  await startIn('ctf', 'standard'); await phone.tap('#tBlade'); await B(phone, () => { const b = __battleroom, s = b.player, f = b.world.flags[1]; b.step(60); s.pos.copy(f.pos); s.vel.set(0, 0, 0); s.contact = null; b.step(3); }); await frames(phone, 2);
  const carrying = await B(phone, () => { const t = document.getElementById('tBlade'); return { carry: !!__battleroom.player.carry, hand: __battleroom.player.hand, name: t.firstChild.textContent, small: t.lastChild.textContent, feed: document.getElementById('feed').innerText }; });
  check('phone: a flag carrier with the blade in hand: Flag, tap: gun, and the log says to hold the Flag button', carrying.carry && carrying.hand === 'blade' && carrying.name === 'Flag' && carrying.small === 'tap: gun' && /Hold the Flag button to throw it/.test(carrying.feed), carrying);
  const flagAt = await center('#tBlade'), flagT = Date.now() / 1000; await touch('touchStart', flagAt.x, flagAt.y, flagT); await wait(450); await touch('touchEnd', 0, 0, flagT + 0.45); await B(phone, () => __battleroom.step(2));
  const thrown = await B(phone, () => ({ carry: !!__battleroom.player.carry, vel: +__battleroom.world.flags[1].vel.length().toFixed(1), hand: __battleroom.player.hand })); check('phone: and holding it does throw the flag, as the words say', !thrown.carry && thrown.vel > 5, thrown);
  // a loadout with no Blade button or no gun: nothing a phone reads may name what is not there
  const arm = async v => { await B(phone, () => { const b = __battleroom; b.setManual(false); b.toTitle(); }); await wait(200); await phone.tap(`#mapPick [data-k="arms"] button[data-v="${v}"]`); await wait(100); };
  const titleList = () => B(phone, () => document.querySelector('#title .controls.touch-only').innerText + ' ' + document.querySelector('#title .hint').textContent);
  const helpText = async () => { await phone.tap('#helpBtn'); await wait(150); const t = await B(phone, () => document.getElementById('help').innerText); await phone.tap('#helpClose'); await wait(100); return t; };
  await arm('guns'); const gt = await titleList(), gh = await helpText(); check('phone guns only: title controls and help name no Blade button and no Cut', !/\bBlade\b|\bCut\b|\bGun\b/.test(gt) && !/\bBlade\b|\bCut\b|hold Blade|WEAPONS/i.test(gh.replace(/Hold\. /, '')) && /Fire/.test(gt), { gt: gt.slice(0, 120), gh: (gh.match(/.*(blade|cut).*/gi) || []).slice(0, 4) });
  await phone.tap('#trainBtn'); await wait(300); await B(phone, () => __battleroom.skipIntro()); await frames(phone, 2); const tutArms = await B(phone, () => ({ arms: __battleroom.world.arms, blade: !document.getElementById('tBlade').hidden })); check('phone guns only: the tutorial still issues the whole kit, so its blade step can be done', tutArms.arms === 'standard' && tutArms.blade, tutArms);
  await startIn('tdm', 'guns'); const noBtn = await B(phone, () => document.getElementById('tBlade').hidden), gunsClinch = await inClinch().then(hintNow); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); check('phone guns only: no Blade button, and the clinch hint offers no cut', noBtn && gunsClinch.held && /climb round/.test(gunsClinch.text) && !/Blade|Cut|cut/.test(gunsClinch.text), gunsClinch);
  await B(phone, () => __battleroom.setManual(false)); await phone.tap('#tPause'); await wait(200); await phone.tap('#pauseHelp'); await wait(200); const ghp = await B(phone, () => document.getElementById('helpKeys').innerText); check('phone guns only: Help from a battle has no blade row', !/blade|cut|\bgun\b/i.test(ghp) && !/WEAPONS/i.test(ghp), ghp.slice(0, 160)); await phone.tap('#helpClose'); await wait(100); await phone.tap('#resumeBtn'); await wait(200);
  const frozenOk = t => t.replace(/Frozen: jump into a toonmate\s+Fire/g, ''); // out of action the button does read Fire
  await arm('blades'); const bt = await titleList(), bh = await helpText(); check('phone blades only: title controls and help offer no gun, and name Cut for Fire', !/\bGun\b|\bFire\b/.test(frozenOk(bt)) && /\bCut\b/.test(bt) && !/Swap gun|tap again for the gun|\bGun\n|\bFire\b/.test(frozenOk(bh)), { bt: bt.slice(0, 120), bh: (frozenOk(bh).match(/.*\b(gun|fire)\b.*/gi) || []).slice(0, 6) });
  await startIn('tdm', 'blades'); const bladesClinch = await inClinch().then(hintNow); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); check('phone blades only: the clinch hint names Cut', bladesClinch.held && /tap <kbd>Cut<\/kbd>/.test(bladesClinch.text), bladesClinch);
  await arm('standard'); const st = await titleList(); check('phone with both: the title list names Fire, Cut, Blade and Gun', /Fire/.test(st) && /Cut/.test(st) && /Blade · Throw · Gun/.test(st), st.slice(0, 100));
  }
  await B(phone, () => __battleroom.setManual(false));
  await ctx.close();

  /* ---------- soak: an all-AI drill 3 for a while in the real client, watching for errors and runaway state ---------- */
  const soak = await browser.newPage({ viewport: { width: 1280, height: 720 } }); watch(soak);
  await soak.goto(URL_); await wait(3000);
  const s = await B(soak, () => { const b = __battleroom; b.SET.map = 'sphere'; b.startBattle(2); b.skipIntro(); b.setManual(true); const t0 = performance.now(); let n = 0;
    while (b.state.mode === 'play' && n < 60 * 240) { b.step(1); n++; }
    const w = b.world; b.setManual(false);
    return { simSeconds: +w.time.toFixed(0), msPerTick: +((performance.now() - t0) / n).toFixed(2), mode: b.state.mode, nan: w.soldiers.some(x => !Number.isFinite(x.pos.x)), map: w.map, escaped: w.soldiers.filter(x => x.pos.length() > 66.1 && !(Math.hypot(x.pos.x, x.pos.y) < 6 && Math.abs(x.pos.z) < 68)).length, beams: 0 }; }); // the sphere's glass, or down a gate tunnel
  check('soak: 4 sim-minutes of drill 3 in the client, no NaN, nobody escapes the room', s.map === 'sphere' && !s.nan && s.escaped === 0, s);
  await soak.close();

  /* ---------- multiplayer: two players in separate browsers, through the real lobby ---------- */
  const mpA = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); watch(mpA);
  const mpB = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); watch(mpB);
  for (const [pg, name] of [[mpA, 'Alpha'], [mpB, 'Bravo']]) {
    const plog = []; pg.on('console', m => plog.push(m.type() + ': ' + m.text().slice(0, 200)));
    await pg.goto(URL_);
    const ready = await pg.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 90000 }).then(() => true, () => false);
    if (!ready) { console.log('NOT READY', name, JSON.stringify(await B(pg, () => ({ hook: !!window.__battleroom, mode: window.__battleroom && __battleroom.state.mode, text: document.body.innerText.slice(0, 200) }))), plog.slice(-5)); throw new Error('multiplayer page did not load'); }
    await pg.click('#mpBtn'); await pg.fill('#mpName', name); await pg.click('#mpConnectBtn');
    await pg.waitForFunction(() => !document.getElementById('mpLobby').hidden, null, { polling: 250, timeout: 8000 }).catch(() => { });
  }
  check('multiplayer: both players reach the lobby', await B(mpA, () => !document.getElementById('mpLobby').hidden) && await B(mpB, () => !document.getElementById('mpLobby').hidden));
  await mpA.click('#mpCreate');
  await mpA.waitForFunction(() => !document.getElementById('mpRoom').hidden, null, { polling: 250, timeout: 5000 }).catch(() => { });
  const code = await B(mpA, () => document.getElementById('mpRoomCode').textContent);
  check('creating a room shows its four-letter code', /^[A-Z]{4}$/.test(code), code);
  await mpB.waitForFunction(c => !!document.querySelector(`#mpRooms button[data-code="${c}"]`), code, { polling: 250, timeout: 6000 }).catch(() => { });
  await mpB.locator(`#mpRooms button[data-code="${code}"]`).dispatchEvent('click', {}, { timeout: 6000 }).catch(() => { }); // as in e2e-lib.cjs: the list is written again under a real click
  await mpA.waitForFunction(() => document.querySelectorAll('#mpSides li:not(.away)').length === 2, null, { polling: 250, timeout: 5000 }).catch(() => { });
  const sides = await B(mpA, () => [...document.querySelectorAll('#mpSides .stat')].map(x => x.textContent));
  check('the second player joins from the room list, on the other side', sides.length === 2 && /Alpha/.test(sides[0]) && /Bravo/.test(sides[1]), sides);
  await mpB.waitForFunction(() => !document.getElementById('mpRoom').hidden, null, { polling: 250, timeout: 5000 }).catch(() => { });
  const hostView = await B(mpA, () => !document.getElementById('mpStart').hidden), guestView = await B(mpB, () => ({ start: !document.getElementById('mpStart').hidden, room: !document.getElementById('mpRoom').hidden, mode: __battleroom.state.mode }));
  check('only the host can start', hostView && !guestView.start && guestView.room, { hostView, guestView });
  await shot(mpA, '09-mp-room');
  await mpA.click('#mpStart');
  for (const pg of [mpA, mpB]) await pg.waitForFunction(() => __battleroom.state.mode === 'intro' || __battleroom.state.mode === 'play', null, { polling: 250, timeout: 5000 }).catch(() => { });
  for (const pg of [mpA, mpB]) await B(pg, () => __battleroom.skipIntro());
  const sb = await B(mpB, () => { const b = __battleroom; return { online: b.state.online, mode: b.state.mode, side: b.pilot.side, pilots: b.world.pilots.length, facing: b.camera.getWorldDirection(new b.THREE.Vector3()).z, army: document.getElementById('armyName').textContent }; });
  check('both are in the same online battle; the Condor player faces the other way', sb.online && sb.mode === 'play' && sb.side === 1 && sb.pilots === 2 && sb.facing > 0.5 && /Condor/.test(sb.army), sb);
  // a charge is not private: the other browser is told while it is held, and draws a bot's coil before its push
  // (each is noted when seen: on a slow renderer a frame may never fall inside one 0.25 s coil, and the legs ease in by the frame)
  const coilSeen = await mpA.waitForFunction(() => { const see = window.__coil ||= {}; for (const s of __battleroom.world.soldiers) if (s.pilot == null) { if (s.charge > 0) see.charge = true; if (s.legs && s.legs.crouch > 0.05) see.crouch = true; } return see.charge && see.crouch; }, null, { polling: 30, timeout: 20000 }).then(() => true).catch(() => false);
  check('a bot\'s legs coil before it pushes, in another browser\'s mirror', coilSeen);
  await mpB.mouse.click(640, 360); await mpB.keyboard.down('Space');
  const crouchSeen = await mpA.waitForFunction(() => __battleroom.world.pilots.find(p => p.side === 1).soldier.charge > 0, null, { polling: 50, timeout: 15000 }).then(() => true).catch(() => false);
  check('holding a charge in one browser reaches that body in the other', crouchSeen);
  await mpB.keyboard.up('Space'); await wait(1500);
  const seen = await B(mpA, () => { const w = __battleroom.world, b = w.pilots.find(p => p.side === 1).soldier; return { speed: +b.vel.length().toFixed(1), z: +b.pos.z.toFixed(1) }; });
  check('a push in one browser shows up in the other', seen.speed > 5 || seen.z > -57, seen); // flying, or already landed somewhere else (a slow page may not have drawn the move yet)
  await shot(mpB, '10-mp-play');
  // by the menu, as a person leaves; and when the menu is not to be had on a page this slow, by shutting the tab, which the server takes for the same thing
  await B(mpB, () => __battleroom.togglePause(true)); { const words = await B(mpB, () => document.getElementById('quitBtn').textContent); check('a seated player\'s pause menu says Leave room, which is what the button does', words === 'Leave room', words); }
  await mpB.click('#quitBtn', { timeout: 8000 }).catch(() => mpB.close());
  await mpA.waitForFunction(() => { const w = __battleroom.world; return w && w.pilots[1] && !w.pilots[1].connected; }, null, { polling: 250, timeout: 5000 }).catch(() => { });
  check('a player who leaves hands their soldier back to the AI', await B(mpA, () => !__battleroom.world.pilots[1].connected && __battleroom.state.mode === 'play'));
  await mpA.close(); await mpB.close().catch(() => { });

  /* ---------- an installable, self-contained game ---------- */
  const pw = await browser.newPage(); watch(pw); const foreign = [];
  pw.on('request', r => { const u = new URL(r.url()); if (!['localhost', '127.0.0.1'].includes(u.hostname) && u.protocol.startsWith('http')) foreign.push(r.url()); });
  await pw.goto(URL_); await wait(3000);
  const inst = await B(pw, async () => { const m = await (await fetch('/manifest.webmanifest')).json(); const icons = await Promise.all(m.icons.map(i => fetch('/' + i.src).then(r => r.ok)));
    const reg = await navigator.serviceWorker.getRegistration(); return { name: m.name, icons: icons.every(Boolean), sw: !!reg, favicon: !!document.querySelector('link[rel=icon][href$=".svg"]') }; });
  check('manifest, icons and service worker: the game installs as an app', inst.name === 'Battle Room' && inst.icons && inst.sw && inst.favicon, inst);
  check('no request leaves this server (fonts and everything else are bundled)', foreign.length === 0, foreign.slice(0, 3));
  await pw.close();

  /* ---------- offline: a first visit installs the game; then it starts and plays with no network ---------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const pg = await ctx.newPage(); const offErrors = [];
    pg.on('pageerror', e => offErrors.push(e.message));
    await pg.goto(URL_); await pg.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    const cached = await B(pg, async () => { await navigator.serviceWorker.ready; for (let i = 0; i < 60; i++) { const k = (await caches.keys()).find(n => n.startsWith('battleroom-')); if (k && (await (await caches.open(k)).keys()).length > 20) return true; await new Promise(r => setTimeout(r, 250)); } return false; });
    await ctx.setOffline(true); await pg.reload();
    const up = await pg.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 90000 }).then(() => true, () => false);
    let played = null;
    if (up) { await B(pg, () => { __battleroom.startBattle('train'); __battleroom.skipIntro(); }); await pg.waitForFunction(() => __battleroom.world.time >= 0.5, null, { polling: 100, timeout: 60000 }).catch(() => { }); played = await B(pg, () => ({ mode: __battleroom.state.mode, time: +__battleroom.world.time.toFixed(2) })); }
    check('offline: after one visit the game loads and plays with the network cut', cached && up && played && played.mode === 'play' && played.time >= 0.5 && offErrors.length === 0, { cached, up, played, offErrors: offErrors.slice(0, 2) });
    await ctx.close();
  }

  /* ---------- the gamepad, stubbed: tools/e2e-pad.cjs ---------- */
  await require('./e2e-pad.cjs').padChecks({ browser, url: URL_, check, watch });
  await require('./e2e-touch.cjs').touchChecks({ browser, url: URL_, check, watch });
  await require('./e2e-line.cjs').lineChecks({ browser, url: URL_, check, watch });
  await require('./e2e-grab.cjs').grabChecks({ browser, url: URL_, check, watch });
  await require('./e2e-flow.cjs').flowChecks({ browser, check, watch });
  await require('./e2e-watch.cjs').watchChecks({ browser, url: URL_, check, watch });
  await require('./e2e-render.cjs').renderChecks({ browser, url: URL_, check, watch });
  await require('./e2e-view.cjs').viewChecks({ browser, url: URL_, check, watch });

  check('no console errors, page errors or failed requests across all of it', errors.length === 0, errors.slice(0, 5));
  await browser.close();
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
