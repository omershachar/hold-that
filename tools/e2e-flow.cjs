#!/usr/bin/env node
// The battle's flow around the battle: endings, lost connections, a lobby left open. Menus are real clicks and keys through real rooms on a real server.
// That server runs here, in this process, on dist/ (build first), because these checks end its battles (the clock runs out) and shut it down. The debug hook only
// changes the moment (a clock, the manual sim) and reads back the effect; the network's timing is changed by holding a message or a close back in the page.
//   node tools/e2e-flow.cjs        CHROME=<binary> uses another Chromium. tools/e2e.cjs runs it too
const { wait, frames, outByGiant } = require('./e2e-lib.cjs');


// a slow link, in the page: __lag.end holds back the server's `end` message, __lag.close a socket's close event.
// It also counts, as they happen, the sockets the page opens (sockets) and the closes it handed over late (late), so a check reads what happened and not a clock
function slowLink() {
  window.__lag = { end: 0, close: 0, sockets: 0, late: 0 };
  const WS = window.WebSocket, later = (ms, f, e) => ms ? setTimeout(() => f(e), ms) : f(e);
  window.WebSocket = class extends WS {
    constructor(...a) { super(...a); __lag.sockets++; }
    set onmessage(f) { super.onmessage = e => later(/^\{"t":"end"/.test(e.data) ? __lag.end : 0, f, e); }
    set onclose(f) { super.onclose = e => { const ms = __lag.close; later(ms, e => { f(e); if (ms) __lag.late++; }, e); }; }
  };
}

async function flowChecks({ browser, check, watch }) {
  const { GRAV } = await import('../src/sim/index.js'); // the rules' own numbers, read here, so a change to them (#210's tank, #211's tiers) does not leave a check behind
  const { FIELD_MODES, fieldGiants } = await import('../src/client/field.js'); // what the Giants screen starts: a side's size, a room's giants
  const { MODE_IDS } = await import('../src/client/setupscreen.js'); // the cards of Modes, in the order shown
  const BRUTAL =(await import('../src/client/tune.js')).PRESETS.find(p => p.id === 'brutal').vals; // the Brutal preset's own numbers
  const { createGameServer } = await import('../server/app.mjs');
  // a server closed here on purpose: a page that was in a room on it tries again for 15 s (net.js RETRY_MS, since #126), and the browser writes each refused try as a console error. Those, to a
  // server this file closed itself, are the retry working, not an error; any other console error still counts
  const closed = new Set();
  const serve = async () => { const app = createGameServer({ multiplayer: true, diagnostics: false }), { port } = await app.listen(0, '127.0.0.1'), close = app.close.bind(app); app.close = (...a) => { closed.add(port); return close(...a); }; return { app, url: `http://127.0.0.1:${port}/` }; };
  const retry = m => { const r = /^WebSocket connection to 'ws:\/\/127\.0\.0\.1:(\d+)\/ws[^']*' failed: .*ERR_CONNECTION_REFUSED/.exec(m.text()); return !!r && closed.has(+r[1]); };
  const watched = page => watch({ on: (ev, fn) => page.on(ev, ev === 'console' ? m => { if (!retry(m)) fn(m); } : fn) });
  const open = async (url, { init, ...opts } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block', ...opts }); await ctx.addInitScript(slowLink); if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage(); watched(page);
    await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 240000 });
    return page;
  };
  // Every wait here is for the state itself, and returns the moment it holds: the deadline only bounds a failure. Eight seconds was a guess at a desktop's pace, and on a runner drawing in software
  // beside this process's own server a different pair of checks ran out of it on every run
  const shows = (page, id, ms = 30000) => page.waitForFunction(id => !document.getElementById(id).hidden, id, { polling: 100, timeout: ms }).then(() => true, () => false);
  const until = (page, fn, ms = 30000, arg) => page.waitForFunction(fn, arg, { polling: 100, timeout: ms }).then(() => true, () => false);
  const toLobby = async (page, name = 'Alpha') => { await page.click('#mpBtn'); await page.fill('#mpName', name); await page.click('#mpConnectBtn'); return shows(page, 'mpLobby'); };
  const makeRoom = async (page, battle = 'duel') => { await page.click(`#mpBattle button[data-v="${battle}"]`); await page.click('#mpCreate'); await shows(page, 'mpRoom'); return page.evaluate(() => document.getElementById('mpRoomCode').textContent); };
  const startRoom = async page => { await page.click('#mpStart'); return until(page, () => ['intro', 'play'].includes(__holdthat.state.mode)); };
  const intoPlay = async page => { await page.keyboard.press('Enter'); return until(page, () => __holdthat.state.mode === 'play'); };
  // the room's battle runs out of time, on the server
  const runOut = (app, code) => { const w = app.rooms.world(code); w.time = w.def.timeLimit + 1; };
  const overMenus = {
    intro: async () => { },
    play: async page => { await intoPlay(page); },
    pause: async page => { await intoPlay(page); await page.keyboard.press('Escape'); await until(page, () => __holdthat.state.mode === 'pause'); },
    help: async page => { await overMenus.pause(page); await page.click('#pauseHelp'); await until(page, () => __holdthat.state.mode === 'help'); },
    settings: async page => { await overMenus.pause(page); await page.click('#pauseSettings'); await until(page, () => __holdthat.state.mode === 'settings'); },
  };

  /* ---------- the replay of a battle's last freeze (src/client/lastkill.js). Every other page of these suites opens with it off (tools/e2e-lib.cjs seedReplayOff); newContext({ replay: true })
     is a player's own page. The duel is started on Modes by real clicks and ended by a real click of the mouse: the hook stands the two face to face one point short, holds the clock and reads back ---------- */
  const replayChecks = async () => {
    const { app, url } = await serve(), WORDS_ = (await import('../src/client/words.js')).WORDS.replay;
    // in the page: a duel a second and a half old (the replay needs half a second before the hit), you one point short and three metres in front of the other's chest, nothing between you and no grace on him
    const stage = () => { const b = __holdthat, w = b.world, s = b.player, e = w.soldiers.find(x => x.army !== s.army && !x.dormant); b.setManual(true); s.shieldT = 1e9; b.step(90);
      w.score[s.army.side] = w.def.scoreTo - 1; for (const m of [s, e]) { m.contact = null; m.grab = false; m.crawl = null; m.vel.set(0, 0, 0); } e.shieldT = 0; e.armor = 0; e.q.identity(); s.pos.copy(e.pos); s.pos.z += 3; b.P.dragLook = true; b.P.bodyQ.identity(); b.P.pitch = 0; b.P.setDown = null;
      window.__modes = []; const f = () => { const m = b.state.mode; if (__modes[__modes.length - 1] !== m) __modes.push(m); requestAnimationFrame(f); }; f(); };
    // the shot is stepped until the rules end the duel on it (the score is read twice a second), and the clock is let go in the same call: the page's next frame decides what follows
    const land = () => { const b = __holdthat, w = b.world; b.P.setDown = null; b.P.bodyQ.identity(); b.P.pitch = 0; for (let i = 0; i < 60 && b.state.mode === 'play'; i++) b.step(1); b.setManual(false); return { mode: b.state.mode, score: w.score.slice(), part: b.lastShot && b.lastShot.part }; };
    const duelShot = async page => { await page.click('#title #modesBtn'); await page.click('#modes #modeCards [data-v="duel"]'); await page.click('#modes #modeArms [data-v="guns"]'); await page.click('#modes #modesStart');
      await until(page, () => ['intro', 'play'].includes(__holdthat.state.mode) && !__holdthat.state.attract); await intoPlay(page); await page.evaluate(stage); await page.mouse.move(640, 300); await page.mouse.down(); await page.mouse.up(); return page.evaluate(land); };
    const read = page => page.evaluate(() => { const b = __holdthat, r = b.replay, vis = id => !document.getElementById(id).hidden, txt = sel => document.querySelector(sel).textContent;
      return { mode: b.state.mode, playing: r.playing, mirror: !!b.world.replay, player: b.player ? 'own' : null, replay: vis('replay'), end: vis('end'), tag: txt('#replay #replayTag'), line: txt('#replay #replayLine'), skip: txt('#replay #replaySkip'), btn: txt('#end #replayBtn'), row: vis('clipRow'), canSave: !!r.canSave, clipBtn: vis('clipBtn'), note: txt('#end #clipNote'),
        modes: (window.__modes || []).slice(), plan: !!r.plan, seconds: r.plan && +r.plan.seconds.toFixed(1), stored: localStorage.getItem('hold-that.replay') }; });
    const home = async page => { await page.evaluate(() => { document.exitPointerLock(); __holdthat.toTitle(); }); await until(page, () => __holdthat.state.mode === 'title' && !document.pointerLockElement); };
    const isReplay = m => m === 'replay', isEnd = m => m === 'end';

    const page = await open(url, { replay: true });
    const hit = await duelShot(page), began = await until(page, () => __holdthat.state.mode === 'replay'), a = await read(page);
    check('flow: a duel ended by a real shot plays the replay of that freeze before the end screen: a world of its own with nobody its pilot, captioned Final freeze, You froze the other, Flash gun, and how to skip it',
      hit.mode !== 'play' && began && a.playing && a.mirror && a.player === null && a.replay && !a.end && a.tag === WORDS_.tag.final && /^You froze \S.* · Flash gun$/.test(a.line) && a.skip === WORDS_.skip.key && a.seconds > 1 && a.seconds <= 9 && !a.modes.includes('end'), { hit, began, ...a });
    // (a press in the replay's first 350 ms is taken for one left over from the battle)
    await wait(500); await page.keyboard.press('KeyK'); const skipped = await until(page, () => __holdthat.state.mode === 'end'), b = await read(page);
    check('flow: a key during the replay skips it to the end screen, on the battle\'s own world with your suit in it again, and the screen offers Watch again', skipped && !b.playing && !b.mirror && b.player === 'own' && b.end && !b.replay && b.row && b.btn === WORDS_.again, { skipped, ...b });
    // behind the end screen the replay goes on by itself, silent, and the debug hook still sees the battle's own world; the debrief is there, and a press on the screen gives the battle back first
    const behind = await until(page, () => __holdthat.replay.behind, 5000), bh = await page.evaluate(() => ({ playing: __holdthat.replay.playing, own: !!__holdthat.player && !__holdthat.world.replay, mode: __holdthat.state.mode, debrief: !document.getElementById('debrief').hidden, tiles: document.querySelectorAll('#dbTiles .db-tile').length, read: document.querySelectorAll('#dbRead li').length }));
    check('flow: the replay loops behind the end screen, under a debrief of the battle, and the hook still reads the battle\'s own world', behind && !bh.playing && bh.own && bh.mode === 'end' && bh.debrief && bh.tiles >= 4 && bh.read >= 1, { behind, ...bh });
    await page.click('#end #replayBtn'); const again = await until(page, () => __holdthat.state.mode === 'replay'), c = await read(page);
    await wait(500); await page.mouse.click(640, 300); const clicked = await until(page, () => __holdthat.state.mode === 'end'), d = await read(page);
    check('flow: Watch again on the end screen plays the same replay again, and a click skips it back to the end screen', again && c.playing && c.replay && !c.end && c.tag === a.tag && c.line === a.line && clicked && d.end && !d.replay && !d.playing, { again, c, clicked, d });
    // the clip: the replay played once more to its end and filmed, the file handed over as a download. Where the browser records nothing there is no button.
    // What becomes of it is recorded in the page as it happens (ms from just before the press): when the filming began and ended, on which tick of how many, in how many pictures and the slowest of them,
    // when the recorder had stopped, and whether a clip was made of it or it was dropped. So a failure says where it stopped, and the check waits no longer than the page takes to decide
    const film = () => { const b = __holdthat, L = window.__film = { pressed: null, began: null, ended: null, tick: -1, to: 0, limit: 0, frames: 0, worst: 0, stopped: null, clip: null, note: '' }, t0 = performance.now(); let last = 0;
      document.querySelector('#end #clipBtn').addEventListener('click', () => { L.pressed = Math.round(performance.now() - t0); }, true);
      const f = () => { const r = b.replay, t = Math.round(performance.now() - t0);
        if (r.playing) { if (L.began === null) { L.began = t; L.to = r.plan.to; L.limit = Math.round((r.plan.seconds + 1) * 1000); } else L.worst = Math.max(L.worst, t - last); last = t; L.frames++; L.tick = Math.round(r.tick); }
        else if (L.began !== null && L.ended === null) L.ended = t;
        // decided: the filming is over and the recorder has let go, or three seconds after the press no filming has begun
        if (L.ended !== null ? !r.saving : L.pressed !== null && L.began === null && t - L.pressed > 3000) { L.stopped = t; L.clip = L.ended === null ? 'not begun' : r.clip ? 'made' : 'dropped'; L.note = r.note; return; }
        requestAnimationFrame(f); }; f(); };
    if (d.canSave) {
      // the page hidden while a clip is made: no pictures are drawn there, so the clip is given up and the end screen says why. The page cannot be hidden from here, so it is told it is
      await page.click('#end #clipBtn'); const filming = await until(page, () => __holdthat.replay.saving && __holdthat.replay.playing);
      await page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); delete document.hidden; document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); });
      const gone = await until(page, () => !__holdthat.replay.saving && __holdthat.state.mode === 'end'), h = await read(page), held = await page.evaluate(() => !!__holdthat.replay.clip);
      check('flow: a clip being made when the page is hidden is given up with no file, and the end screen says the game left the screen', filming && gone && h.end && !h.playing && h.note === WORDS_.cut && !held, { filming, gone, note: h.note, held });
      let file = null; page.once('download', f => { file = f; }); await page.evaluate(film); await page.click('#end #clipBtn');
      await until(page, () => __film.clip !== null, 90000); const shot = await page.evaluate(() => __film); for (let i = 0; shot.clip === 'made' && !file && i < 100; i++) await wait(100);
      shot.cut = shot.ended !== null && shot.to - shot.tick > 15; // (a replay's last step is a quarter of a second at most, 15 ticks: one that ended further short than that was cut)
      await until(page, () => __holdthat.state.mode === 'end');
      const clip = await page.evaluate(() => { const c = __holdthat.replay.clip; return c && { size: c.size, type: c.type, name: c.name }; }), e = await read(page), name = file && file.suggestedFilename();
      check('flow: Save the clip films the replay and hands over a video file of it, named for the day, of more than 20 kB, and the end screen says it is saved', !!file && !!clip && shot.clip === 'made' && !shot.cut && name === clip.name && /^hold-that-final-freeze-\d{4}-\d\d-\d\d\.(webm|mp4)$/.test(name) && /^video\/(webm|mp4)/.test(clip.type) && clip.size > 20000 && e.end && e.note === WORDS_.saved, { name, clip, note: e.note, mode: e.mode, film: shot });
    } else check('flow: a browser that records no video has no Save the clip on the end screen', !d.clipBtn, d);
    // motion off, by the setting's own switch: the same shot ends the same duel with no replay, and the end screen offers it
    await home(page); await page.click('#title #settingsBtn'); await page.evaluate(() => __holdthat.showTab(document.querySelector('#settings #sMotion').closest('.set-pane').dataset.tab)); await page.click('#settings #sMotion button[data-v="0"]'); await page.click('#settings #settingsClose');
    const hit2 = await duelShot(page), ended2 = await until(page, () => __holdthat.state.mode === 'end'), f = await read(page);
    await page.click('#end #replayBtn'); const watched = await until(page, () => __holdthat.state.mode === 'replay');
    check('flow: with motion off the duel\'s last shot still plays its replay before the end screen (the owner: always), and Watch again plays it once more', hit2.mode !== 'play' && ended2 && f.plan && f.modes.some(isReplay) && f.modes.some(isEnd) && f.row && f.btn === WORDS_.again && watched, { hit2, ended2, ...f, watched });
    await page.context().close();
    // the page every other check gets: hold-that.replay stored as false
    const off = await open(url), hit3 = await duelShot(off), ended3 = await until(off, () => __holdthat.state.mode === 'end'), g = await read(off);
    check('flow: with hold-that.replay stored as false the end screen comes with no replay, though there was a last freeze to show, and offers it', g.stored === 'false' && hit3.mode !== 'play' && ended3 && g.plan && !g.modes.some(isReplay) && !g.mirror && g.player === 'own' && g.btn === WORDS_.watch, { hit3, ended3, ...g });
    await off.context().close(); await app.close();
  };
  if (process.env.ONLY === 'replay') return replayChecks();

  /* ---------- the title's showreel: a visit's first title plays clips of recorded battles behind the menu, then the ordinary battle. Every other page of these suites opens with it off ---------- */
  {
    const { reelClips, reelPicked, REEL_SHOTS, REEL_SECONDS } = await import('../src/client/reel.js'), { SHOWREEL } = await import('../src/sim/index.js'), CLIPS = reelPicked(reelClips(SHOWREEL)), ticksOf = i => CLIPS[i].to - CLIPS[i].from;
    // recorded in the page as it happens: the menu hidden while the page loads, and how many pictures had been drawn, and whether the battle was yet behind it, when it was shown
    const reveal = () => { try { if (localStorage.getItem('hold-that.modesPick') === null) localStorage.setItem('hold-that.modesPick', JSON.stringify({ mode: 'tdm' })); } catch { } document.addEventListener('DOMContentLoaded', () => { const t = document.getElementById('title'); window.__reveal = { hid: !t.classList.contains('ready') && getComputedStyle(t.querySelector('#startBtn')).visibility === 'hidden', drawn: null, lit: null };
      new MutationObserver(() => { if (__reveal.drawn === null && t.classList.contains('ready')) { __reveal.drawn = __holdthat.renderer.info.render.frame; __reveal.lit = t.classList.contains('lit'); } }).observe(t, { attributes: true, attributeFilter: ['class'] }); }); };
    // the reel's clips are all on the Sphere, so it plays only when the title's chosen map is the Sphere: these pages choose it (a team fight there), as a player who stepped the Map arrows to it has
    const onSphere = () => { try { if (localStorage.getItem('hold-that.modesPick') === null) localStorage.setItem('hold-that.modesPick', JSON.stringify({ mode: 'tdm' })); } catch { } }, sphere = u => u + (u.includes('?') ? '&' : '?') + 'map=sphere';
    const reelOn = page => until(page, () => { const r = __holdthat.reel; return r.playing && r.kind !== null; }, 60000);
    // the battle behind the title when no reel is on: nobody's seat, the slow orbit 46 m out at 70 degrees, the lens straight
    const ordinary = page => page.evaluate(() => { const b = __holdthat, c = b.camera, r = b.reel; return { playing: r.playing, clip: r.clip, kind: r.kind, mode: b.state.mode, attract: !!b.state.attract, fov: c.fov, out: +Math.hypot(c.position.x, c.position.z).toFixed(2), shifted: !!(c.view && c.view.enabled) }; });
    const isOrdinary = o => !o.playing && o.clip === -1 && o.kind === null && o.mode === 'title' && o.attract && o.fov === 70 && Math.abs(o.out - 46) < 0.01 && !o.shifted;
    const { app, url } = await serve(), page = await open(sphere(url), { reel: true, init: reveal });
    const on = await reelOn(page), first = await page.evaluate(() => { const b = __holdthat, r = b.reel; return { playing: r.playing, clip: r.clip, kind: r.kind, clips: r.clips.length, attract: !!b.state.attract, mode: b.state.mode, ready: document.getElementById('title').classList.contains('ready'), reveal: window.__reveal, gun: b.viewModel.visible }; });
    check('flow: a visit\'s first title plays the showreel behind the menu, on one of its clips and one of its shots', on && first.playing && first.mode === 'title' && first.attract && first.clips === CLIPS.length && Number.isInteger(first.clip) && first.clip >= 0 && first.clip < CLIPS.length && REEL_SHOTS.includes(first.kind), { on, ...first, reveal: undefined });
    // (the battle comes in with its second picture, which may be after the reel's first shot is set: waited for, then read)
    const lit = await until(page, () => document.getElementById('title').classList.contains('lit'), 30000);
    const painted = await page.evaluate(() => { const b = __holdthat.reel.times.boot; return { menuAt: b.menuAt ?? null, menuPainted: b.menuPainted ?? null, draw1At: b.draw1At ?? null, litAt: b.litAt ?? null }; });
    check('flow: the title\'s menu is hidden while the page loads, is shown before any picture of the battle behind it has been drawn, has been painted within 5 s of the page\'s start, and the battle comes in behind it afterwards', first.ready && !!first.reveal && first.reveal.hid && first.reveal.drawn === 0 && first.reveal.lit === false && typeof painted.menuPainted === 'number' && painted.menuPainted < 5000 && lit && painted.draw1At >= painted.menuPainted && painted.litAt >= painted.draw1At, { ...first.reveal, lit, ...painted });
    // Play, a real click, while the reel is on. What the page holds at the end of that click is recorded in it
    await page.evaluate(() => { const b = __holdthat; window.__reelWorld = b.world; document.getElementById('startBtn').addEventListener('click', () => { window.__played = { mode: b.state.mode, playing: b.reel.playing, attract: !!b.state.attract, own: b.world !== window.__reelWorld }; }); });
    await page.click('#title #startBtn'); const started = await until(page, () => ['intro', 'play'].includes(__holdthat.state.mode)); await intoPlay(page); await frames(page, 3);
    const drill = await page.evaluate(() => { const b = __holdthat, r = b.reel, c = b.camera; return { atClick: window.__played, mode: b.state.mode, battle: b.state.battle, map: b.world.map, training: !!b.state.training, playing: r.playing, clip: r.clip, kind: r.kind, shifted: !!(c.view && c.view.enabled), mine: !!b.player && b.world.soldiers.includes(b.player), reelWorld: b.world === window.__reelWorld, up: ['title', 'modes'].filter(id => !document.getElementById(id).hidden), gun: b.viewModel.visible }; });
    // (this player chose a team fight on the Sphere, the only map the reel plays on: Play is that fight)
    check('flow: Play during the showreel starts the chosen fight, a team fight on the Sphere, in that click and the reel is gone: no clip, no reel shot, the lens straight, and the world on screen is the fight\'s with your own suit in it',
      started && !!drill.atClick && ['intro', 'play'].includes(drill.atClick.mode) &&!drill.atClick.playing && !drill.atClick.attract && drill.atClick.own && drill.mode === 'play' && drill.battle === 'tdm' && drill.map === 'sphere' && !drill.training && !drill.playing && drill.clip === -1 && drill.kind === null && !drill.shifted && drill.mine && !drill.reelWorld && drill.up.length === 0, { started, ...drill });
    await page.keyboard.press('Escape'); await until(page, () => __holdthat.state.mode === 'pause'); await page.click('#pause #quitBtn'); const back = await until(page, () => __holdthat.state.mode === 'title'); await frames(page, 3);
    const later = await page.evaluate(() => ({ gun: __holdthat.viewModel.visible, attract: !!__holdthat.state.attract, playing: __holdthat.reel.playing }));
    // (drawn in the fight between the two, so "not drawn" is not a gun that is never drawn)
    check('flow: your own gun is drawn in the fight and not over a menu\'s battle, the reel\'s or a later title\'s', first.gun === false && drill.gun === true && back && later.attract && later.gun === false, { reel: first.gun, drill: drill.gun, back, later });

    // one clip at once, the clock held: the world behind the menu is that clip's recorded battle at its first tick
    // (the last of the clips the title plays, REEL_PLAY: the cut after it is the reel going round to its first)
    const N = CLIPS.length - 1, NEXT = (N + 1) % CLIPS.length;
    const jumped = await page.evaluate(n => { const b = __holdthat; b.setManual(true); return { none: b.reel.jump(99), did: b.reel.jump(n) }; }, N); await frames(page, 3);
    const world = () => page.evaluate(() => { const b = __holdthat, r = b.reel, w = b.world; return { playing: r.playing, clip: r.clip, kind: r.kind, on: r.on, seed: w.seed, map: w.map, tick: w.tick, suits: w.soldiers.length, star: r.playing ? !!w.soldiers[r.clips[r.clip].star] : false, pilots: w.pilots.length }; });
    const isClip = (w, i) => w.playing && w.clip === i && w.seed === CLIPS[i].seed && w.map === CLIPS[i].config.map && w.tick === CLIPS[i].from && w.star && w.pilots === 0;
    const at = await world();
    check(`flow: jump(${N}) puts clip ${N} behind the menu: its battle's seed and room at the clip's first tick with its star in it, on a reel shot, and a clip that is not there is refused`, jumped.none === false && jumped.did === true && isClip(at, N) && REEL_SHOTS.includes(at.kind), { jumped, at, want: { seed: CLIPS[N].seed, map: CLIPS[N].config.map, tick: CLIPS[N].from } });
    // the cut: the clip is stepped to its last tick but one, every frame from there is timed in the page (the first gap is left out: it holds the step itself, from a frame begun while it ran), and one more tick ends the clip. The next clip's world is made ready a slice a frame
    await page.evaluate(() => { const b = __holdthat, r = b.reel; b.step(r.clips[r.clip].to - r.tick - 1); window.__gaps = []; let last = 0, n = 0; const f = t => { if (!window.__gaps) return; if (last && n++) __gaps.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
    const ready = await until(page, () => __holdthat.reel.ready, 60000); await page.evaluate(() => __holdthat.step(1));
    const cut = await until(page, n => __holdthat.reel.clip === n, 60000, NEXT); await frames(page, 5);
    const after = await world(), pace = await page.evaluate(() => { const g = window.__gaps, s = [...g].sort((a, b) => a - b), cuts = __holdthat.reel.times.cuts; window.__gaps = null; return { frames: g.length, worst: Math.round(s[s.length - 1]), usual: Math.round(s[s.length >> 1]), cut: cuts[cuts.length - 1] }; });
    check(`flow: when clip ${N} ends the reel cuts to clip ${NEXT}: another battle's world at that clip's first tick, the title still up`, ready && cut && isClip(after, NEXT) && after.seed !== at.seed && await page.evaluate(() => __holdthat.state.mode === 'title' && !document.getElementById('title').hidden), { ready, cut, after, want: { seed: CLIPS[NEXT].seed, tick: CLIPS[NEXT].from } });
    // (a second, or five of this machine's usual frames where it draws slowly: software rendering is a few frames a second)
    check('flow: the page keeps drawing through the cut: no frame while the next clip is made ready, at the cut or after it takes over 300 ms on a page whose usual frame is under 25 (drawn in software: a second, or five usual frames)', cut && pace.frames >= 5 && pace.worst <= (pace.usual < 25 ? 300 : Math.max(1000, 5 * pace.usual)), pace);
    // three minutes of reel, clip after clip with the clock held: the clip that is on when they pass plays out, and the ordinary battle follows it
    const shown = [N, NEXT]; let ended = false;
    for (let k = 0; k < 20 && !ended; k++) {
      const was = shown[shown.length - 1];
      await page.evaluate(() => { const b = __holdthat, r = b.reel; b.step(Math.max(0, r.clips[r.clip].to - r.tick)); });
      await until(page, was => !__holdthat.reel.playing || __holdthat.reel.clip !== was, 90000, was);
      const r = await page.evaluate(() => ({ playing: __holdthat.reel.playing, clip: __holdthat.reel.clip }));
      if (!r.playing) ended = true; else if (r.clip === was) break; else shown.push(r.clip);
    }
    await frames(page, 3); const total = shown.reduce((s, i) => s + ticksOf(i), 0), calm = await ordinary(page);
    check(`flow: the showreel fills ${REEL_SECONDS} seconds of title and no more than the clip they end in, and then the title is on the ordinary battle with its slow orbit at 70 degrees`, ended && total >= REEL_SECONDS * 60 && total - ticksOf(shown[shown.length - 1]) < REEL_SECONDS * 60 && isOrdinary(calm), { ended, shown, seconds: +(total / 60).toFixed(1), calm });
    await page.context().close();
    // less motion asked for, by the system: a reel that is playing gives way to the ordinary battle, and a title opened so never starts one
    const quiet = await open(sphere(url), { reel: true, init: onSphere }), played = await reelOn(quiet);
    await quiet.emulateMedia({ reducedMotion: 'reduce' }); const gave = await until(quiet, () => !__holdthat.reel.playing, 30000); await frames(quiet, 3); const then = await ordinary(quiet);
    await quiet.reload(); await quiet.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title' && document.getElementById('title').classList.contains('ready'), null, { polling: 250, timeout: 90000 }); await frames(quiet, 5);
    const opened = await ordinary(quiet), never = await quiet.evaluate(() => __holdthat.reel.times.boot.clip === undefined && __holdthat.reel.times.cuts.length === 0);
    check('flow: with reduced motion the showreel gives way to the ordinary battle with its slow orbit at 70 degrees, and a title opened so plays no clip at all', played && gave && isOrdinary(then) && isOrdinary(opened) && never, { played, gave, then, opened, never });
    await quiet.context().close();
    // a visitor whose map is not the Sphere (a new player's is the Hull) gets no reel: the battle behind the title is the one Play starts, on that map, from the first picture
    const hull = await open(url, { reel: true }); await frames(hull, 30); const onHull = await hull.evaluate(() => { const b = __holdthat; return { map: b.world.map, playing: b.reel.playing, clip: b.reel.clip, attract: !!b.state.attract, shown: document.getElementById('chooseMap').textContent }; });
    check('flow: a visitor on another map than the Sphere gets no showreel, and the battle behind the title is on the map the chooser names', onHull.map !== 'sphere' && !onHull.playing && onHull.clip === -1 && onHull.attract && onHull.shown === (await import('../src/sim/index.js')).MAPS[onHull.map], onHull);
    await hull.context().close(); await app.close();
  }
  if (process.env.ONLY === 'reel') return;

  /* ---------- the title's menu: Play is a battle at once, Modes holds the rest, and a new player's first Play is the first flight ---------- */
  {
    const { app, url } = await serve(), page = await open(url);
    const up = ids => page.evaluate(ids => ids.filter(id => !document.getElementById(id).hidden), ids);
    // the desktop app's update note. In a browser there is no app: one stands in for it here, the note is given the app's states by the hook, and the press is a real click
    { const note = () => page.evaluate(() => { const q = id => document.querySelector('#title #' + id); return { box: !q('updateBox').hidden, text: q('updateNote').textContent, btn: q('updateBtn').hidden ? null : q('updateBtn').textContent, live: q('updateNote').getAttribute('aria-live') }; });
      const none = await note(); await page.evaluate(() => { window.__asked = 0; window.holdthatDesktop = { getUpdate: () => { window.__asked++; return new Promise((ok, no) => { window.__answer = ok; window.__refuse = no; }); } }; __holdthat.updateNote({ version: '9.9.9', state: 'out' }); });
      const out = await note(); await page.click('#title #updateBtn'); const pressed = await note(), asked = await page.evaluate(() => window.__asked);
      await page.evaluate(() => __holdthat.updateNote({ version: '9.9.9', state: 'fetching', percent: 40 })); const at40 = await note();
      await page.evaluate(() => window.__refuse(new Error('no'))); await wait(100); const failed = await note();
      await page.click('#title #updateBtn'); await page.evaluate(() => window.__answer({ version: '9.9.9', state: 'out' })); await wait(100); const declined = await note();
      await page.evaluate(() => __holdthat.updateNote({ version: '9.9.9', state: 'ready' })); const ready = await note(); await page.evaluate(() => { __holdthat.updateNote(null); delete window.holdthatDesktop; });
      check('flow: the update note is hidden with no app; a version that is out has an Update button, the press asks the app once and says Fetching with no button, the percent is not read out again, a fetch that fails offers Try again, a press the app does nothing with puts the button back, and a fetched version says it installs on closing',
        !none.box && out.box && /9\.9\.9 is out/.test(out.text) && out.btn === 'Update' && asked === 1 && /^Fetching version 9\.9\.9\.$/.test(pressed.text) && pressed.btn === null && pressed.live === 'polite' && /40%/.test(at40.text) && at40.live === 'off' && /not fetched/.test(failed.text) && failed.btn === 'Try again' && failed.live === 'polite' && /is out/.test(declined.text) && declined.btn === 'Update' && /installs when you close/.test(ready.text) && ready.btn === null && !(await note()).box,
        { none, out, pressed, asked, at40, failed, declined, ready }); }
    await page.click('#title #startBtn'); const started = await until(page, () => ['intro', 'play'].includes(__holdthat.state.mode));
    const sidesOf = () => { const w = __holdthat.world; return [0, 1].map(s => w.soldiers.filter(m => m.army.side === s && !m.dormant).length); };
    const onPlay = await page.evaluate(() => { const b = __holdthat, w = b.world; return { mode: b.state.mode, battle: b.state.battle, arena: w.arena || null, map: w.map, arms: w.arms, training: !!b.state.training, attract: !!b.state.attract }; }), over = await up(['title', 'modes']), playSides = await page.evaluate(sidesOf);
    // what the key did is noted in the page as it is pressed (the mode before the game's own listener and after it); the battle running is then waited for itself: a new battle's first frames, drawn in software
    // beside this suite's own server, took over the eight seconds this had, with the key long taken
    await page.evaluate(() => { const k = window.__key = {}; addEventListener('keydown', e => { k.before = __holdthat.state.mode; }, true); addEventListener('keydown', e => { k.code = e.code; k.after = __holdthat.state.mode; }); });
    await page.keyboard.press('Enter'); const key = await page.evaluate(() => window.__key), running = await until(page, () => __holdthat.state.mode === 'play' && __holdthat.world.time > 0.2, 60000);
    check('flow: Play on the title, with nothing set up on Modes, starts the Hull at once: a team fight on the Hull with mixed arms, four against four, with no menu over it, and a key skips its intro card into a running battle', started && onPlay.arena === 'tdm' && onPlay.map === 'hull' && onPlay.arms === 'mixed' && playSides.join() === '4,4' && !onPlay.training && !onPlay.attract && over.length === 0 && key.after === 'play' && running && (await up(['title', 'modes', 'introcard'])).length === 0, { started, onPlay, playSides, over, key, running, now: await page.evaluate(() => ({ mode: __holdthat.state.mode, time: +__holdthat.world.time.toFixed(2) })) });
    await page.keyboard.press('Escape'); await until(page, () => __holdthat.state.mode === 'pause'); await page.click('#pause #quitBtn'); await until(page, () => __holdthat.state.mode === 'title');
    await page.click('#title #modesBtn'); const modesUp = await until(page, () => __holdthat.state.mode === 'modes') && (await up(['title', 'modes'])).join() === 'modes';
    const cards = await page.evaluate(() => [...document.querySelectorAll('#modes #modeCards [data-v]')].map(c => c.dataset.v));
    const steppers = () => document.querySelectorAll('#modes #modesTeams .stepper').length;
    const holds = await page.evaluate(() => ({ picked: document.querySelector('#modes #modeCards [aria-checked="true"]').dataset.v, rows: document.querySelectorAll('#modes #modesTeams .trow').length, there: ['modeCards', 'modesTeams', 'modeRooms', 'modeArms', 'modesBots', 'modesStart'].filter(id => document.querySelector('#modes #' + id).getClientRects().length > 0), gone: ['battleChips', 'diffNote', 'modesStandings', 'standings', 'modesMore', 'modesMineRow', 'modeMine'].filter(id => document.getElementById(id)), lit: document.activeElement.id })), sized = await page.evaluate(steppers);
    await page.click('#modes #modeCards [data-v="duel"]'); const stays = await page.evaluate(() => ({ mode: __holdthat.state.mode, pick: __holdthat.modesPick.mode, sides: document.querySelectorAll('#modes #modesSide [data-v]').length })), fixed = await page.evaluate(steppers);
    await page.click('#modes #modeCards [data-v="hull"]'); await page.click('#modes #modesBack'); const back = await until(page, () => __holdthat.state.mode === 'title') && (await up(['title', 'modes'])).join() === 'title';
    check('flow: Modes is one screen, opened on the Hull: a card for every mode with the Hull first and the armies last, the two sides with a minus and a plus each, the rooms, the arms, the bots and Start, lit, and no drill ladder or standings; picking the duel stays on it, takes the minus and plus away and gives a side to pick, and Back returns to the title', modesUp && cards.join() === MODE_IDS.join() && cards[0] === 'hull' && cards[cards.length - 1] === 'army' && holds.picked === 'hull' && holds.rows === 2 && sized === 2 && holds.there.length === 6 && holds.gone.length === 0 && holds.lit === 'modesStart' && stays.mode === 'modes' && stays.pick === 'duel' && fixed === 0 && stays.sides === 2 && back, { modesUp, cards, holds, sized, stays, fixed, back });
    // each card starts the fight it shows: the card, the room and the arms lit on the screen are read just before Start, the world just after
    // (Start is a real click, and it locks the pointer: the lock is given back with the battle, or the next click lands nowhere)
    const fights = {}, home = async () => { await page.evaluate(() => { document.exitPointerLock(); __holdthat.toTitle(); }); await until(page, () => __holdthat.state.mode === 'title' && !document.pointerLockElement); };
    for (const id of MODE_IDS) {
      await page.click('#title #modesBtn'); await page.click(`#modes #modeCards [data-v="${id}"]`);
      const lit = await page.evaluate(() => { const on = id => document.querySelector(`#modes #${id} [aria-checked="true"]`).dataset.v; return { card: on('modeCards'), map: on('modeRooms'), arms: on('modeArms') }; });
      await page.click('#modes #modesStart'); const began = await until(page, () => ['intro', 'play'].includes(__holdthat.state.mode) && !__holdthat.state.attract);
      const got = await page.evaluate(() => { const b = __holdthat, w = b.world; return { arena: w.arena || null, drill: b.state.battle, map: w.map, arms: w.arms }; });
      fights[id] = { ok: began && lit.card === id && got.arena === (id === 'army' || id === 'command' ? null : id === 'hull' ? 'tdm' : id) && (id !== 'army' || got.drill === 0) && got.map === lit.map && got.arms === lit.arms && (id !== 'hull' || (got.map === 'hull' && got.arms === 'mixed')), lit, got };
      await home();
    }
    check('flow: each mode card starts the fight it shows, in the room and with the arms lit on the screen: the Hull as a team fight on the Hull with mixed arms, the fights of the rules, the Command Range, and the armies', Object.keys(fights).length === MODE_IDS.length && Object.values(fights).every(f => f.ok), fights);
    // the size of a side, on a team fight's card: real clicks on its minus and plus, the number beside them read off the screen, the world read after Start
    const size = side => page.evaluate(side => { const st = document.querySelector(`#modes #modesTeams .stepper[data-side="${side}"]`); return { n: +st.querySelector('b').textContent, figures: st.closest('.trow').querySelectorAll('svg.tpic g, svg.tpic circle').length > 0, minusOff: st.querySelector('[data-d="-1"]').disabled, plusOff: st.querySelector('[data-d="1"]').disabled }; }, side);
    const minus = '#modes #modesTeams .stepper[data-side="0"] [data-d="-1"]', plus = '#modes #modesTeams .stepper[data-side="0"] [data-d="1"]';
    await page.click('#title #modesBtn'); await page.click('#modes #modeCards [data-v="tdm"]'); const was = await size(0); await page.click(minus); const less = await size(0);
    await page.click('#modes #modesStart'); await until(page, () => ['intro', 'play'].includes(__holdthat.state.mode) && !__holdthat.state.attract); const threes = await page.evaluate(sidesOf); await home();
    check('flow: minus on your side of a team fight takes one soldier off at the first press, and Start makes that world: three against four', was.n === 4 && less.n === 3 && threes.join() === '3,4', { was, less, threes });
    await page.click('#title #modesBtn'); await page.click(minus); await page.click(minus); const least = await size(0); for (let i = 0; i < 3; i++) await page.click(plus); const again = await size(0); await page.click('#modes #modesBack');
    check('flow: at one soldier a side\'s minus is off and its plus is not, and three presses of plus make it four again', least.n === 1 && least.minusOff && !least.plusOff && again.n === 4 && !again.minusOff, { least, again });
    // what is drawn in your hand is what you carry, in the intro (it used to be the flash gun, whatever you carried) and on the first picture of play.
    // Read off the first-person model: the right glove's group holds the flash gun, the M24 and a grenade, in that order (render.js vmGun, found by its name); a sword is the ice blade's group (render.js vmSword)
    const inHand = () => { const vm = __holdthat.viewModel, [flash, rifle, nade] = vm.getObjectByName('vmGun').children, blades = []; vm.traverse(o => { if (o.userData.ice) blades.push(o); });
      const seen = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }; return seen(flash) ? 'gun' : seen(rifle) ? 'm24' : seen(nade) ? 'grenade' : blades.some(seen) ? 'blade' : null; };
    const hands = {};
    for (const [arms, want] of [['guns', 'gun'], ['blades', 'blade'], ['sniper', 'm24']]) {
      await page.evaluate(() => __holdthat.openModes({ mode: 'tdm', side: 0 })); await page.click(`#modes #modeArms [data-v="${arms}"]`); await page.click('#modes #modesStart');
      await until(page, () => __holdthat.state.mode === 'intro'); await frames(page, 2); const intro = await page.evaluate(inHand), during = await page.evaluate(() => __holdthat.state.mode);
      await page.keyboard.press('Enter'); await until(page, () => __holdthat.state.mode === 'play'); await frames(page, 1); const play = await page.evaluate(inHand), carried = await page.evaluate(() => __holdthat.player.hand);
      hands[arms] = { ok: during === 'intro' && intro === want && play === want && carried === want, during, intro, play, carried };
      await home();
    }
    check('flow: the weapon drawn in your hand is the one the arms give you, in the intro and on the first picture of play: the gun, the blade, the M24', Object.values(hands).every(h => h.ok), hands);
    await page.context().close();
    // a browser with nothing stored: the only page in these suites that has not flown (tools/e2e-lib.cjs flownPlayers)
    const fresh = await open(url, { newPlayer: true });
    const stored = await fresh.evaluate(() => localStorage.getItem('hold-that.flown'));
    await fresh.click('#title #startBtn'); const flying = await until(fresh, () => __holdthat.state.mode === 'play' && !!__holdthat.state.training, 120000);
    const flight = await fresh.evaluate(() => { const b = __holdthat, pips = [...document.querySelectorAll('#prompt #promptPips i')]; return { training: !!b.state.training, first: b.tutorial.first, step: b.tutorial.step, steps: b.tutorial.steps.length, prompt: !document.getElementById('prompt').hidden, title: document.getElementById('promptT').textContent, pips: pips.length, now: pips.findIndex(e => e.classList.contains('now')), skip: document.querySelector('#prompt #promptSkip')?.textContent }; });
    await fresh.keyboard.press('Enter'); const drill = await until(fresh, () => __holdthat.state.mode === 'play' && !__holdthat.state.training);
    const after = await fresh.evaluate(() => { const b = __holdthat, w = b.world; return { battle: b.state.battle, arena: w.arena || null, map: w.map, arms: w.arms, sides: [0, 1].map(s => w.soldiers.filter(m => m.army.side === s && !m.dormant).length).join(), flown: b.store.get('flown', false), prompt: !document.getElementById('prompt').hidden, up: ['title', 'modes', 'end', 'introcard'].filter(id => !document.getElementById(id).hidden) }; });
    const runs = await until(fresh, () => __holdthat.world.time > 0.2);
    check('flow: a new player\'s Play is the first flight, showing step 1 of 5 with Skip on Enter; Skip hands over into the Hull, mixed arms, four against four, running with no title, menu or intro card, and the flight is never Play\'s again', stored === null && flying && flight.training && flight.first && flight.step === 0 && flight.steps === 5 && flight.prompt && flight.title === 'Look around' && flight.pips === 5 && flight.now === 0 && /Skip/.test(flight.skip || '') && /Enter/.test(flight.skip || '') && drill && after.arena === 'tdm' && after.map === 'hull' && after.arms === 'mixed' && after.sides === '4,4' && after.flown === true && !after.prompt && after.up.length === 0 && runs, { stored, flying, flight, drill, after, runs });
    await fresh.context().close(); await app.close();
  }

  /* ---------- the title's Giants: a fight at once, its menu after the first death and from the pause screen, a room with gravity picked and started from it, left by Esc and Leave, and the title as it was ---------- */
  {
    const { app, url } = await serve(), page = await open(url);
    const intoPlay = async () => { await until(page, () => ['intro', 'play'].includes(__holdthat.state.mode), 60000); await page.evaluate(() => __holdthat.skipIntro()); return until(page, () => __holdthat.state.mode === 'play', 30000); };
    const read = () => page.evaluate(() => { const b = __holdthat, w = b.world, side = s => w.soldiers.filter(m => m.army.side === s && !m.dormant).length;
      return { mode: b.state.mode, map: w.map, arena: w.arena || null, g: w.gravity, giants: (w.giants || []).length, arms: w.arms, lines: w.lines, swing: w.swing, sides: [side(0), side(1)], tune: b.tune.values(), grav: document.body.classList.contains('grav'), title: !document.getElementById('title').hidden }; });
    const leave = async () => { await page.keyboard.press('Escape'); await until(page, () => __holdthat.state.mode === 'pause'); const tune = await page.evaluate(() => __holdthat.tune.ok()); await page.click('#pause #quitBtn'); await until(page, () => __holdthat.state.mode === 'title'); return tune; };
    const menuUp = () => until(page, () => __holdthat.state.mode === 'giants' && !document.getElementById('giants').hidden && document.getElementById('title').hidden, 20000);
    // the menu as a player reaches it after the first death: Giants starts the fight picked last, and its pause screen has Change the hunt
    // (a fight that is no ambush opens on its intro card, and any key there, Esc too, only skips the card: on a slow runner the card outlasted a wait for play, and Esc never paused)
    const toMenu = async () => { await page.evaluate(() => document.getElementById('giantsBtn').click()); await intoPlay(); await page.keyboard.press('Escape'); await until(page, () => __holdthat.state.mode === 'pause'); await page.click('#pause #pauseGiants'); return menuUp(); };
    // the title's Giants is a fight at once: nothing is picked and no screen stands between. The menu comes after the pilot's first death (here the pilot is stood at the feet of the nearest giant until it has put him Out, the clock stepped by hand: tools/e2e-lib.cjs outByGiant)
    await page.evaluate(() => document.getElementById('giantsBtn').click()); const atOnce = await until(page, () => __holdthat.state.mode === 'play', 60000);
    const first = await page.evaluate(() => { const b = __holdthat, w = b.world; b.setManual(true); return { map: w.map, arena: w.arena, ambush: w.ambush, g: w.gravity, giants: (w.giants || []).length, ours: w.soldiers.filter(m => m.army.side === 0 && !m.dormant).length, fury: b.tune.values().fury,
      up: ['title', 'modes', 'pause', 'end', 'settings', 'mp', 'giants', 'help', 'news', 'introcard'].filter(id => !document.getElementById(id).hidden) }; });
    const died = await page.evaluate(outByGiant); await page.evaluate(() => __holdthat.setManual(false));
    const shown = await menuUp();
    check('giants: the title\'s Giants starts a fight at once, alone in the forest with the giants in ambush at their worst and no screen over it, and the menu comes up after the pilot\'s first death', atOnce && first.map === 'forest' && first.arena === 'hunt' && first.ambush === true && first.g > 0 && first.giants > 0 && first.ours === 1 && first.fury === 2 && first.up.length === 0 && died.out && !died.menuYet && shown, { atOnce, first, died, shown });
    const cards = await page.evaluate(() => [...document.querySelectorAll('#giants .field-card')].map(c => c.dataset.map + (c.querySelector('svg') ? ':pic' : '')));
    await page.keyboard.press('Escape'); const kept = await until(page, () => __holdthat.state.mode === 'play' && document.getElementById('giants').hidden);
    await page.keyboard.press('Escape'); await until(page, () => __holdthat.state.mode === 'pause'); await page.click('#pause #pauseGiants'); await menuUp(); await page.click('#giants #giantsBack'); const escBack = kept && await until(page, () => __holdthat.state.mode === 'title' && !document.getElementById('title').hidden);
    const reopened = await toMenu();
    check('giants: the menu has its three rooms, each with a picture, Esc keeps fighting, Back goes to the title, and from then on a fight\'s pause screen opens it with Change the hunt', cards.join() === 'forest:pic,wilds:pic,deepwood:pic' && escBack && reopened, { cards, escBack, reopened });
    // a hunt in the forest, the giants at their worst and the bots harder: the world is the workbench's (gravity, one sword, the real swing, ropes) and the panel holds the choice
    await page.click('#giants .field-card[data-map="forest"]'); await page.click('#giantsMode button[data-v="hunt"]'); await page.click('#giantsFury button[data-v="2"]'); await page.click('#giantsBots button[data-v="2"]');
    await page.click('#giants #giantsLaunch'); const played = await intoPlay(); const hunt = await read(); const tuned = await leave(); const after = await read();
    check('giants: a hunt in the forest started from the menus has gravity, giants, one sword, the real swing and ropes, the fury and the bots as picked, and the tuning used in it; Leave is the title again, weightless with no giant left and no hunt behind it', played && hunt.map === 'forest' && hunt.arena === 'hunt' && hunt.g > 0 && hunt.giants > 0 && hunt.arms === 'blades' && hunt.swing && hunt.lines && hunt.grav && hunt.sides.join() === `${FIELD_MODES.hunt.team},0` && hunt.tune.fury === 2 && hunt.tune.botsK === 2 && tuned && after.title && after.g === 0 && after.giants === 0 && !after.grav && after.arena !== 'hunt', { played, hunt, tuned, after });
    // a duel in the deepwood: the clock runs out, Play again builds the same room, and Leave is the title again
    await toMenu(); await page.click('#giants .field-card[data-map="deepwood"]'); await page.click('#giantsMode button[data-v="duel"]');
    await page.click('#giants #giantsLaunch'); const played2 = await intoPlay(); const duel = await read();
    await page.evaluate(() => { const w = __holdthat.world; w.time = w.def.timeLimit + 1; }); const ended = await shows(page, 'end', 30000);
    await page.click('#end #retryBtn'); const again = await intoPlay() && await read(); await leave(); const after2 = await read();
    check('giants: a duel in the deepwood has gravity, giants and one against one; Play again builds the deepwood duel again, and Leave is the weightless title', played2 && duel.map === 'deepwood' && duel.arena === 'duel' && duel.g > 0 && duel.giants === fieldGiants('deepwood') && duel.sides.join() === '1,1' && duel.arms === 'blades' && ended && again && again.map === 'deepwood' && again.arena === 'duel' && after2.title && after2.g === 0 && after2.giants === 0, { duel, ended, again, after2 });
    // No giants: disabled with the hunt picked; picked for a duel in the forest, the started world has no giants in it
    await toMenu(); await page.click('#giants .field-card[data-map="forest"]'); await page.click('#giantsMode button[data-v="hunt"]');
    const huntNone = await page.evaluate(() => { const b = document.querySelector('#giants #giantsFury button[data-v="none"]'); return { there: !!b, disabled: !!(b && b.disabled), line: document.querySelector('#giants #giantsFuryLine').textContent }; });
    await page.click('#giantsMode button[data-v="duel"]'); await page.click('#giantsFury button[data-v="none"]');
    const pressed = await page.evaluate(() => document.querySelector('#giants #giantsFury button[data-v="none"]').getAttribute('aria-pressed') === 'true');
    await page.click('#giants #giantsLaunch'); const played3 = await intoPlay(); const bare = await read(); await leave();
    check('giants: with the hunt picked the menu says why No giants is disabled: a hunt needs giants', /hunt needs giants/.test(huntNone.line), huntNone.line);
    check('giants: No giants is disabled with the hunt picked; picked for a duel in the forest, the duel starts with no giants', huntNone.there && huntNone.disabled && pressed && played3 && bare.map === 'forest' && bare.arena === 'duel' && bare.g > 0 && bare.giants === 0 && bare.sides.join() === '1,1', { huntNone, pressed, bare });
    await page.context().close(); await app.close();
  }

  /* ---------- the tuning: a forest battle of your own is tuned from the F2 panel, its sets folded at the panel's foot; a weightless one opens the same panel, where only the Shield card is used ---------- */
  {
    const { app, url } = await serve(), page = await open(url), panel = () => page.evaluate(() => !document.getElementById('tune').hidden);
    const forest = async () => { await page.evaluate(() => { const b = __holdthat; b.startBattle('duel', { side: 0, map: 'forest' }); b.skipIntro(); b.setManual(true); }); await until(page, () => __holdthat.state.mode === 'play'); };
    const sets = async () => { if (!(await page.evaluate(() => document.getElementById('tuneSets').open))) await page.click('#tune #tuneSets summary'); };
    await forest(); await page.keyboard.press('F2'); await until(page, () => !document.getElementById('tune').hidden && !!document.querySelector('#tune label[data-k="g"]'));
    const offered = await page.evaluate(() => ({ on: __holdthat.tune.ok(), here: !!document.querySelector('#tune #tuneDock label[data-k="g"]'), settings: !document.querySelector('#settings label[data-k]') }));
    // gravity's slider, moved as a hand moves it: the running world's number changes at once
    await page.evaluate(() => { const i = document.querySelector('#tune label[data-k="g"] input'); i.value = 18; i.dispatchEvent(new Event('input', { bubbles: true })); });
    const moved = await page.evaluate(() => ({ g: __holdthat.world.gravity, out: document.querySelector('#tune label[data-k="g"] output').textContent, set: document.querySelector('#tune label[data-k="g"]').classList.contains('set'), say: document.querySelector('#tune .tune-card[data-card="fall"] .say').textContent }));
    check('tune: in a forest battle F2 opens the tuning (Settings has none); gravity\'s slider changes the running world at once and says it in words', offered.on && offered.here && offered.settings && moved.g === 18 && /x as built/.test(moved.out) && moved.set && /^A 20 m fall takes/.test(moved.say), { offered, moved });
    await sets(); await page.click('#tune .ptile[data-id="b:brutal"]'); const brutal = await page.evaluate(() => ({ v: __holdthat.tune.values(), g: __holdthat.world.gravity }));
    check('tune: the Brutal tile puts its own gravity, stagger speed, tank and bot level in force', brutal.g === BRUTAL.g && brutal.v.hurt === BRUTAL.hurt && brutal.v.gas === BRUTAL.gas && brutal.v.botsC === BRUTAL.botsC, { v: brutal.v, g: brutal.g, BRUTAL });
    await page.fill('#tuneName', 'Heavy check'); await page.click('#tuneSave');
    await page.reload(); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    const fresh = await page.evaluate(() => __holdthat.tune.values().hurt);
    // made the default, a saved set is what the next battle of your own starts with, and what a reload loads
    await forest(); await page.keyboard.press('F2'); await until(page, () => !document.getElementById('tune').hidden); await sets(); const listed = await page.evaluate(() => document.getElementById('presetTiles').textContent);
    await page.click('#tune .ptile[data-id="s:Heavy check"]'); await page.click('#presetDefault'); await page.keyboard.press('F2');
    await page.reload(); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    await forest(); const back = await page.evaluate(() => ({ g: __holdthat.world.gravity, gas: __holdthat.tune.values().gas, star: null }));
    await page.keyboard.press('F2'); const docked = await until(page, () => !document.getElementById('tune').hidden && !!document.querySelector('#tune label[data-k="g"]'));
    check('tune: a reload puts the rules\' own numbers back; a saved set is a tile, and made the default (★) it is what a reload and the next forest battle start with; F2 opens the cards beside the battle', fresh === GRAV.hurt && /Heavy check/.test(listed) && back.g === BRUTAL.g && back.gas === BRUTAL.gas && docked, { fresh, listed: listed.slice(0, 80), back, docked });
    // As built made the default again: the rules' own from the next reload
    await sets(); await page.click('#tune .ptile[data-id="b:built"]'); await page.click('#presetDefault');
    await page.keyboard.press('F2'); const shut = !(await panel());
    // a weightless battle: F2 opens the panel on the Shield card, the one card used there. A slider is moved with its own arrow key, and the page's copy of the rules is read back
    const { TUCK, SHOT } = await import('../src/sim/index.js'), { WORDS } = await import('../src/client/words.js'), near = (a, b) => Math.abs(a - b) < 1e-9;
    const nudge = async k => { await page.focus(`#tune label[data-k="${k}"] input`); await page.keyboard.press('ArrowRight'); return page.evaluate(k => +document.querySelector(`#tune label[data-k="${k}"] input`).value, k); };
    await page.evaluate(() => { const b = __holdthat; b.startBattle('duel', { side: 0 }); b.skipIntro(); b.setManual(true); }); await until(page, () => __holdthat.state.mode === 'play');
    await page.keyboard.press('F2'); const openW = await until(page, () => !!document.querySelector('#tune:not([hidden]) .tune-card.open[data-card="tuck"]'), 5000);
    const shoveAt = openW ? await nudge('shotKick') : null;
    const shield = await page.evaluate(() => { const c = document.querySelector('#tune .tune-card[data-card="tuck"]'); return { g: __holdthat.world.gravity, shove: __holdthat.C.SHOT.kick, off: !c || c.classList.contains('off'), struck: !!document.querySelector('#tune .tune-tabs button[data-c="tuck"].off') }; });
    check('tune: in a weightless battle F2 opens the panel on the Shield card, which is on, and its Kick slider moved by its arrow key changes the rules\' own number at once', shut && openW && shield.g === 0 && !shield.off && !shield.struck && near(shoveAt, SHOT.kick + 0.1) && near(shield.shove, shoveAt), { shut, openW, shoveAt, shield, built: TUCK.shove });
    // the other cards are struck through and say they are not used; their sliders still move and write nothing: a cut's number and the tank stay the rules' own
    let cutAt = null, gasAt = null;
    if (openW) { await page.click('#tune .tune-tabs button[data-c="swords"]'); cutAt = await nudge('giantCut'); await page.click('#tune .tune-tabs button[data-c="gas"]'); gasAt = await nudge('gas'); await page.click('#tune .tune-tabs button[data-c="swords"]'); }
    const unused = await page.evaluate(() => { const b = __holdthat, c = document.querySelector('#tune .tune-card[data-card="swords"]'), n = c && c.querySelector('.tc-off'), v = b.tune.values();
      return { off: !!c && c.classList.contains('off'), struck: !!document.querySelector('#tune .tune-tabs button[data-c="swords"].off'), note: n && !n.hidden && n.offsetHeight > 0 ? n.textContent : null, cut: b.C.GRAV.giantCut, hurt: b.C.GRAV.hurt, gas: b.C.GRAV.gas, now: { hurt: v.hurt, gas: v.gas } }; });
    check('tune: in a weightless battle the Swords card is struck through and says it is not used, sliders moved on it and on Gas write nothing, and the rules\' own neck cut and tank stay in force', unused.off && unused.struck && unused.note === WORDS.feel.cardOff && near(cutAt, GRAV.giantCut + 0.5) && unused.cut === GRAV.giantCut && gasAt > GRAV.gas && unused.hurt === GRAV.hurt && unused.gas === GRAV.gas && unused.now.hurt === GRAV.hurt && unused.now.gas === GRAV.gas, { cutAt, gasAt, unused });
    await page.context().close();
    // a lesson is not a battle to tune: F2 there opens nothing, and the lesson's card is as it was. Practice is: the panel opens
    const lesson = async (pg, btns) => { for (const b of btns) await pg.click(b);
      await until(pg, () => ['intro', 'play'].includes(__holdthat.state.mode)); await pg.evaluate(() => { __holdthat.skipIntro(); __holdthat.setManual(true); }); await until(pg, () => __holdthat.state.mode === 'play' && (__holdthat.state.practice || !!document.getElementById('prompt').textContent));
      const card = () => pg.evaluate(() => { const p = document.getElementById('prompt'), r = p.getBoundingClientRect(), at = document.elementFromPoint(r.right - 4, r.top + r.height / 2); return { text: p.hidden ? '' : p.textContent, right: Math.round(r.right), covered: !!at && !!at.closest('#tune') }; }), before = await card();
      await pg.keyboard.press('F2'); await frames(pg, 3); await pg.keyboard.press('ArrowRight');
      const after = await card(), st = await pg.evaluate(() => ({ training: __holdthat.state.training, practice: __holdthat.state.practice, panel: !document.getElementById('tune').hidden, mode: __holdthat.state.mode, paused: !!__holdthat.state.paused, shove: __holdthat.C.SHOT.kick }));
      return { before, after, ...st }; };
    const shutIn = l => l.training && !l.practice && !l.panel && l.mode === 'play' && !l.paused && !!l.before.text && l.after.text === l.before.text && l.after.right === l.before.right && !l.after.covered && l.shove === SHOT.kick;
    const fresh1 = await open(url, { newPlayer: true }), first = await lesson(fresh1, ['#title #startBtn']); await fresh1.context().close();
    let flown = await open(url); const full = await lesson(flown, ['#title #trainMenu', '#title #trainBtn']);
    // (a page of its own: the lesson's real click holds the pointer, and the next click on that page's menu lands where it was held)
    await flown.context().close(); flown = await open(url);
    const prac =await lesson(flown, ['#title #trainMenu', '#title #practiceBtn']), pracShield = await flown.evaluate(() => !!document.querySelector('#tune:not([hidden]) .tune-card.open[data-card="tuck"]'));
    check('tune: in the first flight and the full training F2 opens no panel, the lesson is not paused and its card reads as before, and an arrow key leaves the shield\'s shove the rules\' own; in practice F2 opens the panel on the Shield card', shutIn(first) && shutIn(full) && prac.practice && prac.panel && pracShield, { first, full, prac, pracShield });
    await flown.context().close(); await app.close();
  }

  /* ---------- a staged battle (the test room's, the tools'): loaded straight into play, and Restart on the spot (the key) builds it again ---------- */
  {
    const { app, url } = await serve(), page = await open(url);
    await page.evaluate(() => { const b = __holdthat; b.sandbox.load(b.sandbox.scenes[0]); if (document.pointerLockElement) document.exitPointerLock(); }); const loaded = await until(page, () => __holdthat.state.mode === 'play' && __holdthat.sandbox.on && __holdthat.sandbox.scene === __holdthat.sandbox.scenes[0]);
    await page.evaluate(() => { window.__was = __holdthat.world; }); await page.keyboard.press('Backspace'); const restarted = await until(page, () => __holdthat.state.mode === 'play' && __holdthat.world !== window.__was && __holdthat.sandbox.on, 30000);
    // (the title's Sandbox, a room of the game's own since #139, is not the test room: that is the moments' list and its hook, in a VITE_TRY build only)
    const released = await page.evaluate(() => !document.getElementById('tryList') && !document.getElementById('tryRemote') && !window.__try);
    check('a staged battle: loaded straight into play, Restart on the spot builds it again, and the released game has no test room in it', loaded && restarted && released, { loaded, restarted, released });
    await page.context().close(); await app.close();
  }
  if (process.env.ONLY === 'tune') return;
  /* ---------- an online battle ends, whatever the player has open ---------- */
  {
    const { app, url } = await serve(), page = await open(url);
    const endedDuring = {};
    for (const over of ['pause', 'help', 'settings', 'intro']) {
      await toLobby(page); const code = await makeRoom(page); await startRoom(page); await overMenus[over](page);
      const before = await page.evaluate(() => __holdthat.state.mode);
      runOut(app, code);
      const ended = await shows(page, 'end', 20000);
      const seen = await page.evaluate(() => { const s = __holdthat.state; return { mode: s.mode, paused: s.paused, verdict: document.getElementById('verdict').textContent, how: document.getElementById('endHow').textContent, retry: document.getElementById('retryBtn').textContent }; });
      endedDuring[over] = { ok: before === over && ended && seen.mode === 'end' && !seen.paused && seen.verdict === 'Draw' && /^Time\./.test(seen.how) && seen.retry === 'Back to the room', before, ended, seen };
      if (!ended) await page.evaluate(() => __holdthat.toTitle()); else await page.click('#menuBtn');
      await until(page, () => __holdthat.state.mode === 'title');
    }
    check('flow: an online battle that ends on time during the pause menu, help, settings or the intro reaches the end screen as a draw', Object.values(endedDuring).every(r => r.ok), endedDuring);

    /* ---------- an arena's end screen scores it as an arena, when the server's totals come late ---------- */
    await toLobby(page); const code = await makeRoom(page); await startRoom(page); await intoPlay(page);
    await page.evaluate(() => { __lag.end = 1000; }); runOut(app, code);
    const ended = await shows(page, 'end', 20000), medals = await page.evaluate(() => __holdthat.state.score.medals.map(m => m[0])); // (the screen shows only the ones won: these are all the battle could give)
    await page.evaluate(() => { __lag.end = 0; });
    check('flow: an online arena shows arena medals when `end` arrives after the last snapshot', ended && medals.includes('Blade work') && !medals.includes('Gate rule'), { ended, medals });
    await page.context().close(); await app.close();
  }

  /* ---------- the attract battle rolls over behind a menu, and the menu stays alive ---------- */
  {
    const { app, url } = await serve(), page = await open(url), guest = await open(url);
    const rollOver = async page => { await page.evaluate(() => { const b = __holdthat; window.__old = b.world; b.world.time = 401; }); return until(page, () => __holdthat.world !== window.__old); };
    await toLobby(page); const code = await makeRoom(page);
    const rolled = await rollOver(page), mode = await page.evaluate(() => __holdthat.state.mode);
    await toLobby(guest, 'Bravo'); await guest.fill('#mpCode', code); await guest.click('#mpJoin');
    const joined = await until(page, () => /Bravo/.test(document.getElementById('mpSides').textContent));
    await page.click('#mpLeave'); const lobby = await shows(page, 'mpLobby');
    await rollOver(page);
    await guest.click('#mpLeave'); await shows(guest, 'mpLobby'); const code2 = await makeRoom(guest);
    const listed = await until(page, code2 => !!document.querySelector(`#mpRooms button[data-code="${code2}"]`), 10000, code2);
    check('flow: the attract battle rolls over behind a room and the screen stays the room; after it a player who joins appears, Leave room goes back to the lobby, and the room list keeps updating', rolled && mode === 'mp' && joined && lobby && listed, { rolled, mode, joined, lobby, listed, code2 });
    await guest.context().close(); await page.context().close();
    const alone = await open(url), onTitle = () => until(alone, () => __holdthat.state.mode === 'title' && !document.getElementById('title').hidden);
    await rollOver(alone); const title = await alone.evaluate(() => __holdthat.state.mode === 'title');
    await alone.click('#settingsBtn'); await rollOver(alone); await alone.keyboard.press('Escape'); const settings = await onTitle();
    await alone.reload(); await alone.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    await alone.click('#helpBtn'); await rollOver(alone); await alone.keyboard.press('Escape'); const help = await onTitle();
    check('flow: the title stays the title through a rollover, and after one Esc still closes settings and help', title && settings && help, { title, settings, help });
    // What's new: the version on the title is a button; its panel names this version, and Back closes it
    await alone.click('#title #newsBtn');
    const news = await alone.evaluate(() => ({ mode: __holdthat.state.mode, open: !document.getElementById('news').hidden, button: document.querySelector('#title #newsBtn').textContent, heads: [...document.querySelectorAll('#news #newsList h3')].map(e => e.textContent), items: document.querySelectorAll('#news #newsList li').length }));
    await alone.click('#news #newsAll'); const every = await alone.evaluate(() => ({ heads: document.querySelectorAll('#news #newsList h3').length, button: !document.getElementById('newsAll').hidden }));
    check("flow: What's new's Every version lists every version there is, back to the first, and its button goes", every.heads > 50 && !every.button, every);
    await alone.click('#news #newsClose');
    { const v = `v${require('../package.json').version}`;
      check("flow: the version on the title opens What's new, which names this version, and Back closes it", news.open && news.mode === 'news' && news.button.startsWith(v) && news.heads.length <= 3 && news.heads.some(h => h.startsWith(v + ' ')) && news.items > 0 && await onTitle() && await alone.evaluate(() => document.getElementById('news').hidden), news); }
    // O on the title: a ghost in the battle behind it, the same battle going on; Space makes you a soldier in it, a battle that keeps no record; Restart gives it fresh, and that one counts
    { const S = () => alone.evaluate(() => ({ mode: __holdthat.state.mode, late: __holdthat.state.late, ghost: __holdthat.ghostNow.on, tick: __holdthat.world.tick, own: !!__holdthat.world.own }));
      const t0 = await alone.evaluate(() => __holdthat.world.tick); await alone.keyboard.press('KeyO'); await alone.waitForTimeout(500); const flown = await S();
      // the menu stays where it was, a pane in the room: flown through from the battle's side, it is the title again, the battle going on behind it and none of its screen left over the menu
      const pane = await alone.evaluate(() => !!__holdthat.menuBack.pane);
      const through = await until(alone, () => { const h = __holdthat, pn = h.menuBack.pane, G = h.ghostNow; if (h.state.mode === 'title') return true; if (pn) for (let i = 0; i < 3; i++) { G.p[i] = pn.c[i] + pn.f[i] * 0.05; G.v[i] = -pn.f[i] * 20; } return false; }, 20000);
      const home = await alone.evaluate(() => ({ mode: __holdthat.state.mode, attract: !!__holdthat.state.attract, late: __holdthat.state.late, pane: !!__holdthat.menuBack.pane, hud: !document.getElementById('hud').hidden, title: !document.getElementById('title').hidden }));
      check('flow: a ghost flown in from the title finds the menu where it was, and flying through it from the battle side is the title again, with no battle screen over it', pane && through && home.mode === 'title' && home.attract && !home.late && !home.pane && !home.hud && home.title, { pane, through, home });
      await alone.keyboard.press('KeyO'); await alone.waitForTimeout(500);
      await alone.keyboard.press('Space'); await alone.waitForTimeout(500); const inBody = await S();
      await alone.keyboard.press('Backspace'); await alone.waitForTimeout(800); const fresh = await S();
      check('flow: O on the title flies into the battle behind it as a ghost, Space enters a soldier there (no record kept), and Restart gives that battle fresh (kept)', flown.mode === 'play' && flown.late && flown.ghost && flown.own && flown.tick >= t0 && inBody.late && !inBody.ghost && fresh.mode === 'play' && !fresh.late && fresh.tick < inBody.tick, { t0, flown, inBody, fresh }); }
    await alone.context().close(); await app.close();
  }

  /* ---------- the charge ring, in a second battle ---------- */
  {
    const { app, url } = await serve(), page = await open(url);
    const ring = () => page.evaluate(() => { const c = document.getElementById('charge'), s = getComputedStyle(c); return { on: c.classList.contains('on'), display: s.display, opacity: +s.opacity }; });
    const held = async () => { await page.keyboard.down('Space'); await until(page, () => { const c = document.getElementById('charge'), s = getComputedStyle(c); return c.classList.contains('on') && s.display !== 'none' && +s.opacity > 0; }); const r = await ring(); await page.keyboard.up('Space'); return r; };
    const shown = r => r.on && r.display !== 'none' && r.opacity > 0;
    await page.evaluate(() => __holdthat.startBattle(0)); await intoPlay(page);
    const first = await held(); // read here, so a ring missing in the next battle is told from a ring missing everywhere
    // the battle ends with a charge still held: the ring goes with the crosshair
    await page.keyboard.down('Space'); await frames(page, 4);
    await page.evaluate(() => { const w = __holdthat.world; w.time = w.timeLimit + 1; }); const ended = await shows(page, 'end', 20000), atEnd = await ring(); await page.keyboard.up('Space');
    check('flow: no ring is left on the screen after a battle ends mid-charge', ended && (atEnd.display === 'none' || !atEnd.on), atEnd);
    await page.click('#retryBtn'); await until(page, () => ['intro', 'play'].includes(__holdthat.state.mode)); const again = await intoPlay(page); // Play again is that drill again, at once
    await frames(page, 3); const idle = await ring();
    const second = await held();
    check('flow: holding push shows the charge ring in a first battle and in the next, and in the next nothing held shows none', shown(first) && again && !idle.on && idle.opacity === 0 && shown(second), { first, again, idle, second });
    await page.context().close(); await app.close();
  }

  /* ---------- each battle's beams in its own armies' colours ---------- */
  {
    const { app, url } = await serve(), page = await open(url);
    const beamsOf = () => page.evaluate(() => {
      const b = __holdthat, tones = b.world.armies.map(a => new b.THREE.Color(a.color).multiplyScalar(1.6)), own = (c, t) => Math.abs(c.r - t.r) + Math.abs(c.g - t.g) + Math.abs(c.b - t.b) < 0.01;
      const count = tones.map(() => 0); let stray = 0;
      for (let i = 0; i < 6000 && !count.slice(1).some(Boolean); i++) { b.beams.length = 0; b.step(1); for (const m of b.beams) { const k = tones.findIndex(t => own(m.color, t)); if (k < 0) stray++; else count[k]++; } if (stray) break; if (b.world.result) break; }
      return { count, stray, armies: b.world.armies.map(a => a.short) };
    });
    await page.evaluate(() => __holdthat.setManual(true));
    const attract = await beamsOf();
    const drills = {};
    for (const n of [1, 2]) {
      await page.evaluate(n => { const b = __holdthat; b.startBattle(n); b.skipIntro(); }, n); await until(page, () => __holdthat.state.mode === 'play');
      drills[n + 1] = await beamsOf();
    }
    check("flow: the attract battle fires in its own colours (and so has seen army 1), and the enemies of army battles 2 and 3 fire in their own colour, not the last battle's", attract.count[1] > 0 && attract.stray === 0 && Object.values(drills).every(seen => seen.count.slice(1).some(Boolean) && seen.stray === 0), { attract, drills });
    await page.context().close(); await app.close();
  }

  /* ---------- the connection is lost, whatever the player has open ---------- */
  const lostDuring = {};
  for (const over of ['intro', 'play', 'pause', 'help', 'settings']) {
    const { app, url } = await serve(), page = await open(url);
    await toLobby(page); await makeRoom(page); await startRoom(page); await overMenus[over](page);
    if (over === 'play') { await page.mouse.click(640, 360); await until(page, () => !!document.pointerLockElement, 10000); }
    const before = await page.evaluate(() => __holdthat.state.mode), locked = await page.evaluate(() => !!document.pointerLockElement);
    await app.close();
    const back = await until(page, () => __holdthat.state.mode === 'title' && !document.getElementById('title').hidden);
    const seen = await page.evaluate(() => { const n = document.getElementById('titleNote'); return { mode: __holdthat.state.mode, online: __holdthat.state.online, note: n ? n.textContent : null, noteShown: !!n && !n.hidden && n.getBoundingClientRect().height > 0, intro: document.getElementById('introcard').hidden }; });
    lostDuring[over] = { ok: before === over && back && !seen.online && seen.intro && seen.noteShown && /lost the connection/i.test(seen.note), before, back, seen };
    if (over === 'play') check('flow: the connection lost with the mouse locked lets go of the mouse', locked && await until(page, () => !document.pointerLockElement), { locked });
    if (over === 'play' && seen.noteShown) { await page.click('#title #titleName'); check('flow: a click on the title clears the reason', await page.evaluate(() => document.getElementById('titleNote').hidden)); }
    await page.context().close();
  }
  check('flow: the connection lost during the intro, play, the pause menu, help or settings puts the player back on the title, with the reason on it', Object.values(lostDuring).every(r => r.ok), lostDuring);
  {
    const { app, url } = await serve(), page = await open(url);
    await toLobby(page); const code = await makeRoom(page); await startRoom(page); await intoPlay(page); runOut(app, code);
    const ended = await shows(page, 'end', 20000); await app.close(); await wait(1000);
    check('flow: the connection lost on the end screen leaves the end screen up', ended && await page.evaluate(() => __holdthat.state.mode === 'end' && !document.getElementById('end').hidden));
    await page.context().close();
  }

  /* ---------- a refusal in the lobby is seen, on a phone's screen too ---------- */
  {
    const { app, url } = await serve(), page = await open(url); await page.setViewportSize({ width: 390, height: 844 });
    const status = () => page.evaluate(() => { const e = document.getElementById('mpStatus'), r = e.getBoundingClientRect(), at = document.elementFromPoint(r.left + 2, r.top + r.height / 2); return { text: e.textContent, seen: r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && at === e, room: !document.getElementById('mpRoom').hidden }; });
    const said = async () => { await until(page, () => document.getElementById('mpStatus').textContent); return status(); };
    await toLobby(page);
    await page.fill('#mpCode', 'ZZZZ'); await page.click('#mpJoin'); const noRoom = await said();
    check('flow: joining a code with no room says so, in view at 390x844', noRoom.seen && /No room/.test(noRoom.text), noRoom);
    await page.click('#mpCreate'); await shows(page, 'mpRoom');
    const left = await page.evaluate(() => { const b = document.getElementById('mpLeave'), r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, status: document.getElementById('mpStatus').textContent }; });
    await page.mouse.click(left.x, left.y); await wait(150);
    check('flow: a tap on Leave room as the room appears does not walk out, and the refusal is gone', await page.evaluate(() => !document.getElementById('mpRoom').hidden) && !left.status, left);
    // The cooldown is two seconds of the server's own clock from the last room made, and a slow page took longer than that over the steps between two Creates: the second was no longer inside it, a room
    // was made and nothing was said. So Leave and Create are two clicks one after the other, with nothing read between them, and when a room was made all the same that room is left and Create pressed again
    let cool = null, coolTries = 0;
    do { coolTries++; await page.click('#mpLeave'); await page.click('#mpCreate'); await until(page, () => !document.getElementById('mpRoom').hidden || !!document.getElementById('mpStatus').textContent); cool = await status(); } while (coolTries < 6 && cool.room && !cool.text);
    check('flow: the cooldown on making rooms says so', cool.seen && /Wait a moment/.test(cool.text) && !cool.room, { ...cool, coolTries });
    await wait(2100); if (await page.evaluate(() => !document.getElementById('mpRoom').hidden)) await page.click('#mpLeave'); await page.dblclick('#mpCreate'); await shows(page, 'mpRoom'); await wait(400);
    const twice = await page.evaluate(() => ({ status: document.getElementById('mpStatus').textContent, room: !document.getElementById('mpRoom').hidden }));
    check('flow: a double tap on Create makes the room with no refusal', twice.room && !twice.status, twice);
    await page.context().close(); await app.close();
  }
  {
    const app = createGameServer({ multiplayer: true, diagnostics: false, maxRooms: 1 }), { port } = await app.listen(0, '127.0.0.1'), url = `http://127.0.0.1:${port}/`;
    const a = await open(url), b = await open(url); await b.setViewportSize({ width: 390, height: 844 });
    await toLobby(a); await a.click('#mpCreate'); await shows(a, 'mpRoom'); await toLobby(b, 'Bravo'); await b.click('#mpCreate');
    await until(b, () => document.getElementById('mpStatus').textContent);
    const st = await b.evaluate(() => { const e = document.getElementById('mpStatus'), r = e.getBoundingClientRect(); return { text: e.textContent, seen: r.height > 0 && r.top >= 0 && r.bottom <= innerHeight }; });
    check('flow: a full server says so in the lobby', st.seen && /server is full/.test(st.text), st);
    await a.context().close(); await b.context().close(); await app.close();
  }

  /* ---------- connecting and disconnecting ---------- */
  {
    const { app, url } = await serve(), page = await open(url);
    await toLobby(page); await page.click('#mpDisconnect'); await wait(800);
    const status = await page.evaluate(() => document.getElementById('mpStatus').textContent);
    check('flow: Back out of the lobby is not reported as a lost connection', status === '' && await page.evaluate(() => !document.getElementById('mpConnect').hidden), status);
    // Back out of the lobby, then Connect, on a slow link: the old socket's close arrives after the new one is up
    await page.evaluate(() => { __lag.close = 2500; }); await page.click('#mpConnectBtn'); await shows(page, 'mpLobby'); await page.click('#mpDisconnect'); await page.click('#mpConnectBtn'); const up = await shows(page, 'mpLobby');
    // the old socket's close has been handed to the game, late: noted in the page when it is, not taken to have happened after three seconds
    const late = await until(page, () => __lag.late > 0); await frames(page, 2);
    await page.click('#mpCreate', { timeout: 15000 }).catch(() => { });
    check('flow: an old socket closing late leaves the new connection working', up && late && await shows(page, 'mpRoom'), { up, late });
    await page.context().close(); await app.close();
  }
  {
    const { app, url } = await serve(), page = await open(url);
    await page.route('**/api/info', async r => { await wait(400); await r.continue(); });
    await page.click('#mpBtn'); await page.fill('#mpName', 'Alpha'); await page.dblclick('#mpConnectBtn');
    const up = await shows(page, 'mpLobby'); await wait(1000);
    const { clients } = app.rooms.stats(), sockets = await page.evaluate(() => __lag.sockets);
    check('flow: a double click on Connect opens one connection, not two', up && clients === 1 && sockets === 1, { up, clients, sockets });
    await page.context().close(); await app.close();
  }

  /* ---------- the real swing, behind its setting ---------- */
  {
    const { app, url } = await serve(), host = await open(url), guest = await open(url);
    // a duel alone: is the swing on, does a press of the blade put it on an arc (seen on any of the ticks after it), does the style key change the style
    const duel = async page => {
      await page.evaluate(() => { const b = __holdthat; b.startBattle('duel'); b.skipIntro(); }); await until(page, () => __holdthat.state.mode === 'play');
      await page.evaluate(() => { const b = __holdthat; b.setManual(true); b.swapWeapon(); b.step(30); b.bladeSlash(); window.__arc = false; for (let i = 0; i < 12; i++) { b.step(1); if (b.player.arc) window.__arc = true; } b.step(90); });
      await page.keyboard.press('KeyN'); await page.evaluate(() => __holdthat.step(2)); await frames(page, 3); // the HUD is written by a frame, not by a step
      const r = await page.evaluate(() => { const b = __holdthat; return { swing: b.world.swing, hand: b.player.hand, arc: window.__arc, style: b.player.style, set: b.SET.style, line: document.querySelector('#hud #bladeV').textContent }; });
      await page.evaluate(() => { const b = __holdthat; b.setManual(false); b.toTitle(); }); return r;
    };
    const keyRow = page => page.evaluate(() => !!document.querySelector('#settings #keymap [data-act="style"]'));
    await host.click('#settingsBtn'); await shows(host, 'settings'); const rowOff = await keyRow(host); await host.click('#settingsClose');
    const off = await duel(host);
    check('flow: with the real swing off a duel has no swing, a cut starts no arc and the style key does nothing', off.swing === false && off.hand === 'blade' && !off.arc && off.style === 'medium' && off.set === 'medium' && off.line === 'In hand' && !rowOff, { ...off, rowOff });
    // the real swing is no longer a row in Settings: a stored setting turns it on, as one saved before it went does
    await host.evaluate(() => { __holdthat.SET.swing = 1; }); await host.click('#settingsBtn'); await shows(host, 'settings'); const rowOn = await keyRow(host); await host.click('#settingsClose');
    const on = await duel(host);
    check('flow: with the real swing on a duel has it, a cut puts the blade on an arc, and the style key changes the style', on.swing === true && on.arc && on.style === 'strong' && on.set === 'strong' && on.line === 'In hand · strong' && rowOn, { ...on, rowOn });
    // a room made by a host with the setting on: everyone reads it in the room, and a guest whose own setting is off gets a mirror with the swing
    await toLobby(host); const code = await makeRoom(host); await toLobby(guest, 'Bravo'); await guest.fill('#mpCode', code); await guest.click('#mpJoin'); await shows(guest, 'mpRoom');
    const mode = pg => pg.evaluate(() => document.querySelector('#mpRoom #mpRoomMode').textContent), said = [await mode(host), await mode(guest)];
    await until(host, () => document.querySelectorAll('#mpSides li:not(.away)').length === 2); await host.click('#mpStart');
    for (const pg of [host, guest]) { await until(pg, () => ['intro', 'play'].includes(__holdthat.state.mode)); await pg.evaluate(() => __holdthat.skipIntro()); await until(pg, () => __holdthat.state.mode === 'play'); }
    const mirror = await guest.evaluate(() => ({ swing: __holdthat.world.swing, mine: __holdthat.SET.swing }));
    check('flow: a room whose host has the real swing on says so to everyone, and a guest with it off gets it', said.every(t => /Real swing: on/.test(t)) && mirror.swing === true && !mirror.mine, { said, mirror });
    // the host's own swing online: nothing is predicted, so the arc is there when a snapshot says so. Recorded in the page as it happens
    // (by the soldier itself, when a snapshot puts the arc on it: a timer on a slow page can look before it and again after it is over)
    await host.evaluate(() => { const b = __holdthat, s = b.player; let arc = s.arc; window.__sw = { t0: 0, ms: null }; Object.defineProperty(s, 'arc', { get: () => arc, set: x => { arc = x; if (x && window.__sw.t0 && window.__sw.ms == null) window.__sw.ms = performance.now() - window.__sw.t0; }, enumerable: true, configurable: true });
      b.swapWeapon(); setTimeout(() => { b.bladeSlash(); window.__sw.t0 = performance.now(); }, 900); });
    await until(host, () => window.__sw.ms != null); const sw = await host.evaluate(() => window.__sw);
    check('flow: your own swing online is drawn from the server\'s snapshot', sw.ms != null, { ms: sw.ms && Math.round(sw.ms), ticks: sw.ms && Math.round(sw.ms * 0.06) });
    await host.context().close(); await guest.context().close(); await app.close();
  }
  await replayChecks();
}

module.exports = { flowChecks };

if (require.main === module) require('./e2e-lib.cjs').run('flow', flowChecks, { quality: 0, map: 'steel' });
