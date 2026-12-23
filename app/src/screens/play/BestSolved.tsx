// A new best time (the Alive direction, section 3): the rare one, so it gets a shape of its own, no card, board or
// stat tiles. The old best rolls down to the new one, "beat 05:03" writes in like a pen, Pip does the move saved
// for this (the cap pops, a flip, a landing) and highlights the time in sun. Once per solve; with motion off it all
// just fades in.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { takeTitleFocus } from '../../shell/focus';
import { Button, LinkButton } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { IconClose } from '../../ui/icons';
import { motionOn } from '../../ui/motion';
import { LivePip } from '../../ui/pip/LivePip';
import { pip } from '../../ui/pip/pipBus';
import { todayHref } from '../links';
import { wholeSecs } from '../../engine';
import { clock, clockWords } from './model';

// the solves already celebrated in this visit: See results shows the end state
const shown = new Set<string>();

const SPRING = 'cubic-bezier(.3,1.25,.5,1)';

/** "42 seconds", "1 minute 5 seconds". */
function secondsWords(secs: number): string {
  const m = Math.floor(secs / 60),
    s = secs % 60;
  const word = (n: number, w: string) => `${String(n)} ${w}${n === 1 ? '' : 's'}`;
  return [m ? word(m, 'minute') : '', s || !m ? word(s, 'second') : ''].filter(Boolean).join(' ');
}

/** The time as columns of 0-9, each at its digit, so it can roll from the old best's. */
function BestClock({ time }: { time: string }) {
  return (
    <span className="play-best-clock" aria-hidden="true">
      {Array.from(time, (c, k) =>
        /\d/.test(c) ? (
          <span key={k} className="play-best-col">
            <span className="play-best-strip" data-d={c} style={{ transform: `translateY(-${c}em)` }}>
              {Array.from({ length: 10 }, (_, d) => (
                <span key={d}>{d}</span>
              ))}
            </span>
          </span>
        ) : (
          <span key={k}>{c}</span>
        ),
      )}
    </span>
  );
}

export interface BestSolvedProps {
  /** Which solve this is, so it plays once. */
  id: string;
  name: string;
  elapsed: number;
  /** The best it beat, in seconds. */
  was: number;
  mistakes: number;
  onClose: () => void;
  onNew: () => void;
}

export function BestSolved({ id, name, elapsed, was, mistakes, onClose, onNew }: BestSolvedProps) {
  const box = useRef<HTMLDivElement>(null);
  const time = clock(elapsed),
    before = clock(was * 1000);
  const by = was - wholeSecs(elapsed / 1000);
  const [first] = useState(() => !shown.has(id));
  // Pip watches the time roll, then cheers from its rare move on
  const [cheers, setCheers] = useState(!first);
  useEffect(takeTitleFocus, []);

  // Pip's rare move, as "beat ..." has been written
  useEffect(() => {
    shown.add(id);
    if (!first) return;
    const t = window.setTimeout(
      () => {
        setCheers(true);
        pip.react('best');
      },
      motionOn() ? 1500 : 200,
    );
    return () => {
      window.clearTimeout(t);
    };
  }, [first, id]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !first || typeof el.animate !== 'function') return;
    if (!motionOn()) {
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
      return;
    }
    const find = (s: string) => el.querySelector<HTMLElement>(s);
    // 1. the old best rolls down to the new one, digit by digit
    const olds = Array.from(before.padStart(time.length, ' '))
      .slice(-time.length)
      .filter((_, k) => /\d/.test(time[k] ?? ''));
    el.querySelectorAll<HTMLElement>('.play-best-strip').forEach((strip, k) => {
      const d = Number(olds[k]) || 0;
      strip.animate(
        [{ transform: `translateY(-${String(d)}em)` }, { transform: `translateY(-${strip.dataset.d ?? '0'}em)` }],
        { duration: 700, delay: 450 + k * 90, easing: SPRING, fill: 'backwards' },
      );
    });
    // muted while it's the old time, the page's ink as it rolls, then ink on the sun
    const root = getComputedStyle(document.documentElement);
    const v = (name: string) => root.getPropertyValue(name).trim();
    const muted = v('--muted'),
      ink = v('--ink');
    find('.play-best-clock')?.animate(
      [
        { color: muted },
        { color: muted, offset: 0.16 },
        { color: ink, offset: 0.26 },
        { color: ink, offset: 0.89 },
        { color: v('--ink-fixed') },
      ],
      { duration: 2800, fill: 'backwards' },
    );
    // 2. "beat 05:03" writes in, left to right, like a pen
    find('.play-best-beat span')?.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], {
      duration: 420,
      delay: 1100,
      easing: 'cubic-bezier(.4,.1,.4,1)',
      fill: 'backwards',
    });
    // 3 and 4. as Pip lands, the highlight runs under the time, and the line follows
    find('.play-best-hl')?.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
      duration: 380,
      delay: 2500,
      easing: 'cubic-bezier(.3,.6,.3,1)',
      fill: 'backwards',
    });
    find('.play-best-line')?.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 240,
      delay: 2700,
      fill: 'backwards',
    });
  }, [first, before, time]);

  return (
    <div className="play-solved play-newbest" ref={box}>
      <header className="play-head">
        <IconButton label="Close and see the board" onClick={onClose}>
          <IconClose />
        </IconButton>
        <span className="play-solved-kicker">{name} puzzle</span>
        <h1 id="screen-title" className="play-best-done" tabIndex={-1}>
          Solved!
        </h1>
      </header>
      <div
        className="play-best-time"
        role="group"
        aria-label={`Time ${clockWords(elapsed)}, a new best, beat ${before}`}
      >
        <span className="play-best-hl" aria-hidden="true" />
        <BestClock time={time} />
      </div>
      <p className="play-best-beat">
        <span>beat {before}</span>
      </p>
      <div className="play-best-pipline">
        <LivePip pose={cheers ? 'cheering' : 'idle'} size={96} />
        <p className="play-best-line">
          {by > 0 ? `${secondsWords(by)} faster than your best.` : `Your best ${name} time.`}
          {mistakes ? (
            <span className="play-solved-mistakes">
              {' '}
              {String(mistakes)} {mistakes === 1 ? 'mistake' : 'mistakes'}.
            </span>
          ) : null}
        </p>
      </div>
      <div className="play-solved-acts">
        <Button onClick={onNew}>New {name} puzzle</Button>
        <LinkButton variant="white" block={false} href={todayHref()}>
          Done
        </LinkButton>
      </div>
    </div>
  );
}
