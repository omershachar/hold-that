#!/usr/bin/env node
// The Download screen by real clicks: the title's button opens it, the big button follows the browser's own system, a past version opens, every link is a real file name of its release,
// Back and Escape leave, and nothing of it shows inside the desktop app.   node tools/e2e-downloads.cjs <url>   (CHROME=<binary> uses another Chromium)
const { wait, frames } = require('./e2e-lib.cjs');
const ready = page => page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
const AGENTS = {
  win: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  linux: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
};
const WANT = { win: /-win-x64\.exe$/, mac: /-mac-arm64\.dmg$/, linux: /-linux-x86_64\.AppImage$/ };
async function downloadsChecks({ browser, url, check, watch, shots }) {
  for (const [sys, ua] of Object.entries(AGENTS)) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, userAgent: ua }), page = await ctx.newPage(); watch(page); page.on('response', r => { if (r.status() === 404) console.log('404', r.url()); });
    await page.goto(url); await ready(page); await wait(300);
    const shownOnTitle = await page.evaluate(() => !document.getElementById('dlBtn').hidden && !!document.querySelector('#title .title-by'));
    if (shots) await page.screenshot({ path: `${shots}/title-${sys}.png` });
    await page.click('#dlBtn'); await wait(200);
    const r = await page.evaluate(() => ({ mode: __holdthat.state.mode, big: document.querySelector('.dl-get').href, sel: document.querySelector('.dl-tab[aria-selected=true]').dataset.sys, steps: document.querySelectorAll('.dl-step').length, open: [...document.querySelectorAll('.dl-body')].filter(b => !b.hidden).length, rows: document.querySelectorAll('.dl-row').length, text: document.getElementById('downloads').innerText }));
    check(`downloads (${sys}): the title has the button and the credit, the button opens the screen, the big button is for this system, one version is open, the guide has steps`, shownOnTitle && r.mode === 'downloads' && r.sel === sys && WANT[sys].test(r.big) && r.open === 1 && r.steps >= 3 && r.rows > 20, r);
    if (shots) { await page.screenshot({ path: `${shots}/dl-${sys}.png` }); if (sys === 'linux') { await page.click('.dl-pkg:nth-child(2)'); await page.screenshot({ path: `${shots}/dl-linux-deb.png` }); } const words = await page.evaluate(() => document.getElementById('downloads').innerText.split(/\s+/).filter(Boolean).length); console.log('WORDS', sys, words); }
    if (sys === 'win') {
      await page.locator('.dl-row').nth(3).locator('.dl-open').click(); await wait(100);
      const two = await page.evaluate(() => [...document.querySelectorAll('.dl-body')].filter(b => !b.hidden).length);
      check('downloads: a past version opens its own what-changed and the newest stays open', two === 2, two);
      if (shots) { await page.locator('.dl-row').nth(3).scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/dl-past.png` }); }
      const links = await page.evaluate(() => [...document.querySelectorAll('#downloads a')].map(a => a.href));
      await page.evaluate(() => { window.__links = null; });
      require('fs').writeFileSync(process.env.DL_LINKS || '/dev/null', JSON.stringify(links));
      const bad = links.filter(h => !/^https:\/\/github\.com\/omershachar\/hold-that\/(releases\/download\/v\d+\.\d+\.\d+\/HoldThat-\d+\.\d+\.\d+-(win-x64\.exe|mac-arm64\.dmg|linux-x86_64\.AppImage|linux-amd64\.deb)|releases\/tag\/v\d+\.\d+\.\d+)$/.test(h));
      check('downloads: every link on the screen is a file of the release workflow or a release page', links.length > 100 && !bad.length, bad.slice(0, 3));
      await page.click('#dlClose'); await wait(100);
      const back = await page.evaluate(() => __holdthat.state.mode);
      await page.click('#dlBtn'); await wait(100); await page.keyboard.press('Escape'); await wait(100);
      const esc = await page.evaluate(() => __holdthat.state.mode);
      check('downloads: Back and Escape both leave to the title', back === 'title' && esc === 'title', { back, esc });
    }
    await ctx.close();
  }
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1' }), page = await ctx.newPage(); watch(page);
  await page.goto(url); await ready(page); await wait(300);
  if (shots) await page.screenshot({ path: `${shots}/title-phone.png` });
  await page.click('#dlBtn'); await wait(200);
  const ph = await page.evaluate(() => ({ phone: !!document.querySelector('.dl-phone'), mode: __holdthat.state.mode }));
  if (shots) await page.screenshot({ path: `${shots}/dl-phone.png` });
  check('downloads: on a phone the screen opens and says the app is for computers', ph.phone && ph.mode === 'downloads', ph);
  await ctx.close();
  const dctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); await dctx.addInitScript(() => { window.holdthatDesktop = { onUpdate() {}, update: () => new Promise(() => {}) }; });
  const dp = await dctx.newPage(); watch(dp); await dp.goto(url); await ready(dp); await wait(300);
  check('downloads: inside the desktop app there is no Download button', await dp.evaluate(() => document.getElementById('dlBtn').hidden));
  await dctx.close();
}
module.exports = { downloadsChecks };
if (require.main === module) require('./e2e-lib.cjs').run('downloads', ctx => downloadsChecks({ ...ctx, shots: process.env.SHOTS }), { quality: 0 });
