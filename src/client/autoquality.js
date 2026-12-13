// Auto quality's decisions, with no renderer, so tests can run them.
// Three slow seconds in a row step down. Fifteen smooth seconds in a row step up, unless the frame rate has already
// forced a step down this session: a phone that climbs too far comes back once and stays, so it can't oscillate or chase its own heat.
// 42 to 55 fps is neither, unless the display is known to be faster: then under 54 on a 60 Hz one is slow too (every few frames is shown twice, and that is the stutter a player calls lag).
// If a step for that bought nothing the picture is not what is slow, and no more is given up for it. A phone capped at 30 fps by a battery saver reads as slow: it steps down to Low and stays there.
export const SLOW_FPS = 42, SLOW_SECONDS = 3, SMOOTH_FPS = 55, SMOOTH_SECONDS = 15, TOP_LEVEL = 2;
// g: { level, lowStreak, highStreak, stepped }. Called once per measured second; fair says this second can show there is room to climb. Returns the step: -1, 0 or +1
// hz: the display's rate where it is known (displayHz), 0 where not
export const slowUnder = hz => Math.max(SLOW_FPS, 0.9 * Math.min(60, hz));
export function judgeFps(g, fps, fair = true, hz = 0) {
  if (fps < slowUnder(hz) && g.level > 0 && !(g.moot && fps >= SLOW_FPS)) {
    g.highStreak = 0; g.fineStreak = 0; if (++g.lowStreak < SLOW_SECONDS) return 0; g.lowStreak = 0;
    if (fps >= SLOW_FPS && g.before && fps < g.before * 1.05) { g.moot = true; return 0; }
    g.before = fps; g.stepped = true; return -1;
  }
  g.lowStreak = 0;
  // a good spell ends the comparison: what is slow after it is another thing (a heavier room), judged afresh
  if (fps < slowUnder(hz)) g.fineStreak = 0; else if ((g.fineStreak = (g.fineStreak || 0) + 1) >= SMOOTH_SECONDS) { g.before = 0; g.moot = false; }
  if (fps < SMOOTH_FPS || !fair || g.stepped || g.level >= TOP_LEVEL) { g.highStreak = 0; return 0; }
  if (++g.highStreak < SMOOTH_SECONDS) return 0; g.highStreak = 0; return 1;
}
// about 30 fps on any display: every 2nd frame at 60 Hz, every 4th at 120, and every frame on a phone already capped at 30, which alternating would halve again
export const drawAttract = sinceDraw => sinceDraw >= 28;
// What a step down gives up, cheapest to look at first: High draws at 0.85 and then 0.72 of its resolution, then Medium at that, then Low as Low is. q: { level, res }
export const RES_STEPS = [1, 0.85, 0.72];
export function stepDown({ level, res = 1 }) {
  const next = RES_STEPS.find(r => r < res - 1e-6);
  if (level === TOP_LEVEL && next) return { level, res: next };
  return level > 1 ? { level: level - 1, res } : { level: 0, res: 1 };
}
// The display's rate, from the shortest three frames in a row ever seen (one short gap is only a late frame's neighbour). feed(gap in seconds) returns the rate so far, 0 until there is one
export function displayHz() {
  let a = 0, b = 0, best = Infinity; return gap => { const sum = a + b + gap; if (a && b && gap > 0) best = Math.min(best, sum); a = b; b = gap; return best < Infinity ? 3 / best : 0; };
}
