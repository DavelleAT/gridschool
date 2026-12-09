// The retired preview's worker. The new Gridschool was previewed at /gridschool/next/ (this worker's scope) until the
// switch (plan step 8); since then it is the app at /gridschool/. A browser that still has the preview's worker
// fetches this file at its next update check (a visit to /next/, or the app at /gridschool/ asking it to update) and
// installs it. It sends any open preview page to the same screen at /gridschool/, deletes the preview's own caches
// (gsnext-*; the app's are gsapp-*, the old app's gridschool-*) and unregisters itself.
// It never touches the save: a worker can't reach localStorage, and gsnext.* is the app's save at /gridschool/ now.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      await self.clients.claim();
      const app = new URL('../', self.registration.scope).href;
      for (const c of await self.clients.matchAll({ type: 'window' }))
        await c.navigate(app + new URL(c.url).hash).catch(() => undefined);
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('gsnext-')).map((k) => caches.delete(k)));
      await self.registration.unregister();
    })(),
  );
});
