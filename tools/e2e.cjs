#!/usr/bin/env node
// End-to-end browser checks against a running server, whose address is required: never the live game on :8790.
// Drives real keyboard/mouse input where a headless browser allows it, and the debug hook elsewhere.
//   ./node_modules/.bin/playwright install chromium   (once; the repo's own binary, not npx)
//   npm run e2e -- <url> [shots-dir]      CHROME=<binary> uses another Chromium
// The server must have multiplayer on (the default) for the multiplayer checks.
// Software rendering is slow (~8 fps): checks step the sim by hand with setManual(true) + step(n).
const { GPU, SLOW, launch, wait, frames, seedSettings, seedReelOff, flownPlayers } = require('./e2e-lib.cjs');
// Settings is in tabs: a control's tab is picked before a hand reaches for it
const shown = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel), p = e && e.closest('#settings .set-pane'); const d = e && e.closest('#settings .devoff'); if (p && (p.hidden || d)) __holdthat.showTab(p.dataset.tab, d ? d.dataset.for.split(' ')[0] : undefined); }, sel);
// an on/off tile shows only the half a press would turn it to (the lit half is not drawn), so a switch already there is left alone
const turn = async (page, id, v) => { await shown(page, id); const b = `${id} button[data-v="${v}"]`; if (await page.getAttribute(b, 'aria-pressed') !== 'true') await page.click(b); };
// the room, the arms, the bots and the teams are picked on the Modes screen. The armies' card is picked first and left picked: the Hull, which a new player's Modes opens on, fixes its room and its arms,
// and the armies are the battle the title's Play starts in the checks below. A side's size is on a team fight's card (TEAM picks it)
const ARMY = '#modeCards [data-v="army"]', TEAM = '#modeCards [data-v="tdm"]';
const onMatch = async (page, ...sels) => { await page.click('#title #modesBtn'); for (const sel of [ARMY, ...sels, ARMY]) await page.click('#modes ' + sel); await page.click('#modes #modesBack'); };
const bots = (page, v) => onMatch(page, `#modesBots [data-v="${v}"]`);
const URL_ = process.argv[2];
if (!URL_) { console.error('usage: node tools/e2e.cjs <url> [shots-dir]   a server of your own, e.g. http://127.0.0.1:8801/'); process.exit(2); }
// :8790 is the owner's live game on this machine: checks there would play in it
if (['8790', '5174'].includes(new URL(URL_).port)) { console.error(`refusing ${URL_}: ports 8790 and 5174 are the live game; start a server of your own`); process.exit(2); }
const SHOTS = process.argv[3] || null;

