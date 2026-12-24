// The beginner intro, "How sudoku works": six short screens, each with Back, the step dots and
// "I know the rules" (Skip). Hands-on parts are checked with the engine (introLogic.ts). Finishing screen 6, or
// skipping, records it in the save, so Today shows Up next instead of the intro.
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { markIntro, useSaveActions } from '../../save';
import { isGrid, keep, kept } from './introKeep';
import { useRoute } from '../../shell/router';
import { feedback } from '../../ui/feedback';
import { Button, type ButtonProps } from '../../ui/Button';
import { Chip } from '../../ui/Chip';
import { IconButton } from '../../ui/IconButton';
import { IconBack, IconClose, IconHint, IconNotes, IconUndo } from '../../ui/icons';
import { motionOn } from '../../ui/motion';
import { Board, type BoardFlash } from '../../ui/board/Board';
import {
  clashSegments,
  clashWords,
  clashesOf,
  doneUnits,
  finishedNumbers,
  toggleNote,
  type CellMark,
} from '../../ui/board/boardLogic';
import { NumberPad } from '../../ui/board/NumberPad';
import { puzzleTools } from '../../ui/board/puzzleTools';
import { PuzzlePad, ToolRow } from '../../ui/board/Tools';
import { StageTop } from '../../ui/ScreenHeader';
import { SolvedStage } from '../../ui/stage/SolvedStage';
import { Stage } from '../../ui/stage/Stage';
import { StageSide } from '../../ui/stage/StageSide';
import { announce, placedLine } from '../../ui/announce';
import { StepMarkers } from '../../ui/Progress';
import { useToast } from '../../ui/useToast';
import { introHref, learnHref, lessonHref, todayHref, welcomeHref } from '../links';
import {
  FIRST_GAPS,
  NOTES_CELL,
  NOTES_NEXT,
  RULE_BOX,
  RULE_COL,
  RULE_ROW,
  SEES_CELL,
  SOLUTION,
  couldBe,
  firstSudoku,
  midGame,
  notesGame,
  missingFrom,
  oneGapArea,
  placeOf,
  rowLeaves,
  sees,
  seenIn,
  solvedGrid,
  unitsOf,
} from './introLogic';
import './IntroScreen.css';

type Step = 1 | 2 | 3 | 4 | 5 | 6;
type Marks = Partial<Record<number, CellMark | CellMark[]>>;
const STEP_TITLES: Record<Step, string> = {
  1: 'What sudoku is',
  2: 'Rows, columns and boxes',
  3: 'The one rule',
  4: 'A square follows all three',
  5: 'Notes',
  6: 'Your first sudoku',
};
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const go = (href: string) => {
  window.location.hash = href;
};
const later = (ms: number, f: () => void) => window.setTimeout(f, motionOn() ? ms : 0);
const flashId = () => Date.now() + Math.random();

/** Next, in the place of the keys that just finished the step: focus goes to it, as the key pressed has gone. Not
 *  when the step opens already done (a revisit): focus is the page's then. */
function NextButton({ focus, ...props }: ButtonProps & { focus: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);
  return <Button ref={ref} {...props} />;
}

/** Number keys on a laptop work wherever focus is in the step (on Notes, Undo, a key), as in Play (B18): a digit goes
 *  to the selected square, Backspace or Delete erases. The board handles its own keys when it has focus. */
function useNumberKeys(onDigit: (d: number) => void, onErase: () => void) {
  const keys = useRef({ onDigit, onErase });
  useEffect(() => {
    keys.current = { onDigit, onErase };
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [role="dialog"], [role="grid"]')) return;
      if (/^[1-9]$/.test(e.key)) {
        e.preventDefault();
        keys.current.onDigit(Number(e.key));
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        keys.current.onErase();
      }
    };
    document.addEventListener('keydown', on);
    return () => {
      document.removeEventListener('keydown', on);
    };
  }, []);
}

// ---------------------------------------------------------------- the frame

