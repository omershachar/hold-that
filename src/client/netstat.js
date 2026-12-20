// The network readout of a live online battle: what this page sees of its connection, measured over windows of NETSTAT_EVERY ms and
// sent to the server as one { t: 'netstat' } message a window (the shape is fixed: the server reads it as it is). No DOM here, so node --test runs it.
// Times are performance.now() milliseconds; the picture jump reads soldiers as the mirror holds them (pos, netPos, netVel, advT in seconds).
export const NETSTAT_EVERY = 2000;
// a jump longer than this is a teleport (a takeover, a respawn): advanceMirror snaps to it rather than gliding, and it is no sign of the connection
export const TELEPORT = 3;
const RTTS = 8; // round trips kept for the jitter: one comes back each ping, every 2 s

export const makeNetStat = (t0 = 0) => ({ t0, rtts: [], lastSnap: null, gapSum: 0, gapN: 0, gapMax: 0, jumpSum: 0, jumpN: 0, jumpMax: 0, frames: 0, cmds: 0, last: null });
export function noteRtt(st, ms) { if (!Number.isFinite(ms) || ms < 0) return; st.rtts.push(ms); if (st.rtts.length > RTTS) st.rtts.shift(); }
export function noteSnap(st, t) { if (st.lastSnap != null) { const g = t - st.lastSnap; st.gapSum += g; st.gapN++; if (g > st.gapMax) st.gapMax = g; } st.lastSnap = t; }
export function noteJump(st, d) { if (!(d >= 0) || d > TELEPORT) return; st.jumpSum += d; st.jumpN++; if (d > st.jumpMax) st.jumpMax = d; }
export const noteFrame = st => { st.frames++; };
export const noteCmd = st => { st.cmds++; };
// the mean absolute change from one round trip to the next
export function jitter(rtts) { if (rtts.length < 2) return 0; let s = 0; for (let i = 1; i < rtts.length; i++) s += Math.abs(rtts[i] - rtts[i - 1]); return s / (rtts.length - 1); }
export const due = (st, t) => t - st.t0 >= NETSTAT_EVERY;
const r = (x, d = 0) => { const k = 10 ** d; return Math.round(x * k) / k; };
// the window's numbers as the message, and a new window started at t. With no snapshot in the window the gap is the time since the last one: a stall shows as a stall
export function readStat(st, t) {
  const sec = Math.max(t - st.t0, 1) / 1000, since = st.lastSnap == null ? 0 : t - st.lastSnap, rtts = st.rtts;
  const m = { t: 'netstat', rtt: r(rtts.length ? rtts[rtts.length - 1] : 0), jit: r(jitter(rtts), 1), gap: r(st.gapN ? st.gapSum / st.gapN : since), gapMax: r(Math.max(st.gapMax, since > st.gapMax ? since : 0)),
    corr: r(st.jumpN ? st.jumpSum / st.jumpN : 0, 2), corrMax: r(st.jumpMax, 2), fps: r(st.frames / sec), hz: r(st.cmds / sec) };
  Object.assign(st, { t0: t, gapSum: 0, gapN: 0, gapMax: 0, jumpSum: 0, jumpN: 0, jumpMax: 0, frames: 0, cmds: 0, last: m }); return m;
}
// the picture jump. Before a snapshot lands: where each soldier other than skip would be drawn this instant (his drawn position carried on at
// his velocity since the last frame drew him, as advanceMirror would). After: how far that is from where the snapshot puts him now
export function drawnBefore(soldiers, skip, nowSec, out = []) {
  out.length = soldiers.length;
  for (let i = 0; i < soldiers.length; i++) { const m = soldiers[i]; if (m === skip || !m.netPos) { out[i] = null; continue; } const dt = m.advT ? Math.min(Math.max(nowSec - m.advT, 0), 0.1) : 0, v = m.netVel;
    out[i] = [m.pos.x + v.x * dt, m.pos.y + v.y * dt, m.pos.z + v.z * dt]; }
  return out;
}
export function jumpsAfter(st, soldiers, before) {
  for (let i = 0; i < soldiers.length; i++) { const b = before[i], m = soldiers[i]; if (!b || !m || !m.netPos) continue; const p = m.netPos; noteJump(st, Math.hypot(p.x - b[0], p.y - b[1], p.z - b[2])); }
}
