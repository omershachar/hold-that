// The last freeze, shown again as a battle ends, the quick replay in the middle of one, and the clip of it: what the page does. What is kept, planned and filmed, with no page in it, is lastkill.js.
import { step, drainEvents, V3, clamp } from '../sim/index.js';
import { store } from './settings.js';
import { makeRig, rigStep, reelLens } from './reel.js';
import { LASTKILL, makeRecord, recordBegin, ownConfig, recordTick, recordEvents, recordEnd, recordClose, replayPlan, quickPlan, QUICK, replayShot, replayStart, replayStep, replaySeek, setAside, clipType, clipName, clipSize, clipBits } from './lastkill.js';
import { makeStudio } from './studio.js';
import { actionsOn } from './keys.js';
import { WORDS, say, gravityOn } from './words.js';
import { dlog } from './diag.js';
import { Audio } from './audio.js';
import { canvas, camera, beams, clearFx, setArcAlpha } from './render.js';
import { BACK } from './timeback.js';
import { net } from './lobby.js';
import { $, isTouch } from './page.js';
import { reelLensOff } from './reelshow.js';
import { state, world, manual, SBX, myPilot, label, GH, mySoldier, flashStatus, keys, showOnly, acc, lockMouse, togglePause, focusGame, showEnd, handleEvents, gravOn, setWorld, setMyPilot, setAcc } from './main.js'; // (live, and only once the game runs: main.js loads after this file)

/* ================= the last freeze, shown again as a battle ends, and the clip of it (lastkill.js) =================
   While a battle runs LK.rec keeps its last seconds: the wire's snapshots, 20 a second (a room's as they arrive, your own battle's encoded every third tick), and the events between.
   When it ends the plan is made (who froze whom, from when to when, the shots) and, with the motion setting on, played before the end screen: a mirror world of its own is swapped in
   for `world` and nobody is its pilot, so everything that draws a battle draws the replay and nothing of the HUD answers it; the battle's own world waits in LK.real and comes back
   untouched. state.mode is 'replay' while it plays. Any key, click or tap ends it; so does its own length, by the clock, however slowly the page draws.
   A browser check opts out with hold-that.replay stored as false (the slow turn round the battle is shown instead, as before), or ends one with __holdthat.skipReplay() */
export const LK = { rec: makeRecord({ ...LASTKILL, keep: BACK.keep }), /* (as far back as time can run: timeback.js) */ behind: false, again: 0, plan: null, play: null, real: null, pilot: 0, due: false, first: false, shown: false, t0: 0, until: 0, rig: makeRig(), pad: false, clip: null, cost: { ms: 0, n: 0, max: 0 } };
export const CLIP = { type: clipType(typeof MediaRecorder === 'function' && typeof HTMLCanvasElement.prototype.captureStream === 'function' ? t => MediaRecorder.isTypeSupported(t) : null, isTouch), rec: null, cv: null, cx: null, chunks: [], drop: false, cut: false, note: '' };
export function lkCost(t0) { const c = LK.cost, d = performance.now() - t0; c.ms += d; c.n++; if (d > c.max) c.max = d; }
// a battle starts: the record begins again (kept for a battle somebody plays or watches, never behind a menu), and the last battle's plan and clip are let go
export function lkBegin(opts) {
  if (LK.studio) { LK.studio = LK.held = false; if (STUDIO) STUDIO.show(false); HOLD_CAM.drag = null; } // (a battle begun over a held replay: nothing of it is held)
  LK.plan = null; LK.quick = false; LK.due = false; LK.shown = false; LK.clip = null; CLIP.note = ''; LK.cost.ms = LK.cost.n = LK.cost.max = 0;
  recordBegin(LK.rec, state.attract ? null : world, opts.online ? net && net.config : ownConfig(world), !!opts.staged);
}
// the battle is over: the replay is due at the next frame (not here: this is reached from inside a tick, and the ticks of this frame are still to run on the battle's own world)
export function lkEnd() { if (!LK.rec.on) return; recordEnd(LK.rec, world); LK.due = true; }
// the owner, 2026-12-15: the last freeze always plays, whatever the motion setting. hold-that.replay stored as false is the browser checks' own switch, not a player's
const lkAuto = () => store.get('replay', true) !== false;
export function lkDue() {
  LK.due = false; if (state.mode !== 'outro') return;
  // a battle of your own stops at the hit that ended it: a second more of it is stepped here, unseen and unheard, so the replay has what came of the hit. A room online has stopped already.
  // (not while a check holds the clock: it asked for no tick it did not step itself)
  if (!state.online && !manual && LK.rec.kill) for (let i = 0, n = Math.round(LASTKILL.after * 60); i < n; i++) { if (SBX.feed && world.sandbox) SBX.feed(world); step(world); recordEvents(LK.rec, drainEvents(world), world); recordTick(LK.rec, world); }
  recordClose(LK.rec); LK.plan = replayPlan(LK.rec);
  if (LK.plan && lkAuto()) lkPlay(true);
}
// the caption: Final freeze · Kestrel 1-3 froze Condor 2-1 · M24. A player is named by the name they gave the room, and you are you
function lkWords() {
  const k = LK.plan.kill, w = LK.real || world, mine = w.pilots[LK.real ? LK.pilot : myPilot], grav = gravityOn(w), W = grav ? WORDS.replay.grav : WORDS.replay;
  const name = (id, you) => { const s = w.soldiers[id]; const p = s && s.pilot != null && net && net.room && net.room.players.find(x => x.pilot === s.pilot); return !s ? '' : mine && mine.soldier === s && !state.watching ? you : p ? p.name : label(s); };
  return { tag: LK.plan.final ? W.tag.final : W.tag.last, line: W.line({ by: k.by >= 0 ? name(k.by, 'You') : '', who: name(k.id, 'you'), full: k.full }), with: k.by >= 0 && k.weapon ? WORDS.replay.with[k.weapon] || '' : '' };
}
/* the quick replay (its key, in the middle of a battle of your own): your last strike, or the last one on you, and the fight goes on from where it stood: the battle's own world is not stepped
   while the replay's is on the screen. A room online cannot wait for you, so there it says so */
