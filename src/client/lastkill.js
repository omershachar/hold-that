// The last freeze of a battle, shown again when the battle ends: a short rolling record kept while it runs, and the replay made from it.
// The record is the wire's own snapshot (src/net/protocol.js), 20 a second, in a ring of fixed size, with the events that happened between them. A room online sends those snapshots
// already, so a player there and a watcher keep the ones they receive; a battle of your own encodes one every third tick. Either way the replay is the same thing: a mirror world built
// from the battle's config, the kept snapshots copied into it in turn and carried between them as a mirror online is (advanceMirror), the kept events let out at their ticks. So what
// the renderer needs is whatever a mirror has, by the one list the wire keeps, and nothing here copies the rules.
// No DOM and no renderer in this file: node --test runs it (test/lastkill.test.mjs). main.js swaps the replay's world in for the pictures, and reel.js's rig places the camera.
import { createWorld, STEP } from '../sim/index.js';
import { worldOptions } from '../net/config.js';
import { encodeSnapshot, encodeOrders, applySnapshot, advanceMirror, SNAP_EVERY } from '../net/protocol.js';

// keep: seconds of battle the ring holds. before, after: seconds of it shown before the hit and after it. least: seconds before the hit under which there is nothing to show.
// slow: the stretch round the hit that is slowed, seconds before and after it; rate: how slow. hold: seconds the last picture stays, its sparks still flying, when the record ends
// on the hit itself (a freeze that ended the battle online: the room stops there). far: metres from which a shot is cut to from beside its victim, `ahead` seconds before the hit.
// final: a freeze within this many seconds of the end is the one that ended it. events: how many events the ring holds. most: seconds a replay may take, whatever the frame rate
export const LASTKILL = { hz: 60, keep: 8, before: 3, after: 1, least: 0.5, slow: [0.4, 0.15], rate: 0.3, hold: 0.8, far: 12, ahead: 0.35, final: 0.6, events: 1024, most: 9 };
// what is not kept: words for one player's feed, and the answers to a pilot's own commands. Nothing of them is drawn
const SKIP = new Set(['log', 'sbx', 'end', 'order', 'deny', 'seat', 'takeover', 'arms', 'armsNext', 'hold', 'thaw', 'wave', 'armed']);

/* The record: { snaps, ev, evT } are the rings; kill the last suit put out, { tick, id, by, full, weapon, range }; config what the replay's world is built from.
   kept: what of the last freeze's own seconds the rings have let go, { snaps, ev: [{ t, e }] }, oldest first. A battle can go on long after its last freeze (a flag brought home,
   a gate taken, the clock run out, a quiet spell), and the owner, 2026-12-15: the last freeze is shown anyway. So a snapshot or an event of the freeze's window is not written over
   when the ring comes round to it: it is moved out of the ring into kept, whole (a snapshot takes its block of numbers with it, and the ring makes itself a new one, from spare when
   it can), so nothing is copied, and nothing at all is done until the freeze is about five seconds old with no other since; at 40 a side, where freezes come several a second, never */
