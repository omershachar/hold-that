#!/usr/bin/env node
// The sandbox by real input: the title's button, the keys drawn on the screen, a shot at a dummy, a mine laid and set off, a setup switched in the panel, the hologram turned on, and leaving. Real keys and a real mouse; the
// debug hook only reads back, holds the clock (setManual) and steps it, and places the player where a mine can be laid. A phone has no keys on the screen.
//   node tools/e2e-sandbox.cjs <url>       CHROME=<binary> uses another Chromium. tools/e2e.cjs runs it too
const { frames } = require('./e2e-lib.cjs');

const until = (page, fn, ms = 20000, arg) => page.waitForFunction(fn, arg, { polling: 100, timeout: ms }).then(() => true, () => false);
const shown = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); return !!e && !e.hidden && getComputedStyle(e).display !== 'none'; }, sel);

async function sandboxChecks({ browser, url, check, watch }) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' }), page = await ctx.newPage(); watch(page);
  await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 240000 });
  const before = await page.evaluate(() => ({ keys: localStorage.getItem('hold-that.keys'), settings: localStorage.getItem('hold-that.settings'), lay: null }));

  /* ---------- in from the title: one player, two dummies, the Steel Cube made small, no score ---------- */
  check('the title has a Sandbox button', await shown(page, '#sandboxBtn'));
  await page.click('#sandboxBtn'); const inside = await until(page, () => __holdthat.state.mode === 'play' && __holdthat.sandbox.scene === 'sandbox');
  const w = await page.evaluate(() => { const b = __holdthat, w = b.world, me = b.player; return { map: w.map, soldiers: w.soldiers.length, pilots: w.pilots.length, foes: w.soldiers.filter(s => s.army.side !== me.army.side).length, kit: me.kit || null, grenades: me.grenades, mines: me.mines, ammo: w.ammo ?? null, limits: !!w.def.endless || w.def.scoreTo === Infinity, size: w.stars.length }; });
  check('the button starts the sandbox: a room of its own, one pilot, two dummies', inside && w.map === 'cube' && w.pilots === 1 && w.foes === 2 && w.soldiers === 3, w);
  check('nothing ends it and the bag never runs dry (no limit, endless magazines)', w.limits && w.ammo === null && w.grenades > 0 && w.mines > 0, w);
  check('the room is small and clean: six handholds and nothing else', w.size === 6, w.size);
  check('the score, the clock and the gate rule are not on the screen', !(await shown(page, '#gatehud')) && !(await shown(page, '#objective')));
  check('the keys are drawn on the screen and take no input', await shown(page, '#sbxKeys') && await page.evaluate(() => getComputedStyle(document.getElementById('sbxKeys')).pointerEvents === 'none'));

  /* ---------- the keys on the screen are the game's real bindings, and light while held ---------- */
  const label = (code) => page.evaluate(c => document.querySelector(`#sbxKeys .sbx-key[data-c="${c}"] b`).textContent, code);
  const lit = (code) => page.evaluate(c => document.querySelector(`#sbxKeys .sbx-key[data-c="${c}"]`).classList.contains('on'), code);
  check('a key is labelled with its action: W is Fwd, Space is Push, F is Use', await label('KeyW') === 'Fwd' && await label('Space') === 'Push' && await label('KeyF') === 'Use', [await label('KeyW'), await label('Space'), await label('KeyF')]);
  await page.keyboard.down('KeyW'); const wOn = await until(page, () => document.querySelector('#sbxKeys .sbx-key[data-c="KeyW"]').classList.contains('on'), 5000);
  const readout = await page.evaluate(() => document.querySelector('#sbxKeys .sbx-line').textContent); await page.keyboard.up('KeyW');
  check('a held key lights, and the line says the last action', wOn && /Fwd/.test(readout) && !(await lit('KeyW')), readout);
  await page.mouse.move(640, 400); await page.mouse.down({ button: 'left' }); const lmb = await page.evaluate(() => document.querySelector('#sbxKeys .sbx-btn.l').classList.contains('on')); await page.mouse.up({ button: 'left' });
  check('the mouse button lights while pressed', lmb && !(await page.evaluate(() => document.querySelector('#sbxKeys .sbx-btn.l').classList.contains('on'))));

  /* ---------- move, and fire at a dummy that stands again ---------- */
  await page.evaluate(() => __holdthat.setManual(true));
  const v0 = await page.evaluate(() => __holdthat.player.vel.length()); await page.keyboard.down('KeyD'); await page.evaluate(() => __holdthat.step(40)); await page.keyboard.up('KeyD');
  const v1 = await page.evaluate(() => __holdthat.player.vel.length());
  check('a move key trims your drift', v1 > v0 + 0.05, { v0, v1 });
  const dummy = await page.evaluate(() => { const b = __holdthat, me = b.player, d = b.world.soldiers.find(s => s.army.side !== me.army.side); return d.id; });
  // stood in front of the dummy, looking at it, firing with the real mouse button until a part of it is frozen
  const aimed = await page.evaluate(id => { const b = __holdthat, w = b.world, d = w.soldiers[id]; b.player.pos.set(d.pos.x, d.pos.y, d.pos.z + 5); b.player.vel.set(0, 0, 0); b.P.bodyQ.identity(); b.P.pitch = 0; return true; }, dummy).catch(() => false);
  let hit = false; for (let i = 0; i < 40 && !hit; i++) { await page.mouse.down({ button: 'left' }); await page.evaluate(() => __holdthat.step(2)); await page.mouse.up({ button: 'left' }); await page.evaluate(() => __holdthat.step(14)); hit = await page.evaluate(id => { const s = __holdthat.world.soldiers[id]; return !!s.full || Object.values(s.fr).some(Boolean); }, dummy); }
  check('a shot freezes a part of the dummy', aimed && hit, { aimed, hit });
  await page.evaluate(() => __holdthat.step(240));
  const back = await page.evaluate(id => { const s = __holdthat.world.soldiers[id]; return !s.full && !Object.values(s.fr).some(Boolean) && s.pos.distanceTo(__holdthat.world.soldiers[id].home || s.pos) < 5; }, dummy);
  check('the dummy stands again by itself', back);

  /* ---------- a mine laid on the floor and set off ---------- */
  const mines = await page.evaluate(() => { const b = __holdthat, s = b.player; s.pos.set(0, -12.9, 0); s.vel.set(0, 0, 0); b.step(3); return { contact: !!s.contact, have: s.mines }; });
  const layKey = await page.evaluate(() => __holdthat.sandbox.keys.lay), detKey = await page.evaluate(() => __holdthat.sandbox.keys.detonate);
  await page.keyboard.press(layKey); await page.evaluate(() => __holdthat.step(3)); const laid = await page.evaluate(() => __holdthat.world.mines.length);
  await page.evaluate(() => __holdthat.step(90)); await page.keyboard.press(detKey); await page.evaluate(() => __holdthat.step(10)); const gone = await page.evaluate(() => __holdthat.world.mines.length);
  check('a mine is laid and set off', mines.contact && laid === 1 && gone === 0, { mines, laid, gone, layKey, detKey });
  await page.evaluate(() => __holdthat.setManual(false));

  /* ---------- the panel: a setup switched and the overlay follows, then back ---------- */
  await page.keyboard.press('F4'); const open = await until(page, () => !document.getElementById('sbxPanel').hidden, 5000);
  const chip = name => page.locator('#sbxPanel .sbx-chip', { hasText: name }).first();
  check('F4 opens the panel and the room waits', open && await page.evaluate(() => __holdthat.state.mode === 'play' && !__holdthat.state.paused));
  await chip('Standard').click(); const std = await until(page, () => document.querySelector('#sbxKeys .sbx-key[data-c="KeyX"] b').textContent === 'Mine', 5000);
  check('Standard puts the mine on X and the overlay shows it', std && await page.evaluate(() => __holdthat.sandbox.keys.lay === 'KeyX' && __holdthat.sandbox.setup === 'standard'), await label('KeyX'));
  check('what needs new behaviour is listed as such', await page.evaluate(() => document.querySelectorAll('#sbxPanel .needs li').length >= 8));
  await chip('Yours so far').click(); await chip('Today').click();
  check('Today puts the saved keys back', await until(page, () => __holdthat.sandbox.keys.lay === 'KeyU' && document.querySelector('#sbxKeys .sbx-key[data-c="KeyU"] b').textContent === 'Mine', 5000));
  await chip('Standard').click();

  /* ---------- the hologram, on and off ---------- */
  await chip(/^On$/).click(); const holoOn = await page.evaluate(() => __holdthat.SET.holo === 1);
  await page.locator('#sbxPanel .sbx-chip', { hasText: /^Off$/ }).last().click(); const holoOff = await page.evaluate(() => !__holdthat.SET.holo);
  await chip(/^On$/).click();
  check('the hologram switches on and off from the panel', holoOn && holoOff);
  await page.keyboard.press('Insert'); const moved = await page.evaluate(() => document.getElementById('sbxKeys').dataset.corner);
  check('Insert moves the keys to the next corner', moved === 'bl', moved);

  /* ---------- out: everything of yours is as it was ---------- */
  await page.locator('#sbxPanel .sbx-chip', { hasText: 'Leave the sandbox' }).click(); const title = await until(page, () => __holdthat.state.mode === 'title', 20000);
  const after = await page.evaluate(() => ({ keys: localStorage.getItem('hold-that.keys'), settings: JSON.parse(localStorage.getItem('hold-that.settings') || '{}'), lay: __holdthat.sandbox.keys.lay, holo: __holdthat.SET.holo, body: document.body.classList.contains('sbx'), overlay: !document.getElementById('sbxKeys').hidden }));
  check('leaving goes to the title and takes the keys off the screen', title && !after.body && !after.overlay, after);
  check('your own keys and hologram switch are as you left them, never saved', after.keys === before.keys && after.lay === 'KeyU' && !after.holo && !after.settings.holo, { before: before.keys, after: after.keys });
  await ctx.close();

  /* ---------- a phone has no keys on the screen: its touch controls stay ---------- */
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' }), mp = await phone.newPage(); watch(mp);
  await mp.goto(url); await mp.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 240000 });
  await mp.locator('#sandboxBtn').tap(); await until(mp, () => __holdthat.sandbox.scene === 'sandbox' && __holdthat.state.mode === 'play'); await frames(mp, 3);
  check('on a phone the keys are not drawn and the touch controls are there', !(await shown(mp, '#sbxKeys')) && await shown(mp, '#touch'));
  await phone.close();
}

module.exports = { sandboxChecks };

if (require.main === module) require('./e2e-lib.cjs').run('sandbox', sandboxChecks);
