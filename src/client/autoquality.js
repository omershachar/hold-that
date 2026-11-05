// Auto quality's decisions, with no renderer, so tests can run them.
// Three slow seconds in a row step down. Fifteen smooth seconds in a row step up, unless the frame rate has already
// forced a step down this session: a phone that climbs too far comes back once and stays, so it can't oscillate or chase its own heat.
// 42 to 55 fps is neither. A phone capped at 30 fps by a battery saver reads as slow: it steps down to Low and stays there.
export const SLOW_FPS = 42, SLOW_SECONDS = 3, SMOOTH_FPS = 55, SMOOTH_SECONDS = 15, TOP_LEVEL = 2;
// g: { level, lowStreak, highStreak, stepped }. Called once per measured second; fair says this second can show there is room to climb. Returns the step: -1, 0 or +1
export function judgeFps(g, fps, fair = true) {
  if (fps < SLOW_FPS && g.level > 0) { g.highStreak = 0; if (++g.lowStreak < SLOW_SECONDS) return 0; g.lowStreak = 0; g.stepped = true; return -1; }
  g.lowStreak = 0;
  if (fps < SMOOTH_FPS || !fair || g.stepped || g.level >= TOP_LEVEL) { g.highStreak = 0; return 0; }
  if (++g.highStreak < SMOOTH_SECONDS) return 0; g.highStreak = 0; return 1;
}
// about 30 fps on any display: every 2nd frame at 60 Hz, every 4th at 120, and every frame on a phone already capped at 30, which alternating would halve again
export const drawAttract = sinceDraw => sinceDraw >= 28;
