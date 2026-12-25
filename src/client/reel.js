// The title's showreel, directed: a few short clips of recorded battles (src/sim/showreel-data.js), one after another, and for each tick of a clip the shot the camera behind the menu is on.
// A battle replays bit for bit from its config and seed, so a clip is { config, seed, star, from, to, moments } and its whole film is planned from its moments before a frame is drawn: the same tick
// always gives the same shot. No renderer and no page in here (three is used for its vectors only, as the rules use it), so node --test can run it: the director that cuts, the rig that places
// the camera (rigStep), and the sums that say where a suit lands on the screen (reelProject). main.js only copies the rig's camera onto the real one and swaps the worlds.
//   shoulder  behind and a little above the star, the star a quarter to a third of the picture's height, looking along the rifle: the beam and the enemy it reaches are in the picture.
//             It holds through a run of kills, and its view turns from enemy to enemy with the rifle
//   impact    beside the enemy a long rifle shot is about to reach, looking back up the beam at the star: a second or so, and back to the shoulder
//   leap      ahead of and beside the star's flight from one perch to the next: the star flies toward the camera and past it, growing as it comes. Once a clip at most
//   close     beside the star and the enemy it cuts, a little ahead of the star: a blade's cut and nothing else
import * as THREE from 'three';
import { createWorld, step, drainEvents, bind, sweepEnv, rayEnv, nearestSurface, clamp, H, GATE_R, GRENADE } from '../sim/index.js';
export const REEL_SHOTS = ['shoulder', 'impact', 'leap', 'close'];
// hz: ticks a second. min, max: seconds a shot may last (an impact: `impact` seconds); most: what a leap or a close shot may be stretched to, to leave no piece under `min` beside it.
// leap: the most seconds of a leap; run: of a shoulder shot that holds a run of kills with no room for a cut. pace: seconds of film a cut, on average: an impact is cut to only where the clip has cuts to spare. lead: the least seconds a shot starts before a kill in it; after: the least it
// stays after one. hold: seconds the view stays on a suit just put out before it turns to the next (sooner, down to `least`, when the next kill is under `turn` seconds after that: the
// view needs the time to come round). long: metres from which a rifle's kill may be cut to from beside its victim, `ahead` ticks before the shot. blade: seconds before and after a
// blade's kill that are filmed close. flight: a launch that lands on a perch [0] to [1] seconds later and [2] metres or more away is a flight; a leap runs from `pre` seconds before the
// launch to `land` after the landing
export const CUT = { hz: 60, min: 3, max: 7, most: 9, leap: 6.5, run: 12, pace: 4, lead: 1.2, after: 0.6, hold: 0.4, least: 0.15, turn: 1.5, long: 25, ahead: 3, impact: 1.2, blade: [1.2, 0.8], flight: [0.75, 7, 8], pre: 0.5, land: 0.4 };
// seconds of title the reel fills before the ordinary battle comes back
export const REEL_SECONDS = 180;
const endOf = (c, hz = CUT.hz) => c.to ?? c.ticks ?? c.seconds * hz;

/* clip: { star, from, to, moments: [{ t, kind, by, on }] } (from: 0 and to: the reel's `ticks` when they are not given: a whole recorded battle is a clip too). Returns the clip's film:
   [{ t0, t1, kind, on, look, kills }] in order with no gap, from `from` to `to`. on: the suit the camera is with; look: the suit it looks toward (null: where `on` is heading);
   kills: the star's strikes in the shot. The film is the shoulder shot, all the way, but for: a blade's kill (close), one flight (leap: the one the star fires in, else the longest), and
   as many long rifle kills seen from beside the victim (impact) as leave the clip a cut every K.pace seconds or fewer. A shoulder shot over K.max seconds is cut into equal ones,
   each from another side, never within K.lead seconds before a kill or K.after after one */