export function makeRecord(K = LASTKILL) {
  const n = Math.ceil(K.keep * K.hz / SNAP_EVERY) + 2;
  return { K, on: false, config: null, snaps: new Array(n).fill(null), head: 0, count: 0, last: -1, ev: new Array(K.events).fill(null), evT: new Int32Array(K.events), evHead: 0, evCount: 0, kill: null, struck: new Map(), end: -1, over: false, kept: { snaps: [], ev: [] }, spare: [] };
}
// the ticks of the last freeze's window: from the snapshot a replay opens on (one before `before`, and one more for a room's uneven ones) to `after` past the hit
const inWindow = (R, t) => !!R.kill && t >= R.kill.tick - R.K.before * R.K.hz - 2 * SNAP_EVERY && t <= R.kill.tick + R.K.after * R.K.hz;
// a new last freeze: what was kept for the one before is let go, its blocks of numbers kept for the ring to use again
function keptClear(R) { for (const s of R.kept.snaps) if (s.s instanceof Float64Array && R.spare.length < 8) R.spare.push(s.s); R.kept.snaps.length = 0; R.kept.ev.length = 0; }
// a battle starts: the ring is emptied, and kept only if the battle can be shown again. A sandbox is the owner's own bench and is left alone; a room with giants in it cannot be
// redrawn from snapshots, which have no giants in them; the training has no last freeze worth the name
// (staged: a moment of the test room is played as a battle is, so it carries what a battle carries, this record's cost too)
export function recordBegin(R, world, config, staged = false) {
  R.snaps.fill(null); R.ev.fill(null); R.head = R.count = R.evHead = R.evCount = 0; R.last = -1; R.kill = null; R.struck.clear(); R.end = -1; R.over = false; R.config = config; keptClear(R);
  R.on = !!world && !!config && (!world.sandbox || staged) && !world.training && !(world.giants && world.giants.length);
}
// the config a battle of your own is rebuilt from: what a room online sends in `start`, and the one thing a room cannot be asked for, a field with its giants left out
export const ownConfig = w => ({ battle: w.battle, diff: w.diffIdx, seed: w.seed, team: w.team, map: w.map, arms: w.arms, lines: w.lines, swing: w.swing, ...(w.crouch ? { crouch: true } : {}), ...(w.freeHands ? { freeHands: true, roll: true } : {}), ...(w.handgun ? { handgun: true } : {}), ...(w.reelRope ? { reelRope: true } : {}), ...(w.wallMoves ? { wallMoves: true } : {}), ...(w.moves ? { moves: w.moves } : {}), ...(w.cfgGiants === false ? { giants: false } : {}) });
// one snapshot into the ring (a room's, as it arrives; never one twice, nor one from before the last). Its soldiers, most of what it weighs, are copied into the slot's own block of
// numbers, made once and written over each time round: what the ring holds does not grow, and a snapshot's own array is let go at once
export function recordSnap(R, snap) {
  if (!R.on || R.over || !snap || !(snap.tick > R.last)) return;
  let old = R.snaps[R.head]; if (old && inWindow(R, old.tick)) { R.kept.snaps.push(old); old = null; }
  const sp = !old && R.spare.length && R.spare[R.spare.length - 1].length === snap.s.length ? R.spare.pop() : null;
  const buf = sp || (old && old.s instanceof Float64Array && old.s.length === snap.s.length ? old.s : new Float64Array(snap.s.length)); buf.set(snap.s); snap.s = buf;
  R.snaps[R.head] = snap; R.head = (R.head + 1) % R.snaps.length; if (R.count < R.snaps.length) R.count++; R.last = snap.tick;
}
// a battle of your own, after each tick: a snapshot every SNAP_EVERY ticks, as a room would send it
export function recordTick(R, world) { if (R.on && (R.last < 0 || world.tick - R.last >= SNAP_EVERY)) recordSnap(R, { ...encodeSnapshot(world), orders: encodeOrders(world) }); }
// what did it: the event in the same batch that names the suit. A shot a blade sent back is the blade's owner's
export const weaponOf = (events, id) => {
  for (const e of events) {
    if (e.type === 'shot' && e.hit === id) return e.back ? 'back' : e.weapon || 'gun';
    if (e.type === 'cut' && e.id === id) return 'blade';
    if (e.type === 'bladehit' && e.id === id) return 'thrown';
    if (e.type === 'burst' && Array.isArray(e.hit) && e.hit.includes(id)) return 'grenade';
  }
  return null;
};
// a batch of events, as the page drains them (a room's come with its snapshots, and are drained the same way): kept by the tick they were drained at, and the last Out among them noted
export function recordEvents(R, events, world) {
  if (!R.on || R.over || !events.length) return;
  for (const e of events) {
    if (SKIP.has(e.type)) continue;
    if (R.evCount === R.ev.length && inWindow(R, R.evT[R.evHead])) R.kept.ev.push({ t: R.evT[R.evHead], e: R.ev[R.evHead] });
    R.ev[R.evHead] = e; R.evT[R.evHead] = world.tick; R.evHead = (R.evHead + 1) % R.ev.length; if (R.evCount < R.ev.length) R.evCount++;
    if (e.type === 'freeze' && e.by >= 0 && e.by !== e.id && world.soldiers[e.id] && world.soldiers[e.by]) { const h = { tick: world.tick, id: e.id, by: e.by, full: !!e.full, weapon: weaponOf(events, e.id), range: world.soldiers[e.by].pos.distanceTo(world.soldiers[e.id].pos) }; R.struck.set(e.by, h); R.struck.set('on' + e.id, h); } // (each soldier's last strike, and the last one on him: quickPlan)
    if (e.type !== 'out' || R.end >= 0) continue;
    const s = world.soldiers[e.id], by = e.by >= 0 && e.by !== e.id ? world.soldiers[e.by] : null; if (!s) continue;
    keptClear(R); R.kill = { tick: world.tick, id: e.id, by: by ? by.id : -1, full: !!e.full, weapon: weaponOf(events, e.id), range: by ? by.pos.distanceTo(s.pos) : 0 };
  }
}
// the battle is over at this tick: what is put out after it is the aftermath, not the last freeze. recordClose: nothing more is kept, and the ring stays as it is for the replay
export function recordEnd(R, world) { if (R.on && R.end < 0) R.end = world.tick; }
export function recordClose(R) { R.over = true; }
// time ran back to this tick: what came after it is let go
export function recordBack(R, tick) {
  const n = R.snaps.length, m = R.ev.length; while (R.count && R.snaps[(R.head - 1 + n) % n].tick > tick) { R.head = (R.head - 1 + n) % n; R.snaps[R.head] = null; R.count--; } R.last = R.count ? R.snaps[(R.head - 1 + n) % n].tick : -1;
  while (R.evCount && R.evT[(R.evHead - 1 + m) % m] > tick) { R.evHead = (R.evHead - 1 + m) % m; R.evCount--; } if (R.kill && R.kill.tick > tick) R.kill = null; for (const [k, h] of R.struck) if (h.tick > tick) R.struck.delete(k); keptClear(R);
}
// the kept snapshots, oldest first
export function recordSnaps(R) { const out = [], n = R.snaps.length; for (let i = 0; i < R.count; i++) out.push(R.snaps[(R.head - R.count + i + 2 * n) % n]); return out; }
// what a replay is made from: the last freeze's kept seconds, then the ring (with a gap between them when the battle went on: no replay reaches past the freeze's window)
const planSnaps = R => (R.kept.snaps.length ? R.kept.snaps.concat(recordSnaps(R)) : recordSnaps(R));
function recordEvs(R, from, to) { const out = R.kept.ev.filter(x => x.t > from && x.t <= to), n = R.ev.length; for (let i = 0; i < R.evCount; i++) { const k = (R.evHead - R.evCount + i + 2 * n) % n; if (R.evT[k] > from && R.evT[k] <= to) out.push({ t: R.evT[k], e: R.ev[k] }); } return out; }

