// The parts of "What do you see?" around the board: a move's pattern, the words, and the end of a round.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { MOST_WORDS, isAhead, moveName, type Move, type SeeBoard, type Words } from '../../engine';
import { Button } from '../../ui/Button';
import { guardDoubleTap } from '../../ui/guard';
import { IconChevron } from '../../ui/icons';
import { StageTop } from '../../ui/ScreenHeader';
import { SkillPic } from '../../ui/SkillPic';
import { Stage } from '../../ui/stage/Stage';
import { keyAttr } from '../learn/lessonKeys';
import { lastTwo } from '../learn/stepView';
import { CloseLesson, StageTitle } from '../learn/TeachParts';
import { largestThatFits, type Fit } from '../learn/useFitWords';
import { ASKED, sizeMost, toToday } from './seeWords';

/** A move that was found, or that the app showed (`told`), and its board. */
export interface Got {
  at: SeeBoard;
  mv: Move;
  told: boolean;
}

export const MovePic = ({ mv }: { mv: Move }) =>
  isAhead(mv) ? (
    // a square, and the one it leads to
    <svg className="skill-pic" viewBox="-1 -1 50 50" aria-hidden="true">
      <rect x="1" y="17" width="14" height="14" rx="1.4" fill="currentColor" stroke="none" />
      <path d="M20 24h10M26 19l5 5-5 5" />
      <rect x="35" y="17.9" width="12.2" height="12.2" rx="1.4" />
    </svg>
  ) : (
    <SkillPic t={mv.t} />
  );

/** A question comes after its line, anything else before it. */
const Say = ({ words: [head, line] }: { words: Words }) => {
  const asks = head.endsWith('?');
  const why = line ? <p>{lastTwo(line)}</p> : null;
  return (
    <>
      {asks ? why : null}
      <h2>{head.replace(/\b(X|XY|XYZ|W)-Wing/g, '$1-\u2060Wing')}</h2>
      {asks ? null : why}
    </>
  );
};

/**
 * The words in the green. What it tells you has one size for the whole round (useFitWords, over MOST_WORDS), so the board
 * never moves; a question is as large as the same room allows.
 */
export function SeeSay({
  words,
  again,
  big,
  fit,
  say,
  probe,
  headline,
}: {
  words: Words;
  /** the same words once more */
  again: number;
  big: boolean;
  fit: Fit | null;
  say: RefObject<HTMLDivElement | null>;
  probe: RefObject<HTMLDivElement | null>;
  headline: RefObject<HTMLDivElement | null>;
}) {
  const asked = useRef<HTMLDivElement>(null);
  const [ask, setAsk] = useState<{ fit: Fit; size: number } | null>(null);
  const size = ask && ask.fit === fit ? ask.size : undefined;
  useLayoutEffect(() => {
    const area = say.current,
      copy = asked.current;
    if (!fit || !area || !copy) return;
    const cs = getComputedStyle(area);
    const room = area.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    setAsk({
      fit,
      size: largestThatFits(fit.size, Math.max(fit.size, sizeMost()), room, (px) => {
        copy.style.fontSize = `${String(px)}px`;
        return Math.ceil(Math.max(...Array.from(copy.children, (e) => (e as HTMLElement).offsetHeight)));
      }),
    });
  }, [fit, say]);
  const px = (big ? size : undefined) ?? fit?.size;
  return (
    <div className={'teach-say' + (fit?.scroll ? ' is-long' : '')} ref={say}>
      <StageTitle name="What do you see?" />
      <div
        className="ask-words"
        aria-live="polite"
        tabIndex={-1}
        ref={headline}
        style={px ? { fontSize: `${String(px)}px` } : undefined}
      >
        {/* keyed, so new words arrive */}
        <div key={`${words.join('|')}${String(again)}`} className="ask-said">
          <Say words={words} />
        </div>
      </div>
      {fit ? null : (
        <div className="teach-probe" ref={probe} aria-hidden="true">
          {MOST_WORDS.map((w) => (
            <div key={w.join('|')} className="ask-words">
              <Say words={w} />
            </div>
          ))}
        </div>
      )}
      {fit && size === undefined ? (
        <div className="teach-probe" ref={asked} aria-hidden="true">
          {ASKED.map((w) => (
            <div key={w.join('|')} className="ask-words">
              <Say words={w} />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** What you saw, by name, each of them a way back to its board (F4), and the long puzzle. `back`: the one just looked at. */
export function SeeEnd({
  got,
  back,
  onOpen,
  onLong,
}: {
  got: readonly Got[];
  back: Got | null;
  onOpen: (one: Got) => void;
  onLong: (() => void) | null;
}) {
  const from = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    from.current?.focus({ preventScroll: true });
  }, []);
  const tiles = (head: string, told: boolean) => {
    const list = got.filter((g) => g.told === told);
    return list.length ? (
      <section className={told ? 'see-end-told' : undefined}>
        <h2>{head}</h2>
        <ul>
          {list.map((one, k) => (
            <li key={k} style={{ animationDelay: `${String(k * 0.09)}s` }}>
              <button
                type="button"
                ref={one === back ? from : undefined}
                onClick={(e) => {
                  guardDoubleTap(e);
                  onOpen(one);
                }}
              >
                <MovePic mv={one.mv} />
                <span>{capital(moveName(one.mv))}</span>
                <IconChevron />
              </button>
            </li>
          ))}
        </ul>
      </section>
    ) : null;
  };
  return (
    <Stage className={'teach see-end' + (back ? ' is-back' : '')}>
      <div className="teach-field ui-field">
        <StageTop leading={<CloseLesson {...toToday} />} />
        <StageTitle name="What do you see?" />
        <div className="see-end-in">
          {tiles('You saw', false)}
          {tiles('You were shown', true)}
        </div>
      </div>
      <div className="teach-foot">
        <Button
          {...keyAttr('main')}
          onClick={(e) => {
            guardDoubleTap(e);
            (onLong ?? toToday.onClick)();
          }}
        >
          {onLong ? 'Solve one long puzzle' : 'Done'}
        </Button>
      </div>
    </Stage>
  );
}
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
