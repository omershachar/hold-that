#!/usr/bin/env node
// The Board's view (src/client/board.js): it opens at a size to read from the chair, the right button moves the cloth from anywhere and opens no menu, Back is a drawn arrow, the name field saves, the new column's button adds a column.
// And moving a note: it lands in the slot shown and leaves the others in their order, a press, a scroll, Esc and a drop outside move nothing, Undo takes back only one's own move, and it all works with a finger and with the keyboard.
//   node tools/e2e-board-view.cjs <url>     a server of your own with BOARD_DIR set (an empty Board gets a few notes); never the live game
const { chromium } = require('playwright'), { ARGS, flownPlayers, wait } = require('./e2e-lib.cjs');

async function moving(browser, b, url, check, errors, shot) {
  const { inOrder } = await import('../src/net/board.js'), api = new URL('/api/board?a=5', url), all = async () => (await (await fetch(api)).json()).notes;
  const post = async o => (await fetch(api, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ by: 'check', ...o }) })).json(), order = async a => inOrder(await all(), a).map(n => n.id), every = async () => JSON.stringify((await all()).map(n => [n.id, n.area, n.x, n.y, n.r]));
  const text = 'move ' + Date.now().toString(36); for (let i = 0; i < 4; i++) await post({ op: 'add', text: text + ' ' + i, area: 'doing' });
  let posts = 0; const count = p => p.on('request', r => { if (r.method() === 'POST' && r.url().includes('/api/board')) posts++; }); count(b);
  const mid = (p, id) => p.evaluate(i => { const r = document.querySelector('.bd-note[data-id="' + i + '"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height }; }, id);
  const slot = p => p.evaluate(() => { const s = document.querySelector('#board .bd-slot'); if (!s) return null; const kids = [...s.parentNode.children].filter(e => !e.hidden && !e.classList.contains('held') && !e.classList.contains('bd-older')); return { a: s.closest('.bd-area').dataset.area, i: kids.indexOf(s) }; });
  const isOpen = p => p.evaluate(() => !document.getElementById('boardForm').hidden), fitAll = p => p.evaluate(() => [...document.querySelectorAll('.bd-zoom button')].find(x => x.textContent === 'Fit all').click()), undo = p => p.evaluate(() => { const u = document.querySelector('#boardNote .bd-undo.named'); return u && u.textContent; });
  await b.waitForFunction(t => [...document.querySelectorAll('.bd-note span')].filter(e => e.textContent.startsWith(t)).length === 4, text, { timeout: 15000 }); await fitAll(b); await wait(200);
  let was = await every(), ids = await order('doing'), id = ids.at(-1), p = await mid(b, id);
  await b.mouse.move(p.x, p.y); await b.mouse.down(); await b.mouse.move(p.x + 14, p.y + 14, { steps: 4 }); await b.mouse.up(); await wait(300);
  check('moving: a press that slips 20 px opens the note and moves nothing', await isOpen(b) && await every() === was && posts === 0); await b.keyboard.press('Escape'); await wait(200);
  // from the last slot to the first of the same column
  const first = await mid(b, ids[0]); await b.mouse.move(p.x, p.y); await b.mouse.down(); await b.mouse.move(first.x, first.y, { steps: 12 }); const seen = await slot(b); await shot('move-in-the-air'); await b.mouse.up(); await wait(500);
  let now = await order('doing'); check('moving: the empty slot shows where it lands, and it lands there; the others keep their order', seen && seen.a === 'doing' && seen.i === 0 && now[0] === id && now.slice(1).join() === ids.slice(0, -1).join(), { seen });
  check('moving: no note opens after a carry, and an Undo is offered', !(await isOpen(b)) && await undo(b) === 'Undo'); await shot('move-undo');
  await b.click('#boardNote .bd-undo'); await wait(500); check('moving: Undo puts it back where it was', (await order('doing')).join() === ids.join());
  // Esc, and a drop outside every column
  was = await every(); posts = 0; p = await mid(b, id); await b.mouse.move(p.x, p.y); await b.mouse.down(); await b.mouse.move(first.x, first.y, { steps: 8 }); await b.keyboard.press('Escape'); const gone = await slot(b); await b.mouse.move(first.x + 90, first.y + 90, { steps: 3 }); await b.mouse.up(); await wait(300);
  check('moving: Esc puts it back, leaves the Board open and opens no note', !gone && await every() === was && posts === 0 && !(await isOpen(b)) && await b.evaluate(() => !document.getElementById('board').hidden && !document.querySelector('.bd-lift,.bd-slot,.held')));
  await b.mouse.move(p.x, p.y); await b.mouse.down(); await b.mouse.move(p.x, 20, { steps: 8 }); const home = await slot(b); await b.mouse.up(); await wait(300); check('moving: over no column the slot is where it came from, and let go there nothing moves', home && home.a === 'doing' && home.i === ids.length - 1 && await every() === was && posts === 0, home);
  // to another column, and somebody else changes it before the Undo
  const todo = await order('todo'), box = await b.evaluate(() => { const r = document.querySelector('.bd-area[data-area=todo] .bd-pane').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 4 }; });
  p = await mid(b, id); await b.mouse.move(p.x, p.y); await b.mouse.down(); await b.mouse.move(box.x, box.y, { steps: 10 }); await b.mouse.up(); await wait(400); now = await order('todo'); check('moving: to the first slot of another column, both columns else as they were', now[0] === id && now.slice(1).join() === todo.join() && (await order('doing')).join() === ids.slice(0, -1).join());
  await post({ op: 'move', id, area: 'draft' }); was = await every(); await b.click('#boardNote .bd-undo'); await wait(500); const said = await b.textContent('#boardNote'); check('moving: Undo does not take back what somebody else did since, and says so', await every() === was && said === 'Somebody changed it since.', said);
  { const i = errors.findIndex(e => /409 \(Conflict\)/.test(e)); if (i >= 0) errors.splice(i, 1); } // (the browser writes that refusal, the one asked for here, in its console)
  // the keyboard alone: open it, choose the column, close
  await b.focus('.bd-note[data-id="' + id + '"]'); await b.keyboard.press('Enter'); await b.waitForSelector('#boardForm', { state: 'visible' }); await shot('move-to'); for (let i = 0; i < 20 && !(await b.evaluate(() => document.activeElement.textContent === 'Done' && !!document.activeElement.closest('#boardWhere'))); i++) await b.keyboard.press('Tab');
  await b.keyboard.press('Enter'); await b.keyboard.press('Escape'); await wait(600); check('moving: with the keyboard, from the opened note, to the top of Done, with an Undo', (await order('done'))[0] === id && await undo(b) === 'Undo' && !(await isOpen(b)));
  // Done folds behind its number, and deletes nothing
  for (let i = 0; i < 7; i++) await post({ op: 'add', text: text + ' done ' + i, area: 'done' }); const dn = (await order('done')).length; await b.waitForFunction(n => +document.querySelector('.bd-area[data-area=done] h3 i').textContent === n, dn, { timeout: 15000 });
  const fold = () => b.evaluate(() => ({ shown: [...document.querySelectorAll('.bd-area[data-area=done] .bd-note')].filter(e => e.offsetParent).length, says: document.querySelector('.bd-older').textContent })), f0 = await fold(); await fitAll(b); await wait(200); await b.click('.bd-older'); const f1 = await fold(); await fitAll(b); await wait(200); await b.click('.bd-older');
  check('Done shows its six newest and the rest behind their number', f0.shown === 6 && f0.says === (dn - 6) + ' older' && f1.shown === dn, { f0, f1 });

  // fingers, real ones to the browser: upright the page scrolls, sideways the cloth moves
  for (const [name, w, h] of [['upright', 390, 844], ['sideways', 844, 390]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, serviceWorkers: 'block' }), t = await c.newPage(); t.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); count(t);
    await t.goto(url); await t.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 120000 }); await t.evaluate(() => document.getElementById('boardBtn').click()); await t.waitForSelector('.bd-note'); await wait(600);
    const cdp = await c.newCDPSession(t), finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }), at = () => t.evaluate(() => document.getElementById('board').scrollTop + ' ' + document.querySelector('.bd-cloth').style.transform);
    const col = 'doing'; let list = await order(col); const see = async i => { await t.evaluate(() => document.activeElement.blur()); await t.evaluate(i => document.querySelector('.bd-note[data-id="' + i + '"]').focus(), i); if (w < 700) await t.evaluate(i => document.querySelector('.bd-note[data-id="' + i + '"]').scrollIntoView({ block: 'center' }), i); await wait(200); return mid(t, i); };
    was = await every(); posts = 0; let q = await see(list[1]);
    await finger('touchStart', q.x, q.y); await wait(60); await finger('touchEnd'); await wait(400); check('a finger, ' + name + ': a tap opens the note and moves nothing', await isOpen(t) && await every() === was); await t.keyboard.press('Escape'); await wait(300);
    q = await see(list[1]); const v0 = await at(); await finger('touchStart', q.x, q.y); for (let i = 1; i <= 10; i++) { await finger('touchMove', q.x, q.y - i * 14); await wait(16); } const air = await slot(t); await wait(500); const held = await slot(t); await finger('touchEnd'); await wait(400);
    check('a finger, ' + name + ': a scroll that begins on a note scrolls, picks nothing up and moves nothing', await at() !== v0 && !air && !held && !(await isOpen(t)) && await every() === was && posts === 0, { v0, v1: await at() });
    if (w > 700) { await fitAll(t); await wait(200); } q = await see(list[1]); await finger('touchStart', q.x, q.y); await wait(550); const up = await slot(t); for (let i = 1; i <= 10; i++) { await finger('touchMove', q.x, q.y - i * q.h * 1.1 / 10); await wait(16); } await wait(100); await shot2(t, 'move-finger-' + name); const over = await slot(t); await finger('touchEnd'); await wait(500); now = await order(col);
    check('a finger, ' + name + ': held still, the note is picked up and lands in the slot shown; the others keep their order', up && up.i === 1 && over && over.a === col && over.i === 0 && now.join() === [list[1], list[0], ...list.slice(2)].join(), { up, over });
    const u = await t.evaluate(() => { const r = document.querySelector('#boardNote .bd-undo').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }); await t.tap('#boardNote .bd-undo'); await wait(500); check('a finger, ' + name + ': the Undo is in sight and works', u && (await order(col)).join() === list.join()); await c.close();
  }
}
const shot2 = async (p, n) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };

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
  await moving(browser, b, url, check, errors, shot);
  check('board view: no console errors or page errors', errors.length === 0, errors.slice(0, 5));
  await browser.close(); console.log(`\n${total - failed}/${total} passed`); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
