// Something is on its way: nine squares that light up in turn, and a line. It waits a moment first, so a fast load shows
// nothing at all instead of a flash.
import { useEffect, useState, type CSSProperties } from 'react';
import './AppStates.css';

export function Waiting({ children, delay = 250 }: { children: string; delay?: number }) {
  const [show, setShow] = useState(delay === 0);
  useEffect(() => {
    if (delay === 0) return;
    const t = window.setTimeout(() => {
      setShow(true);
    }, delay);
    return () => {
      window.clearTimeout(t);
    };
  }, [delay]);
  if (!show) return null;
  return (
    <div className="state-waiting" aria-busy="true">
      <div className="state-waiting-box" aria-hidden="true">
        {Array.from({ length: 9 }, (_, k) => (
          <i key={k} style={{ '--k': k } as CSSProperties} />
        ))}
      </div>
      <p role="status">{children}</p>
    </div>
  );
}
