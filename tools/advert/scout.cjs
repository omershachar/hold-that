// Scout a bot battle without drawing it: step the sim by hand and log, per tick, what changed on each soldier.
// The advert's real shots were found this way: read the log for a freeze or a melee, then film from that tick (scenes.cjs).
//   node tools/advert/scout.cjs <url> <mode> <seconds> > events.json
const { chromium } = require('playwright');
const { ARGS } = require('../e2e-lib.cjs');
(async () => {
  const [url, mode, seconds] = [process.argv[2], process.argv[3] || 'tdm', +(process.argv[4] || 60)];
  const browser = await chromium.launch({ args: ARGS }), page = await (await browser.newContext({ viewport: { width: 320, height: 180 } })).newPage(); page.setDefaultTimeout(180000);
  await page.clock.install();
  await page.goto(url); await page.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250 });
  await page.evaluate(mode => { const b = __battleroom; b.GFX.auto = false; b.applyQuality(0, 'scout'); b.startBattle(mode, { side: 0 }); b.skipIntro(); b.setManual(true); window.__prev = null; window.__tick = 0; }, mode);
  const out = [];
  for (let done = 0; done < seconds * 60; done += 600) {
    const ev = await page.evaluate(n => { const b = __battleroom, w = b.world, ev = [];
      const snap = () => w.soldiers.map(s => ({ full: s.full, line: !!s.line, line2: !!s.line2, swing: !!s.swing, kick: s.fxKick || 0, push: s.fxPush || 0, slash: s.fxSlash || 0, thr: s.fxThrow || 0, guard: s.guard, grab: !!s.contact, fr: Object.keys(s.fr).filter(k => s.fr[k]).join('') }));
      let p = window.__prev || snap();
      for (let i = 0; i < n; i++) { b.step(1); window.__tick++; const c = snap();
        c.forEach((x, id) => { const o = p[id], s = w.soldiers[id], add = (type, extra) => ev.push({ t: w.tick, type, id, side: s.army.side, v: +s.vel.length().toFixed(1), pos: s.pos.toArray().map(a => +a.toFixed(1)), ...extra });
          if (x.full && !o.full) add('freeze'); if (!x.full && o.full) add('thaw'); if (x.fr !== o.fr && !x.full && x.fr.length > o.fr.length) add('part', { fr: x.fr });
          if (x.line && !o.line) add('line'); if (x.line2 && !o.line2) add('line2'); if (!x.line && o.line) add('lineoff'); if (x.swing && !o.swing) add('swing');
          if (x.kick !== o.kick) add('kick'); if (x.push !== o.push) add('push'); if (x.slash !== o.slash) add('slash'); if (x.thr !== o.thr) add('throw'); if (x.guard && !o.guard) add('guard'); });
        p = c; }
      window.__prev = p; return ev; }, 600);
    out.push(...ev);
  }
  const end = await page.evaluate(() => ({ tick: __battleroom.world.tick, time: __battleroom.world.time, score: __battleroom.world.score, hash: __battleroom.stateHash(), player: __battleroom.player.id, n: __battleroom.world.soldiers.length }));
  console.log(JSON.stringify({ end, ev: out }));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