// is there one to see? (the pause menu's button)
export const lkHas = () => { const s = mySoldier(); return !state.online && !state.watching && !state.training && !GH.on && !!s && !!quickPlan(LK.rec, s.id); };
export function lkQuick() {
  if (LK.play || state.mode !== 'play' || state.paused || state.watching || state.training || GH.on) return;
  const s = mySoldier(), plan = !state.online && s ? quickPlan(LK.rec, s.id) : null; if (!plan) { flashStatus(state.online ? WORDS.replay.online : WORDS.replay.none); Audio.tick(0.3); return; }
  LK.plan = plan; LK.quick = true; LK.locked = !!document.pointerLockElement; if (!lkPlay(false)) { LK.plan = null; LK.quick = false; flashStatus(WORDS.replay.none); }
}
function lkBack() {
  const was = LK.studio; LK.studio = LK.held = false; if (STUDIO) STUDIO.show(false); HOLD_CAM.drag = null; keys.clear();
  LK.quick = false; LK.plan = null; LK.shown = false; LK.due = false; state.mode = 'play'; showOnly(null); $('hud').hidden = false; setAcc(0); clearFx();
  if (was && LK.locked && !isTouch) { lockMouse(); setTimeout(() => { if (state.mode === 'play' && !state.paused && !document.pointerLockElement) togglePause(true); }, 400); } else if (LK.locked && !document.pointerLockElement && !isTouch) togglePause(true); // (Esc let the mouse go while it played)
  return true;
}
export function lkPlay(first = false, saving = false) {
  if (LK.behind) lkStop();
  if (!LK.plan || LK.play) return false;
  const P = replayStart(LK.rec, LK.plan, world.soldiers); if (!P) { LK.plan = null; return false; }
  const c = lkWords(); $('replayTag').textContent = c.tag; $('replayLine').textContent = c.with ? `${c.line} · ${c.with}` : c.line; $('replaySkip').textContent = saving ? WORDS.replay.saving : say(LK.quick ? WORDS.replay.quick : WORDS.replay.skip);
  LK.first = first; LK.shown = true; LK.play = P; LK.real = world; LK.pilot = myPilot; setWorld(P.world); setMyPilot(-1); state.mode = 'replay'; state.outro = null;
  LK.t0 = performance.now(); LK.until = LK.t0 + (LK.plan.seconds + 1) * 1000; LK.rig = makeRig(); LK.pad = true; beams.length = 0;
  showOnly(null); for (const id of ['hud', 'frozenbanner', 'wavebanner', 'callout', 'target', 'cross', 'strikecue']) $(id).hidden = true; $('hitlabel').className = ''; $('replay').hidden = false; focusGame();
  dlog('replay', { first, saving, seconds: +LK.plan.seconds.toFixed(2), weapon: LK.plan.kill.weapon, final: LK.plan.final });
  return true;
}
// the replay's world goes and the battle's own comes back, whatever screen follows. A clip being made of it is finished when it played to its end, dropped when it was cut short
export function lkStop(whole = false) {
  if (!LK.play) return;
  setWorld(LK.real); setMyPilot(LK.pilot); LK.play = null; LK.real = null; LK.behind = false; $('replay').hidden = true; reelLensOff(); beams.length = 0;
  if (CLIP.rec) { CLIP.drop = !whole; try { CLIP.rec.stop(); } catch (e) { clipRelease(CLIP.rec.stream); clipOver(null); } }
}
export function lkDone(whole = false) {
  if (!LK.play) return false; const first = LK.first; lkStop(whole); if (LK.quick) return lkBack();
  if (first) showEnd(); else { state.mode = 'end'; showOnly('end'); }
  lkBehindSoon(); return true;
}
/* Behind the end screen the last freeze goes on, again and again, silent, framed in what the panel leaves of the picture: the end screen is over the battle that was, not over a wall.
   It is the same replay, with the end screen kept as it is: no caption, no skip, and leaving the screen ends it (frame) */
