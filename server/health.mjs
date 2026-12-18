// How the server is doing, for the host's status page: the time of a room step, the size of a snapshot, and the visits of the room timer that ran late.
// Fixed-size rings of numbers written in place: nothing is allocated in a tick, and nothing at all is made when the status page is off (createRooms gets no health).
// The window is the last STEPS steps and SNAPS snapshots the whole server made (about a minute for one room, less for many); the late visits cover the last LATE_VISITS visits, a minute at 120 a second.
export const STEPS = 4096, SNAPS = 1280, LATE_VISITS = 7200;

const quantile = (sorted, q) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)] : 0;
const r2 = n => Math.round(n * 100) / 100;

// one ring of numbers: put() overwrites the oldest; stats() is called only when the page asks, so its copy and sort cost nothing in a tick
function ring(size) {
  const a = new Float64Array(size); let i = 0, n = 0;
  return {
    put(v) { a[i] = v; i = (i + 1) % size; if (n < size) n++; },
    stats() {
      if (!n) return { samples: 0, avg: 0, p95: 0, max: 0 };
      const s = a.slice(0, n).sort(); let sum = 0; for (let k = 0; k < n; k++) sum += s[k];
      return { samples: n, avg: sum / n, p95: quantile(s, 0.95), max: s[n - 1] };
    },
  };
}

export function createHealth(intervalMs) {
  const steps = ring(STEPS), snaps = ring(SNAPS), late = new Uint8Array(LATE_VISITS);
  let visits = 0, li = 0, lastStart = 0, peakSoldiers = 0;
  return {
    step: ms => steps.put(ms),
    snapshot: bytes => snaps.put(bytes),
    // called at the start of each visit of the room timer with the time it started: late when it began more than one interval after it was due (the last start plus one interval)
    visit(now) {
      const isLate = lastStart > 0 && now - lastStart > 2 * intervalMs ? 1 : 0; lastStart = now;
      late[li] = isLate; li = (li + 1) % LATE_VISITS; if (visits < LATE_VISITS) visits++;
    },
    soldiers(n) { if (n > peakSoldiers) peakSoldiers = n; },
    // built when the page asks, never in the tick
    report() {
      const st = steps.stats(), sn = snaps.stats(); let lateCount = 0; for (let k = 0; k < visits; k++) lateCount += late[k];
      return {
        stepMs: { samples: st.samples, avg: r2(st.avg), p95: r2(st.p95), max: r2(st.max) },
        snapshotBytes: { samples: sn.samples, avg: Math.round(sn.avg), p95: Math.round(sn.p95) },
        lateVisits: { late: lateCount, of: visits, intervalMs: r2(intervalMs) },
        peakSoldiers,
      };
    },
  };
}