export function planReel(clip, K = CUT) {
  const sec = x => Math.round(x * K.hz), from = clip.from ?? 0, end = endOf(clip, K.hz), star = clip.star, MIN = sec(K.min), MAX = sec(K.max), MOST = sec(K.most);
  const ks = strikes(clip, from, end), inside = (a, b) => ks.filter(k => k.t >= a && k.t < b), lookAt = (a, b) => { const k = ks.find(k => k.t >= a && k.on != null) || ks.slice().reverse().find(k => k.on != null); return k ? k.on : null; };
  if (end - from < 2 * MIN) return [{ t0: from, t1: end, kind: 'shoulder', on: star, look: lookAt(from, end), kills: ks }];
  // the shots that are not the shoulder: [{ t0, t1, kind, path }], kept clear of each other and of the clip's ends by a whole shot or by nothing
  let sp = [];
  for (const k of ks) if (k.weapon === 'blade' && k.on != null) { const t0 = Math.max(from, k.t - sec(K.blade[0])), t1 = Math.min(end, k.t + sec(K.blade[1])), p = sp[sp.length - 1]; if (p && t0 - p.t1 < MIN) p.t1 = t1; else sp.push({ t0, t1, kind: 'close' }); }
  const fl = reelFlights(clip, K).map(x => ({ ...x, shots: inside(x.t, x.t1 + sec(K.land)).length, len: Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1], x.b[2] - x.a[2]) })).sort((a, b) => Math.min(1, b.shots) - Math.min(1, a.shots) || b.len - a.len);
  const fit = list => {
    // a shot under MIN is lengthened (backward first: what leads to it is worth more than what follows), and a piece under MIN left beside one is taken into it
    const out = list.map(x => ({ ...x })).sort((a, b) => a.t0 - b.t0);
    for (let i = 0; i < out.length; i++) { const x = out[i], lo = i ? out[i - 1].t1 : from, hi = i < out.length - 1 ? out[i + 1].t0 : end;
      // (a leap is lengthened forward only, where the star has landed near the camera, and has a whole shot before it: a clip opens on the shoulder, settled, and the star is not
      // watched waiting on its perch, far off)
      if (x.kind === 'leap') { if (x.t1 - x.t0 < MIN) x.t1 = Math.min(hi, x.t0 + MIN); if (x.t0 - lo < MIN) return null; } else { if (x.t1 - x.t0 < MIN) { x.t0 = Math.max(lo, x.t1 - MIN); x.t1 = Math.min(hi, x.t0 + MIN); } if (x.t0 - lo < MIN) x.t0 = lo; } if (hi - x.t1 < MIN) x.t1 = hi; if (x.t0 < lo || x.t1 > hi || x.t1 - x.t0 < MIN || x.t1 - x.t0 > (x.kind === 'leap' ? sec(K.leap) : MOST)) return null; }
    return out;
  };
  // no cut within K.lead before a strike or K.after after one, where the shots either side can give the room
  const quiet = (c, lo, hi) => { const bad = t => ks.some(k => t > k.t - sec(K.lead) && t <= k.t + sec(K.after)); if (!bad(c)) return c; for (let d = 6; d <= sec(2.5); d += 6) for (const t of [c - d, c + d]) if (t >= lo && t <= hi && !bad(t)) return t; return c; };
  const settle = list => { list.forEach((x, i) => { const lo = (i ? list[i - 1].t1 : from) + MIN, hi = (i < list.length - 1 ? list[i + 1].t0 : end) - MIN; if (x.t0 > from && (!i || list[i - 1].t1 < x.t0)) x.t0 = quiet(x.t0, Math.max(lo, x.t0 - sec(x.path ? 1 : 2.5)), Math.min(x.path ? x.path.t : x.t0, x.t1 - MIN)); if (x.t1 < end && (i === list.length - 1 || list[i + 1].t0 > x.t1)) x.t1 = quiet(x.t1, Math.max(x.t1, x.t0 + MIN), Math.min(hi, x.t0 + MOST)); }); return list; };
  // (a cut that still falls in the half second before a strike or after one: that shot is not made)
  const rough = x => [x.t0, x.t1].some(c => c > from && c < end && ks.some(k => c > k.t - sec(0.5) && c < k.t + sec(0.5)));
  sp = settle(fit(sp) || []);
  for (const x of fl) { const t0 = Math.max(from, x.t - sec(K.pre)), t1 = Math.min(end, x.t1 + sec(K.land)); if (sp.some(y => t0 < y.t1 && y.t0 < t1)) continue; const got = fit([...sp, { t0, t1, kind: 'leap', path: { t: x.t, t1: x.t1, a: x.a, b: x.b } }]); if (!got) continue; settle(got); if (got.some(y => y.kind === 'leap' && rough(y))) continue; sp = got; break; }
  // the shoulder's stretches between them, and the film for a given set of impact cuts
  const gaps = []; { let c = from; for (const x of sp) { if (x.t0 > c) gaps.push([c, x.t0]); c = x.t1; } if (c < end) gaps.push([c, end]); }
  const film = imps => {
    const out = sp.map(x => ({ t0: x.t0, t1: x.t1, kind: x.kind, on: star, look: lookAt(x.t0, x.t1), kills: inside(x.t0, x.t1), ...(x.path ? { path: x.path } : {}) }));
    // (cut into fewer where a cut would fall in the half second before a strike or after one: a longer shot is better than a kill lost in a cut)
    const piece = (a, b) => { let n = Math.ceil((b - a) / MAX), at; for (const low = Math.ceil((b - a) / sec(K.run)); n >= low; n--) { at = [a]; for (let i = 1; i < n; i++) at.push(quiet(Math.round(a + (b - a) * i / n), at[i - 1] + MIN, b - MIN * (n - i))); at.push(b); if (!at.slice(1, -1).some(c => ks.some(k => c > k.t - sec(0.5) && c < k.t + sec(0.5))) || n === low) break; } for (let i = 0; i < n; i++) out.push({ t0: at[i], t1: at[i + 1], kind: 'shoulder', on: star, look: lookAt(at[i], at[i + 1]), kills: inside(at[i], at[i + 1]) }); };
    for (const [a, b] of gaps) { let c = a; for (const k of imps) { if (k.t < a || k.t >= b) continue; const w0 = k.t - K.ahead, w1 = k.t + sec(K.impact); piece(c, w0); out.push({ t0: w0, t1: w1, kind: 'impact', on: k.on, look: star, kills: [k] }); c = w1; } piece(c, b); }
    return out.sort((x, y) => x.t0 - y.t0);
  };
  // the impacts: the longest shots first, each with a whole shoulder shot before it and after it and no other strike inside it, while the clip has cuts to spare
  const imps = [], most = Math.floor((end - from) / sec(K.pace));
  for (const k of ks.filter(k => k.weapon === 'm24' && k.range >= K.long && k.on != null).sort((a, b) => b.range - a.range)) {
    const g = gaps.find(g => k.t >= g[0] && k.t < g[1]), w0 = k.t - K.ahead, w1 = k.t + sec(K.impact); if (!g) continue;
    const lo = Math.max(g[0], ...imps.filter(x => x.t < k.t && x.t >= g[0]).map(x => x.t + sec(K.impact))), hi = Math.min(g[1], ...imps.filter(x => x.t > k.t && x.t < g[1]).map(x => x.t - K.ahead));
    if (w0 - lo < MIN || hi - w1 < MIN || ks.some(x => x !== k && x.t > w0 - sec(K.lead) && x.t < w1 + sec(K.lead))) continue;
    const tryIt = [...imps, k].sort((a, b) => a.t - b.t); if (film(tryIt).length <= most) { imps.length = 0; imps.push(...tryIt); }
  }
  return film(imps);
}
// the star's flights from perch to perch in a clip: [{ t, t1, a, b }], the ticks it launches and lands and where. A launch with no perch after it before the next launch is not one
export function reelFlights(clip, K = CUT) {
  const sec = x => Math.round(x * K.hz), from = clip.from ?? 0, end = endOf(clip, K.hz), ms = clip.moments.filter(m => m.by === clip.star && m.t >= from && m.t < end), flights = [];
  ms.forEach((m, i) => { if (m.kind !== 'launch' || !Array.isArray(m.at)) return; const p = ms.slice(i + 1).find(x => x.kind === 'perch' || x.kind === 'launch'); if (!p || p.kind !== 'perch' || !Array.isArray(p.at)) return;
    const len = Math.hypot(p.at[0] - m.at[0], p.at[1] - m.at[1], p.at[2] - m.at[2]); if (p.t - m.t >= sec(K.flight[0]) && p.t - m.t <= sec(K.flight[1]) && len >= K.flight[2]) flights.push({ t: m.t, t1: p.t, a: m.at, b: p.at }); });
  return flights;
}
/* What the star does to the other side in a clip, in order: [{ t, on, weapon }]. A kill, with what did it; a blade's cut that froze a suit and was not the kill itself; a grenade or a blade thrown
   that put nobody out within three seconds (on: null, there is nobody to look at: the shot follows the star). A shot is planned for each */
export function strikes(clip, from = clip.from ?? 0, end = endOf(clip)) {
  const mine = clip.moments.filter(m => m.by === clip.star && m.t >= from && m.t < end), kills = mine.filter(m => m.kind === 'kill').map(m => ({ t: m.t, on: m.on, weapon: m.weapon || 'gun', ...(m.range != null ? { range: m.range } : {}) })), out = kills.slice();
  for (const m of mine) {
    if (m.kind === 'cut' && m.on != null && !kills.some(k => k.on === m.on && Math.abs(k.t - m.t) <= 2)) out.push({ t: m.t, on: m.on, weapon: 'blade' });
    else if ((m.kind === 'grenade' || m.kind === 'throw') && !kills.some(k => (k.weapon === 'grenade' || k.weapon === 'throw') && k.t >= m.t && k.t - m.t <= 180)) out.push({ t: m.t, on: m.on ?? null, weapon: m.kind });
  }
  return out.sort((a, b) => a.t - b.t);
}

// the shot at a tick: { kind, on, look, t0, t1 }. In a shot of several kills the view turns to the next enemy `hold` seconds after the last one froze; an impact is with the victim and looks at the star.
// A tick before the first shot or past the last gets the nearest: a clip held a little longer stays on its last shot
export function shotAt(plan, tick, star, K = CUT) {
  let lo = 0, hi = plan.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (plan[mid].t0 <= tick) lo = mid; else hi = mid - 1; }
  const s = plan[lo]; if (!s) return null;
  const path = s.path || null; if (!s.kills.length) return { kind: s.kind, on: s.on, look: s.look, t0: s.t0, t1: s.t1, n: 0, then: null, path };
  const ks = s.kills, hold = Math.round(K.hold * K.hz); let i = 0; while (i < ks.length - 1 && tick >= ks[i].t + Math.min(ks[i + 1].t - ks[i].t, clamp(ks[i + 1].t - ks[i].t - Math.round(K.turn * K.hz), Math.round(K.least * K.hz), hold))) i++;
  // (a grenade that put nobody out has nobody to look at: the view stays on the enemy of the kill after it, or of the one before)
  let k = ks[i]; if (k.on == null) k = ks.slice(i + 1).find(x => x.on != null) || ks.slice(0, i).reverse().find(x => x.on != null) || k;
  // then: the enemy it will look at next, for a camera that can choose a side that has both
  const nx = ks.slice(i + 1).find(x => x.on != null && x.on !== k.on), then = nx ? nx.on : null;
  return s.kind === 'impact' && k.on != null ? { kind: s.kind, on: k.on, look: star, t0: s.t0, t1: s.t1, n: ks.length, then, path } : { kind: s.kind, on: s.on, look: k.on, t0: s.t0, t1: s.t1, n: ks.length, then, path };
}