function lkBehindSoon(ms = 900) { clearTimeout(LK.again); LK.again = setTimeout(lkBehind, ms); }
// again from the start, with no frame between in which the camera would go back to the battle's own view
function lkLoop() { const P = replayStart(LK.rec, LK.plan, LK.real.soldiers); if (!P) { lkStop(); return; } LK.play = P; setWorld(P.world); LK.t0 = performance.now(); LK.until = LK.t0 + (LK.plan.seconds + 1) * 1000; LK.rig = makeRig(); beams.length = 0; }
function lkBehind() {
  if (state.mode !== 'end' || LK.play || !LK.plan || !lkAuto() || CLIP.rec) return;
  const P = replayStart(LK.rec, LK.plan, world.soldiers); if (!P) return;
  LK.play = P; LK.real = world; LK.pilot = myPilot; setWorld(P.world); setMyPilot(-1); LK.behind = true; LK.t0 = performance.now(); LK.until = LK.t0 + (LK.plan.seconds + 1) * 1000; LK.rig = makeRig(); beams.length = 0;
}
/* The quick replay, held: Space, a click or a tap stops it where it is (LK.held). Then the bar under it (studio.js) steps it either way, the mouse goes round the two of them, and in the test room
   a note goes out with the picture as it stands (LK.send, set by tryroom.js). Once held it waits at its end too: only N, Esc or its button go back to the fight */
