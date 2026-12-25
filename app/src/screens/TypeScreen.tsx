// A puzzle typed in from paper, square by square: the pink square moves along each row by itself, and Empty is a wide key,
// like a space bar. A number that clashes shows at once. At the end the puzzle is checked: what's wrong and where, or what
// level it is and the way into it. It's kept as it's typed, so closing halfway loses nothing, and it ends no open puzzle.
import { useEffect, useMemo, useState } from 'react';
import { clashing, judge, puzzleCode, readBoard, rememberPuzzle, runSliced, type Verdict as Judged } from '../engine';
import { getSaveStore, readTyped, setTyped, useSave, useSaveStatus, type TypedPuzzle } from '../save';
import { takeTitleFocus } from '../shell/focus';
import { announce } from '../ui/announce';
import { Board, type BoardFlash } from '../ui/board/Board';
import { clashWords, clashesOf, colOf, rowOf } from '../ui/board/boardLogic';
import { NumberPad } from '../ui/board/NumberPad';
import { usePuzzleKeys } from '../ui/board/usePuzzleKeys';
import { Dialog } from '../ui/Dialog';
import { feedback } from '../ui/feedback';
import { HapticTick } from '../ui/HapticTick';
import { IconButton } from '../ui/IconButton';
import { IconClose, IconUndo } from '../ui/icons';
import { StageTop } from '../ui/ScreenHeader';
import { Stage, StageButtons, StageUnder } from '../ui/stage/Stage';
import { playHref } from './links';
import { CANT_EXPLAIN, levelWords } from './play/extraPuzzle';
import { useStartExtra } from './play/useStartExtra';
import './TypeScreen.css';

const NONE: TypedPuzzle = { b: '0'.repeat(81), at: 0, max: 0 };
/** What's typed, straight from the save: two quick taps never work from the same board. */
const typedNow = () => readTyped(getSaveStore().get()) ?? { now: NONE, undo: [] };
const place = (i: number) => `row ${String(rowOf(i) + 1)}, column ${String(colOf(i) + 1)}`;

/** What's wrong with the whole puzzle, worked out a few milliseconds at a time. Null while it's on its way. */
function useVerdict(b: string, whole: boolean): Judged | null {
  const [got, setGot] = useState<{ b: string; v: Judged } | null>(null);
  useEffect(() => {
    if (!whole) return;
    const stop = new AbortController();
    let sofar: Judged | null = null;
    const say = (v: Judged) => {
      if (!stop.signal.aborted) setGot({ b, v });
    };
    // where it's wrong can take longer than that it is
    const slow = window.setTimeout(() => {
      if (sofar) say(sofar);
    }, 400);
    void runSliced(judge(readBoard(b)), {
      signal: stop.signal,
      sofar: (v) => {
        sofar = v ?? sofar;
      },
    }).then((v) => {
      window.clearTimeout(slow);
      if (v?.k === 'ready') rememberPuzzle(b, { given: readBoard(b), solution: v.solution });
      say(v ?? sofar ?? { k: 'unsure' });
    });
    return () => {
      window.clearTimeout(slow);
      stop.abort();
    };
  }, [b, whole]);
  return whole && got?.b === b ? got.v : null;
}

function wordsFor(v: Judged | null): string {
  switch (v?.k) {
    case 'few':
      return `That’s ${String(v.n)} ${v.n === 1 ? 'number' : 'numbers'}. A sudoku needs at least 17.`;
    case 'full':
      return 'There are no empty squares to solve.';
    case 'none':
      return !v.one
        ? 'No answer. Check it against your paper.'
        : v.one.length === 1
          ? 'No answer. Check the pink number against your paper.'
          : v.one.length
            ? 'No answer. If one number is wrong, it’s a pink one.'
            : 'No answer. More than one number is wrong.';
    case 'many':
      return !v.one
        ? 'More than one answer. Check it against your paper.'
        : v.one.length
          ? 'More than one answer. If you missed a number, it goes in a pink square.'
          : 'More than one answer. Some numbers are missing or wrong.';
    case 'unsure':
      return 'Couldn’t check this puzzle. Compare it with your paper.';
    default:
      return '';
  }
}

