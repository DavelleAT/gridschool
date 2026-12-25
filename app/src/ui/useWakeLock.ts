// The screen stays awake while a puzzle is open: a long think with no tap used to turn the phone off. The phone's own
// timer is back after five minutes without a tap, and whenever the puzzle is paused, finished, left or hidden. A browser
// without wake locks, or one that says no (low battery), changes nothing and nothing is said.
import { useEffect } from 'react';

const IDLE_MS = 5 * 60_000;

/** `on`: a puzzle is open, running and unfinished. */
export function useWakeLock(on: boolean): void {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let asking = false;
    let wanted = false;
    let idle = 0;

    const letGo = () => {
      wanted = false;
      window.clearTimeout(idle);
      const was = lock;
      lock = null;
      was?.release().catch(() => undefined);
    };
    const take = async () => {
      if (asking || (lock && !lock.released)) return;
      asking = true;
      try {
        const got = await navigator.wakeLock.request('screen');
        lock = got;
        // the puzzle was left, or hidden, while the browser was deciding
        if (!wanted) letGo();
      } catch {
        // refused: the next tap asks again
      }
      asking = false;
    };
    /** Someone is here: the five minutes start again. */
    const here = () => {
      if (document.hidden) return;
      wanted = true;
      window.clearTimeout(idle);
      idle = window.setTimeout(letGo, IDLE_MS);
      void take();
    };
    const onVisibility = () => {
      if (document.hidden) letGo();
      else here();
    };

    here();
    window.addEventListener('pointerdown', here, { passive: true });
    window.addEventListener('keydown', here);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      letGo();
      window.removeEventListener('pointerdown', here);
      window.removeEventListener('keydown', here);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [on]);
}
