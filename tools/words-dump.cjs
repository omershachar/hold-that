#!/usr/bin/env node
// Every word the page shows, on every screen one player can reach, read three times: with a keyboard, on a phone and with
// a pad. One JSON file, { "<mode>/<screen>": { "<element id>": its visible text, ..., "body": the whole page's } }, to
// compare before and after a change to the wording: two runs of the same build are identical.
//   node tools/words-dump.cjs <url> [out.json]     then: cmp before.json after.json
// The URL is required and is never the live game (port 8790 on this machine): the dump makes a room on the server it reads.
// Time is frozen (setManual) and moved by step(n), so nothing depends on how fast the machine draws.
const fs = require('fs');
const { launch, seedReelOff } = require('./e2e-lib.cjs');
const url = process.argv[2], outFile = process.argv[3] || 'words.json';
if (!url || !/^https?:\/\//.test(url)) { console.error('usage: node tools/words-dump.cjs <url> [out.json]\nThe URL is required: a server started for this, for example the one mise run e2e starts on :8801.'); process.exit(2); }
{ const os = require('os'), u = new URL(url), host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase(), me = os.hostname().toLowerCase();
  const mine = ['localhost', '127.0.0.1', '::1', '0.0.0.0', me, ...Object.values(os.networkInterfaces()).flat().map(a => a.address.toLowerCase())];
  if (u.port === '8790' && (mine.includes(host) || host.startsWith(me + '.'))) { console.error(`${url} is the live game on this machine, with real players in it. The words dump does not run against it: start a server on another port and give that address.`); process.exit(2); } }

// a standard pad nobody holds; button 16 (the logo, which the game reads nothing from) is how the page learns a pad is in hand
const padStub = () => {
  const pad = { id: 'Fake pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pads = [pad, null, null, null]; Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => window.__pads });
  window.__btn = (i, v) => { const b = pad.buttons[i]; b.value = v; b.pressed = v > 0.1; b.touched = v > 0; pad.timestamp = performance.now(); };
};
const MODES = {
  keyboard: { ctx: { viewport: { width: 1280, height: 720 } } },
  touch: { ctx: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } },
  pad: { ctx: { viewport: { width: 1280, height: 720 } }, init: padStub },
};
// the text of everything on the page that has an id and can be seen, a field's value and placeholder too, and which of its words are key chips
// Two things on the page follow the real clock and the camera, not the frozen game, so they are read another way: a line
// of the feed lasts 5.8 real seconds (read as it is added: `lines`), and the compass shows the marks the camera happens
// to face (left out)
const read = () => {
  const masked = ['feed', 'killfeed', 'compass'].map(id => document.getElementById(id)).filter(e => e && !e.hidden); for (const e of masked) e.hidden = true;
  const seen = e => !e.closest('[hidden]') && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const out = {};
  for (const e of document.querySelectorAll('[id]')) { if (!seen(e)) continue; const t = (e.innerText || '') + (e.placeholder ? ` [placeholder: ${e.placeholder}]` : '') + (e.tagName === 'INPUT' && e.type === 'text' && e.value ? ` [value: ${e.value}]` : ''); const k = [...e.querySelectorAll('kbd')].filter(seen).map(x => x.innerText); if (t.trim()) out[e.id] = t + (k.length ? ` [key chips: ${k.join(' | ')}]` : ''); }
  out.body = document.body.innerText; for (const e of masked) e.hidden = false;
  if (window.__lines && __lines.length) out.lines = __lines.splice(0).join('\n');
  return out;
};

async function dump(browser, mode, out) {
  const ctx = await browser.newContext(MODES[mode].ctx), page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // (the title's showreel off: the battle behind every menu is the ordinary one, as it was when the words were first dumped)
  await page.addInitScript(seedReelOff);
  if (MODES[mode].init) await page.addInitScript(MODES[mode].init);
  await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
  const B = (fn, arg) => page.evaluate(fn, arg);
  const frame = (n = 1) => page.evaluate(n => new Promise(r => { const f = () => (--n <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  // a pad stays "in hand" until a key or the mouse is used; nothing here uses either, but say so again before every reading
  const hand = async () => { if (mode !== 'pad' || await B(() => document.body.classList.contains('padmode'))) return; await B(() => __btn(16, 1)); await frame(2); await B(() => __btn(16, 0)); await frame(1); };
  const shot = async name => { await hand(); await frame(2); out[`${mode}/${name}`] = await B(read); };
  const click = id => B(id => document.querySelector(id).click(), id);
  await B(() => { const b = __holdthat; b.SET.hints = 1; b.SET.diff = 1; b.QUALITY[0].scale = 0.2; b.applyQuality(0, 'words dump'); b.setManual(true);
    window.__lines = []; for (const id of ['feed', 'killfeed']) new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) __lines.push(`${id}: ${n.textContent}`); }).observe(document.getElementById(id), { childList: true }); });
  await hand(); await shot('title');
  await B(() => __holdthat.openHelp('title')); await shot('help'); await B(() => __holdthat.closeHelp());
  await B(() => __holdthat.openSettings('title')); await shot('settings'); await B(() => __holdthat.closeSettings());
  // Modes, the one screen a battle is set up on: as the title opens it (on the Hull), then with each card picked (Dead Orbit from both sides, the armies last),
  // a team fight with a side at its least and at its most, and All weapons, whose line names the keys
  await click('#modesBtn'); await shot('modes'); await click('#modesBack');
  for (const [m, side] of [['hull', 0], ['duel', 0], ['tdm', 0], ['ctf', 0], ['survival', 0], ['survival', 1], ['army', 0]]) { await B(([m, side]) => __holdthat.openModes({ mode: m, side }), [m, side]); await shot(`modes-${m}-${side}`); }
  for (const [name, n] of [['least', 1], ['most', 16]]) { await B(n => { const b = __holdthat; b.SET.teams[0] = n; b.openModes({ mode: 'tdm', side: 0 }); }, n); await shot(`modes-teams-${name}`); }
  await B(() => { const b = __holdthat; b.SET.teams[0] = null; window.__arms = b.SET.arms; b.SET.arms = 'all'; b.openModes({ mode: 'tdm', side: 0 }); }); await shot('modes-arms-all');
  await B(() => { const b = __holdthat; b.SET.arms = window.__arms; b.openModes({ mode: 'hull', side: 0 }); b.toTitle(); });
  // the key card over a battle, which goes on under it, and as a screen from the pause
  await B(() => { const b = __holdthat; b.startBattle(0); b.skipIntro(); b.step(2); b.openHelp('play'); }); await shot('help-battle');
  await B(() => { const b = __holdthat; b.closeHelp(); b.togglePause(true); b.openHelp('pause'); }); await shot('help-pause'); await B(() => { __holdthat.closeHelp(); __holdthat.toTitle(); });
  // the giants' menu, from the pause screen of the fight the title's Giants starts
  await page.evaluate(() => document.getElementById('giantsBtn').click()); await B(() => __holdthat.togglePause(true)); await click('#pauseGiants'); await shot('giants'); await click('#giantsBack');
  // the first flight: a new player's first Play, step by step
  await B(() => { const b = __holdthat; b.startBattle('train', { first: true }); b.skipIntro(); b.step(2); });
  for (let i = 0; i < 5; i++) { await shot(`first-${i + 1}`); await B(() => __holdthat.tutorialNext()); }
  await shot('first-ready'); await B(() => __holdthat.toTitle());
  // the Launch Room: its intro card, every step of the tutorial, the end of it, and free practice
  await B(() => __holdthat.startBattle('train')); await shot('train-intro'); await B(() => { __holdthat.skipIntro(); __holdthat.step(2); });
  for (let i = 0; i < 40; i++) { const at = await B(() => { const t = __holdthat.tutorial; return t.done ? -1 : t.step; }); if (at < 0) break; await shot(`tutorial-${String(at + 1).padStart(2, '0')}`); await B(() => __holdthat.tutorialNext()); }
  await shot('tutorial-cleared'); await B(() => { const b = __holdthat; if (b.state.mode === 'play') b.endBattle('test', -1); b.showEnd(); }); await shot('end-train');
  await B(() => { const b = __holdthat; b.toTitle(); b.startBattle('train', { practice: true }); b.skipIntro(); b.step(2); }); await shot('practice');
  await B(() => __holdthat.togglePause(true)); await shot('practice-pause'); await B(() => { __holdthat.togglePause(false); __holdthat.toTitle(); });
  // each battle: the intro card, the HUD and its hints, frozen, paused, help from the pause, and its ends
  const battle = async (n, name, ends) => {
    const start = () => B(n => { const b = __holdthat; b.toTitle(); b.startBattle(n, { side: 0 }); }, n);
    await start(); await shot(`${name}-intro`); await B(() => { __holdthat.skipIntro(); __holdthat.step(30); }); await shot(`${name}-hud`);
    await B(() => __holdthat.togglePause(true)); await shot(`${name}-pause`); await B(() => __holdthat.openHelp('pause')); await shot(`${name}-pause-help`); await B(() => { __holdthat.closeHelp(); __holdthat.togglePause(false); });
    await B(() => { __holdthat.player.full = true; }); await shot(`${name}-frozen`); await B(() => { const s = __holdthat.player; s.full = false; s.disabled = true; }); await shot(`${name}-arms-frozen`);
    for (const [result, how] of ends) {
      await start(); await B(() => { __holdthat.skipIntro(); __holdthat.step(30); });
      await B(([result, how]) => { const b = __holdthat; if (result) { b.state.result = { result, how, who: null }; b.state.score = b.computeScore(result, how); b.state.mode = 'outro'; } else b.endBattle(how, -1); b.showEnd(); }, [result, how]);
      await shot(`${name}-end-${result || 'asplayed'}-${how}`);
    }
  };
  // (the armies' card starts the rules' first army battle; the other two have no card and no player reaches them)
  await battle(0, 'army', [['win', 'gate'], ['win', 'freeze'], ['loss', 'gate'], ['loss', 'freeze'], ['draw', 'called']]);
  for (const m of ['duel', 'tdm', 'ctf', 'survival']) await battle(m, `arena-${m}`, [[null, 'time']]);
  // the Hull with every weapon carried: the weapon strip, the machine gun's prompt beside it and its panel on it. The bots are put away: one of them would take the gun
  await B(() => { const b = __holdthat; b.toTitle(); b.startBattle('tdm', { side: 0, map: 'hull', arms: 'all' }); b.skipIntro(); for (const s of b.world.soldiers) if (s !== b.player) { s.pos.set(40, 50, s.id * 3); s.vel.set(0, 0, 0); s.dormant = true; } b.step(30); }); await shot('hull-strip');
  await B(() => { const b = __holdthat, s = b.player, g = b.world.guns[0]; s.contact = null; s.grab = false; s.vel.set(0, 0, 0); s.pos.copy(g.seat).addScaledVector(g.up, 1.5); b.step(1); }); await shot('hull-gun-prompt');
  await B(() => { const b = __holdthat; b.useAction(); b.step(2); }); await shot('hull-gun-on');
  // multiplayer: the connect form, an address nothing answers at, and the lobby of this server
  await B(() => __holdthat.toTitle()); await click('#mpBtn'); await page.waitForFunction(() => document.getElementById('mpServerNote').textContent, null, { polling: 100, timeout: 8000 }); await shot('mp-connect');
  await B(() => { document.getElementById('mpName').value = 'Alpha'; document.getElementById('mpServer').value = '127.0.0.1:9'; }); await click('#mpConnectBtn');
  await page.waitForFunction(() => { const t = document.getElementById('mpStatus').textContent; return t && t !== 'Connecting…'; }, null, { polling: 100, timeout: 20000 }); await shot('mp-error');
  await B(() => { document.getElementById('mpServer').value = ''; }); await click('#mpConnectBtn');
  await page.waitForFunction(() => !document.getElementById('mpLobby').hidden, null, { polling: 100, timeout: 10000 }); await page.waitForTimeout(500); await shot('mp-lobby');
  await B(() => __holdthat.toTitle()); await ctx.close();
  if (errors.length) console.log(`${mode}: page errors`, errors.slice(0, 5));
  return errors.length;
}

(async () => {
  const browser = await launch(), out = {};
  const bad = (await Promise.all(Object.keys(MODES).map(m => dump(browser, m, out)))).reduce((a, b) => a + b, 0);
  await browser.close();
  const sorted = Object.fromEntries(Object.keys(out).sort().map(k => [k, out[k]]));
  fs.writeFileSync(outFile, JSON.stringify(sorted, null, 1) + '\n');
  console.log(`${Object.keys(sorted).length} (mode, screen) pairs written to ${outFile}${bad ? `, with ${bad} page errors` : ''}`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