/* What is shown, or null when there is nothing to show (nobody was put out in the whole battle, or the one who was is too near its start): { kill, final, from, hit, to (ticks), shots, seconds }.
   The film is the showreel's own shots (reel.js): from behind the shoulder of the one who did it, looking at the one it is done to, and for a shot from far a cut to beside the victim
   just before it lands; a blade's cut close beside the two; a suit nobody put out (a wall) alone in the picture */
export function replayPlan(R, K = LASTKILL) {
  const k = R.kill, snaps = R.count ? planSnaps(R) : []; if (!R.on || !k || snaps.length < 2) return null;
  const sec = x => Math.round(x * K.hz), first = snaps[0].tick, lastT = snaps[snaps.length - 1].tick, from = Math.max(first, k.tick - sec(K.before)), to = Math.min(lastT, k.tick + sec(K.after));
  if (k.tick - from < sec(K.least) || to < k.tick) return null;
  const end = R.end >= 0 ? R.end : lastT, kills = [{ t: k.tick, on: k.id, weapon: k.weapon || 'gun' }], shots = [];
  if (k.by < 0) shots.push({ t0: from, t1: to, kind: 'shoulder', on: k.id, look: null, kills: [] });
  else if (k.weapon === 'blade') shots.push({ t0: from, t1: to, kind: 'close', on: k.by, look: k.id, kills });
  else {
    const cut = k.tick - sec(K.ahead), far = k.range >= K.far && cut - from >= sec(K.least);
    shots.push({ t0: from, t1: far ? cut : to, kind: 'shoulder', on: k.by, look: k.id, kills: far ? [] : kills });
    if (far) shots.push({ t0: cut, t1: to, kind: 'impact', on: k.id, look: k.by, kills });
  }
  const plan = { kill: k, final: end - k.tick <= sec(K.final), from, hit: k.tick, to, shots, star: k.by >= 0 ? k.by : k.id, seconds: 0 };
  plan.seconds = replaySeconds(plan, K); return plan;
}
// the quick replay, asked for in the middle of a battle: your own last strike or the last one on you, whichever is later; with neither in the ring, the last freeze of the battle. Shorter than the one at the end
export const QUICK = { ...LASTKILL, before: 1.8, after: 0.9 };
export function quickPlan(R, me, K = QUICK) {
  if (!R.on || !R.count) return null; const from = recordSnaps(R)[0].tick + K.least * K.hz, own = [R.struck.get(me), R.struck.get('on' + me)].filter(h => h && h.tick >= from).sort((a, b) => b.tick - a.tick)[0], kill = own || R.kill;
  const plan = kill && replayPlan({ ...R, kill }, K); if (plan) plan.final = false; return plan;
}
// how fast the replay runs at a tick: slowed round the hit (plan.even: never slowed, a battle in a room with other people keeps one pace)
export const replayRate = (plan, tick, K = LASTKILL) => !plan.even && tick >= plan.hit - K.slow[0] * K.hz && tick < plan.hit + K.slow[1] * K.hz ? K.rate : 1;
// how long it takes to show, in seconds: the ticks at their rates, and the hold when the record ends on the hit
export function replaySeconds(plan, K = LASTKILL) {
  const a = Math.max(plan.from, plan.hit - K.slow[0] * K.hz), b = Math.min(plan.to, plan.hit + K.slow[1] * K.hz), slow = Math.max(0, b - a);
  return (plan.to - plan.from - slow + slow / (plan.even ? 1 : K.rate)) / K.hz + replayHold(plan, K);
}
export const replayHold = (plan, K = LASTKILL) => (plan.to - plan.hit < K.after * K.hz / 2 ? K.hold : 0);
// the shot the camera is on at a tick, as reel.js's rig takes it
export function replayShot(plan, tick) {
  let s = plan.shots[0]; for (const x of plan.shots) if (x.t0 <= tick) s = x;
  return { kind: s.kind, on: s.on, look: s.look, t0: s.t0, t1: s.t1, n: s.kills.length, then: null, path: null, burst: null };
}

