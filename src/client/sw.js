// Offline play. The build (vite.config.js) fills in the version and the file list below with every file of
// this build, so a first visit installs the whole game and later visits start with no network. Each build gets
// its own cache; the old one is dropped once the new one is complete. Multiplayer, the server's API and
// diagnostics never go through the cache.
const VERSION = '__VERSION__', FILES = __PRECACHE__, CACHE = `hold-that-${VERSION}`;
const scoped = f => new URL(f, self.registration.scope).href;
// an old build's cache, dropped once this one is in: this worker's own name before, and the game's old name ('battleroom-', to v0.21.0). Nothing else:
// Voice orders keeps its speech model in a cache of its own (holdthat-voice, voicemodel.js) that outlives every release (test/sw.test.mjs)
const stale = k => (k.startsWith('hold-that-') || k.startsWith('battleroom-')) && k !== CACHE;
self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(['./', ...FILES].map(scoped));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  // 'battleroom-': the caches a worker made under the game's old name (to v0.21.0). Named here so a browser that holds one drops it
  const old = (await caches.keys()).filter(stale); for (const k of old) await caches.delete(k);
  await self.clients.claim();
  // this replaced an older copy: every open tab is still running it, and would stay on it until a reload. The worker never reloads a tab itself, it may be
  // mid-battle or in a room: it tells the page, and the page reloads when the player is on the title or a menu (reloadOk in updatenote.js)
  if (old.length) for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ t: 'updated', version: VERSION });
})()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (/\/(ws|api|log|logs|healthz)(\/|$)/.test(url.pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // fingerprinted files never change: cache first. The page itself: network first, so an update shows up
    if (url.pathname.includes('/assets/')) { const hit = await cache.match(e.request); if (hit) return hit; }
    try {
      const res = await fetch(e.request);
      if (res.ok && url.pathname.includes('/assets/')) cache.put(e.request, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await cache.match(scoped('./')));
      if (hit) return hit; throw err;
    }
  })());
});
