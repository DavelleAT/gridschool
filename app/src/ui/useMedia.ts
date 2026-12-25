// Whether a media query matches, for the few things that change place in the page, not only their looks.
import { useCallback, useSyncExternalStore } from 'react';

const has = () => typeof window.matchMedia === 'function';

export function useMedia(query: string): boolean {
  const on = useCallback(
    (tell: () => void) => {
      const mq = has() ? window.matchMedia(query) : null;
      mq?.addEventListener('change', tell);
      return () => mq?.removeEventListener('change', tell);
    },
    [query],
  );
  return useSyncExternalStore(on, () => has() && window.matchMedia(query).matches);
}
