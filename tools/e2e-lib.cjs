// What every browser check shares: how the browser is launched, the two waits, and the runner that lets one
// tools/e2e-*.cjs file run by itself. tools/e2e.cjs runs them all in one browser and keeps its own count.
const { chromium } = require('playwright');

// the GPU when this machine has one we may open (a render node, such as a Radeon's), through the full Chromium (the headless shell has no GPU path)
// and ANGLE on GL-EGL; else software (SwiftShader), as a CI runner has no GPU. GPU=0 forces software. CHROME, set by hand, wins.
const fs = require('node:fs');
const canGpu = () => { try { fs.accessSync('/dev/dri/renderD128', fs.constants.R_OK | fs.constants.W_OK); return true; } catch { return false; } };
const GPU = process.env.GPU !== '0' && !process.env.CI && canGpu();
const ARGS = GPU ? ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=gl-egl', '--no-sandbox'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];
if (GPU && !process.env.CHROME) process.env.CHROME = chromium.executablePath(); // (the tools that launch their own read CHROME and ARGS from here)
const launch = () => chromium.launch({ executablePath: process.env.CHROME, args: ARGS });
const wait = ms => new Promise(r => setTimeout(r, ms));
// wait until the page has drawn n more frames: on a slow software-rendered runner a frame can take seconds,
// so a fixed sleep may read the HUD before it has been redrawn at all
const frames = (page, n = 3) => page.evaluate(n => new Promise(r => { const f = () => (--n <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
// runs in the page before its own scripts: a page with no saved settings starts with these
const seedSettings = set => { try { if (!localStorage.getItem('hold-that.settings')) localStorage.setItem('hold-that.settings', JSON.stringify(set)); } catch { } };
// and with the flag a first flight leaves behind: Play starts a fight (the Hull, until another is set up on Modes), as it does for everyone but a brand-new player
const seedFlown = () => { try { if (localStorage.getItem('hold-that.flown') === null) localStorage.setItem('hold-that.flown', 'true'); } catch { } };
// and with the title's showreel off (main.js reads hold-that.reel where it decides to play it): the battle behind the menu is the ordinary one on its slow orbit, which every check of the
// title's world and camera was written against. The audit and the words dump open their pages with it too
const seedReelOff = () => { try { if (localStorage.getItem('hold-that.reel') === null) localStorage.setItem('hold-that.reel', 'false'); } catch { } };
// and with the replay of a battle's last freeze off (main.js reads hold-that.replay where it decides to play it): the end screen comes as the battle ends, on the battle's own world, which
// every check of an ending was written against. With it on, state.mode is 'replay' for about five seconds first, __holdthat.world is a mirror and player is null
const seedReplayOff = () => { try { if (localStorage.getItem('hold-that.replay') === null) localStorage.setItem('hold-that.replay', 'false'); } catch { } };
// every context a suite opens is a player who has flown, on a title with no showreel, whose battles end with no replay; newContext({ newPlayer: true, ... }) is the one who has not flown,
// newContext({ reel: true, ... }) the one whose first title plays the reel, as a visitor's does, and newContext({ replay: true, ... }) the one whose battles end on the replay, as a
// player's do. Returns the browser's own newContext
// SLOW: drawn in software the page's first picture is one frame of many seconds (every material built at once: 50 to 85 s seen on a runner), and the menu is on the screen before it, so a
// click made then waits out that frame. Thirty seconds, Playwright's own limit for a click, is not enough there; on the GPU it stays
const SLOW = 120000;
// the same for a wait on something the page does: the second page of a duel is held up over a minute by its own first frames (measured 130 s in all on four cores, v0.32.0), while its socket is open
// and answered within 0.1 s of the press. On the GPU eight seconds is the check
const STEP_LIMIT = GPU ? 8000 : SLOW;
function flownPlayers(browser) {
  const make = browser.newContext.bind(browser);
  browser.newContext = async ({ newPlayer, reel, replay, ...o } = {}) => { const c = await make(o); if (!GPU) c.setDefaultTimeout(SLOW); if (!newPlayer) await c.addInitScript(seedFlown); if (!reel) await c.addInitScript(seedReelOff); if (!replay) await c.addInitScript(seedReplayOff); return c; };
  return make;
}
// runs in the page, in a giants' fight with the clock held (setManual(true)): the pilot is stood at the feet of the nearest giant still up, tick after tick,
// until it has put him Out. Nothing here freezes him: the giant does. Returns whether he is Out and whether the giants' menu was already up
const outByGiant = () => { const b = __holdthat, w = b.world, s = b.player, near = () => w.giants.filter(g => !g.down).sort((x, y) => x.pos.distanceTo(s.pos) - y.pos.distanceTo(s.pos))[0];
  for (let n = 0; n < 3600 && !s.full; n++) { const g = near(); if (g) { s.pos.set(g.pos.x, s.pos.y, g.pos.z + 3); s.vel.set(0, 0, 0); } b.step(1); }
  return { out: s.full, menuYet: !document.getElementById('giants').hidden }; };

// Two browsers in one duel on the server at url, both past the intro and playing: Alpha hosts, Bravo joins from the list.
// label names the checks in the page's quality log. Returns each one's context and page.
async function openDuel({ browser, url, watch, viewport, label }) {
  const open = async name => { const c = await browser.newContext({ viewport }), p = await c.newPage(); watch(p); await p.goto(url); await p.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 }); await p.evaluate(label => { const b = __holdthat; b.QUALITY[0].scale = 0.3; b.applyQuality(0, label); }, label); await p.click('#mpBtn'); await p.fill('#mpName', name); await p.click('#mpConnectBtn'); await p.waitForFunction(() => !document.getElementById('mpLobby').hidden, null, { polling: 100, timeout: STEP_LIMIT }); return { c, p }; };
  const A = await open('Alpha'), G = await open('Bravo'), pa = A.p, pb = G.p;
  await pa.click('#mpBattle button[data-v="duel"]'); await pa.click('#mpCreate'); await pa.waitForFunction(() => !document.getElementById('mpRoom').hidden, null, { polling: 100, timeout: STEP_LIMIT });
  const code = await pa.evaluate(() => document.getElementById('mpRoomCode').textContent);
  await pb.waitForFunction(c => !!document.querySelector(`#mpRooms button[data-code="${c}"]`), code, { polling: 100, timeout: STEP_LIMIT }); await pb.locator(`#mpRooms button[data-code="${code}"]`).dispatchEvent('click'); // not a real click: the list is written again every three seconds, and on a slow page the button never holds still for one
  await pa.waitForFunction(() => document.querySelectorAll('#mpSides li:not(.away)').length === 2, null, { polling: 100, timeout: STEP_LIMIT }); await pa.click('#mpStart');
  for (const pg of [pa, pb]) { await pg.waitForFunction(() => ['intro', 'play'].includes(__holdthat.state.mode), null, { polling: 100, timeout: STEP_LIMIT }); await pg.evaluate(() => __holdthat.skipIntro()); await pg.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 100, timeout: STEP_LIMIT }); }
  return { A, G, pa, pb };
}

