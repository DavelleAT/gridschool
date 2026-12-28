// The first sudoku, at the end of How sudoku works: a real puzzle's screen, with a few squares to go.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { notRight } from '../../engine';
import { solving } from '../../motion';
import { useSettings } from '../../save';
import { IconButton } from '../../ui/IconButton';
import { IconClose } from '../../ui/icons';
import { announce, placedLine } from '../../ui/announce';
import { Board, type BoardFlash } from '../../ui/board/Board';
import { clashWords, clashesOf, doneUnits, finishedNumbers, numbersOf, toggleNote } from '../../ui/board/boardLogic';
import { NumberPad } from '../../ui/board/NumberPad';
import { puzzleTools } from '../../ui/board/puzzleTools';
import { PuzzlePad } from '../../ui/board/Tools';
import { feedback } from '../../ui/feedback';
import { StageTop } from '../../ui/ScreenHeader';
import { SolvedStage } from '../../ui/stage/SolvedStage';
import { Stage } from '../../ui/stage/Stage';
import { StageSide } from '../../ui/stage/StageSide';
import { StageTitle } from '../learn/TeachParts';
import { lessonHref, todayHref } from '../links';
import { SoundOnce } from '../SoundOnce';
import { useNumberKeys } from './useNumberKeys';
import { isGrid, keep, kept } from './introKeep';
import { FIRST_GAPS, SOLUTION, firstSudoku, oneGapArea, sees } from './introLogic';

/** Its place in the intro, for what a reload keeps. */
const FIRST = 10;
const flashId = () => Date.now() + Math.random();

interface FirstState {
  values: number[];
  notes: number[][];
  wrong: number[];
}

/** What it says once every square is full and a number is wrong ('' until then). */
function fullWords(values: readonly number[]): string {
  const wrong = values.filter((v, i) => v !== SOLUTION[i]).length;
  return wrong && !values.includes(0) ? notRight(wrong) : '';
}

