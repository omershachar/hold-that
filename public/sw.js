// Offline play: the page and its assets are cached as they load, so the single-player game starts without a
// network once it has been opened once. Fingerprinted assets are immutable (cache first); the page itself
// is fetched fresh when possible (network first) so an update shows up. Multiplayer, the server's API and
// diagnostics never go through the cache.
const CACHE = 'battleroom-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (/\/(ws|api|log|logs|healthz)(\/|$)/.test(url.pathname)) return;
  const immutable = url.pathname.includes('/assets/');
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (immutable) { const hit = await cache.match(e.request); if (hit) return hit; }
    try {
      const res = await fetch(e.request);
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await cache.match(new URL('./', self.registration.scope).href));
      if (hit) return hit; throw err;
    }
  })());
});
