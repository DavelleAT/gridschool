// The beginner intro, "How sudoku works" (D-screens intro1-6): six short screens, each with Back, the step dots and
// "I know the rules" (Skip). Hands-on parts are checked with the engine (introLogic.ts). Finishing screen 6, or
// skipping, records it in the save, so Today shows Up next instead of the intro.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { markIntro, useSaveActions } from '../../save';
import { isGrid, keep, kept } from './introKeep';
import { useRoute } from '../../shell/router';
import { feedback } from '../../ui/feedback';
import { Button, type ButtonProps } from '../../ui/Button';
import { Chip } from '../../ui/Chip';
import { Dialog } from '../../ui/Dialog';
import { IconButton } from '../../ui/IconButton';
import { IconBack, IconHint, IconNotes, IconUndo } from '../../ui/icons';
import { motionOn } from '../../ui/motion';
import { LivePip } from '../../ui/pip/LivePip';
import type { PipPose } from '../../ui/pip/pipRig';
import { Board, type BoardFlash } from '../../ui/board/Board';
import type { CellMark } from '../../ui/board/boardLogic';
import { NumberPad } from '../../ui/board/NumberPad';
import { ToolRow } from '../../ui/board/Tools';
import { useToast } from '../../ui/useToast';
import { Confetti } from '../Confetti';
import { introHref, learnHref, lessonHref, playHref, welcomeHref } from '../links';
import { IconInfo } from '../screenIcons';
import {
  FIRST_GAPS,
  NOTES_CELL,
  NOTES_NEXT,
  RULE_BOX,
  RULE_COL,
  RULE_ROW,
  SEES_CELL,
  SOLUTION,
  cellsOf,
  clashArea,
  couldBe,
  firstSudoku,
  midGame,
  notesGame,
  missingFrom,
  oneGapArea,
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
      <div className="intro-dots" role="img" aria-label={`Step ${String(step)} of 6`}>
        {[1, 2, 3, 4, 5, 6].map((k) => (
          <i key={k} className={k < step ? 'is-done' : k === step ? 'is-on' : undefined} />
        ))}
      </div>
      <button type="button" className="intro-skip" onClick={onSkip}>
        I know the rules
      </button>
    </div>
  );
}