// a director for one clip: shots is its film, at(tick) the shot to show
// (burst: a grenade of the star's that bursts within BURST ticks of this one, { t, at }, for a camera that must not sit inside its dome)
const BURST = [45, 60];
export function makeDirector(clip, K = CUT) {
  const shots = planReel(clip, K), bursts = clip.moments.filter(m => m.kind === 'burst' && m.by === clip.star && Array.isArray(m.at)).map(m => ({ t: m.t, at: m.at }));
  return { shots, star: clip.star, from: clip.from ?? 0, to: endOf(clip, K.hz), at: tick => { const s = shotAt(shots, tick, clip.star, K); if (s) s.burst = bursts.find(b => tick >= b.t - BURST[0] && tick <= b.t + BURST[1]) || null; return s; } };
}
// the clip the title opens on: the first, unless it starts over `near` ticks into its battle (a second of black while it is stepped there): then the one that starts soonest
export const reelFirst = (clips, near = 600) => !clips.length || clips[0].from <= near ? 0 : clips.reduce((b, c, i) => c.from < clips[b].from ? i : b, 0);

/* The clips to play: the recording's own (`reel.clips`: [{ config, seed, star, from, to, moments }], what a clip leaves out taken from the recording), in its order, each ended `post` seconds
   after the star's last strike in it (but never under `least` seconds): nothing happens after that. A recording with no clips plays nothing, and the title keeps its ordinary battle */
export const PICK = { least: 8, post: 1.5 };
export function reelClips(reel, P = PICK, hz = CUT.hz) {
  const sec = x => Math.round(x * hz);
  return (Array.isArray(reel.clips) ? reel.clips : []).map(c => {
    const clip = { config: reel.config, seed: reel.seed, star: reel.star, from: 0, ...c }, s = strikes(clip, clip.from, endOf(clip, hz)), last = s.length ? s[s.length - 1].t + sec(P.post) : Infinity;
    return { ...clip, to: Math.min(endOf(clip, hz), Math.max(clip.from + sec(P.least), last)) };
  });
}

/* The clips of the recording the title plays, by seed and battle, in the order it plays them: the ones the camera holds on every screen, the opener first, and the weapons spread out so the
   first minute has the rifle, a grenade, the blade and the gun. Together they outlast REEL_SECONDS, so no clip comes round twice. test/reel.test.mjs holds the list to what it must give: every
   weapon shown (rifle, gun, blade, grenade), REEL_SECONDS of film or more, the picture level, and in each clip, filmed at 1280x720, the star PLAY.px pixels high or more in PLAY.share of the
   frames with the camera never within RIG.near metres of it */
export const PLAY = { px: 100, share: 0.8 };
// (a clip is named by its seed and its battle, not by its place: the scout that writes the recording puts the clips in its own order, best first. With none of them in the recording, all of it plays)
export const REEL_PLAY = ['206:0', '150:ctf', '274:0', '216:0', '104:0', '27:0', '172:tdm', '241:tdm', '95:tdm', '279:tdm', '235:tdm', '57:tdm'];
export const clipKey = c => `${c.seed}:${c.config ? c.config.battle : ''}`;
export const reelPicked = (clips, list = REEL_PLAY) => { const got = list.map(k => clips.find(c => clipKey(c) === k)).filter(Boolean); return got.length ? got : clips.slice(); };
// how strongly the star's halo shows, 0 to 1, for a suit `px` pixels high on the real screen: whole under HALO[0], gone from HALO[1] up. It finds a small star and is never a hoop round a near one
export const HALO = [50, 110];
export const haloFade = px => clamp((HALO[1] - px) / (HALO[1] - HALO[0]), 0, 1);
// what the title plays: the clips in turn, round again, until `seconds` have passed; the clip that is on when they do plays to its end. [{ clip: its index, at: seconds in, len: seconds }]
// (tidy: keep reelProgramme: the tests measure the showreel with it)
export function reelProgramme(clips, seconds = REEL_SECONDS, hz = CUT.hz) {
  const out = []; let at = 0; if (!clips.length || clips.some(c => !(endOf(c, hz) > (c.from ?? 0)))) return out;
  for (let i = 0; at < seconds; i++) { const c = clips[i % clips.length], len = (endOf(c, hz) - (c.from ?? 0)) / hz; out.push({ clip: i % clips.length, at, len }); at += len; }
  return out;
}

// a clip's world before anybody sees it: made from its config and seed at tick 0, to be stepped to the clip's `from`
export const clipWorld = clip => createWorld({ ...clip.config, seed: clip.seed });
/* Steps a world that is not on screen toward tick `to`, at most `ticks` ticks in this call and, with `ms` and a clock (`now`), no longer than that; true once it is exactly there. What happened on
   the way is thrown away: nobody hears a battle that is still catching up */
export function catchUp(w, to, { ticks = Infinity, ms = Infinity, now = null } = {}) {
  const t0 = now ? now() : 0; let n = 0;
  while (w.tick < to && n < ticks) { step(w); n++; if (now && now() - t0 >= ms) break; }
  if (n) drainEvents(w);
  return w.tick >= to;
}

/* ================= the screen: where the title's menu is, and the part of the picture left for the action ================= */
/* The title's menu as style.css lays it out (`#title`, `#title .title-col`), in pixels: { x, y, w, h }. A column down the left, 460 wide (540 on a phone on its side) after a margin of 5% of the
   width (20 to 72 px), taken here as reaching the bottom of the screen. On an upright phone (`max-width:640px` and portrait) it stands at the bottom: 543 px high with 82 px of strip and padding
   under it, as the built page measures it at 390x844 */
export const MENU = { col: 460, colSide: 540, right: 16, upH: 548, upUnder: 82 };
export function menuRect(w, h, touch = false) {
  const pad = Math.min(72, Math.max(20, w * 0.05));
  if (w <= 640 && h > w) { const bottom = h - MENU.upUnder, top = Math.max(0, bottom - MENU.upH); return { x: pad, y: top, w: Math.max(0, w - pad - MENU.right), h: bottom - top }; }
  const top = h <= 500 ? 10 : Math.min(44, Math.max(14, h * 0.05)); return { x: pad, y: top, w: Math.max(0, Math.min(touch && h <= 500 ? MENU.colSide : MENU.col, w - pad)), h: h - top };
}
// the part of the screen the action is framed in, { x, y, w, h }: right of the column, or the band above the menu of an upright phone. A screen with no room beside the menu gives all of itself
export function reelSafe(w, h, touch = false) {
  if (!(w > 0) || !(h > 0)) return { x: 0, y: 0, w: 1, h: 1 };
  const m = menuRect(w, h, touch), gap = 12;
  if (w <= 640 && h > w) return m.y - gap >= 120 ? { x: 0, y: 0, w, h: m.y - gap } : { x: 0, y: 0, w, h };
  const left = m.x + m.w + gap; return w - left >= 160 ? { x: left, y: 0, w: w - left, h } : { x: 0, y: 0, w, h };
}
// a shot's field of view is meant across a frame at least as wide as it is high: a narrower one opens up until it shows as much from side to side, up to `most` degrees
export function reelFov(fov, aspect, most = 100) { return aspect >= 1 ? fov : Math.min(most, Math.atan(Math.tan(fov * Math.PI / 360) / aspect) * 360 / Math.PI); }

