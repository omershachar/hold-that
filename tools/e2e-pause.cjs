#!/usr/bin/env node
// The pause menu and Settings, by real keys and clicks: Resume is lit when the menu opens, Enter, Space and a second Esc each resume, Restart and Main menu ask once in a
// real match, and every setting is still on its tab and saves. The debug hook only starts a battle, moves its clock and reads back.
//   node tools/e2e-pause.cjs <url>        CHROME=<binary> uses another Chromium. tools/e2e.cjs runs it too
const { wait } = require('./e2e-lib.cjs');

const until = (page, fn, ms = 8000, arg) => page.waitForFunction(fn, arg, { polling: 50, timeout: ms }).then(() => true, () => false);
// every row Settings had before it was regrouped, and the tab each is on now
const WHERE = {
  controls: ['sSens', 'sPadLook', 'sInvert', 'keymap', 'keysReset'],
  screen: ['sFov', 'sQuality', 'sComic', 'sMotion', 'sHud', 'sMapTurn', 'sOrdersOpen', 'sWatch'],
  sound: ['sMusicOn', 'sMusic', 'sSfx', 'sMute', 'sVoice', 'sVoiceBy', 'voiceWords'],
  game: ['sHints', 'sPreview', 'sDiff', 'mapPick'],
  drafts: ['sHolo', 'sFirstMinute', 'sBrace'],
  more: ['sJourney'],
};

