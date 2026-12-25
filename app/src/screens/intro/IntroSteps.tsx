// Steps 1 to 9 of How sudoku works, on the lessons' own stage: the words in the green, the board, and under it a few
// numbers to pick from, then Back and Next. What each step asks and says is in introLogic.ts.
import { useEffect, useMemo, useRef, useState } from 'react';
import { cellName, type Words } from '../../engine';
import { useSettings } from '../../save';
import { navigate } from '../../shell/router';
import { useFieldTop } from '../../shell/theme';
import { Board, type BoardFlash, type BoardProps } from '../../ui/board/Board';
import { beamsOf, toggleNote, type Beam } from '../../ui/board/boardLogic';
import { Button } from '../../ui/Button';
import { feedback } from '../../ui/feedback';
import { guardDoubleTap } from '../../ui/guard';
import { IconBack, IconNotes } from '../../ui/icons';
import { StepMarkers } from '../../ui/Progress';
import { StageTop } from '../../ui/ScreenHeader';
import { Stage } from '../../ui/stage/Stage';
import { AskSay } from '../learn/AskSay';
import { CloseLesson } from '../learn/TeachParts';
import { tapSizes, useFitWords } from '../learn/useFitWords';
import { keep, kept } from './introKeep';
import {
  ASKS,
  GIVEN,
  INTRO_PARTS,
  INTRO_STEPS,
  MAYBE,
  NOTES,
  NOTES_CELL,
  NOTES_NEXT,
  PUZZLE,
  SOLUTION,
  clash,
  isAsk,
  type IntroStep,
} from './introLogic';
import { useNumberKeys } from './useNumberKeys';
import './IntroSteps.css';

const FULL: Words = [
  'Fill the grid with 1 to 9.',
  'A sudoku starts with empty squares. Fill them all and it looks like this.',
];
const RULE: Words = [
  'Every row, column and box gets 1 to 9, once each.',
  'A row goes across, a column goes down, and a box is 3 by 3. Tap any square.',
];

/** A headline of four lines stops growing sooner (the mock's .long). */
const longSizes: typeof tapSizes = (bigger, laptop) => {
  const [least, most] = tapSizes(bigger, laptop);
  return [least, laptop ? most : Math.max(least, most * 0.82)];
};

/** Where the player is in a step. A reload keeps it (introKeep). */
interface Place {
  done: boolean;
  /** the Notes key */
  on: boolean;
  /** the notes written so far (step 7) */
  notes: number[];
}
const opening = (step: IntroStep): Place => ({ done: false, on: step === 8, notes: [] });
const placeOf = (step: IntroStep): Place =>
  kept<Place>(step, (v) => typeof v.done === 'boolean' && Array.isArray(v.notes)) ?? opening(step);

/** Everything a step might say, so one size of words holds it all. */
function wordsEver(step: IntroStep): Words[] {
  if (step === 1) return [FULL];
  if (step === 2) return [RULE];
  if (step === 7) return [NOTES.off, NOTES.on, NOTES.done, NOTES.early];
  const ask = ASKS[step];
  return [
    ask.ask,
    ask.right,
    ...ask.picks.flatMap((n) => {
      const c = clash(ask, n);
      return c ? [c.words] : [];
    }),
    ...(step === 8 ? [NOTES.still, NOTES.late] : []),
  ];
}

