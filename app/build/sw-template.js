// Service worker for Gridschool (built from app/build/sw-template.js by app/build/sw-plugin.ts).
// Since the switch (plan step 8) it is /gridschool/sw.js, the old app's worker address: the browser sees a changed
// worker there, installs this one and it takes over the old app's scope (/gridschool/), open old tabs included.
// Caches: its own are gsapp-*. On activate it deletes its own older ones and the old app's (gridschool-*), nothing
// else: Cache Storage is shared by every site on davelleat.github.io. The retired preview's gsnext-* caches are left
// to the preview's own worker (next/sw.js clears them), and a rolled-back old app (gridschool-*) never deletes gsapp-*.
// Pages: network first, always checked with the server (no-cache: a page the browser kept from before the switch would
// ask for old files that are gone), the saved copy when offline. Files: the saved copy first (they're content-hashed
// or versioned with this worker), network as a fallback. /gridschool/next/ is the retired preview's: not handled.
const CACHE_PREFIX = 'gsapp-';
const OLD_APP_PREFIX = 'gridschool-';
const CACHE = CACHE_PREFIX + '__VERSION__';
const FILES = __FILES__;
const NETWORK_TIMEOUT_MS = 4000;
const SCOPE = self.registration.scope;
const ASSETS = new Set(FILES.map((f) => new URL(f, SCOPE).href));
const HASHED = new URL('./assets/', SCOPE).href;
const INDEX = new URL('./', SCOPE).href;
const RETIRED = new URL('./next/', SCOPE).href;

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // A quota failure must fail installation, leaving the current offline build intact.
      const save = (kept) =>
        cache.addAll([...ASSETS].map((url) => new Request(url, { cache: url.startsWith(HASHED) ? kept : 'reload' })));
      // The page has just downloaded most of these. A file with a hash in its name never changes, so the browser's own
      // copy will do; if one of those is bad (a page saved in its place), all of it comes from the server.
      const check = async () => {
        for (const url of ASSETS) {
          if (!url.startsWith(HASHED)) continue;
          const kind = (await cache.match(url))?.headers.get('content-type') ?? 'text/html';
          if (kind.includes('text/html')) throw new TypeError('a page, not ' + url);
        }
      };
      await save('default')
        .then(check)
        .catch(() => save('reload'));
      // Only the legacy app needs immediate takeover. Ordinary upgrades wait
      // until the last tab using the previous chunk names has closed.
      if ((await caches.keys()).some((key) => key.startsWith(OLD_APP_PREFIX))) await self.skipWaiting();
    })(),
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
    e.respondWith(
      (async () => {
        const fallback = () => caches.match(INDEX, { cacheName: CACHE, ignoreVary: true }).catch(() => undefined);
        try {
          const net = await Promise.race([
            fetch(new Request(req, { cache: 'no-cache' })),
            new Promise((_, no) => setTimeout(() => no(new Error('slow')), NETWORK_TIMEOUT_MS)),
          ]);
          if (net.ok || net.type === 'opaqueredirect') return net;
          return (await fallback()) || net;
        } catch {
          return (await fallback()) || Response.error();
        }
      })(),
    );
    return;
  }
  // A reload can fetch the next build's HTML before its worker takes over.
  // Read exact URLs from our precaches only. Never add runtime requests.
  if (!ASSETS.has(req.url)) {
    if (!self.registration.waiting) return;
    e.respondWith(
      (async () => {
        try {
          for (const name of await caches.keys()) {
            if (name === CACHE || !name.startsWith(CACHE_PREFIX)) continue;
            const saved = await caches.match(req, { cacheName: name, ignoreVary: true });
            if (saved) return saved;
          }
        } catch {
          // Cache Storage can be unavailable.
        }
        return fetch(req);
      })(),
    );
    return;
  }
  e.respondWith(
    caches
      .match(req, { cacheName: CACHE, ignoreVary: true })
      .catch(() => undefined)
      .then((saved) => saved || fetch(req)),
  );
});
