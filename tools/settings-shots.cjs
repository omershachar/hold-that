#!/usr/bin/env node
// Settings, tab by tab, at three sizes (desktop, phone upright, phone sideways), from the title and from a forest battle's pause menu, as
// pictures into a folder; and how many words each tab shows (labels and option names, no
// tooltips, no numbers). The URL is required: a server of your own, never the live game.
//   node tools/settings-shots.cjs <url> [out folder, default clips/settings-shots]
const fs = require('fs'), path = require('path');
const { launch } = require('./e2e-lib.cjs');
const url = process.argv[2], OUT = path.resolve(process.argv[3] || 'clips/settings-shots');
if (!url || !/^https?:\/\//.test(url) || new URL(url).port === '8790') { console.error('usage: node tools/settings-shots.cjs <url of a server of your own> [folder]'); process.exit(2); }
const SIZES = { desk: { viewport: { width: 1280, height: 800 } }, port: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, land: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } };
const TABS = ['play', 'look', 'screen', 'sound', 'keys'];
// the words a tab shows: its rows' text with every Feel card open, numbers and units left out; with no tab, the rest of the screen (its heading, the tabs, the buttons)
const count = chrome => { const pane = document.querySelector('#settings .set-pane:not([hidden])'); if (!pane) return 0;
  for (const c of pane.querySelectorAll('.tc-b')) c.hidden = false;
  const seen = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.tip,[hidden],details:not([open]) > :not(summary),output,.meters,.hlegend b,.hscale,.tk-sc,.hfalls,svg,.score');
  const words = []; const walk = n => { for (const c of n.childNodes) { if (c.nodeType === 3) { if (seen(c.parentElement)) words.push(...c.textContent.split(/\s+/).filter(w => /[A-Za-z]/.test(w) && !/^(m|s|m\/s|x)$/.test(w))); } else if (c.nodeType === 1) walk(c); } };
  if (chrome) { pane.hidden = true; walk(document.querySelector('#settings .plate')); pane.hidden = false; } else walk(pane); return words.length; };
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const browser = await launch(), errors = [], words = {};
  for (const [size, ctxOpts] of Object.entries(SIZES)) {
    const ctx = await browser.newContext(ctxOpts), page = await ctx.newPage(); page.on('pageerror', e => errors.push(`${size}: ${e.message}`));
    await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    await page.evaluate(() => { const b = __holdthat; b.QUALITY[0].scale = 0.3; b.applyQuality(0, 'shots'); });
    await page.screenshot({ path: path.join(OUT, `${size}-title.png`), timeout: 120000 });
    for (const tab of TABS) { if (tab === 'keys' && size !== 'desk') continue;
      await page.evaluate(tab => { __holdthat.openSettings('title', tab); }, tab); await page.waitForTimeout(150);
      if (size === 'desk') { words[tab] = await page.evaluate(count, false); if (tab === 'play') words.chrome = await page.evaluate(count, true); }
      await page.screenshot({ path: path.join(OUT, `${size}-${tab}.png`), timeout: 120000 }); }
    // a tooltip, as a hover shows it
    await page.evaluate(() => __holdthat.openSettings('title', 'screen')); await page.hover('#settings .srow:has(#sPreview) label'); await page.waitForTimeout(100); await page.screenshot({ path: path.join(OUT, `${size}-tip.png`), timeout: 120000 });
    await page.evaluate(() => { __holdthat.closeSettings(); document.getElementById('giantsBtn').click(); }); await page.waitForTimeout(150); await page.screenshot({ path: path.join(OUT, `${size}-giants.png`), timeout: 120000 }); // its pointer at Play
    await page.evaluate(() => __holdthat.toTitle());
    // a forest battle, paused: its Settings; F2 is the tuning panel, its sets open
    await page.evaluate(() => { const b = __holdthat; b.startBattle('duel', { side: 0, map: 'forest' }); b.skipIntro(); b.setManual(true); b.step(30); b.togglePause(true); b.openSettings('pause'); });
    await page.waitForTimeout(200); await page.screenshot({ path: path.join(OUT, `${size}-pause-settings.png`), timeout: 120000 });
    await page.evaluate(() => { __holdthat.closeSettings(); __holdthat.togglePause(false); __holdthat.toggleTune(); }); await page.waitForTimeout(200); await page.screenshot({ path: path.join(OUT, `${size}-dock.png`), timeout: 120000 });
    await page.evaluate(() => { const d = document.getElementById('tuneSets'); d.open = true; d.scrollIntoView(); }); await page.waitForTimeout(150); await page.screenshot({ path: path.join(OUT, `${size}-dock-sets.png`), timeout: 120000 });
    await ctx.close();
  }
  await browser.close(); const total = Object.values(words).reduce((a, b) => a + b, 0);
  console.log(JSON.stringify({ words, total, errors }, null, 1)); console.log(`pictures in ${OUT}`); process.exit(errors.length ? 1 : 0);
})();
