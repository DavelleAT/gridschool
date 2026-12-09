// Spot practice's timer ring (the live app's, js/spot.js; vision 2, 3.7): it counts down from your best time on
// this skill (30 seconds until you have one, never under 5), tang, then tomato with a small pop each second for
// the last 3. Running out does nothing: it rests at 0. Kind, not a test. An answered board shows where it stopped;
// one answered before a reload shows the full ring (no time kept).
import { useEffect, useState } from 'react';
import { spotSecs, type SpotRun } from '../../engine';

const R = 28;
const RING = 2 * Math.PI * R;

export function SpotTimer({ run }: { run: SpotRun }) {
  const running = !!run.t0 && run.stop === undefined && run.task.state === 'open';
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setNow(Date.now());
    }, 200);
    return () => {
      window.clearInterval(id);
    };
  }, [running]);

  const goal = run.goal;
  const left = run.t0 ? Math.max(0, goal - spotSecs(run, running ? Math.max(now, run.t0) : now)) : goal;
  const n = Math.ceil(left - 1e-6);
  const low = running && n > 0 && n <= 3;
  const out = n === 0;
  return (
    <div
      className={'spot-timer' + (low ? ' is-low' : '') + (out ? ' is-out' : '')}
      role="timer"
      aria-label={`${String(n)} ${n === 1 ? 'second' : 'seconds'} left`}
    >
      <svg viewBox="0 0 66 66" aria-hidden="true">
        <circle className="spot-timer-track" cx="33" cy="33" r={R} />
        <circle
          className="spot-timer-fill"
          cx="33"
          cy="33"
          r={R}
          strokeDasharray={RING.toFixed(1)}
          style={{ strokeDashoffset: (RING * (1 - left / goal)).toFixed(1) }}
        />
      </svg>
      {/* keyed by the second in the last three, so each one pops */}
      <span key={low ? n : 'n'} className={'spot-timer-n' + (low ? ' is-tick' : '')} aria-hidden="true">
        {n}
      </span>
    </div>
  );
}

/** Your best time on this skill, under the question: "New best" when this board set it. */
export function SpotBest({ fast, best }: { fast: number | undefined; best: boolean }) {
  return (
    <p className="spot-best">
      {best ? 'New best: ' : 'Your best: '}
      {fast ? `${String(fast)} ${fast === 1 ? 'second' : 'seconds'}` : 'none yet'}
    </p>
  );
}
