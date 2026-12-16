// Pictures of an arena in the real game: node tools/arena-shots.cjs <url> <out folder> <id>[,<id>...] [--lab]
// Per arena: arena-<id>-wide.png (the room from the forecourt of one gate), arena-<id>-top.png (from above the roof, bots fighting, the game's own Comic look), arena-<id>-eyes.png (a soldier's eyes in a four against four) and, with --lab, arena-<id>-lab.png (the Bot Lab's page).
// The url is a server of your own (never the live game's :8790): a Vite on its own port.
const path = require('path'), { launch, flownPlayers } = require('./e2e-lib.cjs');
const [url, out, ids] = [process.argv[2], process.argv[3], (process.argv[4] || '').split(',').filter(Boolean)], lab = process.argv.includes('--lab');
if (!url || !out || !ids.length || /:8790\b/.test(url)) { console.error('usage: node tools/arena-shots.cjs <url of your own server> <out folder> <id,id> [--lab]'); process.exit(2); }
(async () => {
  const b = await launch(); flownPlayers(b); const errs = [];
  for (const id of ids) {
    const c = await b.newContext({ viewport: { width: 1280, height: 720 } }); await c.addInitScript(s => { if (!localStorage.getItem('hold-that.settings')) localStorage.setItem('hold-that.settings', JSON.stringify(s)); }, { quality: 1, sfx: 0, music: 0, musicOn: 0 });
    const p = await c.newPage(); p.on('pageerror', e => errs.push(id + ' PAGE ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(id + ' ' + m.text()); });
    for (const kind of ['wide', 'top', 'eyes']) { // a battle of your own in the arena, 4 on 4: the debug hook's startBattle takes a development room by name
      await p.goto(url); await p.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 300, timeout: 120000 }); await p.waitForTimeout(2500);
      await p.evaluate(([map]) => { const h = __holdthat; h.startBattle('tdm', { map }); h.skipIntro(); }, [id]); await p.waitForTimeout(kind === 'eyes' ? 7000 : 9000);
      if (kind !== 'eyes') await p.evaluate(() => { __holdthat.spectate(); });
      if (kind === 'wide') await p.evaluate(() => { const h = __holdthat.C.H; __holdthat.freecam([16, 22, -(h - 3)], [0, -4, h * 0.3], [0, 1, 0]); }); // from the forecourt of one gate, down the room
      if (kind === 'top') await p.evaluate(() => { const C = __holdthat.C; __holdthat.freecam([0, C.HY * 2.4, -C.H * 0.35], [0, 0, 0], [0, 0, 1]); }); // from outside, above the roof
      await p.waitForTimeout(1500); await p.screenshot({ path: path.join(out, `arena-${id}-${kind}.png`) });
      console.log(kind, id, await p.evaluate(() => ({ tick: __holdthat.world.tick, map: __holdthat.world.map, stars: __holdthat.world.stars.length })));
    }
    await c.close();
    if (lab) { const c2 = await b.newContext({ viewport: { width: 1280, height: 800 } }), q = await c2.newPage(); q.on('pageerror', e => errs.push(id + ' LAB ' + e.message)); await q.goto(url + '/lab.html'); await q.waitForSelector('form.setup'); await q.selectOption('select[name=battle]', 'tdm'); await q.selectOption('select[name=map]', id); await q.click('button.go'); await q.waitForTimeout(12000); await q.screenshot({ path: path.join(out, `arena-${id}-lab.png`) }); await c2.close(); }
  }
  console.log('errors', errs.slice(0, 6)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
