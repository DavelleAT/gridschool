// The round end (the Alive direction, section 12): the results screen after a Practice round. The answers lead, as
// tilted number tiles (each opens its answer), the square itself colored for how it went (mint right first time, tang
// a later try, pink a hint) with a small key for the colors shown; then the engine's title and tally with Pip beside
// them as the narrator (the owner kept Pip; no stage, no stickers, no confetti); a card for what the round did for the
// skill, and the buttons pinned to the bottom (one sun button). A clean round with Use it still to do shows Today's Up
// next card, and its button is the way on.
import { useEffect, type CSSProperties, type ReactNode } from 'react';
import { roundSummary, type LessonProgress, type PracticeRound } from '../../engine';
import { announce, sayLines } from '../../ui/announce';
import { Pip } from '../../ui/pip/Pip';
import { HeroCard } from '../../ui/Card';
import { nameOf } from './model';
import { MasteredReplay } from './MasteredReplay';
import { SkillIcon } from './SkillIcon';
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
// each tile's color and what it says to a screen reader
const KIND: Record<TileKind, [string, string]> = {
  first: ['mint', 'right first time'],
  later: ['tang', 'right on a later try'],
  hint: ['pink', 'used a hint'],
  missed: ['tang', 'not right yet'],
};
// each tile's shape too, in its corner and in the key, so how it went never rests on color alone (D17): a tick right
// first time, a turn-back arrow a later try, a bulb a hint, a cross not right yet (tang, like a later try)
const SHAPE: Record<TileKind, ReactNode> = {
  first: TICK,
  later: svg(
    <>
      <path d="M5.5 9.5A7 7 0 1 1 5 14" />
      <path d="M4.5 4.5v5h5" />
    </>,
    3,
  ),
  hint: svg(
    <>
      <path d="M9 17.5h6M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z" />
    </>,
    2.6,
  ),
  missed: svg(<path d="M7 7l10 10M17 7L7 17" />, 3),
};
const STAR = svg(<path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.9l-5.3 2.7 1-5.8-4.2-4.1 5.9-.9z" />, 2.2);
const TARGET = svg(
  <>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3.5" />
  </>,
  2.4,
);
// the key under the tiles: only the colors the round shows, in this order
const KEY: Record<TileKind, string> = {
  first: 'right first time',
  later: 'on a later try',
  hint: 'with a hint',
  missed: 'not right yet',
};

export interface RoundEndProps {
  round: Pick<PracticeRound, 't' | 'plan' | 'hist' | 'clean' | 'wasMastered'>;
  lesson: LessonProgress;
  /** The buttons: the sun one first, then white. */
  actions: ReactNode;
  /** Opens one answer (an index into the round's answers). */
  onView: (i: number) => void;
  /** A level's check (audit E8, D9): the level's name. No mastery here, only how it went. */
  checkpoint?: string;
  /** A check taken to skip ahead (C3, "Start where?"): what it opened, said in the card instead. */
  verdict?: { passed: boolean; title: string; line: string };
  /** Go to Use it: given, a clean round with Use it puzzles left shows the Up next card with this as its button
   *  (the screen's actions then leave out their own "Next: Use it"). */
  onUseIt?: () => void;
}

export function RoundEnd({ round, lesson, actions, onView, checkpoint, verdict, onUseIt }: RoundEndProps) {
  const sum0 = roundSummary(round, lesson);
  const r0 = roundEnd(round, lesson);
  const allFirst = r0.first === r0.total;
  // a checkpoint has no mastery: all right first time cheers, anything else is good practice
  const r: typeof r0 = checkpoint
    ? {
        ...r0,
        state: allFirst || verdict?.passed ? 'clean' : 'sharp',
        pose: allFirst || verdict?.passed ? 'cheering' : 'idle',
        say: allFirst ? 'Nailed it!' : verdict?.passed ? 'You passed!' : 'Good practice!',
        left: 0,
      }
    : r0;
  // a checkpoint has no pass mark: just how many were right first time
  const sum = checkpoint
    ? { ...sum0, title: 'Checkpoint done', tally: `${String(r0.first)} of ${String(r0.total)} right first time` }
    : sum0;
  const kinds = (['first', 'later', 'hint', 'missed'] as const).filter((k) => r.tiles.some((x) => x.kind === k));
  const name = nameOf(round.t);
  const stage = (st: 'mastered' | 'clean' | 'again' | 'sharp') => 're-' + st;

  let card: ReactNode;
  let said: string;
  if (checkpoint && verdict) {
    said = `${verdict.title} ${verdict.line}`;
    card = (
      <div className="re-card re-card-tip">
        <span className="re-ic">{TARGET}</span>
        <p>
          <b>{verdict.title}</b> {verdict.line}
        </p>
      </div>
    );
  } else if (checkpoint) {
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
        <div className="re-replay">
          <MasteredReplay t={round.t} name={name} />
        </div>
      </div>
    );
  } else if (r.state === 'clean' && onUseIt && r.applyLeft > 0) {
    const left = r.applyLeft;
    said = sum.message;
    card = (
      <div className="re-next">
        <HeroCard
          glyph={<SkillIcon t={round.t} />}
          kicker={left === 1 ? 'Last step to master it' : 'Next step to master it'}
          name={left === 1 ? 'One Use it puzzle' : `${String(left)} Use it puzzles`}
          done={1}
          total={1 + left}
          action="Next: Use it"
          onClick={onUseIt}
        />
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
          <span>Pass a Practice round</span>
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
  } else if (r.state === 'again') {
    // the score line already says the pass mark: the card says only what's left (fix T12)
    const more = `${String(r.left)} more right first time to pass.`;
    said = r.hinted ? `${more} ${sum.message}` : more;
    card = (
      <div className="re-card re-card-tip">
        <span className="re-ic">{TARGET}</span>
        <p>
          <b>{more}</b>
          {r.hinted ? ` ${sum.message}` : ''}
        </p>
      </div>
    );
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
    announce(sayLines(sum.title, sum.tally, said));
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
      {/* the headline first (focus lands on it), Pip beside it as the narrator */}
      <div className="re-head">
        <div className="re-head-text">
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
        </div>
        <span className="re-pip">
          <Pip pose={r.pose} size={72} />
        </span>
      </div>
      <div
        className="re-tiles"
        role="group"
        aria-label="Your answers"
        style={{ '--n': r.tiles.length } as CSSProperties}
      >
        {r.tiles.map((x, i) => {
          const [c, what] = KIND[x.kind];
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
              <span className="re-tile-d" aria-hidden="true">
                {x.digit || i + 1}
              </span>
              <span className="re-tile-shape" data-kind={x.kind}>
                {SHAPE[x.kind]}
              </span>
            </button>
          );
        })}
      </div>
      <p className="re-key" aria-hidden="true">
        {kinds.map((k) => (
          <span key={k} style={{ '--c': `var(--${KIND[k][0]})` } as CSSProperties}>
            <i className="re-key-shape" data-kind={k}>
              {SHAPE[k]}
            </i>
            {KEY[k]}
          </span>
        ))}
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
