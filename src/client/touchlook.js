// The phone's battle screen, three ways (SET.touchLook): 'classic' (every button, as it was), 'a' (two thumbs: a stick, one button that is what matters now, and a pill
// that fans out the rest) and 'b' (gestures: nothing fixed to press; a tap fires, a hold charges a push, a double tap ropes, a swipe up the weapon strip changes weapon).
// What each one decides lives here with no DOM, so node --test can run it (test/touchlook.test.mjs); main.js reads the suit and the screen and draws the answers.
export const LOOKS = Object.freeze(['classic', 'a', 'b']);
export const isLook = v => LOOKS.includes(v);
// the look for this visit: ?touch=a or ?touch=b in the address wins for the visit only (it is never saved), else the setting, else classic
export const lookFor = (search, set) => { let q = null; try { q = new URLSearchParams(search || '').get('touch'); } catch (e) { } return isLook(q) ? q : set && isLook(set.touchLook) ? set.touchLook : 'classic'; };

/* The one button of look a: what matters now, in this order.
   out of your body: take over a squadmate (the press Fire made before); an enemy under the crosshair with something in hand to hit him with: fire; touching a surface the hands have
   not closed on: grab (held: hold on); holding one you may leave: push (held: coiled, the strong push); a body or a loose weapon a hand would close on: grab; an action within reach (a machine
   gun, your crate): use; else fire, which is never wrong. With frozen legs a push is the hands letting go, so a surface offers only that.
   st: { active, canTakeover, contact, grip (held, or landing), kneesUp, legs (frozen), canLetGo, reach, target, armed (a hand that can fire or cut), use } -> 'take' | 'push' | 'grab' | 'use' | 'fire' | 'none' */
export function contextAct(st) {
  if (!st) return 'none';
  if (!st.active) return st.canTakeover ? 'take' : 'none';
  if (st.target && st.armed) return 'fire';
  if (st.contact && !st.grip && !st.legs) return 'grab';
  if (st.contact && (st.legs ? st.canLetGo : !st.kneesUp)) return 'push';
  if (st.reach) return 'grab';
  if (st.use) return 'use';
  return 'fire';
}
// what the one button shows for each act: the word under the icon (WORDS.touchLook.act), and whether holding it does more than a tap
export const ACT_HOLDS = Object.freeze({ take: false, push: true, grab: true, use: false, fire: true, none: false });

/* The gestures of look b, from one finger's own numbers. ms: how long it was down; dist: how far it travelled (px); gap: ms since the last tap ended (Infinity if none); apart: px
   from that tap. A finger that travels is a look, and never anything else; one that stays down is a hold; a short one is a tap, and a tap close after a tap is a double */
export const GESTURE = Object.freeze({ tap: 220, hold: 260, still: 12, double: 320, near: 60, swipe: 28 });
export function fingerKind({ ms, dist }) { return dist > GESTURE.still ? 'look' : ms >= GESTURE.hold ? 'hold' : ms <= GESTURE.tap ? 'tap' : 'none'; }
export const isDouble = (gap, apart) => gap <= GESTURE.double && apart <= GESTURE.near;
// a swipe on the weapon strip: up is the next weapon, down the one before; too short or too sideways is nothing (0)
export function swipeDir(dx, dy) { if (Math.abs(dy) < GESTURE.swipe || Math.abs(dy) < Math.abs(dx) * 1.2) return 0; return dy < 0 ? 1 : -1; }

/* The faint line of look b: each gesture is taught the first two times it could be used, and never after; a gesture the player has made is learned and never taught again.
   seen: { [gesture]: times taught } (saved by main.js). possible: { [gesture]: true while it could be used now }. Returns the gesture to teach now, or null, and counts it.
   A lesson stays on the line for TEACH.show seconds; another may follow after TEACH.gap */
export const TEACH = Object.freeze({ times: 2, show: 3.5, gap: 1.2, order: ['fire', 'push', 'rope', 'swap', 'more'] });
export const makeTeach = (seen = {}) => ({ seen: { ...seen }, was: {}, wait: {}, now: null, until: -1e9, next: -1e9 });
export function teachTick(T, possible, t) {
  // a gesture that has just become possible waits its turn on the line, for as long as it stays possible
  for (const g of TEACH.order) { const on = !!possible[g]; if (on && !T.was[g] && (T.seen[g] || 0) < TEACH.times) T.wait[g] = true; if (!on) delete T.wait[g]; T.was[g] = on; }
  if (T.now) { if (t < T.until && possible[T.now]) return T.now; T.now = null; T.next = t + TEACH.gap; }
  if (t >= T.next) for (const g of TEACH.order) if (T.wait[g] && (T.seen[g] || 0) < TEACH.times) { delete T.wait[g]; T.seen[g] = (T.seen[g] || 0) + 1; T.now = g; T.until = t + TEACH.show; break; }
  return T.now;
}
// the player made the gesture: it is learned, and its line goes at once
export function learned(T, g, t) { T.seen[g] = TEACH.times; delete T.wait[g]; if (T.now === g) { T.now = null; T.next = t + TEACH.gap; } }

