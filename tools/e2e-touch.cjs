#!/usr/bin/env node
// Touch input, end to end (and the two other looks of the phone's battle screen, lookChecks): every press is a real touch sent through CDP (Input.dispatchTouchEvent), on an emulated phone. Nothing here calls
// playerFire, swapWeapon or the like: the debug hook only places bodies, steps the sim, changes the battle's moment and reads back the effect. No real phone has run this.
//   node tools/e2e-touch.cjs <url>        CHROME=<binary> uses another Chromium. tools/e2e.cjs runs it too
const { wait, frames } = require('./e2e-lib.cjs');


async function touchChecks({ browser, url, check, watch }) {
  // the rules' own numbers, so a retune moves the checks with it
  const { LEGS_DRIFT, PUSH_MIN } = await import('../src/sim/index.js');
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); watch(page);
  const cdp = await ctx.newCDPSession(page);
  const B = (fn, arg) => page.evaluate(fn, arg);
  // fingers: { id: [x, y] }. CDP takes every finger still down on a start or a move, and on an end only the fingers that lift: leaving one out of a move does not lift it
  let down = {}, at = 0;
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts, ...(at ? { timestamp: at } : {}) });
  const points = () => Object.entries(down).map(([id, [x, y]]) => ({ id: +id, x, y }));
  const press = async (id, x, y) => { down[id] = [x, y]; await send('touchStart', points()); };
  const move = async (id, x, y) => { down[id] = [x, y]; await send('touchMove', points()); };
  const lift = async id => { const [x, y] = down[id]; delete down[id]; await send('touchEnd', Object.keys(down).length ? [{ id, x, y }] : []); };
  const cancel = async () => { down = {}; await send('touchCancel', []); };
  const mid = sel => page.locator(sel).boundingBox().then(b => [b.x + b.width / 2, b.y + b.height / 2, b.width]);
  const tap = async (sel, ms = 60) => { const [x, y] = await mid(sel), t = Date.now() / 1000; at = t; await press(1, x, y); at = t + ms / 1000; await lift(1); at = 0; };
  // the shortest drag that shows the view turned; the turn is read off the body's own rotation
  const quat = () => B(() => __holdthat.P.bodyQ.toArray());
  const turned = (a, b) => a.some((v, i) => Math.abs(v - b[i]) > 0.01);
  const dragTurns = async (id, x, y) => { const q = await quat(); await press(id, x, y); for (let k = 1; k <= 4; k++) await move(id, x - k * 14, y); await lift(id); return turned(q, await quat()); };
  const moved = async (id, x, y) => { const q = await quat(); for (let k = 1; k <= 4; k++) await move(id, x - k * 14, y); return turned(q, await quat()); };
  const label = sel => B(sel => document.querySelector(sel).firstChild.textContent, sel);
  // what the sim was told to do: one step's real command
  const cmd = () => B(() => { const b = __holdthat; b.step(1); const c = b.pilot.cmd; return { move: c.move, grab: c.grab, want: b.player.wantGrab }; });
  const knob = () => B(() => { const st = document.getElementById('stick'), k = st.querySelector('i'), m = new DOMMatrix(getComputedStyle(k).transform), r = st.getBoundingClientRect(); return { off: Math.hypot(m.m41, m.m42), travel: (r.width - k.offsetWidth) / 2, size: r.width }; });
  const shots = () => B(() => __holdthat.pilot.stats.shots);
  const freezeMe = () => B(() => { const b = __holdthat, s = b.player; s.fr = { head: true, torso: true, arms: true, legs: true }; s.full = true; s.disabled = true; s.outT = b.world.time; });
  // a battle in manual time, with us in the open and nobody near enough to matter
  const enter = async (battle = 'tdm', opts = { side: 0 }) => { down = {}; await B(([n, o]) => { const b = __holdthat; b.startBattle(n, o); b.skipIntro(); b.setManual(true); }, [battle, opts]); await page.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 50, timeout: 30000 }); await frames(page, 2); await B(() => {
    const b = __holdthat, me = b.player; me.pos.set(0, 20, 10); me.vel.set(0, 0, 0); me.grab = false; me.contact = null; for (const s of b.world.soldiers) if (s !== me) { s.pos.set(40, 50, s.id * 3); s.vel.set(0, 0, 0); if (s.ai) s.ai.think = 99; } b.P.bodyQ.identity(); b.P.pitch = 0; b.step(1); }); };
  const canvasAt = async () => { const p = await B(() => { const W = innerWidth, H = innerHeight; for (const [x, y] of [[W * 0.5, H * 0.5], [W * 0.45, H * 0.6], [W * 0.55, H * 0.4], [W * 0.5, H * 0.3]]) if (document.elementFromPoint(x, y)?.tagName === 'CANVAS') return [x, y]; return null; }); return p; };

  await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 }); await wait(500);
  await B(() => { window.__locks = 0; Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.__locks++; const l = new EventTarget(); l.release = async () => { window.__locks--; }; return l; } } }); });
  await B(() => { const b = __holdthat; b.SET.hints = 1; b.SET.diff = 1; b.QUALITY[0].scale = 0.3; b.applyQuality(0, 'touch checks'); });

  /* ---------- the canvas finger ---------- */
  await B(() => { window.__fingers = -1; window.addEventListener('touchend', e => { window.__fingers = e.touches.length; }, { capture: true, passive: true }); });
  await enter();
  const c = await canvasAt();
  check('touch: a point on the canvas to drag on', !!c, c);
  check('touch: a drag on the canvas turns the view', await dragTurns(1, c[0], c[1]));
  await press(1, c[0], c[1]); await move(1, c[0] - 10, c[1]); await cancel();
  check('touch: after a cancelled touch, a new drag still turns the view', await dragTurns(2, c[0], c[1]));
  await press(1, c[0], c[1]); await press(2, c[0] + 40, c[1] + 20); await lift(1);
  check('touch: the harness really lifts one finger of two', await B(() => window.__fingers) === 1, await B(() => window.__fingers));
  check('touch: the first finger lifts: the second, still down, takes over the view', await moved(2, c[0] + 40, c[1] + 20)); await lift(2);

  /* ---------- on a star with frozen legs, Push lets go ---------- */
  await enter(0, {}); check('touch: no touch button names your own legs, and there is no Upright button', await B(() => !/frz|legs/i.test(document.getElementById('touch').textContent) && !document.getElementById('tDown')));
  await B(() => { __holdthat.freezeLegs(); __holdthat.step(2); });
  check('touch: legs frozen in flight, Push is dimmed', await B(() => { const b = __holdthat; b.step(1); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(b.player.fr.legs && document.getElementById('tPush').classList.contains('off'))))); }));
  await B(() => { const b = __holdthat, me = b.player, st = b.world.stars[0]; b.world.stars = [st]; me.shieldT = -99; me.pos.copy(st.c); me.pos.y += (st.s || st.h.y) + 1.1; me.vel.set(0, 0, 0); me.grab = true; b.step(2); }); await frames(page, 2);
  const onStar = await B(() => { const b = __holdthat, me = b.player; return { legs: me.fr.legs, contact: me.contact && me.contact.kind, grab: me.grab, off: document.getElementById('tPush').classList.contains('off'), hint: document.getElementById('hint').innerHTML }; });
  check('touch: on a star with frozen legs, Push is lit and the hint names it', onStar.legs && onStar.contact === 'star' && onStar.grab && !onStar.off && /<kbd>Push<\/kbd> let go/.test(onStar.hint), onStar);
  await tap('#tPush'); await B(() => __holdthat.step(1));
  const left = await B(() => { const b = __holdthat, me = b.player, v = me.vel.length(), y = me.pos.y; b.step(120); return { v, grab: me.grab, gone: me.pos.distanceTo(b.world.stars[0].c) - (b.world.stars[0].s || b.world.stars[0].h.y), moved: me.pos.y - y, later: me.vel.length(), contact: me.contact && me.contact.kind }; });
  check('touch: a real press on Push leaves the star slowly and nothing catches it back', left.v > 1 && left.v <= LEGS_DRIFT.speed + 0.01 && left.later > 1 && !left.grab && !left.contact, left);

  await enter(0, {}); { const [x, y] = await mid('#tPush'); await B(() => { const b = __holdthat, me = b.player, st = b.world.stars[0]; b.world.stars = [st]; me.shieldT = -99; me.pos.copy(st.c); me.pos.y += (st.s || st.h.y) + 1.1; me.vel.set(0, 0, 0); me.grab = true; b.step(2); }); await press(1, x, y);
    const coiled = await B(() => { const b = __holdthat, me = b.player, on = !!b.P.charge; me.fr.legs = true; me.hitT = b.world.time; return on; }); await lift(1); await B(() => __holdthat.step(2));
    const kept = await B(() => { const me = __holdthat.player; return { v: me.vel.length(), grab: me.grab }; });
    check('touch: a push coiled on a star, legs shot, then released: no let-go, still holding', coiled && kept.v < 0.01 && kept.grab, { coiled, ...kept });
    await tap('#tPush'); await B(() => __holdthat.step(1));
    const fresh = await B(() => __holdthat.player.vel.length()); check('touch: a fresh press after that does let go', fresh > 1 && fresh <= LEGS_DRIFT.speed + 0.01, fresh); }

  /* ---------- a drag that starts on Fire or Blade ---------- */
  for (const [name, sel] of [['Fire', '#tFire'], ['Blade', '#tBlade']]) {
    await enter(); const [x, y] = await mid(sel);
    await press(1, x, y); await press(2, c[0], c[1]); await lift(2);
    check(`touch: a finger lifting elsewhere leaves the drag on ${name} alive`, await moved(1, x, y)); await lift(1);
    await press(1, x, y); await press(2, x + 6, y + 6); await lift(2);
    check(`touch: a second finger on ${name} does not steal the drag, and lifting it does not end it`, await moved(1, x, y)); await cancel();
    check(`touch: after a cancel on ${name}, a new drag on it still turns the view`, await dragTurns(3, x, y));
  }

  /* ---------- a quick tap ---------- */
  await enter(); let s0 = await shots();
  await tap('#tFire');
  const noStep = await shots(); await B(() => __holdthat.step(2));
  check('touch: a tap on Fire with no sim step during it still shoots, once', noStep === s0 && await shots() === s0 + 1, { before: s0, during: noStep, after: await shots() });
  await B(() => __holdthat.step(40));
  check('touch: nothing keeps firing after the tap', await shots() === s0 + 1, await shots());
  await enter(); await tap('#tGrab');
  const g1 = await cmd(), g2 = await cmd();
  check('touch: a tap on Grab with no sim step during it reaches the sim for one step', g1.grab && g1.want && !g2.grab && !g2.want, { g1, g2 });
  await enter();
  { const [x, y] = await mid('#tFire'); s0 = await shots(); await press(1, x, y); await B(() => __holdthat.step(100)); const held = await shots(); await lift(1); await B(() => __holdthat.step(60));
    check('touch: holding Fire keeps firing, and it stops on the lift', held > s0 + 1 && await shots() === held, { s0, held, after: await shots() }); }

  /* ---------- a cancel is not a release ---------- */
  await enter(); { const [x, y] = await mid('#tBlade'); const t = Date.now() / 1000; at = t; await press(1, x, y); at = t + 0.5; await cancel(); at = 0; await B(() => __holdthat.step(2));
    const r = await B(() => ({ blade: __holdthat.player.blade, loose: __holdthat.world.blades.length, cuts: __holdthat.pilot.stats.cuts, armed: __holdthat.P.bladeHold }));
    check('touch: a held Blade taken away by a cancel neither throws nor cuts', r.blade && !r.loose && !r.cuts && r.armed == null, r); }
  await enter(); { const [x, y] = await mid('#tPush'); await B(() => { const b = __holdthat, st = b.world.cover[0]; b.player.contact = { kind: 'star', n: new b.THREE.Vector3(0, 1, 0), star: st }; b.player.grab = true; }); await press(1, x, y); const coiled = await B(() => !!__holdthat.P.charge); const p0 = await B(() => __holdthat.pilot.stats.pushes); await cancel(); await B(() => __holdthat.step(2));
    const r = await B(() => ({ charge: !!__holdthat.P.charge, pushes: __holdthat.pilot.stats.pushes }));
    check('touch: a coiled Push taken away by a cancel does not push', coiled && !r.charge && r.pushes === p0, { coiled, p0, r }); }

  /* ---------- going out with a finger down ---------- */
  // a battle with respawns: frozen with Blade held, back in a new suit, then the old finger lifts
  await enter(); await B(() => { __holdthat.swapWeapon(); __holdthat.step(2); }); { const [x, y] = await mid('#tBlade'), t = Date.now() / 1000; at = t; await press(1, x, y); at = 0; const held = await B(() => __holdthat.P.bladeHold != null); await freezeMe(); await B(() => { const w = __holdthat.world; __holdthat.player.respawnAt = w.time + 1; });
    const back = await B(() => { const b = __holdthat; for (let i = 0; i < 1800; i++) { b.step(1); if (b.player && !b.player.full && !b.player.disabled) return i; } return -1; });
    at = t + 8; await lift(1); at = 0; await B(() => __holdthat.step(2));
    const r = await B(() => ({ blade: __holdthat.player.blade, loose: __holdthat.world.blades.length, hold: __holdthat.P.bladeHold }));
    check('touch: Blade held through a freeze and a respawn: lifting throws nothing from the new suit', held && back >= 0 && r.blade && !r.loose && r.hold == null, { held, back, r }); }
  // a drill: frozen, the prompt says tap Fire to take over, and Fire says Fire even with the blade in hand
  await enter(0, {}); await B(() => { __holdthat.player.hand = 'blade'; __holdthat.step(1); }); await freezeMe(); await B(() => __holdthat.step(90)); await frames(page, 2);
  { const out = await B(() => { const f = document.getElementById('tFire'); return { fire: f.textContent, off: f.classList.contains('off') }; }), first = await B(() => __holdthat.player.id), [x, y] = await mid('#tFire');
    check('touch: out of action the button reads Fire, whatever was in hand', out.fire === 'Fire' && !out.off, out);
    await press(1, x, y); await B(() => __holdthat.step(4)); const taken = await B(() => ({ id: __holdthat.player.id, overs: __holdthat.pilot.stats.takeovers, shots: __holdthat.pilot.stats.shots })); await lift(1); await B(() => __holdthat.step(30));
    check('touch: a press on Fire that takes over a body does not also fire from it', taken.id !== first && taken.overs === 1 && taken.shots === 0 && await shots() === 0, { first, taken, shots: await shots() });
    await tap('#tFire'); await B(() => __holdthat.step(2));
    check('touch: and the next press fires', await shots() === 1, await shots()); }

  /* ---------- held state and the moments that clear it ---------- */
  const holdAll = async () => { const f = await mid('#tFire'), g = await mid('#tGrab'), st = await mid('#stick'); await press(1, f[0], f[1]); await press(2, g[0], g[1]); await press(3, st[0] + 30, st[1] - 30); return { f, g, st }; };
  const clear = () => B(() => ({ on: [...document.querySelectorAll('#touch button.on')].map(b => b.id), knob: document.querySelector('#stick i').style.transform, orders: document.body.classList.contains('orders-open') }));
  const quiet = o => !o.on.length && !o.knob && !o.orders;
  const openOrders = async () => { await tap('#tOrders'); return B(() => document.body.classList.contains('orders-open')); };
  // no touch reaches the page's buttons once a screen covers them: the fingers lift afterwards, and the next battle must start with nothing held
  // the fingers still down lift, a new battle starts, and one step's command and 30 steps of shots are read: what it returns is asserted by the caller's check
  const afterwards = async () => { const lifted = Object.keys(down); for (const id of lifted) await lift(+id); await enter(); s0 = await shots(); const r = await cmd(); await B(() => __holdthat.step(30)); const after = await shots(); return { ok: r.move[0] === 0 && r.move[1] === 0 && !r.grab && after === s0, r, shots: after, s0 }; };

  await enter(0, {}); const opened = await openOrders(); await holdAll();
  const lit = await B(() => document.getElementById('tFire').classList.contains('on') && document.getElementById('tGrab').classList.contains('on')) && (await knob()).off > 1;
  await B(() => __holdthat.endBattle('test', -1)); const atEnd = await clear(), endHidden = await B(() => document.getElementById('touch').hidden), endNext = await afterwards();
  check('touch: with Orders open and fingers lighting Fire, Grab and the stick, a battle ends: no button lit, knob home, orders closed, #touch hidden, and the fingers lifted after it leave nothing held in the next battle', opened && lit && quiet(atEnd) && endHidden && endNext.ok, { opened, lit, atEnd, endHidden, endNext });

  await enter(0, {}); await openOrders(); await holdAll();
  await B(() => __holdthat.togglePause(true)); const atPause = await clear();
  await B(() => __holdthat.togglePause(false)); s0 = await shots(); const paused = await cmd(); await B(() => __holdthat.step(30)); const pausedShots = await shots(), pausedS0 = s0;
  { const f = await mid('#tFire'), stale = Object.keys(down).map(Number); for (const id of stale) await lift(id); s0 = await shots(); await tap('#tFire'); await B(() => __holdthat.step(2)); const fresh = await shots();
    check('touch: a pause lights no button, sends the knob home and closes the orders; after it a thumb still down has to press again, and a fresh press works straight away', quiet(atPause) && paused.move[0] === 0 && paused.move[1] === 0 && !paused.grab && pausedShots === pausedS0 && fresh === s0 + 1 && f[2] > 0, { atPause, paused, pausedShots, pausedS0, fresh, s0 }); }

  await enter(0, {}); await openOrders(); await holdAll();
  await B(() => { const b = __holdthat; b.startBattle(0); }); const atStart = await clear(), startNext = await afterwards();
  check('touch: a battle starts over one in play: no button lit, knob home, orders closed, and the fingers lifted after it leave nothing held in the next battle', quiet(atStart) && startNext.ok, { atStart, startNext });

  // a real hidden page cannot be had from a single headless tab, so the browser's own signal is told that it is: the game's listener is what runs
  await enter(0, {}); await openOrders(); await holdAll();
  await B(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); window.dispatchEvent(new Event('visibilitychange')); });
  const atHide = await clear(), hideMode = await B(() => __holdthat.state.mode);
  await B(() => { delete document.hidden; });
  await B(() => __holdthat.togglePause(false)); const hideNext = await afterwards();
  check('touch: the page is hidden: it pauses, no button lit, knob home, orders closed, and the fingers lifted after it leave nothing held in the next battle', quiet(atHide) && hideMode === 'pause' && hideNext.ok, { atHide, hideMode, hideNext });

  /* ---------- the phone's life around the game ---------- */
  // Chrome has no 'interrupted': the state is told, the real tap on a battle button is what must resume it, on the lift as iOS wants
  await enter(0, {});
  await B(() => { const P = BaseAudioContext.prototype, native = Object.getOwnPropertyDescriptor(P, 'state'), res = AudioContext.prototype.resume; window.__told = null; window.__resumes = 0; Object.defineProperty(P, 'state', { configurable: true, get() { return window.__told || native.get.call(this); } }); AudioContext.prototype.resume = function () { window.__resumes++; return res.call(this); }; window.__unstub = () => { Object.defineProperty(P, 'state', native); AudioContext.prototype.resume = res; }; });
  for (const told of ['interrupted', 'suspended']) {
    await B(t => { window.__told = t; window.__resumes = 0; }, told);
    const [x, y] = await mid('#tTuck'); await press(1, x, y); const onPress = await B(() => window.__resumes); await lift(1); const onLift = await B(() => window.__resumes);
    check(`touch: audio ${told}: a battle button's lift resumes it`, onPress === 0 && onLift > 0, { onPress, onLift });
  }
  await B(() => { window.__told = null; });
  await page.waitForFunction(() => __holdthat.Audio.state === 'running', null, { timeout: 5000 }).catch(() => { });
  const hideAudio = () => B(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); window.dispatchEvent(new Event('visibilitychange')); });
  const showAudio = () => B(() => { delete document.hidden; window.dispatchEvent(new Event('visibilitychange')); });
  await B(() => __holdthat.Music.setMode('battle')); await wait(600);
  const v0 = await B(() => __holdthat.Music.voices); await hideAudio(); await wait(300);
  const away0 = await B(() => ({ state: __holdthat.Audio.state, voices: __holdthat.Music.voices })); await wait(3000);
  const lastBar = () => __holdthat.Music.log.at(-1)?.bar ?? 0;
  const away1 = await B(`({ state: __holdthat.Audio.state, voices: __holdthat.Music.voices, skipped: __holdthat.Music.skipped, bar: (${lastBar})() })`);
  check('touch: the page is hidden: the audio clock stops and the score asks for nothing', v0 > 0 && away0.state === 'suspended' && away1.state === 'suspended' && away1.voices === away0.voices, { v0, away0, away1 });
  await showAudio(); await wait(1000);
  const back = await B(`({ state: __holdthat.Audio.state, voices: __holdthat.Music.voices, skipped: __holdthat.Music.skipped, bar: (${lastBar})() })`);
  check('touch: the page returns: the audio runs again, no bars crammed in or skipped', back.state === 'running' && back.skipped === away1.skipped && back.bar - away1.bar <= 2, { away1, back });
  // a hide and a return before the suspend has settled: the audio must come back by itself
  await B(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); window.dispatchEvent(new Event('visibilitychange')); delete document.hidden; window.dispatchEvent(new Event('visibilitychange')); }); await wait(500);
  const quick = await B(() => __holdthat.Audio.state); check('touch: a hide and an instant return leaves the audio running', quick === 'running', quick);
  await B(() => { window.__unstub(); });
  await B(() => __holdthat.togglePause(false));
  // the wake lock is stood in for from the start: what is checked is when the game asks and lets go
  await frames(page, 4);
  const lockPlay = await B(() => ({ locks: window.__locks, mode: __holdthat.state.mode, has: !!__holdthat.wakeLock }));
  check('touch: in play, the screen is kept on', lockPlay.locks === 1 && lockPlay.has, lockPlay);
  await tap('#tPause'); await frames(page, 4);
  const lockPause = await B(() => ({ locks: window.__locks, mode: __holdthat.state.mode, has: !!__holdthat.wakeLock }));
  check('touch: paused, the screen may sleep', lockPause.mode === 'pause' && lockPause.locks === 0 && !lockPause.has, lockPause);
  // Sound on the pause screen, by touch
  const sound = () => B(() => ({ muted: __holdthat.Audio.muted, words: document.getElementById('pauseSound').textContent, seen: !!document.getElementById('pauseSound').offsetParent }));
  const s1 = await sound(); await tap('#pauseSound'); await wait(100); const s2 = await sound(); await tap('#pauseSound'); await wait(100); const s3 = await sound();
  check('touch: the pause screen has a Sound button that mutes and unmutes', s1.seen && !s1.muted && s1.words === 'Sound: on' && s2.muted && s2.words === 'Sound: off' && !s3.muted && s3.words === 'Sound: on', { s1, s2, s3 });
  // the menus scroll under a real finger, in spite of the body's touch-action. Input.synthesizeScrollGesture moves nothing in this browser, not even a bare scroller, so the finger is sent by hand
  await tap('#pauseSettings'); await wait(100);
  check('touch: the look speed for a stick is not offered without a pad', await B(() => !document.getElementById('sPadLook').offsetParent));
  const swipe = async id => { await B(id => { document.getElementById(id).scrollTop = 0; }, id); await press(1, 300, 320); for (let y = 300; y >= 80; y -= 20) { await move(1, 300, y); await wait(16); } await lift(1); await wait(100); return B(id => document.getElementById(id).scrollTop, id); };
  const fitsSet = await B(() => { const s = document.getElementById('settings'), c = document.querySelector('#settings #settingsClose').getBoundingClientRect(); return s.scrollHeight <= s.clientHeight + 1 && c.bottom <= innerHeight && c.height > 0; });
  const scrolled = { settingsFits: fitsSet, settings: fitsSet ? null : await swipe('settings'), most: await B(() => { const s = document.getElementById('settings'); return s.scrollHeight - s.clientHeight; }) };
  await page.locator('#settingsClose').scrollIntoViewIfNeeded(); await tap('#settingsClose'); await wait(100); await tap('#pauseHelp'); await wait(100); scrolled.card = await B(() => { const h = document.getElementById('help'), c = document.querySelector('#help #helpClose').getBoundingClientRect(); return { open: !h.hidden && __holdthat.state.mode === 'help', fits: h.scrollHeight <= h.clientHeight + 1 && c.bottom <= innerHeight && c.height > 0 }; });
  check('touch: Settings at 844x390 fits the screen with its Back button on it, or scrolls under a real swipe (to its end, or 50 px); and the key card from the pause needs none: it fits the screen, its Back button on it', (scrolled.settingsFits || scrolled.settings > 0 && scrolled.settings >= Math.min(50, scrolled.most) - 1) && scrolled.card.open && scrolled.card.fits, scrolled);
  await B(() => __holdthat.closeHelp()); await B(() => { const b = __holdthat; if (b.state.mode === 'pause') b.togglePause(false); });
  // what iOS would zoom on, and whether it still fits, upright
  await page.setViewportSize({ width: 390, height: 844 });
  await B(() => { const b = __holdthat; b.toTitle(); }); await wait(100); await tap('#mpBtn'); await wait(200);
  const fields = await B(() => { const box = id => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return { id, size: parseFloat(getComputedStyle(e).fontSize), l: r.left, r: r.right, w: r.width }; }; document.getElementById('mpLobby').hidden = false; const out = ['mpName', 'mpServer', 'mpCode'].map(box); document.getElementById('mpLobby').hidden = true; return out; });
  check('touch: name, address and room code are 16px or more and fit at 390 wide', fields.every(f => f.size >= 16 && f.w > 50 && f.l >= 0 && f.r <= 390), fields);
  await tap('#mpBack'); await wait(100);
  // the title on a phone, with everything a server can add (the Board, Tell us): it never scrolls, nothing in it is past the screen's edge, and the strip at its foot covers no menu item (0.73.1 scrolled and covered Extras)
  const fit = []; await B(() => { for (const id of ['boardBtn', 'tellBtn']) document.getElementById(id).hidden = false; });
  for (const [width, height] of [[360, 640], [390, 664], [667, 320], [750, 340]]) { await page.setViewportSize({ width, height }); await wait(1200);
    fit.push(await B(() => { const t = document.getElementById('title'), r = e => e.getBoundingClientRect(), seen = e => r(e).width > 0 && r(e).height > 0;
      t.scrollLeft = t.scrollTop = 50; const moved = t.scrollLeft + t.scrollTop; t.scrollLeft = t.scrollTop = 0;
      const strip = [...t.querySelectorAll('.title-strip .by, .title-strip .tools > *')].filter(seen).map(r), items = [...t.querySelectorAll('.menu .menu-item')].filter(seen);
      const past = strip.filter(q => q.right > innerWidth + 0.5 || q.bottom > innerHeight + 0.5 || q.left < -0.5).length;
      const under = items.filter(e => strip.some(q => q.left < r(e).right && r(e).left < q.right && q.top < r(e).bottom && r(e).top < q.bottom)).map(e => e.id);
      const out = [...t.querySelectorAll('*')].filter(seen).filter(e => r(e).right > innerWidth + 0.5 || r(e).bottom > innerHeight + 0.5).map(e => (e.id || String(e.className)).slice(0, 24) + '@' + Math.round(r(e).right) + ',' + Math.round(r(e).bottom)).slice(0, 4);
      return { size: innerWidth + 'x' + innerHeight, moved, past, under, ...(moved ? { out } : {}) }; })); }
  await B(() => { for (const id of ['boardBtn', 'tellBtn']) document.getElementById(id).hidden = true; });
  check('touch: the title with the Board and Tell us at 360x640, 390x664, 667x320 and 750x340 does not scroll, its strip is on the screen and covers no menu item', fit.every(m => !m.moved && !m.past && !m.under.length), fit);
  await page.setViewportSize({ width: 844, height: 390 }); await wait(100);
  { const r = await afterwards(); check('touch: after the phone checks, fingers lifted leave nothing held in the next battle', r.ok, r); }

  /* ---------- the stick ---------- */
  await enter(); const [sx, sy, size] = await mid('#stick');
  const home = await B(() => { const r = document.getElementById('stick').getBoundingClientRect(), k = document.querySelector('#stick i').getBoundingClientRect(); return [k.left + k.width / 2 - r.left - r.width / 2, k.top + k.height / 2 - r.top - r.height / 2]; });
  await press(1, sx + 30, sy + 30); const first = await cmd();
  check('touch: the press alone gives a direction, with no move', Math.hypot(...first.move) > 0.5, first.move);
  await move(1, sx + 200, sy + 200); const diag = await cmd(), k1 = await knob();
  await move(1, sx + 2, sy + 1); const rest = await cmd();
  const edge = k1.travel * 0.12;
  await move(1, sx + edge + 1, sy); const small = await cmd();
  await move(1, sx + k1.travel, sy); const full = await cmd();
  check('touch: the knob rests in the middle, stops at the rim sized from the real stick, a diagonal far past the rim has magnitude 1, and the rim of the travel is full speed', Math.hypot(...home) < 0.5 && Math.abs(Math.hypot(...diag.move) - 1) < 0.01 && Math.abs(diag.move[0] + diag.move[1]) < 0.01 && Math.abs(k1.off - k1.travel) < 1 && Math.abs(k1.size - size) < 1 && k1.off < size / 2 && Math.abs(full.move[0] - 1) < 0.01, { home, diag: diag.move, mag: Math.hypot(...diag.move), k1, full: full.move });
  check('touch: a thumb resting by the middle is in the dead zone, and just past it the stick starts from almost nothing, not with a jump', rest.move[0] === 0 && rest.move[1] === 0 && small.move[0] > 0 && small.move[0] < 0.1, { rest: rest.move, small: small.move });
  await press(2, sx - 20, sy - 20); const second = await cmd(), k2 = await knob();
  await move(2, sx - 30, sy - 30); const secondMoved = await cmd();
  await lift(2); const secondOff = await cmd();
  await move(1, sx - k1.travel, sy); const still = await cmd();
  check('touch: a second finger on the stick neither steals it, nor moves it, nor ends it on its lift, and the first finger still drives it', Math.abs(second.move[0] - 1) < 0.01 && Math.abs(k2.off - k2.travel) < 1 && Math.abs(secondMoved.move[0] - 1) < 0.01 && Math.abs(secondOff.move[0] - 1) < 0.01 && Math.abs(still.move[0] + 1) < 0.01, { second: second.move, k2, secondMoved: secondMoved.move, secondOff: secondOff.move, still: still.move });
  await lift(1); const off = await cmd(), k3 = await knob();
  await press(1, sx + 40, sy); await cancel(); const cancelled = await cmd(), k4 = await knob();
  await press(1, sx, sy - 40); const again = await cmd();
  check('touch: lifting the stick finger stops it and sends the knob home, a cancel does the same, and the stick works again after', off.move[0] === 0 && off.move[1] === 0 && k3.off < 1 && cancelled.move[0] === 0 && k4.off < 1 && again.move[1] > 0.5, { off: off.move, k3, cancelled: cancelled.move, k4, again: again.move }); await lift(1);

  /* ---------- hands and feet, with a real thumb on the stick ---------- */
  const thumbUp = () => press(1, sx, sy - k1.travel), pushTap = async () => { const [x, y] = await mid('#tPush'); await press(2, x, y); await frames(page, 1); await lift(2); };
  // look and place: a soldier held to what the sim calls a surface, looking along `aim`
  const setUp = (arg) => B(({ pos, vel, aim, up, grab, star }) => { const b = __holdthat, T = b.THREE, me = b.player, V = a => new T.Vector3(...a), z = V(aim).normalize().negate(), x = V(up).cross(z).normalize(), y = z.clone().cross(x);
    if (star) { const st = b.world.stars.find(s => s.s && !s.minor); b.world.stars = [st]; const k = 1 / Math.sqrt(3); pos = [st.c.x + k * (st.s * k + 1.07), st.c.y + k * (st.s * k + 1.07), st.c.z + k * (st.s * k + 1.07)]; } else b.world.stars = [];
    b.P.bodyQ.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)); b.P.pitch = 0; me.pos.set(...pos); me.vel.set(...vel); me.grab = grab; me.contact = null; me.crawl = null; me.absorb = null; me.pushCd = 0; me.shieldT = 1e9; b.SET.trim = 0; }, arg);
  // these place a body on a face of a Sphere star, whatever map the run before left chosen
  await B(() => { __holdthat.SET.map = 'sphere'; }); await enter(); const third = 1 / Math.sqrt(3), faceT = [1 / Math.sqrt(6), 1 / Math.sqrt(6), -2 / Math.sqrt(6)], lookOff = [0, 1, 2].map(i => faceT[i] * Math.cos(0.52) + third * Math.sin(0.52));
  await setUp({ vel: [0, 0, 0], aim: lookOff, up: [third, third, third], grab: true, star: true }); await B(() => __holdthat.step(1)); await thumbUp();
  const round = await B(() => { const b = __holdthat, me = b.player, st = b.world.stars[0], last = me.pos.clone(); let back = 0, path = 0, prev = null; for (let i = 0; i < 240; i++) { b.step(1); const v = me.pos.clone().sub(last); path += v.length(); if (prev && v.dot(prev) < -0.3 * v.length() * prev.length()) back++; prev = v; last.copy(me.pos); } const k = 1 / Math.sqrt(3); return { back, path: +path.toFixed(1), far: me.pos.clone().sub(st.c).dot(new b.THREE.Vector3(k, k, k)) < 0, on: !!me.contact, move: b.pilot.cmd.move }; });
  check('touch: a thumb held up goes on over a star\'s edge and round, with no shaking at the edge', round.move[1] > 0.9 && round.back === 0 && round.path > 18 && round.far && round.on, round); await lift(1);
  // landing at 12 m/s with the thumb still up, then a real tap on Push inside the fold
  await B(() => { __holdthat.SET.autoCatch = 1; }); // (Auto grab on: off, a wall with no thumb on Grab sends you off again)
  await enter(); await setUp({ pos: [0, 20, 60 - 1.05 - 3], vel: [0, 12 * Math.sin(0.5), 12 * Math.cos(0.5)], aim: [0, 0.3, -1], up: [0, 1, 0], grab: false }); await thumbUp();
  const land = await B(() => { const b = __holdthat, me = b.player; for (let i = 0; i < 40 && !me.absorb && !me.grab; i++) b.step(1); return { fold: !!me.absorb, v: +me.vel.length().toFixed(2) }; });
  await pushTap(); const kick = await B(() => { const b = __holdthat; b.step(1); return { v: +b.player.vel.length().toFixed(2), kicks: b.pilot.stats.kicks }; });
  check('touch: landing with the thumb up folds, and a tap on Push kicks through at speed', land.fold && land.v > 5 && kick.v > 12 && kick.kicks === 1, { land, kick }); await lift(1); await B(() => { __holdthat.SET.autoCatch = 0; });
  // a real tap on Push in the middle of a crawl leaves along the crosshair
  await enter(); await setUp({ pos: [0, 20, 60 - 1.07], vel: [0, 0, 0], aim: [0, 0.5, -1], up: [0, 1, 0], grab: true }); await B(() => __holdthat.step(1)); await press(1, sx + k1.travel, sy); await B(() => __holdthat.step(20));
  const crawling = await B(() => !!__holdthat.player.crawl); await pushTap();
  const aimOff = await B(() => { const b = __holdthat; b.step(1); const c = b.pilot.cmd, me = b.player; return { deg: +(me.vel.angleTo(new b.THREE.Vector3(...c.aim)) * 180 / Math.PI).toFixed(3), v: +me.vel.length().toFixed(2) }; });
  check('touch: a tap on Push mid-crawl goes where the crosshair is', crawling && aimOff.v >= PUSH_MIN && aimOff.deg < 0.5, { crawling, aimOff }); await lift(1);
  await B(() => { __holdthat.SET.trim = 1; });

  /* ---------- the orders panel ---------- */
  const panel = () => B(() => document.body.classList.contains('orders-open'));
  const tapAt = async (id, x, y, ms = 60) => { const t = Date.now() / 1000; at = t; await press(id, x, y); at = t + ms / 1000; await lift(id); at = 0; };
  const picked = () => B(() => [...document.querySelectorAll('#pickToons button.on')].map(b => b.textContent));
  const ordersOf = () => B(() => { const b = __holdthat; return { orders: b.pilot.stats.orders, kinds: b.world.armies[b.pilot.side].orders.map(o => o && o.kind), stars: b.world.armies[b.pilot.side].orders.map(o => o && o.star ? o.star.i : -1) }; });
  // what the panel may not touch. A box only counts while it can be seen, and so does a button: Say is in the panel only with Voice orders on
  const layout = () => B(() => { const rect = e => e.getBoundingClientRect(), seen = e => { const r = rect(e); return r.width && r.height && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden'; }, hits = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const p = rect(document.getElementById('orders')), cross = rect(document.getElementById('cross')), others = [...document.querySelectorAll('#touch button,#stick,#left,#top,#right,#objective,#gatehud,#prompt,#hint,#killfeed,#turnhint')].filter(seen), btns = [...document.querySelectorAll('#orders button')].filter(seen);
    return { panel: [p.left, p.top, p.right, p.bottom].map(Math.round), inside: p.left >= 0 && p.top >= 0 && p.right <= innerWidth && p.bottom <= innerHeight, clearOfCross: !hits(p, cross), belowCross: p.top - cross.bottom, over: others.filter(e => hits(p, rect(e))).map(e => e.id), mid: document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.tagName,
      buttons: btns.length, shortest: Math.min(...btns.map(b => rect(b).height)), overflow: btns.filter(b => b.scrollWidth > b.clientWidth || b.scrollHeight > b.clientHeight).map(b => b.textContent), row: btns.filter(b => b.dataset.t).map(b => b.textContent).join(' ') }; });
  // stand off the face of a real star, looking square at it. The view's own ray, worked out here: how far it passes from the star's middle, against a size well inside the star
  const aimAt = async n => { await B(n => { const b = __holdthat, st = b.world.cover[n], me = b.player; me.pos.set(st.c.x, st.c.y, st.c.z + st.h.z + 6); me.vel.set(0, 0, 0); b.P.bodyQ.identity(); b.P.pitch = 0; b.step(1); }, n); await frames(page, 2); return B(n => { const b = __holdthat, st = b.world.cover[n], o = b.camera.getWorldPosition(new b.THREE.Vector3()), d = b.camera.getWorldDirection(new b.THREE.Vector3()), v = st.c.clone().sub(o), off = v.clone().addScaledVector(d, -v.dot(d)).length(); return { i: st.i, off, inner: Math.min(st.h.x, st.h.y, st.h.z) / 2, ahead: v.dot(d) > 0 }; }, n); };
  // one sweep of three sizes; the details name only the sizes that fail
  const panelBad = [], orderBad = [];
  for (const [n, [w, h]] of [[844, 390], [390, 844], [568, 320]].entries()) {
    const size = `${w}x${h}`; await page.setViewportSize({ width: w, height: h }); await enter(0, {}); await frames(page, 2);
    const opens = await openOrders(); await frames(page, 2); const l = await layout();
    if (!(opens && l.inside && l.clearOfCross && l.belowCross >= 20 && !l.over.length && l.mid === 'CANVAS' && l.buttons === 11 && l.shortest >= 44 && !l.overflow.length && l.row === '1 2 3 4 5 All')) panelBad.push({ size, opens, l });
    // a different star each time, so an order that always named the same one fails
    const aim = await aimAt(n);
    await tap('#pickToons button[data-t="1"]'); const pick = await picked(), stays = await panel(), sel = await B(() => __holdthat.P.selected === 1);
    const o0 = await ordersOf(); await tap('#orders button[data-order="hold"]'); const closed = !await panel(); await B(() => __holdthat.step(2)); const o1 = await ordersOf();
    if (!(aim.ahead && aim.off < aim.inner && pick.join() === '2' && stays && sel && closed && o1.orders === o0.orders + 1 && o1.kinds[1] === 'hold' && o1.stars[1] === aim.i && o1.stars.every((v, t) => t === 1 || v === o0.stars[t]))) orderBad.push({ size, aim, pick, stays, sel, closed, o0, o1 });
  }
  check('touch: at 844x390, 390x844 and 568x320 Orders opens the panel on screen, clear of the crosshair, the controls and every HUD box, with eleven buttons each at least 44px tall and the words inside them', !panelBad.length, panelBad);
  check('touch: at 844x390, 390x844 and 568x320, with the crosshair on a star, a toon picked on the row is marked with the panel staying, and Hold that star orders only that toon onto that star and closes the panel', !orderBad.length, orderBad);
  await page.setViewportSize({ width: 844, height: 390 }); await enter(0, {}); await frames(page, 2); const cv = await canvasAt();
  await openOrders(); check('touch: a look drag turns the view with the panel open, and leaves it open', await dragTurns(1, cv[0], cv[1]) && await panel());
  await tapAt(1, cv[0], cv[1], 900); check('touch: a long press on the canvas is not a tap: the panel stays', await panel());
  await tapAt(1, cv[0], cv[1]); check('touch: a plain tap on the canvas closes the panel', !await panel());
  await openOrders(); await press(1, cv[0], cv[1]); await move(1, cv[0] - 20, cv[1]); await tapAt(2, cv[0] + 60, cv[1] + 40); check('touch: a tap by a second finger closes it during a look drag', !await panel());
  await move(1, cv[0] - 40, cv[1]); await lift(1); check('touch: and the dragging finger leaving does not open it again', !await panel());
  await openOrders(); await press(1, cv[0], cv[1]); await cancel(); check('touch: a touch taken away by the system is not a tap', await panel());
  await tap('#tOrders'); check('touch: a second tap on Orders closes it', !await panel());
  await openOrders(); s0 = await shots(); await tap('#tFire'); await B(() => __holdthat.step(2)); check('touch: a tap on Fire fires, and as a tap elsewhere closes the panel', await shots() === s0 + 1 && !await panel(), await shots());
  await openOrders(); { const [x, y] = await mid('#tFire'); await tapAt(1, x, y, 900); await B(() => __holdthat.step(2)); check('touch: holding Fire keeps the panel open', await panel()); }
  await tap('.toon[data-t="2"]'); await wait(150); await frames(page, 2); check('touch: a toon tile on the HUD picks for the panel and leaves it open', (await picked()).join() === '3' && await panel(), await picked());
  // the thumb that aims stays down while the other taps
  { const aim = await aimAt(2), o0 = await ordersOf(); await press(1, cv[0], cv[1]); await tapAt(2, ...(await mid('#orders button[data-order="hold"]')).slice(0, 2)); await lift(1); await B(() => __holdthat.step(2)); const o1 = await ordersOf();
    check('touch: an order tapped while another finger aims is given, on the star aimed at', o1.orders === o0.orders + 1 && o1.stars[2] === aim.i && !await panel(), { aim, o1 }); }
  // a finger that slides off a button changes its mind
  await openOrders(); { const [x, y] = await mid('#orders button[data-order="gate"]'), o0 = await ordersOf(); await press(1, x, y); await move(1, x, y - 120); await lift(1); await B(() => __holdthat.step(2)); check('touch: a finger sliding off an order gives nothing', (await ordersOf()).orders === o0.orders && await panel()); }
  await enter(0, {}); await openOrders(); await tap('#pickToons button[data-t="0"]'); await tap('#pickToons button[data-t="all"]'); const allOn = await picked();
  { const o0 = await ordersOf(); await tap('#orders button[data-order="gate"]'); await B(() => __holdthat.step(2)); const o1 = await ordersOf();
    check('touch: All is marked alone, and an order from it reaches the whole army', allOn.join() === 'All' && o1.orders === o0.orders + 1 && o1.kinds.length === 5 && o1.kinds.every(k => k === 'gate'), { allOn, o1 });
    await openOrders(); check('touch: the panel shows that order lit', await B(() => document.querySelector('#orders button[data-order="gate"]').classList.contains('on'))); await tap('#tOrders'); }
  await enter('train', {}); const orderWords = await B(() => { const b = __holdthat; for (let i = 0; i < b.tutorial.steps.length && b.tutorial.steps[b.tutorial.step].t !== 'Give an order'; i++) b.tutorialNext(); return document.getElementById('promptS').innerHTML; });
  check('touch: the tutorial names the Orders button for an order', /press <kbd>Orders<\/kbd>/.test(orderWords) && !/on the HUD/.test(orderWords), orderWords);

  /* ---------- the way back to the gun ---------- */
  // a cut is the blade on its arc, then its wait
  const cutting = () => B(() => !!__holdthat.player.arc || __holdthat.player.slashCd > 0);
  const hand = () => B(() => { const s = __holdthat.player; return { hand: s.hand, blade: s.blade }; });
  const buttons = async () => { await frames(page, 2); return { blade: await label('#tBlade'), fire: await B(() => document.getElementById('tFire').textContent), off: await B(() => document.getElementById('tFire').classList.contains('off')) }; };
  await enter(); const b0 = await buttons(), h0 = await hand();
  check('touch: gun in hand: the buttons read Knife and Fire', h0.hand === 'gun' && b0.blade === 'Knife' && b0.fire === 'Fire', { h0, b0 });
  await tap('#tBlade'); await B(() => __holdthat.step(2)); const b1 = await buttons(), h1 = await hand();
  check('touch: a tap on Blade with the gun in hand cuts, and draws the blade: Gun and Cut', h1.hand === 'blade' && await cutting() && b1.blade === 'Gun' && b1.fire === 'Cut', { h1, b1 });
  s0 = await shots(); await B(() => __holdthat.step(60)); const idle = await cutting(); await tap('#tFire'); await B(() => __holdthat.step(2));
  check('touch: with the blade in hand Fire cuts, it does not shoot', !idle && await cutting() && await shots() === s0, { idle, shots: await shots(), s0 });
  await B(() => __holdthat.step(60));
  await tap('#tBlade'); await B(() => __holdthat.step(2)); const b2 = await buttons(), h2 = await hand();
  check('touch: a tap on Gun swaps back, with no cut: Knife and Fire', h2.hand === 'gun' && h2.blade && !await cutting() && b2.blade === 'Knife' && b2.fire === 'Fire', { h2, b2 });
  s0 = await shots(); await tap('#tFire'); await B(() => __holdthat.step(2));
  check('touch: and Fire shoots again', await shots() === s0 + 1, await shots());
  await B(() => __holdthat.step(60)); await tap('#tBlade'); await B(() => __holdthat.step(2)); const h3 = await hand(), b3 = await buttons();
  check('touch: and Blade draws again, the round trip closed', h3.hand === 'blade' && b3.blade === 'Gun' && b3.fire === 'Cut', { h3, b3 });
  await B(() => __holdthat.step(60));
  { const [x, y] = await mid('#tBlade'), t = Date.now() / 1000; at = t; await press(1, x, y); at = 0; await wait(450); await B(() => __holdthat.step(2)); await frames(page, 2); const armed = await label('#tBlade'); at = t + 0.45; await lift(1); at = 0; await B(() => __holdthat.step(2)); const h4 = await hand(), b4 = await buttons();
    check('touch: holding Gun is the guard: Guard while it is up, and the blade still in hand after', armed === 'Guard' && h4.blade && h4.hand === 'blade' && await B(() => __holdthat.world.blades.length) === 0 && b4.blade === 'Gun', { armed, h4, b4 }); }
  { const acts = async ms => { await B(() => { __holdthat.player.windup = null; __holdthat.step(60); }); const [x, y] = await mid('#tKick'), t = Date.now() / 1000; at = t; await press(1, x, y); at = 0; await B(() => __holdthat.step(1)); const a = await B(() => (__holdthat.player.windup || {}).act); if (ms) { await wait(ms); await B(() => __holdthat.step(1)); } const b = await B(() => (__holdthat.player.windup || {}).act); await lift(1); await B(() => __holdthat.step(60)); return [a, b]; };
    const one = await acts(0), two = await acts(400); check('touch: Kick is one foot at the press, and held, both', one[0] === 'kick' && two[0] === 'kick' && two[1] === 'kick2', { one, two }); }
  { await frames(page, 2); const shown = await page.locator('#tThrow').isVisible(); await tap('#tThrow'); await B(() => __holdthat.step(2)); await frames(page, 2); const h5 = await hand(), b5 = await buttons(), hid = !await page.locator('#tThrow').isVisible();
    check('touch: Throw is there with the blade in hand and gone with it', shown && hid, { shown, hid });
    check('touch: Throw throws: the gun in hand, the blade gone', !h5.blade && h5.hand === 'gun' && await B(() => __holdthat.world.blades.length) === 1 && b5.blade === 'Gone' && b5.fire === 'Fire', { h5, b5 }); }

  // the other loadouts: reached by the battle's own arms, set before any weapon is issued
  const withArms = async arms => { await enter(); await B(a => { const b = __holdthat, w = b.world, s = b.player; w.arms = a; s.blade = a !== 'guns'; s.hand = a === 'guns' ? 'gun' : 'blade'; b.step(1); }, arms); };
  await withArms('blades'); const bl = await buttons();
  check('touch: blades only: Knife and Cut, with no gun to offer', bl.blade === 'Knife' && bl.fire === 'Cut' && !bl.off, bl);
  await tap('#tBlade'); await B(() => __holdthat.step(2));
  check('touch: blades only: a tap on Blade is a guard, not a cut, and the blade stays in hand', !await cutting() && (await hand()).hand === 'blade', await hand());
  await B(() => __holdthat.step(60));
  { await frames(page, 2); await tap('#tThrow'); await B(() => __holdthat.step(2)); const after = await buttons();
    check('touch: blades only: after the throw both hands are free, and Fire and Knife are ropes', after.blade === 'Rope' && after.fire === 'Rope' && !after.off && (await hand()).hand === null, { after, hand: await hand() }); }
  await withArms('guns'); const gn = await buttons();
  s0 = await shots(); await tap('#tFire'); await B(() => __holdthat.step(2));
  check('touch: guns only: Fire reads Fire and shoots, and there is no Blade button at all', gn.fire === 'Fire' && await shots() === s0 + 1 && !await page.locator('#tBlade').isVisible(), gn);
  await B(() => { __holdthat.player.carry = { flag: 1 }; }); await frames(page, 2);
  check('touch: guns only: carrying a flag the button comes back, to throw it', await page.locator('#tBlade').isVisible() && await label('#tBlade') === 'Flag', await label('#tBlade')); await B(() => { __holdthat.player.carry = null; });
  await enter(); await frames(page, 2);
  check('touch: and a battle with blades has the button again', await page.locator('#tBlade').isVisible() && await label('#tBlade') === 'Knife', await label('#tBlade'));

  await enter(); await B(() => { const s = __holdthat.player; s.zombie = true; s.hand = null; s.blade = false; }); const zb = await buttons();
  check('touch: a zombie: Claw on both buttons', zb.blade === 'Claw' && zb.fire === 'Claw' && !zb.off, zb);
  await enter(); await B(() => { const s = __holdthat.player; s.carry = { flag: 1 }; s.hand = 'blade'; }); const fl = await buttons();
  const flSmall = await B(() => document.getElementById('tBlade').lastChild.textContent);
  check('touch: carrying a flag with the blade in hand: Flag, tap for the gun, and Fire dim since a carrier cannot cut', fl.blade === 'Flag' && flSmall === 'tap: gun' && fl.off, { fl, flSmall });
  await tap('#tBlade'); await B(() => __holdthat.step(2)); const fg = await hand(), fb = await buttons();
  check('touch: a tap on Flag with the blade in hand gets the gun back, and Fire is lit again', fg.hand === 'gun' && fb.blade === 'Flag' && fb.fire === 'Fire' && !fb.off, { fg, fb });
  await tap('#tBlade'); await B(() => { __holdthat.step(2); __holdthat.player.carry = null; });
  // the machine gun, on the Hull: away from it there is no button; beside it one comes up, a tap takes the gun, and a tap leaves it
  await enter('tdm', { side: 0, map: 'hull', arms: 'standard' }); await frames(page, 2); const useHid = !await page.locator('#touch #tUse').isVisible();
  await B(() => { const b = __holdthat, s = b.player, g = b.world.guns[0]; s.contact = null; s.grab = false; s.vel.set(0, 0, 0); s.pos.copy(g.seat).addScaledVector(g.up, 1.5); b.step(1); }); await frames(page, 3);
  const useBtn = () => B(() => { const u = document.querySelector('#touch #tUse'), b = __holdthat; return { shown: !u.hidden, words: [u.firstChild.textContent, u.lastChild.textContent], armed: u.classList.contains('armed'), mount: b.player.mount, by: b.world.guns[0].by === b.player.id }; });
  const useTap = async () => { if (await page.locator('#touch #tUse').isVisible()) await tap('#touch #tUse'); await B(() => __holdthat.step(2)); await frames(page, 3); return useBtn(); }; // (a button that is not there is a failed check, not a tap that throws)
  const u0 = await useBtn(), u1 = await useTap(), u2 = await useTap();
  check('touch: beside the machine gun a button comes up reading Use, the gun; a tap on it takes the gun and it reads Leave; a tap on that leaves the gun', useHid && u0.shown && u0.words.join(' ') === 'Use the gun' && u0.mount == null && u1.mount === 0 && u1.by && u1.words[0] === 'Leave' && u1.armed && u2.mount == null && !u2.by && u2.words[0] === 'Use', { useHid, u0, u1, u2 });
  check('touch: and with the gun in hand a tap on Flag does not draw the blade', (await hand()).hand === 'gun', await hand());

  /* ---------- the ropes: two hold buttons, by real touches, one rope a thumb ---------- */
  const wall = async () => { await enter(); await B(() => { const b = __holdthat, me = b.player; b.world.stars = []; b.world.cover = []; for (const s of b.world.soldiers) if (s !== me) s.dormant = true; me.pos.set(0, 0, -30); me.vel.set(0, 0, 0); me.lines = 2; b.step(1); me.pos.set(0, 0, -30); me.vel.set(0, 0, 0); }); await frames(page, 2); };
  const lineOf = () => B(() => { const b = __holdthat, s = b.player, l = s.line; return { on: !!l, side: l && l.side, sides: [s.line, s.line2].filter(Boolean).map(r => r.side).sort((x, y) => x - y), lines: b.pilot.stats.lines, whips: b.pilot.stats.whips, whip: !!s.whip }; });
  await wall(); { const [x, y] = await mid('#tLineR'), q = await quat(); await press(1, x, y); await B(() => __holdthat.step(1)); const on = await lineOf(), lit = await B(() => document.getElementById('tLineR').classList.contains('on')); await B(() => __holdthat.step(30)); await frames(page, 2);
    check('touch line: a press on Rope R fires off the right shoulder, the button lit', on.on && on.side === 1 && on.lines === 1 && lit, { on, lit }); check('touch line: the reel does not roll the view', !turned(q, await quat()));
    await lift(1); await B(() => __holdthat.step(1)); check('touch line: the lift lets go', !(await lineOf()).on); }
  await wall(); { const [x, y] = await mid('#tLineL'); await press(1, x, y); await B(() => __holdthat.step(1)); const on = await lineOf(); await cancel(); await frames(page, 2); await B(() => __holdthat.step(1)); const off = await lineOf(); check('touch line: Rope L fires off the left, and a touch taken away lets go', on.on && on.side === -1 && !off.on, { on, off }); }
  await wall(); { const l = await mid('#tLineL'), r = await mid('#tLineR'); await press(1, l[0], l[1]); await B(() => __holdthat.step(1)); await press(2, r[0], r[1]); await B(() => __holdthat.step(1)); const both = await lineOf(), lit = await B(() => ['tLineL', 'tLineR'].every(i => document.getElementById(i).classList.contains('on'))); await lift(2); await B(() => __holdthat.step(1)); const one = await lineOf(); await lift(1); await B(() => __holdthat.step(1)); const none = await lineOf(); check('touch line: both thumbs down at once: both ropes, both lit, and each lift lets go of its own', both.sides.join() === '-1,1' && lit && one.sides.join() === '-1' && !none.on, { both, lit, one, none }); }
  await wall(); await B(() => { const b = __holdthat, me = b.player, o = b.world.soldiers.find(s => s.army !== me.army); o.dormant = false; o.pos.set(0, 0, -44); o.vel.set(0, 0, 0); o.ai.think = 99; o.line = { side: 1, at: me.pos.clone(), body: me, r: 14, u: 0, t: 0, v0: 0 }; me.hookedBy = o; }); await frames(page, 3); { const t = await B(() => document.getElementById('hint').innerHTML); check('touch line: a rope on you: the hint names the Blade button', /Roped/.test(t) && /<kbd>Knife<\/kbd>/.test(t), t); }
  await wall(); { const [x, y] = await mid('#tLineR'), t = Date.now() / 1000; at = t; await press(1, x, y); at = t + 0.03; await lift(1); at = 0; await B(() => __holdthat.step(1)); const n = (await lineOf()).lines; await B(() => __holdthat.step(1)); check('touch line: a tap between two sim steps still fires, and does not stay out', n === 1 && !(await lineOf()).on, n); }
  await wall(); { const [x, y] = await mid('#tLineR'); await press(1, x, y); await B(() => __holdthat.step(1)); await B(() => __holdthat.togglePause(true)); await B(() => __holdthat.step(2)); const off = await lineOf(), lit = await B(() => document.getElementById('tLineR').classList.contains('on')); await B(() => __holdthat.togglePause(false)); await lift(1); await B(() => __holdthat.step(2)); const after = await lineOf(); check('touch line: a pause lets go, and the finger still down fires nothing after', !off.on && !lit && !after.on && after.lines === 1, { off, lit, after }); }
  await wall(); { const [x, y] = await mid('#tLineR'); await B(() => { __holdthat.player.vel.set(0, 20, 0); }); await press(1, x, y); await B(() => __holdthat.step(20)); await lift(1); await B(() => __holdthat.step(1)); const w = await lineOf(); await frames(page, 2); check('touch line: a real whip off the button, the chip up', w.whip && w.whips === 1 && await B(() => !document.getElementById('whipchip').hidden), w); }
  // in the floating room frozen legs still fire a rope (line.js canLine); frozen arms do not
  await wall(); await B(() => { const s = __holdthat.player; s.fr.legs = true; }); await frames(page, 3); const legsLit = await B(() => ['tLineL', 'tLineR'].every(i => !document.getElementById(i).classList.contains('off')));
  await B(() => { const s = __holdthat.player; s.fr.arms = true; }); await frames(page, 3); check('touch line: both buttons stay lit with frozen legs, and dim with frozen arms', legsLit && await B(() => ['tLineL', 'tLineR'].every(i => document.getElementById(i).classList.contains('off'))), { legsLit });
  await wall(); await frames(page, 3); const lineLabel = await B(() => [document.getElementById('tLineL').textContent, document.getElementById('tLineR').textContent]); check('touch line: the buttons say which and how many, which is endless as the settings come', /L · ∞/.test(lineLabel[0]) && /R · ∞/.test(lineLabel[1]), lineLabel);
  await wall(); await frames(page, 3); const st0 = await B(() => document.getElementById('tStow').textContent); await tap('#tStow'); await B(() => __holdthat.step(1)); await frames(page, 3);
  const st1 = await B(() => { const s = __holdthat.player; return { stowed: s.stowed, hand: s.hand, text: document.getElementById('tStow').textContent, fire: document.getElementById('tFire').textContent, blade: document.getElementById('tBlade').textContent, off: ['tFire', 'tBlade'].some(i => document.getElementById(i).classList.contains('off')) }; });
  check('touch hands: a real tap on Hands frees both, Hands says Draw, and Fire and Knife are the two ropes', /^Hands/.test(st0) && st1.stowed && st1.hand === null && /^Draw.*hands free/.test(st1.text) && st1.fire === 'Rope' && /^Rope/.test(st1.blade) && !st1.off, { st0, st1 });
  s0 = await shots(); const freeRopes = []; for (const b of ['#tFire', '#tBlade']) { const [x, y] = await mid(b); await press(1, x, y); await B(() => __holdthat.step(2)); freeRopes.push((await lineOf()).on); await lift(1); await B(() => __holdthat.step(2)); freeRopes.push((await lineOf()).on); }
  check('touch hands: Fire and Knife held are a rope each, let go with the thumb, with no shot and no weapon drawn', freeRopes.map(Boolean).join() === 'true,false,true,false' && await shots() === s0 && await B(() => __holdthat.player.stowed), freeRopes);
  await tap('#tStow'); await B(() => __holdthat.step(2)); await frames(page, 3); const st2 = await B(() => { const s = __holdthat.player; return { stowed: s.stowed, hand: s.hand, text: document.getElementById('tStow').textContent }; });
  check('touch hands: a tap on Draw takes the weapon out with no shot', !st2.stowed && st2.hand === 'gun' && await shots() === s0 && /^Hands/.test(st2.text), st2);
  // where they sit: clear of the thumbs' other controls, the crosshair, the aids under it and every HUD box, at every size, in a drill and in an arena, each with its own set of boxes
  const lineLayout = () => B(() => { const rect = e => e.getBoundingClientRect(), seen = e => { const r = rect(e); return r.width && r.height && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden'; }, hits = (a, b) => a.left < b.right + 1 && b.left < a.right + 1 && a.top < b.bottom + 1 && b.top < a.bottom + 1;
    document.getElementById('whipchip').hidden = false; const out = { buttons: [], over: [], off: [], size: [] }, others = [...document.querySelectorAll('#touch button,#stick,#left,#top,#right,#objective,#gatehud,#prompt,#hint,#killfeed,#turnhint,#cross,#eta,#whipchip')].filter(e => seen(e) && !/^t(Line|Stow)/.test(e.id));
    for (const id of ['tLineL', 'tLineR', 'tStow']) { const b = document.getElementById(id), r = rect(b); out.buttons.push(seen(b)); out.size.push(Math.round(r.height)); if (!(r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight)) out.off.push(id); for (const o of others) if (hits(r, rect(o))) out.over.push(`${id}/${o.id}`); }
    { const [x, y, z] = ['tLineL', 'tLineR', 'tStow'].map(i => rect(document.getElementById(i))); if (hits(x, y) || hits(x, z) || hits(y, z)) out.over.push('each other'); } document.getElementById('whipchip').hidden = true; return out; });
  // one sweep of four sizes in a drill and in an arena; the details name only the cases that fail
  const placeBad = [], wayBad = [];
  for (const [w, h] of [[844, 390], [390, 844], [568, 320], [320, 568]]) for (const battle of [0, 'tdm']) {
    const where = `${w}x${h} ${battle === 'tdm' ? 'arena' : 'drill'}`;
    await page.setViewportSize({ width: w, height: h }); await enter(battle, battle === 'tdm' ? { side: 0 } : {}); await frames(page, 3); const l = await lineLayout();
    if (!(l.buttons.every(Boolean) && !l.off.length && !l.over.length && l.size.every(v => v >= 44))) placeBad.push({ where, l });
    if (battle === 0) { await tap('#tOrders'); await frames(page, 2); const hid = await B(() => getComputedStyle(document.getElementById('tLineR')).display); await tap('#tOrders'); await frames(page, 2); const back = await page.locator('#tLineR').isVisible(); if (!(hid === 'none' && back)) wayBad.push({ where, hid, back }); }
  }
  check('touch line: at 844x390, 390x844, 568x320 and 320x568, in a drill and in an arena, the line and Hands buttons are on screen, at least 44px, touching nothing', !placeBad.length, placeBad);
  check('touch line: at 844x390, 390x844, 568x320 and 320x568 the line buttons give way to the Orders panel and come back', !wayBad.length, wayBad);
  await page.setViewportSize({ width: 844, height: 390 });

  await B(() => { const b = __holdthat; b.setManual(false); b.toTitle(); }); await frames(page);

  /* ---------- online: a real room on the real server, and a tap has to get there ---------- */
  // the mirror's hand comes back from the server, so it only changes if the tap reached it. Commands go out at 30 Hz unless urgent, which only drops an edge when frames beat 33 ms: a real phone's do, a loaded
  // software-rendered page's do not. So drawing is off, and below this page's clock runs at a quarter speed, which makes its frames look that fast to the send gate. The touches, the socket and the server are real
  const guestCtx = await browser.newContext({ viewport: { width: 800, height: 450 } }), guest = await guestCtx.newPage(); watch(guest);
  await guest.goto(url); await guest.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
  for (const pg of [page, guest]) await pg.evaluate(() => { const b = __holdthat; b.renderer.render = () => { }; b.composer.render = () => { }; });
  for (const [pg, name] of [[page, 'Phone'], [guest, 'Idle']]) { await pg.click('#mpBtn'); await pg.fill('#mpName', name); await pg.click('#mpConnectBtn'); await pg.waitForFunction(() => !document.getElementById('mpLobby').hidden, null, { polling: 100, timeout: 8000 }); }
  await page.click('#mpBattle button[data-v="duel"]'); await page.click('#mpCreate'); await page.waitForFunction(() => !document.getElementById('mpRoom').hidden, null, { polling: 100, timeout: 8000 });
  const code = await B(() => document.getElementById('mpRoomCode').textContent);
  await guest.waitForFunction(c => !!document.querySelector(`#mpRooms button[data-code="${c}"]`), code, { polling: 100, timeout: 8000 }); await guest.locator(`#mpRooms button[data-code="${code}"]`).dispatchEvent('click'); // as in e2e-lib.cjs: the list is written again under a real click
  await page.waitForFunction(() => document.querySelectorAll('#mpSides li:not(.away)').length === 2, null, { polling: 100, timeout: 8000 }); await page.click('#mpStart');
  for (const pg of [page, guest]) { await pg.waitForFunction(() => ['intro', 'play'].includes(__holdthat.state.mode), null, { polling: 100, timeout: 8000 }); await pg.evaluate(() => __holdthat.skipIntro()); await pg.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 100, timeout: 8000 }); }
  await wait(1500);
  const handIs = want => page.waitForFunction(w => __holdthat.player.hand === w, want, { polling: 'raf', timeout: 4000 }).then(() => true, () => false);
  await B(() => { const real = performance.now.bind(performance), t0 = real(); performance.now = () => t0 + (real() - t0) / 4; window.__gaps = []; let l = performance.now(); const f = () => { const n = performance.now(); window.__gaps.push(n - l); l = n; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const tally = { draws: 0, swaps: 0, labelled: 0 }, TAPS = 10;
  for (let i = 0; i < TAPS; i++) {
    await tap('#tBlade'); if (await handIs('blade')) tally.draws++; await wait(30 + i * 7);
    await frames(page, 2); if (await label('#tBlade') === 'Gun') tally.labelled++;
    await tap('#tBlade'); if (await handIs('gun')) tally.swaps++; await wait(30 + i * 7);
  }
  const net = await B(() => ({ online: __holdthat.state.online, fps: Math.round(__holdthat.fps), active: !__holdthat.player.full, framesInsideGate: Math.round(100 * window.__gaps.filter(g => g <= 33).length / window.__gaps.length) + '%' }));
  check(`touch online: in a real room, ${TAPS} of ${TAPS} taps on Gun swap back and ${TAPS} of ${TAPS} taps on Blade draw, as the server tells it`, net.online && tally.swaps === TAPS && tally.draws === TAPS && tally.labelled === TAPS, { ...tally, ...net });
  await guestCtx.close();
  await B(() => { const b = __holdthat; b.toTitle(); }); await frames(page);
  // out of your body on a phone: its button leaves it and the stick does not, Take takes and does not enter, the buttons carry the ghost's names and the body's again after
  {
  await B(() => { const b = __holdthat; b.setManual(false); b.startBattle('tdm', { map: 'steel' }); b.skipIntro(); b.setManual(true); b.step(30); b.ops({ op: 'set', id: b.player.id, ice: 'torso' }); b.step(2); }); await frames(page, 3);
  { const [x, y] = await mid('#stick'); await press(1, x, y); await move(1, x, y - 45); await frames(page, 3); await lift(1); } const byStick = await B(() => { __holdthat.step(2); return __holdthat.ghostNow.on; }); await frames(page, 2); await tap('#ghostOut');
  const gone = await B(() => { __holdthat.step(2); return __holdthat.ghostNow.on; }), foe = await B(() => __holdthat.world.soldiers.find(s => s.army.side === 1 && !s.full).id);
  // he rises out of his body and glides on for a moment: ahead of each press he is stopped and the foe put before his eyes again
  const ahead = async () => { await B(id => { const b = __holdthat, c = b.camera, s = b.world.soldiers[id]; s.pos.copy(c.getWorldDirection(c.position.clone()).multiplyScalar(15).add(c.position)); if (s.rpos) s.rpos.copy(s.pos); s.vel.set(0, 0, 0); b.ghostNow.v = [0, 0, 0]; b.ghostNow.t = 0; }, foe); }; await ahead();
  await frames(page, 3); const names = [await label('#tFire'), await label('#tTuck'), await label('#tBlade')]; { const [x, y] = await mid('#tFire'); await ahead(); await press(1, x, y); } await frames(page, 3); const took = await B(() => ({ on: __holdthat.ghostNow.on, id: (__holdthat.ghostNow.hold || {}).id })); await lift(1); await frames(page, 2);
  await tap('#tTuck'); const stopped = await B(() => { __holdthat.step(2); return !!__holdthat.world.still; }); await ahead(); await tap('#tPush'); const into = await B(() => { __holdthat.step(2); return __holdthat.player.id; }); await frames(page, 3); const again = [await label('#tFire'), await label('#tTuck'), await label('#tPush')];
  await tap('#ghostOut'); const out = await B(() => { __holdthat.step(2); return __holdthat.ghostNow.on; });
  check('phone: out of your body by its button and never by the stick, Take takes, Stop time stops, Enter enters and Leave this body leaves', !byStick && gone && took.on && took.id === foe && names.join() === 'Take,Stop time,Freeze' && stopped && into === foe && again.join() === 'Fire,Tuck,Push' && out, { byStick, gone, took, foe, names, stopped, into, again, out });
  }
  await B(() => __holdthat.setManual(false));
  await ctx.close();
  await phoneChecks({ browser, url, check, watch });
  await lookChecks({ browser, url, check, watch });
  await keysChecks({ browser, url, check, watch });
}

// The phone checks that were inline in tools/e2e.cjs: an upright phone at twice the pixels, tapped through Playwright and CDP. The arena's controls in reach,
// the words a phone reads naming its buttons, a pad in a phone's hand, the hint line, the clinch, the flag and the loadouts with one weapon
async function phoneChecks({ browser, url, check, watch }) {
  const B = (pg, fn, arg) => pg.evaluate(fn, arg);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  // the cube these were written against, at Low, as tools/e2e.cjs gives every page after its first; a page run on its own gets the map here too
  await ctx.addInitScript(() => { try { const k = 'hold-that.settings', s = JSON.parse(localStorage.getItem(k) || '{}'); if (!s.map) localStorage.setItem(k, JSON.stringify({ quality: 0, ...s, map: 'steel' })); } catch { } });
  const phone = await ctx.newPage(); watch(phone);
  await phone.goto(url); await phone.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
  // the arena on a phone, upright and on its side: no control under another or under the HUD
  const overlaps = () => B(phone, () => {
    const vis = el => el && !el.closest('[hidden]') && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
    const ctl = [...document.querySelectorAll('#touch button, #stick')].filter(vis), hud = [...document.querySelectorAll('#hud .hud-box, #gatehud, #feed div, #killfeed div')].filter(vis);
    const r = el => el.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const out = []; ctl.forEach((a, i) => { for (const b of ctl.slice(i + 1)) if (hit(r(a), r(b))) out.push(a.id + '/' + b.id); for (const b of hud) if (hit(r(a), r(b))) out.push(a.id + '/' + (b.id || b.className || b.textContent.slice(0, 12))); });
    const off = ctl.filter(a => { const b = r(a); return b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight; }).map(a => a.id);
    return { out, off, n: ctl.length };
  });
  for (const vp of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
    await phone.setViewportSize(vp);
    await B(phone, () => { const b = __holdthat; b.startBattle('tdm', { side: 0 }); b.skipIntro(); }); await wait(900);
    const o = await overlaps(); check(`phone ${vp.width > vp.height ? 'landscape' : 'portrait'}: every control in reach, none under another or under the HUD`, o.n >= 6 && !o.out.length && !o.off.length, o);
  }
  const cdp = await ctx.newCDPSession(phone);
  // touches carry their own timestamps: a slow software-rendered frame between two dispatches must not stretch a tap into a hold
  const touch = (type, x, y, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }], ...(at ? { timestamp: at } : {}) });
  await B(phone, () => __holdthat.setManual(false)); await wait(600);
  { // these names stay in this block: the scope above has its own
  // the words on a phone name the buttons on it: the title, every tutorial step, help and Settings, reached by thumb where a thumb can. Every briefing and arena text is pinned in test/words.test.mjs
  const keyWord = s => (/\bWASD\b|left click|right click|\bclick\b|\bmouse\b|\bSpace\b|\bShift\b|\bEsc\b|\bRMB\b|\bLMB\b/i.exec(s) || /<kbd>[A-Z0-9]<\/kbd>|\bPress [A-Z]\b|\bwith [A-Z]\b|\([A-Z]\)/.exec(s) || [null])[0];
  const said = id => B(phone, id => document.getElementById(id).innerHTML, id);
  // Training opens in place on the title and stays as it was left: a thumb opens it if it is shut, then taps Full training
  const fullTraining = async () => { if (await B(phone, () => document.getElementById('trainSub').hidden)) await phone.tap('#title #trainMenu'); await phone.tap('#title #trainBtn'); };
  const words = async (name, texts) => { const bad = texts.filter(keyWord).map(t => [keyWord(t), t.slice(0, 80)]); check(`phone words: ${name} name no key (${texts.length} read)`, texts.length && texts.every(t => t.trim()) && !bad.length, bad.length ? bad : undefined); };
  await phone.setViewportSize({ width: 390, height: 844 }); await B(phone, () => { const b = __holdthat; b.setManual(false); b.toTitle(); }); await wait(300);
  await words('the title screen', [await B(phone, () => document.getElementById('title').innerText)]);
  // the armies' story and tip are on Modes, under their card
  await B(phone, () => __holdthat.openModes({ mode: 'army' })); const briefs = [await said('modesText'), await said('modesTip')]; await phone.tap('#modes #modesBack');
  check('phone words: the armies\' tip on Modes names its button, and neither it nor their story Set down', /Tap Tuck/.test(briefs[1]) && /\(Orders\)/.test(briefs[1]) && !briefs.some(t => /Set down|own legs/i.test(t)), briefs[1]);
  await fullTraining(); await wait(300); await B(phone, () => { const b = __holdthat; b.skipIntro(); b.setManual(true); });
  const steps = await B(phone, () => { const b = __holdthat, out = []; for (let i = 0; i < b.tutorial.steps.length; i++) { out.push(document.getElementById('promptS').innerHTML); if (i < b.tutorial.steps.length - 1) b.tutorialNext(); } return out; });
  await words('every tutorial step', steps); // (Level again is the 16th: Tuck twice, and no roll)
  check('phone words: tutorial steps name the buttons, Tuck twice for a level view among them, and no roll', steps.length === 22 && /<kbd>Rope L<\/kbd>/.test(steps[8]) && /<kbd>Move stick<\/kbd>/.test(steps[3]) && /<kbd>Push<\/kbd>/.test(steps[1]) && /Tap <kbd>Fire<\/kbd>/.test(steps[11]) && /<kbd>Tuck<\/kbd> twice/.test(steps[15]) && !steps.some(t => /Frz legs|own legs|\broll\b/i.test(t)) && /Fire<\/kbd> jumps you/.test(steps[21]), [steps[3], steps[15]]);
  await B(phone, () => __holdthat.setManual(false));
  await phone.tap('#tPause'); await wait(200); await phone.tap('#pauseHelp'); await wait(200); await words('the help screen', [await B(phone, () => document.getElementById('help').innerText), await said('helpKeys'), await said('helpFlow')]); await phone.tap('#helpClose'); await wait(100);
  await phone.tap('#pauseSettings'); await wait(200); await words('Settings', [await B(phone, () => document.getElementById('settings').innerText)]); check('phone: Keys opens at the phone\'s own, with no keyboard in it', await B(phone, () => !document.getElementById('keymap').getClientRects().length && document.querySelector('#setDev [data-dev="touch"]').getAttribute('aria-pressed') === 'true' && getComputedStyle(document.querySelector('#setDev [data-dev="key"]')).display === 'none'));
  { const was = phone.viewportSize(); await phone.setViewportSize({ width: 390, height: 844 }); await wait(200); await phone.tap('#setTab-sound'); await wait(200); const sh = await B(phone, () => { const o = document.getElementById('settings'), r = document.getElementById('settingsClose').getBoundingClientRect(); return [o.scrollHeight - o.clientHeight, Math.round(innerHeight - r.bottom)]; }); check('phone: a short page of Settings does not scroll, and Back is at its foot', sh[0] <= 1 && sh[1] < 80, sh); await phone.tap('#setTab-keys');
    check('phone: Try it is clear of the tabs', await B(phone, () => { const t = document.getElementById('tryLive').getBoundingClientRect(); return !t.height || [...document.querySelectorAll('[id^=setTab-]')].filter(b => b.getClientRects().length).every(b => { const r = b.getBoundingClientRect(); return t.bottom <= r.top + 1 || t.right <= r.left || t.left >= r.right; }); }));
    { const cdp = await phone.context().newCDPSession(phone), notch = i => cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: i }); await notch({ top: 59, bottom: 34 }); await wait(200);
      check('phone: with a notch, Try it is clear of the tabs', await B(phone, () => document.getElementById('tryLive').getBoundingClientRect().bottom <= document.getElementById('setTab-keys').getBoundingClientRect().top + 1));
      // an iPhone read the right-hand buttons as off the screen: a box of no width stands for it here
      const drawn = await B(phone, () => { const s = document.createElement('style'); s.textContent = '#touch{width:0!important}'; document.head.append(s); document.getElementById('setTab-sound').click(); document.getElementById('setTab-keys').click(); const v = document.querySelector('#tkeysPic svg'), W = v.viewBox.baseVal.width, x = [...v.querySelectorAll('g>circle')].map(c => +c.getAttribute('cx')); s.remove(); return { n: x.length, right: x.filter(q => q > W / 2 && q < W).length, off: x.filter(q => q < 0 || q > W).length }; });
      check('phone: the picture of the buttons has the right hand too', drawn.right >= 6 && !drawn.off, drawn); await notch({}); }
    check('phone: the squad boxes are all one shape, yours too', await B(phone, () => { const w = [...document.querySelectorAll('#toons .toon')].map(t => getComputedStyle(t).display); return w.length === 5 && new Set(w).size === 1; })); await phone.setViewportSize(was); await wait(200); }
  { const was = phone.viewportSize(); await phone.setViewportSize({ width: 844, height: 390 }); await wait(200); await phone.tap('#setDev [data-dev=pad]'); await wait(200); const at = await B(phone, () => { const r = document.getElementById('padPic').getBoundingClientRect(); return [r.top, r.bottom, document.querySelector('#settings .set-foot').getBoundingClientRect().top].map(Math.round); }); check('phone on its side: the whole controller is over Back, nothing to scroll', at[0] > 0 && at[1] <= at[2], at); await phone.tap('#setDev [data-dev=touch]'); await phone.setViewportSize(was); await wait(200); }
  await phone.tap('#settingsClose'); await wait(100); await phone.tap('#resumeBtn'); await wait(300);
  // a thumb opens Orders: no letters on the panel
  await phone.tap('#tOrders'); await wait(200); check('phone: the orders panel shows no keys', await B(phone, () => [...document.querySelectorAll('#orders button kbd')].every(k => getComputedStyle(k).display === 'none')));
  // a pad in a phone's hand keeps the pad's words, and pulling it hands them back to the buttons. The pad is a stub, as in tools/e2e-pad.cjs
  await B(phone, () => { const b = __holdthat; b.startBattle('train'); b.skipIntro(); b.setManual(false); while (b.tutorial.step < 7) b.tutorialNext(); window.__tb = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })); window.__tp = [{ id: 'stub', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: __tb }, null, null, null]; Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => __tp }); });
  await frames(phone, 2); await B(phone, () => { Object.assign(__tb[0], { pressed: true, touched: true, value: 1 }); }); await phone.waitForFunction(() => __holdthat.input.pad, null, { polling: 50, timeout: 20000 }).catch(() => { }); await B(phone, () => { Object.assign(__tb[0], { pressed: false, touched: false, value: 0 }); }); await frames(phone, 3);
  const padded = await B(phone, () => ({ pad: __holdthat.input.pad, s: document.getElementById('promptS').innerHTML })); check('phone with a pad: the tutorial names the pad', padded.pad && /<kbd>LB<\/kbd>/.test(padded.s) && !/<kbd>Grab<\/kbd>/.test(padded.s), padded);
  check('phone with a pad: the look speed for a stick is offered', await B(phone, () => !document.getElementById('sPadLook').closest('.srow').hidden));
  await B(phone, () => { __tp[0] = null; }); await frames(phone, 3); const unpad = await B(phone, () => ({ pad: __holdthat.input.pad, s: document.getElementById('promptS').innerHTML })); check('phone, pad pulled: the tutorial names the buttons again', !unpad.pad && /<kbd>Grab<\/kbd>/.test(unpad.s), unpad);
  check('phone, pad pulled: the look speed for a stick is under Controller, not among the phone\'s own', await B(phone, () => { __holdthat.openSettings('title'); __holdthat.showTab('keys', 'touch'); const own = !document.getElementById('sPadLook').getClientRects().length; __holdthat.showTab('keys', 'pad'); const there = document.getElementById('sPadLook').getClientRects().length > 0; __holdthat.closeSettings(); return own && there; }));
  // the hint line is on: its longest line never on the crosshair or a control, at the smallest phone too, and out of the way of a prompt
  const clearRoom = b => { for (const o of b.world.soldiers) if (o !== b.player) o.pos.set(40, 50, o.id * 3); };
  for (const vp of [{ width: 844, height: 390 }, { width: 390, height: 844 }, { width: 568, height: 320 }]) {
    const tag = `${vp.width}x${vp.height}`; await phone.setViewportSize(vp); await wait(200);
    await B(phone, () => { const b = __holdthat; b.startBattle('train'); b.skipIntro(); b.setManual(true); b.step(2); }); await frames(phone, 2);
    const under = await B(phone, () => ({ prompt: !document.getElementById('prompt').hidden, hint: !document.getElementById('hint').hidden })); check(`phone ${tag}: the hint gives way to a tutorial prompt`, under.prompt && !under.hint, under);
    await B(phone, () => { const b = __holdthat; b.startBattle(0); b.skipIntro(); b.setManual(true); b.step(2); }); await frames(phone, 2); await B(phone, `(${clearRoom})(__holdthat)`);
    await phone.tap('#tPush'); await B(phone, `(${clearRoom})(__holdthat)`); await B(phone, () => __holdthat.step(4)); await frames(phone, 2);
    const hint = await B(phone, () => { const h = document.getElementById('hint'), r = h.getBoundingClientRect(), hit = (e, x = r) => { const q = e.getBoundingClientRect(); return getComputedStyle(e).display !== 'none' && q.width && q.left < x.right && q.right > x.left && q.top < x.bottom && q.bottom > x.top; }, cross = document.getElementById('cross'), feed = document.getElementById('feed'); return { shown: !h.hidden, text: h.innerHTML, top: Math.round(r.top), bottom: Math.round(r.bottom), on: [...document.querySelectorAll('#touch button, #stick, #cross, #charge')].filter(e => hit(e)).map(e => e.id), feedOnCross: hit(feed, cross.getBoundingClientRect()) }; });
    check(`phone ${tag}: the long flight hint names the buttons, clear of the crosshair and every control`, hint.shown && /<kbd>Grab<\/kbd> catch/.test(hint.text) && /<kbd>Push<\/kbd>/.test(hint.text) && !keyWord(hint.text) && !hint.on.length && !hint.feedOnCross, hint);
    await B(phone, () => { __holdthat.freezeLegs(); __holdthat.step(2); }); await frames(phone, 2);
    const legs = await B(phone, () => ({ legs: __holdthat.player.fr.legs, off: document.getElementById('tPush').classList.contains('off'), text: document.getElementById('hint').innerHTML })); check(`phone ${tag}: legs frozen, the hint stops offering Push`, legs.legs && legs.off && !/Push/.test(legs.text) && /<kbd>Grab<\/kbd>/.test(legs.text), legs);
  }
  // beside an enemy with the sword in hand, Grab puts both hands on it and he is struck, not held: two real thumbs, Grab held and the button that reads Cut tapped
  const setClinch = () => B(phone, () => { const b = __holdthat, me = b.player, foe = b.world.soldiers.find(s => s.army.side === 1); me.pos.set(0, 20, 10); me.vel.set(0, 0, 0); me.grab = false; me.contact = null; foe.pos.set(0, 20, 8.6); foe.vel.set(0, 0, 0); foe.grab = false; foe.contact = null; foe.up.set(0, 1, 0); foe.fwd.set(0, 0, 1); foe.q.identity(); foe.ai.cmd.q = [0, 0, 0, 1]; foe.ai.cmd.aim = [0, 0, 1]; foe.grab = false; foe.contact = null; foe.ai.think = 99; foe.shieldT = -99; b.P.bodyQ.identity(); b.P.pitch = 0; window.__foe = foe; b.step(1); });
  const center = async id => { const r = await phone.locator(id).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  const startIn = async (mode, arms) => { await B(phone, `(b => { b.SET.arms = '${arms}'; b.startBattle('${mode}', { side: 0 }); b.skipIntro(); b.setManual(true); b.step(2); (${clearRoom})(b); })(__holdthat)`); await frames(phone, 2); };
  const inClinch = async () => { const gp = { ...(await center('#tGrab')), id: 1 }; await setClinch(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [gp] }); await B(phone, () => __holdthat.step(3)); await frames(phone, 2); return gp; };
  const hintNow = () => B(phone, () => ({ hand: __holdthat.player.hand, held: __holdthat.player.hold === __foe, cuts: __holdthat.pilot.stats.cuts, glances: __holdthat.swings.glances, text: document.getElementById('hint').innerHTML, fire: document.getElementById('tFire').textContent }));
  await startIn('tdm', 'standard'); const gunClinch = await inClinch().then(hintNow); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); check('phone: in a clinch with the gun in hand, the hint says Knife cuts', gunClinch.held && gunClinch.hand === 'gun' && /<kbd>Knife<\/kbd> cut/.test(gunClinch.text), gunClinch);
  await startIn('tdm', 'standard'); await phone.tap('#tBlade'); await B(phone, () => __holdthat.step(60)); const gp = await inClinch();
  const clinch = await hintNow(); check('phone: with the sword in hand Grab beside an enemy takes both hands to it, the hint says so and the button reads Cut', !clinch.held && clinch.hand === 'blade' && clinch.fire === 'Cut' && /Both hands/.test(clinch.text) && !/<kbd>(Blade|Knife|Fire)<\/kbd>/.test(clinch.text), clinch);
  const fp = { ...(await center('#tFire')), id: 2 }; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [gp, fp] }); await B(phone, () => __holdthat.step(30)); const cutDone = await B(phone, () => ({ cuts: __holdthat.pilot.stats.cuts, glances: __holdthat.swings.glances, reeling: __foe.staggerT > __holdthat.world.time, foe: __foe.fr })); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  check('phone: and a tap on it strikes him, and the strike freezes', cutDone.cuts === clinch.cuts + 1 && Object.values(cutDone.foe).some(Boolean), { before: clinch.cuts, ...cutDone });
  // out of action the button reads Fire, as the take-over words say
  await B(phone, () => { const b = __holdthat; b.SET.arms = 'standard'; b.startBattle(0); b.skipIntro(); b.setManual(true); b.step(2); }); await frames(phone, 2); await phone.tap('#tBlade'); await B(phone, () => __holdthat.step(2)); const drawn = await B(phone, () => __holdthat.player.hand);
  await B(phone, () => { const b = __holdthat, s = b.player; s.fr.head = s.fr.torso = s.fr.arms = s.fr.legs = true; s.full = s.disabled = true; s.outT = b.world.time; b.step(90); }); await frames(phone, 2);
  const outed = await B(phone, () => ({ fire: document.getElementById('tFire').textContent, take: document.getElementById('takeHint').textContent, shown: !document.getElementById('takeHint').hidden })); check('phone: frozen with the blade in hand, the button reads Fire and the take-over words say Tap Fire', drawn === 'blade' && outed.fire === 'Fire' && outed.shown && /^Tap Fire · take over/.test(outed.take), { drawn, ...outed });
  // a flag carrier with the blade in hand: the button says tap: gun, and the words' hold still throws the flag
  await startIn('ctf', 'standard'); await phone.tap('#tBlade'); await B(phone, () => { const b = __holdthat, s = b.player, f = b.world.flags[1]; b.step(60); s.pos.copy(f.pos); s.vel.set(0, 0, 0); s.contact = null; b.step(3); }); await frames(phone, 2);
  const carrying = await B(phone, () => { const t = document.getElementById('tBlade'); return { carry: !!__holdthat.player.carry, hand: __holdthat.player.hand, name: t.firstChild.textContent, small: t.lastChild.textContent, feed: document.getElementById('feed').innerText }; });
  check('phone: a flag carrier with the blade in hand: Flag, tap: gun, and the log says to hold the Flag button', carrying.carry && carrying.hand === 'blade' && carrying.name === 'Flag' && carrying.small === 'tap: gun' && /hold Flag throws/.test(carrying.feed), carrying);
  const flagAt = await center('#tBlade'), flagT = Date.now() / 1000; await touch('touchStart', flagAt.x, flagAt.y, flagT); await wait(450); await touch('touchEnd', 0, 0, flagT + 0.45); await B(phone, () => __holdthat.step(2));
  const thrown = await B(phone, () => ({ carry: !!__holdthat.player.carry, vel: +__holdthat.world.flags[1].vel.length().toFixed(1), hand: __holdthat.player.hand })); check('phone: and holding it does throw the flag, as the words say', !thrown.carry && thrown.vel > 5, thrown);
  // a loadout with no Blade button or no gun: nothing a phone reads may name what is not there
  const arm = async v => { await B(phone, () => { const b = __holdthat; b.setManual(false); b.toTitle(); }); await wait(200); await phone.tap('#title #modesBtn'); await wait(100); await phone.tap(`#modes #modeArms [data-v="${v}"]`); await phone.tap('#modes #modesBack'); await wait(100); }; // the arms are picked on Modes
  const helpText = async () => { await phone.tap('#helpBtn'); await wait(150); const t = await B(phone, () => document.getElementById('help').innerText); await phone.tap('#helpClose'); await wait(100); return t; };
  // (the title lists no controls now: Help is where a phone reads them)
  await arm('guns'); const gh = await helpText(); check('phone guns only: help names no Blade button and no Cut, and does name Fire', !/\b(Blade|Knife|Cut)\b/i.test(gh) && /Fire/.test(gh), { gh: (gh.match(/.*(blade|cut).*/gi) || []).slice(0, 4) });
  await fullTraining(); await wait(300); await B(phone, () => __holdthat.skipIntro()); await frames(phone, 2); const tutArms = await B(phone, () => ({ arms: __holdthat.world.arms, blade: !document.getElementById('tBlade').hidden })); check('phone guns only: the tutorial still issues the whole kit, so its blade step can be done', tutArms.arms === 'standard' && tutArms.blade, tutArms);
  await startIn('tdm', 'guns'); const noBtn = await B(phone, () => document.getElementById('tBlade').hidden), gunsClinch = await inClinch().then(hintNow); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); check('phone guns only: no Blade button, and the clinch hint offers no cut', noBtn && gunsClinch.held && /throw off/.test(gunsClinch.text) && !/Blade|Knife|Cut|cut/.test(gunsClinch.text), gunsClinch);
  await B(phone, () => __holdthat.setManual(false)); await phone.tap('#tPause'); await wait(200); await phone.tap('#pauseHelp'); await wait(200); const ghp = await B(phone, () => document.getElementById('helpKeys').innerText); check('phone guns only: Help from a battle has no blade row', !/blade|cut|\bgun\b/i.test(ghp), (ghp.match(/.*(blade|cut|\bgun\b).*/gi) || []).slice(0, 4)); await phone.tap('#helpClose'); await wait(100); await phone.tap('#resumeBtn'); await wait(200);
  const frozenOk = t => t.replace(/Frozen: jump into a squadmate\s+Fire/g, ''); // out of action the button does read Fire
  await arm('blades'); const bh = await helpText(); check('phone blades only: help offers no gun, and names Cut for Fire', /\bCut\b/.test(bh) && !/Swap gun|tap again for the gun|\bGun\n|\bFire\b/.test(frozenOk(bh)), { bh: (frozenOk(bh).match(/.*\b(gun|fire)\b.*/gi) || []).slice(0, 6) });
  await startIn('tdm', 'blades'); const bladesClinch = await inClinch().then(hintNow); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); check('phone blades only: Grab beside an enemy is both hands on the sword too', !bladesClinch.held && /Both hands/.test(bladesClinch.text) && bladesClinch.fire === 'Cut', bladesClinch);
  await arm('standard');
  }
  await B(phone, () => __holdthat.setManual(false));
  await ctx.close();
}

