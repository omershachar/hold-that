#!/usr/bin/env node
// The Board's note editor (src/client/board.js): no Keep button, a press outside closes it and keeps what was changed, Escape the same, a drag from inside to outside does not close it,
// the drawn cross puts the note away and the undo arrow brings it back.
//   node tools/e2e-board-editor.cjs <url>     a server of your own with BOARD_DIR set (the Board button shows only then); never the live game
const { chromium } = require('playwright'), { ARGS, flownPlayers, wait } = require('./e2e-lib.cjs');

(async () => {
  const url = process.argv[2];
  if (!url) { console.error('usage: node tools/e2e-board-editor.cjs <url>   a server of your own with BOARD_DIR set'); process.exit(2); }
  if (['8790', '5174'].includes(new URL(url).port)) { console.error(`refusing ${url}: ports 8790 and 5174 are the live game`); process.exit(2); }
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ARGS }); flownPlayers(browser);
  let failed = 0, total = 0; const errors = [], check = (name, ok, detail) => { total++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  ' + JSON.stringify(detail) : ''}`); };
  const size = process.env.SHOTS_SIZE ? process.env.SHOTS_SIZE.split('x').map(Number) : [900, 600], ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, serviceWorkers: 'block' }), b = await ctx.newPage();
  b.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); b.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  let posts = 0; b.on('request', r => { if (r.method() === 'POST' && r.url().endsWith('/api/board')) posts++; });
  await b.goto(url); await b.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 120000 });
  const shot = async n => { if (process.env.SHOTS) await b.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
  const formOpen = () => b.evaluate(() => !document.getElementById('boardForm').hidden), texts = () => b.evaluate(() => [...document.querySelectorAll('.bd-note span')].map(e => e.textContent));
  await b.click('#boardBtn'); await b.fill('#boardName', 'Tester'); await b.press('#boardName', 'Tab');
  await b.click('.bd-area[data-area=todo] .bd-add'); await b.waitForSelector('#boardForm', { state: 'visible' }); await b.fill('#boardText', 'first'); await b.press('#boardText', 'Enter');
  await b.waitForFunction(() => !document.getElementById('boardForm').hidden === false); await b.waitForSelector('.bd-note');
  const open = async () => { await b.click('.bd-note'); await b.waitForSelector('#boardForm', { state: 'visible' }); };
  await open(); await shot('after-editor-existing');
  const form = await b.evaluate(() => ({ keep: [...document.querySelectorAll('#boardForm button')].some(x => /keep/i.test(x.textContent)), submit: !!document.querySelector('#boardForm [type=submit]'), cancel: !!document.getElementById('boardCancel'),
    away: (a => ({ label: a.getAttribute('aria-label'), text: a.textContent.trim(), svg: !!a.querySelector('svg') }))(document.getElementById('boardAway')) }));
  check('editor: no Keep button', !form.keep && !form.submit && !form.cancel, form);
  check('editor: Put away is a drawn cross with a name', form.away.svg && form.away.text === '' && form.away.label === 'Put away', form.away);
  const pair = await b.evaluate(() => { const q = s => { const e = document.querySelector(s), c = getComputedStyle(e), r = e.getBoundingClientRect(); return { font: c.fontFamily, size: c.fontSize, weight: c.fontWeight, h: Math.round(r.height), icon: !!e.querySelector('svg') }; }; return { say: q('#boardSayRec .bd-mic'), answer: q('#boardSayBtn') }; });
  check('editor: Say it and Answer are one pair (font, size, weight, height, each with a picture)', pair.say.font === pair.answer.font && pair.say.size === pair.answer.size && pair.say.weight === pair.answer.weight && pair.say.h === pair.answer.h && pair.say.icon && pair.answer.icon, pair);
  posts = 0; await b.mouse.click(5, 5); await wait(400);
  check('closing with nothing changed sends nothing', !(await formOpen()) && posts === 0, { posts });
  await open(); await b.fill('#boardText', 'second'); await b.mouse.click(5, 5); await b.waitForFunction(() => document.getElementById('boardForm').hidden); await wait(500);
  check('a press outside closes it and keeps the changed text', (await texts()).includes('second'), await texts());
  await open(); await b.fill('#boardText', 'third'); await b.keyboard.press('Escape'); await b.waitForFunction(() => document.getElementById('boardForm').hidden); await wait(500);
  check('Escape closes it and keeps the changed text', (await texts()).includes('third'), await texts());
  await open(); const t = await b.locator('#boardText').boundingBox(); await b.mouse.move(t.x + 20, t.y + 10); await b.mouse.down(); await b.mouse.move(t.x + 60, t.y + 10); await b.mouse.move(5, 5, { steps: 6 }); await b.mouse.up(); await wait(300);
  check('a drag from inside the form to outside does not close it', await formOpen());
  await b.fill('#boardText', 'fourth'); await b.click('#boardAway'); await wait(500);
  check('the cross puts the note away', !(await formOpen()) && !(await texts()).length, await texts());
  const chip = await b.evaluate(() => { const u = document.querySelector('#boardNote .bd-undo'); return u ? { label: u.getAttribute('aria-label'), text: u.textContent.trim(), svg: !!u.querySelector('svg') } : null; }); await shot('after-undo-chip');
  check('one undo arrow (no sentence) shows after it', !!chip && chip.svg && chip.text === '', chip);
  await b.click('#boardNote .bd-undo'); await wait(600);
  check('pressing it brings the note back', (await texts()).length === 1, await texts());
  check('board editor: no console errors or page errors', errors.length === 0, errors.slice(0, 5));
  await browser.close(); console.log(`\n${total - failed}/${total} passed`); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