let STUDIO = null; const HOLD_CAM = { yaw: 0, pitch: 0, dist: 4, at: V3(), drag: null };
const heldPair = () => { const k = LK.plan.kill, a = world.soldiers[k.id], b = k.by >= 0 ? world.soldiers[k.by] : null, p = s => s.rpos || s.pos; return b && p(a).distanceTo(p(b)) < 12 ? V3().addVectors(p(a), p(b)).multiplyScalar(0.5) : p(a).clone(); };
function lkHold(on = !LK.held) {
  if (!LK.play || !LK.quick || on === !!LK.held) return;
  if (on && !LK.studio) { LK.studio = true; $('replay').hidden = true; if (document.pointerLockElement) document.exitPointerLock();
    HOLD_CAM.at.copy(heldPair()); const v = V3().subVectors(camera.position, HOLD_CAM.at), k = LK.plan.kill, a = world.soldiers[k.id].pos, b = k.by >= 0 ? world.soldiers[k.by].pos : a, gap = a.distanceTo(b); HOLD_CAM.dist = 2.4; HOLD_CAM.yaw = Math.atan2(v.x, v.z); HOLD_CAM.pitch = 0.12;
    if (gap > 0.5 && gap < 12) { const y = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2; HOLD_CAM.yaw = Math.cos(HOLD_CAM.yaw - y) < 0 ? y + Math.PI : y; HOLD_CAM.dist = 2.4 + gap * 0.75; } // (from the side, both of them in it)
    STUDIO = STUDIO || makeStudio({ el: $('studio'), W: WORDS.replay.studio, hold: () => lkHold(), step: n => lkSeek(Math.round(LK.play.t) + n), seek: t => lkSeek(t), close: () => lkDone(), send: words => LK.send(words, { tick: Math.round(LK.play.t), hit: LK.plan.hit, by: LK.plan.kill.by, id: LK.plan.kill.id, eye: camera.position.toArray(), look: camera.quaternion.toArray() }) }); STUDIO.show(true, !!LK.send); }
  if (!on && LK.play.t >= LK.plan.to) replaySeek(LK.play, LK.plan.from); // (played again from the start)
  LK.held = on; if (on) LK.play.rate = 0;
}
function lkSeek(t) { if (!LK.play || !LK.studio) return; lkHold(true); replaySeek(LK.play, t); LK.play.rate = 0; beams.length = 0; }
function lkHeldKey(e) { // true: the bar's
  if (STUDIO.typing) { if (e.code === 'Escape') { e.preventDefault(); focusGame(); } e.stopPropagation(); return; }
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.code]; e.stopPropagation(); if (step) { e.preventDefault(); lkSeek(Math.round(LK.play.t) + step * (e.shiftKey ? 10 : 1)); return; }
  if (e.code === 'Space' && !e.repeat) { e.preventDefault(); lkHold(); } else if ((e.code === 'Escape' || actionsOn(e.code).includes('replay')) && !e.repeat) { e.preventDefault(); lkDone(); }
}
export function lkFrame(gap) {
  if (LK.studio) STUDIO.draw(LK.play, LK.held); if (LK.held) { setArcAlpha(world.age || 0); return; }
  const on = replayStep(LK.play, Math.min(gap, 0.25), LK.quick ? QUICK : LASTKILL); handleEvents(); setArcAlpha(world.age || 0);
  if (LK.behind) { if (state.mode !== 'end') lkStop(); else if (!on || performance.now() > LK.until) lkLoop(); return; }
  // (a pad: any button, pressed after the replay began)
  let down = false; try { for (const g of navigator.getGamepads ? navigator.getGamepads() : []) if (g && g.buttons.some(b => b.pressed)) down = true; } catch (e) { }
  const press = down && !LK.pad; LK.pad = down;
  // the clock's limit is for a replay that is watched: one being filmed plays every tick to its end however slow the frames are (a
  // slow machine lost its clip without a word), and it cannot hang, since every frame advances it
  if (LK.studio) { if (!on) lkSeek(LK.plan.to); return; }
  if (!on || (!CLIP.rec && performance.now() > LK.until)) lkDone(!on); else if (press && !CLIP.rec) lkDone();
}
// (a suit that is no part of the film and stands before the lens is not drawn: lastkill.js)
function lkAside() { const k = LK.play.plan.kill, a = k.id; setAside(world.soldiers, [k.id, k.by, LK.play.plan.star], camera.position, world.soldiers[a].rpos || world.soldiers[a].pos); }
export function lkCamera(dt) {
  if (LK.studio) { const c = HOLD_CAM, r = Math.cos(c.pitch) * c.dist; c.at.lerp(heldPair(), LK.held ? 1 : 1 - Math.exp(-12 * dt)); camera.position.set(c.at.x + Math.sin(c.yaw) * r, c.at.y + Math.sin(c.pitch) * c.dist, c.at.z + Math.cos(c.yaw) * r); camera.up.set(0, 1, 0); camera.lookAt(c.at); camera.fov = 55; camera.clearViewOffset(); lkAside(); return; }
  const P = LK.play, w = innerWidth, h = innerHeight, low = Math.min(90, h * 0.2), g = rigStep(LK.rig, world, replayShot(P.plan, P.t), P.plan.star, dt * P.rate, { w, h, touch: isTouch, safe: LK.behind ? endSafe(w, h) : { x: 0, y: 0, w, h: h - low } }), s = g.safe;
  camera.position.copy(g.eye); camera.quaternion.copy(g.quat); camera.fov = reelLens(g, h); lkAside();
  // (it looks down the middle of the picture above the caption, as the title's reel looks down the middle of what its menu leaves)
  camera.setViewOffset(w, h, w / 2 - (s.x + s.w / 2), h / 2 - (s.y + s.h / 2), w, h);
}
// a press anywhere ends it: a key (not one held since the battle), a click, a tap. The press goes no further, so it presses nothing on the end screen that follows
function lkSkip(e) {
  if (state.mode !== 'replay' || !LK.play) return;
  if (LK.studio) { if (e.type === 'keydown') { if (!/^F\d+$/.test(e.code)) lkHeldKey(e); } else if (!(e.target.closest && e.target.closest('[data-over]'))) { e.preventDefault(); e.stopPropagation(); } return; }
  if (LK.quick && (e.type === 'click' || e.code === 'Space') && !e.repeat && !(e.target.closest && e.target.closest('[data-over]'))) { e.preventDefault(); e.stopPropagation(); lkHold(true); return; }
  if (e.type === 'keydown' && (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(Shift|Control|Alt|Meta|F\d+)/.test(e.code))) return;
  if (e.target.closest && e.target.closest('[data-over]')) return; // (the test room's own buttons, over the game)
  if (LK.quick && e.type === 'keydown' && !actionsOn(e.code).includes('replay') && e.code !== 'Escape') { lkDone(); return; } // (back to the fight, and the key does what it does there)
  e.preventDefault(); e.stopPropagation(); if (performance.now() - LK.t0 > 350) lkDone();
}
// a press on the end screen, a key or the room's word: the battle's own world is back before anything reads it (Play again reads its settings, Back to the room its room)
export const lkFront = () => { if (LK.behind) lkStop(); };
// the end screen's own row: the replay again (or for the first time, when it was not shown), and the clip, where this browser can record one
export function lkButtons() {
  const has = !!LK.plan && !state.giantsGame; $('clipRow').hidden = !has; if (!has) return;
  const grav = gravOn(), share = !!(LK.clip && LK.clip.share), saving = !!CLIP.rec, label = (b, t) => { b.querySelector('.vh').textContent = t; b.title = t; };
  label($('replayBtn'), LK.shown ? WORDS.replay.again : grav ? WORDS.replay.grav.watch : WORDS.replay.watch);
  $('clipBtn').hidden = !CLIP.type; label($('clipBtn'), saving ? WORDS.replay.saving : share ? WORDS.replay.share : WORDS.replay.save); $('clipBtn').classList.toggle('busy', saving); $('clipBtn').classList.toggle('share', share);
  // the note is said only when there is news (saved, cut, failed): that nothing is uploaded is the button's own tooltip
  $('clipNote').hidden = !CLIP.type || !CLIP.note; $('clipNote').textContent = CLIP.note || '';
}
// where the panel leaves the picture: right of it on a wide screen, above nothing on a narrow one (the panel covers the width, and the replay shows through it)
function endSafe(w, h) { const p = $('end').querySelector('.plate').getBoundingClientRect(), x = Math.min(w * 0.6, p.right + 12); return w - x > w * 0.28 ? { x, y: 0, w: w - x, h } : { x: 0, y: 0, w, h }; }
/* The clip: the replay played once more and filmed as it goes. Each picture is copied from the game's canvas onto a small one (the screen's shape, 1280 on its long side at most) with the
   caption drawn on it, and that canvas is recorded by the browser's own MediaRecorder, with the game's sound when there is any. The file is made here and handed to the player: a download,
   or on a phone the share sheet, which wants a press of its own. Nothing is sent anywhere */