// who stands between the camera and the film: a suit that is no part of the shot, close in front of the lens, is left out of the picture (`aside`, which only the drawing reads). cam, at: where the camera is and what it looks at
export const ASIDE = { near: 5, wide: 1.3 };
export function setAside(soldiers, keep, cam, at, K = ASIDE) {
  const dx = at.x - cam.x, dy = at.y - cam.y, dz = at.z - cam.z, d = Math.hypot(dx, dy, dz) || 1; let n = 0;
  for (const s of soldiers) { if (keep.includes(s.id)) { s.aside = false; continue; } const p = s.rpos || s.pos, x = p.x - cam.x, y = p.y - cam.y, z = p.z - cam.z, along = (x * dx + y * dy + z * dz) / d;
    s.aside = along > -1 && along < Math.min(K.near, d) && Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along)) < K.wide; if (s.aside) n++; }
  return n;
}

/* The replay: a mirror world of its own and where it is in the plan. replayStart gives null when the config does not build the battle's own soldiers (then nothing is shown).
   replayStep moves it on by `dt` real seconds and leaves the world ready to draw, the events of the ticks passed in world.events for the page to play; true while it runs.
   t: the tick it is at; rate: how fast it ran this step (the page slows its sparks by the same); held: seconds into the hold */
export function replayWorld(R, soldiers = null) {
  let w; try { w = createWorld({ ...worldOptions(R.config), pilots: 0, ...(R.config.giants === false ? { giants: false } : {}) }); } catch (e) { return null; }
  w.mirror = true; w.replay = true;
  if ((w.giants && w.giants.length) || (soldiers && (soldiers.length !== w.soldiers.length || soldiers.some((s, i) => s.army.short !== w.soldiers[i].army.short || s.toon !== w.soldiers[i].toon || s.idx !== w.soldiers[i].idx)))) return null;
  // the clothes are the page's, not the rules': the copy wears what the battle's own suits wear now, or the film shows the default colours (the owner, 2026-12-22)
  if (soldiers) soldiers.forEach((s, i) => { const o = w.soldiers[i]; o.suit = s.suit; o.army.color = s.army.color; });
  return w;
}
export function replayStart(R, plan, soldiers = null) {
  const w = replayWorld(R, soldiers); if (!w) return null;
  // (the last snapshot at or before the start is where it opens; one before that is copied in first, so a blade or a rope that was already out is there)
  const snaps = planSnaps(R); let i = 0; while (i < snaps.length - 1 && snaps[i + 1].tick <= plan.from) i++;
  const P = { world: w, plan, snaps, i, ev: recordEvs(R, snaps[i].tick, plan.to), e: 0, t: plan.from, rate: 1, held: 0, done: false };
  put(P, snaps[i]); P.i++; while (P.e < P.ev.length && P.ev[P.e].t <= plan.from) P.e++; advanceMirror(w, P.t * STEP, 1);
  return P;
}
function put(P, snap) { applySnapshot(P.world, snap.ev ? { ...snap, ev: null } : snap, snap.tick * STEP); }
export function replayStep(P, dt, K = LASTKILL) {
  if (P.done) return false; const plan = P.plan, w = P.world;
  if (P.t >= plan.to) { P.rate = plan.even ? 1 : K.rate; P.held += dt; if (P.held >= replayHold(plan, K)) P.done = true; advanceMirror(w, (plan.to + Math.min(P.held * P.rate * K.hz, 6)) * STEP, 1); return !P.done; }
  P.rate = replayRate(plan, P.t, K); P.t = Math.min(plan.to, P.t + dt * P.rate * K.hz);
  while (P.i < P.snaps.length && P.snaps[P.i].tick <= P.t) put(P, P.snaps[P.i++]);
  while (P.e < P.ev.length && P.ev[P.e].t <= P.t) w.events.push(P.ev[P.e++].e);
  advanceMirror(w, P.t * STEP, 1);
  if (P.t >= plan.to && replayHold(plan, K) <= 0) P.done = true;
  return !P.done;
}

