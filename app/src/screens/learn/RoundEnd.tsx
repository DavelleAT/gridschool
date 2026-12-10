// The round end (step7-design/round-end, owner approved 12/9): the results screen after a Practice round. Big Pip
// on a floor with a line, the engine's title and tally, one tile per question (each opens its answer), a card for
// what the round did for the skill, and the buttons pinned to the bottom (one sun button).
import { useEffect, type CSSProperties, type ReactNode } from 'react';
import { roundSummary, type LessonProgress, type PracticeRound } from '../../engine';
import { announce } from '../../ui/announce';
import { Pip } from '../../ui/pip/Pip';
import { Confetti } from '../Confetti';
import { nameOf } from './model';
import { roundEnd, type TileKind } from './roundEndModel';
import './roundend.css';

const svg = (d: ReactNode, w = 2.6) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={w}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {d}
  </svg>
);
const TICK = svg(<path d="M5 12.5l4.5 4.5L19 7.5" />, 3);
const KIND: Record<TileKind, [string, ReactNode, string]> = {
  first: ['mint', TICK, 'right first time'],
  later: [
    'tang',
    svg(
      <>
        <path d="M4 12a8 8 0 1 0 2.5-5.8" />
        <path d="M4 4.5V9h4.5" />
      </>,
    ),
    'right on a later try',
  ],
  hint: [
    'pink',
    svg(
      <>
        <path d="M9 18h6M10 21h4" />
        <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
      </>,
      2.2,
    ),
    'used a hint',
  ],
  missed: ['tang', svg(<path d="M6 12h12" />, 3), 'not right yet'],
};
const STAR = svg(<path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.9l-5.3 2.7 1-5.8-4.2-4.1 5.9-.9z" />, 2.2);
const TARGET = svg(
  <>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3.5" />
  </>,
  2.4,
);
// the sticker digits in the stage's corners: digit, color, side, inset, top (% of the stage, so they stay in it
// however short it gets), size, turn; clear of Pip's line and the headline (D13)
const STICKERS: [number, string, 'left' | 'right', number, number, number, number][] = [
  [7, 'sun', 'left', 18, 8, 44, -10],
  [2, 'pink', 'left', 6, 60, 38, 8],
  [5, 'blue', 'right', 30, 50, 32, -6],
];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export interface RoundEndProps {
  round: Pick<PracticeRound, 't' | 'plan' | 'hist' | 'clean' | 'wasMastered'>;
  lesson: LessonProgress;
  /** The buttons: the sun one first, then white. */
  actions: ReactNode;
  /** Opens one answer (an index into the round's answers). */
  onView: (i: number) => void;
  /** A "Putting it together" checkpoint (audit E8): the level's name. No mastery here, only how it went. */
  checkpoint?: string;
}

export function RoundEnd({ round, lesson, actions, onView, checkpoint }: RoundEndProps) {
  const sum0 = roundSummary(round, lesson);
  const r0 = roundEnd(round, lesson);
  const allFirst = r0.first === r0.total;
  // a checkpoint has no mastery: all right first time cheers, anything else is good practice
  const r: typeof r0 = checkpoint
    ? {
        ...r0,
        state: allFirst ? 'clean' : 'sharp',
        pose: allFirst ? 'cheering' : 'idle',
        say: allFirst ? 'Nailed it!' : 'Good practice!',
        meter: null,
      }
    : r0;
  const sum = checkpoint ? { ...sum0, title: 'Checkpoint done' } : sum0;
  const counts = checkpoint
    ? allFirst
    : r.state === 'mastered' || r.state === 'clean' || (r.state === 'sharp' && !!round.clean);
  const name = nameOf(round.t);
  const used = [...new Set(r.tiles.map((x) => x.kind))];
  const stage = (st: 'mastered' | 'clean' | 'again' | 'sharp') => 're-' + st;

  let card: ReactNode;
  let said: string;
  if (checkpoint) {
    const line = allFirst
      ? `You can put the ${checkpoint} skills together.`
      : `Tap an answer above to see it again. Every skill can be practiced again from your path.`;
    said = line;
    card = (
      <div className="re-card re-card-tip">
        <span className="re-ic">{TARGET}</span>
        <p>
          <b>{allFirst ? 'All right first time.' : `${checkpoint} checkpoint done.`}</b> {line}
        </p>
      </div>
    );
  } else if (r.state === 'mastered') {
    said = `Skill mastered. ${name} will come back in Keep sharp now and then.`;
    card = (
      <div className="re-card re-card-mastered">
        <span className="re-ic">{STAR}</span>
        <p>
          <b>Skill mastered.</b> {name} will come back in Keep sharp now and then.
        </p>
      </div>
    );
  } else if (r.state === 'clean') {
    const left = r.applyLeft;
    said = sum.message;
    card = (
      <div className="re-card re-card-steps">
        <p className="re-card-h">{sum.message}</p>
        <p className="re-step is-ok">
          <span className="re-tk">{TICK}</span>
          <span>A clean Practice round</span>
          <span className="re-done">Done</span>
        </p>
        {left > 0 ? (
          <p className="re-step">
            <span className="re-tk" />
            <span>
              Solve {left} {left === 1 ? 'puzzle' : 'puzzles'} in Use it
            </span>
          </p>
        ) : null}
      </div>
    );
  } else if (r.state === 'again' && r.meter) {
    const { on, of, left } = r.meter;
    said = `To count it, get ${String(of)} right first time. ${String(on)} of ${String(of)}.`;
    card = (
      <div className="re-card re-card-steps">
        <p className="re-card-h">To count it, get {of} right first time.</p>
        <div className="re-meter" role="img" aria-label={`${String(on)} of ${String(of)} right first time`}>
          {Array.from({ length: of }, (_, k) => (
            <span
              key={k}
              className={k < on ? 'is-on' : k === on ? 'is-next' : undefined}
              style={{ '--i': k } as CSSProperties}
            />
          ))}
        </div>
        <p className="re-goal">
          <span>
            {on} of {of}
          </span>
          {left > 0 ? <b>{left} to go</b> : null}
        </p>
      </div>
    );
    if (r.hinted) said += ' ' + sum.message;
    else said += ` ${String(left)} to go.`;
  } else {
    said = `Nice round. ${name} stays sharp.`;
    card = (
      <div className="re-card re-card-tip">
        <span className="re-ic">{TARGET}</span>
        <p>
          <b>Nice round.</b> {name} stays sharp.
        </p>
      </div>
    );
  }

  useEffect(() => {
    announce(`${sum.title} ${sum.tally}. ${said}`);
    // once, as the round end opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const title = sum.title.startsWith('Clean ') ? (
    <>
      <span className="re-mk">Clean</span> {sum.title.slice(6)}
    </>
  ) : (
    sum.title
  );
  const tally = /^(\d+ of \d+)(.*)$/.exec(sum.tally);

  return (
    <div className={'re ' + stage(r.state)}>
      <div className="re-stage">
        {counts ? <Confetti seed={round.hist.length} /> : null}
        {counts
          ? STICKERS.map(([d, c, side, x, top, size, turn], k) => (
              <span
                key={d}
                className={`re-st re-st-${String(d)}`}
                aria-hidden="true"
                style={
                  {
                    [side]: x,
                    top: `${String(top)}%`,
                    '--s': `${String(size)}px`,
                    '--c': `var(--${c})`,
                    '--cd': `var(--${c}-d)`,
                    rotate: `${String(turn)}deg`,
                    '--d': `${String(300 + k * 80)}ms`,
                  } as CSSProperties
                }
              >
                {d}
              </span>
            ))
          : null}
        <span className="re-floor" />
        <span className="re-pip">
          <Pip pose={r.pose} size={176} />
        </span>
        <p className="re-say" aria-hidden="true">
          {r.say}
        </p>
      </div>
      <h1 className="re-hx" id="screen-title" tabIndex={-1}>
        {title}
      </h1>
      <p className="re-tally">
        {tally ? (
          <>
            <b>{tally[1]}</b>
            {tally[2]}.
          </>
        ) : (
          sum.tally + '.'
        )}
      </p>
      <div
        className="re-tiles"
        role="group"
        aria-label="Your answers"
        style={{ '--n': r.tiles.length } as CSSProperties}
      >
        {r.tiles.map((x, i) => {
          const [c, ic, what] = KIND[x.kind];
          return (
            <button
              key={i}
              type="button"
              className="re-tile"
              style={
                { '--c': `var(--${c})`, '--cd': `var(--${c}-d)`, '--d': `${String(200 + i * 50)}ms` } as CSSProperties
              }
              aria-label={`Question ${String(i + 1)}, ${what}. See your answer.`}
              onClick={() => {
                onView(x.view);
              }}
            >
              {ic}
            </button>
          );
        })}
      </div>
      <p className="re-key">
        {used.map((k) => {
          const c = KIND[k][0];
          return (
            <span key={k} style={{ '--c': `var(--${c})`, '--cd': `var(--${c}-d)` } as CSSProperties}>
              <i aria-hidden="true" />
              {cap(KIND[k][2])}
            </span>
          );
        })}
      </p>
      {card}
      <div className="re-act">
        {actions}
        {round.hist.length ? (
          <button
            type="button"
            className="re-look"
            onClick={() => {
              onView(0);
            }}
          >
            See your answers
          </button>
        ) : null}
      </div>
    </div>
  );
}
