#!/usr/bin/env node
// The two voice paths, recorded for real with a fake microphone: Tell us (src/client/voice.js, on the Tell us screen) and the Board's voice (src/client/boardvoice.js, in a note's form). Nothing is stubbed:
// Chromium is started with its own fake microphone (--use-fake-device-for-media-stream), so getUserMedia, MediaRecorder and the level meter all run as they do for a player.
//   node tools/e2e-voice.cjs <url>     a server of your own with INBOX_DIR and BOARD_DIR set (the Board button shows only then); VOICE_WAV=<file.wav> feeds the microphone that file instead of the browser's beeps
// What it holds fixed: a recording is offered after a real press, one stray press offers nothing, the microphone is shut after each recording, and the Board's note carries the audio up (POST /api/board/voice).
const { chromium } = require('playwright'), { ARGS, flownPlayers, wait } = require('./e2e-lib.cjs');

(async () => {
  const url = process.argv[2];
  if (!url) { console.error('usage: node tools/e2e-voice.cjs <url>   a server of your own with INBOX_DIR and BOARD_DIR set'); process.exit(2); }
  if (['8790', '5174'].includes(new URL(url).port)) { console.error(`refusing ${url}: ports 8790 and 5174 are the live game`); process.exit(2); }
  const mic = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', ...(process.env.VOICE_WAV ? [`--use-file-for-fake-audio-capture=${process.env.VOICE_WAV}`] : [])];
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: [...ARGS, ...mic] }); flownPlayers(browser);
  let failed = 0, total = 0; const errors = [], check = (name, ok, detail) => { total++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  ' + JSON.stringify(detail) : ''}`); };
  const open = async () => { const ctx = await browser.newContext({ viewport: { width: 900, height: 600 }, permissions: ['microphone'], serviceWorkers: 'block' }), page = await ctx.newPage();
    page.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    // every microphone the page opens is counted, and told when its tracks end
    await ctx.addInitScript(() => { window.__mics = []; const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = async c => { const s = await get(c); window.__mics.push(s); return s; }; });
    await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 120000 }); return page; };
  const shut = page => page.evaluate(() => window.__mics.length > 0 && window.__mics.every(s => s.getTracks().every(t => t.readyState === 'ended')));

  /* ---------- Tell us: in the pause of a battle ---------- */
  const t = await open();
  await t.evaluate(() => { __holdthat.startBattle('tdm', { side: 0 }); __holdthat.skipIntro(); }); await t.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 50, timeout: 60000 });
  await t.evaluate(() => __holdthat.togglePause(true)); await t.click('#pauseTell'); await t.waitForSelector('#tellText', { state: 'visible' });
  const stray = async () => { await t.click('#tellRec'); await t.waitForFunction(() => document.getElementById('tellRec').textContent === 'Stop', null, { timeout: 15000 }); await t.click('#tellRec'); await wait(1500); return t.evaluate(() => ({ rec: document.getElementById('tellRec').textContent, review: !document.getElementById('tellReview').hidden, sendOff: document.getElementById('tellSend').disabled })); };
  const s0 = await stray();
  check('tell us: one stray press (a click straight on a click) offers nothing to send', s0.rec === 'Record' && !s0.review && s0.sendOff, s0);
  await t.click('#tellRec'); await t.waitForFunction(() => document.getElementById('tellRec').textContent === 'Stop', null, { timeout: 15000 });
  const live = await t.evaluate(() => ({ row: document.getElementById('tellRecRow').classList.contains('live'), sendOff: document.getElementById('tellSend').disabled }));
  await wait(3500); await t.click('#tellRec');
  const ok = await t.waitForFunction(() => !document.getElementById('tellReview').hidden, null, { timeout: 15000 }).then(() => true, () => false);
  const got = await t.evaluate(() => ({ rec: document.getElementById('tellRec').textContent, note: document.getElementById('tellSec').textContent, sendOff: document.getElementById('tellSend').disabled }));
  check('tell us: a real recording is on while it runs and offered after it (Play, Discard, Send)', live.row && live.sendOff && ok && got.rec === 'Record again' && /recorded/.test(got.note) && !got.sendOff, { live, got });
  check('tell us: the microphone is shut after each recording', await shut(t));
  let sent = null; await t.route('**/api/report', async r => { try { sent = JSON.parse(r.request().postData()); } catch { } await r.continue(); });
  await t.click('#tellSend'); await t.waitForFunction(() => /Thank you|Saved/.test(document.getElementById('tellNote').textContent), null, { timeout: 15000 }).catch(() => { });
  check('tell us: Send carries the voice as an audio data URL', !!sent && /^data:audio\//.test(sent.voice || '') && sent.voice.length > 1000, { voice: sent && sent.voice ? sent.voice.slice(0, 20) + ' ' + (sent.voice.length > 1000) : null });

  /* ---------- Board: a note's form, the microphone button ---------- */
  const b = await open();
  await b.click('#boardBtn'); await b.fill('#boardName', 'Voicer'); await b.press('#boardName', 'Tab'); await b.click('.bd-area[data-area=todo] .bd-add'); await b.waitForSelector('#boardRec .bd-mic', { state: 'visible' });
  const state = () => b.evaluate(() => document.querySelector('#boardRec .bd-rec').dataset.state);
  await b.click('#boardRec .bd-mic'); await b.waitForFunction(() => document.querySelector('#boardRec .bd-rec').dataset.state === 'recording', null, { timeout: 15000 });
  const bLive = await b.evaluate(() => document.querySelector('#boardRec .bd-mic').classList.contains('live'));
  await wait(2500); await b.click('#boardRec .bd-mic'); await b.waitForFunction(() => document.querySelector('#boardRec .bd-rec').dataset.state === 'ready', null, { timeout: 15000 }).catch(() => { });
  const bGot = await b.evaluate(() => ({ state: document.querySelector('#boardRec .bd-rec').dataset.state, chip: !document.querySelector('#boardRec .bd-recchip').hidden, mic: document.querySelector('#boardRec .bd-mic').hidden, buttons: [...document.querySelectorAll('#boardRec .bd-recchip button')].map(x => x.className) }));
  check('board: a recording runs after one press and is ready (Play, Discard) after the next', bLive && bGot.state === 'ready' && bGot.chip && bGot.mic && bGot.buttons.join() === 'bd-play,bd-recdrop', { bLive, bGot });
  check('board: the microphone is shut after the recording', await shut(b));
  const up = b.waitForRequest(r => r.url().includes('/api/board/voice') && r.method() === 'POST', { timeout: 20000 }).catch(() => null); const down = b.waitForResponse(r => r.url().includes('/api/board/voice') && r.request().method() === 'POST', { timeout: 20000 }).catch(() => null);
  await b.click('#boardForm button[type=submit]'); const rq = await up, rs = await down; const o = rs ? await rs.json().catch(() => ({})) : {}, size = o.voice ? await b.evaluate(async n => (await (await fetch('/api/board/voice/' + n)).arrayBuffer()).byteLength, o.voice) : 0;
  check('board: Keep uploads the audio (POST /api/board/voice, audio type, the file kept on the server)', !!rq && /^audio\//.test(rq.headers()['content-type'] || '') && !!rs && rs.ok() && size > 500 && o.secs >= 1, { type: rq && rq.headers()['content-type'], status: rs && rs.status(), secs: o.secs, size });
  // a discarded recording sends nothing and frees the button
  await b.click('.bd-area[data-area=todo] .bd-add'); await b.waitForSelector('#boardRec .bd-mic', { state: 'visible' }); await b.click('#boardRec .bd-mic'); await wait(1200); await b.click('#boardRec .bd-mic'); await b.waitForFunction(() => document.querySelector('#boardRec .bd-rec').dataset.state === 'ready', null, { timeout: 15000 }).catch(() => { });
  await b.click('#boardRec .bd-recdrop'); check('board: Discard puts the button back', (await state()) === 'idle' && !(await b.evaluate(() => document.querySelector('#boardRec .bd-mic').hidden)));

  check('voice: no console errors or page errors', errors.length === 0, errors.slice(0, 5));
  await browser.close(); console.log(`\n${total - failed}/${total} passed`); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