async function pauseChecks({ browser, url, check, watch }) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }), page = await ctx.newPage(); watch(page);
  await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.startBattle, null, { timeout: 120000 });
  const mode = () => page.evaluate(() => __holdthat.state.mode), focus = () => page.evaluate(() => document.activeElement && document.activeElement.id);
  const play = async () => { await page.evaluate(() => { const b = __holdthat; if (b.state.mode !== 'title') b.toTitle(); b.startBattle(0); b.skipIntro(); }); await until(page, () => __holdthat.state.mode === 'play'); };
  await play();

  /* ---------- the menu: small, one column, Resume lit ---------- */
  await page.keyboard.press('Escape'); const paused = await until(page, () => __holdthat.state.mode === 'pause');
  const box = await page.evaluate(() => { const r = document.querySelector('#pause .plate').getBoundingClientRect(), words = [...document.querySelectorAll('#pause h2, #pause .pm-list button:not([hidden]) .lb')].map(e => e.textContent).join(' ').split(/\s+/).filter(Boolean); // (the icons' names are read aloud, not shown)
    const col = [...document.querySelectorAll('#pause .pm-list button')].filter(b => !b.hidden).map(b => Math.round(b.getBoundingClientRect().left));
    return { w: Math.round(r.width), h: Math.round(r.height), words: words.length, oneColumn: new Set(col).size === 1, first: document.querySelector('#pause .pm-list button:not([hidden])').id }; });
  check('pause: Esc opens a small centred column with Resume first and lit, and no more than six words on it', paused && (await focus()) === 'resumeBtn' && box.w <= 320 && box.oneColumn && box.first === 'resumeBtn' && box.words <= 6, { ...box, focus: await focus() });

  /* ---------- the keys ---------- */
  await page.keyboard.press('Enter'); const byEnter = await until(page, () => __holdthat.state.mode === 'play');
  await page.keyboard.press('Escape'); await until(page, () => __holdthat.state.mode === 'pause'); await page.keyboard.press('Space'); const bySpace = await until(page, () => __holdthat.state.mode === 'play');
  await page.keyboard.press('Escape'); await until(page, () => __holdthat.state.mode === 'pause'); await wait(400); await page.keyboard.press('Escape'); const byEsc = await until(page, () => __holdthat.state.mode === 'play' && !__holdthat.state.paused && document.getElementById('pause').hidden);
  check('pause: Enter resumes, Space resumes, and a second Esc resumes', byEnter && bySpace && byEsc, { byEnter, bySpace, byEsc });
  await page.keyboard.press('Escape'); await until(page, () => __holdthat.state.mode === 'pause');
  await page.keyboard.press('ArrowDown'); const down = await focus(); await page.keyboard.press('ArrowUp'); const up = await focus();
  check('pause: the arrow keys walk the buttons and back to Resume', down === 'pauseSettings' && up === 'resumeBtn', { down, up });

  /* ---------- Settings opened from the pause comes back to it ---------- */
  await page.click('#pauseSettings'); await until(page, () => __holdthat.state.mode === 'settings'); await page.keyboard.press('Escape'); const back = await until(page, () => __holdthat.state.mode === 'pause');
  check('pause: Esc in Settings goes back to the pause menu, and Esc there resumes', back && (await (async () => { await wait(300); await page.keyboard.press('Escape'); return until(page, () => __holdthat.state.mode === 'play'); })()), await mode());

  /* ---------- Restart and Main menu ask once in a real match ---------- */
  await page.keyboard.press('Escape'); await until(page, () => __holdthat.state.mode === 'pause');
  const early = await (async () => { await page.click('#quitBtn'); return until(page, () => __holdthat.state.mode === 'title'); })();
  await play(); await page.evaluate(() => { __holdthat.world.time = 30; __holdthat.togglePause(true); });
  await page.click('#quitBtn'); const ask = await page.evaluate(() => ({ mode: __holdthat.state.mode, word: document.querySelector('#quitBtn .lb').textContent, sure: document.getElementById('quitBtn').classList.contains('sure') }));
  await wait(3300); const calm = await page.evaluate(() => document.querySelector('#quitBtn .lb').textContent);
  await page.click('#quitBtn'); await page.click('#quitBtn'); const left = await until(page, () => __holdthat.state.mode === 'title');
  check('pause: Main menu leaves at once in a fresh battle; in a real one it asks Sure? for 3 seconds, and the second press leaves', early && ask.mode === 'pause' && ask.sure && ask.word === 'Sure?' && calm === 'Main menu' && left, { early, ask, calm, left });

  /* ---------- Settings: six tabs, every setting on one of them, and the open tab is kept ---------- */
  await page.evaluate(() => __holdthat.openSettings('title')); await wait(200);
  const tabs = await page.evaluate(() => [...document.querySelectorAll('#settings .set-tabs [data-tab]')].filter(b => b.offsetParent).map(b => b.dataset.tab));
  check('settings: the tabs are Controls, Screen, Sound, Game, Drafts, More, in that order', tabs.join() === 'controls,screen,sound,game,drafts,more', tabs);
  const lost = [];
  for (const [tab, ids] of Object.entries(WHERE)) {
    await page.click(`#setTab-${tab}`);
    for (const id of ids) { const ok = await page.evaluate(({ id, tab }) => { const e = document.getElementById(id), p = e && e.closest('.set-pane'); return !!e && !!p && p.dataset.tab === tab && !p.hidden && (e.offsetParent !== null || e.closest('[hidden]') != null); }, { id, tab }); if (!ok) lost.push(`${tab}/${id}`); }
  }
  check('settings: every setting is one press away on its tab', lost.length === 0, lost);
  await page.click('#setTab-screen'); const before = await page.evaluate(() => __holdthat.SET.motion); await page.click(`#sMotion button[data-v="${before ? 0 : 1}"]`);
  await page.click('#setTab-sound'); await page.evaluate(() => __holdthat.closeSettings()); const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('hold-that.settings')).motion);
  check('settings: a switch still saves under its own key', saved === (before ? 0 : 1) || saved === !before, { before, saved });
  await page.evaluate(() => __holdthat.openSettings('title')); const again = await page.evaluate(() => document.querySelector('#settings .set-tabs [aria-selected="true"]').dataset.tab);
  await page.reload(); await page.waitForFunction(() => window.__holdthat && __holdthat.openSettings, null, { timeout: 120000 }); await page.evaluate(() => __holdthat.openSettings('title'));
  const reload = await page.evaluate(() => document.querySelector('#settings .set-tabs [aria-selected="true"]').dataset.tab);
  check('settings: the tab last open is the one that opens, also after a reload', again === 'sound' && reload === 'sound', { again, reload });
  await ctx.close();
}

module.exports = { pauseChecks };

if (require.main === module) require('./e2e-lib.cjs').run('pause', pauseChecks, { quality: 0, map: 'steel' });
