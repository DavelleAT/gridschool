import { useEffect, useState } from 'react';

/** The time Today was drawn for, moved on at local midnight and whenever the app comes back to the front (B13). */
export function useTodayClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      const t = new Date();
      // a new day draws Today again; the same day keeps the screen as it is
      setNow((was) => (was.toDateString() === t.toDateString() ? was : t));
      const midnight = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 0, 0, 1);
      window.clearTimeout(timer);
      timer = window.setTimeout(tick, Math.max(1000, midnight.getTime() - t.getTime()));
    };
    const back = () => {
      if (document.visibilityState === 'visible') tick();
    };
    tick();
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    window.addEventListener('pageshow', back);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('focus', back);
      window.removeEventListener('pageshow', back);
    };
  }, []);
  return now;
}
