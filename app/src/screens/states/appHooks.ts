// The app-wide states' hooks and helpers (AppStates.tsx has the components).
import { useEffect, useSyncExternalStore } from 'react';
import { navigate, parseHash, type ScreenId } from '../../shell/router';
import { slideTab } from '../../shell/slide';

// ---------------------------------------------------------------- laptop keys

const TAB_KEYS: Partial<Record<string, ScreenId>> = { t: 'today', l: 'learn', p: 'play' };

const editable = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** T, L and P go to Today, Learn and Play (D-screens' laptop keys), where the tabs show. */
export function useTabKeys(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.repeat || editable(e.target)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const to = TAB_KEYS[e.key.toLowerCase()];
      if (to === undefined) return;
      e.preventDefault();
      slideTab(parseHash(window.location.hash).screen, to, () => {
        navigate(to);
      });
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [enabled]);
}

// ---------------------------------------------------------------- offline

function subscribeOnline(cb: () => void) {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
}
export const useOnline = (): boolean =>
  useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );

/** A short code for an error: LOAD-n when a screen's code couldn't load (a new version, or offline), APP-xxxx else. */
export function errorCode(e: unknown): string {
  const msg = e instanceof Error ? e.name + ': ' + e.message : String(e);
  if (
    /dynamically imported module|Importing a module script failed|Failed to fetch|ChunkLoadError|Unable to preload CSS/i.test(
      msg,
    )
  )
    return navigator.onLine ? 'LOAD-1' : 'LOAD-2';
  let h = 0;
  for (const ch of msg) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return 'APP-' + (h % 46656).toString(36).toUpperCase().padStart(3, '0');
}
