#!/usr/bin/env node
// The Board's view (src/client/board.js): it opens at a size to read from the chair, the right button moves the cloth from anywhere and opens no menu, Back is a drawn arrow, the name field saves, the new column's button adds a column.
//   node tools/e2e-board-view.cjs <url>     a server of your own with BOARD_DIR set (an empty Board gets a few notes); never the live game
const { chromium } = require('playwright'), { ARGS, flownPlayers, wait } = require('./e2e-lib.cjs');

(async () => {
  const url = process.argv[2];
  if (!url) { console.error('usage: node tools/e2e-board-view.cjs <url>   a server of your own with BOARD_DIR set'); process.exit(2); }
  if (['8790', '5174'].includes(new URL(url).port)) { console.error(`refusing ${url}: ports 8790 and 5174 are the live game`); process.exit(2); }
  // an empty Board has nothing to look at: a few notes of its own (one with notes on it is left as it is)
  const api = new URL('/api/board?a=5', url); if (!(await (await fetch(api)).json()).notes.length) for (const area of ['draft', 'todo', 'doing']) for (const n of [1, 2]) await fetch(api, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op: 'add', text: `A note to look at, ${area} ${n}`, area, by: 'check' }) });
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ARGS }); flownPlayers(browser);
  let failed = 0, total = 0; const errors = [], check = (name, ok, detail) => { total++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  ' + JSON.stringify(detail) : ''}`); };
  const size = process.env.SHOTS_SIZE ? process.env.SHOTS_SIZE.split('x').map(Number) : [1920, 1080], ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, serviceWorkers: 'block' }), b = await ctx.newPage();
  b.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); b.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await b.goto(url); await b.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 120000 });
  const shot = async n => { if (process.env.SHOTS) await b.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
  const view = () => b.evaluate(() => { const m = new DOMMatrix(getComputedStyle(document.querySelector('.bd-cloth')).transform); return { z: Math.round(m.a * 1000) / 1000, x: Math.round(m.e), y: Math.round(m.f) }; });
  const notes = async () => JSON.stringify((await (await fetch(new URL('/api/board?a=5', url))).json()).notes.map(n => [n.id, n.area, n.x, n.y]));
  const open = () => b.evaluate(() => !document.getElementById('boardForm').hidden), shown = () => b.evaluate(() => !document.getElementById('board').hidden);
  await b.click('#boardBtn'); await b.waitForSelector('.bd-note'); await wait(600);
  const v0 = await view(); await shot('view-opening');
  check('the Board opens at 145%, the first column at the left', v0.z === 1.45 && v0.x <= 40 && v0.x >= 0, v0);
  check('the percent shown is the zoom', (await b.textContent('#boardZoom')) === '145%');
  const before = await notes();
  // a right drag over an empty place of the cloth
  await b.evaluate(() => { window.__menus = []; document.addEventListener('contextmenu', e => __menus.push(e.defaultPrevented)); });
  const e0 = { x: 1500, y: 700 }; await b.mouse.move(e0.x, e0.y); await b.mouse.down({ button: 'right' }); await b.mouse.move(e0.x - 120, e0.y - 80, { steps: 6 }); await shot('view-right-drag'); await b.mouse.up({ button: 'right' }); await wait(100);
  const v1 = await view(); check('a right drag over the cloth moves it with it', v1.x === v0.x - 120 && v1.y === v0.y - 80 && v1.z === v0.z, v1);
  // over a note
  const c = await b.evaluate(() => { for (const e of document.querySelectorAll('.bd-note')) { const r = e.getBoundingClientRect(); if (r.left > 60 && r.right < innerWidth - 60 && r.top > 150 && r.bottom < innerHeight - 150) return [r.x + r.width / 2, r.y + r.height / 2]; } }), [cx, cy] = c || [0, 0];
  await b.mouse.move(cx, cy); await b.mouse.down({ button: 'right' }); await b.mouse.move(cx + 90, cy + 60, { steps: 6 }); await b.mouse.up({ button: 'right' }); await wait(300);
  const v2 = await view(); check('a right drag over a note moves the cloth too', v2.x === v1.x + 90 && v2.y === v1.y + 60, v2);
  check('it opens no note, carries none and changes nothing', !(await open()) && (await notes()) === before);
  await b.mouse.click(cx + 90, cy + 60, { button: 'right' }); await wait(200);
  check('no menu of the browser on the Board (every contextmenu was cancelled, at least three)', await b.evaluate(() => __menus.length >= 3 && __menus.every(Boolean)), await b.evaluate(() => __menus));
  check('a right press opens no note', !(await open()));
  const v3 = await view(); await b.mouse.move(1500, 900); await b.mouse.down(); await b.mouse.move(1450, 880, { steps: 4 }); await b.mouse.up(); const v4 = await view();
  check('the left drag on an empty place still moves it', v4.x === v3.x - 50 && v4.y === v3.y - 20, v4);
  await b.click('.bd-zoom button[aria-label]:nth-of-type(3)'); // Fit all (the third button after the new column's)
  const fit = await view(); check('Fit all shows more than the opening view', fit.z < 1.45, fit);
  await b.evaluate(() => [...document.querySelectorAll('.bd-zoom button')].find(x => x.textContent === '1:1').click()); await wait(100);
  check('1:1 is 100%', (await view()).z === 1);
  // the name field
  const name = await b.evaluate(() => { const i = document.getElementById('boardName'); return { label: i.getAttribute('aria-label'), labelText: i.closest('label').textContent.trim(), icon: !!i.closest('label').querySelector('svg') }; });
  check('the name field has an accessible name, a picture and no label text', !!name.label && name.labelText === '' && name.icon, name);
  await b.fill('#boardName', 'Tester'); await b.press('#boardName', 'Tab'); await wait(100);
  check('the name field saves the name', await b.evaluate(() => localStorage.getItem('hold-that.netName') === '"Tester"' || Object.keys(localStorage).some(k => /netName/.test(k) && /Tester/.test(localStorage.getItem(k)))));
  // the new column
  const lanes0 = await (await fetch(new URL('/api/board?a=5', url))).json().then(o => (o.lanes || []).length);
  const nl = await b.evaluate(() => { const g = document.querySelector('.bd-zoom .bd-newlane-go'); return { inZoom: !!g, text: g && g.textContent }; }); check('+ A new column is in the control at the bottom, not on the cloth', nl.inZoom, nl);
  await b.click('.bd-newlane-go'); await b.fill('.bd-newlane .field', 'Ideas ' + Date.now().toString(36).slice(-3)); await shot('view-new-column'); await b.press('.bd-newlane .field', 'Enter'); await wait(800);
  const lanes1 = await (await fetch(new URL('/api/board?a=5', url))).json().then(o => (o.lanes || []).map(l => l.id));
  check('the new column button adds a column', lanes1.length === lanes0 + 1, lanes1);
  for (const id of lanes1.slice(lanes0)) await fetch(new URL('/api/board?a=5', url), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op: 'unlane', id, by: 'Tester' }) }); // (the column this made goes again)
  // Back
  const back = await b.evaluate(() => { const x = document.getElementById('boardBack'); return { label: x.getAttribute('aria-label'), text: x.textContent.trim(), svg: !!x.querySelector('svg') }; });
  check('Back is a drawn arrow with a name', back.label === 'Back' && back.text === '' && back.svg, back);
  await b.click('#boardBack'); await wait(300); check('Back leaves the Board', !(await shown()));
  await b.click('#boardBtn'); await wait(500); await b.keyboard.press('Escape'); await wait(300); check('Escape leaves it too', !(await shown()));
  await b.click('#boardBtn'); await wait(500);
  const v5 = await view(); check('the view the player left is kept (not the opening one) when it is set', v5.z === 1, v5);
  check('board view: no console errors or page errors', errors.length === 0, errors.slice(0, 5));
  await browser.close(); console.log(`\n${total - failed}/${total} passed`); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
