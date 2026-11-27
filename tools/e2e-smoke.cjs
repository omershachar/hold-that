#!/usr/bin/env node
// The short browser check, a few minutes: the page loads, every kind of battle starts and runs, two browsers
// meet in one room on a real server, and a phone gets the game. It says the game is not broken; what each
// control and rule does is in the full suite, tools/e2e.cjs.
//   node tools/e2e-smoke.cjs [url]        CHROME=<binary> uses another Chromium
const { wait, openDuel } = require('./e2e-lib.cjs');

const title = page => page.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 90000 });

async function smokeChecks({ browser, url, check, watch }) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await ctx.newPage(); watch(page);
  await page.goto(url); await title(page);
  const shown = await page.evaluate(() => document.getElementById('gameVersion').textContent), version = `v${require('../package.json').version}`;
  check('smoke: the title screen comes up and shows this version', shown === version, { shown, version });

  // stepped by hand, as the full suite does: software rendering draws a few frames a second
  for (const mode of ['train', 'duel', 'tdm', 'ctf', 'survival']) {
    const r = await page.evaluate(mode => {
      const b = __battleroom; b.startBattle(mode, { side: 0 }); b.skipIntro(); b.setManual(true); b.step(180);
      const all = b.world.soldiers, sound = all.every(s => [s.pos.x, s.pos.y, s.pos.z, s.vel.x, s.vel.y, s.vel.z].every(Number.isFinite));
      return { state: b.state.mode, time: +b.world.time.toFixed(2), soldiers: all.length, sound, me: !!b.player };
    }, mode);
    check(`smoke: ${mode} starts and runs three seconds`, r.state === 'play' && r.time >= 2.9 && r.soldiers >= 2 && r.sound && r.me, r);
  }
  const t0 = await page.evaluate(() => { __battleroom.setManual(false); return __battleroom.world.time; });
  const ticking = await page.waitForFunction(t0 => __battleroom.world.time > t0 + 0.2, t0, { polling: 100, timeout: 30000 }).then(() => true, () => false);
  check('smoke: left alone, the battle runs on its own clock', ticking);
  await ctx.close();

  const { A, G, pa, pb } = await openDuel({ browser, url, watch, viewport: { width: 400, height: 225 }, label: 'smoke' });
  await wait(600);
  const id = await pa.evaluate(() => __battleroom.player.id), at = () => pb.evaluate(id => __battleroom.world.tick, id);
  const seen = await pb.evaluate(id => { const s = __battleroom.world.soldiers[id]; return !!s && Number.isFinite(s.pos.x) && __battleroom.player.id !== id; }, id);
  const tick0 = await at(), moving = await pb.waitForFunction(t => __battleroom.world.tick > t, tick0, { polling: 100, timeout: 10000 }).then(() => true, () => false);
  check('smoke: two browsers are in one duel on the server, and snapshots keep coming', seen && moving, { seen, moving, tick0 });
  await A.c.close(); await G.c.close();

  const phone = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), pp = await phone.newPage(); watch(pp);
  await pp.goto(url); const up = await title(pp).then(() => true, () => false);
  const played = up && await pp.evaluate(() => { const b = __battleroom; b.startBattle('train'); b.skipIntro(); b.setManual(true); b.step(60); return b.state.mode === 'play' && b.world.time >= 0.9; });
  check('smoke: a phone gets the game and a battle starts on it', up && played, { up, played });
  await phone.close();
}

module.exports = { smokeChecks };

if (require.main === module) require('./e2e-lib.cjs').run('smoke', smokeChecks, { quality: 0 });