export function IntroSteps({
  step,
  onClose,
  onSkip,
}: {
  step: IntroStep;
  onClose: () => void;
  onSkip: (() => void) | null;
}) {
  const [settings] = useSettings();
  useFieldTop();
  const [st, setSt] = useState(() => ({ step, place: placeOf(step) }));
  /** the last number tried, when it was wrong; or a number pressed with Notes the wrong way round */
  const [miss, setMiss] = useState<{ n: number } | 'notes' | null>(null);
  const [flash, setFlash] = useState<BoardFlash | null>(null);
  const [sel, setSel] = useState(40);
  if (st.step !== step) {
    setSt({ step, place: placeOf(step) });
    setMiss(null);
    setFlash(null);
  }
  const { place } = st;
  const { done, on } = place;
  useEffect(() => {
    // starting again from the top starts the steps again too
    if (step === 1) for (let k = 3; k < INTRO_STEPS; k++) keep(k, undefined);
  }, [step]);
  const put = (next: Place) => {
    setSt({ step, place: next });
    keep(step, next);
  };

  const headline = useRef<HTMLDivElement>(null);
  const { fit, say, probe, board } = useFitWords({ of: String(step), sizes: step === 2 ? longSizes : tapSizes });
  const ever = useMemo(() => wordsEver(step), [step]);

  // the number just picked has gone: the focus goes to Next
  const main = useRef<HTMLButtonElement>(null);
  const finish = () => {
    setMiss(null);
    window.requestAnimationFrame(() => {
      main.current?.focus({ preventScroll: true });
    });
  };

  const ask = isAsk(step) ? ASKS[step] : null;
  const press = (n: number) => {
    if (done) return;
    if (step === 7) {
      if (!MAYBE.includes(n)) return;
      if (!on) {
        setMiss('notes');
        return;
      }
      const notes = toggleNote(place.notes, n);
      const all = notes.length === MAYBE.length;
      feedback('place', { n });
      put({ ...place, notes, done: all });
      if (all) finish();
      return;
    }
    if (!ask) return;
    if (step === 8 && on) {
      setMiss('notes');
      return;
    }
    if (n === SOLUTION[ask.cell]) {
      feedback('right', { n });
      setFlash({ cell: ask.cell, kind: 'right', id: Date.now() });
      put({ ...place, done: true });
      finish();
    } else if (clash(ask, n)) {
      feedback('wrong', { n });
      setMiss({ n });
    }
  };
  useNumberKeys(press);
  const toggleNotes = () => {
    setMiss(null);
    put({ ...place, on: !on });
  };

  // ---------------------------------------------------------------- what it says and shows

  const wrong = ask && miss && miss !== 'notes' ? clash(ask, miss.n) : null;
  let words: Words;
  if (step === 1) words = FULL;
  else if (step === 2) words = RULE;
  else if (step === 7) words = done ? NOTES.done : miss === 'notes' ? NOTES.early : on ? NOTES.on : NOTES.off;
  else if (done) words = ASKS[step].right;
  else if (step === 8 && on) words = miss === 'notes' ? NOTES.late : NOTES.still;
  else words = wrong?.words ?? ASKS[step].ask;

  let shown: Pick<BoardProps, 'values' | 'given'> & Partial<BoardProps>;
  if (step === 1) shown = { values: SOLUTION, given: GIVEN, readOnly: true, label: 'A finished sudoku' };
  else if (step === 2)
    shown = {
      values: PUZZLE,
      given: GIVEN,
      selected: sel,
      onSelect: setSel,
      beams: beamsOf(sel).map((b, k) => ({ ...b, delay: k * 0.12 })),
      label: 'A sudoku. Tap a square to see its row, column and box.',
    };
  else if (!ask)
    shown = {
      values: NOTES.values,
      given: GIVEN,
      marks: { [NOTES_CELL]: 'open' },
      notes: at(NOTES_CELL, place.notes),
      readOnly: true,
      label: `Sudoku board. The pink square is ${cellName(NOTES_CELL)}${place.notes.length ? `, notes ${place.notes.join(' ')}` : ''}.`,
    };
  else {
    const beams: Beam[] = wrong
      ? [{ unit: wrong.unit, from: wrong.cell }]
      : ask.unit !== undefined
        ? [{ unit: ask.unit, from: ask.cell }]
        : done && step === 6
          ? beamsOf(ask.cell).map((b, k) => ({ ...b, delay: k * 0.1 }))
          : [];
    const n = String(SOLUTION[ask.cell]);
    shown = {
      readOnly: true,
      label:
        'Sudoku board. ' +
        (done
          ? `The ${n} is in ${cellName(ask.cell)}.`
          : `The pink square is ${cellName(ask.cell)}.` +
            (wrong ? ` The ${String(ask.values[wrong.cell])} it sees is in ${cellName(wrong.cell)}.` : '')),
      values: done ? ask.values.map((v, i) => (i === ask.cell ? (SOLUTION[i] ?? 0) : v)) : ask.values,
      given: ask.given.map((g, i) => g && i !== ask.cell),
      marks: {
        [ask.cell]: done ? 'right' : 'open',
        ...(step === 8 && done ? { [NOTES_CELL]: 'poof' as const } : {}),
      },
      awake: wrong ? [{ cell: wrong.cell, at: ask.cell }] : [],
      beams,
      ...(step === 8
        ? {
            notes: at(NOTES_CELL, MAYBE),
            noteMarks: done ? { [NOTES_CELL]: { [SOLUTION[NOTES_NEXT] ?? 0]: 'cut' as const } } : {},
          }
        : step === 9 && !done
          ? { notes: at(NOTES_CELL, [SOLUTION[NOTES_CELL] ?? 0]) }
          : {}),
    };
  }

  const picks = done ? null : step === 7 ? MAYBE : (ask?.picks ?? null);
  return (
    <Stage className="teach ask">
      <div className="teach-field ui-field">
        <StageTop
          leading={<CloseLesson label="Close How sudoku works" onClick={onClose} />}
          action={
            onSkip ? (
              <button type="button" className="ui-word-btn" aria-label="Skip How sudoku works" onClick={onSkip}>
                Skip
              </button>
            ) : null
          }
        >
          <StepMarkers
            steps={Array.from({ length: INTRO_STEPS }, (_, k) =>
              k + 1 < step ? 'done' : k + 1 === step ? 'now' : 'later',
            )}
            parts={INTRO_PARTS}
          />
        </StageTop>
        <AskSay
          name="How sudoku works"
          count={`Step ${String(step)} of ${String(INTRO_STEPS)}`}
          of={String(step)}
          words={words}
          ever={ever}
          fit={fit}
          say={say}
          probe={probe}
          headline={headline}
        />
      </div>
      <div className="stage-board" ref={board} style={fit?.board ? { width: `${String(fit.board)}px` } : undefined}>
        <Board
          highlightPeers={false}
          highlightSame={false}
          shapes={settings.colorBlindShapes}
          flash={flash}
          onDigit={press}
          {...(step === 1 ? { className: 'intro-fill' } : {})}
          {...shown}
        />
      </div>
      <div className="teach-foot">
        {picks ? (
          <>
            {step === 7 || step === 8 ? (
              <Button
                variant="quiet"
                haptic
                className="intro-notes"
                aria-pressed={on}
                icon={<IconNotes />}
                onClick={toggleNotes}
              >
                Notes
              </Button>
            ) : null}
            {picks.map((n) => (
              <Button
                key={n}
                variant="quiet"
                haptic
                className={'intro-pick' + (on ? ' is-note' : '')}
                aria-label={on ? `Note ${String(n)}` : String(n)}
                {...(step === 7 ? { 'aria-pressed': place.notes.includes(n) } : {})}
                onClick={() => {
                  press(n);
                }}
              >
                {n}
              </Button>
            ))}
          </>
        ) : (
          <>
            {step > 1 ? (
              <button
                type="button"
                className="teach-back"
                aria-label="Back"
                onClick={() => {
                  navigate('intro', String(step - 1));
                }}
              >
                <IconBack />
              </button>
            ) : null}
            <Button
              ref={main}
              onClick={(e) => {
                // the next step's numbers to pick from are in this place
                if (step > 1) guardDoubleTap(e);
                navigate('intro', String(step + 1));
              }}
            >
              {step === INTRO_STEPS - 1 ? 'Finish a puzzle' : 'Next'}
            </Button>
          </>
        )}
      </div>
    </Stage>
  );
}

const at = (cell: number, notes: readonly number[]) => PUZZLE.map((_, i) => (i === cell ? notes : []));
