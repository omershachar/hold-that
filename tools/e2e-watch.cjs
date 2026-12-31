#!/usr/bin/env node
// Watching a battle with no seat, by real input: real clicks, real keys, real touches through the page, in rooms on a real server with real players in other browsers. The debug hook only reads back, aims the
// player whose rope is being watched, and in two checks stands in for a moment the server cannot be asked for (a suit frozen, a soldier dormant). A battle's end is on a server of its own here, as in e2e-flow.cjs,
// since the check runs its clock out. The pad is a stub, as in e2e-pad.cjs. One check waits out the minute an empty room lives.
//   node tools/e2e-watch.cjs <url>        CHROME=<binary> uses another Chromium. tools/e2e.cjs runs it too
const { wait, frames, SLOW } = require('./e2e-lib.cjs');

const until = (page, fn, ms = 15000, arg) => page.waitForFunction(fn, arg, { polling: 100, timeout: ms }).then(() => true, () => false);
const shows = (page, id, ms = 15000) => until(page, id => !document.getElementById(id).hidden, ms, id);
const WATCHER_SAYS = new Set(['hello', 'list', 'watch', 'leave', 'ping', 'netstat']);

async function watchChecks({ browser, url, check, watch }) {
  const open = async (to = url, opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 800, height: 450 }, serviceWorkers: 'block', ...opts }), page = await ctx.newPage(); watch(page);
    if (opts.pad) await ctx.addInitScript(() => { window.__pads = [{ id: 'stub pad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }]; Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => window.__pads }); });
    page.sent = []; page.on('websocket', ws => ws.on('framesent', f => { try { page.sent.push(JSON.parse(f.payload)); } catch { } }));
    await page.goto(to); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode !== undefined, null, { polling: 250, timeout: 240000 });
    await page.evaluate(() => { const b = __holdthat; b.QUALITY[0].scale = 0.3; b.applyQuality(0, 'watch checks'); });
    return page;
  };
  const toLobby = async (page, name) => { await page.click('#mpBtn'); await page.fill('#mpName', name); await page.click('#mpConnectBtn'); return shows(page, 'mpLobby'); };
  const makeRoom = async (page, battle = 'tdm') => { await page.click(`#mpBattle button[data-v="${battle}"]`); await page.click('#mpCreate'); await shows(page, 'mpRoom'); return page.evaluate(() => document.getElementById('mpRoomCode').textContent); };
  const intoPlay = async page => { await until(page, () => __holdthat.state.mode === 'intro' || __holdthat.state.mode === 'play'); await page.keyboard.press('Enter'); return until(page, () => __holdthat.state.mode === 'play'); };
  const watching = (page, ms = 30000) => until(page, () => { const b = __holdthat; return b.state.watching && b.state.mode === 'play' && b.world.tick > 0; }, ms);
  const following = page => page.evaluate(() => __holdthat.watch.following);
  const who = page => page.evaluate(() => document.getElementById('watchWho').textContent);
  const moved = (page, from) => until(page, from => __holdthat.watch.following !== from, 8000, from);
  const commands = page => page.sent.filter(m => !WATCHER_SAYS.has(m.t)).map(m => m.t);
  const buttonsOn = (page, id) => page.evaluate(id => [...document.querySelectorAll(`#${id} button`)].filter(b => b.getClientRects().length).map(b => b.textContent.trim()), id);
  // the world goes on: its clock, and someone in a new place
  const worldMoves = page => page.evaluate(() => new Promise(res => { const w = __holdthat.world, t0 = w.tick, p0 = w.soldiers.map(s => s.pos.clone()), end = performance.now() + 15000; const f = () => { const on = w.tick > t0 && w.soldiers.some((s, i) => s.pos.distanceTo(p0[i]) > 0.5); if (on || performance.now() > end) return res(on); requestAnimationFrame(f); }; f(); }));
  const listRow = (page, code) => until(page, code => !!document.querySelector(`#mpRooms button[data-watch="${code}"]`), 10000, code);
  const rowOf = (page, code) => page.evaluate(code => { const tr = document.querySelector(`#mpRooms button[data-watch="${code}"]`).closest('tr'), td = [...tr.children].map(c => c.textContent); return { players: +td[3], watching: +td[4] }; }, code);

  /* ---------- the real Watch button by a room in the list, in its lobby and on into its battle ---------- */
  let host = await open(), guest = await open(); const eye = await open();
  await toLobby(host, 'Hostess'); let code = await makeRoom(host);
  await toLobby(guest, 'Guesty'); await guest.fill('#mpCode', code); await guest.click('#mpJoin'); await shows(guest, 'mpRoom');
  await toLobby(eye, 'Eyes');
  const listed = await listRow(eye, code), joins = await eye.locator(`#mpRooms button[data-code="${code}"]`).count(), row = listed ? await rowOf(eye, code) : null;
  check('watch: a room in the list has a Watch button beside its Join, and counts two players and nobody watching yet', listed && joins === 1 && row.watching === 0 && row.players === 2, { listed, joins, row });
  let fits; check('watch: the row\'s buttons fit on the plate, with no scrolling', await eye.evaluate(code => { const b = document.querySelector(`#mpRooms button[data-watch="${code}"]`).getBoundingClientRect(), p = document.querySelector('#mp .plate').getBoundingClientRect(); return { fit: b.right <= p.right && b.right <= innerWidth, b: b.right, p: p.right, w: innerWidth }; }, code).then(r => (fits = r, r.fit)), fits);
  // the list is written again every three seconds: on a slow page a real click waits for a button that holds still and never gets one. The page's listener is on the table, so a click sent to the button is the same click
  // a sent click would land on a covered button too, so the button is asked for at its own centre first: one reading at one instant, which needs no stillness
  const onTop = await eye.evaluate(code => { const b = document.querySelector(`#mpRooms button[data-watch="${code}"]`); if (!b) return false; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && (e === b || b.contains(e)); }, code);
  await eye.locator(`#mpRooms button[data-watch="${code}"]`).dispatchEvent('click');
  check('watch: the Watch button has nothing over it, and its click goes into the room\'s lobby, saying so', onTop && await until(eye, () => /You are watching/.test(document.getElementById('mpRoomNote').textContent)));
  await eye.waitForTimeout(700);
  { const btns = await buttonsOn(eye, 'mpRoom'), sides = await eye.evaluate(() => document.getElementById('mpSides').textContent);
    // (Copy link, the room's link to pass on, is everyone's since #126)
    check('watch: a watcher in a lobby has no Start and no Switch side, only Copy link and Leave, and is on neither side\'s list', JSON.stringify(btns) === JSON.stringify(['Copy link', 'Leave room']) && /Hostess/.test(sides) && /Guesty/.test(sides) && !/Eyes/.test(sides), { btns, sides }); }
  check('watch: the players are told someone is watching', await until(host, () => /1 watching/.test(document.getElementById('mpRoomNote').textContent)));
  await host.click('#mpStart'); await Promise.all([intoPlay(host), intoPlay(guest)]);
  const up = await watching(eye), upMode = await eye.evaluate(() => __holdthat.state.mode);
  const none = await eye.evaluate(() => { const b = __holdthat; return { player: b.player ?? null, pilot: b.pilot ?? null, pilots: b.world.pilots.length }; });
  check('watch: no soldier, no pilot of its own, and two pilots in the room', none.player === null && none.pilot === null && none.pilots === 2, none);
  const upMoves = await worldMoves(eye); check('watch: the battle starts for the watcher, with no intro to sit through, and the world moves', up && upMoves, { mode: upMode, moves: upMoves });
  const hud = await eye.evaluate(() => { const hid = id => { const e = document.getElementById(id); return !e || !e.getClientRects().length; }; return { gone: ['cross', 'suit', 'orders', 'roster', 'compass', 'mapbox', 'ritual', 'touch', 'lockhint', 'hint', 'charge', 'frozenbanner', 'introcard'].filter(id => !hid(id)), clock: document.getElementById('clock').textContent, bar: document.getElementById('watchbar').innerText, gun: __holdthat.camera.children.some(c => c.visible) }; });
  check('watch: none of a pilot\'s HUD is on screen, and no gun in the view', hud.gone.length === 0 && !hud.gun, hud);
  await until(eye, () => /m\/s/.test(document.getElementById('watchWho').textContent));
  const named = await who(eye), bar = await eye.evaluate(() => document.getElementById('watchScore').textContent);
  check('watch: the bar names who is followed, a person first, with their speed, and the score', /^Following (Hostess|Guesty) · .* \d+\.\d m\/s$/.test(named) && / \d+ – \d+ /.test(bar), { named, bar });

  /* ---------- the camera ---------- */
  const sample = () => eye.evaluate(() => new Promise(res => { const b = __holdthat, T = b.THREE, out = []; let n = 12; const f = () => { const c = b.camera, V = b.watch, s = b.world.soldiers[V.following]; out.push({ fwd: new T.Vector3(0, 0, -1).applyQuaternion(c.quaternion).toArray(), right: new T.Vector3(1, 0, 0).applyQuaternion(c.quaternion).toArray(), eye: c.position.toArray(), at: s.pos.toArray(), id: V.following }); if (--n <= 0) return res(out); requestAnimationFrame(f); }; f(); }));
  const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  let cam = null; for (let i = 0; i < 4; i++) { const s = await sample(); cam = { far: Math.max(...s.map(x => apart(x.eye, x.at))), step: Math.max(...s.slice(1).map((x, j) => apart(x.eye, s[j].eye))), roll: Math.max(...s.filter(x => Math.abs(x.fwd[1]) < 0.9).map(x => Math.abs(x.right[1]))), same: s.every(x => x.id === s[0].id), above: s.every(x => { const d = [x.at[0] - x.eye[0], x.at[1] - x.eye[1], x.at[2] - x.eye[2]]; return d[0] * x.fwd[0] + d[1] * x.fwd[1] + d[2] * x.fwd[2] > 0; }) }; if (cam.same && cam.far < 12 && cam.step < 6 && cam.roll < 0.2) break; }
  check('watch: the camera sits a few metres off the soldier it follows, keeps them ahead of it, moves smoothly and does not roll', cam.same && cam.far < 12 && cam.step < 6 && cam.roll < 0.2 && cam.above, cam);
  const tumble = await eye.evaluate(() => new Promise(res => { const b = __holdthat, s = b.world.soldiers[b.watch.following], V0 = b.watch.dir.clone(), T = b.THREE; Object.defineProperty(s, 'full', { configurable: true, get: () => true, set() { } }); const q0 = b.camera.quaternion.clone(); let n = 6, worst = 0; const f = () => { s.fwd.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); worst = Math.max(worst, b.watch.dir.angleTo(V0)); if (--n > 0) return requestAnimationFrame(f); delete s.full; s.full = false; res({ worst, kept: b.watch.following === s.id }); }; f(); }));
  check('watch: a frozen suit\'s tumble does not reach the view', tumble.worst < 1e-6 && tumble.kept, tumble);

  /* ---------- following: real keys, a real click, a drag that is not a click ---------- */
  const cycled = [];
  for (const [key, say] of [['ArrowRight', 'Right'], ['ArrowLeft', 'Left'], ['KeyD', 'D'], ['KeyA', 'A']]) {
    const was = await following(eye), wasName = await who(eye); await eye.keyboard.press(key); const on = await moved(eye, was);
    await until(eye, n => document.getElementById('watchWho').textContent.split(' · ').slice(0, 2).join() !== n, 4000, wasName.split(' · ').slice(0, 2).join());
    const bar = await who(eye); cycled.push({ say, ok: on && bar.split(' m/s')[0] !== wasName.split(' m/s')[0], was, now: await following(eye), bar });
  }
  check('watch: each of a real Right, Left, D and A goes to another soldier, and the bar says who', cycled.every(c => c.ok), cycled);
  const before = await following(eye); await eye.mouse.click(400, 225); check('watch: a real click goes to another soldier', await moved(eye, before));
  const dragged = await following(eye), y0 = await eye.evaluate(() => __holdthat.watch.yaw); await eye.mouse.move(300, 200); await eye.mouse.down(); await eye.mouse.move(420, 240, { steps: 5 }); await eye.mouse.up();
  const y1 = await eye.evaluate(() => { const V = __holdthat.watch; return { yaw: V.yaw, pitch: V.pitch, id: V.following }; });
  check('watch: a real drag orbits and does not change who is followed', Math.abs(y1.yaw - y0) > 0.1 && y1.id === dragged, { y0, ...y1 });
  const gone = await following(eye); await eye.evaluate(id => { Object.defineProperty(__holdthat.world.soldiers[id], 'dormant', { configurable: true, get: () => true, set() { } }); }, gone);
  const hopped = await moved(eye, gone); const landed = await eye.evaluate(id => { const b = __holdthat, s = b.world.soldiers[b.watch.following]; delete b.world.soldiers[id].dormant; b.world.soldiers[id].dormant = false; return !s.dormant && !s.full; }, gone);
  check('watch: the follow lands on someone else when theirs goes dormant', hopped && landed, { gone, now: await following(eye) });

  /* ---------- nothing a watcher presses reaches the world ---------- */
  const pilots0 = await host.evaluate(() => __holdthat.world.pilots.length), stats0 = await host.evaluate(() => JSON.stringify(__holdthat.world.pilots.map(p => p.connected))), id0 = await following(eye), sent0 = eye.sent.length;
  for (const k of ['Space', 'KeyE', 'KeyQ', 'KeyF', 'KeyC', 'KeyZ', 'KeyX', 'KeyG', 'KeyR', 'KeyT', 'KeyY', 'KeyL', 'Digit1', 'Digit4', 'Digit7', 'Digit0', 'Backquote', 'ShiftLeft']) await eye.keyboard.press(k);
  await eye.mouse.move(400, 225); await eye.mouse.down({ button: 'right' }); await eye.mouse.up({ button: 'right' }); await frames(eye, 3); await wait(400);
  const rope = await eye.evaluate(() => __holdthat.P.pendingLine || 0);
  { const id1 = await following(eye), still = await eye.evaluate(() => __holdthat.state.mode === 'play' && !__holdthat.P.charge), pilots1 = await host.evaluate(() => __holdthat.world.pilots.length), stats1 = await host.evaluate(() => JSON.stringify(__holdthat.world.pilots.map(p => p.connected)));
    check('watch: real Space, E, Q, F (the action), orders, the weapons\' and the squads\' numbers, the map\'s key and a right click send no command to the server and change nothing here: same soldier followed, still watching, no key held for a charge, no third pilot', commands(eye).length === 0 && eye.sent.length - sent0 < 8 && rope === 0 && id1 === id0 && still && pilots1 === pilots0 && stats1 === stats0, { sent: [...new Set(eye.sent.map(m => m.t))], more: eye.sent.length - sent0, rope, id0, id1, still, pilots0, pilots1 }); }

  /* ---------- a real rope in another browser ---------- */
  const aim = () => host.evaluate(() => { const b = __holdthat, T = b.THREE, s = b.player, x = new T.Vector3(1, 0, 0), q = new T.Quaternion(); for (let i = 0; i < 200; i++) { b.look(30, 0); q.copy(b.P.bodyQ).multiply(new T.Quaternion().setFromAxisAngle(x, b.P.pitch)); s.aim.set(0, 0, -1).applyQuaternion(q); const a = b.pickAnchor(s, b.world); if (a && !a.body && a.dist >= 6) return true; } return false; });
  const hostSoldier = await host.evaluate(() => __holdthat.player.id); let drawn = false;
  for (let i = 0; i < 6 && !drawn; i++) { await until(host, () => __holdthat.canLine(__holdthat.player), 15000); if (!(await aim())) continue; await host.keyboard.down('KeyE'); drawn = await until(eye, id => { const b = __holdthat; return !!b.world.soldiers[id].line && b.ribbons >= 1; }, 3000, hostSoldier); await host.keyboard.up('KeyE'); await frames(host, 2); }
  check('watch: a player\'s real rope comes through the mirror, and the watcher\'s frame draws it', drawn);

  /* ---------- the free camera, the player list, the menu ---------- */
  const f0 = await following(eye); await eye.keyboard.press('KeyV');
  const freed = await until(eye, () => __holdthat.watch.free && document.getElementById('watchWho').textContent === 'Free camera' && document.getElementById('watchFree').textContent === 'Follow');
  const p0 = await eye.evaluate(() => __holdthat.camera.position.toArray()); await eye.keyboard.down('KeyW'); await until(eye, p0 => __holdthat.camera.position.distanceTo(new __holdthat.THREE.Vector3(...p0)) > 2, 8000, p0); await eye.keyboard.up('KeyW');
  const p1 = await eye.evaluate(() => __holdthat.camera.position.toArray()); check('watch: a real V frees the camera, the bar says so, and a real W flies it', freed && apart(p0, p1) > 2, { freed, moved: +apart(p0, p1).toFixed(1) });
  const d0 = await eye.evaluate(() => __holdthat.watch.dir.toArray()); await eye.mouse.move(300, 200); await eye.mouse.down(); await eye.mouse.move(420, 240, { steps: 5 }); await eye.mouse.up(); const d1 = await eye.evaluate(() => __holdthat.watch.dir.toArray());
  check('watch: a real drag turns it, and neither that nor a click moves the follow', apart(d0, d1) > 0.1 && await following(eye) === f0, { d0, d1 });
  await eye.keyboard.press('KeyD'); await frames(eye, 2); check('watch: flying, D strafes: it does not change who is followed', await following(eye) === f0);
  await eye.click('#watchFree'); check('watch: the real button goes back to following, on the same soldier', await until(eye, () => !__holdthat.watch.free && /^Following/.test(document.getElementById('watchWho').textContent)) && await following(eye) === f0);
  await eye.keyboard.press('Tab'); const listUp = await shows(eye, 'watchlist', 5000), listText = await eye.evaluate(() => document.getElementById('watchlist').textContent);
  await eye.keyboard.press('Tab'); const listDown = await until(eye, () => document.getElementById('watchlist').hidden, 5000);
  check('watch: a real Tab shows the players and the score, and again hides them', listUp && /Hostess/.test(listText) && /Guesty/.test(listText) && / \d+ – \d+ /.test(listText) && listDown, { listUp, listText, listDown });
  await eye.keyboard.press('Escape'); await until(eye, () => __holdthat.state.mode === 'pause');
  { const btns = await buttonsOn(eye, 'pause'), heads = await eye.evaluate(() => [...document.querySelectorAll('#pause .eyebrow, #pause h2')].filter(e => !e.hidden).map(e => e.textContent));
    check('watch: Esc\'s menu is Resume, Settings, Help, Sound and Leave, nothing of the battle\'s own, under a heading that says Watching, not Paused', JSON.stringify(btns) === JSON.stringify(['Resume', 'Settings', 'Help', 'Sound: on', 'Leave room']) && JSON.stringify(heads) === JSON.stringify(['Watching']), { btns, heads }); }
  await eye.keyboard.press('Escape'); const escBack = await until(eye, () => __holdthat.state.mode === 'play' && document.getElementById('pause').hidden);
  await eye.click('#watchMenu'); await until(eye, () => __holdthat.state.mode === 'pause'); await eye.mouse.click(6, 6); const outside = await until(eye, () => __holdthat.state.mode === 'play');
  check('watch: Esc goes back to the battle, and the bar\'s Menu opens the menu and a click outside closes it', escBack && outside, { escBack, outside });

  /* ---------- leaving, and others coming in to a running room ---------- */
  await eye.keyboard.press('Escape'); await until(eye, () => __holdthat.state.mode === 'pause'); await eye.click('#quitBtn');
  check('watch: Leave goes back to the Multiplayer screen', await shows(eye, 'mpLobby') && await eye.evaluate(() => __holdthat.state.mode === 'mp' && !__holdthat.state.watching && !document.body.classList.contains('watching')));
  check('watch: and the room is still going for its players', await worldMoves(host) && await host.evaluate(() => __holdthat.state.mode === 'play'));
  await listRow(eye, code); check('watch: the list says nobody is watching again, and the two players are still there', await until(eye, code => { const b = document.querySelector(`#mpRooms button[data-watch="${code}"]`), td = b && [...b.closest('tr').children].map(c => c.textContent); return td && td[3] === '2' && td[4] === '0'; }, 8000, code));
  await eye.fill('#mpCode', code); await eye.click('#mpWatch'); check('watch: the room-code field\'s real Watch goes straight into a running battle', await watching(eye) && await worldMoves(eye));
  // A page opened by a ?watch= link is on the Multiplayer screen at once, and connects when its first picture is drawn: one frame of 50 to 85 s on a runner (SLOW, e2e-lib.cjs), 24 s on two
  // cores here. So both links wait that long for what the link does; a wait of 30 s, and of 15 s, ended inside that frame, and the world read then was the title's
  const late = await open(`${url}?watch=${code}`);
  { const inside = await watching(late, SLOW) &&await late.evaluate(() => __holdthat.pilot == null && document.getElementById('title').hidden && document.getElementById('mp').hidden), moves = await worldMoves(late);
    check('watch: ?watch=CODE goes straight in, and the world moves there', inside && moves, { inside, moves }); }
  { const l0 = await following(late); await late.keyboard.press('ArrowRight'); const cyc = await moved(late, l0);
    await late.keyboard.press('Space'); await late.keyboard.press('KeyE'); await wait(300); check('watch: there a real key cycles too, and Space and E send no commands', cyc && commands(late).length === 0, { cyc, sent: [...new Set(late.sent.map(m => m.t))] }); }
  await late.keyboard.press('Tab'); check('watch: the room counts both watchers', await until(late, () => /2 watching/.test(document.getElementById('watchlist').textContent), 5000));
  await late.keyboard.press('Tab');
  const nope = await open(`${url}?watch=ZZZZ`); check('watch: ?watch= for a room that is not there says so on the Multiplayer screen', await until(nope, () => /No room/.test(document.getElementById('mpStatus').textContent) && !document.getElementById('mpLobby').hidden, SLOW));
  await nope.fill('#mpCode', 'abc'); await nope.click('#mpWatch'); check('watch: a code that is no code gets the plain answer', await until(nope, () => /four letters/.test(document.getElementById('mpStatus').textContent), 5000));
  await nope.context().close();

  // A team deathmatch between bots is over in four or five minutes, by score, and there is no rematch. A fast machine is at the phone by then and a slow runner is not: its phone found no battle to watch.
  // The phone and the pad only need a battle to look at, so when the room's own is past 100 s they get a spare: one player in a room of their own, started for them.
  const ageOf = page => page.evaluate(() => { const b = __holdthat; return b.state.mode === 'play' && !b.world.result ? b.world.time : Infinity; }).catch(() => Infinity);
  let spare = null, spareCode = null;
  const battleToWatch = async () => {
    if (await ageOf(host) < 100) return code; if (spare && await ageOf(spare) < 100) return spareCode;
    if (spare) await spare.context().close().catch(() => { });
    spare = await open(); await toLobby(spare, 'Spare'); spareCode = await makeRoom(spare); await spare.click('#mpStart'); await intoPlay(spare); return spareCode;
  };
  // A page takes minutes to load on a slow runner, beside five others, and a battle picked before it loads is over before its checks are (v0.21.0's run: the spare ended while the phone was being read).
  // So the page is loaded first, on the title, and only then is the battle picked and gone into, by the room-code field's real Watch; ?watch= has its own checks above
  const watcher = async opts => { const p = await open(url, opts), c = await battleToWatch(); await toLobby(p, 'Looker'); await p.fill('#mpCode', c); await p.click('#mpWatch'); await watching(p); return p; };
  // The last part needs the room itself, with its two players and its two watchers. When its battle is old it is made again: a new room, the watchers brought to its lobby by its address,
  // and only then started, so the battle is new when the checks begin however long the pages took to load
  const renew = async () => {
    if (spare) { await spare.context().close().catch(() => { }); spare = null; } if (await ageOf(host) < 100) return;
    await host.context().close().catch(() => { }); await guest.context().close().catch(() => { });
    host = await open(); guest = await open(); await toLobby(host, 'Hostess'); code = await makeRoom(host);
    await toLobby(guest, 'Guesty'); await guest.fill('#mpCode', code); await guest.click('#mpJoin'); await shows(guest, 'mpRoom');
    for (const p of [eye, late]) { await p.goto(`${url}?watch=${code}`); await p.waitForFunction(() => window.__holdthat && __holdthat.state.mode !== undefined, null, { polling: 250, timeout: 240000 }); await p.evaluate(() => { const b = __holdthat; b.QUALITY[0].scale = 0.3; b.applyQuality(0, 'watch checks'); }); await until(p, () => /You are watching/.test(document.getElementById('mpRoomNote').textContent), SLOW); }
    await host.click('#mpStart'); await Promise.all([intoPlay(host), intoPlay(guest)]); for (const p of [eye, late]) await watching(p);
  };

  /* ---------- touch: a real tap cycles once, a real drag orbits ---------- */
  const phone = await watcher({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const cdp = await phone.context().newCDPSession(phone), tap = async (x, y, ms = 60) => { const t = Date.now() / 1000; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }], timestamp: t }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: t + ms / 1000 }); }; // the fingers' own times, as in e2e-touch.cjs: a slow page must not make a tap a long press
  const orderOf = () => phone.evaluate(() => { const b = __holdthat; return b.world.soldiers.filter(s => !s.dormant && !s.full && !s.disabled).length; });
  await phone.waitForFunction(() => { const b = __holdthat; return b.state.mode === 'play' && b.watch && b.watch.on !== undefined && document.getElementById('watchbar').getClientRects().length > 0; }, null, { polling: 100, timeout: 30000 }).catch(() => {}); for (let i = 0; i < 100 && await following(phone) < 0; i++) await wait(100);
  const t0 = await following(phone); await tap(420, 170); const tapped = await moved(phone, t0); await wait(1200); const t1 = await following(phone);
  const t2 = await following(phone); await wait(1000); const t2b = await following(phone);
  check('watch: on a phone a real tap goes to another soldier, only the once: the mouse events a tap makes up are not a second click', tapped && t2 === t2b && t1 === t2, { t0, t1, t2, t2b, active: await orderOf() });
  await tap(420, 170, 900); await wait(1200); check('watch: a finger held still is no tap', t2 === await following(phone), { t2, now: await following(phone) });
  await wait(800); const yt0 = await phone.evaluate(() => __holdthat.watch.yaw), t3 = await following(phone);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y: 170, id: 1 }] }); for (const x of [340, 380, 420, 460]) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: 170, id: 1 }] }); await wait(30); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const yt1 = await phone.evaluate(() => __holdthat.watch.yaw); check('watch: a real drag orbits and does not change who is followed', Math.abs(yt1 - yt0) > 0.1 && await following(phone) === t3, { yt0, yt1 });
  check('watch: a phone has its bar, and none of a pilot\'s buttons', await phone.evaluate(() => { const r = document.getElementById('watchbar').getBoundingClientRect(); return r.width > 50 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && !document.getElementById('tFire').getClientRects().length; }));
  await phone.tap('#watchFree'); check('watch: a real tap on the bar\'s button frees the camera, with only the stick out', await until(phone, () => __holdthat.watch.free && !!document.getElementById('stick').getClientRects().length && !document.getElementById('tFire').getClientRects().length && !document.getElementById('tPause').getClientRects().length, 5000));
  await phone.tap('#watchFree'); await phone.context().close();

  /* ---------- a pad: the shoulders cycle ---------- */
  const pad = await watcher({ pad: true });
  const shoulder = async i => { await pad.evaluate(i => { const b = window.__pads[0].buttons[i]; b.pressed = true; b.value = 1; }, i); await frames(pad, 3); await pad.evaluate(i => { const b = window.__pads[0].buttons[i]; b.pressed = false; b.value = 0; }, i); await frames(pad, 3); };
  for (let i = 0; i < 100 && await following(pad) < 0; i++) await wait(100); const pa0 = await following(pad); await shoulder(5); const pa1 = await moved(pad, pa0), pa2 = await following(pad); await shoulder(4); const pa3 = await moved(pad, pa2), paNow = await following(pad);
  await pad.evaluate(() => { window.__pads[0].axes[2] = 1; }); await until(pad, () => Math.abs(__holdthat.watch.yaw) > 0.05, 8000); await pad.evaluate(() => { window.__pads[0].axes[2] = 0; }); const yaw = await pad.evaluate(() => __holdthat.watch.yaw);
  check('watch: on a pad RB and LB go through the soldiers, and the right stick orbits', pa1 && pa3 && Math.abs(yaw) > 0.05, { pa0, pa2, now: paNow, yaw });
  await pad.context().close();

  /* ---------- the players go: the room ends, the watcher is told ---------- */
  await renew();
  const leaveBattle = async page => { await page.keyboard.press('Escape'); await until(page, () => __holdthat.state.mode === 'pause'); await page.click('#quitBtn'); if (await page.evaluate(() => document.getElementById('quitBtn').classList.contains('sure'))) await page.click('#quitBtn'); /* (a match past 20 s asks once) */ return until(page, () => __holdthat.state.mode === 'title'); };
  await host.context().close().catch(() => { }); await guest.keyboard.press('Space'); await worldMoves(eye); check('watch: the host going leaves the room running for who is left', await until(guest, () => __holdthat.state.mode === 'play', 3000) && await worldMoves(guest));
  await leaveBattle(guest);
  check('watch: with the players gone the watcher is told right away that the room will close', await until(eye, () => /Everyone has left/.test(document.getElementById('watchNote').textContent), 8000) && await until(late, () => /Everyone has left/.test(document.getElementById('watchNote').textContent), 8000));
  const closed = await until(eye, () => __holdthat.state.mode === 'mp' && !document.getElementById('mpLobby').hidden, 75000), said = await eye.evaluate(() => document.getElementById('mpStatus').textContent);
  await wait(3500); const unlisted = await eye.evaluate(code => !document.querySelector(`#mpRooms button[data-watch="${code}"]`), code);
  check('watch: a minute on the room dies as an empty one does, the watcher lands on the Multiplayer screen, told, and it is gone from the list', closed && /Everyone left/.test(said) && unlisted, { closed, said, unlisted });
  await late.context().close();

  /* ---------- a lobby: the host leaves, it is gone at once ---------- */
  const h2 = await open(); await toLobby(h2, 'Second'); const code2 = await makeRoom(h2, 'duel'); await eye.fill('#mpCode', code2); await eye.click('#mpWatch'); await shows(eye, 'mpRoom');
  await h2.waitForTimeout(700); await h2.click('#mpLeave');
  check('watch: a lobby\'s last player leaving closes it at once, and the watcher is told', await shows(eye, 'mpLobby') && await until(eye, () => /Everyone left/.test(document.getElementById('mpStatus').textContent), 5000));
  await h2.context().close(); await eye.context().close();

  /* ---------- the end of a battle, on a server of its own ---------- */
  const { createGameServer } = await import('../server/app.mjs');
  const app = createGameServer({ multiplayer: true, diagnostics: false }), { port } = await app.listen(0, '127.0.0.1'), own = `http://127.0.0.1:${port}/`;
  const h3 = await open(own), e3 = await open(own); await toLobby(h3, 'Third'); const code3 = await makeRoom(h3, 'duel'); await toLobby(e3, 'Eyes');
  await e3.fill('#mpCode', code3); await e3.click('#mpWatch'); await shows(e3, 'mpRoom'); await h3.click('#mpStart'); await intoPlay(h3); await watching(e3);
  await e3.keyboard.press('Escape'); await until(e3, () => __holdthat.state.mode === 'pause');
  const w3 = app.rooms.world(code3); w3.time = w3.def.timeLimit + 1;
  const ended = await shows(e3, 'end', 30000), shown = await e3.evaluate(() => { const hid = q => !document.querySelector(q).getClientRects().length; return { verdict: document.getElementById('verdict').textContent, how: document.getElementById('endHow').textContent, stats: document.getElementById('endStats').textContent, rank: hid('#end .rankline'), medals: document.getElementById('medals').children.length, retry: document.getElementById('retryBtn').textContent, bar: hid('#watchbar') }; });
  check('watch: a battle that ends behind the menu reaches a watcher\'s end screen: who won and how, the score and the time, with no rank, no medals and no pilot\'s stats', ended && shown.verdict === 'Draw' && shown.how === 'Time.' && /Battle time/.test(shown.stats) && shown.rank && shown.medals === 0 && !/Your|Accuracy|Pushes|Shots/i.test(shown.stats) && shown.bar, { ended, ...shown });
  check('watch: the player\'s end screen is still their own, with the debrief of their battle', await shows(h3, 'end', 30000) && await h3.evaluate(() => !document.getElementById('debrief').hidden && !document.querySelector('#end .rankline').hidden));
  await e3.click('#retryBtn'); check('watch: leaving it goes to the Multiplayer screen', shown.retry === 'Back to Multiplayer' && await shows(e3, 'mpLobby') && await e3.evaluate(() => __holdthat.state.mode === 'mp'));
  await e3.context().close(); await h3.context().close(); await app.close();

  /* ---------- the watch on your wrist: its Sandbox, by keys alone ---------- */
  const sb = await open(), wrong = []; sb.on('pageerror', e => wrong.push(e.message));
  const lit = () => sb.evaluate(() => { const m = __holdthat.wrist.menu; return m ? { app: m.app, id: m.items[m.sel].id, held: !!m.grab, mark: m.items[m.sel].mark } : null; }), g = () => sb.evaluate(() => __holdthat.world.gravity);
  const press = async k => { await sb.keyboard.press(k); await sb.waitForTimeout(80); }, walk = async id => { for (let i = 0; i < 20 && (await lit() || {}).id !== id; i++) await press((await lit() || {}).app ? 'ArrowDown' : 'ArrowRight'); return (await lit() || {}).id === id; }, into = async (...ids) => { for (const id of ids) { if (!await walk(id)) return false; await press('Enter'); } return true; };
  await sb.click('#trainMenu'); await sb.click('#sandboxBtn'); await until(sb, () => __holdthat.state.mode === 'play' && __holdthat.sandbox.scene === 'sandbox');
  await press('b'); const there = await into('sand', 'world', 'gravity'), held = await lit(), g0 = await g(); await press('ArrowUp'); await press('ArrowUp'); const more = await lit(), g1 = await g(); await press('ArrowDown'); await press('ArrowDown'); const down = await lit(), g2 = await g(); await press('Enter'); const let_ = await lit();
  check('watch: B, Sandbox, World: gravity goes up and down again in the hand, which stays on it, and letting go changes nothing else', there && held.held && g0 === 0 && g1 > 0 && g2 === 0 && [more, down, let_].every(m => m && m.id === 'gravity') && !let_.held && await sb.evaluate(() => !!__holdthat.world.limits) && !wrong.length, { there, held, g0, g1, g2, more, down, let_, wrong });
  await press('b'); await press('b'); const went = await into('sand', 'places', 'place-opencity');
  check('watch: B, Sandbox, Places, Open City opens it', went && await until(sb, () => __holdthat.state.mode === 'play' && __holdthat.world.map === 'opencity' && __holdthat.sandbox.scene === 'opencity', 30000) && !wrong.length, { went, wrong });
  // (Settings' Signs are off here, as they are for everybody: the way he asks for shows all the same)
  { const where = () => sb.evaluate(() => { const b = __holdthat, m = document.getElementById('pingmark'), p = b.world.pilots[0].soldier.pos; b.__city ||= b.world; return { same: b.__city === b.world, at: p.toArray(), mark: !m.hidden && m.textContent.trim(), signs: b.SET ? b.SET.signs : null, menu: !!b.wrist.menu }; });
  await sb.waitForTimeout(1500); const w0 = await where(); await press('b'); const asked = await into('ping', 'ping-duel'); await until(sb, () => !document.getElementById('pingmark').hidden, 10000); const w1 = await where(), gone = Math.hypot(...w1.at.map((v, i) => v - w0.at[i]));
  check('watch: Ping, City duel shows the way and takes him nowhere', asked && w1.same && gone < 6 && /City duel \d+ m/i.test(w1.mark || '') && !w1.menu && !wrong.length, { asked, w0, w1, gone, wrong });
  await sb.evaluate(() => { const w = __holdthat.world, S = w.games.spots[0], s = w.pilots[0].soldier; s.pos.set(S.at[0], S.at[1], S.at[2]); s.vel.set(0, 0, 0); });
  check('watch: there, the sign is gone and the duel begins', await until(sb, () => document.getElementById('pingmark').hidden && __holdthat.world.games.phase !== 'wait', 10000) && !wrong.length, { wrong }); }
  await sb.context().close();
}

module.exports = { watchChecks };

if (require.main === module) require('./e2e-lib.cjs').run('watch', watchChecks, { quality: 0, map: 'steel' });
