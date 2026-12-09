// Offline support for the new app only. The worker file sits at <base>sw.js (/gridschool/next/sw.js on Pages), so
// the browser caps its scope at /gridschool/next/: it can never control the live app at /gridschool/. Its caches
// are named gsnext-*, which the live app's worker (it clears gridschool-* only) never deletes, and it clears
// gsnext-* only. Production builds only: in dev, Vite serves files the worker would go stale on.
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const base = import.meta.env.BASE_URL;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => {
      /* the app still works online without an offline cache */
    });
  });
}
