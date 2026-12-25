// The words in the green over a question: a headline and a line, in one size that holds everything the question might say
// (useFitWords). Questions and How sudoku works share it.
import type { RefObject } from 'react';
import type { Words } from '../../engine';
import { StageTitle } from './TeachParts';
import { lastTwo } from './stepView';
import type { Fit } from './useFitWords';
import './LessonPlayer.css';
import './AskStage.css';

const AskWords = ({ words: [head, line] }: { words: Words }) => (
  <>
    <h2>{head.replace(/\b(X|XY|XYZ|W|crossed)-(?=Wing|out)/g, '$1-\u2060')}</h2>
    {line ? <p>{lastTwo(line)}</p> : null}
  </>
);

export function AskSay({
  name,
  count = '',
  of,
  words,
  ever,
  fit,
  say,
  probe,
  every,
  all,
  headline,
}: {
  /** The screen's spoken title. */
  name: string;
  /** Said before the words: "Question 3 of 6". */
  count?: string;
  /** What the words belong to: a new one says its count again. */
  of: string;
  words: Words;
  /** Everything it might say, measured while there's no `fit`. */
  ever: readonly Words[];
  fit: Fit | null;
  say: RefObject<HTMLDivElement | null>;
  probe: RefObject<HTMLDivElement | null>;
  /** A round's: everything any of its questions might say, measured once, in `every`. */
  every?: RefObject<HTMLDivElement | null>;
  all?: readonly Words[];
  headline: RefObject<HTMLDivElement | null>;
}) {
  return (
    <div className={'teach-say' + (fit?.scroll ? ' is-long' : '')} ref={say}>
      <StageTitle name={name} />
      <div
        className="ask-words"
        aria-live="polite"
        tabIndex={-1}
        ref={headline}
        style={fit ? { fontSize: `${String(fit.size)}px` } : undefined}
      >
        {count ? <span className="sr-only" key={of}>{`${count}.`}</span> : null}
        {/* keyed, so new words arrive */}
        <div key={words.join('|')} className="ask-said">
          <AskWords words={words} />
        </div>
      </div>
      {fit ? null : (
        <div className="teach-probe" ref={probe} aria-hidden="true">
          {ever.map((w) => (
            <div key={w.join('|')} className="ask-words">
              <AskWords words={w} />
            </div>
          ))}
        </div>
      )}
      {!fit && all?.length ? (
        <div className="teach-probe" ref={every} aria-hidden="true">
          {all.map((w) => (
            <div key={w.join('|')} className="ask-words">
              <AskWords words={w} />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