// a replay stood at any tick of its plan, either way (a held one, looked at closely): the last snapshot at or before it, carried on to it. Nothing that happened on the way is played again
export function replaySeek(P, tick) {
  const t = Math.max(P.plan.from, Math.min(P.plan.to, tick)); let i = 0; while (i < P.snaps.length - 1 && P.snaps[i + 1].tick <= t) i++;
  put(P, P.snaps[i]); P.i = i + 1; P.t = t; P.held = 0; P.done = false; P.e = 0; while (P.e < P.ev.length && P.ev[P.e].t <= t) P.e++; P.world.events.length = 0; advanceMirror(P.world, t * STEP, 1);
}

/* ================= the clip: the replay as a video file ================= */
// the kind of file a browser can record, of those tried in order: WebM where it is offered (every desktop browser but Safari), MP4 where that is all there is; on a phone an MP4 of
// H.264 first, which every app there can be sent (a bare video/mp4 stays last: a browser with no H.264 fills it with VP9, which few phones play). null: the browser records
// nothing, and the button is not shown
export const CLIP_TYPES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8,opus', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E', 'video/mp4'];
export function clipType(supported, phone = false, sound = true) {
  if (typeof supported !== 'function') return null;
  const list = (phone ? [...CLIP_TYPES.filter(t => /avc1/.test(t)), ...CLIP_TYPES.filter(t => !/avc1/.test(t))] : CLIP_TYPES).filter(t => sound || !/opus|mp4a/.test(t));
  for (const t of list) { try { if (supported(t)) return t; } catch (e) { } }
  return null;
}
export const clipExt = type => (/^video\/mp4/.test(type || '') ? 'mp4' : 'webm');
// hold-that-final-freeze-2026-12-07.webm: the day is the player's own
export const clipName = (type, d = new Date()) => `hold-that-final-freeze-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.${clipExt(type)}`;
// the picture's size: the screen's own shape, no more than `most` on its long side, both even (an encoder's need)
export function clipSize(w, h, most = 1280) { const k = Math.min(1, most / Math.max(w, h, 1)), ev = v => Math.max(2, Math.round(v * k / 2) * 2); return { w: ev(w), h: ev(h) }; }
// bits a second for that picture at 30 a second: about 0.11 bits a pixel a frame, between 1.5 and 6 Mbit
export const clipBits = (w, h) => Math.round(Math.min(6e6, Math.max(1.5e6, w * h * 30 * 0.11)));
