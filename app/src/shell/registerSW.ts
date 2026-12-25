// Offline support. The worker is <base>sw.js (/gridschool/sw.js on Pages), the old app's worker address: since the
// switch (plan step 8) it replaces the old app's worker and clears its caches (see build/sw-template.js). Production
// builds only: in dev, Vite serves files the worker would go stale on.
import { firstScreen } from './lazyScreen';

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const base = import.meta.env.BASE_URL;
  window.addEventListener('load', () => {
    void firstScreen.then(() => {
      navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => {
        /* the app still works online without an offline cache */
      });
      retirePreview(`${base}next/`);
    });
  });
}

/**
 * The preview (until the switch at <base>next/) had its own worker. Ask it to update: its new version (public/next/
 * sw.js) clears the preview's caches and unregisters itself. Nothing happens for someone who never used the preview.
 */
function retirePreview(scope: string): void {
  navigator.serviceWorker
    .getRegistration(scope)
    .then((r) => {
      if (r && new URL(r.scope).pathname === scope) return r.update();
    })
    .catch(() => {
      /* it stays until the next visit */
    });
}