/* A rig's camera is { eye, quat, tan, safe }: where it is, how it is turned, the tangent of half the view from top to bottom of the safe part of the screen, and that part. It looks down the
   middle of the safe part, not of the screen (main.js shifts the real camera's lens to match). reelProject: where a point of the room lands, in screen pixels, with `front` false behind the
   camera and `depth` the metres ahead; reelSize: how many pixels high something `metres` high is at that depth; reelLens: the real camera's own field of view, in degrees over the whole screen
   height `h` */
const _p = new THREE.Vector3(), _qi = new THREE.Quaternion();
export function reelProject(p, cam, out = {}) {
  _p.copy(p).sub(cam.eye).applyQuaternion(_qi.copy(cam.quat).invert()); const z = -_p.z, f = cam.safe.h / 2 / cam.tan;
  out.front = z > 0.05; out.depth = z; out.x = cam.safe.x + cam.safe.w / 2 + _p.x / (z || 1e-6) * f; out.y = cam.safe.y + cam.safe.h / 2 - _p.y / (z || 1e-6) * f; return out;
}
export const reelSize = (metres, depth, cam) => metres / depth * cam.safe.h / 2 / cam.tan;
export const reelLens = (cam, h) => Math.atan(cam.tan * h / cam.safe.h) * 360 / Math.PI;
const inRect = (x, y, r, pad = 0) => x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;

/* ================= the rig: where the camera is, each tick of a shot ================= */
/* Every shot is framed the same way: the suit the camera is with (the subject) is held at one point of the safe part of the screen (S, in half-frames from its middle, x right and y up) and what
   it looks toward at another (T), and the camera's distance, its side of the subject and its field of view follow from that. So the subject cannot leave the picture, wherever the walls push
   the camera. turn: the most the view turns, degrees a second, but at a cut. clear: metres kept from every wall and star. least: metres kept from the subject. suit: a suit's height. far: how
   high the far suit should be, as a share of the frame (the view narrows for a far one, within the shot's `fov`). light: a gate's bright disc counts as looked into from under [0] metres when
   its middle is in the picture and it is over [1] of the picture's half-height across. swing: the share of the turn the camera may go round its subject by. slide: how fast the two
   points move in the frame. recut: degrees round to the next enemy over which the camera cuts to it. lag: degrees the view may fall behind its subject before the camera cuts; jam: metres
   over `least` under which it counts as jammed against it. big: the most of the frame's height the subject may fill before the view opens, up to `widest` degrees. lens: the most the real camera's view may be, over the whole screen. pair, side: two suits under
   pair[0] metres apart are filmed from beside them (fully by pair[1]), on side.S and side.T, with a view of up to side.fov degrees.
   A shot: d: metres to the subject (size: instead, how high the subject is, as a share of the frame, between dLeast and dMost metres); fov: degrees, least and most */
export const RIG = { turn: 85, swing: 0.5, slide: 3, recut: 70, lag: 8, jam: 0.4, level: 8, tilt: 28, again: 3, steep: 0.7, line: 1.5, small: [60, 0.12], dome: [6, 14], wall: [7, 0.5], near: 1.6, clear: 2, least: 2.6, suit: 1.8, far: 0.075, big: 0.62, widest: 70, lens: 110, light: [80, 0.65], pair: [12, 6], side: { S: [-0.45, -0.1], T: [0.45, 0.05], fov: 62 },
  shoulder: { size: 0.28, big: 0.38, dLeast: 3, dMost: 12, farPx: 70, fov: [14, 55], S: [-0.2, -0.4], T: [0.25, 0.2] },
  impact: { d: 4.5, fov: [26, 46], S: [-0.3, -0.2], T: [0.3, 0.25], px: [150, 0.3] },
  leap: { along: 0.7, d: [0.25, 4, 8], fov: [9, 50], start: 0.2, fill: 0.36, off: 1.8, reach: 0.28 },
  close: { d: 5, pair: [18, 9], ahead: 0.6, fov: [36, 58], S: [-0.2, -0.25], T: [0.3, 0.2] } };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V3(0, 1, 0), RAD = Math.PI / 180;
const _a = V3(), _b = V3(), _c = V3(), _e = V3(), _n = V3(), _g = V3(), _s = V3(), _o = V3(), _e1 = V3(), _e2 = V3(), _e3 = V3(), _f2 = V3(), _f3 = V3(), _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qs = new THREE.Quaternion(), _pr = {};
export function makeRig() { return { fresh: true, world: null, t0: -1, cutAt: 0, S: [0, 0], T: [0, 0.3], cut: false, kind: null, on: null, look: null, roll: 0, beside: false, tight: false, lag: 0, tilt: 0, need: 0, path: null, mid: V3(), zoom: 0.3, reach: 1, wallT: 0, wallAt: -1, burst: null, why: null, at: V3(), aim: V3(0, 0, -1), farD: 30, off: V3(0, 0, 6), up: V3(0, 1, 0), tan: 0.45, eye: V3(), quat: new THREE.Quaternion(), safe: { x: 0, y: 0, w: 1, h: 1 }, view: { w: 1, h: 1 } }; }
const posOf = s => s.rpos || s.pos;
// v, a unit vector, turned toward g by no more than `most` radians
function turnToward(v, g, most) {
  const ang = Math.acos(clamp(v.dot(g), -1, 1)); if (ang <= most) { v.copy(g); return; }
  _c.crossVectors(v, g); if (_c.lengthSq() < 1e-8) { _c.set(v.y, -v.x, 0); if (_c.lengthSq() < 1e-8) _c.set(0, v.z, -v.y); }
  v.applyAxisAngle(_c.normalize(), most).normalize();
}
// the field of view (as the tangent of its half) at which two rays `theta` radians apart land on S and T, between lo and hi
const spread = (k, S, T, asp) => { const ax = S[0] * k * asp, ay = S[1] * k, bx = T[0] * k * asp, by = T[1] * k; return Math.acos(clamp((ax * bx + ay * by + 1) / Math.sqrt((ax * ax + ay * ay + 1) * (bx * bx + by * by + 1)), -1, 1)); };
function fitTan(theta, S, T, asp, lo, hi) {
  if (spread(lo, S, T, asp) >= theta) return lo; if (spread(hi, S, T, asp) <= theta) return hi;
  for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (spread(m, S, T, asp) < theta) lo = m; else hi = m; } return (lo + hi) / 2;
}
// a point moved out until it is `m` metres from every surface
function pushClear(e, m) { for (let i = 0; i < 16; i++) { const ns = nearestSurface(e, _n, 0), d = ns && typeof ns === 'object' ? ns.d : ns; if (!(d < m)) break; e.addScaledVector(_n, m - d + 0.02); } }
// how far a point is from the nearest wall or star of the rig's world
// (tidy: keep reelClearance: the tests measure the showreel with it)
export function reelClearance(world, p) { bind(world); const ns = nearestSurface(p, _n, 0); return ns && typeof ns === 'object' ? ns.d : ns; }
// the two gates' bright discs: what a camera must not look straight into from near
const lights = () => [V3(0, 0, H), V3(0, 0, -H)];
export function reelIntoLight(R) {
  _a.set(0, 0, -1).applyQuaternion(R.quat); const half = Math.atan(R.tan);
  return lights().some(g => { _b.subVectors(g, R.eye); const d = _b.length(); return d < RIG.light[0] && _a.angleTo(_b) < half && Math.atan(GATE_R / d) > RIG.light[1] * half; });
}
// the suit it looks toward is in the picture too (true with nobody to look toward)
const inView = (R, s) => { reelProject(posOf(s), R, _pr); return _pr.front && inRect(_pr.x, _pr.y, { x: 0, y: 0, w: R.view.w, h: R.view.h }); };
export function reelHolds(R) { return !R.look || inView(R, R.look); }
// a suit within RIG.line metres of the line from the camera to its subject (the last of the line, by the subject itself, does not count: an enemy at arm's length is in the picture, not in the way)
export function reelBlocked(R, world) {
  _a.subVectors(R.at, R.eye); const len = _a.length(); if (len < 2 * RIG.line) return false; _a.divideScalar(len);
  for (const s of world.soldiers) { if (s === R.on || s.dormant || s.orb) continue; _b.subVectors(posOf(s), R.eye); const t = _b.dot(_a); if (t > 0.3 && t < len - RIG.line && _b.addScaledVector(_a, -t).length() < RIG.line) return true; }
  return false;
}
// one surface over most of the picture: of a grid of lines of sight through it, more than RIG.wall[1] end on a wall or a star within RIG.wall[0] metres
export function reelWalled(R) {
  const asp = R.safe.w / R.safe.h; let hit = 0;
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { _a.set((i - 2) * 0.45 * R.tan * asp, (j - 2) * 0.45 * R.tan, -1).normalize().applyQuaternion(R.quat); if (rayEnv(R.eye, _a) < RIG.wall[0]) hit++; }
  return hit > 25 * RIG.wall[1];
}
// nothing of the room between the camera and its subject
export function reelSees(R) { _a.subVectors(R.at, R.eye); const len = _a.length(); return len < 1 || rayEnv(R.eye, _a.divideScalar(len)) > len - 0.9; }

