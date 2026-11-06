#!/usr/bin/env node
// The view on odd screens, end to end: real viewport changes mid-battle on an emulated phone and on a desktop, real touches on Push; the debug hook only starts battles, steps the sim and reads back. No real phone has run this.
//   node tools/e2e-view.cjs [url]        CHROME=<binary> uses another Chromium. tools/e2e.cjs runs it too
const { chromium } = require('playwright');

const wait = ms => new Promise(r => setTimeout(r, ms));
const frames = (page, n = 3) => page.evaluate(n => new Promise(r => { const f = () => (--n <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const tanHalf = deg => Math.tan(deg * Math.PI / 360), fromTan = t => Math.atan(t) * 360 / Math.PI, near = (a, b, d = 0.02) => Math.abs(a - b) < d;
const UPRIGHT = { width: 390, height: 844 }, SIDEWAYS = { width: 844, height: 390 }, UPRIGHT_FOV = fromTan(tanHalf(70) * 844 / 390), SIDEWAYS_FOV = fromTan(tanHalf(80) * (16 / 9) * 390 / 844);

async function viewChecks({ browser, url, check, watch }) {
  const read = page => page.evaluate(() => { const b = __battleroom, h = document.getElementById('turnhint'), m = document.getElementById('gatemark'), t = /translate\((-?\d+)px, ?(-?\d+)px\)/.exec(m.style.transform);
    return { fov: b.camera.fov, aspect: b.camera.aspect, kick: b.FX.fovKick, hint: !h.hidden, opacity: h.style.opacity, mode: b.state.mode, W: innerWidth, H: innerHeight, mark: m.hidden || !t ? null : { x: +t[1], y: +t[2], edge: m.classList.contains('edge') } }; });
  // a battle opens on a fov kick: the fitted value is what it decays to
  const settled = async page => { for (let i = 0; i < 80 && (await read(page)).kick > 0; i++) await wait(250); await frames(page); return read(page); };
  const rotate = async (page, vp) => { await page.setViewportSize(vp); await frames(page); return read(page); };
  const open = async vp => { const ctx = await browser.newContext({ viewport: vp, ...(vp.touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : {}) }); const page = await ctx.newPage(); watch(page); await page.goto(url); await page.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 90000 }); await frames(page); return { ctx, page }; };
  const battle = (page, which) => page.evaluate(which => { const b = __battleroom; b.startBattle(which, { side: 0 }); b.skipIntro(); }, which);

  /* ---------- a phone ---------- */
  const { ctx, page } = await open({ ...UPRIGHT, touch: true });
  check('view: the attract camera widens upright too', near((await read(page)).fov, UPRIGHT_FOV));
  await battle(page, 'tdm'); await frames(page);
  check('view: an upright battle opens with the turn hint', (await read(page)).hint);
  let r = await settled(page); check('view: 390x844 sees 70 degrees across', near(r.fov, UPRIGHT_FOV) && near(r.aspect, 390 / 844, 1e-6), { fov: r.fov, aspect: r.aspect });
  // the crosshair: the spread at real speed through the fitted fov, not the setting. A real tap on Push, the sim held still, so the sum can be redone here
  await page.evaluate(() => __battleroom.setManual(true)); await frames(page);
  const box = await page.locator('#tPush').boundingBox(); await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await page.evaluate(() => __battleroom.step(3)); await frames(page);
  const ring = () => page.evaluate(() => { const b = __battleroom, s = b.player, deg = (s.grab && s.contact || s.fr.legs || s.hold ? 0.06 : 0.15) + 0.03 * s.vel.length() + 0.075 * s.spin.length() + (s.staggerT > b.world.time ? 0.75 : 0), at = fov => 2 * Math.tan(deg * Math.PI / 90) / Math.tan(fov * Math.PI / 360) * innerHeight / 2; return { v: s.vel.length(), px: parseFloat(getComputedStyle(document.getElementById('cross')).getPropertyValue('--spread')), want: at(b.camera.fov), atSetting: at(b.SET.fov) }; });
  let c = await ring(); check('view: upright at speed, the crosshair is the spread through the fitted fov', c.v > 5 && near(c.px, c.want, 1) && !near(c.want, c.atSetting, 5), c);
  await page.setViewportSize(SIDEWAYS); await frames(page); c = await ring(); check('view: on its side at speed, the same', near(c.px, c.want, 1), c);
  await page.evaluate(() => __battleroom.setManual(false));
  r = await settled(page); check('view: turning sideways mid-battle fits the view and hides the hint', near(r.fov, SIDEWAYS_FOV) && near(r.aspect, 844 / 390, 1e-6) && !r.hint && r.mode === 'play', { fov: r.fov, aspect: r.aspect, hint: r.hint });
  r = await rotate(page, UPRIGHT); check('view: turning upright mid-battle shows the hint again and fits the view', r.hint && r.opacity === '1' && near(r.aspect, 390 / 844, 1e-6) && near(r.fov, UPRIGHT_FOV, 0.02 + r.kick * 7), { fov: r.fov, aspect: r.aspect, hint: r.hint });
  // the old fade timer must not hide a hint that came back while it ran
  await page.waitForFunction(() => document.getElementById('turnhint').style.opacity === '0', null, { polling: 50, timeout: 20000 });
  await rotate(page, SIDEWAYS); await rotate(page, UPRIGHT); await wait(1500); r = await read(page); check('view: turning away and back during the fade leaves the hint up', r.hint && r.opacity === '1', { hint: r.hint, opacity: r.opacity });
  await wait(5500); r = await read(page); check('view: the hint still fades on its own', !r.hint);
  r = await rotate(page, { width: 390, height: 780 }); check('view: a browser bar going away follows the fov and does not bring the hint back', !r.hint && near(r.fov, fromTan(tanHalf(70) * 2)), { hint: r.hint, fov: r.fov });
  await rotate(page, SIDEWAYS); await page.evaluate(() => __battleroom.togglePause(true)); await frames(page, 1); r = await rotate(page, UPRIGHT); check('view: turning upright on the pause menu fits the view, with no hint over the menu', !r.hint && r.mode === 'pause' && near(r.fov, UPRIGHT_FOV), { hint: r.hint, mode: r.mode, fov: r.fov });
  await page.evaluate(() => __battleroom.togglePause(false)); await frames(page, 1);
  r = await read(page); check('view: a flip made on the pause menu is answered on the way back', r.hint && r.opacity === '1' && r.mode === 'play', { hint: r.hint, opacity: r.opacity });
  await page.evaluate(() => __battleroom.togglePause(true)); await frames(page, 1); r = await read(page); check('view: pausing with the hint up puts it away', !r.hint && r.mode === 'pause', { hint: r.hint, mode: r.mode });
  await page.evaluate(() => __battleroom.togglePause(false)); await frames(page, 1); r = await read(page); check('view: a resume with no flip does not bring the hint back', !r.hint && r.mode === 'play', { hint: r.hint, mode: r.mode });
  // a real hold on Push: the charge still pulls the view in, off the fitted value. Bodies are placed as the touch checks place them; the coil is the real press
  await battle(page, 0); await frames(page);
  await page.evaluate(() => { const b = __battleroom, st = b.world.cover[0]; b.setManual(true); b.player.contact = { kind: 'star', n: new b.THREE.Vector3(0, 1, 0), star: st }; b.player.grab = true; }); await frames(page);
  const base = (await settled(page)).fov, cdp = await ctx.newCDPSession(page), pb = await page.locator('#tPush').boundingBox();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pb.x + pb.width / 2, y: pb.y + pb.height / 2, id: 1 }] });
  let held = null; for (let i = 0; i < 20; i++) { await wait(200); held = await page.evaluate(() => ({ charge: !!__battleroom.P.charge, fov: __battleroom.camera.fov })); if (held.charge && held.fov < base - 0.2) break; }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.evaluate(() => __battleroom.setManual(false));
  check('view: holding Push pulls the fov in off the fitted value', held.charge && held.fov < base && held.fov >= base - 4.01, { base, held });
  // the gate marker: the same direction in the room on both screens, at the new size. A drill, where it shows
  await battle(page, 0); await frames(page, 4); const m0 = await read(page), m1 = await rotate(page, SIDEWAYS); const ndcY = m => (1 - m.mark.y / m.H * 2) * tanHalf(m.fov);
  check('view: the gate marker reads the new size when the phone turns', m0.mark && m1.mark && !m0.mark.edge && !m1.mark.edge && m1.mark.x === 422 && m0.mark.x === 195 && near(ndcY(m0), ndcY(m1), 0.02), { m0: m0.mark, m1: m1.mark });
  await ctx.close();
  // a phone that opens on its side
  const side = await open({ ...SIDEWAYS, touch: true }); await battle(side.page, 'tdm'); await frames(side.page);
  check('view: a battle opening on its side has no hint', !(await read(side.page)).hint);
  r = await rotate(side.page, UPRIGHT); check('view: and turning it upright shows it', r.hint); await side.ctx.close();

  /* ---------- a desktop ---------- */
  const d = await open({ width: 1280, height: 720 });
  check('view: 1280x720, the attract camera stays at 70', (await read(d.page)).fov === 70);
  await battle(d.page, 'tdm'); r = await settled(d.page); check('view: 1280x720 is exactly the setting', r.fov === 80 && near(r.aspect, 16 / 9, 1e-6) && !r.hint, { fov: r.fov, aspect: r.aspect });
  for (const [w, h, name] of [[1920, 950, 'a maximized browser'], [1440, 900, '16:10']]) { await d.page.setViewportSize({ width: w, height: h }); await frames(d.page); r = await settled(d.page); check(`view: ${name} (${w}x${h}) is exactly the setting, and the aspect follows`, r.fov === 80 && near(r.aspect, w / h, 1e-6), { fov: r.fov, aspect: r.aspect }); }
  r = await rotate(d.page, { width: 600, height: 900 }); check('view: a tall desktop window widens and never gets the phone hint', r.fov > 80 && !r.hint, { fov: r.fov, hint: r.hint });
  r = await rotate(d.page, { width: 1280, height: 720 }); r = await settled(d.page); check('view: back at 1280x720, exactly the setting', r.fov === 80 && !r.hint, { fov: r.fov, hint: r.hint });
  await d.ctx.close();
}

module.exports = { viewChecks };

if (require.main === module) (async () => {
  const url = process.argv[2] || 'http://localhost:8790/';
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const _ctx = browser.newContext.bind(browser);
  browser.newContext = async o => { const c = await _ctx(o); await c.addInitScript(() => { try { if (!localStorage.getItem('battleroom.settings')) localStorage.setItem('battleroom.settings', JSON.stringify({ quality: 0, map: 'steel' })); } catch { } }); return c; };
  let failed = 0, total = 0; const errors = [];
  const check = (name, ok, detail) => { total++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  ' + JSON.stringify(detail) : ''}`); };
  const watch = page => { page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); };
  await viewChecks({ browser, url, check, watch });
  check('view: no console errors or page errors', errors.length === 0, errors.slice(0, 5));
  await browser.close();
  console.log(`\n${total - failed}/${total} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
