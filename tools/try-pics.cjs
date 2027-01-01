#!/usr/bin/env node
// The small pictures on the test room's list, beside/testroom/pics/<id>.webp, taken from the moments themselves: node tools/try-pics.cjs <url of a test room> [--only new-sword,talk] [--missing] [--jobs 2] [--seconds 2.5]
// Look at them after (a moment may be caught facing a wall: take it again with other --seconds). Needs ImageMagick's convert.
const path = require('node:path'), fs = require('node:fs'), { execFileSync } = require('node:child_process'), { launch, flownPlayers, wait } = require('./e2e-lib.cjs');
const url = new URL('?case=list', process.argv[2]).href, arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, only = arg('--only', '').split(',').filter(Boolean), OUT = path.join(__dirname, '../beside/testroom/pics');
const save = (id, png) => execFileSync('convert', ['png:-', '-resize', '320x180^', '-gravity', 'center', '-extent', '320x180', '-quality', '72', path.join(OUT, id + '.webp')], { input: png });
(async () => {
  const { CASES, NEW } = await import('../beside/testroom/cases.js'), fits = c => only.length ? only.includes(c.id) : !process.argv.includes('--missing') || !fs.existsSync(path.join(OUT, c.id + '.webp')); fs.mkdirSync(OUT, { recursive: true });
  const todo = [...CASES, ...NEW].filter(fits), browser = await launch(); flownPlayers(browser); let bad = 0;
  await Promise.all(Array.from({ length: +arg('--jobs', 2) }, async () => {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } }); page.setDefaultTimeout(30000); await page.goto(url); await page.waitForSelector('#tryList:not([hidden]) button[data-case]');
    for (let c; (c = todo.shift());) try {
      await page.evaluate(() => __try.openList()); await page.evaluate(id => document.querySelector(`#tryList [data-case="${id}"], #tryList [data-new="${id}"]`).click(), c.id);
      if (c.opens && c.opens !== 'talk') { await wait(2500); save(c.id, await page.screenshot()); await page.goto(url); await page.waitForSelector('#tryList:not([hidden]) button[data-case]'); }
      else { await page.waitForFunction(() => __holdthat.state.mode === 'play' && __holdthat.sandbox.on && __try.S.ready); await page.mouse.click(480, 270); await wait(+arg('--seconds', 2.5) * 1000);
        const hide = await page.addStyleTag({ content: 'body *{visibility:hidden!important}#c{visibility:visible!important}' }); save(c.id, await page.screenshot()); await hide.evaluate(n => n.remove()); }
      console.log('ok  ', c.id);
    } catch (e) { bad++; console.log('FAIL', c.id, String(e).slice(0, 160)); await page.goto(url).catch(() => { }); }
  })); await browser.close(); process.exitCode = bad ? 1 : 0;
})();