/* A leap's camera: it stands ahead of the star's flight (R.path: { a, b }, where it launches and where it lands), K.along of the way, and K.d beside it on the side the try names, so
   the star flies toward it and past. It only turns, to keep the star in the middle. The lens is set at the launch, for a star K.start of the picture high, and opens only when the
   star would be over K.fill of it: the star grows as it comes */
function leapClear(R) {
  for (let i = 0; i <= 4; i++) { _a.fromArray(R.path.a).lerp(_b.fromArray(R.path.b), i / 4).sub(R.eye); const len = _a.length(); if (len > 1 && rayEnv(R.eye, _a.divideScalar(len)) < len - 0.9) return false; }
  return true;
}
function poseLeap(R, dt, snap) {
  const K = RIG.leap, on = R.on, p = posOf(on), asp = R.safe.w / R.safe.h, most = RIG.turn * RAD * dt, lo = Math.tan(K.fov[0] * RAD / 2), hi = Math.min(Math.tan(reelFov(K.fov[1], asp) * RAD / 2), Math.tan(RIG.lens * RAD / 2) * R.safe.h / R.view.h), floor = RIG.small[0] / R.safe.h;
  if (snap || R.at.distanceToSquared(p) > 900) R.at.copy(p); else R.at.addScaledVector(on.vel, dt).lerp(p, 1 - Math.exp(-dt * 9));
  if (snap) {
    _a.fromArray(R.path.a); _b.fromArray(R.path.b); _g.subVectors(_b, _a); const len = _g.length() || 1; _g.divideScalar(len); R.mid.copy(_a).addScaledVector(_g, len * K.along);
    // (beside the flight and beside the line to the enemy it fires at: the rifle's line then runs across the picture)
    _s.crossVectors(_g, UP); if (R.look) { _c.subVectors(posOf(R.look), R.mid); _c.crossVectors(_g, _c); if (_c.lengthSq() > 1) _s.copy(_c); } if (_s.lengthSq() < 0.01) _s.set(1, 0, 0);
    _s.normalize(); _o.crossVectors(_s, _g).normalize();
    _e.copy(_s).multiplyScalar(Math.cos(R.roll)).addScaledVector(_o, Math.sin(R.roll)).addScaledVector(UP, 0.15).normalize(); if (Math.abs(_e.y) > RIG.steep) { _e.y = Math.sign(_e.y) * RIG.steep; _e.normalize(); }
    const d = Math.min(clamp(len * K.d[0], K.d[1], K.d[2]), sweepEnv(R.mid, _e, 0.4) - 0.3); R.eye.copy(R.mid).addScaledVector(_e, Math.max(K.off, d)); pushClear(R.eye, RIG.clear); R.off.subVectors(R.eye, R.at);
    // (a wall may have pushed it onto the flight's own line: then the star would fly through it)
    _c.subVectors(R.eye, _a); const along = clamp(_c.dot(_g), 0, len); R.tight = _c.addScaledVector(_g, -along).length() < K.off;
    R.zoom = clamp(RIG.suit / (2 * R.eye.distanceTo(R.at) * K.start), lo, hi);
    // (how much of the picture's height the star will be where it passes nearest: a leap in which it stays a dot is not taken)
    R.reach = Math.min(K.fill, RIG.suit / (2 * Math.max(0.5, _c.length()) * R.zoom));
  }
  _a.subVectors(R.at, R.eye); const da = _a.length() || 1; _a.divideScalar(da);
  const cap = Math.min(hi, RIG.suit / (2.1 * da * floor)), want = Math.min(cap, Math.max(R.zoom, RIG.suit / (2 * da * K.fill))); R.tan += (want - R.tan) * (snap ? 1 : 1 - Math.exp(-dt * 6)); R.tan = Math.min(R.tan, cap);
  // (it looks a fifth of a second ahead of the star: a pass that near is faster than the view may turn)
  // (the line it looks along turns, and the picture is built level on it each tick: a turn of the whole camera would roll it on the way)
  _c.copy(R.at).addScaledVector(on.vel, snap ? 0 : 0.2).sub(R.eye).normalize(); if (snap) R.aim.copy(_c); else turnToward(R.aim, _c, most);
  _m1.lookAt(R.eye, _b.copy(R.eye).add(R.aim), UP); _q.setFromRotationMatrix(_m1); if (snap) R.quat.copy(_q); else R.quat.rotateTowards(_q, most); R.farD = da; R.lag = 0; R.tilt = 0; R.need = 0; R.S[0] = R.S[1] = 0;
}
function pose(R, dt, snap) {
  if (R.kind === 'leap') { poseLeap(R, dt, snap); return; }
  const K = RIG[R.kind], on = R.on, p = posOf(on), q = R.look ? posOf(R.look) : null, ease = a => (snap ? 1 : 1 - Math.exp(-dt * a)), asp = R.safe.w / R.safe.h;
  const lo = Math.tan(reelFov(K.fov[0], asp) * RAD / 2), hi = Math.tan(reelFov(K.fov[1], asp) * RAD / 2), most = RIG.turn * RAD * dt;
  // the least the subject may be: RIG.small[0] px high, or that share of the frame; so the camera goes no further off than the narrowest view still shows it that high
  const floor = Math.max(RIG.small[0] / R.safe.h, RIG.small[1]), dMax = RIG.suit / (2 * floor * lo), far = Math.max(RIG.far, (K.farPx || 0) / R.safe.h);
  // the subject, carried on at its own velocity and pulled onto it, so a fast flight is followed with no lag
  if (snap || R.at.distanceToSquared(p) > 900) R.at.copy(p); else R.at.addScaledVector(on.vel, dt).lerp(p, 1 - Math.exp(-dt * 9));
  // where it looks from the subject: at the other suit, or where the subject flies (where it faces, when it hangs still). It turns no faster than the rig may
  let gd = 30;
  if (q) { _g.subVectors(q, R.at); gd = _g.length(); } else if (on.vel.lengthSq() > 9) _g.copy(on.vel); else _g.copy(on.fwd);
  if (_g.lengthSq() > 0.01) { _g.normalize(); if (snap) R.aim.copy(_g); else turnToward(R.aim, _g, most); }
  R.farD += (gd - R.farD) * ease(4);
  // the up it holds leans back to the room's, slowly and never at the pole, so the picture does not roll
  if (snap) R.up.copy(UP); R.up.addScaledVector(UP, dt * 0.4 * (1 - Math.abs(R.aim.y))).addScaledVector(R.aim, -R.up.dot(R.aim)); if (R.up.lengthSq() < 1e-4) R.up.set(R.aim.z, 0, -R.aim.x); if (R.up.lengthSq() < 1e-4) R.up.set(1, 0, 0); R.up.normalize();
  // (roll: the camera's side of the subject turned round the line it looks along: the other side, above or below, tried at a cut when the first side does not hold both suits)
  _s.crossVectors(R.aim, R.up).normalize(); _o.copy(R.up);
  if (R.roll) { const cr = Math.cos(R.roll), sr = Math.sin(R.roll); _c.copy(_s).multiplyScalar(cr).addScaledVector(_o, sr); _o.multiplyScalar(cr).addScaledVector(_s, -sr); _s.copy(_c); }
  // which side of the subject the camera wants, and how far: behind it and off the line just enough that subject and far suit land on S and T; 
  // Two suits near each other (under RIG.pair[0] m, fully by RIG.pair[1]) are filmed from the side instead, one at each edge: from behind, the near one would hide the far one
  let d = K.d, S = K.S, T = K.T, top = hi;
  {
    // (a close shot goes beside them from further off, and a little ahead of the star, so its front shows)
    const k = clamp(RIG.suit / (2 * Math.max(1, R.farD) * far), lo, hi), pr = K.pair || RIG.pair, w = q ? (R.beside ? 1 : clamp((pr[0] - R.farD) / (pr[0] - pr[1]), 0, 1)) : 0, mix = (a, b) => a + (b - a) * w, P = RIG.side;
    _e.copy(R.aim).negate().addScaledVector(_s, (K.T[0] - K.S[0]) * asp * k).addScaledVector(_o, (K.T[1] - K.S[1]) * k).normalize(); if (K.size) d = clamp(RIG.suit / (2 * K.size * k), K.dLeast, K.dMost);
    if (w > 0) { _c.copy(_s).addScaledVector(_o, 0.25).addScaledVector(R.aim, K.ahead ?? -0.3).normalize(); _e.lerp(_c, w).normalize(); d = mix(d, clamp(R.farD * 0.9 + 2.5, 3.5, 10)); S = [mix(S[0], P.S[0]), mix(S[1], P.S[1])]; T = [mix(T[0], P.T[0]), mix(T[1], P.T[1])]; top = mix(hi, Math.max(hi, Math.tan(reelFov(P.fov, asp) * RAD / 2))); }
  }
  // (never from steeply above or below: a view straight down has no level to hold)
  if (Math.abs(_e.y) > RIG.steep) { _e.y = Math.sign(_e.y) * RIG.steep; const hl = Math.hypot(_e.x, _e.z); if (hl > 1e-4) { const f = Math.sqrt(1 - RIG.steep * RIG.steep) / hl; _e.x *= f; _e.z *= f; } else _e.set(R.aim.z, _e.y, -R.aim.x).normalize(); }
  // (the camera on another side of the subject has the two of them on other sides of the picture: the points turn with it, so the picture itself stays level)
  if (R.roll) { const cr = Math.cos(R.roll), sr = Math.sin(R.roll), turn = p => [clamp((p[0] * asp * cr - p[1] * sr) / asp, -0.8, 0.8), clamp(p[0] * asp * sr + p[1] * cr, -0.75, 0.75)]; S = turn(S); T = turn(T); }
  // as far that way as the room lets it (further, while the two suits are too far apart in the picture for the widest view), then out from the walls, and never on top of the subject
  const room = sweepEnv(R.at, _e, 0.4) - 0.3, widest = q && R.kind !== 'close' ? spread(top, S, T, asp) * 0.95 : Infinity;
  for (let i = 0; i < 4; i++) {
    _b.copy(R.at).addScaledVector(_e, Math.max(1, Math.min(d, room, dMax))); if (d >= room || d >= dMax || i === 3) break;
    _c.copy(R.at).addScaledVector(R.aim, R.farD).sub(_b); _a.subVectors(R.at, _b); if (_a.angleTo(_c) <= widest) break; d *= 1.5;
  }
  // a grenade about to burst, or just burst, within RIG.dome[0] metres of where the camera would be: it stands off, so the dome does not fill the picture (a third of it, when there is room)
  if (R.burst) { _c.fromArray(R.burst.at); _a.subVectors(_b, _c); const bd = _a.length(), want = Math.min(RIG.dome[1], GRENADE.r / Math.tan(Math.atan(R.tan) / 3)); if (bd < Math.max(RIG.dome[0], want) && bd > 0.01) { _b.copy(_c).addScaledVector(_a, want / bd); _a.subVectors(_b, R.at); if (_a.length() > dMax) _b.copy(R.at).addScaledVector(_a.normalize(), dMax); } }
  pushClear(_b, RIG.clear);
  _c.subVectors(_b, R.at); if (_c.length() < RIG.least) { if (_c.lengthSq() < 0.01) _c.copy(_e); _b.copy(R.at).addScaledVector(_c.normalize(), RIG.least); pushClear(_b, RIG.clear); _c.subVectors(_b, R.at); }
  // (it goes round the subject no faster than RIG.swing of the turn it may make, so the view can keep up with it; and its distance eases, so it never passes through the subject)
  if (snap || R.off.lengthSq() < 0.01) R.off.copy(_c); else { const len = R.off.length() + (_c.length() - R.off.length()) * ease(3); _f2.copy(_c).normalize(); _f3.copy(R.off).normalize(); turnToward(_f3, _f2, most * RIG.swing); R.off.copy(_f3).multiplyScalar(Math.max(len, RIG.least)); }
  // (a wall may push it back onto a subject that stands in a corner: it is moved off the subject and out from the walls in turn, and the walls have the last word)
  R.eye.copy(R.at).add(R.off);
  for (let i = 0; i < 3; i++) { pushClear(R.eye, RIG.clear); _c.subVectors(R.eye, R.at); if (_c.length() >= RIG.least - 0.05 || _c.lengthSq() < 1e-6) break; R.eye.copy(R.at).addScaledVector(_c.normalize(), RIG.least); }
  pushClear(R.eye, RIG.clear); R.tight = R.eye.distanceTo(R.at) < RIG.least + RIG.jam;
  // the two rays: to the subject, and to what it looks toward (or, with nothing to look toward, to a point above the subject: the room's up is the picture's)
  _a.subVectors(R.at, R.eye); const da = _a.length() || 1; _a.divideScalar(da); let two = !(R.kind === 'close' && !q), theta = 0;
  if (two) { _b.copy(R.at).addScaledVector(R.aim, R.farD).sub(R.eye).normalize(); theta = _a.angleTo(_b); if (theta < 0.01) two = false; }
  // still too far apart for the widest view (the walls left the camera beside the subject, not behind it): the two go out toward the edges of the frame
  if (two) { const m = clamp(theta / spread(top, S, T, asp), 1, 1.8), cap = (v, most) => clamp(v * m, -most, most); if (m > 1) { S = [cap(S[0], 0.7), cap(S[1], 0.6)]; T = [cap(T[0], 0.85), cap(T[1], 0.8)]; } }
  if (!two) { _b.copy(_a).addScaledVector(Math.abs(_a.y) > 0.97 ? R.up : UP, 0.3).normalize(); T = [S[0], S[1] + 0.3]; }
  // the view that puts them there, opened further when the walls have brought the camera so near that the subject would fill the frame
  // (and never so open that the real lens, which covers the whole screen and not only this part of it, passes RIG.lens degrees: an upright phone's band is a quarter of its screen)
  const lens = Math.tan(RIG.lens * RAD / 2) * R.safe.h / R.view.h;
  // (narrower for a far enemy down a rifle's line, so it is still K.farPx high; wider when the level picture has the far suit off its edge; never so wide that the subject is under its least)
  let want = two ? fitTan(theta, S, T, asp, lo, top) : hi; if (two && K.farPx) want = Math.min(want, Math.max(lo, RIG.suit / (2 * (da + R.farD) * K.farPx / R.safe.h)));
  if (two && R.need > want) want = Math.min(R.need, top);
  want = Math.min(lens, RIG.suit / (2 * da * floor), Math.max(want, Math.min(RIG.suit / (2 * da * (K.big || RIG.big)), Math.tan(reelFov(RIG.widest, asp) * RAD / 2))));
  R.tan += (want - R.tan) * ease(3); R.tan = Math.min(R.tan, RIG.suit / (2.1 * da * floor));
  // the turn that puts the first ray on S and the second on the line from S through T
  // (the two points ease to where they should be: one that jumped would ask the view for a turn it may not make, and the subject would slide off)
  // (a subject the walls have brought near is big in the picture: its point moves in from the edge, so that the whole of it stays on the screen)
  const half = RIG.suit / (2 * da * R.tan), mx = Math.max(0, 0.86 - 0.6 * half / asp), my = Math.max(0, 0.86 - half); S = [clamp(S[0], -mx, mx), clamp(S[1], -my, my)];
  const es = ease(RIG.slide); for (let i = 0; i < 2; i++) { R.S[i] += (S[i] - R.S[i]) * es; R.T[i] += (T[i] - R.T[i]) * es; } R.S[0] = clamp(R.S[0], -mx, mx); R.S[1] = clamp(R.S[1], -my, my); S = R.S; T = R.T;
  const k = R.tan; _e1.set(S[0] * k * asp, S[1] * k, -1).normalize(); _e2.set(T[0] * k * asp, T[1] * k, -1).normalize().addScaledVector(_e1, -_e2.dot(_e1)).normalize(); _e3.crossVectors(_e1, _e2);
  _f2.copy(_b).addScaledVector(_a, -_b.dot(_a)).normalize(); _f3.crossVectors(_a, _f2);
  _m1.makeBasis(_a, _f2, _f3); _m2.makeBasis(_e1, _e2, _e3).transpose(); _q.setFromRotationMatrix(_m1.multiply(_m2));
  // The picture stays level: what that turn rolls it past RIG.level degrees from the room's up is taken out again (not when it looks straight up or down, where there is no level), the
  // subject is put back on its point, and R.need is the view the far suit then needs to be in the picture
  _e3.set(0, 0, -1).applyQuaternion(_q); R.need = 0;
  if (Math.abs(_e3.y) < 0.9) {
    _f2.set(1, 0, 0).applyQuaternion(_q); _f3.set(0, 1, 0).applyQuaternion(_q); const roll = Math.atan2(_f2.y, _f3.y), keep = clamp(roll, -RIG.level * RAD, RIG.level * RAD);
    if (roll !== keep) {
      // (putting the subject back rolls it a little again: three goes bring it level)
      for (let i = 0, r = roll; i < 3 && Math.abs(r - keep) > 0.01; i++) {
        _q.premultiply(_qs.setFromAxisAngle(_e3, r - keep)); _e2.copy(_e1).applyQuaternion(_q); _f3.crossVectors(_e2, _a); const fix = _e2.angleTo(_a); if (fix > 1e-6 && _f3.lengthSq() > 1e-12) _q.premultiply(_qs.setFromAxisAngle(_f3.normalize(), fix)); _q.normalize();
        _e3.set(0, 0, -1).applyQuaternion(_q); _f2.set(1, 0, 0).applyQuaternion(_q); _f3.set(0, 1, 0).applyQuaternion(_q); r = Math.atan2(_f2.y, _f3.y);
      }
      if (two) { _e2.copy(_b).applyQuaternion(_qs.copy(_q).invert()); R.need = _e2.z < -0.05 ? Math.max(Math.abs(_e2.x / _e2.z) / (0.9 * asp), Math.abs(_e2.y / _e2.z) / 0.9) : 0; }
    }
  }
  // The turn it may make this tick goes first to keeping the subject on its point of the picture, and what is left of it to bringing the other suit round to its own
  if (snap) { R.quat.copy(_q); R.tilt = 0; return; }
  _e3.copy(_e1).applyQuaternion(R.quat); const ang = _e3.angleTo(_a), use = Math.min(ang, most); _f3.crossVectors(_e3, _a); R.lag = ang - use;
  if (ang > 1e-6 && _f3.lengthSq() > 1e-12) R.quat.premultiply(_qs.setFromAxisAngle(_f3.normalize(), use)).normalize();
  R.quat.rotateTowards(_q, most - use);
  // (how far from level it is left: a picture that the turn it may make cannot bring back is one to cut away from)
  _e3.set(0, 0, -1).applyQuaternion(R.quat); R.tilt = 0; if (Math.abs(_e3.y) < 0.9) { _f2.set(1, 0, 0).applyQuaternion(R.quat); _f3.set(0, 1, 0).applyQuaternion(R.quat); R.tilt = Math.abs(Math.atan2(_f2.y, _f3.y)); }
}
/* One tick of the rig: R (makeRig) is left holding the camera for `shot` (the director's, at this tick) in `world`: R.eye, R.quat, R.tan, R.safe, and R.kind, the shot it is really on.
   star: the clip's star; dt: seconds since the last call; view: { w, h, touch }, the screen (and `safe`, when the film has no menu beside it and names its own part of the screen:
   the last freeze's replay, lastkill.js).
   shot.n: the kills in the shot; shot.then: the enemy it looks at next. R.cut: this tick was a cut (the director's, or one of the camera's own, below).
   At a cut the camera jumps, and each side it may take is checked once (behind the star on four sides, beside the two suits on four): a view into a gate's light from near, a subject hidden
   by a star, a far suit out of the picture, or a camera jammed against its subject is filmed the other way instead
   instead. Inside a shot nothing jumps and the view turns no faster than RIG.turn */