export function clipSave() {
  if (LK.clip) { clipHand(true); return; }
  if (!CLIP.type || CLIP.rec || !lkPlay(false, true)) return;
  let stream = null;
  try {
    const { w, h } = clipSize(canvas.width, canvas.height), cv = CLIP.cv || (CLIP.cv = document.createElement('canvas')); cv.width = w; cv.height = h; CLIP.cx = cv.getContext('2d');
    stream = cv.captureStream(30); const sound = Audio.tap(); if (sound) for (const t of sound.getAudioTracks()) stream.addTrack(t);
    const rec = new MediaRecorder(stream, { mimeType: sound ? CLIP.type : clipType(t => MediaRecorder.isTypeSupported(t), isTouch, false) || CLIP.type, videoBitsPerSecond: clipBits(w, h), audioBitsPerSecond: 96000 });
    CLIP.chunks = []; CLIP.drop = CLIP.cut = false; rec.ondataavailable = e => { if (e.data && e.data.size) CLIP.chunks.push(e.data); }; rec.onstop = () => clipOver(rec); rec.onerror = () => { CLIP.drop = true; };
    CLIP.words = lkWords(); CLIP.rec = rec; rec.start(250);
  } catch (e) { clipRelease(stream); CLIP.rec = null; CLIP.note = WORDS.replay.failed; lkDone(); }
}
// what a clip held while it recorded: the canvas's video track is stopped (each clip makes a new one), the sound's track is shared and only cut off from the game
function clipRelease(stream) { if (stream) for (const t of stream.getVideoTracks()) t.stop(); Audio.untap(); }
// one picture of the clip, just after the game's own was drawn: the canvas still holds it
export function clipFrame() {
  const x = CLIP.cx, cv = CLIP.cv, c = CLIP.words; if (!x || !LK.play) return;
  x.drawImage(canvas, 0, 0, cv.width, cv.height);
  let px = Math.max(13, Math.round(cv.height * 0.032)); const text = [c.tag, c.line, c.with].filter(Boolean).join('  ·  ').toUpperCase(), font = () => { x.font = `600 ${px}px "IBM Plex Mono", ui-monospace, monospace`; };
  font(); while (px > 9 && x.measureText(text).width > cv.width - 4 * px) { px--; font(); }
  const tw = x.measureText(text).width, bw = tw + 2 * px, bh = px * 2.1, bx = (cv.width - bw) / 2, by = cv.height - bh - px;
  x.fillStyle = 'rgba(6,10,13,.82)'; x.fillRect(bx, by, bw, bh); x.fillStyle = '#e6edf1'; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText(text, cv.width / 2, by + bh / 2 + 1);
}
function clipOver(rec) {
  clipRelease(rec && rec.stream);
  const type = rec ? rec.mimeType || CLIP.type : CLIP.type, chunks = CLIP.chunks, drop = CLIP.drop || !rec || !chunks.length; CLIP.rec = null; CLIP.chunks = []; CLIP.cx = null;
  if (drop) { CLIP.note = CLIP.cut ? WORDS.replay.cut : rec && !CLIP.drop ? WORDS.replay.failed : ''; if (state.mode === 'end') lkButtons(); return; }
  const blob = new Blob(chunks, { type: type.split(';')[0] }), name = clipName(type); let file = null, share = false;
  try { file = new File([blob], name, { type: blob.type }); share = isTouch && !!navigator.canShare && navigator.canShare({ files: [file] }); } catch (e) { }
  LK.clip = { blob, file, name, type, share, size: blob.size }; dlog('clip', { size: blob.size, type });
  clipHand(false);
}
// the file goes to the player: the share sheet on a phone (from a press only: the first time the button turns into Share), a download everywhere else
function clipHand(pressed) {
  const c = LK.clip; if (!c) return;
  if (c.share && pressed) { navigator.share({ files: [c.file], title: c.name }).catch(e => { if (!e || e.name !== 'AbortError') clipDown(c); }); }
  else if (!c.share) clipDown(c);
  if (state.mode === 'end') lkButtons();
}
function clipDown(c) {
  const a = document.createElement('a'), url = URL.createObjectURL(c.blob); a.href = url; a.download = c.name; a.hidden = true; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  CLIP.note = WORDS.replay.saved; if (state.mode === 'end') lkButtons();
}
// something that reads or writes the battle's own world while the replay's is on screen (the room's last word on the score)
export function lkReal(fn) { if (!LK.play) return fn(); const w = world, p = myPilot; setWorld(LK.real); setMyPilot(LK.pilot); try { return fn(); } finally { setWorld(w); setMyPilot(p); } }