function Top({ step, onSkip }: { step: Step; onSkip: () => void }) {
  const back = step === 1 ? welcomeHref() : introHref((step - 1) as Step);
  return (
    <div className="intro-top">
      <IconButton label="Back" href={back}>
        <IconBack />
      </IconButton>
      <div className="intro-steps">
        <StepMarkers
          steps={[1, 2, 3, 4, 5, 6].map((k) => (k < step ? 'done' : k === step ? 'now' : 'later'))}
          label={`Step ${String(step)} of 6`}
        />
      </div>
      <button type="button" className="intro-skip" onClick={onSkip}>
        I know the rules
      </button>
    </div>
  );
}

/** What this step is about, over the board. A live region, so a new line is read out. */
function Say({ children }: { children: ReactNode }) {
  return (
    <p className="intro-say" role="status" key={typeof children === 'string' ? children : undefined}>
      {children}
    </p>
  );
}

/** Nine big keys without Erase, for a question (screens 3 and 4). */
function AnswerKeys({ onDigit, label }: { onDigit: (d: number) => void; label: string }) {
  return (
    <div className="number-pad intro-keys" role="group" aria-label={label}>
      {DIGITS.map((d) => (
        <button
          key={d}
          type="button"
          className="number-pad-key"
          onClick={() => {
            onDigit(d);
          }}
        >
          {d}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- 1: what sudoku is

function Step1() {
  const g = solvedGrid();
  return (
    <>
      <Say>Sudoku is a puzzle with the numbers 1 to 9. No math. Just looking.</Say>
      <Board values={g.values} given={g.given} readOnly label="A finished sudoku" className="intro-fill" />
      {/* the board is finished, so the words say so (C31); the rule itself is screen 3's, so the button is just Next */}
      <p className="intro-text">A sudoku starts with empty squares. Fill them all and it looks like this.</p>
      <Button
        onClick={() => {
          go(introHref(2));
        }}
      >
        Next
      </Button>
    </>
  );
}

// ---------------------------------------------------------------- 2: rows, columns, boxes

function Step2() {
  const g = midGame();
  const [sel, setSel] = useState<number | null>(null);
  const [shown, setShown] = useState(0);
  const timers = useRef<number[]>([]);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );
  const pick = (i: number) => {
    timers.current.forEach(clearTimeout);
    setSel(i);
    // With reduced motion, start all the color fades together in the same render.
    if (!motionOn()) {
      timers.current = [];
      setShown(3);
      return;
    }
    setShown(1);
    timers.current = [
      later(300, () => {
        setShown(2);
      }),
      later(600, () => {
        setShown(3);
      }),
    ];
  };
  const marks: Marks = {};
  if (sel !== null) {
    const u = unitsOf(sel);
    const add = (cells: readonly number[], m: CellMark) => {
      cells.forEach((i) => {
        const cur = marks[i];
        marks[i] = cur === undefined ? m : [...(Array.isArray(cur) ? cur : [cur]), m];
      });
    };
    add(u.row, 'row');
    if (shown >= 2) add(u.col, 'col');
    if (shown >= 3) add(u.box, 'box');
  }
  return (
    <>
      {/* The line over the board says the idea; the one under it what to do (C30). After a tap it says what the
          colors are, not "Tap any square" again (C38). */}
      <Say>{sel === null ? 'Every square is in a row, a column and a box.' : 'That’s its row, column and box.'}</Say>
      <Board
        values={g.values}
        given={g.given}
        selected={sel}
        onSelect={pick}
        marks={marks}
        highlightPeers={false}
        highlightSame={false}
        label="Sudoku board: tap a square to see its row, column and box"
      />
      <div className="intro-chips" aria-live="polite">
        {sel !== null ? (
          <>
            <span className="ui-chip intro-chip-row">Row: 9 squares across</span>
            <span className="ui-chip intro-chip-col">Column: 9 squares down</span>
            <span className="ui-chip intro-chip-box">Box: a 3×3 block</span>
          </>
        ) : null}
      </div>
      <p className={'intro-text' + (sel === null ? '' : ' intro-muted')}>
        {sel === null ? 'Tap any square.' : 'There are 9 rows, 9 columns and 9 boxes.'}
      </p>
      <Button
        disabled={sel === null}
        onClick={() => {
          go(introHref(3));
        }}
      >
        Next
      </Button>
    </>
  );
}

// ---------------------------------------------------------------- 3: the one rule, hands-on

// a row, then a column, then a box (R11: the column was never shown)
type Part = 0 | 1 | 2;
const RULE_PARTS = [RULE_ROW, RULE_COL, RULE_BOX] as const;
const PART_NAME = ['row', 'column', 'box'] as const;
const PART_CHIP = ['Row', 'Column', 'Box'] as const;
const NEXT_PART = ['', 'Same for a column: 1 to 9, once each.', 'Same for a box: 1 to 9, once each.'] as const;

function Step3() {
  // a reload keeps the row or box the player is on (fix T19). A row or column solved is kept as the part after it, as
  // the pause before that part may not finish: a reload in it opened a full column with no way on (R6 Codex #1)
  const [back] = useState(() => {
    const v = kept<{ part: number; solved: boolean }>(3, (x) => x.part === 0 || x.part === 1 || x.part === 2);
    const b = v && v.solved && v.part < 2 ? { part: v.part + 1, solved: false } : v;
    return b?.part ? b : undefined;
  });
  const [part, setPart] = useState<Part>(back?.part === 2 ? 2 : back?.part === 1 ? 1 : 0);
  const [solved, setSolved] = useState(!!back?.solved);
  // a wrong number: shown red in the gap, the one already there ringed, a dashed line between (D1, as Play)
  const [miss, setMiss] = useState<{ k: number; n: number; id: number } | null>(null);
  const [line, setLine] = useState<{ text: string }>(
    !back
      ? { text: 'The rule: every row, column and box has 1 to 9, once each.' }
      : back.solved && back.part === 2
        ? { text: 'Right. Rows, columns and boxes all work the same way.' }
        : { text: NEXT_PART[back.part === 2 ? 2 : 1] },
  );
  useEffect(() => {
    keep(3, part || solved ? { part, solved } : undefined);
  }, [part, solved]);
  const cells = RULE_PARTS[part];
  const where = PART_NAME[part];
  const answer = missingFrom(cells);
  const done = solved && part === 2;
  const [openedDone] = useState(done);
  const timer = useRef(0);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );
  const press = (n: number) => {
    if (solved) return;
    if (n === answer) {
      setSolved(true);
      setMiss(null);
      feedback('right');
      setLine({
        text:
          part === 0
            ? 'That’s it. Each number once.'
            : part === 1
              ? 'Right.'
              : 'Right. Rows, columns and boxes all work the same way.',
      });
      if (part < 2)
        timer.current = window.setTimeout(
          () => {
            const p = (part + 1) as 1 | 2;
            setPart(p);
            setSolved(false);
            setLine({ text: NEXT_PART[p] });
          },
          motionOn() ? 1300 : 300,
        );
      return;
    }
    feedback('wrong');
    setMiss({ k: cells.indexOf(n), n, id: flashId() });
    // the rule stays in the line (R11)
    setLine({ text: `There’s already a ${String(n)} in this ${where}. 1 to 9, once each.` });
  };
  return (
    <>
      <Say>{line.text}</Say>
      <section className="ui-card intro-card">
        <div className="intro-card-top">
          <Chip>{PART_CHIP[part]}</Chip>
          <span className="intro-micro">Step {part + 1} of 3</span>
        </div>
        <div
          className={part === 0 ? 'intro-strip' : part === 1 ? 'intro-strip intro-col' : 'intro-mini'}
          role="group"
          aria-label={`A ${where} of nine squares, one empty: ${cells.map((v) => (v ? String(v) : 'empty')).join(', ')}`}
        >
          {cells.map((v, k) => {
            const gap = v === 0;
            const tried = gap && !solved && miss ? miss.n : 0;
            const cls =
              'intro-cell' +
              (gap ? (solved ? ' is-right' : tried ? ' is-gap is-wrong' : ' is-gap') : '') +
              (miss?.k === k ? ' is-cause' : '');
            return (
              <span key={String(gap && miss ? miss.id : 0) + '-' + String(k)} className={cls} aria-hidden="true">
                {gap ? solved ? <b className="intro-pop">{answer}</b> : tried ? <b>{tried}</b> : null : <b>{v}</b>}
              </span>
            );
          })}
          {miss && !solved ? (
            <IntroClash from={cells.indexOf(0)} to={miss.k} cells={cells} cols={part === 0 ? 9 : part === 1 ? 1 : 3} />
          ) : null}
        </div>
        {/* done: the question and keys go and Next takes their place, so a full box never sits over "Which number is
            missing?" (B17). Next is Sun, as every intro screen's main button (D20) */}
        {done ? (
          <NextButton
            focus={!openedDone}
            className="intro-next"
            onClick={() => {
              go(introHref(4));
            }}
          >
            Next: a square follows all three
          </NextButton>
        ) : (
          <>
            <h2 className="intro-q">
              {/* the chip names the row, column or box: one short question (it keeps the column on a small phone) */}
              Which number is missing?
            </h2>
            <AnswerKeys onDigit={press} label="Number keys" />
          </>
        )}
      </section>
    </>
  );
}

/** Play's clash on screen 3's row, column or box: a red ring on the number already there and a dashed line to the
 *  wrong one, broken at every number on the way (the board's own clash, D1). */
function IntroClash({ from, to, cells, cols }: { from: number; to: number; cells: readonly number[]; cols: number }) {
  const rows = cells.length / cols;
  return (
    <svg className="intro-clash board-clash" viewBox={`0 0 ${String(cols)} ${String(rows)}`} aria-hidden="true">
      {clashSegments(from, to, cells, cols).map(([a, b, c, d], k) => (
        <line key={k} x1={a} y1={b} x2={c} y2={d} />
      ))}
      <circle cx={(to % cols) + 0.5} cy={Math.floor(to / cols) + 0.5} r="0.4" />
    </svg>
  );
}

// ---------------------------------------------------------------- 4: "sees"

function Step4() {
  const i = SEES_CELL;
  const right = SOLUTION[i] ?? 0;
  // the digits the row allowed that something else rules out
  const yes = () => {
    const out = rowLeaves(midGame().values, i).filter((d) => d !== right);
    const list =
      out.length === 1
        ? `The ${String(out[0])} was`
        : `The ${out.slice(0, -1).join(', ')} and ${String(out.at(-1))} were`;
    return { text: `Yes! ${list} out, so it’s ${String(right)}.` };
  };
  // a reload keeps the placed digit (fix T19)
  const [done, setDone] = useState(() => !!kept<boolean>(4, (v) => v));
  const [g, setG] = useState(() => (done ? notesGame() : midGame()));
  // the number the square sees, and where (named in the board's label; ringed at the clash line's end, not pink: D1)
  const [seen, setSeen] = useState<{ cell: number; n: number } | null>(null);
  // a wrong number shows in the square, red, with the clash to the one it sees, as Play shows it (D1)
  const [tried, setTried] = useState(0);
  const [flash, setFlash] = useState<BoardFlash | null>(null);
  const [line, setLine] = useState<{ text: ReactNode }>(() =>
    done ? yes() : { text: 'A square has to fit its row, its column AND its box.' },
  );
  useEffect(() => {
    keep(4, done || undefined);
  }, [done]);
  const press = (n: number) => {
    if (done) return;
    if (n === right) {
      const v = [...g.values];
      v[i] = n;
      setG({ ...g, values: v });
      setDone(true);
      setSeen(null);
      setTried(0);
      setFlash({ cell: i, kind: 'pop', id: flashId() });
      feedback('right');
      setLine(yes());
      return;
    }
    const s = seenIn(g.values, i, n);
    feedback('wrong');
    setTried(n);
    setSeen(s ? { cell: s.cell, n } : null);
    setFlash({ cell: i, kind: 'wrong', id: flashId() });
    if (!s) return;
    // "sees" is said here first, with what it means (C32): Scanning's lesson uses the word from its first step
    setLine({
      text: (
        <>
          Its {s.where} already has a {n}. We say this square <b>sees</b> that {n}.
        </>
      ),
    });
  };
  const marks: Marks = { [i]: done ? 'right' : 'gap' };
  const shown = tried && !done ? g.values.map((v, k) => (k === i ? tried : v)) : g.values;
  return (
    <>
      <Say>{line.text}</Say>
      <Board
        values={shown}
        given={g.given}
        marks={marks}
        flash={flash}
        {...(tried && !done ? { wrong: new Set([i]) } : {})}
        clash={tried && !done && seen !== null ? { at: i, by: [seen.cell] } : null}
        readOnly
        // the board is one picture to a screen reader, so its name says which square (D16)
        label={
          done
            ? `Sudoku board: ${placeOf(i)} is ${String(right)}`
            : `Sudoku board with one square marked: ${placeOf(i)}` +
              (seen !== null ? `. The ${String(seen.n)} it sees: ${placeOf(seen.cell)}` : '')
        }
      />
      <h2 className="intro-q">What goes in the marked square?</h2>
      <AnswerKeys onDigit={press} label="Number keys" />
      {done ? (
        <Button
          className="intro-next"
          onClick={() => {
            go(introHref(5));
          }}
        >
          Next: notes
        </Button>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------- 5: notes

/** Intro 5's steps, one action each (C15): Notes on, write the marked square's notes, Notes off, place the square next
 *  to it, place the first. Not the old 'a'…'d': a reload from before them starts the screen over. */
type NotesStage = 'on' | 'write' | 'off' | 'next' | 'last' | 'done';
const NOTES_STAGES: readonly NotesStage[] = ['on', 'write', 'off', 'next', 'last', 'done'];
const STAY = 'Stay on the marked square for now.';
interface NotesState {
  values: number[];
  notes: number[][];
  sel: number;
  notesOn: boolean;
  stage: NotesStage;
}

function Step5() {
  const start = notesGame();
  const maybe = couldBe(start.values, NOTES_CELL);
  const next = SOLUTION[NOTES_NEXT] ?? 0;
  const last = SOLUTION[NOTES_CELL] ?? 0;
  // the square beside it can't be the other note: its column already has one (R11: say why). It's said once that
  // square is the marked one, so "this square", not "the square to its right" (R6 Codex #3)
  const other = maybe.find((d) => d !== next) ?? 0;
  // Who says what, on every intro screen (C30): the line under the board is what to do now; the one over it says the idea and how
  // it went, and never repeats the step.
  const stepTexts: Record<NotesStage, string> = {
    on: 'Step 1 of 5: turn on Notes.',
    write: `Step 2 of 5: the marked square could be ${maybe.join(' or ')}. Write both.`,
    off: 'Step 3 of 5: turn Notes off.',
    next: `Step 4 of 5: place the ${String(next)} in the marked square.`,
    last: `Step 5 of 5: place the ${String(last)} in the marked square.`,
    done: '',
  };
  const lines: Record<NotesStage, { text: string }> = {
    on: { text: 'Not sure yet? Write notes: small numbers for what a square could be.' },
    write: { text: 'Notes are on. A number you tap now goes in small.' },
    off: { text: `That’s it: ${maybe.join(' or ')}.` },
    next: {
      text: `This square can’t be ${String(other)}. Its column already has a ${String(other)}. So it’s ${String(next)}.`,
    },
    last: { text: `The ${String(next)} is used, so only ${String(last)} is left here.` },
    done: { text: 'Nice. Notes help you keep track.' },
  };
  // Notes the wrong way for the step (switched back, or a number pressed early): both lines go by the toggle as
  // it is, never by what it was (R6 Codex #2). The 'on' and 'off' steps are the switching itself.
  const wants = (stage: NotesStage) => (stage === 'write' ? true : stage === 'next' || stage === 'last' ? false : null);
  const wrongWay = (s: NotesState) => wants(s.stage) !== null && wants(s.stage) !== s.notesOn;
  const stepText = (s: NotesState) =>
    wrongWay(s)
      ? stepTexts[s.stage].replace(/:.*/, s.notesOn ? ': turn Notes off again.' : ': turn Notes on again.')
      : stepTexts[s.stage];
  const guide = (s: NotesState): { text: string } =>
    wrongWay(s)
      ? s.notesOn
        ? { text: 'Notes are on. A number you tap now goes in small.' }
        : { text: 'Notes are off. A number you tap now fills the square.' }
      : lines[s.stage];
  // the square each step works on: marked, and selected when the step starts, so the step is one action
  const target = (stage: NotesStage) => (stage === 'next' ? NOTES_NEXT : NOTES_CELL);
  // a reload keeps the notes, the placed numbers and the step (fix T19)
  const [st, setSt] = useState<NotesState>(() => {
    const k = kept<NotesState>(5, (v) => isGrid(v) && NOTES_STAGES.includes(v.stage));
    return k
      ? { ...k, sel: k.stage === 'done' ? k.sel : target(k.stage) }
      : { values: start.values, notes: start.values.map(() => []), sel: NOTES_CELL, notesOn: false, stage: 'on' };
  });
  useEffect(() => {
    keep(5, st);
  }, [st]);
  const [hist, setHist] = useState<NotesState[]>([]);
  const [flash, setFlash] = useState<BoardFlash | null>(null);
  // what's said about the last tap (a nudge, a miss); null for the step's own line, from the state as it
  // is. Anything that puts things right (the toggle, the marked square, the notes as they should be, Undo) clears it.
  const [said, setSaid] = useState<{ text: string } | null>(null);
  const say = said ?? guide(st);
  const change = (n: NotesState) => {
    setHist((h) => [...h, st]);
    setSt(n);
  };
  /** a new step: its square is selected and its line is said */
  const toStage = (n: NotesState) => ({ ...n, sel: n.stage === 'done' ? n.sel : target(n.stage) });
  const toggleNotes = () => {
    const on = !st.notesOn;
    const stage = st.stage === 'on' && on ? 'write' : st.stage === 'off' && !on ? 'next' : st.stage;
    setSt(stage === st.stage ? { ...st, notesOn: on } : toStage({ ...st, notesOn: on, stage }));
    setSaid(null);
  };
  /** a gentle word, no buzz: the tap wasn't wrong, it was early (C25) */
  const nudge = (text: string) => {
    setSaid({ text });
  };
  const digit = (d: number) => {
    const i = st.sel;
    const stage = st.stage;
    if (stage === 'done') return;
    // each step wants Notes one way; a number pressed the other way says so instead of doing nothing (C25). The step
    // line already says to switch Notes, so this says what the number would have done (R6 Codex #6)
    const wantNotes = stage === 'on' || stage === 'write';
    const early =
      wantNotes && !st.notesOn
        ? 'Notes are off. That would fill the square.'
        : !wantNotes && st.notesOn
          ? 'Notes are still on. That would add a small number.'
          : null;
    if (early) {
      nudge(early);
      return;
    }
    if (stage === 'off') return;
    if (stage === 'write') {
      const cur = st.notes[i] ?? [];
      const notes = st.notes.map((x, k) =>
        k === i ? (cur.includes(d) ? cur.filter((y) => y !== d) : [...cur, d]) : x,
      );
      // the step moves on only when the notes are exactly what the square could be; a note it can't be is named
      const mine = notes[i] ?? [];
      const exact = mine.length === maybe.length && maybe.every((m) => mine.includes(m));
      const s = mine.includes(d) && !maybe.includes(d) ? seenIn(st.values, i, d) : null;
      change({ ...st, notes, stage: exact ? 'off' : 'write' });
      if (s)
        setSaid({
          text: `Not ${String(d)}: its ${s.where} already has a ${String(d)}. Tap ${String(d)} again to take it off.`,
        });
      // a note it can't be still there keeps its line; otherwise back to the step's own line
      else if (!mine.some((m) => !maybe.includes(m))) setSaid(null);
      return;
    }
    if (d !== SOLUTION[i]) {
      const s = seenIn(st.values, i, d);
      feedback('wrong');
      setFlash({ cell: i, kind: 'wrong', id: flashId() });
      setSaid({
        text: s ? `Its ${s.where} already has a ${String(d)}.` : `The ${String(d)} doesn’t fit here.`,
      });
      return;
    }
    const values = st.values.map((v, k) => (k === i ? d : v));
    // placing a number clears it from the notes of every square that sees it (as notes in Play do)
    const notes = st.notes.map((x, k) => (k === i ? [] : sees(k, i) ? x.filter((y) => y !== d) : x));
    setFlash({ cell: i, kind: 'pop', id: flashId() });
    const to: NotesStage = stage === 'next' ? 'last' : 'done';
    feedback(to === 'done' ? 'right' : 'place');
    change(toStage({ ...st, values, notes, stage: to }));
    setSaid(null);
  };
  const erase = () => {
    // only the notes step has anything to erase: placed numbers stay, Undo takes them back
    if (st.stage !== 'write' || st.sel !== NOTES_CELL) return;
    change({ ...st, notes: st.notes.map((x, k) => (k === st.sel ? [] : x)) });
    setSaid(null);
  };
  const undo = () => {
    const prev = hist.at(-1);
    if (!prev) return;
    setHist(hist.slice(0, -1));
    // back to that step as it was, Notes included, so the toggle and the line agree (R6 Codex #2)
    setSt(prev);
    setSaid(null);
  };
  useNumberKeys(digit, erase);
  const [openedDone] = useState(st.stage === 'done');
  const marks: Marks =
    st.stage === 'done' ? { [NOTES_CELL]: 'right', [NOTES_NEXT]: 'right' } : { [target(st.stage)]: 'gap' };
  return (
    <>
      <Say>{say.text}</Say>
      <Board
        values={st.values}
        given={start.given}
        notes={st.notes}
        marks={marks}
        selected={st.sel}
        // the selection stays on the marked square until the screen is done: the mark has the selection's look (C8), so
        // a selection anywhere else would look like a second marked square (R6 Codex #3)
        onSelect={(i) => {
          if (st.stage !== 'done' && i !== target(st.stage)) {
            nudge(STAY);
            return;
          }
          setSt({ ...st, sel: i });
          if (said?.text === STAY) setSaid(null);
        }}
        onDigit={digit}
        onErase={erase}
        flash={flash}
        highlightSame={false}
        // no row/column/box tint: the marked square's fill would look like it (T2, T5)
        highlightPeers={false}
        label="Sudoku board"
      />
      <p className="intro-step" aria-live="polite">
        {stepText(st)}
      </p>
      {/* done: the tools and keys have nothing left to do, so Next takes their place (B17) */}
      {st.stage === 'done' ? (
        <NextButton
          focus={!openedDone}
          className="intro-next"
          onClick={() => {
            go(introHref(6));
          }}
        >
          Next: your first sudoku
        </NextButton>
      ) : (
        <>
          <ToolRow
            items={[
              { id: 'undo', label: 'Undo', icon: <IconUndo />, onClick: undo, disabled: !hist.length },
              {
                id: 'notes',
                label: 'Notes',
                icon: <IconNotes />,
                onClick: toggleNotes,
                pressed: st.notesOn,
              },
              { id: 'hint', label: 'Hint', icon: <IconHint />, onClick: () => undefined, disabled: true },
            ]}
          />
          <NumberPad onDigit={digit} onErase={erase} mode={st.notesOn ? 'notes' : 'off'} />
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------- 6: your first sudoku

interface FirstState {
  values: number[];
  notes: number[][];
  wrong: number[];
}

/** The first sudoku: a real puzzle's screen, with eight squares to go. */
function Step6({ onDone, title }: { onDone: () => void; title: Ref<HTMLHeadingElement> }) {
  const start = firstSudoku();
  // a reload keeps the digits and notes entered so far (fix T19); a solved board starts over
  const [st, setSt] = useState<FirstState>(
    () =>
      kept<FirstState>(6, (v) => isGrid(v) && Array.isArray(v.wrong)) ?? {
        values: start.values,
        notes: start.values.map(() => []),
        wrong: [],
      },
  );
  useEffect(() => {
    keep(6, FIRST_GAPS.every((i) => st.values[i] === SOLUTION[i]) ? undefined : st);
  }, [st]);
  const [past, setPast] = useState<FirstState[]>([]);
  const [future, setFuture] = useState<FirstState[]>([]);
  const [sel, setSel] = useState(-1);
  const [notesOn, setNotesOn] = useState(false);
  const [flash, setFlash] = useState<BoardFlash | null>(null);
  // the row, column or box a hint points at, and how many times it was asked since the board changed: the first press
  // points, the second says the number (R2)
  const [look, setLook] = useState<{ unit: number; asked: number } | null>(null);
  const [words, setWords] = useState('Finish this one. Tap a square, then a number.');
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
      feedback('wrong');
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
      setLast(sel);
      feedback('solved');
      announce('Solved');
      onDone();
      return;
    }
    const units = doneUnits(values, sel, SOLUTION);
    setFlash({ cell: sel, kind: 'right', id: flashId(), sweep: units.flatMap((u) => u.cells) });
    feedback(units.length ? 'unit' : 'right');
    announce(placedLine(d, null));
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
        main={{ label: 'Learn to scan', href: lessonHref('scan') }}
        other={{ label: 'Today', href: todayHref() }}
      >
        <FocusedTitle>Solved</FocusedTitle>
      </SolvedStage>
    );
  const wrong = new Set(st.wrong);
  return (
    <Stage>
      <h1 className="sr-only" id="screen-title" tabIndex={-1} ref={title}>
        {STEP_TITLES[6]}
      </h1>
      <StageTop
        leading={
          <IconButton label="Leave puzzle" href={todayHref()}>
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
      <StageSide words={words} read={read} onRead={setRead}>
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

// ---------------------------------------------------------------- the screen

export default function IntroScreen() {
  const route = useRoute();
  const n = Number(route.rest[0] ?? '1');
  const step = (n >= 1 && n <= 6 && Number.isInteger(n) ? n : 1) as Step;
  const save = useSaveActions();
  const toast = useToast();
  const title = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  // each step starts at the top with its (hidden) title focused, as a new screen does
  useEffect(() => {
    if (first.current) {
      first.current = false;
      title.current?.focus({ preventScroll: true });
      return;
    }
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [step]);
  const skip = () => {
    save.update(markIntro('skipped'));
    go(learnHref());
    toast('Skipped. “How sudoku works” is at the top of Learn any time.');
  };
  if (step === 6)
    return (
      <Step6
        title={title}
        onDone={() => {
          save.update(markIntro('done'));
        }}
      />
    );
  return (
    <div className={'intro intro-' + String(step)}>
      <Top step={step} onSkip={skip} />
      <h1 className="sr-only" id="screen-title" tabIndex={-1} ref={title}>
        {STEP_TITLES[step]}
      </h1>
      {step === 1 ? <Step1 /> : null}
      {step === 2 ? <Step2 /> : null}
      {step === 3 ? <Step3 /> : null}
      {step === 4 ? <Step4 /> : null}
      {step === 5 ? <Step5 /> : null}
    </div>
  );
}