export function rigStep(R, world, shot, star, dt, view) {
  bind(world);
  let cut = R.fresh || R.world !== world || shot.t0 !== R.t0; const S = world.soldiers, me = S[star], on = S[shot.on] || me, look = shot.look != null && S[shot.look] && S[shot.look] !== on ? S[shot.look] : null;
  // Inside a shot of several kills the camera stays with the star and its view turns to the next enemy, no faster than it may. An enemy more than RIG.recut degrees round from the last one
  // cannot be reached that way before it is hit: there the camera cuts to a side that has it, but never within a shot's least length of the cut before, nor with less than a kill's tail left
  const kept = !cut && shot.kind === 'impact' && R.kind !== 'impact';
  if (!cut && !kept && look && look !== R.look && (R.kind === 'leap' || R.on !== me)) R.look = look;
  if (!cut && !kept && look && look !== R.look && R.on === me && R.kind !== 'leap') {
    _g.subVectors(posOf(look), R.at).normalize();
    if (R.aim.angleTo(_g) > RIG.recut * RAD && world.tick - R.cutAt >= CUT.min * CUT.hz && shot.t1 - world.tick >= CUT.min * CUT.hz) cut = true; else R.look = look;
  }
  R.fresh = false; R.world = world; R.t0 = shot.t0; R.cut = cut; R.view = view; R.safe = view.safe || reelSafe(view.w, view.h, view.touch); R.burst = shot.burst || null;
  // (and where the walls have jammed it against a subject that then comes past it, so that the view cannot keep the subject in the picture, it cuts to a side with room: RIG.lag degrees
  // behind, and RIG.again seconds at least after the cut before. The same when the picture is left RIG.tilt degrees off level)
  // (or a wall has filled the action's part of the picture for half a second: asked once a tick, however many pictures the display draws in it)
  if (!cut && world.tick !== R.wallAt && world.tick % 6 === 0) R.wallT = R.kind !== 'leap' && reelWalled(R) ? R.wallT + 6 : 0;
  R.wallAt = world.tick;
  if (!cut) { pose(R, dt, false); keepOff(R, me); if (!((R.lag > RIG.lag * RAD || R.tilt > RIG.tilt * RAD || R.wallT >= 30) && world.tick - R.cutAt >= RIG.again * CUT.hz && shot.t1 - world.tick >= CUT.min * CUT.hz)) return R; R.cut = true; }
  // (an impact that cannot be filmed well is not cut to: the shot before it goes on, looking at the same enemy)
  const was = shot.kind === 'impact' && R.kind && R.kind !== 'impact' && R.on === me ? { kind: R.kind, on: R.on, roll: R.roll, beside: R.beside, tight: R.tight, path: R.path, zoom: R.zoom, farD: R.farD, tan: R.tan, S: R.S.slice(), T: R.T.slice(), mid: R.mid.clone(), at: R.at.clone(), aim: R.aim.clone(), off: R.off.clone(), up: R.up.clone(), eye: R.eye.clone(), quat: R.quat.clone() } : null;
  const then = shot.then != null && S[shot.then] ? S[shot.then] : null, kind = shot.kind === 'leap' && !shot.path ? 'shoulder' : shot.kind === 'impact' && !look ? 'shoulder' : shot.kind, PI = Math.PI, a0 = (shot.t0 / 7 | 0) & 1 ? PI : 0;
  // the sides it may be on: one, the other, above, below; and, for two suits, beside the pair on each of those
  const R4 = [0, PI, PI / 2, -PI / 2], tries = kind === 'leap' ? [...R4.map(a => ['leap', me, look, a0 + a, false]), ...R4.map(a => ['shoulder', me, look, a0 + a, false])] : look && kind !== 'impact' ? [...R4.map(a => [kind, on, look, a0 + a, false]), ...R4.map(a => [kind, on, look, a0 + a, true])] : R4.map(a => [kind, on, look, a0 + a, false]);
  R.path = shot.path || null;
  const set = i => {
    R.kind = tries[i][0]; R.on = tries[i][1]; R.look = tries[i][2]; R.roll = tries[i][3]; R.beside = tries[i][4];
    // (twice: the second with the view the level picture needs for the far suit)
    R.need = 0; pose(R, dt, true); if (R.need > R.tan) pose(R, dt, true); keepOff(R, me);
  };
  // the first try with nothing wrong, else the one with the least wrong (R.why says what, for whoever reads the rig)
  let best = 0, least = Infinity; R.why = null;
  for (let i = 0; i < tries.length; i++) {
    set(i); const why = !reelSees(R) || (R.kind === 'leap' && !leapClear(R)) ? 'hidden' : reelIntoLight(R) ? 'light' : reelBlocked(R, world) ? 'blocked' : reelWalled(R) ? 'wall' : (R.kind === 'impact' && !impactFits(R)) || (R.kind === 'leap' && R.reach < RIG.leap.reach) ? 'small' : R.kind !== 'leap' && !reelHolds(R) ? 'lost' : R.kind !== 'leap' && !reelWhole(R, me) ? 'edge' : R.tight ? 'tight' : null;
    // (a side that has the enemy but not the one to be hit after it is taken only when no side has both)
    const miss = !why && then && R.on === me && R.look && !inView(R, then), cost = Math.max(why ? FAULT[why] : 0, miss ? FAULT.next : 0);
    if (cost < least) { least = cost; best = i; } if (!why && !miss) break; if (why) R.why = (R.why ? R.why + ', ' : '') + R.kind + ' ' + why;
  }
  if (was && least > 0) { Object.assign(R, { kind: was.kind, on: was.on, roll: was.roll, beside: was.beside, tight: was.tight, path: was.path, zoom: was.zoom, farD: was.farD, tan: was.tan, S: was.S, T: was.T, look: S[shot.on] && S[shot.on] !== me ? S[shot.on] : null, cut: false, need: 0 }); for (const k of ['mid', 'at', 'aim', 'off', 'up', 'eye', 'quat']) R[k].copy(was[k]); pose(R, dt, false); keepOff(R, me); return R; }
  R.cutAt = world.tick; R.wallT = 0;
  if (R.kind !== tries[best][0] || R.on !== tries[best][1] || R.roll !== tries[best][3] || R.beside !== tries[best][4]) set(best);
  return R;
}
// the camera is never on top of the star, whoever its subject is: under RIG.near metres from it, it is moved straight out
function keepOff(R, me) { _c.subVectors(R.eye, posOf(me)); const d = _c.length(); if (d < RIG.near) { if (d < 0.01) _c.copy(R.off).normalize(); else _c.divideScalar(d); R.eye.copy(posOf(me)).addScaledVector(_c, RIG.near); pushClear(R.eye, RIG.clear); } }
// a suit's whole height is inside the action's part of the screen
function boxIn(R, s, m = 0) { reelProject(posOf(s), R, _pr); if (!_pr.front) return false; const h = reelSize(RIG.suit, _pr.depth, R) / 2, f = R.safe; return _pr.x - h * 0.4 >= f.x - m && _pr.x + h * 0.4 <= f.x + f.w + m && _pr.y - h >= f.y - m && _pr.y + h <= f.y + f.h + m; }
// the star is not cut by the screen's edge: its middle is on the screen, a third of its height from every edge
export function reelWhole(R, me) { reelProject(posOf(me), R, _pr); if (!_pr.front) return true; const h = reelSize(RIG.suit, _pr.depth, R) / 3; return _pr.x >= h * 0.5 && _pr.x <= R.view.w - h * 0.5 && _pr.y >= h && _pr.y <= R.view.h - h; }
// an impact's victim is big enough to be worth the cut, and whole inside the action's part of the screen
function impactFits(R) { reelProject(posOf(R.on), R, _pr); const K = RIG.impact.px; return _pr.front && reelSize(RIG.suit, _pr.depth, R) >= Math.min(K[0], K[1] * R.safe.h) && boxIn(R, R.on); }
const FAULT = { next: 0.5, tight: 0.7, edge: 0.8, lost: 1, small: 1.2, blocked: 1.5, wall: 1.7, light: 3, hidden: 4 };
