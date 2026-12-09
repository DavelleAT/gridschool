// Service worker for the NEW app only (built from app/build/sw-template.js by app/build/sw-plugin.ts).
// Served at /gridschool/next/sw.js, so its scope can never be wider than /gridschool/next/: the live app at
// /gridschool/ is out of its reach. Its caches are gsnext-*, and it deletes gsnext-* only. (The live app's worker
// deletes gridschool-* only, so neither app can clear the other's cache.)
// Pages: network first, the saved copy when offline. Files: the saved copy first (they're content-hashed or
// versioned with this worker), network as a fallback.
const CACHE_PREFIX = 'gsnext-';
const CACHE = CACHE_PREFIX + '__VERSION__';
const FILES = __FILES__;
const NETWORK_TIMEOUT_MS = 4000;
const SCOPE = self.registration.scope;
const INDEX = new URL('./', SCOPE).href;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(new URL(f, SCOPE).href, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE)) return;
  if (req.mode === 'navigate') {
    e.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        try {
          const net = await Promise.race([
            fetch(req),
            new Promise((_, no) => setTimeout(() => no(new Error('slow')), NETWORK_TIMEOUT_MS)),
          ]);
          if (net.ok) return net;
          return (await cache.match(INDEX, { ignoreVary: true })) || net;
        } catch {
          return (await cache.match(INDEX, { ignoreVary: true })) || Response.error();
        }
      })(),
    );
    return;
  }
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const saved = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
      if (saved) return saved;
      const net = await fetch(req);
      if (net.ok) cache.put(req, net.clone());
      return net;
    })(),
  );
});