// Two thumbs ('a') and Gestures ('b'), the phone's other battle screens (src/client/touchlook.js), opened by the address for one visit (?touch=a). By real touches, upright and then sideways in
// the same battle: a team fight started by taps, only the controls the look promises, a push off a star, a grab of one, a shot, a weapon changed, the pause from the fan; and in Gestures the
// rope on a double tap, the stick that comes to the thumb and the fan on two fingers. The fingers carry their own times, as a phone's do: the page draws in software here, and a touch stamped
// when it is handled would look long
async function lookChecks({ browser, url, check, watch }) {
  for (const look of ['a', 'b']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const page = await ctx.newPage(); watch(page); const cdp = await ctx.newCDPSession(page), B = (fn, arg) => page.evaluate(fn, arg);
    let down = {}, at = 0; const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts, ...(at ? { timestamp: at } : {}) });
    const points = () => Object.entries(down).map(([id, [x, y]]) => ({ id: +id, x, y }));
    const press = async (id, x, y) => { down[id] = [x, y]; await send('touchStart', points()); };
    const move = async (id, x, y) => { down[id] = [x, y]; await send('touchMove', points()); };
    const lift = async id => { const [x, y] = down[id]; delete down[id]; await send('touchEnd', Object.keys(down).length ? [{ id, x, y }] : []); };
    const mid = sel => page.locator(sel).boundingBox().then(r => [r.x + r.width / 2, r.y + r.height / 2]);
    const tapAt = async (x, y) => { const t = Date.now() / 1000; at = t; await press(1, x, y); at = t + 0.06; await lift(1); at = 0; };
    const tap = async sel => { const [x, y] = await mid(sel); await tapAt(x, y); };
    const holdAt = async (x, y, ms, during) => { const t = Date.now() / 1000; at = t; await press(1, x, y); at = 0; await wait(ms); const r = during ? await during() : null; at = t + ms / 1000; await lift(1); at = 0; return r; };
    const open = () => B(() => { for (const [fx, fy] of [[0.7, 0.42], [0.62, 0.35], [0.75, 0.3], [0.55, 0.45]]) { const x = innerWidth * fx, y = innerHeight * fy; if (document.elementFromPoint(x, y)?.tagName === 'CANVAS') return [x, y]; } return null; });
    const me = () => B(() => { const s = __holdthat.player; return { hand: s.hand, grab: !!s.grab, contact: s.contact && s.contact.kind, v: +s.vel.length().toFixed(2), shots: __holdthat.pilot.stats.shots, pushes: __holdthat.pilot.stats.pushes, line: !!(s.line || s.line2) }; });
    // the others far away and asleep; the pilot in the open ('air'), touching a star with open hands ('touch') or holding it ('held')
    const place = where => B(where => { const b = __holdthat, s = b.player; b.SET.autoCatch = 0; s.pushCd = 0; for (const o of b.world.soldiers) if (o !== s) { o.pos.set(40, 50, o.id * 3); o.vel.set(0, 0, 0); if (o.ai) o.ai.think = 99; }
      b.P.bodyQ.identity(); b.P.pitch = 0; s.vel.set(0, 0, 0);
      if (where === 'air') { s.pos.set(0, 20, 10); s.grab = false; s.contact = null; } else { const st = b.world.stars[0]; s.shieldT = -99; s.pos.copy(st.c); s.pos.y += (st.s || st.h.y) + 1.1; s.grab = where === 'held'; b.P.pitch = 0.6; }
      b.step(2); }, where);
    const ctxWord = () => frames(page, 3).then(() => B(() => document.getElementById('tCtx').innerText.trim()));
    await page.goto(url + `?touch=${look}`); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    await B(() => { const b = __holdthat; b.QUALITY[0].scale = 0.3; b.applyQuality(0, 'touch looks'); });
    check(`touch ${look}: the address chose the look for this visit and saved nothing`, await B(() => __holdthat.SET.touchLook === 'classic' && (JSON.parse(localStorage.getItem('hold-that.settings') || '{}').touchLook || 'classic') === 'classic' && __holdthat.touchLook.look !== 'classic'));
    await tap('#modesBtn'); await page.waitForFunction(() => !document.getElementById('modes').hidden, null, { polling: 100, timeout: 30000 }); await tap('#modeCards [data-v="tdm"]'); await tap('#modesStart');
    await page.waitForFunction(() => ['intro', 'play'].includes(__holdthat.state.mode), null, { polling: 100, timeout: 90000 });
    if (await B(() => __holdthat.state.mode === 'intro')) await tapAt(195, 250);
    await page.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 100, timeout: 90000 }); await B(() => __holdthat.setManual(true));
    const fight = await B(() => ({ battle: __holdthat.state.battle, cls: document.body.className }));
    check(`touch ${look}: a team fight started by taps, in the chosen look`, fight.battle === 'tdm' && fight.cls.includes(`tl-${look}`), fight);
    for (const [w, h, o] of [[390, 844, 'upright'], [844, 390, 'sideways']]) {
      const n = `touch ${look} ${o}`; await page.setViewportSize({ width: w, height: h }); await place('air'); await frames(page, 3);
      const shown = await B(() => [...document.querySelectorAll('#touch > button, #touch > #stick')].filter(e => !e.hidden && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0).map(e => e.id).sort().join());
      check(`${n}: in flight the screen holds ${look === 'a' ? 'the stick, the one button and More' : 'More and the stick that comes to the thumb'}, nothing else`, shown === (look === 'a' ? 'stick,tCtx,tMore' : 'stick,tMore'), shown);
      const off = await B(() => { const bad = []; for (const id of ['tCtx', 'tMore', 'stick']) { const e = document.getElementById(id); if (e.hidden || getComputedStyle(e).display === 'none') continue; const r = e.getBoundingClientRect(); if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) bad.push(id); if (id !== 'stick' && (r.width < 44 || r.height < 30)) bad.push(`${id} small`); } return bad; });
      check(`${n}: the controls are on the screen and big enough to hit`, !off.length, off);
      // push off a star
      await place('held'); const before = await me();
      if (look === 'a') check(`${n}: holding a star, the one button says Push`, await ctxWord() === 'Push', await ctxWord());
      { const [x, y] = look === 'a' ? await mid('#tCtx') : await open(); check(`${n}: held, it coils the push`, await holdAt(x, y, 500, () => B(() => !!__holdthat.P.charge))); }
      // (the push goes along the look, 0.6 up: off a steel cube's flat top, the room the full run plays in, the body keeps its hands' reach of the face a few ticks longer than off a sphere's star,
      // so the ticks are counted until it is clear, a quarter of a second at most)
      await B(() => __holdthat.step(3)); const pushed = await me(); pushed.ticks = await B(() => { const b = __holdthat; let n = 3; while (b.player.contact && n < 15) { b.step(1); n++; } return n; }); pushed.contact = await B(() => { const c = __holdthat.player.contact; return c && c.kind; });
      check(`${n}: let go, and the soldier pushes off the star`, pushed.pushes === before.pushes + 1 && pushed.v > 1 && !pushed.contact, { before, pushed });
      // grab a star touched with open hands
      await place('touch'); const t0 = await me();
      if (look === 'a') check(`${n}: touching a star, the one button says Grab`, await ctxWord() === 'Grab', await ctxWord());
      { const [x, y] = look === 'a' ? await mid('#tCtx') : await open(); const held = await holdAt(x, y, 450, () => B(() => { __holdthat.step(3); const s = __holdthat.player; return { grab: !!s.grab, contact: s.contact && s.contact.kind }; }));
        check(`${n}: held, the hands close on the star`, !t0.grab && t0.contact === 'star' && held.grab && held.contact === 'star', { t0, held }); }
      // fire, with the gun in hand
      await place('air'); await B(() => { __holdthat.player.hand = 'gun'; __holdthat.step(2); }); const s0 = (await me()).shots;
      if (look === 'a') { check(`${n}: in flight, the one button says Fire`, await ctxWord() === 'Fire', await ctxWord()); await tap('#tCtx'); } else { await wait(400); const [x, y] = await open(); await tapAt(x, y); }
      await B(() => __holdthat.step(3)); check(`${n}: a tap fires one shot`, (await me()).shots === s0 + 1, { s0, now: (await me()).shots });
      // change weapon
      const h0 = (await me()).hand;
      if (look === 'a') { await tap('#tMore'); await frames(page, 2); check(`${n}: More opens the fan`, await B(() => !document.getElementById('tFan').hidden)); await tap('#tWeap'); }
      else { check(`${n}: the weapon strip is there to swipe`, await B(() => !document.getElementById('wstrip').hidden)); const [x, y] = await mid('#wstrip'), t = Date.now() / 1000; at = t; await press(1, x, y); for (let k = 1; k <= 5; k++) { at = t + k * 0.02; await move(1, x, y - k * 12); } at = t + 0.12; await lift(1); at = 0; }
      await B(() => __holdthat.step(30)); const h1 = (await me()).hand; check(`${n}: the weapon changed`, !!h0 && !!h1 && h0 !== h1, { h0, h1 });
      if (look === 'b') {
        // a double tap on a star a little off the crosshair: the view turns to it and a rope goes; the next tap lets go
        await place('air'); await B(() => { const b = __holdthat, T = b.THREE, s = b.player, st = b.world.stars.filter(x => x.c.distanceTo(s.pos) > 10).sort((x, y) => x.c.distanceTo(s.pos) - y.c.distanceTo(s.pos))[0]; window.__star = st.c.toArray();
          b.P.bodyQ.setFromRotationMatrix(new T.Matrix4().lookAt(s.pos, st.c, new T.Vector3(0, 1, 0))); b.P.bodyQ.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), 0.12)); }); await frames(page, 4);
        const sp = await B(() => { const v = new __holdthat.THREE.Vector3(...window.__star).project(__holdthat.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
        const off = () => B(() => { const b = __holdthat, T = b.THREE, a = new T.Vector3(0, 0, -1).applyQuaternion(b.P.bodyQ.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), b.P.pitch))), to = new T.Vector3(...window.__star).sub(b.camera.position).normalize(); return +(Math.acos(Math.min(1, a.dot(to))) * 180 / Math.PI).toFixed(1); }), was = await off();
        await wait(400); { const t = Date.now() / 1000; at = t; await press(1, sp[0], sp[1]); at = t + 0.05; await lift(1); at = t + 0.2; await press(1, sp[0] + 3, sp[1] + 2); at = t + 0.25; await lift(1); at = 0; }
        // (the turn is measured from the eye, where the view turns from: measured from the body, a star 10 m off, as the steel room's nearest is, still read 4 degrees from 7)
        const aim = await off(); await B(() => __holdthat.step(2)); const roped = await me(); check(`${n}: a double tap on a star turns the view to it and ropes to it`, roped.line && aim < was / 2, { was, aim, roped });
        await wait(400); { const [x, y] = await open(); await tapAt(x, y); } await B(() => __holdthat.step(2)); check(`${n}: the next tap lets the rope go`, !(await me()).line);
        const sx = w * 0.18, sy = h * 0.8; await press(3, sx, sy); for (let k = 1; k <= 4; k++) await move(3, sx, sy - k * 12);
        const mv = await B(() => { const b = __holdthat; b.step(1); return b.pilot.cmd.move; }), live = await B(() => document.getElementById('stick').classList.contains('live')); await lift(3);
        check(`${n}: a thumb anywhere on the left is the stick, drawn under it`, live && mv[1] > 0.5, { mv, live });
      }
      // the thumbs' feel (touchlook.js thumbSizes, floatStick, lookMove): sizes from the screen, the stick under the thumb, the curve, and aiming from the one button while it fires
      if (look === 'a' && !(await B(() => document.getElementById('tFan').hidden))) await tap('#tMore');
      await place('air'); await frames(page, 2);
      const sz = await B(() => { const z = __holdthat.touchLook, c = document.getElementById('tCtx').getBoundingClientRect(), r = document.querySelector('#stick b').getBoundingClientRect(); return { btn: Math.round(c.width), ring: Math.round(r.width), bottom: Math.round(innerHeight - c.bottom) }; });
      check(`${n}: the thumbs' controls are thumb-sized: ${look === 'a' ? 'the one button at 96 px or more, ' : ''}the stick's ring at 120 or more, clear of the bottom edge`, sz.ring >= 120 && (look !== 'a' || (sz.btn >= 96 && sz.bottom >= 16)), sz);
      { const tx = w * 0.3, ty = h * 0.72; await press(3, tx, ty); const at3 = await B(() => { const r = document.querySelector('#stick b').getBoundingClientRect(), st = document.getElementById('stick'); return { x: r.left + r.width / 2, y: r.top + r.height / 2, live: st.classList.contains('live') }; });
        for (let k = 1; k <= 5; k++) await move(3, tx + k * 4, ty - k * 16); await wait(250); at3.seen = await B(() => getComputedStyle(document.querySelector('#stick b')).opacity); const mv = await B(() => { const b = __holdthat; b.step(1); return b.pilot.cmd.move; });
        const far = await B(() => { const r = document.querySelector('#stick b').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await lift(3); await frames(page, 2);
        const home = await B(() => { const r = document.querySelector('#stick b').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, live: document.getElementById('stick').classList.contains('live') }; });
        check(`${n}: the stick comes to where the left thumb lands, drives the soldier, follows a thumb run past its rim, and goes home on the lift`, at3.live && +at3.seen > 0.5 && Math.hypot(at3.x - tx, at3.y - ty) < 2 && mv[1] > 0.9 && ty - far[1] > 10 && !home.live && Math.hypot(home.x - tx, home.y - ty) > 5, { at3, tx, ty, mv, far, home }); }
      { const yaw = () => B(() => +(2 * Math.acos(Math.min(1, Math.abs(__holdthat.P.bodyQ.w)))).toFixed(4)), from = async (x, y, ms, steps) => { await place('air'); const a = await yaw(), t = Date.now() / 1000; at = t; await press(1, x, y); for (let k = 1; k <= steps; k++) { at = t + ms / 1000 * k / steps; await move(1, x - 90 * k / steps, y); } at = t + ms / 1000 + 0.01; await lift(1); at = 0; return Math.abs(await yaw() - a); };
        const [ox, oy] = await open(), slow = await from(ox, oy, 1500, 30), quick = await from(ox, oy, 90, 6);
        check(`${n}: a slow drag turns gently and the same drag as a swipe turns much further (the finger's own times)`, slow > 0.01 && quick > slow * 2, { slow, quick }); }
      if (look === 'a') { await place('air'); await B(() => { __holdthat.player.hand = 'gun'; __holdthat.player.vel.set(0, 0, 0); __holdthat.step(2); }); const [x, y] = await mid('#tCtx'), q0 = await B(() => __holdthat.P.bodyQ.toArray()), s0 = (await me()).shots, t = Date.now() / 1000;
        at = t; await press(1, x, y); for (let k = 1; k <= 8; k++) { at = t + 0.03 * k; await move(1, x - k * 9, y - k * 3); await B(() => __holdthat.step(4)); } const firing = await B(() => document.getElementById('tCtx').classList.contains('on')); at = t + 0.3; await lift(1); at = 0;
        const q1 = await B(() => __holdthat.P.bodyQ.toArray()), s1 = (await me()).shots;
        check(`${n}: a thumb that presses the one button and drags turns the view while it fires`, firing && s1 > s0 && q0.some((v, i) => Math.abs(v - q1[i]) > 0.01), { firing, s0, s1 }); }
      // the pause, from the fan: More, or two fingers tapped together
      if (look === 'a') { if (!(await B(() => document.getElementById('tFan').hidden))) await tap('#tMore'); await tap('#tMore'); }
      else { const [x, y] = await open(), t = Date.now() / 1000; at = t; await press(1, x, y); at = t + 0.03; await press(2, x - 70, y + 40); at = t + 0.12; await lift(1); at = t + 0.14; await lift(2); at = 0; }
      await frames(page, 2); check(`${n}: ${look === 'a' ? 'More' : 'two fingers'} open the fan`, await B(() => !document.getElementById('tFan').hidden));
      await tap('#tPause'); await frames(page, 2); check(`${n}: Pause in the fan pauses`, await B(() => __holdthat.state.paused && !document.getElementById('pause').hidden));
      await B(() => __holdthat.togglePause(false)); await frames(page, 2);
    }
    await B(() => __holdthat.setManual(false)); await ctx.close();
  }
}