export function FirstSudoku({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const start = firstSudoku();
  // a reload keeps the digits and notes entered so far (fix T19); a solved board starts over
  const [st, setSt] = useState<FirstState>(
    () =>
      kept<FirstState>(FIRST, (v) => isGrid(v) && Array.isArray(v.wrong)) ?? {
        values: start.values,
        notes: start.values.map(() => []),
        wrong: [],
      },
  );
  useEffect(() => {
    keep(FIRST, FIRST_GAPS.every((i) => st.values[i] === SOLUTION[i]) ? undefined : st);
  }, [st]);
  const [past, setPast] = useState<FirstState[]>([]);
  const [future, setFuture] = useState<FirstState[]>([]);
  const [sel, setSel] = useState(-1);
  const [notesOn, setNotesOn] = useState(false);
  const [settings] = useSettings();
  const [flash, setFlash] = useState<BoardFlash | null>(null);
  // the row, column or box a hint points at, and how many times it was asked since the board changed: the first press
  // points, the second says the number (R2)
  const [look, setLook] = useState<{ unit: number; asked: number } | null>(null);
  const [words, setWords] = useState(() =>
    fullWords(st.values) ? '' : 'Finish this one. Tap a square, then a number.',
  );
  const [read, setRead] = useState('');
  const [last, setLast] = useState<number | null>(null);
  const say = (text: string) => {
    setWords(text);
    if (text) announce(text);
  };
  const clashOf = (values: readonly number[], i: number) => {
    const { by, lines } = clashesOf(values, i, (j) => values[j] === SOLUTION[j]);
    return { at: i, by, words: clashWords(values[i] ?? 0, lines, by.length) };
  };
  const pick = (i: number) => {
    setSel(i);
    setLook(null);
    setFlash(null);
    const d = st.values[i];
    say(d && d !== SOLUTION[i] ? clashOf(st.values, i).words : '');
  };
  const change = (n: FirstState) => {
    setPast((h) => [...h, st]);
    setFuture([]);
    setSt(n);
    setLook(null);
  };
  const digit = (d: number, typed = false) => {
    if (sel < 0) {
      say('Tap a square first.');
      return;
    }
    if (start.given[sel] || st.values[sel] === SOLUTION[sel]) {
      setFlash({ cell: sel, kind: 'wrong', id: flashId() });
      return;
    }
    if (notesOn) {
      if (st.values[sel]) return;
      change({ ...st, notes: st.notes.map((x, k) => (k === sel ? toggleNote(x, d) : x)) });
      setWords('');
      feedback('tap');
      return;
    }
    const values = st.values.map((v, k) => (k === sel ? d : v));
    const wrong = st.wrong.filter((k) => k !== sel);
    if (d !== SOLUTION[sel]) {
      change({ ...st, values, wrong: [...wrong, sel] });
      setFlash({ cell: sel, kind: 'wrong', id: flashId() });
      feedback('wrong', { n: d });
      say(clashOf(values, sel).words);
      return;
    }
    // a right number takes its note out of every square it sees, as in Play
    change({
      values,
      wrong,
      notes: st.notes.map((x, k) => (k === sel ? [] : sees(k, sel) ? x.filter((n) => n !== d) : x)),
    });
    setWords('');
    if (FIRST_GAPS.every((i) => values[i] === SOLUTION[i])) {
      solving(sel);
      setLast(sel);
      feedback('solved', { n: d });
      announce('Solved');
      onDone();
      return;
    }
    const units = doneUnits(values, sel, SOLUTION);
    setFlash({ cell: sel, kind: 'right', id: flashId(), sweep: units.flatMap((u) => u.cells) });
    feedback(units.length ? 'unit' : 'right', { n: d, row: numbersOf(values, units) });
    const full = fullWords(values);
    announce(placedLine(d, null) + (full ? `. ${full}` : ''));
    if (!typed) setSel(-1);
  };
  const erase = () => {
    if (sel < 0 || start.given[sel] || !(st.values[sel] || st.notes[sel]?.length)) return;
    change({
      values: st.values.map((v, k) => (k === sel ? 0 : v)),
      notes: st.notes.map((x, k) => (k === sel ? [] : x)),
      wrong: st.wrong.filter((k) => k !== sel),
    });
    setWords('');
  };
  const travel = (from: FirstState[], back: boolean) => {
    const to = from.at(-1);
    if (!to) return;
    (back ? setPast : setFuture)(from.slice(0, -1));
    (back ? setFuture : setPast)((h) => [...h, st]);
    setSt(to);
    setLook(null);
    setFlash(null);
    setWords('');
  };
  const hint = () => {
    setFlash(null);
    // a wrong number first
    const w = st.wrong.find((k) => st.values[k]);
    if (w !== undefined) {
      setSel(w);
      say('Fix this first. ' + clashOf(st.values, w).words);
      return;
    }
    const a = oneGapArea(st.values);
    if (!a) return;
    const asked = look?.unit === a.unit ? look.asked + 1 : 1;
    setSel(a.cell);
    setLook({ unit: a.unit, asked });
    say(
      asked > 1
        ? `It’s ${String(SOLUTION[a.cell] ?? 0)}: the one number this ${a.kind} is missing.`
        : `This ${a.kind} is missing just one number.`,
    );
  };
  useNumberKeys((d) => {
    digit(d, true);
  }, erase);
  if (last !== null)
    return (
      <SolvedStage
        values={st.values}
        given={start.given}
        last={last}
        sound={<SoundOnce n={st.values[last]} />}
        main={{ label: 'Start Scanning', href: lessonHref('scan') }}
        other={{ label: 'Today', href: todayHref() }}
      >
        <FocusedTitle>Solved</FocusedTitle>
      </SolvedStage>
    );
  const wrong = new Set(st.wrong);
  return (
    <Stage>
      <StageTitle name="Your first sudoku" />
      <StageTop
        leading={
          <IconButton label="Leave puzzle" onClick={onClose}>
            <IconClose />
          </IconButton>
        }
      />
      <Board
        values={st.values}
        given={start.given}
        notes={st.notes}
        wrong={wrong}
        clash={wrong.has(sel) ? clashOf(st.values, sel) : null}
        {...(look ? { beams: [{ unit: look.unit }], highlightPeers: false } : {})}
        selected={sel < 0 ? null : sel}
        onSelect={pick}
        onDigit={(d) => {
          digit(d, true);
        }}
        onErase={erase}
        flash={flash}
        slide
        label="Your first sudoku"
      />
      <StageSide words={words || fullWords(st.values)} read={read} onRead={setRead}>
        <PuzzlePad
          tools={puzzleTools({
            undo: () => {
              travel(past, true);
            },
            redo: () => {
              travel(future, false);
            },
            canUndo: !!past.length,
            canRedo: !!future.length,
            mode: notesOn ? 'notes' : 'off',
            setMode: (m) => {
              setNotesOn(m !== 'off');
            },
            hint: { onClick: hint },
          })}
        >
          <NumberPad
            mode={notesOn ? 'notes' : 'off'}
            finished={finishedNumbers(st.values, wrong)}
            dimFinished={!!settings.dimFinished}
            onDigit={digit}
            onErase={erase}
            eraseDisabled={sel < 0 || !!start.given[sel] || !(st.values[sel] || st.notes[sel]?.length)}
          />
        </PuzzlePad>
      </StageSide>
    </Stage>
  );
}

/** A screen's title that takes focus as it appears. */
function FocusedTitle({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <h1 id="screen-title" tabIndex={-1} ref={ref}>
      {children}
    </h1>
  );
}
