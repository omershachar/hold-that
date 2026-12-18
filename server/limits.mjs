// What the server's per-address limits share: a sliding window of times, and the one way to answer with JSON.

// At most `max` things in any `ms` milliseconds for each key (an address, or one key for the whole server). `full(key)` says whether
// the window is full; `add(key)` records one more; `hit(key)` is both, refused or taken in one call. A key with nothing in the
// window is forgotten once the table is past 64 keys, so a flood of addresses cannot grow it for ever.
export function slidingWindow(max, ms) {
  const by = new Map();
  const recent = (key, now) => (by.get(key) || []).filter(t => now - t < ms);
  const sweep = now => { if (by.size > 64) for (const [k, ts] of by) if (!ts.some(t => now - t < ms)) by.delete(k); };
  const full = (key, now = Date.now()) => { sweep(now); return recent(key, now).length >= max; };
  const add = (key, now = Date.now()) => { const ts = recent(key, now); ts.push(now); by.set(key, ts); };
  return { full, add, hit(key, now = Date.now()) { if (full(key, now)) return false; add(key, now); return true; }, size: () => by.size };
}

// one JSON answer: `headers` are the caller's (its security headers, any CORS), the content type and no-store are always there
export function json(res, code, o, headers = {}) {
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers }); res.end(JSON.stringify(o));
}
