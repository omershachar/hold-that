// The folder of play moments: one JSON line a moment in journey-YYYY-MM-DD.jsonl, a file a day (UTC). A line carries the day, the time of day, the install's number, the
// visit's number, and the moment (src/net/journey.js). Never the address, never the browser's name: the caller hands this module nothing else.
// The folder has a cap: past it the oldest days are deleted, and when today alone is over it nothing more is kept until tomorrow.
import fs from 'node:fs';
import path from 'node:path';

const FILE = /^journey-\d{4}-\d{2}-\d{2}\.jsonl$/;

// opts.now: a clock for the tests
export function createJourneyLog(dir, { maxMb = 50, now = () => Date.now() } = {}) {
  const cap = Math.max(1, maxMb) * 1048576; let total = null, writes = 0;
  const files = () => { try { return fs.readdirSync(dir).filter(f => FILE.test(f)).sort(); } catch { return []; } };
  const size = f => { try { return fs.statSync(path.join(dir, f)).size; } catch { return 0; } };
  function trim(today) { // the oldest days first; today's file is never deleted by its own growth
    const all = files(); total = all.reduce((n, f) => n + size(f), 0);
    for (const f of all) { if (total <= cap || f === today) break; const s = size(f); try { fs.unlinkSync(path.join(dir, f)); total -= s; } catch { } }
  }
  return {
    // moments: cleanJourney's answer; true when kept, false when the folder is full
    keep({ inst, sid, ev }) {
      const t = new Date(now()), day = t.toISOString().slice(0, 10), at = t.toISOString().slice(11, 19), name = `journey-${day}.jsonl`;
      fs.mkdirSync(dir, { recursive: true });
      if (total === null || ++writes % 200 === 0) trim(name);
      const text = ev.map(e => JSON.stringify({ day, at, inst, sid, ...e }) + '\n').join('');
      if (total + text.length > cap) { trim(name); if (total + text.length > cap) return false; }
      fs.appendFileSync(path.join(dir, name), text); total += text.length; return true;
    },
    files, size: () => files().reduce((n, f) => n + size(f), 0),
  };
}
