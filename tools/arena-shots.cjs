// Pictures of an arena in the real game: node tools/arena-shots.cjs <url> <out folder> <id>[,<id>...] [--lab]
// Per arena: arena-<id>-wide.png (the room from outside, beside it), arena-<id>-top.png (from above the roof, bots fighting, the game's own Comic look), arena-<id>-eyes.png (a soldier's eyes in a four against four) and, with --lab, arena-<id>-lab.png (the Bot Lab's page, zoomed out to the whole room; --only-lab skips the game's pictures).
// The url is a server of your own (never the live game's :8790): a Vite on its own port.
const path = require('path'), { launch, flownPlayers } = require('./e2e-lib.cjs');
const [url, out, ids] = [process.argv[2], process.argv[3], (process.argv[4] || '').split(',').filter(Boolean)], lab = process.argv.includes('--lab');
if (!url || !out || !ids.length || /:8790\b/.test(url)) { console.error('usage: node tools/arena-shots.cjs <url of your own server> <out folder> <id,id> [--lab]'); process.exit(2); }
(async () => {
  const b = await launch(); flownPlayers(b); const errs = [];
  for (const id of ids) {
    const c = await b.newContext({ viewport: { width: 1280, height: 720 } }); await c.addInitScript(s => { if (!localStorage.getItem('hold-that.settings')) localStorage.setItem('hold-that.settings', JSON.stringify(s)); }, { quality: 1, sfx: 0, music: 0, musicOn: 0 });
    const p = await c.newPage(); p.on('pageerror', e => errs.push(id + ' PAGE ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(id + ' ' + m.text()); });
    for (const kind of process.argv.includes('--only-lab') ? [] : ['wide', 'top', 'eyes']) { // a battle of your own in the arena, 4 on 4: the debug hook's startBattle takes a development room by name
      await p.goto(url); await p.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 300, timeout: 120000 }); await p.waitForTimeout(2500);
      await p.evaluate(([map]) => { const h = __holdthat; h.startBattle('tdm', { map }); h.skipIntro(); }, [id]); await p.waitForTimeout(kind === 'eyes' ? 7000 : 9000);
      if (kind === 'wide') await p.evaluate(() => { const C = __holdthat.C; __holdthat.freecam([C.HX * 2.3, C.HY * 0.6, -C.H * 0.25], [0, 0, 0], [0, 1, 0]); }); // from outside, beside the room (its walls are one-sided: you see in)
      if (kind === 'top') await p.evaluate(() => { const C = __holdthat.C; __holdthat.freecam([0, C.HY * 2.4, -C.H * 0.35], [0, 0, 0], [0, 0, 1]); }); // from outside, above the roof
      await p.waitForTimeout(kind === 'eyes' ? 1500 : 6000); await p.screenshot({ path: path.join(out, `arena-${id}-${kind}.png`) });
      console.log(kind, id, await p.evaluate(() => ({ cam: __holdthat.camera.position.toArray().map(v => Math.round(v)), tick: __holdthat.world.tick, map: __holdthat.world.map, stars: __holdthat.world.stars.length })));
    }
    await c.close();
    if (lab) { const c2 = await b.newContext({ viewport: { width: 1280, height: 800 } }), q = await c2.newPage(); q.on('pageerror', e => errs.push(id + ' LAB ' + e.message)); await q.goto(url + '/lab.html'); await q.waitForSelector('form.setup'); await q.selectOption('select[name=battle]', 'tdm'); await q.selectOption('select[name=map]', id); await q.click('button.go'); await q.waitForTimeout(8000); const box = await q.locator('.room canvas').first().boundingBox(); await q.mouse.move(box.x + box.width / 2, box.y + box.height / 2); for (let i = 0; i < 8; i++) { await q.mouse.wheel(0, 400); await q.waitForTimeout(250); } await q.waitForTimeout(2500); await q.screenshot({ path: path.join(out, `arena-${id}-lab.png`) }); await c2.close(); }
  }
  console.log('errors', errs.slice(0, 6)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