// Your buttons (Settings > Keys, touchkeys.js): moved, sized and hidden by a real thumb, kept over a reload, and still the same buttons in the battle
async function keysChecks({ browser, url, check, watch, shot = async () => { } }) {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), page = await ctx.newPage(); watch(page); const cdp = await ctx.newCDPSession(page), B = (fn, arg) => page.evaluate(fn, arg);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ id: 1, x, y })) });
  const box = id => B(id => { const r = document.getElementById(id).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; }, id), near = (a, b, d = 2) => Math.hypot(a.x - b.x, a.y - b.y) <= d;
  const tapAt = async (x, y) => { await send('touchStart', [[x, y]]); await send('touchEnd', []); await frames(page, 2); }, tap = async id => { const b = await box(id); await tapAt(b.x, b.y); };
  // (the thumb rests before it lifts: a button flicked off the edge is a fling to Chrome, and an instant tap just after one only stops the fling, with no click: Undo lost 8 of 120. A finger's own tap, 70 ms long, lost none)
  const drag = async (id, x, y) => { const a = await box(id); await send('touchStart', [[a.x, a.y]]); for (let k = 1; k <= 6; k++) await send('touchMove', [[a.x + (x - a.x) * k / 6, a.y + (y - a.y) * k / 6]]); await wait(120); await send('touchEnd', []); await frames(page, 2); };
  const slide = async v => { await B(v => { const z = document.getElementById('tkSize'); z.value = v; z.dispatchEvent(new Event('input', { bubbles: true })); z.dispatchEvent(new Event('change', { bubbles: true })); }, v); await frames(page, 2); };
  const load = async () => { await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 }); await wait(300); };
  const battle = async () => { await B(() => { const b = __holdthat; b.startBattle('tdm', { side: 0 }); b.skipIntro(); b.setManual(true); }); await page.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 50, timeout: 30000 }); await frames(page, 3); };
  const settings = async () => { await tap('tPause'); await wait(100); await page.tap('#pauseSettings'); await wait(100); await B(() => { __holdthat.showTab('keys'); document.querySelector('#setDev [data-dev=touch]').click(); document.getElementById('tkeysOpen').scrollIntoView({ block: 'center' }); }); await shot(page, 'settings'); plate = await B(() => { const q = document.querySelector('#settings .plate'); return { h: q.offsetHeight, holds: q.scrollHeight }; }); await page.tap('#tkeysOpen'); await frames(page, 3); };
  let plate = null; await load(); await battle(); const made = await box('tFire'), push0 = await box('tPush'), shots0 = await B(() => __holdthat.pilot.stats.shots);
  await settings(); await shot(page, 'open');
  const open = await B(() => ({ mode: __holdthat.state.mode, name: document.getElementById('tkName').textContent, un: [...document.querySelectorAll('#touch .tk')].filter(e => e.id !== 'tScope' && !e.getBoundingClientRect().width).map(e => e.id) }));
  check('touch keys: Settings, Your buttons opens every button of the battle screen where it is, all of them taken up', open.mode === 'touchedit' && open.name === 'All buttons' && !open.un.length && near(made, await box('tFire')), open);
  check('touch keys: the plate of Settings is as long as what is on it, so nothing scrolls out over the battle', plate.holds <= plate.h + 2, plate);
  const sizes = await B(async () => { const out = {}; for (const e of document.querySelectorAll('#touch .tk')) out[e.id] = e.offsetWidth; return out; });
  const { madeSize, KEYS } = await import('../src/client/touchkeys.js'); check('touch keys: the sizes counted are the sizes style.css makes', KEYS.every(id => Math.abs(sizes[id] - madeSize(id, 390)) <= 1), sizes);
  await drag('tFire', 600, 180); const fire = await box('tFire'); check('touch keys: a thumb drags Fire to a new place, the others stay, and nothing fires', near(fire, { x: 600, y: 180 }, 3) && near(push0, await box('tPush')) && await B(n => __holdthat.pilot.stats.shots === n, shots0), { fire });
  await slide(1.4); const big = await box('tFire'); check('touch keys: the slider sizes the button taken up, about its middle', Math.abs(big.w - fire.w * 1.4) < 2 && near(big, fire, 3), { was: fire.w, now: big.w }); await shot(page, 'moved');
  await tap('tKick'); await page.tap('#tkHide'); await frames(page, 2);
  await drag('tGrab', 830, -40); const g = await box('tGrab'); check('touch keys: a button dragged off the screen stays on it', g.x + g.w / 2 <= 845 && g.y - g.w / 2 >= -1, g); await page.tap('#tkUndo'); await frames(page, 2); check('touch keys: Undo takes back the last change only', !near(g, await box('tGrab'), 20) && near(big, await box('tFire')));
  await page.tap('#tkDone'); await wait(100); await page.tap('#settingsClose'); await wait(100); await page.tap('#resumeBtn'); await frames(page, 3); await shot(page, 'play');
  const played = await B(() => { const b = __holdthat; b.step(1); return { mode: b.state.mode, down: document.getElementById('tKick').getBoundingClientRect().width }; }), at = await box('tFire');
  await send('touchStart', [[at.x, at.y]]); await B(() => __holdthat.step(3)); await send('touchEnd', []); const shots1 = await B(() => __holdthat.pilot.stats.shots);
  check('touch keys: back in the battle Fire fires from its new place and size, and the hidden button is gone', played.mode === 'play' && !played.down && near(at, big) && shots1 > shots0, { played, at, shots0, shots1 });
  await B(() => { const b = __holdthat; b.setManual(false); b.startBattle(0, { side: 0 }); b.skipIntro(); b.setManual(true); }); await page.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 50, timeout: 30000 }); await frames(page, 3); await tap('tOrders'); await frames(page, 2); check('touch keys: moved buttons give way to the Orders panel', await B(() => !document.getElementById('tFire').getBoundingClientRect().width && document.getElementById('orders').getBoundingClientRect().width > 0)); await B(() => document.body.classList.remove('orders-open'));
  await load(); await battle(); check('touch keys: kept over a reload', near(big, await box('tFire')));
  await settings(); await page.tap('#tkSwap'); await frames(page, 2); const st = await box('stick'), pz = await box('tPause'); check('touch keys: Swap sides puts the stick on the right and leaves Pause', st.x > 600 && pz.x > 780, { st, pz }); await shot(page, 'swapped');
  await page.tap('#tkReset'); await frames(page, 2); await page.tap('#tkAllOn'); await slide(1.5); await shot(page, 'all');
  const all = await B(() => { const k = [...document.querySelectorAll('#touch .tk')].filter(e => e.id !== 'tScope'), r = k.map(e => e.getBoundingClientRect()); let hit = 0; for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const a = r[i], b = r[j]; if (Math.hypot(a.left + a.width / 2 - b.left - b.width / 2, a.top + a.height / 2 - b.top - b.height / 2) < (a.width + b.width) / 2 - 3) hit++; } return { hit, out: r.filter(q => q.left < -1 || q.top < -1 || q.right > 845 || q.bottom > 391).length }; });
  const f = await box('tFire'); check('touch keys: Reset puts all back, and all of them grow together with none off the screen or over another', f.w > made.w * 1.1 && !all.hit && !all.out, { ...all, from: made.w, to: f.w });
  await page.tap('#tkUndo'); await page.tap('#tkUndo'); await page.tap('#tkBack'); await page.tap('#tkReset'); await drag('tPush', 422, 60); await tapAt(520, 130); await page.tap('#tkBar'); await frames(page, 2); const under = await box('tPush'); await tapAt(under.x, under.y);
  check('touch keys: a button left where the bar stands can be taken up again: the bar moves to the other end', await B(() => document.getElementById('tkName').textContent) === 'Push', under); await drag('tPush', 422, 250); await tapAt(300, 200); await page.tap('#tkUndo0'); await frames(page, 2); check('touch keys: a button Undo puts back under the bar can be reached: Move bar is there', await B(() => { const a = document.querySelector('#touchedit .bar').getBoundingClientRect(), b = document.getElementById('tPush').getBoundingClientRect(), over = b.top < a.bottom && b.bottom > a.top; return !over || !document.getElementById('tkBar').hidden; }));
  await page.tap('#tkReset');
  await page.setViewportSize({ width: 568, height: 320 }); await frames(page, 4); await shot(page, 'small'); await page.setViewportSize({ width: 390, height: 844 }); await frames(page, 4); await shot(page, 'tall'); check('touch keys: with the phone stood up no button of the standard layout meets another', await B(() => { const r = [...document.querySelectorAll('#touch .tk')].filter(e => e.id !== 'tScope' && e.id !== 'tAll').map(e => [e.id, e.getBoundingClientRect()]).filter(q => q[1].width); for (const [a, p] of r) for (const [b, q] of r) if (a < b && Math.hypot(p.left + p.width / 2 - q.left - q.width / 2, p.top + p.height / 2 - q.top - q.height / 2) < (p.width + q.width) / 2 - 1) return `${a} ${b}`; return ''; }) === '' && await B(() => __holdthat.state.mode === 'touchedit'));
  await page.tap('#tkDone'); await wait(100); check('touch keys: Done goes back to Settings', await B(() => __holdthat.state.mode === 'settings' && !document.body.classList.contains('touchedit')));
  await page.setViewportSize({ width: 844, height: 390 }); await B(() => __holdthat.showTab('keys')); const lay = () => B(() => ({ on: document.querySelector('#sTouchLook [aria-checked="true"]').dataset.v, all: [...document.querySelectorAll('#sTouchLook button')].map(b => b.dataset.v), blue: document.querySelector('#tkeysPic').innerHTML.includes('#4f9fd8" fill-opacity') })), pick = async v => { await page.tap(`#sTouchLook [data-v="${v}"]`); await frames(page, 2); return lay(); };
  await page.tap('#sTouchLook [data-v="standard"]'); await page.tap('#tkeysOpen'); await tap('tFire'); await page.tap('[data-tab=symbol]'); await page.tap('[data-k="g"][data-v="tScope"]'); const sym = await B(() => getComputedStyle(document.getElementById('tFire'), '::before').maskImage); await page.tap('#tkDone'); await wait(100);
  const mine0 = await lay(), ps = await pick('playstation'), mine1 = await pick('mine0'), kept = await B(() => __holdthat.SET.touchKeys.look.tFire.g); await shot(page, 'layouts');
  check('touch keys: a layout goes on at the tap and its picture shows it, and Mine brings the player\'s own back', mine0.on === 'mine' && sym.includes('M12%203v7') && ps.on === 'playstation' && ps.blue && ps.all.includes('mine0') && mine1.on === 'mine0' && !mine1.blue && kept === 'tScope', { mine0, ps, mine1, kept });
  const two = await pick('a'); check('touch keys: Two thumbs has no buttons to change, so there is nothing to tap for it', two.on === 'a' && await B(() => document.getElementById('tkeysOpen').hidden)); await page.click('#resetSettings'); await page.click('#resetSettings'); await frames(page, 2); const wiped = await lay(); check('touch keys: Reset from Two thumbs gives the standard buttons back, and the way to change them', wiped.on === 'standard' && await B(() => !document.getElementById('tkeysOpen').hidden), wiped); await pick('standard');
  // two fingers on a button size it, one thing to undo; a button dragged near in line with another stands in line
  await page.tap('#tkeysOpen'); await frames(page, 2); const f0 = await box('tFire'), fingers = (type, l) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: l.map(([id, x, y]) => ({ id, x, y })) }); await fingers('touchStart', [[1, f0.x, f0.y]]); await fingers('touchStart', [[1, f0.x, f0.y], [2, f0.x - 60, f0.y]]); for (const d of [66, 72, 78]) await fingers('touchMove', [[1, f0.x, f0.y], [2, f0.x - d, f0.y]]); await fingers('touchEnd', []); await frames(page, 2); const f1 = await box('tFire'); await page.tap('#tkUndo'); await frames(page, 2);
  check('touch keys: two fingers size a button, and one Undo takes it back', Math.abs(f1.w / f0.w - 1.3) < 0.04 && Math.abs((await box('tFire')).w - f0.w) < 1, { was: f0.w, now: f1.w });
  const line = await box('tThrow'); await drag('tGrab', 420, line.y + 4); check('touch keys: a button left nearly level with another is level with it, and no line stays', Math.abs((await box('tGrab')).y - line.y) < 1 && await B(() => [...document.querySelectorAll('.tkline')].every(e => e.hidden)), { line, at: await box('tGrab') });
  await page.tap('#tkDone'); await wait(100);
  // looks, More and groups, on a phone with nothing stored
  await page.setViewportSize({ width: 844, height: 390 }); await B(() => { __holdthat.setManual(false); localStorage.clear(); }); await load(); const army = async () => { await B(() => { const b = __holdthat; b.setManual(false); b.startBattle(0, { side: 0 }); b.skipIntro(); b.setManual(true); }); await page.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 50, timeout: 30000 }); await frames(page, 3); };
  const back = async () => { await page.tap('#tkDone'); await wait(100); await page.tap('#settingsClose'); await wait(100); await page.tap('#resumeBtn'); await frames(page, 3); await B(() => __holdthat.step(2)); await frames(page, 2); }, css = (id, p) => B(([id, p]) => getComputedStyle(document.getElementById(id))[p], [id, p]), tile = async q => { const b = await B(q => { const e = document.querySelector('#tkPanel ' + q); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, q); if (b) await tapAt(b.x, b.y); return !!b; };
  await army(); check('touch keys: every button wears its symbol, and More is not there while nothing is put away', await B(() => getComputedStyle(document.getElementById('tFire'), '::before').maskImage.startsWith('url(') && document.getElementById('tAll').hidden));
  await settings(); await tap('tFire'); await page.tap('[data-tab=shape]'); await page.tap('[data-v=square]'); await page.tap('[data-tab=colour]'); await page.tap('[data-v=red]'); await page.tap('[data-tab=clear]'); await slide(0.4); await page.tap('[data-tab=symbol]'); await page.tap('[data-v=sym]'); await frames(page, 2);
  const look = { r: await css('tFire', 'borderTopLeftRadius'), c: await css('tFire', 'borderTopColor'), o: await css('tFire', 'opacity'), f: await css('tFire', 'fontSize'), other: await css('tPush', 'opacity') }; check('touch keys: one button takes its own shape, colour, see-through and symbol, and the others keep theirs', look.r === '4px' && look.c === 'rgb(224, 85, 58)' && look.o === '0.6' && look.f === '0px' && look.other === '1', look);
  await tap('tGrab'); await page.tap('#tkHide'); await frames(page, 2); const faint = await box('tGrab'); await tap('tGrab'); await page.tap('#tkHide'); check('touch keys: Grab put away can still be taken up in the editor and put back', faint.w > 40 && await B(() => !document.getElementById('tGrab').classList.contains('tkoff')), faint);
  await page.tap('#tkBack'); await page.tap('#tkAllOn'); await page.tap('#tkHide'); await page.tap('#tkBack'); await page.tap('#tkGroupsOpen'); await wait(100); { const co = q => page.tap('#combos ' + q), n = () => B(() => document.querySelectorAll('#touch .tkg:not([hidden])').length); const n0 = await n(); await co('[data-ready="0"]'); const n1 = await n(); await co('[data-del]'); const n2 = await n(); check('touch keys: a combo made in Settings is on the phone at once, and gone with it', n0 === 0 && n1 === 1 && n2 === 0 , { n0, n1, n2 }); } const co = q => page.tap('#combos ' + q); await co('[data-new]'); await co('[data-add-o=gate]'); await co('[data-add=tTuck]'); await co('[data-all="0"]'); await page.fill('#cbName', 'Attack'); await co('[data-back]'); await co('[data-new]'); await co('[data-add-o=follow]'); await co('[data-add-o=spread]'); await co('[data-step="1"]'); await co('[data-who="2"]'); await shot(page, 'combo'); await co('[data-place]'); await frames(page, 3); check('touch keys: Place it puts the combo\'s button on the screen, taken up in the editor', await B(() => __holdthat.state.mode === 'touchedit' && document.getElementById('tG1').classList.contains('lit') && !document.getElementById('tG1').classList.contains('tkoff'))); await drag('tG1', 300, 250); await shot(page, 'looks'); await back();
  const shown = () => B(() => [...document.querySelectorAll('#touch .tk')].filter(e => e.getBoundingClientRect().width).map(e => e.id).sort().join(' ')); check('touch keys: Put all away leaves the stick, Fire, Push, Grab, Pause, More and the group with a button of its own', await shown() === 'stick tAll tFire tG1 tGrab tPause tPush', await shown());
  check('touch keys: nothing of More is seen until it is tapped', await B(() => document.getElementById('tkPanel').hidden)); await tap('tAll'); const held = await B(() => { const p = document.getElementById('tkPanel'), r = p.getBoundingClientRect(); return { names: [...p.querySelectorAll('b')].map(e => e.textContent), on: r.left >= 0 && r.top >= 0 && r.right <= 844 && r.bottom <= 390 }; }); await shot(page, 'more');
  check('touch keys: More holds the group and every button put away, on the screen', held.on && held.names[0] === 'Attack' && ['Knife', 'Kick', 'Orders', 'Tuck'].every(n => held.names.includes(n)), held);
  const orders = () => B(() => { __holdthat.step(2); return __holdthat.world.armies[0].orders.map(o => o && o.kind); }); await tile('[data-g="0"]'); await tile('[data-o=gate]'); const sent = await orders(); check('touch keys: a group opened from More, its order goes to every squad and the panel closes', sent.every(k => k === 'gate') && await B(() => document.getElementById('tkPanel').hidden), sent);
  await tap('tAll'); const tuck0 = await B(() => { __holdthat.step(1); return !!__holdthat.pilot.cmd.tuck; }); const tk = await B(() => { const r = document.querySelector('#tkPanel [data-b=tTuck]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await send('touchStart', [tk]); const tuck1 = await B(() => { __holdthat.step(1); return !!__holdthat.pilot.cmd.tuck; }); await send('touchEnd', []); await frames(page, 2); check('touch keys: a button put away does its own act from More, from the press, and the panel closes when it is let go', tuck1 !== tuck0 && await B(() => document.getElementById('tkPanel').hidden), { tuck0, tuck1 });
  { // Grab held on a group's tile while another finger goes Back: it is let go, not left on
    await settings(); await page.tap('#tkGroupsOpen'); await wait(100); await co('[data-open="0"]'); await co('[data-add=tGrab]'); await page.tap('#settingsClose'); await wait(100); await page.tap('#resumeBtn'); await frames(page, 3); await B(() => __holdthat.step(2)); await frames(page, 2); await tap('tAll'); await tile('[data-g="0"]');
    const at = q => B(q => { const r = document.querySelector('#tkPanel ' + q).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, q), two = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts }), gr = { id: 1, ...await at('[data-b=tGrab]') }, bk = { id: 2, ...await at('[data-back]') }, grabs = () => B(() => { __holdthat.step(1); return !!__holdthat.pilot.cmd.grab; });
    await two('touchStart', [gr]); const on = await grabs(); await two('touchStart', [gr, bk]); await two('touchEnd', [gr]); await frames(page, 2); const off = await grabs(); await two('touchEnd', []); check('touch keys: a tile held while the panel turns to another page is let go', on && !off && await B(() => !!document.querySelector('#tkPanel [data-g="0"]')), { on, off }); await tapAt(422, 300); }
  await settings(); await page.tap('#tkTry'); await frames(page, 3); check('touch keys: Try it goes from the editor straight to somebody who does what is pressed', await B(() => __holdthat.state.mode === 'play' && document.body.classList.contains('live') && !document.getElementById('touch').hidden && document.getElementById('touchedit').hidden));
  await tap('tG1'); await wait(700); const both = [await orders(), await orders()].pop(); /* (nothing steps until both orders are given, as on a slow phone: neither may push the other out) */ check('touch keys: a group that does all sends its orders one after another, each to its own squad', both[2] === 'spread' && [0, 1, 3, 4].every(i => both[i] === 'follow'), both);
  await tap('tAll'); await B(() => __holdthat.togglePause ? __holdthat.togglePause() : window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }))); await wait(100); check('touch keys: a pause closes More, and out of a try it goes back to Settings', await B(() => document.getElementById('tkPanel').hidden && __holdthat.state.mode === 'settings' && !document.body.classList.contains('live'))); await page.tap('#settingsClose'); await wait(100); await page.tap('#resumeBtn'); await frames(page, 3);
  // a combo's own button held: its ropes are out as long as the finger is down, and Grab under another thumb stays held when it ends
  await B(() => { const b = __holdthat; b.SET.touchKeys = { ...b.SET.touchKeys, groups: b.SET.touchKeys.groups.map(g => g.k === 1 ? { ...g, c: [{ id: 'tLineL', h: 3 }, { id: 'tGrab', d: 0, h: 3 }] } : g) }; if (b.state.paused || b.state.mode === 'pause') document.getElementById('resumeBtn').click(); }); await frames(page, 3); { const c1 = await box('tG1'), c2 = await box('tGrab'), two = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts }), cmd = () => B(() => { __holdthat.step(1); const c = __holdthat.pilot.cmd; return { line: !!c.line, grab: !!c.grab }; });
    const a = { id: 1, x: c1.x, y: c1.y }, g = { id: 2, x: c2.x, y: c2.y }; await two('touchStart', [a]); await wait(400); const on = await cmd(); await two('touchStart', [a, g]); await two('touchEnd', [a]); await frames(page, 4); const own = await cmd(); await two('touchEnd', []); await frames(page, 4); const off = await cmd(); check('touch keys: a combo held on its own button holds its ropes till the finger lifts, and never lets go of what another thumb holds', on.line && on.grab && !own.line && own.grab && !off.grab, { on, own, off }); }
  await load(); await army(); check('touch keys: looks and groups are kept over a reload', await css('tFire', 'borderTopLeftRadius') === '4px' && await shown() === 'stick tAll tFire tG1 tGrab tPause tPush', await shown());
  await ctx.close();
}

module.exports = { touchChecks, lookChecks, keysChecks };

if (require.main === module) require('./e2e-lib.cjs').run('touch', touchChecks, { quality: 0 });