// what listens on the page, hooked up by main.js where these lines stood: who hears a key or a press first is the order they are added in
export function wireReplay() {
  canvas.addEventListener('pointerdown', e => { if (LK.studio) { HOLD_CAM.drag = [e.clientX, e.clientY]; focusGame(); } });
  window.addEventListener('pointermove', e => { const d = HOLD_CAM.drag; if (!d) return; HOLD_CAM.yaw -= (e.clientX - d[0]) * 0.006; HOLD_CAM.pitch = clamp(HOLD_CAM.pitch + (e.clientY - d[1]) * 0.006, -1.5, 1.5); d[0] = e.clientX; d[1] = e.clientY; });
  window.addEventListener('pointerup', () => { HOLD_CAM.drag = null; }); window.addEventListener('pointercancel', () => { HOLD_CAM.drag = null; });
  window.addEventListener('wheel', e => { if (LK.studio && LK.play) HOLD_CAM.dist = clamp(HOLD_CAM.dist * Math.pow(1.12, Math.sign(e.deltaY)), 0.6, 30); }, { passive: true });
  window.addEventListener('keydown', lkSkip, true); window.addEventListener('click', lkSkip, true);
  $('end').addEventListener('click', lkFront, true); window.addEventListener('keydown', e => { if (state.mode === 'end' && !e.repeat) lkFront(); }, true);
  $('replayBtn').addEventListener('click', () => { Audio.click(); lkPlay(false); });
  $('clipBtn').addEventListener('click', () => { Audio.click(); clipSave(); });
}
