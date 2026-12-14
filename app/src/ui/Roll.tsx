// A number that rolls when it changes (the timer, "n left"): the old digit slides out as the new one slides in,
// tabular figures, transform and opacity only. The leaving digit is drawn by CSS (data-old), so the element's text
// is always just the value. With motion off it fades.
import { useLayoutEffect, useRef } from 'react';
import { motionOn } from './motion';
import './Roll.css';

const TIMING = { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' };

function RollChar({ c }: { c: string }) {
  const now = useRef<HTMLSpanElement>(null);
  const old = useRef<HTMLSpanElement>(null);
  const prev = useRef(c);
  useLayoutEffect(() => {
    const from = prev.current;
    prev.current = c;
    const a = now.current,
      b = old.current;
    if (from === c || !a || !b || typeof a.animate !== 'function') return;
    if (!motionOn()) {
      a.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
      return;
    }
    // counting down, the new number comes from above
    const from100 = c < from ? -100 : 100;
    b.dataset.old = from;
    b.animate(
      [
        { transform: 'translateY(0)', opacity: 1 },
        { transform: `translateY(${String(-from100)}%)`, opacity: 0 },
      ],
      TIMING,
    ).onfinish = () => {
      delete b.dataset.old;
    };
    a.animate(
      [
        { transform: `translateY(${String(from100)}%)`, opacity: 0 },
        { transform: 'translateY(0)', opacity: 1 },
      ],
      TIMING,
    );
  }, [c]);
  return (
    <span className="roll-char">
      <span ref={now} className="roll-now">
        {c}
      </span>
      <span ref={old} className="roll-old" aria-hidden="true" />
    </span>
  );
}

export function Roll({ text }: { text: string }) {
  // keyed from the right, so the seconds stay the seconds when the clock grows an hour
  return (
    <span className="roll">
      {Array.from(text, (c, k) => (
        <RollChar key={text.length - k} c={c} />
      ))}
    </span>
  );
}