// One file's checks on a browser of their own: `node tools/e2e-<name>.cjs <url>`. settings: what every page starts
// with (null: whatever a new player gets).
async function standalone(name, checks, settings = null) {
  const url = process.argv[2];
  // the address is required, and :8790 is the owner's live game on this machine: checks there would play in it
  if (!url) { console.error(`usage: node tools/e2e-${name}.cjs <url>   a server of your own, e.g. http://127.0.0.1:8801/`); process.exit(2); }
  if (['8790', '5174'].includes(new URL(url).port)) { console.error(`refusing ${url}: ports 8790 and 5174 are the live game; start a server of your own`); process.exit(2); }
  const browser = await launch(); flownPlayers(browser);
  if (settings) { const _ctx = browser.newContext.bind(browser); browser.newContext = async o => { const c = await _ctx(o); await c.addInitScript(seedSettings, settings); return c; }; }
  let failed = 0, total = 0; const errors = [];
  const check = (name, ok, detail) => { total++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  ' + JSON.stringify(detail) : ''}`); };
  const watch = page => { page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); };
  await checks({ browser, url, check, watch });
  check(`${name}: no console errors or page errors`, errors.length === 0, errors.slice(0, 5));
  await browser.close();
  console.log(`\n${total - failed}/${total} passed`);
  process.exit(failed ? 1 : 0);
}
const run = (...a) => standalone(...a).catch(e => { console.error(e); process.exit(2); });

module.exports = { ARGS, GPU, SLOW, launch, wait, frames, seedSettings, seedReelOff, seedReplayOff, flownPlayers, outByGiant, openDuel, run };