/** Pip and a speech bubble. The bubble is a live region, so a new line is read out. */
function Say({
  pose,
  size = 96,
  noPip = false,
  children,
}: {
  pose: PipPose;
  size?: number;
  /** another Pip is on screen (the solved sheet's): one Pip at a time (design review P4) */
  noPip?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="intro-say">
      {noPip ? null : <LivePip pose={pose} size={size} />}
      <p className="intro-bubble" role="status" key={pose + (typeof children === 'string' ? children : '')}>
        {children}
      </p>
    </div>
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
      <Say pose="idle">Sudoku is a puzzle with the numbers 1 to 9. No math. Just looking.</Say>
      <Board values={g.values} given={g.given} readOnly label="A finished sudoku" className="intro-fill" />
      <p className="intro-text">Your job: fill the empty squares so the grid follows one rule.</p>
      <Button
        onClick={() => {
          go(introHref(2));
        }}
      >
        Show me the rule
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
      <Say pose="pointing">Tap any square.</Say>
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
      <p className="intro-text intro-muted">There are 9 rows, 9 columns and 9 boxes.</p>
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
  // a reload keeps the row or box the player is on (fix T19)
  const [back] = useState(() => kept<{ part: number; solved: boolean }>(3, (v) => v.part === 1 || v.part === 2));
  const [part, setPart] = useState<Part>(back?.part === 2 ? 2 : back ? 1 : 0);
  const [solved, setSolved] = useState(!!back?.solved);
  const [miss, setMiss] = useState<{ k: number; id: number } | null>(null);
  const [line, setLine] = useState<{ pose: PipPose; text: string }>(
    !back
      ? { pose: 'idle', text: 'The rule: every row, column and box has 1 to 9, once each.' }
      : back.solved && back.part === 2
        ? { pose: 'cheering', text: 'Right. Rows, columns and boxes all work the same way.' }
        : { pose: 'idle', text: NEXT_PART[back.part === 2 ? 2 : 1] },
  );
  useEffect(() => {
    keep(3, part ? { part, solved } : undefined);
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
        pose: 'cheering',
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
            setLine({ pose: 'idle', text: NEXT_PART[p] });
          },
          motionOn() ? 1300 : 300,
        );
      return;
    }
    feedback('wrong');
    setMiss({ k: cells.indexOf(n), id: flashId() });
    // the rule stays in the line (R11)
    setLine({ pose: 'oops', text: `There’s already a ${String(n)} in this ${where}. 1 to 9, once each.` });
  };
  return (
    <>
      <Say pose={line.pose} size={108}>
        {line.text}
      </Say>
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
            const cls =
              'intro-cell' + (gap ? (solved ? ' is-right' : ' is-gap') : '') + (miss?.k === k ? ' is-miss' : '');
            return (
              <span key={String(miss?.k === k ? miss.id : 0) + '-' + String(k)} className={cls} aria-hidden="true">
                {gap ? solved ? <b className="intro-pop">{answer}</b> : null : <b>{v}</b>}
              </span>
            );
          })}
        </div>
        {/* done: the question and keys go and Next takes their place, so a full box never sits over "Which number is
            missing?" (B17) */}
        {done ? (
          <NextButton
            focus={!openedDone}
            variant="grape"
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
    return { pose: 'cheering' as const, text: `Yes! ${list} out, so it’s ${String(right)}.` };
  };
  // a reload keeps the placed digit (fix T19)
  const [done, setDone] = useState(() => !!kept<boolean>(4, (v) => v));
  const [g, setG] = useState(() => (done ? notesGame() : midGame()));
  const [seen, setSeen] = useState<number | null>(null);
  const [flash, setFlash] = useState<BoardFlash | null>(null);
  const [line, setLine] = useState<{ pose: PipPose; text: ReactNode }>(() =>
    done ? yes() : { pose: 'idle', text: 'A square has to fit its row, its column AND its box.' },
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
      setFlash({ cell: i, kind: 'pop', id: flashId() });
      feedback('right');
      setLine(yes());
      return;
    }
    const s = seenIn(g.values, i, n);
    feedback('wrong');
    setFlash({ cell: i, kind: 'wrong', id: flashId() });
    if (!s) return;
    setSeen(s.cell);
    setLine({
      pose: 'oops',
      text: (
        <>
          Its {s.where} already has a {n}. This square <b>sees</b> it.
        </>
      ),
    });
  };
  const marks: Marks = { [i]: done ? 'right' : 'gap' };
  if (seen !== null) marks[seen] = 'key';
  return (
    <>
      <Say pose={line.pose}>{line.text}</Say>
      <Board
        values={g.values}
        given={g.given}
        marks={marks}
        flash={flash}
        readOnly
        label="Sudoku board with one square marked"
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

interface NotesState {
  values: number[];
  notes: number[][];
  sel: number;
  notesOn: boolean;
  stage: 'a' | 'b' | 'c' | 'd' | 'done';
}

function Step5() {
  const start = notesGame();
  const maybe = couldBe(start.values, NOTES_CELL);
  const next = SOLUTION[NOTES_NEXT] ?? 0;
  const last = SOLUTION[NOTES_CELL] ?? 0;
  // a reload keeps the notes, the placed digits and the step (fix T19)
  const [st, setSt] = useState<NotesState>(
    () =>
      kept<NotesState>(5, (v) => isGrid(v) && ['a', 'b', 'c', 'd', 'done'].includes(v.stage)) ?? {
        values: start.values,
        notes: start.values.map(() => []),
        sel: NOTES_CELL,
        notesOn: false,
        stage: 'a',
      },
  );
  useEffect(() => {
    keep(5, st);
  }, [st]);
  const [hist, setHist] = useState<NotesState[]>([]);
  const [flash, setFlash] = useState<BoardFlash | null>(null);
  const [say, setSay] = useState<{ pose: PipPose; text: string }>(
    st.stage === 'done'
      ? { pose: 'cheering', text: 'Nice. Notes help you keep track.' }
      : { pose: 'thinking', text: 'Not sure yet? Write notes: small numbers for what a square could be.' },
  );
  // the square beside it can't be the other note: its column already has one (R11: say why, and which side)
  const other = maybe.find((d) => d !== next) ?? 0;
  const side = NOTES_NEXT % 9 > NOTES_CELL % 9 ? 'right' : 'left';
  const stepText: Record<NotesState['stage'], string> = {
    a: 'Step 1 of 4: turn on Notes.',
    b: `Step 2 of 4: this square could be ${maybe.join(' or ')}. Write both.`,
    c: `Step 3 of 4: the square to its ${side} can’t be ${String(other)} (its column has one), so it’s ${String(next)}. Turn Notes off and place it.`,
    d: `Step 4 of 4: tap the marked square and place the ${String(last)}.`,
    done: 'That’s notes. You’ll use them a lot.',
  };
  const change = (n: NotesState) => {
    setHist((h) => [...h, st]);
    setSt(n);
  };
  const toggleNotes = () => {
    const on = !st.notesOn;
    let stage = st.stage;
    if (stage === 'a' && on) stage = 'b';
    setSt({ ...st, notesOn: on, stage });
  };
  const digit = (d: number) => {
    const i = st.sel;
    if (start.given[i] || st.stage === 'done' || st.stage === 'a') return;
    if (st.notesOn) {
      if (st.values[i]) return;
      const cur = st.notes[i] ?? [];
      const notes = st.notes.map((x, k) =>
        k === i ? (cur.includes(d) ? cur.filter((y) => y !== d) : [...cur, d]) : x,
      );
      // step b moves on only when the notes are exactly what the square could be; a note it can't be is named
      const mine = notes[i] ?? [];
      const exact = i === NOTES_CELL && mine.length === maybe.length && maybe.every((m) => mine.includes(m));
      const s = mine.includes(d) && !maybe.includes(d) ? seenIn(st.values, i, d) : null;
      if (s)
        setSay({
          pose: 'oops',
          text: `Not ${String(d)}: its ${s.where} already has a ${String(d)}. Tap ${String(d)} again to take it off.`,
        });
      else if (st.stage === 'b' && exact) setSay({ pose: 'pointing', text: `That’s it: ${maybe.join(' or ')}.` });
      change({ ...st, notes, stage: st.stage === 'b' && exact ? 'c' : st.stage });
      return;
    }
    if (st.values[i]) return;
    const right = d === SOLUTION[i];
    const ready = (st.stage === 'c' && i === NOTES_NEXT) || (st.stage === 'd' && i === NOTES_CELL);
    if (!right || !ready) {
      const s = seenIn(st.values, i, d);
      feedback('wrong');
      setFlash({ cell: i, kind: 'wrong', id: flashId() });
      if (!ready && st.stage === 'c') setSay({ pose: 'idle', text: 'Tap the square right next to the marked one.' });
      else if (s) setSay({ pose: 'oops', text: `Its ${s.where} already has a ${String(d)}.` });
      return;
    }
    const values = st.values.map((v, k) => (k === i ? d : v));
    // placing a digit clears it from the notes of every square that sees it (as notes in Play do)
    const notes = st.notes.map((x, k) => (k === i ? [] : sees(k, i) ? x.filter((y) => y !== d) : x));
    setFlash({ cell: i, kind: 'pop', id: flashId() });
    if (st.stage === 'c') {
      feedback('place');
      change({ ...st, values, notes, sel: i, stage: 'd' });
      setSay({
        pose: 'pointing',
        text: `The ${String(d)} is used. Only ${String(last)} is left, so place it.`,
      });
    } else {
      feedback('right');
      change({ ...st, values, notes, sel: i, stage: 'done' });
      setSay({ pose: 'cheering', text: 'Nice. Notes help you keep track.' });
    }
  };
  const erase = () => {
    const i = st.sel;
    if (start.given[i] || st.stage === 'done') return;
    if (st.values[i] && st.values[i] !== start.values[i]) return; // placed digits stay; Undo takes them back
    change({ ...st, notes: st.notes.map((x, k) => (k === i ? [] : x)) });
  };
  const undo = () => {
    const prev = hist.at(-1);
    if (!prev) return;
    setHist(hist.slice(0, -1));
    setSt({ ...prev, notesOn: st.notesOn });
  };
  useNumberKeys(digit, erase);
  const [openedDone] = useState(st.stage === 'done');
  const marks: Marks = { [NOTES_CELL]: st.stage === 'done' ? 'right' : 'gap' };
  return (
    <>
      <Say pose={say.pose}>{say.text}</Say>
      <Board
        values={st.values}
        given={start.given}
        notes={st.notes}
        marks={marks}
        selected={st.sel}
        onSelect={(i) => {
          setSt({ ...st, sel: i });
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
        {stepText[st.stage]}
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
                tag: st.notesOn ? 'On' : 'Off',
              },
              { id: 'hint', label: 'Hint', icon: <IconHint />, onClick: () => undefined, disabled: true },
            ]}
          />
          <NumberPad onDigit={digit} onErase={erase} showCounts={false} notesMode={st.notesOn} />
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

function Step6({ onDone }: { onDone: () => void }) {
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
  const [hist, setHist] = useState<FirstState[]>([]);
  const [sel, setSel] = useState<number>(() => FIRST_GAPS.find((i) => st.values[i] !== SOLUTION[i]) ?? FIRST_GAPS[0]);
  const [notesOn, setNotesOn] = useState(false);
  const [area, setArea] = useState<readonly number[]>([]);
  const [flash, setFlash] = useState<BoardFlash | null>(null);
  const [say, setSay] = useState<{ pose: PipPose; text: string }>({
    pose: 'pointing',
    text: 'Your turn. Finish this one. I’ll help if you get stuck.',
  });
  const [solved, setSolved] = useState(false);
  const [dialog, setDialog] = useState(false);
  // how far the hint has gone since the board last changed: the first press points, the second says more (R2)
  const [rung, setRung] = useState(0);
  const change = (n: FirstState) => {
    setHist((h) => [...h, st]);
    setSt(n);
    setRung(0);
  };
  const digit = (d: number) => {
    if (start.given[sel] || solved) return;
    if (notesOn) {
      if (st.values[sel]) return;
      const cur = st.notes[sel] ?? [];
      change({
        ...st,
        notes: st.notes.map((x, k) => (k === sel ? (cur.includes(d) ? cur.filter((y) => y !== d) : [...cur, d]) : x)),
      });
      return;
    }
    const values = st.values.map((v, k) => (k === sel ? d : v));
    setArea([]);
    if (d === SOLUTION[sel]) {
      const next = {
        values,
        notes: st.notes.map((x, k) => (k === sel ? [] : x)),
        wrong: st.wrong.filter((k) => k !== sel),
      };
      change(next);
      // every right number gets a fresh line, so nothing said before (a complaint, "Undone", a hint) hangs on
      // (Codex C6, C23)
      setSay({ pose: 'cheering', text: 'Yes, that one fits.' });
      setFlash({ cell: sel, kind: 'pop', id: flashId() });
      const left = FIRST_GAPS.filter((i) => next.values[i] !== SOLUTION[i]);
      if (!left.length) {
        setSolved(true);
        feedback('solved');
        // the sheet's title is the one solved line (R11)
        setSay({ pose: 'cheering', text: 'What’s next?' });
        onDone();
        later(700, () => {
          setDialog(true);
        });
        return;
      }
      feedback('place');
      const nxt = left[0];
      if (nxt !== undefined)
        later(400, () => {
          setSel(nxt);
        });
      return;
    }
    change({ ...st, values, wrong: [...st.wrong.filter((k) => k !== sel), sel] });
    setFlash({ cell: sel, kind: 'wrong', id: flashId() });
    feedback('wrong');
    const s = seenIn(st.values, sel, d);
    setSay({
      pose: 'oops',
      text: s ? `There’s already a ${String(d)} in its ${s.where}.` : `The ${String(d)} doesn’t fit here. Try another.`,
    });
  };
  const erase = () => {
    if (start.given[sel] || solved) return;
    if (say.pose === 'oops') setSay({ pose: 'pointing', text: 'Gone. Try another number.' });
    change({
      values: st.values.map((v, k) => (k === sel ? 0 : v)),
      notes: st.notes.map((x, k) => (k === sel ? [] : x)),
      wrong: st.wrong.filter((k) => k !== sel),
    });
  };
  const undo = () => {
    const prev = hist.at(-1);
    if (!prev || solved) return;
    setHist(hist.slice(0, -1));
    setSt(prev);
    if (say.pose === 'oops') setSay({ pose: 'pointing', text: 'Undone. Try another number.' });
  };
  const hint = () => {
    setRung(1);
    // a wrong digit first: the hint points at the clash, then says what goes there (R2)
    const w = st.wrong.find((k) => st.values[k]);
    if (w !== undefined) {
      const d = st.values[w] ?? 0,
        c = clashArea(st.values, w);
      setSel(w);
      setArea(c ? cellsOf(c.unit) : [w]);
      setSay(
        rung && c
          ? { pose: 'pointing', text: `Erase the ${String(d)}. This square is ${String(SOLUTION[w] ?? 0)}.` }
          : c
            ? { pose: 'pointing', text: `This ${c.where} has two ${String(d)}s. One of them is wrong.` }
            : { pose: 'pointing', text: `The ${String(d)} doesn’t fit here. Erase it.` },
      );
      return;
    }
    // only right digits count: a wrong digit's square is still open
    const vals = st.values.map((v, k) => (v === SOLUTION[k] ? v : 0));
    const a = oneGapArea(vals);
    if (!a) return;
    setSel(a.cell);
    setArea(cellsOf(a.unit));
    setSay(
      rung
        ? { pose: 'pointing', text: `It’s ${String(SOLUTION[a.cell] ?? 0)}: the one number this ${a.kind} is missing.` }
        : { pose: 'pointing', text: `This ${a.kind} is missing just one number.` },
    );
  };
  useNumberKeys(digit, erase);
  const marks: Marks = {};
  area.forEach((i) => {
    marks[i] = 'area';
  });
  return (
    <>
      <Say pose={say.pose} noPip={dialog}>
        {say.text}
      </Say>
      <Board
        values={st.values}
        given={start.given}
        notes={st.notes}
        wrong={new Set(st.wrong)}
        marks={marks}
        selected={solved ? null : sel}
        onSelect={setSel}
        onDigit={digit}
        onErase={erase}
        flash={flash}
        label="Your first sudoku"
      />
      <div className={'intro-play' + (dialog ? ' is-sheet' : '')}>
        <ToolRow
          items={[
            { id: 'undo', label: 'Undo', icon: <IconUndo />, onClick: undo, disabled: !hist.length || solved },
            {
              id: 'notes',
              label: 'Notes',
              icon: <IconNotes />,
              onClick: () => {
                setNotesOn(!notesOn);
              },
              pressed: notesOn,
              tag: notesOn ? 'On' : 'Off',
              disabled: solved,
            },
            { id: 'hint', label: 'Hint', icon: <IconHint />, onClick: hint, disabled: solved },
          ]}
        />
        <NumberPad onDigit={digit} onErase={erase} showCounts={false} notesMode={notesOn} />
        {solved && !dialog ? (
          <div className="intro-after">
            <Button
              onClick={() => {
                go(lessonHref('scan'));
              }}
            >
              Learn Scanning
            </Button>
            <Button
              variant="white"
              onClick={() => {
                go(playHref());
              }}
            >
              Play an Easy puzzle
            </Button>
          </div>
        ) : null}
      </div>
      {solved ? <Confetti /> : null}
      <Dialog
        open={dialog}
        title="You solved your first sudoku!"
        pose="cheering"
        onClose={() => {
          setDialog(false);
        }}
        actions={[
          {
            label: 'Learn Scanning',
            onClick: () => {
              go(lessonHref('scan'));
            },
          },
          {
            label: 'Play an Easy puzzle',
            variant: 'white',
            onClick: () => {
              go(playHref());
            },
          },
        ]}
      >
        <p>The pros use skills to find numbers faster. Want to learn the first one?</p>
      </Dialog>
    </>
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
    toast('Skipped. “How sudoku works” is at the top of Learn any time.', <IconInfo />);
  };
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
      {step === 6 ? (
        <Step6
          onDone={() => {
            save.update(markIntro('done'));
          }}
        />
      ) : null}
    </div>
  );
}
