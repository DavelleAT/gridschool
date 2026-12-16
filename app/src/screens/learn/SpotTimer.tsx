// Spot practice's timer (fix T14): it counts up from 0, in a plain ring. Nothing happens at any time: it's there to
// get faster against your own best, with no penalty. An answered board shows where it stopped; one shown before a
// reload has no clock (a dash).
import { useEffect, useState } from 'react';
import { spotSecs, wholeSecs, type SpotRun } from '../../engine';

export function SpotTimer({ run }: { run: SpotRun }) {
  const running = !!run.t0 && run.stop === undefined && run.task.state === 'open';
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setNow(Date.now());
    }, 250);
    return () => {
      window.clearInterval(id);
    };
  }, [running]);

  const timed = !!run.t0 || run.stop !== undefined;
  // stopped, it shows the time as kept (the same number as a new best, A16)
  const n =
    run.stop !== undefined ? wholeSecs(run.stop) : Math.floor(spotSecs(run, run.t0 ? Math.max(now, run.t0) : now));
  return (
    <div
      className={'spot-timer' + (timed ? '' : ' is-off')}
      role="timer"
      aria-label={timed ? `${String(n)} ${n === 1 ? 'second' : 'seconds'}` : 'No clock on this board'}
    >
      <span className="spot-timer-n" aria-hidden="true">
        {/* "12s", so the ring reads as a clock (C35) */}
        {timed ? (
          <>
            {n}
            <small>s</small>
          </>
        ) : (
          '–'
        )}
      </span>
    </div>
  );
}

/** Your best time on this skill, under the question: "New best" when this board set it. */
export function SpotBest({ fast, best, first }: { fast: number | undefined; best: boolean; first: boolean }) {
  return (
    <>
      {/* the first Spot board ever: what the clock is for (fix T14) */}
      {first ? <p className="spot-why">Beat your time. Take as long as you need.</p> : null}
      {/* no line until there is a best to beat (Codex C8: less to read above the board) */}
      {fast ? (
        <p className="spot-best">
          {best ? 'New best: ' : 'Your best: '}
          {`${String(fast)} ${fast === 1 ? 'second' : 'seconds'}`}
        </p>
      ) : null}
    </>
  );
}
