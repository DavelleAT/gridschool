// Service worker for Gridschool (built from app/build/sw-template.js by app/build/sw-plugin.ts).
// Since the switch (plan step 8) it is /gridschool/sw.js, the old app's worker address: the browser sees a changed
// worker there, installs this one and it takes over the old app's scope (/gridschool/), open old tabs included.
// Caches: its own are gsapp-*. On activate it deletes its own older ones and the old app's (gridschool-*), nothing
// else: Cache Storage is shared by every site on davelleat.github.io. The retired preview's gsnext-* caches are left
// to the preview's own worker (next/sw.js clears them), and a rolled-back old app (gridschool-*) never deletes gsapp-*.
// Pages: network first, always checked with the server (no-cache: a page the browser kept from before the switch would
// ask for old files that are gone), the saved copy when offline. Each page load also checks the other page address
// (./ and ./index.html) with the server, so the browser's HTTP cache holds what the server has now at both: a
// rolled-back old worker precaches both through that cache, and must find the old app's page at both, not this one's
// (switch review (c)). The install fetches with no-store, so it leaves nothing of its own there either. Files: the saved copy first (they're content-hashed
// or versioned with this worker), network as a fallback. /gridschool/next/ is the retired preview's: not handled.
const CACHE_PREFIX = 'gsapp-';
const OLD_APP_PREFIX = 'gridschool-';
const CACHE = CACHE_PREFIX + '__VERSION__';
const FILES = __FILES__;
const NETWORK_TIMEOUT_MS = 4000;
const SCOPE = self.registration.scope;
const INDEX = new URL('./', SCOPE).href;
/** the two addresses of the page (the old worker precaches both) */
const PAGES = [INDEX, new URL('./index.html', SCOPE).href];
const RETIRED = new URL('./next/', SCOPE).href;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(new URL(f, SCOPE).href, { cache: 'no-store' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => (k.startsWith(CACHE_PREFIX) && k !== CACHE) || k.startsWith(OLD_APP_PREFIX))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE) || req.url.startsWith(RETIRED)) return;
  if (req.mode === 'navigate') {
    const here = req.url.replace(/[?#].*$/, '');
    e.waitUntil(
      Promise.all(PAGES.filter((u) => u !== here).map((u) => fetch(u, { cache: 'no-cache' }).catch(() => null))),
    );
    e.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        try {
          const net = await Promise.race([
            fetch(new Request(req, { cache: 'no-cache' })),
            new Promise((_, no) => setTimeout(() => no(new Error('slow')), NETWORK_TIMEOUT_MS)),
          ]);
          if (net.ok || net.type === 'opaqueredirect') return net;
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