/* ---------- the thumbs' feel, for Two thumbs and Gestures (classic keeps its own straight line). Researched 2026-12-18: see the pull request that brought it ----------
   Sizes. The primary button and the stick are sized for a thumb from the short side of the screen, so a small phone and a big one feel the same: a thumb pad is about 10 mm, and the
   main action wants far more than Apple's 44 pt floor. ring: the stick's range ring, knob: its knob, travel: px from the centre to full speed, dead: the part of travel that does nothing,
   btn: the one button (Two thumbs). The tests read the numbers for real screens */
const clampN = (v, a, b) => Math.min(b, Math.max(a, v));
export function thumbSizes(w, h) {
  const m = Math.min(w || 390, h || 844), ring = Math.round(clampN(m * 0.36, 120, 172)), btn = Math.round(clampN(m * 0.27, 88, 120));
  return { ring, knob: Math.round(ring * 0.4), travel: Math.round(ring * 0.4), dead: 0.1, btn, more: 44 };
}
/* The floating stick: it is drawn where the left thumb lands. dx, dy: the thumb from the stick's centre (px). Returns the stick's direction (length 0..1, nothing inside the dead zone and
   no jump at its edge) and the centre moved: a thumb that goes past full speed drags the stick with it, so it never has to come back to find it again */
export function floatStick(dx, dy, travel, dead = 0.1) {
  const d = Math.hypot(dx, dy), over = Math.max(0, d - travel), sx = d ? dx / d : 0, sy = d ? dy / d : 0, m = Math.min(d, travel) / travel;
  const k = m < dead ? 0 : (m - dead) / (1 - dead);
  return { x: sx * k, y: sy * k, ox: sx * over, oy: sy * over, kx: sx * Math.min(d, travel), ky: sy * Math.min(d, travel) };
}
/* Looking with a thumb. The turn a finger's move makes grows with its speed: slow near the centre of a drag, for the last few pixels onto a head, faster on a quick swipe, to turn
   round. The speed is the finger's own (event times, not frames), smoothed over a few tens of ms so the gain never jumps from one event to the next; up and down is a little slower than
   across, as on every pad. base: counts a px at the middle of the curve (classic's straight 2.2); slow and fast: the gain at rest and on a flick; v0, v1: px/ms where it starts and ends
   rising; pitch: up and down against across; tau: ms of smoothing of the speed; sticky: the gain while an enemy sits near the crosshair, a light brake, never a pull */
export const LOOK = Object.freeze({ base: 2.2, slow: 0.55, fast: 1.9, v0: 0.08, v1: 1.2, pitch: 0.8, tau: 40, sticky: 0.7 });
export function lookGain(v) { const u = clampN((v - LOOK.v0) / (LOOK.v1 - LOOK.v0), 0, 1); return LOOK.slow + (LOOK.fast - LOOK.slow) * u * u * (3 - 2 * u); }
/* One finger that looks, whatever it landed on (the open screen, or the one button, so a thumb that fires can aim by dragging). Another finger landing does not take it over, and
   when the one looking lifts, a finger still down takes over from where it is now: no jump either way. curve false is classic's straight line */
export const makeLookFinger = () => ({ id: null, x: 0, y: 0, t: 0, v: 0 });
export function lookTake(F, t, at) { if (!t) { F.id = null; return F; } F.id = t.identifier; F.x = t.clientX; F.y = t.clientY; F.t = at; F.v = 0; return F; }
export function lookMove(F, t, at, { curve = true, sticky = false } = {}) {
  if (F.id == null || t.identifier !== F.id) return null; const dx = t.clientX - F.x, dy = t.clientY - F.y; F.x = t.clientX; F.y = t.clientY;
  if (!curve) { F.t = at; return [dx * LOOK.base, dy * LOOK.base]; }
  const dt = Math.max(1, at - F.t); F.t = at; F.v += (Math.hypot(dx, dy) / dt - F.v) * (1 - Math.exp(-dt / LOOK.tau));
  const g = LOOK.base * lookGain(F.v) * (sticky ? LOOK.sticky : 1); return [dx * g, dy * g * LOOK.pitch];
}
// a finger lifted: the look goes to one still on this element (rest: its touches still down), from where it is now, or to nobody
export function lookLift(F, id, rest, at) { if (F.id !== id) return F; const n = [...(rest || [])].find(t => t.identifier !== id); return lookTake(F, n || null, at); }
// the buttons a drag that starts on them also aims with: the one button of Two thumbs, and classic's Fire, Blade and ropes as before
export const AIM_FROM = Object.freeze(['tCtx', 'tFire', 'tBlade', 'tLineL', 'tLineR']);
