// Spot's clock: the seconds, top right, and nine squares under the words that fill as you get close to your best time at
// this speed. It counts up and nothing happens at any time. It stops while the app is hidden (SpotStream), and a board
// already shown before a reload has none, since nobody knows when it started.
import { useEffect, useState } from 'react';
import { spotSecs, wholeSecs, type SpotRun } from '../../engine';
import { secsSay } from './spotTime';
import './SpotClock.css';

/** With no best yet, the squares fill in this many seconds (the mock's). */
const FIRST_GOAL = 45;
const SQUARES = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Whole seconds so far, or the time as it's kept once the board is answered. */
function useSecs(run: SpotRun): number {
  const { t0, stop } = run;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!t0 || stop !== undefined) return;
    const whole = (t: number) => Math.floor((t - t0) / 1000);
    // four times a second, so a second never comes late; it's drawn again only when the number changes
    const id = window.setInterval(() => {
      if (!document.hidden) setNow((was) => (whole(Date.now()) === whole(was) ? was : Date.now()));
    }, 250);
    return () => {
      window.clearInterval(id);
    };
  }, [t0, stop]);
  return stop !== undefined ? wholeSecs(stop) : Math.max(0, Math.floor(spotSecs(run, now)));
}

export function SpotClock({ run }: { run: SpotRun }) {
  const secs = useSecs(run);
  return (
    <span className="spot-clock" role="timer">
      {secsSay(secs)}
    </span>
  );
}

export function SpotPace({ run, best }: { run: SpotRun; best: number | undefined }) {
  const secs = useSecs(run);
  return (
    <div className="spot-pace" aria-hidden="true">
      {SQUARES.map((k) => (
        <i key={k} className={secs >= ((best ?? FIRST_GOAL) * k) / 9 ? 'is-on' : undefined} />
      ))}
    </div>
  );
}