const results = []; let failed = 0;
function check(name, ok, detail) { results.push({ name, ok: !!ok, detail }); if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  ' + JSON.stringify(detail) : ''}`); }

(async () => {
  // the rules' own numbers, so a retune moves the checks with it
  const { PUSH_MAX, TUCK, SHOT, EYE, MAPS } = await import('../src/sim/index.js'), { BATTLES, MODES } = await import('../src/sim/index.js');
  const browser = await launch();
  // every page starts at Low graphics unless a test saved its own settings: the checks are about the game, not the GPU
  // and after the first page, which plays as a new player would, they ask for the cube they were written against; the sphere has its own checks
  let firstPage = true;
  const _newContext = flownPlayers(browser), _flownContext = browser.newContext.bind(browser);
  browser.newContext = async o => { const c = await _flownContext(o); await c.addInitScript(seedSettings, firstPage ? { quality: 0 } : { quality: 0, map: 'steel' }); firstPage = false; return c; };
  browser.newPage = async o => { const c = await browser.newContext(o); return c.newPage(); };
  const errors = [];
  const watch = page => { page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); page.on('response', r => { if (r.status() >= 400 && !r.url().includes('/log')) errors.push(`HTTP ${r.status()} ${r.url()}`); }); };
  const shot = (page, n) => SHOTS ? page.screenshot({ path: `${SHOTS}/${n}.png`, timeout: 90000 }).catch(e => console.log(`(screenshot ${n} skipped: ${e.message.split('\n')[0]})`)) : null; // a debugging aid, never a failure
  const B = (page, fn, arg) => page.evaluate(fn, arg);

  /* ---------- desktop ---------- */
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); watch(page);
  await page.goto(URL_); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 }); await wait(1000);
  check('title screen with attract battle behind it', await B(page, () => __holdthat.state.mode === 'title' && __holdthat.state.attract && !document.getElementById('title').hidden));
  await shot(page, '01-title');
  const shownVersion = await B(page, () => { const e = document.getElementById('gameVersion'), r = e.getBoundingClientRect(); return { text: e.textContent, onTitle: !!e.closest('#title') && r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight }; });
  const pkgVersion = require('../package.json').version;
  check('the title shows the version in package.json, on the screen', shownVersion.text === `v${pkgVersion}` && shownVersion.onTitle, { shownVersion, pkgVersion });
  // a teaser in the menu: the hat is on the title for a new player and is not one of the menu's items; the film is not fetched before it is pressed; pressed, the film's screen
  // is over everything with its one line; Esc closes it and the hat is gone, in storage too; the Settings switch brings it back. (The film itself does not play in Playwright's Chromium, which has no H.264)
  const menuBefore = await B(page, () => [...document.querySelectorAll('#title .menu > *')].map(e => e.id || e.className));
  const tz0 = await B(page, () => ({ shown: !document.getElementById('teaserBtn').hidden, inMenu: !!document.querySelector('#title .menu #teaserBtn'), fetched: performance.getEntriesByType('resource').some(r => r.name.includes('teaser.mp4')) }));
  await page.click('#teaserBtn'); await wait(300);
  const tz1 = await B(page, () => { const v = document.getElementById('teaserFilm'), box = document.getElementById('teaser'), r = box.getBoundingClientRect(); return { open: !box.hidden, covers: r.width >= innerWidth && r.height >= innerHeight, src: v.getAttribute('src'), muted: v.muted, words: [...box.querySelectorAll('*')].filter(e => !e.closest('.vh') && !e.children.length && e.textContent.trim()).map(e => e.textContent.trim()), mode: __holdthat.state.mode }; });
  await page.keyboard.press('Escape'); await wait(300);
  const tz2 = await B(page, () => ({ open: !document.getElementById('teaser').hidden, shown: !document.getElementById('teaserBtn').hidden, set: __holdthat.SET.teaser, stored: JSON.parse(localStorage.getItem('hold-that.settings')).teaser ?? 1, mode: __holdthat.state.mode, fs: !!document.fullscreenElement }));
  await page.click('#title #settingsBtn'); await page.click('#setTab-extra'); await page.click('#sTeaser button[data-v="1"]'); await page.keyboard.press('Escape'); await wait(300);
  const tz3 = await B(page, () => ({ mode: __holdthat.state.mode, shown: !document.getElementById('teaserBtn').hidden, stored: JSON.parse(localStorage.getItem('hold-that.settings')).teaser ?? 1, menu: [...document.querySelectorAll('#title .menu > *')].map(e => e.id || e.className) }));
  check('the teaser: the hat is on the title by default and outside the menu, the film is fetched only when it is pressed, its screen covers the page with its one line, Esc closes it and the hat goes (kept), and the Settings switch brings it back with the menu unchanged',
    tz0.shown && !tz0.inMenu && !tz0.fetched && tz1.open && tz1.covers && tz1.src === 'teaser/teaser.mp4' && !tz1.muted && JSON.stringify(tz1.words) === '["It has been spotted."]' && tz1.mode === 'title' && !tz2.open && !tz2.shown && tz2.set === 0 && tz2.stored === 0 && tz2.mode === 'title' && !tz2.fs
    && tz3.mode === 'title' && tz3.shown && tz3.stored === 1 && JSON.stringify(tz3.menu) === JSON.stringify(menuBefore), { tz0, tz1, tz2, tz3 });
  // the battle behind the title is the one Play starts. The Hull, which a new player is given, has a room of its own: the room a player picks is read on a card that leaves it to him, and the title follows
  const first = await B(page, () => ({ world: __holdthat.world.map, named: document.getElementById('chooseMap').textContent }));
  await page.click('#title #modesBtn'); first.card = await B(page, () => document.querySelector('#modes #modeCards [aria-checked="true"]').dataset.v); await page.click('#modes ' + ARMY);
  first.room = await B(page, () => document.querySelector('#modes #modeRooms [aria-checked="true"]').dataset.v);
  first.after = await page.waitForFunction(() => __holdthat.world.map === 'sphere', null, { polling: 100, timeout: 10000 }).then(() => 'sphere', () => B(page, () => __holdthat.world.map));
  check('a new player gets the Hull, behind the title and on Modes, and The Sphere on a card that leaves the room to him', first.world === 'hull' && first.named === MAPS.hull && first.card === 'hull' && first.room === 'sphere' && first.after === 'sphere', first);
  await page.click('#modes #modesBack');
  // the music: heard through the live chain, then off by the slider, by the switch, and still off after a reload
  await page.click('#settingsBtn'); await wait(4000);
  const listen = () => B(page, async () => { let peak = 0; for (let i = 0; i < 12; i++) { peak = Math.max(peak, __holdthat.Music.level()); await new Promise(r => setTimeout(r, 120)); } return peak; });
  const loud = await listen();
  await shown(page, '#sMusic'); await page.fill('#sMusic', '0'); await page.dispatchEvent('#sMusic', 'input'); await wait(300); const atZero = await listen();
  await shown(page, '#sMusic'); await page.fill('#sMusic', '70'); await page.dispatchEvent('#sMusic', 'input'); await wait(2500); const back = await listen();
  await shown(page, '#sMusicOn button[data-v="0"]'); await page.click('#sMusicOn button[data-v="0"]'); await wait(300); const switched = await listen();
  check('the title plays music; the slider at 0 and the Off switch each silence it completely', loud > 0.005 && atZero === 0 && back > 0.005 && switched === 0, { loud, atZero, back, switched });
  await page.click('#settingsClose'); await page.reload(); await wait(3000);
  await page.click('#settingsBtn'); await wait(1500);
  check('music Off persists across a reload, and stays silent', await B(page, () => __holdthat.SET.musicOn === 0 && document.querySelector('#sMusicOn button[data-v="0"]').getAttribute('aria-pressed') === 'true') && await listen() === 0);
  await shown(page, '#sMusicOn button[data-v="1"]'); await page.click('#sMusicOn button[data-v="1"]'); await page.click('#settingsClose');
  // an offline render of the music through the game's chain: title, a battle rising to full tension, a win
  const music = await B(page, async () => { const r = await __holdthat.Music.render(14, t => t < 3 ? { mode: 'title', tension: 0 } : t < 12 ? { mode: 'battle', tension: Math.min(1, (t - 3) / 7) } : { mode: 'title', tension: 0, sting: 'win' }); let peak = 0, sum = 0; for (const v of r.left) { peak = Math.max(peak, Math.abs(v)); sum += v * v; } return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / r.left.length).toFixed(4), voices: r.voices }; });
  // it is background: quiet, slow, inside the key and free of jumps, on the title and at the hottest a battle gets, and through every change of mode
  const heard = await B(page, async () => {
    const hear = async (secs, plan) => { const r = await __holdthat.Music.render(secs, plan); let peak = 0, sum = 0, step = 0; for (const d of [r.left, r.right]) for (let i = 0; i < d.length; i++) { peak = Math.max(peak, Math.abs(d[i])); sum += d[i] * d[i]; if (i) step = Math.max(step, Math.abs(d[i] - d[i - 1])); } const key = new Set([2, 4, 6, 7, 9, 11, 1]); return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / r.left.length / 2).toFixed(4), step: +step.toFixed(4), perSecond: +(r.log.length / secs).toFixed(2), outOfKey: r.log.filter(n => !key.has(n.m % 12)).length }; };
    const title = await hear(30, () => ({ mode: 'title', tension: 0 })), battle = await hear(30, () => ({ mode: 'battle', tension: 1 }));
    const changes = await hear(44, t => t < 8 ? { mode: 'title', tension: 0 } : t < 20 ? { mode: 'battle', tension: 1 } : t < 28 ? { mode: 'title', tension: 0, sting: 'win' } : t < 32 ? { mode: 'off', tension: 0, sting: 'win' } : t < 36 ? { mode: 'battle', tension: .6, sting: 'win' } : { mode: 'off', tension: 0, sting: 'lose' });
    return { title, battle, changes };
  });
  const background = h => h.peak < .3 && h.rms > .005 && h.rms < .05 && h.step < .02 && h.outOfKey === 0 && h.perSecond < 6;
  check('the music renders offline unclipped and audible, and stays in the background on the title, in the hottest battle and through every change of mode: peak under 0.3, no jumps, in the key, under 6 notes a second', music.peak < 1 && music.rms > 0.007 && Object.values(heard).every(background), { music, ...heard });
  // the music sits under the effects, at default volumes on their own buses
  const sfxPeak = await B(page, async () => { const A = __holdthat.Audio; let peak = 0; for (let i = 0; i < 40; i++) { if (i % 8 === 0) A.zap(1, 0); peak = Math.max(peak, A.sfxLevel()); await new Promise(r => setTimeout(r, 30)); } return peak; }), musicPeak = await listen();
  check('the music is quieter than a shot', musicPeak > .005 && musicPeak < sfxPeak * .75, { musicPeak, sfxPeak });
  // the battles below are written against the cube's flat walls and stars; the sphere has its own section
  await onMatch(page, '[data-k="map"] button[data-v="steel"]'); await wait(500);

  // settings persist across a reload
  await bots(page, 2); await page.click('#settingsBtn'); await turn(page, '#sPreview', 1);
  await shown(page, '#sFov'); await page.fill('#sFov', '95'); await page.dispatchEvent('#sFov', 'input'); await page.click('#settingsClose');
  await page.reload(); await wait(3000);
  const set = await B(page, () => __holdthat.SET);
  check('settings persist (difficulty, preview, fov)', set.diff === 2 && set.preview === 1 && set.fov === 95, set);
  await bots(page, 1); await page.click('#settingsBtn'); await turn(page, '#sPreview', 0); await shown(page, '#sFov'); await page.fill('#sFov', '80'); await page.dispatchEvent('#sFov', 'input'); await page.click('#settingsClose');

  // Reset puts back the tab it is pressed on: change one of everything by hand, then two real clicks on each tab. The defaults it must bring back are read off a page with nothing stored, as a new player has it
  // (but for the showreel, off: the room read here is the ordinary battle's, the one the settings pick, not a recorded clip's)
  const fresh = await (async () => { const c = await _newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage(); await c.addInitScript(seedReelOff); watch(p); await p.goto(URL_); await p.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 300000 }); // nothing stored is no Low graphics either: drawn in software its first frame took 50 to 85 s here, beside the other page, and over 90 on a runner
    const f = await B(p, () => ({ set: JSON.parse(JSON.stringify(__holdthat.SET)) })); f.map = await B(p, () => { __holdthat.openModes({ mode: 'army' }); return document.querySelector('#modes #modeRooms [aria-checked="true"]').dataset.v; }); await c.close(); return f; })(); // (map: the room a card that leaves it to him opens on; before the first flight the title has no way to Modes)
  const F = fresh.set;
  const seeded = await B(page, () => { const st = __holdthat.store, keep = { standings: st.get('standings', {}), arenaStandings: st.get('arenaStandings', {}), unlocked: st.get('unlocked', 1), netName: st.get('netName', ''), netServer: st.get('netServer', ''), live: __holdthat.state.unlocked }; st.set('standings', { 0: { score: 1234, rank: 'Ace', time: 60, how: 'gate', result: 'win', diff: 1, medals: [] } }); st.set('arenaStandings', { tdm: { score: 77, rank: 'Vet' } }); st.set('unlocked', 3); st.set('netName', 'Bean'); st.set('netServer', 'wss://example.test'); __holdthat.state.unlocked = 3; return keep; });
  await onMatch(page, '[data-k="map"] button[data-v="deep"]', '[data-k="arms"] button[data-v="guns"]', TEAM, '.stepper[data-side="0"] button[data-d="1"]', '#modesBots [data-v="2"]'); await wait(500);
  await page.click('#settingsBtn');
  for (const [id, v] of [['sSens', '2'], ['sPadLook', '2'], ['sFov', '100'], ['sMusic', '30'], ['sSfx', '0']]) { await shown(page, '#' + id); await page.fill('#' + id, v); await page.dispatchEvent('#' + id, 'input'); }
  for (const [id, v] of [['sInvert', 1], ['sThird', 1], ['sHints', 0], ['sPreview', 1], ['sMusicOn', 0]]) await turn(page, '#' + id, v);
  await B(page, () => { const S = __holdthat.SET; S.autoCatch = 0; S.trim = 0; }); // (trim is no longer a row in Settings, still stored: Reset puts it back too)
  await B(page, () => { __holdthat.showTab('keys', 'key'); document.getElementById('keyList').click(); }); await page.click('#keymap [data-act="follow"]'); await page.keyboard.press('KeyN'); await page.click('#keymap [data-act="push"]'); await page.keyboard.press('KeyJ');
  await wait(300);
  const changed = await B(page, () => ({ fov: __holdthat.SET.fov, q: __holdthat.GFX.level, auto: __holdthat.GFX.auto, music: __holdthat.Music.level(), sfx: __holdthat.Audio.sfxLevel(), follow: document.querySelector('#keymap [data-act="follow"]').textContent, order: document.querySelector('#orders button[data-order="follow"] kbd').textContent }));
  const changedOk = changed.fov === 100 && changed.music === 0 && changed.sfx === 0 && changed.q === 0 && !changed.auto && changed.follow === 'N' && changed.order === 'N';
  const label = () => B(page, () => document.getElementById('resetSettings').textContent);
  // the button goes back by a timer of the page's own, four seconds after the click. On a runner drawing in software it still read "Again to reset" 4.6 s after (once; a page busy with a
  // picture runs its timers late), so the wait is for the words themselves, noted in the page as they change (after: how long they stood, in ms), and not for a time on this side
  await B(page, () => { const b = document.getElementById('resetSettings'), seen = window.__reset = []; new MutationObserver(() => seen.push({ text: b.textContent, at: Math.round(performance.now()) })).observe(b, { childList: true, characterData: true, subtree: true }); });
  const guard = { start: await label() }; await page.click('#resetSettings');
  Object.assign(guard, { armed: await label(), armedFov: await B(page, () => __holdthat.SET.fov) }); await page.waitForFunction(() => __reset.length > 1, null, { polling: 100, timeout: 60000 }).catch(() => { });
  Object.assign(guard, { later: await label(), laterFov: await B(page, () => __holdthat.SET.fov), after: await B(page, () => __reset.length > 1 ? __reset[1].at - __reset[0].at : null), seen: await B(page, () => __reset.map(r => r.text)) });
  check('the reset button reads "Reset", one click only arms it and changes nothing, and left alone it reverts and still changes nothing', guard.start === 'Reset' && guard.armed === 'Again to reset' && guard.armedFov === 100 && guard.later === 'Reset' && guard.laterFov === 100, guard);
  // each tab in turn, by its own button; what stood on the others is read after each (tabs), so a Reset that took more than its own would show
  const resetOn = async tab => { await page.click('#setTab-' + tab); await page.click('#resetSettings'); await page.click('#resetSettings'); await frames(page, 2); return B(page, () => { const S = __holdthat.SET; return { sens: S.sens, fov: S.fov, music: S.music, follow: __holdthat.store.get('keys', {}).follow, setup: [S.map, S.arms, S.diff, S.teams[0]] }; }); };
  const tabs = {}; for (const tab of ['screen', 'sound', 'battle']) tabs[tab] = await resetOn(tab); await page.click('#setTab-keys'); await page.click('#setDev [data-dev="pad"]'); tabs.pad = await resetOn('keys'); await page.click('#setDev [data-dev="key"]'); tabs.keys = await resetOn('keys');
  // the lobby's Play tab, which holds a battle's setup, is the one that puts everything back
  await page.click('#settingsClose'); await B(page, () => __holdthat.openSettings('mp')); tabs.play = await resetOn('play'); await page.click('#settingsClose'); await B(page, () => { __holdthat.toTitle(); __holdthat.openSettings('title'); }); await wait(2500);
  const afterReset = await B(page, async () => { const R = __holdthat, S = R.SET, on = id => document.querySelector(`#${id} button[aria-pressed="true"]`).dataset.v, $ = id => document.getElementById(id); let music = 0, sfx = 0; for (let i = 0; i < 12; i++) { music = Math.max(music, R.Music.level()); sfx = Math.max(sfx, R.Audio.sfxLevel()); await new Promise(r => setTimeout(r, 120)); }
    return { set: { sens: S.sens, padLook: S.padLook, fov: S.fov, invert: S.invert, diff: S.diff, quality: S.quality, motion: S.motion, music: S.music, musicOn: S.musicOn, sfx: S.sfx, preview: S.preview, autoCatch: S.autoCatch, trim: S.trim, hints: S.hints, arms: S.arms, teams: S.teams, map: S.map },
      level: R.GFX.level, auto: R.GFX.auto, ratio: R.renderer.getPixelRatio(), wantRatio: R.QUALITY[2].scale, note: $('qualityNote').textContent, music, sfx, label: $('resetSettings').textContent, world: R.world.map, modeNow: R.state.mode,
      ui: { sens: $('sSens').value, sensV: $('sSensV').textContent, padLook: $('sPadLook').value, fov: $('sFov').value, fovV: $('sFovV').textContent, music: $('sMusic').value, musicV: $('sMusicV').textContent, sfx: $('sSfx').value, sfxV: $('sSfxV').textContent, invert: on('sInvert'), quality: on('sQuality'), third: on('sThird'), hints: on('sHints'), preview: on('sPreview'), musicOn: on('sMusicOn') },
      keys: { follow: document.querySelector('#keymap [data-act="follow"]').textContent, push: document.querySelector('#keymap [data-act="push"]').textContent, order: document.querySelector('#orders button[data-order="follow"] kbd').textContent, stored: R.store.get('keys', {}).push ?? 'Space' },
      kept: { standings: R.store.get('standings', {})[0]?.score, arena: R.store.get('arenaStandings', {}).tdm?.score, unlocked: R.store.get('unlocked', 1), live: R.state.unlocked, name: R.store.get('netName', ''), server: R.store.get('netServer', '') } }; });
  // what a battle is set up with is on Modes: read there, with real clicks, once Settings is closed
  await page.click('#settingsClose'); await page.click('#title #modesBtn'); await page.click('#modes ' + TEAM);
  const Bk = await B(page, () => { const on = (id, a) => document.querySelector(`#modes #${id} [${a}="true"]`).dataset.v; return { map: on('modeRooms', 'aria-checked'), arms: on('modeArms', 'aria-checked'), bots: on('modesBots', 'aria-pressed'), teams: [...document.querySelectorAll('#modes #modesTeams .stepper b')].map(e => e.textContent) }; });
  await page.click('#modes ' + ARMY); await page.click('#modes #modesBack');
  const D = afterReset.set, U = afterReset.ui, K = afterReset.keys, str = v => String(v);
  const keptOk = k => k.standings === 1234 && k.arena === 77 && k.unlocked === 3 && k.live === 3 && k.name === 'Bean' && k.server === 'wss://example.test';
  const parts = {
    tabs: tabs.screen.sens === 2 && tabs.pad.sens === 2 && tabs.keys.sens === F.sens && tabs.screen.fov === F.fov && tabs.screen.music === 30 && tabs.sound.music === F.music && tabs.sound.follow === 'KeyN' && !tabs.keys.follow && JSON.stringify(tabs.keys.setup) === '["deep","guns",2,5]',
    changed: changedOk, // before it: the changes took effect, so a reset that did nothing could not pass
    stored: Object.keys(D).every(k => JSON.stringify(D[k]) === JSON.stringify(F[k])) && Object.keys(D).filter(k => k !== 'map').every(k => F[k] !== undefined) && D.map === undefined,
    applied: afterReset.level === 2 && afterReset.auto === true && afterReset.ratio === afterReset.wantRatio && /\(auto\)/.test(afterReset.note) && afterReset.music > .005 && afterReset.sfx > 0 && afterReset.world === fresh.map && afterReset.modeNow === 'settings' && afterReset.label === 'Reset',
    screen: +U.sens === F.sens && U.sensV === F.sens.toFixed(1) && +U.padLook === F.padLook && U.fov === str(F.fov) && U.fovV === str(F.fov) && U.music === str(F.music) && U.musicV === str(F.music) && U.sfx === str(F.sfx) && U.sfxV === str(F.sfx) && U.invert === str(F.invert) && U.quality === str(F.quality) && U.third === str(F.third) && U.hints === str(F.hints) && U.preview === str(F.preview) && U.musicOn === str(F.musicOn),
    keys: !/^[A-Z]$/.test(K.follow) && K.push === 'Space' && K.order === '' && K.stored === 'Space',
    modes: Bk.map === fresh.map && Bk.arms === F.arms && Bk.bots === str(F.diff) && Bk.teams.length === 2 && Bk.teams.every(t => t === '4'),
    kept: keptOk(afterReset.kept) };
  check('Reset puts back the tab it is on and no other, nor what a battle is set up with; and with the lobby\'s Play tab reset too every setting is what a new player has, in storage, in effect, on the Settings screen, on the keys and on the Modes screen (the room, the arms, the bots, a team fight\'s four a side), and keeps the stored bests, what is unlocked, the name and the server address', Object.values(parts).every(Boolean), { parts, tabs, fresh, afterReset, Bk, changed });
  await page.reload(); await wait(3000);
  const reloaded = await B(page, () => ({ fov: __holdthat.SET.fov, musicOn: __holdthat.SET.musicOn, map: __holdthat.world.map, standings: __holdthat.store.get('standings', {})[0]?.score, unlocked: __holdthat.state.unlocked }));
  check('after a reload the defaults and the stored bests are both still there', reloaded.fov === F.fov && reloaded.musicOn === F.musicOn && reloaded.map === fresh.map && reloaded.standings === 1234 && reloaded.unlocked === 3, reloaded);
  // from the pause menu it applies at once, and the battle keeps the room it is in
  await onMatch(page, '[data-k="map"] button[data-v="steel"]'); await wait(300);
  await B(page, () => { __holdthat.startBattle(0); __holdthat.skipIntro(); __holdthat.togglePause(true); }); await wait(300);
  // (the picture under the pause, and under Settings and Help opened from it, is the one from your own eyes: your body is not drawn round them)
  const eyes = [await B(page, () => __holdthat.ownEyes)]; await B(page, () => document.getElementById('pauseHelp').click()); eyes.push(await B(page, () => __holdthat.state.mode === 'help' && __holdthat.ownEyes)); await B(page, () => __holdthat.closeHelp());
  await page.click('#pauseSettings'); await shown(page, '#sFov'); eyes.push(await B(page, () => __holdthat.state.mode === 'settings' && __holdthat.ownEyes)); check('the pause, and Help and Settings over it, keep the picture from your own eyes', eyes.every(x => x === true), eyes); await page.fill('#sFov', '100'); await page.dispatchEvent('#sFov', 'input'); const raised = await B(page, () => __holdthat.camera.fov); await page.click('#resetSettings'); await page.click('#resetSettings'); await frames(page, 3); // the camera behind the title menu has its own fixed view: in a battle is where this setting shows
  const paused = await B(page, () => ({ fov: __holdthat.camera.fov, set: __holdthat.SET.fov, world: __holdthat.world.map, picked: __holdthat.SET.map, mode: __holdthat.state.mode, attract: __holdthat.state.attract }));
  await page.click('#settingsClose');
  check('reset from the pause menu: applied at once, the battle in progress is left alone, and Back goes back to pause', raised === 100 && paused.fov === F.fov && paused.set === F.fov && paused.world === 'steel' && paused.picked === 'steel' && !paused.attract && await B(page, () => __holdthat.state.mode === 'pause' && !document.getElementById('pause').hidden), paused);
  await B(page, () => __holdthat.toTitle()); await wait(500);
  // back to what the rest of these checks were written against
  await B(page, k => { const st = __holdthat.store; st.set('standings', k.standings); st.set('arenaStandings', k.arenaStandings); st.set('unlocked', k.unlocked); st.set('netName', k.netName); st.set('netServer', k.netServer); __holdthat.state.unlocked = k.live; }, seeded);
  await onMatch(page, '[data-k="map"] button[data-v="steel"]'); await page.click('#settingsBtn'); await turn(page, '#sQuality', 0);
  // the landing preview is off by default since #50; the push and drift checks below read it, so it is turned on as a player would
  await turn(page, '#sPreview', 1); await page.click('#settingsClose'); await wait(500);

  // Play, the real button: the fight last set up on Modes (the armies: onMatch leaves their card picked), at once, its intro card and no menu between
  await page.click('#title #startBtn'); await wait(300);
  check('Play starts the fight last picked on Modes at once, here the armies: its intro card plays, with no menu between', await B(page, () => __holdthat.state.mode === 'intro' && !document.getElementById('introcard').hidden && document.getElementById('introName').textContent === 'Standard Army' && document.getElementById('modes').hidden && document.getElementById('title').hidden));
  await page.keyboard.press('KeyK'); await wait(300);
  check('any key skips the intro into play', await B(page, () => __holdthat.state.mode === 'play'));
  await B(page, () => __holdthat.setManual(true));

  // real keyboard: hold Space to charge, release to push
  await page.mouse.click(640, 360); await wait(200); // takes the controls (pointer lock or drag-look fallback)
  await B(page, () => { const b = __holdthat; b.step(20); });
  await page.keyboard.down('Space'); await wait(800);
  await B(page, () => __holdthat.step(1)); await frames(page); // let frames draw the HUD
  const charging = await B(page, () => ({ ring: document.getElementById('charge').classList.contains('on'), full: document.getElementById('charge').classList.contains('full'), eta: document.getElementById('eta').hidden ? null : document.getElementById('eta').textContent }));
  check('holding Space shows the charge ring at full and a landing ETA', charging.ring && charging.full && /m\/s/.test(charging.eta || ''), charging);
  await shot(page, '02-charging');
  await page.keyboard.up('Space'); await B(page, () => __holdthat.step(3));
  const v = await B(page, () => +__holdthat.player.vel.length().toFixed(2));
  check('releasing a full charge pushes at the rules\' full push speed', v > PUSH_MAX - 0.5 && v < PUSH_MAX + 0.5, { v, PUSH_MAX });
  // that a drift keeps its velocity is test/sim.test.mjs's: here the flight only has to be drawn
  await B(page, () => __holdthat.step(30));
  await B(page, () => __holdthat.setManual(false));
  check('drifting shows where you will land', await page.waitForFunction(() => { const e = document.getElementById('eta'); return !e.hidden && /in [\d.]+ s/.test(e.textContent); }, null, { polling: 50, timeout: 2500 }).then(() => true, () => false)); await wait(300);
  await shot(page, '03-drift');
  await B(page, () => __holdthat.setManual(true));

  // onto the nearest star holding Shift, for the crawl below; the catch itself is test/sim.test.mjs's, and a real Shift's is tools/e2e-grab.cjs's
  await (async () => {
    await B(page, () => { const b = __holdthat, w = b.world, s = b.player; const st = w.stars.slice().sort((x, y) => x.c.distanceTo(s.pos) - y.c.distanceTo(s.pos))[0];
      s.pos.set(st.c.x, st.c.y, st.max.z + 4); s.vel.set(0, 0, -6); s.contact = null; s.grab = false; });
    await page.keyboard.down('ShiftLeft'); await B(page, () => __holdthat.step(60));
    await page.keyboard.up('ShiftLeft'); await B(page, () => __holdthat.step(2));
  })();
  // WASD crawl on the star
  const crawl = await (async () => { const p0 = await B(page, () => __holdthat.player.pos.toArray()); await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyD'); await B(page, () => __holdthat.step(40)); await page.keyboard.up('KeyD'); await B(page, () => __holdthat.step(2)); await page.keyboard.up('ShiftLeft');
    return B(page, p0 => { const s = __holdthat.player; return { moved: +Math.hypot(s.pos.x - p0[0], s.pos.y - p0[1], s.pos.z - p0[2]).toFixed(2), contact: !!s.contact }; }, p0); })();
  check('Shift and WASD crawls along the surface and stays on it', crawl.moved > 1 && crawl.contact, crawl);
  // tuck, toon select, orders via keys (the semicolon was Turn upright once: it does nothing now)
  await page.keyboard.press('Semicolon'); const rOff = await B(page, () => __holdthat.P.levels);
  await page.keyboard.press('KeyC'); for (let i = 0; i < 4; i++) await page.keyboard.press('KeyZ'); await page.keyboard.press('Digit3'); await B(page, () => __holdthat.step(50));
  const keysR = await B(page, () => { const b = __holdthat; return { tucked: b.player.tucked, levels: b.P.levels, selected: b.P.selected, order3: b.world.armies[0].orders[2].kind, orders: b.pilot.stats.orders }; });
  const inHand = await B(page, () => __holdthat.player.hand); for (let i = 0; i < 4; i++) await page.keyboard.press('KeyZ'); const allSel = await B(page, () => __holdthat.P.selected); await page.keyboard.press('Digit2'); await B(page, () => __holdthat.step(2));
  check('C tucks, the semicolon does nothing, Z opens the orders and again goes on to the next squad, 3 orders squad 3 to the gate and draws no weapon, and Z comes round to every squad again', rOff === keysR.levels && keysR.tucked && keysR.selected === 2 && keysR.order3 === 'gate' && keysR.orders === 1 && allSel === 'all' && inHand === 'gun', { ...keysR, allSel, inHand });
  // C twice, quickly: the room's up is your up again, you look where you looked, and your knees are as they were. The wheel: the next weapon and back. Paused, your own body is still not drawn round your eyes
  const tilted = await B(page, () => { const b = __holdthat, { Quaternion: Q, Vector3: V } = b.THREE, look = () => new V(0, 0, -1).applyAxisAngle(new V(1, 0, 0), b.P.pitch).applyQuaternion(b.P.bodyQ), s = b.player, q0 = b.P.bodyQ.clone(), p0 = b.P.pitch;
    s.contact = null; s.grab = false; s.crawl = null; b.step(1); b.P.bodyQ.setFromAxisAngle(new V(0.3, 1, 0.2).normalize(), 0.7).multiply(new Q().setFromAxisAngle(new V(0, 0, 1), 2.4)); b.P.pitch = 0.3; const was = look(); window.__R = { q0, p0, was, look, n: b.P.levels, knees: b.P.tucked }; return new V(0, 1, 0).applyQuaternion(b.P.bodyQ).y; });
  await frames(page, 2); await page.keyboard.press('KeyC'); await page.keyboard.press('KeyC'); await page.waitForFunction(() => new __holdthat.THREE.Vector3(0, 1, 0).applyQuaternion(__holdthat.P.bodyQ).y > 0.9999 && !__holdthat.UP.S.on, null, { timeout: 20000 }).catch(() => {});
  const after = await B(page, () => { const b = __holdthat, R = window.__R, up = new b.THREE.Vector3(0, 1, 0).applyQuaternion(b.P.bodyQ).y, off = R.look().angleTo(R.was), knees = b.P.tucked === R.knees, n = b.P.levels - R.n; b.P.bodyQ.copy(R.q0); b.P.pitch = R.p0; return { up, off, knees, n }; });
  check('Tuck twice levels your view, and you go on looking at the same spot with your knees as they were', tilted < 0 && after.up > 0.999 && after.off < 0.02 && after.knees && after.n === 1, { tilted, ...after });
  const wheel = await B(page, async () => { const b = __holdthat, d = b.P.dragLook; b.P.dragLook = true; const turn = async y => { window.dispatchEvent(new WheelEvent('wheel', { deltaY: y, cancelable: true })); b.step(3); await new Promise(r => setTimeout(r, 150)); return b.player.hand; }, h = [b.player.hand, await turn(100), await turn(-100)]; b.P.dragLook = d; return h; });
  check('the mouse wheel draws the next weapon, and turned back, the one before', wheel[1] && wheel[1] !== wheel[0] && wheel[2] === wheel[0], wheel);
  // fire: aim at the nearest visible enemy and click
  // (under a shield, kept up through the tuck check below, which takes it down: three metres in front of their ranks one of them shot our arms in the two ticks this shot is stepped through,
  // in one run of three, and a pilot with frozen arms cannot fire the next check's shot)
  const fire = await B(page, () => { const b = __holdthat, w = b.world, s = b.player, T = b.THREE; s.shieldT = 1e9;
    const e = w.armies[1].soldiers.filter(x => !x.full)[0]; s.contact = null; s.grab = false; s.crawl = null; s.pos.copy(e.pos).add(new T.Vector3(0, 0, 3)); s.vel.set(0, 0, 0); // close enough that nobody drifts between; off the star the crawl left us on
    // face it: camera looks down -Z by default, enemy is straight ahead
    b.P.bodyQ.identity(); b.P.pitch = 0; const shots = b.pilot.stats.shots; return { shots, target: e.id }; });
  // the click queues the shot; the view is reset in the same call that steps, so no frame (a slow set-down
  // animation from an earlier check, say) can turn it in between
  await page.mouse.down(); await page.mouse.up(); await B(page, () => { const b = __holdthat; b.P.bodyQ.identity(); b.P.pitch = 0; b.step(2); });
  const fired = await B(page, f => { const b = __holdthat, e = b.world.soldiers[f.target], ls = b.lastShot;
    return { shots: b.pilot.stats.shots - f.shots, hits: b.pilot.stats.hits, frozen: Object.entries(e.fr).filter(([, v]) => v).map(([k]) => k), target: f.target, shot: ls && { hit: ls.hit, part: ls.part, absorbed: ls.absorbed, from: ls.from.map(v => +v.toFixed(1)), to: ls.to.map(v => +v.toFixed(1)) }, targetAt: e.pos.toArray().map(v => +v.toFixed(1)) }; }, fire);
  check('left click fires; a point-blank shot freezes a part', fired.shots === 1 && fired.hits >= 1 && fired.frozen.length >= 1, fired);
  // the tuck shield: another enemy, knees up towards us with the legs already frozen, at rest. The same real click; the legs stop the shot and it shoves him along it (SHOT.kick, by what he weighs)
  const shove = await (async () => {
    // (the gun's own wait between shots is stepped out first, under a shield: forty ticks beside their ranks freeze a pilot)
    const id = await B(page, f => { const b = __holdthat, w = b.world, s = b.player; s.shieldT = 1e9; b.step(40); window.__shots = b.pilot.stats.shots; const e = w.armies[1].soldiers.filter(x => x.id !== f.target && !x.full && !Object.values(x.fr).some(Boolean) && !x.hold && !x.heldBy)[0]; // (not one in a grip: a shot moves a pair as one body, half the kick each)
      // (he is stood in the emptiest spot of the room first: in his own ranks the shot would meet a neighbour)
      let p = null, best = -1; for (let y = -16; y <= 16; y += 8) for (let x = -16; x <= 16; x += 8) for (let z = -40; z <= 40; z += 8) { let room = Infinity; for (const c of w.cover) room = Math.min(room, Math.hypot(c.c.x - x, c.c.y - y, c.c.z - z) - (c.s || c.h.x) * 1.8); for (const o of w.soldiers) if (o !== s && o !== e) room = Math.min(room, Math.hypot(o.pos.x - x, o.pos.y - y, o.pos.z - z)); if (room > best) { best = room; p = [x, y, z]; } }
      e.contact = null; e.grab = false; e.crawl = null; e.pos.set(...p); e.vel.set(0, 0, 0); s.contact = null; s.grab = false; s.crawl = null; s.pos.copy(e.pos); s.pos.z += 3; s.vel.set(0, 0, 0); b.P.bodyQ.identity(); b.P.pitch = 0; return e.id; }, fire);
    await page.mouse.down(); await page.mouse.up();
    // (our eye is level with the middle of his chest: a shot from our own height would land on his head, over the knees)
    return B(page, ([id, EYE]) => { const b = __holdthat, s = b.player, e = b.world.soldiers[id], me = { mode: b.state.mode, active: !s.full && !s.disabled, hand: s.hand, held: !!s.heldBy, queued: b.P.pendingFire }; b.P.bodyQ.identity(); b.P.pitch = 0; s.pos.copy(e.pos); s.pos.z += 3; s.pos.y -= EYE; s.vel.set(0, 0, 0);
      e.contact = null; e.grab = false; e.crawl = null; e.q.identity(); e.tucked = true; e.fr.legs = true; e.shieldT = 0; e.vel.set(0, 0, 0); if (e.ai) e.ai.think = 99; b.step(2); s.shieldT = 0; const ls = b.lastShot;
      return { shots: b.pilot.stats.shots - window.__shots, hit: !!ls && ls.hit === id, part: ls && ls.part, absorbed: !!ls && ls.absorbed, vz: +e.vel.z.toFixed(3), across: +Math.hypot(e.vel.x, e.vel.y).toFixed(3), full: e.full, k: e.mass / (e.mass + e.load), me }; }, [id, EYE]);
  })();
  check('a shot stopped by tucked, frozen legs freezes nothing more and kicks their holder along the shot', shove.shots === 1 && shove.hit &&shove.part === 'legs' && shove.absorbed && !shove.full && shove.vz < -0.5 * SHOT.kick * shove.k && shove.across < 0.3, shove);
  // pause / resume with the buttons (Esc is swallowed by pointer lock in real browsers)
  await B(page, () => { __holdthat.setManual(false); __holdthat.togglePause(true); }); await wait(300);
  check('pausing releases pointer lock so Resume is clickable', await B(page, () => !document.pointerLockElement));
  check('pause screen shows and the sim stops', await B(page, async () => { const t = __holdthat.world.time; await new Promise(r => setTimeout(r, 600)); return __holdthat.state.paused && !document.getElementById('pause').hidden && __holdthat.world.time === t; }));
  await page.click('#resumeBtn'); await wait(600);
  check('resume continues the battle', await B(page, () => __holdthat.state.mode === 'play'));
  await B(page, () => __holdthat.setManual(true));

  // takeover through the real Space key
  const tk = await (async () => {
    await B(page, () => { const b = __holdthat; window.__first = b.player; b.world.armies[0].soldiers.forEach(() => {}); });
    await B(page, () => { const b = __holdthat, w = b.world; const s = b.player; const { freezePart } = window.__simForTest || {}; s.fr = { head: true, torso: true, arms: true, legs: true }; s.full = true; s.disabled = true; s.outT = w.time; b.step(90); });
    await frames(page);
    const before = await B(page, () => ({ banner: !document.getElementById('frozenbanner').hidden, hint: document.getElementById('takeHint').textContent }));
    await page.keyboard.down('Space'); await page.keyboard.up('Space'); await B(page, () => __holdthat.step(2));
    return Object.assign(before, await B(page, () => ({ switched: __holdthat.player !== window.__first, takeovers: __holdthat.pilot.stats.takeovers, lead: __holdthat.world.armies[0].lead === __holdthat.player })));
  })();
  check('frozen: banner + hint, and Space jumps into a squadmate who becomes the leader', tk.banner && /take over/.test(tk.hint) && tk.switched && tk.takeovers === 1 && tk.lead, tk);
  await shot(page, '04-after-takeover');

  // end screens: win by freeze, loss, draw, gate
  const endWith = async (setup, label) => {
    await B(page, () => { const b = __holdthat; b.startBattle(0); b.skipIntro(); b.setManual(true); });
    await B(page, setup); await B(page, () => { __holdthat.step(40); __holdthat.setManual(false); });
    await page.waitForFunction(() => __holdthat.state.mode === 'end', null, { polling: 250, timeout: 60000 }).catch(() => { }); // the outro runs on real frames
    return B(page, () => ({ mode: __holdthat.state.mode, verdict: document.getElementById('verdict').textContent, how: document.getElementById('endHow').textContent, stats: document.querySelectorAll('#endStats .stat').length, medals: document.querySelectorAll('#medals .medal').length }));
  };
  const freezeAll = side => b => b.world.soldiers.filter(s => s.army.side === side).forEach(s => { s.fr = { head: true, torso: true, arms: true, legs: true }; s.full = true; s.disabled = true; s.outT = 0; });
  const win = await endWith(() => __holdthat.world.soldiers.filter(s => s.army.side === 1).forEach(s => { s.full = s.disabled = true; s.fr = { head: true, torso: true, arms: true, legs: true }; s.outT = 0; }));
  await shot(page, '05-victory');
  const unlocked = await B(page, () => ({ unlocked: __holdthat.state.unlocked, next: !document.getElementById('nextBtn').hidden }));
  const lost = await endWith(() => __holdthat.world.soldiers.filter(s => s.army.side === 0).forEach(s => { s.full = s.disabled = true; s.fr = { head: true, torso: true, arms: true, legs: true }; s.outT = 0; }));
  const draw = await endWith(() => { const w = __holdthat.world; w.time = w.timeLimit - 0.1; }); // the clock a tenth of a second short of the room's own limit
  await shot(page, '06-draw');
  const gate = await (async () => {
    await B(page, () => { const b = __holdthat; b.startBattle(0); b.skipIntro(); b.setManual(true); const w = b.world; const ours = w.armies[0].soldiers.filter(s => s.pilot == null);
      const C = [[-4, -4], [4, -4], [-4, 4], [4, 4]], R = 1.05; window.__hold = () => C.forEach(([x, y], i) => { const s = ours[i]; s.pos.set(x - Math.sign(x) * R, y - Math.sign(y) * R, -60 - R); s.vel.set(0, 0, 0); });
      for (let i = 0; i < 100; i++) { window.__hold(); b.step(1); } const run = ours[6]; run.pos.set(0, 0, -63); run.vel.set(0, 0, -2); for (let i = 0; i < 20; i++) { window.__hold(); b.step(1); } b.setManual(false); });
    await page.waitForFunction(() => __holdthat.state.mode === 'end', null, { polling: 250, timeout: 60000 }).catch(() => { }); return B(page, () => ({ mode: __holdthat.state.mode, verdict: document.getElementById('verdict').textContent }));
  })();
  check('each way an army battle ends has its screen: every enemy frozen is Victory with stats and medals and no button that leads on (that is the training\'s), your army frozen is Frozen, the time limit with no rout is a Draw, and four corners and a fifth through is Gate',
    win.mode === 'end' && win.verdict === 'Victory' && win.stats === 10 && win.medals >= 1 && win.medals < 7 && !unlocked.next && lost.mode === 'end' && lost.verdict === 'Frozen' && draw.mode === 'end' && draw.verdict === 'Draw' && /draw/.test(draw.how) && gate.mode === 'end' && gate.verdict === 'Gate',
    { win: { ...win, how: win.how.slice(0, 40) }, unlocked, lost: { mode: lost.mode, verdict: lost.verdict }, draw: { mode: draw.mode, verdict: draw.verdict, how: draw.how.slice(0, 40) }, gate });
  // the end-screen buttons
  const wasDrill = await B(page, () => __holdthat.state.battle); await page.click('#retryBtn');
  check('Play again starts the same battle again at once', await B(page, was => ['intro', 'play'].includes(__holdthat.state.mode) && !__holdthat.state.attract && __holdthat.state.battle === was && document.getElementById('end').hidden, wasDrill), wasDrill);
  await B(page, () => { document.exitPointerLock(); __holdthat.toTitle(); }); await wait(300); // (that click locked the pointer: given back, or the next click lands nowhere)
  // (no screen shows an army battle's best any more; it is still kept, and a battle won is what says this player has flown)
  check('an army battle won is kept in storage as its best', await B(page, () => { const e = __holdthat.store.get('standings', {})[0]; return !!e && e.result === 'win' && ['gate', 'freeze'].includes(e.how); }));

  // every drill boots, runs a while and has the expected armies: ours and one for each enemy the drill names, forty a side
  const drills = [];
  for (let n = 0; n < BATTLES.length; n++) {
    const d = await B(page, n => { const b = __holdthat; b.startBattle(n); b.skipIntro(); b.setManual(true); b.step(600); const w = b.world; b.setManual(false);
      return { soldiers: w.soldiers.length, armies: w.armies.length, stars: w.stars.length, nan: w.soldiers.some(s => !Number.isFinite(s.pos.x + s.pos.y + s.pos.z)), inRoom: w.soldiers.every(s => Math.abs(s.pos.x) < 61 && Math.abs(s.pos.y) < 61 && Math.abs(s.pos.z) < 68) }; }, n);
    drills.push({ drill: n + 1, want: 40 * (1 + BATTLES[n].enemies.length), ...d });
    await wait(800); await shot(page, `07-drill${n + 1}`);
  }
  check('every drill boots and runs 10 s cleanly, with forty soldiers for us and forty for each enemy army it names', drills.length === BATTLES.length && drills.every(d => d.soldiers === d.want && !d.nan && d.inRoom), drills);

  // the arena: the menu, every mode on either side boots and runs, and the blade cuts and throws from the keyboard
  await B(page, () => __holdthat.toTitle()); await wait(300); await page.click('#title #modesBtn'); await page.click('#modes #modeCards [data-v="tdm"]');
  const modeCount = Object.keys(MODES).length;
  check('Modes: a card for every mode in the rules beside the Hull and the armies, and a fight has a side to pick', await B(page, n => !document.getElementById('modes').hidden && document.querySelectorAll('#modes #modeCards [data-v]').length === n + 3 && document.querySelectorAll('#modes #modesSide button').length === 2, modeCount), modeCount);
  await page.click('#modes #modeCards [data-v="survival"]');
  check('Dead Orbit offers Survivors or the Drift', await B(page, () => document.querySelector('#modes #modesSide').textContent.includes('The Drift')));
  await page.click('#modes ' + ARMY); await page.click('#modes #modesBack');
  // every mode in the rules, the sides taken in turn, and Dead Orbit from both sides: duel 0, tdm 1, ctf 0, survival 0 and 1
  const arenaRuns = Object.keys(MODES).flatMap((m, i) => m === 'survival' ? [[m, 0], [m, 1]] : [[m, i % 2]]), arenas = [];
  for (const [mode, side] of arenaRuns) {
    const d = await B(page, ([mode, side]) => { const b = __holdthat; b.startBattle(mode, { side }); b.skipIntro(); b.setManual(true); b.step(600); const w = b.world; b.setManual(false);
      return { arena: w.arena, side: b.pilot.side, zombie: !!b.player.zombie, hud: document.body.classList.contains('arena'), nan: w.soldiers.some(s => !Number.isFinite(s.pos.x + s.pos.y + s.pos.z + s.q.w)),
        inRoom: w.soldiers.every(s => s.dormant || (Math.abs(s.pos.x) < 61 && Math.abs(s.pos.y) < 61 && Math.abs(s.pos.z) < 68)), wave: w.sv ? w.sv.wave : null }; }, [mode, side]);
    arenas.push({ mode, want: side, ok: !!(d.arena && d.side === side && d.hud && !d.nan && d.inRoom && d.zombie === (mode === 'survival' && side === 1) && (mode !== 'survival' || d.wave >= 1)), ...d });
    await wait(500); await shot(page, `08-arena-${mode}-${side}`);
  }
  check('every arena mode boots on the side asked for and runs 10 s cleanly, with the arena HUD; Dead Orbit has its first wave, and on the Drift\'s side you are a zombie', arenas.length === modeCount + 1 && arenas.every(a => a.ok), arenas);
  await page.mouse.move(400, 225); // the pointer is in place before the duel, so the right click below turns nothing
  await B(page, EYE => {
    const b = __holdthat; b.startBattle('duel', { side: 0 }); b.skipIntro(); b.setManual(true); b.step(2);
    const me = b.player, foe = b.world.soldiers.find(s => s !== me);
    // (upright and facing us, and our eye level with his shins: the blade meets the body as it is drawn, and lands on the part under the crosshair)
    me.pos.set(0, 19.5 - EYE, 10); me.vel.set(0, 0, 0); me.grab = false; me.contact = null; foe.q.set(0, 1, 0, 0); foe.ai.cmd.q = [0, 1, 0, 0]; foe.pos.set(0, 20, 8.4); foe.vel.set(0, 0, 0); foe.grab = false; foe.contact = null; foe.ai.think = 99; foe.shieldT = -99;
    b.P.dragLook = true; b.step(1); // drag-look: the canvas takes the right button whether or not the pointer is locked
  }, EYE);
  // a short press of the right button with the gun in hand is a short look down its sights, and never the sword (Hillel, 0.85.0)
  await frames(page, 3); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' });
  const tap = await B(page, () => { const b = __holdthat; b.step(14); return { hand: b.player.hand, swinging: !!b.player.arc, cuts: b.pilot.stats.cuts }; });
  check('a short right click with the gun in hand leaves the gun in hand and cuts nothing', tap.hand === 'gun' && !tap.swinging && tap.cuts === 0, tap);
  // the sword by its key, then a real left click: the swing starts (LONG.fresh: 5 ticks drawn back, 14 of sweep, 4 to stand)
  await page.keyboard.press('Digit2'); await B(page, () => { const b = __holdthat; for (let i = 0; i < 60 && (b.player.hand !== 'blade' || b.player.slashCd > 0); i++) b.step(1); }); await page.mouse.down(); await page.mouse.up();
  const cut = await B(page, () => { const b = __holdthat, foe = b.world.soldiers.find(s => s !== b.player), now = () => ({ hand: b.player.hand, swinging: !!b.player.arc, frozen: Object.keys(foe.fr).filter(k => foe.fr[k]), speed: +foe.vel.length().toFixed(2), cuts: b.pilot.stats.cuts }); b.step(2); const press = now(); b.step(26); return { press, after: now() }; });
  check('a cut from a standstill sweeps, and lands a few ticks after the press on the body in front: the part under the crosshair freezes and he is shoved away', cut.press.hand === 'blade' && cut.press.swinging && !cut.press.frozen.length && !cut.after.swinging && cut.after.frozen.join() === 'legs' && cut.after.cuts === 1 && cut.after.speed > 0.5, cut);
  // the blade is out now: the same button is the guard, for as long as it is held
  await B(page, () => { __holdthat.P.dragLook = true; __holdthat.step(40); }); await page.mouse.move(400, 225); await page.mouse.down({ button: 'right' }); const gUp = await B(page, () => { const b = __holdthat; b.step(2); return { guard: b.player.guard, cd: b.player.slashCd > 0 }; });
  await page.mouse.up({ button: 'right' }); const gDown = await B(page, () => { const b = __holdthat; b.step(2); return b.player.guard; });
  check('with the blade out a held right click is the guard, not a cut, and letting go lowers it', gUp.guard && !gUp.cd && !gDown, { gUp, gDown });
  await page.keyboard.press('KeyR'); await B(page, () => __holdthat.step(2));
  const thrown = await B(page, () => { const b = __holdthat; return { blade: b.player.blade, inFlight: b.world.blades.length, label: document.getElementById('bladeV').textContent, recoil: b.player.vel.z }; });
  check('R throws the blade in the hand: it flies, you recoil, and the suit shows it gone', !thrown.blade && thrown.inFlight === 1 && thrown.recoil > 0.3, thrown);
  // with none left, a frozen body's blade: the hint points at it on the way in, touching it moves the blade and says so.
  // The HUD does not run under the freecam, so it is read first and the camera only goes behind the body for the picture
  const near = await B(page, async () => { const b = __holdthat, w = b.world, me = b.player, foe = w.soldiers.find(s => s !== me), hint = document.getElementById('hint'); w.blades.length = 0; me.pos.set(0, 20, 10); me.vel.set(0, 0, 0); foe.full = true; foe.vel.set(0, 0, 0); foe.spin.set(0, 0, 0); foe.pos.set(0, 20, me.pos.z - 4.5); b.step(1); for (let i = 0; i < 150 && !/Take a sword/.test(hint.textContent); i++) await new Promise(r => setTimeout(r, 100)); return { hint: hint.textContent, blade: me.blade, body: foe.blade }; });
  check('with no blade, a frozen body nearby that has one raises the hint', /Take a sword/.test(near.hint) && !near.blade && near.body, near);
  const behind = () => { const b = __holdthat, foe = b.world.soldiers.find(s => s !== b.player), c = new b.THREE.Vector3(0.6, 0.5, -2.6).applyQuaternion(foe.q).add(foe.pos); b.freecam(c.toArray(), foe.pos.toArray()); };
  await B(page, behind); await wait(800); await shot(page, '09-loot-before'); await B(page, () => __holdthat.freecam(null));
  const took = await B(page, async () => { const b = __holdthat, w = b.world, me = b.player, foe = w.soldiers.find(s => s !== me), hint = document.getElementById('hint'), lab = document.getElementById('bladeV'); foe.pos.set(0, 20, me.pos.z - 1.5); b.step(1); const feed = document.getElementById('feed').textContent; for (let i = 0; i < 150 && (/Take a sword/.test(hint.textContent) || lab.textContent === 'None'); i++) await new Promise(r => setTimeout(r, 100)); return { blade: me.blade, body: foe.blade, feed, hint: hint.textContent, label: lab.textContent, stat: b.pilot.stats.pickups }; });
  check('touching it moves the blade off the body, with a message and the stat', took.blade && !took.body && /You took a sword/.test(took.feed) && !/Take a sword/.test(took.hint) && took.label !== 'None' && took.stat === 1, took);
  await B(page, behind); await wait(800); await shot(page, '09-loot-after');
  await B(page, () => __holdthat.freecam(null));
  await B(page, () => __holdthat.setManual(false));

  // the whole training course, step by step, by its own checks
  const train = await B(page, async () => {
    const b = __holdthat; b.startBattle('train'); b.skipIntro(); b.setManual(true);
    const T = b.THREE, w = () => b.world, s = () => b.player, seen = [];
    const steps = b.tutorial.steps, air = () => { s().contact = null; s().grab = false; s().crawl = null; s().absorb = null; s().swing = null; if (s().hold) s().holdS.until = 0; };
    for (let guard = 0; guard < 60 && !b.tutorial.done; guard++) {
      const st = steps[b.tutorial.step]; seen.push(st.id); const nearStar = w().stars.slice().sort((x, y) => y.h.x - x.h.x)[2];
      switch (st.id) { // (by id: a step's title is words, and changes)
        case 'look': b.look(400, 0); break;
        case 'push': case 'longPush': air(); s().pos.set(0, -7, 58.9); s().vel.set(0, 0, 0); s().grab = true; b.step(3); b.pushDown(); await new Promise(r => setTimeout(r, st.id === 'longPush' ? 650 : 10)); b.step(1); b.pushUp(); break;
        case 'catch': air(); s().pos.set(nearStar.c.x, nearStar.c.y, nearStar.max.z + 2); s().vel.set(0, 0, -3); b.keys.add('ShiftLeft'); b.step(60); break; // (Grab stays held through the next step, the crawl, as its words say)
        case 'crawl': b.keys.add('KeyD'); b.step(120); b.keys.delete('KeyD'); b.keys.delete('ShiftLeft'); break;
        case 'trim': air(); s().pos.set(0, 20, 0); s().vel.set(0, 0, 2); b.keys.add('KeyW'); b.step(40); b.keys.delete('KeyW'); break;
        case 'kick': air(); s().pos.set(nearStar.c.x, nearStar.c.y, nearStar.max.z + 2.5); s().vel.set(0, 0, -5); for (let i = 0; i < 40 && !s().absorb; i++) b.step(1); b.pushDown(); b.step(2); break;
        case 'swing': { air(); s().pos.set(nearStar.max.x + 2, nearStar.c.y, nearStar.max.z + 14); s().vel.set(0, 0, -9); b.keys.add('ShiftLeft'); for (let i = 0; i < 120 && !s().swing; i++) b.step(1); b.step(10); b.keys.delete('ShiftLeft'); break; }
        // the keys are real events on the page; the room around them is placed, somewhere a rope reaches
        case 'ropes': case 'cutRope': { air(); b.P.bodyQ.identity(); b.P.pitch = 0; s().vel.set(0, 0, 0); b.step(1); s().lines = 2; let spot = false;
          for (let y = -24; y <= 24 && !spot; y += 8) for (let x = -24; x <= 24 && !spot; x += 8) { s().pos.set(x, y, -30); spot = w().stars.every(c => c.c.distanceTo(s().pos) > 14 + c.h.x) && !!b.pickAnchor(s(), w()); }
          s().vel.set(0, 0, 0); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); b.step(1); if (st.id === 'ropes') { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' })); b.step(30); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyQ' })); } else { b.bladeSlash(); b.step(30); } window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); b.step(2); break; }
        case 'rope': case 'whip': { air(); b.P.bodyQ.identity(); b.P.pitch = 0; s().vel.set(0, 0, 0); b.step(1); s().lines = 2; let spot = false;
          for (let y = -24; y <= 24 && !spot; y += 8) for (let x = -24; x <= 24 && !spot; x += 8) { s().pos.set(x, y, -30); spot = w().stars.every(c => c.c.distanceTo(s().pos) > 14 + c.h.x) && !!b.pickAnchor(s(), w()); }
          s().vel.set(0, st.id === 'whip' ? 20 : 0, 0); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); b.step(20); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); b.step(2); break; }
        case 'balls': b.pilot.stats.kills = 5; break;
        case 'kickBall': { air(); const o = w().armies[1].soldiers[0]; s().pos.copy(o.pos); s().pos.z += 2; s().vel.set(0, 0, 0); b.step(1); s().pos.copy(o.pos); s().pos.z += 2; b.pushDown(); b.step(2); break; }
        case 'shield': { air(); const o = w().armies[1].soldiers[1]; s().vel.set(0, 0, 0); s().pos.copy(o.pos); s().pos.z += 2; s().vel.copy(o.vel); b.keys.add('ShiftLeft'); b.step(3); b.keys.delete('ShiftLeft'); break; }
        case 'tuck': b.toggleTuck(true); break;
        case 'level': for (let i = 0; i < 2; i++) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyC' })); } break;
        case 'blade': b.bladeSlash(); b.step(2); break;
        case 'guard': if (s().hand !== 'blade') { b.swapWeapon(); b.step(2); } b.P.bladeHold = 1; b.step(3); b.P.bladeHold = null; break;
        case 'hands': window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyX' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyX' })); break;
        case 'order': b.orderFromPlayer('hold'); break;
        case 'gate': air(); s().pos.set(0, 0, -62); s().vel.set(0, 0, -1); break;
      }
      b.step(40);
    }
    b.setManual(false);
    return { done: b.tutorial.done, seen: seen.length, total: steps.length, stuck: b.tutorial.done ? null : seen[seen.length - 1] };
  });
  await page.waitForFunction(() => __holdthat.state.mode === 'end', null, { polling: 250, timeout: 60000 }).catch(() => { });
  const trainEnd = await B(page, () => ({ mode: __holdthat.state.mode, verdict: document.getElementById('verdict').textContent }));
  check('training: all steps complete and the course clears', train.done && trainEnd.verdict === 'Cleared', { ...train, ...trainEnd });

  // the sphere: pick it on the title screen; it stands up behind the menu, plays, and trims
  await B(page, () => __holdthat.toTitle()); await wait(300); await onMatch(page, '[data-k="map"] button[data-v="sphere"]');
  const sph = await B(page, () => { const b = __holdthat, w0 = b.world.map; b.startBattle(0); b.skipIntro(); b.setManual(true); const s = b.player; b.step(2); const onHub = !!s.contact, o = s.pos.clone();
    b.pushDown(); b.step(1); b.pushUp(); b.step(20); const v0 = s.vel.clone(); b.keys.add('KeyD'); b.step(30); b.keys.delete('KeyD');
    return { w0, map: b.world.map, octa: b.world.stars.every(st => st.s > 0), onHub, flew: s.pos.distanceTo(o), steered: s.vel.distanceTo(v0) }; });
  await frames(page);
  check('the sphere: chosen on the title, stars are octahedra, you start on a hub, a push flies and WASD steers', sph.w0 === 'sphere' && sph.map === 'sphere' && sph.octa && sph.onHub && sph.flew > 2 && sph.steered > 1.5, sph);
  await shot(page, '02-sphere');
  // the room carries the armies' colours: start two real battles and read the bright pixels of the enemy's half off the buffer (Low draws straight to it).
  // The gate is out of frame and the neon and lamps are unlit, so only the baked colours can change them; on a room without them they are the same white
  const halfColor = n => B(page, n => new Promise(done => { const b = __holdthat; b.startBattle(n); b.skipIntro(); b.setManual(true); b.freecam([0, 0, -20], [50, 0, -50]); let k = 4;
    const f = () => { if (--k > 0) return requestAnimationFrame(f); const gl = b.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4), sum = [0, 0, 0];
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let i = 0; i < px.length; i += 4) if (Math.max(px[i], px[i + 1], px[i + 2]) > 150) for (let c = 0; c < 3; c++) sum[c] += px[i + c];
      b.freecam(null); done(sum); }; requestAnimationFrame(f); }), n);
  // Comic, the default look since #56, inks every star the same cream and greys the colours this reads: it is turned off for it, as a player would, and back on after
  const comic = async v => { await B(page, () => __holdthat.toTitle()); await page.click('#title #settingsBtn'); await turn(page, '#sComic', v); await page.click('#settingsClose'); await wait(300); };
  await comic(0); const halfOrange = await halfColor(0), halfPurple = await halfColor(2), redOverBlue = c => c[0] / c[2]; await comic(1);
  check('the enemy\'s half of the room takes the enemy army\'s colour: redder against orange than against purple', redOverBlue(halfOrange) > redOverBlue(halfPurple) * 1.1, { halfOrange, halfPurple });
  await B(page, () => { const b = __holdthat; b.setManual(false); b.toTitle(); }); await wait(300); await onMatch(page, '[data-k="map"] button[data-v="steel"]');
  check('the cube comes back when picked', await B(page, () => __holdthat.world.map === 'steel'));

  // keys, help and the match setup
  await B(page, () => { const b = __holdthat; b.toTitle(); b.openSettings('title'); }); await wait(200);
  await page.evaluate(() => __holdthat.showTab('keys'));
  await page.click('#keyList'); await page.click('.keybtn[data-act="tuck"]'); await page.keyboard.press('KeyJ'); await page.click('#settings #keymap .keybtn[data-act="help"]'); await page.keyboard.press('KeyH'); // (the key card comes with no key: he gives it one)
  const bound = await B(page, () => { const txt = document.querySelector('.keybtn[data-act="tuck"]').textContent; __holdthat.closeSettings(); __holdthat.startBattle(0); __holdthat.skipIntro(); return txt; });
  await wait(300); const tk0 = await B(page, () => __holdthat.P.tucked); await page.keyboard.press('KeyJ'); const tk1 = await B(page, () => __holdthat.P.tucked); await page.keyboard.press('KeyC'); const tk2 = await B(page, () => __holdthat.P.tucked);
  check('a rebound key works, and the old key no longer does', bound === 'J' && tk1 !== tk0 && tk2 === tk1, { bound, tk0, tk1, tk2 });
  // the key card, with Tuck still on J: it is read from the live key map, and nothing is paused or taken from the keys under it
  await page.keyboard.press('KeyH'); await frames(page, 2);
  const card = await B(page, () => { const b = __holdthat, row = [...document.querySelectorAll('#help #helpKeys li')].find(l => /knees up/.test(l.textContent)); return { mode: b.state.mode, paused: !!b.state.paused, shown: !document.getElementById('help').hidden, keys: document.querySelectorAll('#help #helpKeys kbd').length, tuck: row && row.querySelector('kbd').textContent, tucked: b.P.tucked }; });
  await page.keyboard.press('KeyJ'); const under = await B(page, () => __holdthat.P.tucked);
  check('a key given to the key card puts it over a battle that goes on unpaused: it lists the keys, shows a rebound key as it is bound now, and that key still plays under it', card.mode === 'play' && !card.paused && card.shown && card.keys > 15 && card.tuck === 'J' && under !== card.tucked, { ...card, under });
  await shot(page, '02-help');
  const cardNow = () => B(page, () => ({ up: !document.getElementById('help').hidden, mode: __holdthat.state.mode }));
  await page.keyboard.press('KeyH'); const shut = await cardNow(); await page.keyboard.press('KeyH', { delay: 700 }); const held = await cardNow(); // (down opens it, and let go 700 ms later it is a look, not a tap)
  await page.keyboard.press('KeyH'); const tapped = await cardNow(); await page.keyboard.press('Escape'); const esc = await cardNow();
  check('a tap of H leaves the card up and H again closes it; held, it closes on release; Esc closes it and does not pause', !shut.up && !held.up && tapped.up && !esc.up && [shut, held, tapped, esc].every(c => c.mode === 'play'), { shut, held, tapped, esc });
  await B(page, () => { __holdthat.openSettings('title'); document.getElementById('keysReset').click(); __holdthat.closeSettings(); });
  await B(page, () => { const b = __holdthat; b.startBattle(0); b.skipIntro(); }); await wait(300);
  await B(page, () => { __holdthat.toTitle(); }); await wait(200); await onMatch(page, '[data-k="map"] button[data-v="deep"]', '[data-k="arms"] button[data-v="blades"]', TEAM, ...Array(3).fill('.stepper[data-side="0"] button[data-d="1"]'));
  const deep = await B(page, () => { const b = __holdthat; b.startBattle('tdm'); b.skipIntro(); b.setManual(true); b.step(3); const w = b.world; const r = { map: w.map, ours: w.armies[0].soldiers.length, arms: w.arms, hand: b.player.hand }; b.setManual(false); return r; });
  check('the menus set the room, the arms and a team size: three presses of plus make your four seven', deep.map === 'deep' && deep.arms === 'blades' && deep.hand === 'blade' && deep.ours === 7, deep);
  await wait(300); await shot(page, '02-deep');
  await B(page, () => { __holdthat.toTitle(); }); await wait(200); await onMatch(page, '[data-k="map"] button[data-v="steel"]', '[data-k="arms"] button[data-v="standard"]'); await B(page, () => { __holdthat.SET.teams[0] = null; __holdthat.SET.teams[1] = null; });

  // narrow screens: every place is recorded as it is reached, and read as one check at the end
  const over = {}, fits = {};
  await page.setViewportSize({ width: 400, height: 800 }); await B(page, () => __holdthat.toTitle()); await wait(800);
  const ovf = () => B(page, () => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('.plate')].filter(p => !p.closest('[hidden]')).some(p => p.scrollWidth > p.clientWidth + 1));
  over['400 title'] = await ovf();
  for (const px of [360, 320]) { await page.setViewportSize({ width: px, height: 700 }); await wait(200); over[`${px} title`] = await ovf(); }
  await page.setViewportSize({ width: 400, height: 800 }); await wait(200);
  await B(page, () => __holdthat.openSettings('title')); over['400 settings'] = await ovf();
  await page.setViewportSize({ width: 320, height: 700 }); await wait(200); await B(page, () => { __holdthat.showTab('keys'); }); await wait(100); over['320 settings, keys open'] = await ovf(); await B(page, () => { __holdthat.showTab('play'); __holdthat.closeSettings(); __holdthat.openHelp('title'); }); await wait(100); over['320 help'] = await ovf(); await B(page, () => { __holdthat.closeHelp(); __holdthat.openModes({ mode: 'survival', side: 1 }); }); await wait(100); over['320 modes'] = await ovf(); await B(page, () => { __holdthat.openModes({ mode: 'army', side: 0 }); __holdthat.toTitle(); __holdthat.openSettings('title'); }); await page.setViewportSize({ width: 400, height: 800 }); await wait(200);
  // the armed reset button has the longest words on the screen: it must fit, on the plate, at the narrowest phone
  await page.click('#resetSettings');
  for (const px of [400, 320]) { await page.setViewportSize({ width: px, height: 700 }); await wait(200); const fit = await B(page, () => { const b = document.getElementById('resetSettings'), r = b.getBoundingClientRect(), p = b.closest('.plate').getBoundingClientRect(); return { text: b.textContent, inPlate: r.left >= p.left - 1 && r.right <= p.right + 1, w: Math.round(r.width), plate: Math.round(p.width) }; }); over[`${px} settings, reset armed`] = await ovf(); fits[px] = fit; }
  await page.setViewportSize({ width: 400, height: 800 }); await wait(200);
  await B(page, () => { __holdthat.closeSettings(); __holdthat.startBattle(0); __holdthat.skipIntro(); }); await wait(600); over['400 HUD'] = await ovf();
  check('nothing overflows sideways on the title at 400, 360 and 320 px, on Settings at 400 and at 320 with the keys open, on Help and the arena at 320, or on the HUD at 400; and the armed reset button fits on its plate at 400 and 320 px', Object.keys(over).length === 10 && Object.values(over).every(o => !o) && [400, 320].every(px => fits[px] && fits[px].inPlate && fits[px].text === 'Again to reset'), { over, fits });
  await page.close();

  /* ---------- multiplayer: two players in separate browsers, through the real lobby ---------- */
  const mpA = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); watch(mpA);
  const mpB = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); watch(mpB);
  for (const [pg, name] of [[mpA, 'Alpha'], [mpB, 'Bravo']]) {
    const plog = []; pg.on('console', m => plog.push(m.type() + ': ' + m.text().slice(0, 200)));
    await pg.goto(URL_);
    const ready = await pg.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 }).then(() => true, () => false);
    if (!ready) { console.log('NOT READY', name, JSON.stringify(await B(pg, () => ({ hook: !!window.__holdthat, mode: window.__holdthat && __holdthat.state.mode, text: document.body.innerText.slice(0, 200) }))), plog.slice(-5)); throw new Error('multiplayer page did not load'); }
    // (few pixels, as openDuel's pages in e2e-lib.cjs: two pages draw a battle each on the same cores, and the one that holds Space below must get its pictures)
    await B(pg, () => { const b = __holdthat; b.QUALITY[0].scale = 0.3; b.applyQuality(0, 'two browsers'); });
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
  const hostView = await B(mpA, () => !document.getElementById('mpStart').hidden), guestView = await B(mpB, () => ({ start: !document.getElementById('mpStart').hidden, room: !document.getElementById('mpRoom').hidden, mode: __holdthat.state.mode }));
  check('only the host can start', hostView && !guestView.start && guestView.room, { hostView, guestView });
  await shot(mpA, '09-mp-room');
  // a charge is not private: the other browser is told while a bot holds one, before its push. It is noted in the page as each snapshot writes it into the mirror, from the first picture of
  // the room's battle (the title's own battle behind the lobby has bots too, and is not the mirror). A coil lasts 0.25 s: drawn in software on two cores that battle is a picture every three
  // seconds, and neither a poll nor a picture fell inside one (0 of 11 pictures in 33 s). The legs it folds are read below on a charge that is held, which a slow page does draw
  // The same hook stays on for the held charge below and notes the Condor pilot's body at every picture this page draws, after its legs are posed (pictures: how many; held and crouch: the
  // most seen; coiled: a picture had both at once), so nothing is read between two pictures
  await B(mpA, () => { const see = window.__coil = { bots: 0, charges: 0, pictures: 0, held: 0, crouch: 0, coiled: false }; __holdthat.onDraw(w => { if (!__holdthat.state.online) return;
    if (!see.pictures++) for (const s of w.soldiers) if (s.pilot == null) { let v = s.charge; see.bots++; Object.defineProperty(s, 'charge', { enumerable: true, configurable: true, get: () => v, set: x => { if (x > 0 && !(v > 0)) see.charges++; v = x; } }); }
    const p = w.pilots.find(p => p.side === 1), s = p && p.soldier, bent = s && s.legs ? s.legs.crouch : 0; if (!s) return; see.held = Math.max(see.held, s.charge); see.crouch = Math.max(see.crouch, bent); if (s.charge > 0 && bent > 0.05) see.coiled = true; }); });
  await mpA.click('#mpStart');
  for (const pg of [mpA, mpB]) await pg.waitForFunction(() => __holdthat.state.mode === 'intro' || __holdthat.state.mode === 'play', null, { polling: 250, timeout: 5000 }).catch(() => { });
  for (const pg of [mpA, mpB]) await B(pg, () => __holdthat.skipIntro());
  const sb = await B(mpB, () => { const b = __holdthat; return { online: b.state.online, mode: b.state.mode, side: b.pilot.side, pilots: b.world.pilots.length, facing: b.camera.getWorldDirection(new b.THREE.Vector3()).z, army: document.getElementById('armyName').textContent }; });
  check('both are in the same online battle; the Condor player faces the other way', sb.online && sb.mode === 'play' && sb.side === 1 && sb.pilots === 2 && sb.facing > 0.5 && /Condor/.test(sb.army), sb);
  // (bots: the mirror's bots being read; charges: the charges a snapshot has begun on them so far)
  const coilSeen = await mpA.waitForFunction(() => __coil.charges > 0, null, { polling: 100, timeout: 20000 }).then(() => true).catch(() => false);
  check('a bot\'s charge before it pushes reaches another browser\'s mirror', coilSeen, await B(mpA, () => window.__coil));
  // (and the page that holds it notes its own side: the pictures it draws from here, and the commands it sends with a charge in them. A command goes only when a picture is drawn, and drawn
  // in software on one core this page drew none for four minutes beside the other, so Space sent nothing: the key waits for two pictures of the battle first)
  await B(mpB, () => { const see = window.__sent = { pictures: 0, charged: 0, on: true }, send = WebSocket.prototype.send; WebSocket.prototype.send = function (d) { if (see.on && typeof d === 'string' && /"charge":(?!0[,}])/.test(d)) see.charged++; return send.call(this, d); };
    const f = () => { if (!see.on) return; see.pictures++; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await mpB.waitForFunction(() => __sent.pictures > 1, null, { polling: 100, timeout: GPU ? 60000 : 2 * SLOW }).catch(() => { });
  await mpB.mouse.click(640, 360); await mpB.keyboard.down('Space');
  // (Space stays down until it is seen, so the charge is there at whatever picture comes next. The limit is the slow page's own: the two steps after this one took 78 s and 270 s on the runner where it failed)
  const crouchSeen = await mpA.waitForFunction(() => __coil.coiled, null, { polling: 100, timeout: GPU ? 60000 : 2 * SLOW }).then(() => true).catch(() => false);
  const coilHeld = { ...await B(mpA, () => { __holdthat.onDraw(null); const c = window.__coil; return { pictures: c.pictures, held: c.held, crouch: +c.crouch.toFixed(2) }; }), theirs: await B(mpB, () => { const b = __holdthat, s = b.player, n = window.__sent; n.on = false; return { pictures: n.pictures, sentCharged: n.charged, mode: b.state.mode, charging: !!b.P.charge, active: !!s && !s.full && !s.disabled, legs: !!s && s.fr.legs, onSteel: !!s && !!s.contact, time: +b.world.time.toFixed(1) }; }) };
  check('holding a charge in one browser reaches that body in the other, and its legs coil there', crouchSeen, coilHeld);
  await mpB.keyboard.up('Space'); await wait(1500);
  const seen = await B(mpA, () => { const w = __holdthat.world, b = w.pilots.find(p => p.side === 1).soldier; return { speed: +b.vel.length().toFixed(1), z: +b.pos.z.toFixed(1) }; });
  check('a push in one browser shows up in the other', seen.speed > 5 || seen.z > -57, seen); // flying, or already landed somewhere else (a slow page may not have drawn the move yet)
  await shot(mpB, '10-mp-play');
  // by the menu, as a person leaves; and when the menu is not to be had on a page this slow, by shutting the tab, which the server takes for the same thing
  await B(mpB, () => __holdthat.togglePause(true)); { const words = await B(mpB, () => document.getElementById('quitBtn').textContent); check('a seated player\'s pause menu says Leave room, which is what the button does', words === 'Leave room', words); }
  const leftBy = await mpB.click('#quitBtn', { timeout: 8000 }).then(() => 'the button', () => mpB.close().then(() => 'the tab shut'));
  // the other browser is told by the server, and a page drawn in software hears it a frame of its own later; a tab shut on a busy page takes seconds to let go of its socket as well. So the wait is for the seat itself, not for five seconds
  const handed = await mpA.waitForFunction(() => { const w = __holdthat.world; return w && w.pilots[1] && !w.pilots[1].connected; }, null, { polling: 250, timeout: 60000 }).then(() => true, () => false);
  { const seat = await B(mpA, () => { const b = __holdthat, p = b.world.pilots[1]; return { connected: p ? p.connected : null, mode: b.state.mode, time: +b.world.time.toFixed(1), over: !!b.world.result }; });
    check('a player who leaves hands their soldier back to the AI', handed && seat.connected === false && seat.mode === 'play', { leftBy, handed, ...seat }); }
  await mpA.close(); await mpB.close().catch(() => { });

  /* ---------- an installable, self-contained game ---------- */
  const pw = await browser.newPage(); watch(pw); const foreign = [];
  pw.on('request', r => { const u = new URL(r.url()); if (!['localhost', '127.0.0.1'].includes(u.hostname) && u.protocol.startsWith('http')) foreign.push(r.url()); });
  await pw.goto(URL_); await wait(3000);
  const inst = await B(pw, async () => { const m = await (await fetch('/manifest.webmanifest')).json(); const icons = await Promise.all(m.icons.map(i => fetch('/' + i.src).then(r => r.ok)));
    const reg = await navigator.serviceWorker.getRegistration(); return { name: m.name, icons: icons.every(Boolean), sw: !!reg, favicon: !!document.querySelector('link[rel=icon][href$=".svg"]') }; });
  check('manifest, icons and service worker: the game installs as an app', inst.name === 'Hold That' && inst.icons && inst.sw && inst.favicon, inst);
  check('no request leaves this server (fonts and everything else are bundled)', foreign.length === 0, foreign.slice(0, 3));
  await pw.close();

  /* ---------- offline: a first visit installs the game; then it starts and plays with no network ---------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const pg = await ctx.newPage(); const offErrors = [];
    pg.on('pageerror', e => offErrors.push(e.message));
    await pg.goto(URL_); await pg.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    const cached = await B(pg, async () => { await navigator.serviceWorker.ready; for (let i = 0; i < 60; i++) { const k = (await caches.keys()).find(n => n.startsWith('hold-that-')); if (k && (await (await caches.open(k)).keys()).length > 20) return true; await new Promise(r => setTimeout(r, 250)); } return false; });
    await ctx.setOffline(true); await pg.reload();
    const up = await pg.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 }).then(() => true, () => false);
    let played = null;
    if (up) { await B(pg, () => { __holdthat.startBattle('train'); __holdthat.skipIntro(); }); await pg.waitForFunction(() => __holdthat.world.time >= 0.5, null, { polling: 100, timeout: 60000 }).catch(() => { }); played = await B(pg, () => ({ mode: __holdthat.state.mode, time: +__holdthat.world.time.toFixed(2) })); }
    check('offline: after one visit the game loads and plays with the network cut', cached && up && played && played.mode === 'play' && played.time >= 0.5 && offErrors.length === 0, { cached, up, played, offErrors: offErrors.slice(0, 2) });
    await ctx.close();
  }

  /* ---------- Tell us: only where a report has somewhere to go. A server's inbox gets it, the desktop game saves it as a file, and the microphone is opened by Record alone ---------- */
  {
    const told = async way => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }), pg = await ctx.newPage(); let sent = null; watch(pg);
      await pg.route('**/api/info', async r => { const res = await r.fetch(); await r.fulfill({ response: res, json: { ...await res.json(), inbox: way === 'server' } }); });
      await pg.route('**/api/report**', r => { if (r.request().method() === 'POST') sent = r.request().postDataJSON(); return r.fulfill({ status: 201, json: { id: '20261214-aaaa' } }); });
      // a microphone that is a tone, and the desktop app's one door; both say what was asked of them
      await ctx.addInitScript(way => { window.__mics = 0; navigator.mediaDevices.getUserMedia = async () => { window.__mics++; const a = new AudioContext(), o = a.createOscillator(), d = a.createMediaStreamDestination(); o.connect(d); o.start(); return window.__mic = d.stream; };
        if (way === 'file') window.holdthatDesktop = { version: async () => '0', update: async () => null, getUpdate: async () => null, onUpdate: () => { }, saveReport: async t => { window.__saved = t; return 'hold-that-report-x.json'; } }; }, way);
      const known = pg.waitForResponse('**/api/info', { timeout: 5000 }).catch(() => null); await pg.goto(URL_); if (way !== 'file') await known; await pg.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
      await B(pg, () => { __holdthat.startBattle('tdm', { side: 0 }); __holdthat.skipIntro(); }); await pg.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 50, timeout: 30000 });
      // (in the fight itself F5 is the watch: the form is the pause's)
      await B(pg, () => __holdthat.togglePause(true));
      // a key the page leaves alone is the browser's reload: told by whether the page took it, not by reloading
      const taken = await B(pg, () => { const e = new KeyboardEvent('keydown', { code: 'F5', key: 'F5', bubbles: true, cancelable: true }); document.body.dispatchEvent(e); return e.defaultPrevented; }), out = { taken };
      if (taken) {
        await shown(pg, '#tellText'); out.open = await B(pg, () => ({ mode: __holdthat.state.mode, eyes: __holdthat.ownEyes, mics: window.__mics, under: document.getElementById('pause').hidden, wide: [...document.querySelectorAll('#tell .field')].every(f => f.getBoundingClientRect().right <= document.querySelector('#tell .plate').getBoundingClientRect().right) }));
        await pg.keyboard.type('wrm the rope'); await pg.click('#tellRec'); await wait(2000); await pg.keyboard.press('F5'); await wait(300); await pg.keyboard.press('F5'); await pg.keyboard.press('Enter'); // since #115 a voice under TELL.minMs (1.5 s) is never offered, and no one press both stops the recording and sends: F5 stops it (the voice is kept), F5 again goes to Send, and Enter sends
        await pg.waitForFunction(() => document.getElementById('tellNote').textContent.match(/Thank you|Saved/), null, { polling: 50, timeout: 10000 }).catch(() => { });
        const r = sent || JSON.parse(await B(pg, () => window.__saved || 'null')); Object.assign(out, { text: r && r.text, shot: r && r.shot ? r.shot.length : 0, voice: r && r.voice ? r.voice.length : 0, battle: r && r.meta.battle, note: await B(pg, () => document.getElementById('tellNote').textContent), micOff: await B(pg, () => window.__mic.getTracks().every(t => t.readyState === 'ended')) });
        if (way === 'file') await pg.keyboard.press('Escape'); await pg.waitForFunction(() => __holdthat.state.mode === 'pause', null, { polling: 50, timeout: 5000 }).catch(() => { }); out.after = await B(pg, () => [__holdthat.state.mode, document.getElementById('pause').hidden, document.getElementById('pauseTell').hidden]);
        // a microphone allowed only after the report was sent is shut again at once (Send is lit only by words typed, since #115: the input event is what typing gives)
        if (way === 'file') { await B(pg, () => { const was = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = () => new Promise(ok => { window.__allow = async () => ok(await was()); }); document.getElementById('pauseTell').click(); document.getElementById('tellText').value = 'late'; document.getElementById('tellText').dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('tellRec').click(); document.getElementById('tellSend').click(); });
          await pg.waitForFunction(() => /Saved/.test(document.getElementById('tellNote').textContent), null, { polling: 50, timeout: 5000 }).catch(() => { }); await B(pg, () => window.__allow()); await wait(200); out.late = await B(pg, () => [window.__mic.getTracks().every(t => t.readyState === 'ended'), document.getElementById('tellRecRow').classList.contains('live')]); }
      } else { out.button = await B(pg, () => !document.getElementById('pauseTell').hidden); }
      await ctx.close(); return out;
    };
    const off = await told('none'), server = await told('server'), file = await told('file');
    const good = r => r.taken && r.open.mode === 'tell' && r.open.eyes && r.open.under && r.open.wide && r.open.mics === 0 && r.text === 'wrm the rope' && r.shot > 5000 && r.voice > 500 && r.battle === 'tdm' && r.micOff && r.after[0] === 'pause' && !r.after[1] && !r.after[2];
    check('tell us: with nowhere to send it F5 stays the browser\'s and the pause has no button', !off.taken && !off.button, off);
    check('tell us: F5 over the pause opens it, the microphone waits for Record, F5 stops the recording and again goes to Send, and Enter sends the words, the voice, the picture and the battle', good(server) && /Thank you/.test(server.note), server);
    check('tell us: the desktop game saves the same report as a file and says its name', good(file) && /hold-that-report-x\.json/.test(file.note) && file.late[0] && !file.late[1], file);
  }

  /* ---------- the rename: a browser that holds saves under the old name (battleroom.*, to v0.21.0) opens with them under the new keys ---------- */
  {
    const ctx = await browser.newContext({ newPlayer: true, viewport: { width: 1280, height: 720 } });
    // (a browser that has never held a new key: what the suite seeds for its own pages is taken out first)
    await ctx.addInitScript(() => { try { if (localStorage.getItem('battleroom.settings') === null) { localStorage.clear(); localStorage.setItem('battleroom.settings', JSON.stringify({ fov: 97, music: 33 })); localStorage.setItem('battleroom.flown', 'true'); localStorage.setItem('battleroom.unlocked', '3'); localStorage.setItem('battleroom.netName', '"Ada"'); } } catch { } });
    const pg = await ctx.newPage(); await pg.goto(URL_); await pg.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    const kept = await B(pg, () => { const g = k => localStorage.getItem(k); return { fov: __holdthat.SET.fov, music: __holdthat.SET.music, flown: g('hold-that.flown'), unlocked: g('hold-that.unlocked'), name: g('hold-that.netName'), old: g('battleroom.settings') !== null && g('battleroom.unlocked') === '3', play: document.getElementById('chooseMode').textContent }; });
    check('the rename: saves kept under the old name are the game\'s settings and progress under the new keys, and the old keys stay', kept.fov === 97 && kept.music === 33 && kept.flown === 'true' && kept.unlocked === '3' && kept.name === '"Ada"' && kept.old, kept);
    await ctx.close();
  }

  /* ---------- the gamepad, stubbed: tools/e2e-pad.cjs ---------- */
  // SUITES=pad,line (tools/e2e-affected.mjs sets it): only those suites after the desktop checks; SUITES= (empty) the desktop checks alone; unset, every suite
  const want = process.env.SUITES == null ? null : new Set(process.env.SUITES.split(',').filter(Boolean)), on = n => !want || want.has(n);
  if (on('pad')) await require('./e2e-pad.cjs').padChecks({ browser, url: URL_, check, watch });
  if (on('touch')) await require('./e2e-touch.cjs').touchChecks({ browser, url: URL_, check, watch });
  if (on('line')) await require('./e2e-line.cjs').lineChecks({ browser, url: URL_, check, watch });
  if (on('grab')) await require('./e2e-grab.cjs').grabChecks({ browser, url: URL_, check, watch });
  if (on('flow')) await require('./e2e-flow.cjs').flowChecks({ browser, check, watch });
  if (on('watch')) await require('./e2e-watch.cjs').watchChecks({ browser, url: URL_, check, watch });
  if (on('render')) await require('./e2e-render.cjs').renderChecks({ browser, url: URL_, check, watch });
  if (on('dock')) await require('./e2e-dock.cjs').dockChecks({ browser, url: URL_, check, watch });
  if (on('duo')) await require('./e2e-duo.cjs').duoChecks({ browser, url: URL_, check, watch });
  if (on('pair')) await require('./e2e-pair.cjs').pairChecks({ browser, url: URL_, check, watch });
  if (on('pairtalk')) await require('./e2e-pairtalk.cjs').pairTalkChecks({ browser, check, watch });
  if (on('view')) await require('./e2e-view.cjs').viewChecks({ browser, url: URL_, check, watch });

  check('no console errors, page errors or failed requests across all of it', errors.length === 0, errors.slice(0, 5));
  await browser.close();
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