export default function TypeScreen() {
  useEffect(takeTitleFocus, []);
  const { canSave } = useSaveStatus();
  const save = useSave((s) => s);
  const { now, undo } = useMemo(() => readTyped(save) ?? { now: NONE, undo: [] }, [save]);
  const [cameBack] = useState(() => now.max > 0);
  const [last, setLast] = useState(-1);
  const [flash, setFlash] = useState<BoardFlash | null>(null);
  const [asking, setAsking] = useState(false);

  const board = useMemo(() => readBoard(now.b), [now.b]);
  const bad = useMemo(() => clashing(board), [board]);
  const whole = now.max > 80;
  const said = useVerdict(now.b, whole && !bad.length);
  const pink = (said?.k === 'none' || said?.k === 'many' ? said.one : null) ?? [];

  /** Writes n (0 for empty) in the pink square, which moves on: back to where you were after fixing an earlier one. */
  const put = (n: number) => {
    const { now: was, undo: steps } = typedNow();
    const i = was.at;
    if (i < 0) return;
    const max = Math.max(was.max, i + 1);
    const at = max > 80 ? -1 : max;
    const b = was.b.slice(0, i) + String(n) + was.b.slice(i + 1);
    if (!getSaveStore().update(setTyped({ now: { b, at, max }, undo: [...steps, was] }))) return;
    const wrong = n > 0 && clashing(readBoard(b)).includes(i);
    setLast(i);
    setFlash((f) => (n ? { cell: i, kind: wrong ? 'wrong' : 'pop', id: (f?.id ?? 0) + 1 } : null));
    feedback(n ? (wrong ? 'wrong' : 'place') : 'tap', { n });
    if (!wrong && at >= 0) announce(`${n ? String(n) : 'Empty'}. Next, ${place(at)}.`);
  };
  const back = () => {
    const { undo: steps } = typedNow();
    const was = steps.at(-1);
    if (!was) return;
    if (!getSaveStore().update(setTyped({ now: was, undo: steps.slice(0, -1) }))) return;
    setFlash(null);
    feedback('tap');
    if (was.at >= 0) announce(`Undone. Now ${place(was.at)}.`);
  };
  const pick = (i: number) => {
    const { now: was, undo: steps } = typedNow();
    feedback('tap');
    getSaveStore().update(
      setTyped({ now: { ...was, at: i, max: whole ? was.max : Math.max(was.max, i) }, undo: steps }),
    );
  };
  const close = () => {
    setAsking(false);
  };
  usePuzzleKeys({
    digit: put,
    erase: back,
    undo: back,
    redo: () => undefined,
    more: (k, onControl) =>
      (k === ' ' && !onControl) || k === '0' || k === '.'
        ? () => {
            put(0);
          }
        : null,
  });

  // the number that clashes: the one picked or just typed if it does, else the first. The others look at it
  const at = bad.includes(now.at) ? now.at : bad.includes(last) ? last : bad[0];
  const by = at === undefined ? null : clashesOf(board, at);
  const clash = at === undefined || !by ? null : { at, by: by.by };
  const words = by && at !== undefined ? clashWords(board[at] ?? 0, by.lines, by.by.length) : wordsFor(said);
  const where = pink.map(place).join('; ');
  const heard = words + (where ? ` Pink: ${where}.` : '');
  useEffect(() => {
    if (heard) announce(heard);
  }, [heard]);
  const rest = restOf(now.max);

  return (
    <Stage className="own">
      <StageTop
        leading={
          <IconButton label="Close" href={playHref()}>
            <IconClose />
          </IconButton>
        }
        action={
          cameBack && now.max > 0 ? (
            <button
              type="button"
              className="ui-word-btn"
              disabled={!canSave}
              onClick={() => {
                setAsking(true);
              }}
            >
              Start over
            </button>
          ) : null
        }
      >
        <h1 id="screen-title" className="own-title" tabIndex={-1}>
          Type in a puzzle
        </h1>
      </StageTop>
      <Board
        values={board}
        given={board.map(Boolean)}
        // only the number in the way flips: the ones it clashes with stay as they are, and look at it
        wrong={new Set(bad.filter((i) => !clash?.by.includes(i)))}
        clash={clash}
        marks={Object.fromEntries(pink.filter((i) => i !== now.at).map((i) => [i, 'fill' as const]))}
        selected={now.at < 0 ? null : now.at}
        onSelect={pick}
        beams={now.at >= 0 && !clash ? [{ unit: rowOf(now.at), from: rowOf(now.at) * 9 }] : []}
        behind={
          rest ? (
            <svg className="own-rest" viewBox="0 0 9 9" preserveAspectRatio="none">
              <path d={rest} />
            </svg>
          ) : null
        }
        highlightPeers={false}
        highlightSame={false}
        flash={flash}
      />
      {said?.k === 'ready' && now.at < 0 ? (
        <Ready b={now.b} />
      ) : (
        <div className="stage-side">
          <div className="stage-voice">
            <p className="stage-voice-in" key={words}>
              {words}
            </p>
          </div>
          <div className="puzzle-pad own-pad">
            <div className="puzzle-pad-keys">
              <NumberPad
                onDigit={put}
                onErase={back}
                noErase
                tenth={
                  <button
                    type="button"
                    className="number-pad-key number-pad-erase"
                    disabled={!undo.length}
                    onClick={back}
                  >
                    <IconUndo />
                    <span className="number-pad-erase-l">Undo</span>
                    <HapticTick disabled={!undo.length} />
                  </button>
                }
              />
            </div>
            <button
              type="button"
              className="own-bar"
              disabled={now.at < 0}
              onClick={() => {
                put(0);
              }}
            >
              Empty
              <HapticTick disabled={now.at < 0} />
            </button>
          </div>
        </div>
      )}
      <Dialog
        open={asking}
        title="Start over?"
        onClose={close}
        actions={[
          { label: 'Keep typing', onClick: close },
          {
            label: 'Yes, start over',
            destructive: true,
            onClick: () => {
              close();
              setFlash(null);
              getSaveStore().update(setTyped(null));
            },
          },
        ]}
      >
        This clears the numbers you typed.
      </Dialog>
    </Stage>
  );
}

/** It works: what kind of puzzle it is, and the way into it. */
function Ready({ b }: { b: string }) {
  const { start, asking } = useStartExtra();
  const level = useMemo(() => levelWords(readBoard(b)), [b]);
  const words = level ? `This is ${level}` : CANT_EXPLAIN;
  useEffect(() => {
    announce(words);
  }, [words]);
  return (
    <>
      <StageUnder
        foot={
          <StageButtons
            main={{
              label: 'Play this puzzle',
              onClick: () => {
                start({ name: puzzleCode(b), kind: 'own' });
              },
            }}
          />
        }
      >
        <h2 className="own-ready">{words}</h2>
      </StageUnder>
      {asking}
    </>
  );
}

/** The squares not reached yet, as one shape. */
function restOf(max: number): string {
  const r = Math.floor(max / 9),
    c = max % 9;
  return max > 80 ? '' : `M${String(c)} ${String(r)}H9V9H0V${String(r + 1)}H${String(c)}Z`;
}
