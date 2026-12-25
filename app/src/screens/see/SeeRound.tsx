// The boards of a round one after another, or one long puzzle (`long`) that carries on from every move.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import {
  byStrike,
  carryOn,
  elseOn,
  foundWords,
  hintMove,
  lookDigit,
  lookWords,
  moveName,
  movesOn,
  notYetWords,
  values,
  type Mix,
  type Move,
  type SeeBoard,
  type SeeHow,
  type Words,
} from '../../engine';
import { useFieldTop } from '../../shell/theme';
import { Board, type BoardFlash } from '../../ui/board/Board';
import { Button } from '../../ui/Button';
import { feedback } from '../../ui/feedback';
import { guardDoubleTap } from '../../ui/guard';
import { motionOn } from '../../ui/motion';
import { StepMarkers } from '../../ui/Progress';
import { StageTop } from '../../ui/ScreenHeader';
import { endWinSound, playSound } from '../../ui/sound';
import { Stage } from '../../ui/stage/Stage';
import { keyAttr } from '../learn/lessonKeys';
import { StepLines } from '../learn/StepLines';
import { CloseLesson } from '../learn/TeachParts';
import { useFitWords } from '../learn/useFitWords';
import { useKeepFocus } from '../learn/useKeepFocus';
import { OtherTab } from '../OtherTab';
import { OpenSquare } from './OpenSquare';
import { MovePic, SeeSay, type Got } from './SeeParts';
import { lookView, moveView } from './seeView';
import { ASK, FIRST, NEXT, OPENED, seeSizes, toToday } from './seeWords';
import '../learn/LessonPlayer.css';
import '../learn/AskStage.css';
import './See.css';

const RUNGS = ['Hint', 'Where?', 'Show me'] as const;
/** After a strike: the cross is drawn, then the squares that prove it light up, then the other notes that go. */
const PROVE_MS = 480,
  REST_MS = 850;
/** Still looking after this long: Hint steps forward. */
const STUCK_MS = 30_000;
/** Numbers going in one after another. */
const FALL_FIRST_MS = 300,
  FALL_MS = 90;

interface Now {
  /** the square that's open, and the number that's lit */
  sel: number;
  pen: number;
  hint: number;
  miss: { n: number; id: number } | null;
  misses: number;
  cut: readonly [i: number, n: number] | null;
  found: Got | null;
  /** the other notes the move takes out are struck too */
  rest: boolean;
  /** which of the things to see is up: 0 is yours */
  other: number;
}
const FRESH: Now = {
  sel: -1,
  pen: 0,
  hint: 0,
  miss: null,
  misses: 0,
  cut: null,
  found: null,
  rest: false,
  other: 0,
};

/** Each board's moves are looked for once, and before they're wanted: a strike only looks them up. */
const known = new WeakMap<SeeBoard, Move[]>();
const movesOf = (at: SeeBoard): Move[] => {
  const all = known.get(at) ?? movesOn(at);
  known.set(at, all);
  return all;
};

export interface SeeRoundProps {
  /** by their numbers in the file */
  boards: readonly number[];
  boardOf: (n: number) => SeeBoard;
  long?: boolean;
  mix: Mix;
  readOnly: boolean;
  /** This board is on screen. */
  onBoard: (n: number) => void;
  /** A strike, or the app's own (null, as a wrong one). `done`: it was the last board's. */
  onAnswer: (found: Move | null, done: boolean) => void;
  onEnd: (got: readonly Got[]) => void;
  /** The long puzzle's other way on: three boards. */
  onStart?: () => void;
}

export function SeeRound(props: SeeRoundProps) {
  const { boards, boardOf, long = false, mix, readOnly, onBoard, onAnswer, onEnd, onStart } = props;
  const [turn, setTurn] = useState(0);
  const [at, setAt] = useState<SeeBoard>(() => boardOf(boards[0] ?? 0));
  const [now, setNow] = useState<Now>(FRESH);
  const [got, setGot] = useState<readonly Got[]>([]);
  /** numbers going in: how many have landed */
  const [fall, setFall] = useState<{ order: readonly number[]; k: number } | null>(null);
  const [slow, setSlow] = useState(false);
  const all = movesOf(at);
  const easiest = useMemo(() => hintMove(all, mix), [all, mix]);
  const seen = useMemo(() => (now.found ? [now.found.mv, ...elseOn(all, now.found.mv)] : []), [all, now.found]);
  const headline = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const { fit, say, probe, board } = useFitWords({ sizes: seeSizes });
  // how wide the board is now, for the square opened over it
  const [wide, setWide] = useState(402);
  useLayoutEffect(() => {
    if (fit && board.current) setWide(board.current.offsetWidth);
  }, [fit, board]);
  useFieldTop();

  const shown = now.found ? (seen[now.other] ?? now.found.mv) : null;
  const falling = !!fall && fall.k < fall.order.length;
  const solved = !at.b.includes(0);
  const last = !long && turn === boards.length - 1;
  const busy = readOnly || !!now.cut || !!now.found || falling || solved;
  const how: SeeHow = now.other ? 'also' : now.found?.told ? 'shown' : 'saw';
  const ask = turn ? (long ? NEXT : ASK) : long ? ASK : FIRST;
  const words: Words = solved
    ? OPENED
    : shown
      ? foundWords(at, shown, how)
      : now.miss
        ? notYetWords(now.miss.n)
        : now.hint && easiest
          ? lookWords(at, easiest, now.hint)
          : ask;

  // ---------------------------------------------------------------- the boards
  const number = boards[long ? 0 : turn];
  useEffect(() => {
    if (!readOnly && number !== undefined) onBoard(number);
    // each board once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [number, readOnly]);
  /** The board after this one, made while this one is being read. */
  const { found } = now;
  const next = useMemo(() => {
    let made: { board: SeeBoard; order: readonly number[] } | null = null;
    return () => {
      if (!found) return null;
      made ??= long ? carryOn(at, found.mv, mix) : { board: boardOf(boards[turn + 1] ?? 0), order: [] };
      movesOf(made.board);
      return made;
    };
    // a new one for each board and each move found on it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, found]);
  useEffect(() => {
    if (!now.rest || last) return;
    const t = window.setTimeout(next, 60);
    return () => {
      window.clearTimeout(t);
    };
  }, [now.rest, last, next]);

  // ---------------------------------------------------------------- finding
  const strike = (i: number, n: number) => {
    if (busy) return;
    const mv = byStrike(at, all, mix, i, n);
    if (mv) {
      feedback('right', { n });
      setNow((s) => ({ ...s, cut: [i, n], miss: null }));
      onAnswer(mv, last);
      return;
    }
    feedback('wrong');
    setNow((s) => ({ ...s, miss: { n, id: s.misses }, misses: s.misses + 1 }));
    onAnswer(null, false);
  };
  useEffect(() => {
    if (!now.cut || now.found) return;
    const [i, n] = now.cut;
    const t = window.setTimeout(() => {
      const mv = byStrike(at, all, mix, i, n);
      if (!mv) return;
      const one = { at, mv, told: false };
      setNow((s) => ({ ...s, sel: -1, pen: 0, found: one }));
      setGot((g) => [...g, one]);
    }, PROVE_MS);
    return () => {
      window.clearTimeout(t);
    };
  }, [now.cut, now.found, at, all, mix]);
  useEffect(() => {
    if (!now.found || now.rest) return;
    const t = window.setTimeout(() => {
      setNow((s) => ({ ...s, rest: true }));
    }, REST_MS);
    return () => {
      window.clearTimeout(t);
    };
  }, [now.found, now.rest]);

  const tap = (i: number) => {
    if (busy) return;
    const n = at.b[i];
    // a number on the board lights that number everywhere
    if (n) setNow((s) => ({ ...s, sel: -1, pen: s.pen === n ? 0 : n, miss: null }));
    else setNow((s) => ({ ...s, sel: s.sel === i ? -1 : i, miss: null }));
    feedback('tap');
  };
  const help = (e: MouseEvent) => {
    if (!easiest || busy) return;
    if (now.hint < 2) {
      setNow((s) => ({
        ...s,
        hint: s.hint + 1,
        miss: null,
        sel: -1,
        pen: s.hint ? 0 : lookDigit(at, easiest),
      }));
      return;
    }
    guardDoubleTap(e);
    const one = { at, mv: easiest, told: true };
    setNow({ ...FRESH, found: one });
    setGot((g) => [...g, one]);
    onAnswer(null, last);
  };
  // still looking: Hint turns pink
  useEffect(() => {
    if (busy) return;
    const t = window.setTimeout(() => {
      setSlow(true);
    }, STUCK_MS);
    return () => {
      window.clearTimeout(t);
      setSlow(false);
    };
  }, [turn, busy, now.hint]);

  // the open square closes on Escape, before Escape means leaving; and the focus is on its square again
  const opened = now.sel >= 0 && !now.found && !falling;
  const { sel } = now;
  useEffect(() => {
    if (!opened) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      setNow((s) => (s.cut ? s : { ...s, sel: -1 }));
      board.current?.querySelector<HTMLElement>(`.board-cell[data-i="${String(sel)}"]`)?.focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
    };
  }, [opened, sel, board]);
  useKeepFocus(foot, headline, !!now.found || (solved && !falling));

  // ---------------------------------------------------------------- going on
  const goOn = (e: MouseEvent) => {
    guardDoubleTap(e);
    if (last) {
      onEnd(got);
      return;
    }
    const to = next();
    if (!to) return;
    headline.current?.focus({ preventScroll: true });
    setNow(FRESH);
    setTurn(turn + 1);
    setAt(to.board);
    if (long) setFall({ order: to.order, k: motionOn() ? 0 : to.order.length });
  };
  useEffect(() => {
    if (!falling) return;
    const t = window.setTimeout(
      () => {
        // each number's own note, and no buzz: nobody tapped it
        const n = at.b[fall.order[fall.k] ?? -1];
        if (n) playSound('place', { n });
        setFall({ ...fall, k: fall.k + 1 });
      },
      fall.k ? FALL_MS : FALL_FIRST_MS,
    );
    return () => {
      window.clearTimeout(t);
    };
  }, [falling, fall, at]);
  // the last number in rises and smiles: one with room to, away from the board's edge
  const over = solved && !falling;
  const star = over && fall ? (fall.order.findLast(inside) ?? fall.order.at(-1) ?? -1) : -1;
  const starred = at.b[star] ?? 0;
  useEffect(() => {
    if (!over) return;
    feedback('solved', { n: starred });
    return endWinSound;
  }, [over, starred]);

  // ---------------------------------------------------------------- the board
  const boardNow = useMemo(() => {
    const waiting = new Set(fall?.order.slice(fall.k));
    return at.b.map((v, i) => (waiting.has(i) ? 0 : v));
  }, [at, fall]);
  const notes = useMemo(() => at.m.map((x, i) => (at.b[i] ? [] : values(x))), [at]);
  const landed = fall?.k ? fall.order[fall.k - 1] : undefined;
  const flash: BoardFlash | null =
    landed === undefined ? null : { cell: landed, kind: 'pop', id: turn * 100 + (fall?.k ?? 0) };
  const { cut, rest, other, pen, hint } = now;
  const view = useMemo(
    () =>
      shown
        ? moveView(at, shown, (i, n) => rest || other > 0 || (cut?.[0] === i && cut[1] === n))
        : lookView(at, { pen, hint, cut }, easiest),
    [at, shown, rest, other, cut, pen, hint, easiest],
  );
  const { lines, tie, ...drawn } = view;
  const link = lines.length ? <StepLines key={String(shown?.key)} lines={lines} tie={tie} /> : null;
  const pushy = now.misses > 1 || slow;

  let under: ReactNode;
  if (solved)
    under = (
      <>
        <Button
          variant="quiet"
          disabled={falling}
          onClick={(e) => {
            guardDoubleTap(e);
            onStart?.();
          }}
        >
          Start over
        </Button>
        <Button
          key="main"
          {...keyAttr('main')}
          disabled={falling}
          onClick={(e) => {
            guardDoubleTap(e);
            onEnd(got);
          }}
        >
          Another
        </Button>
      </>
    );
  else if (now.found)
    under = (
      <>
        {seen.length > 1 ? (
          <Button
            variant="quiet"
            onClick={() => {
              setNow((s) => ({ ...s, rest: true, other: (s.other + 1) % seen.length }));
            }}
          >
            What else?
          </Button>
        ) : null}
        <Button key="main" {...keyAttr('main')} onClick={goOn}>
          Next
        </Button>
      </>
    );
  else
    under = (
      <Button
        key="hint"
        variant={pushy ? 'main' : 'quiet'}
        haptic
        disabled={readOnly || !easiest}
        {...keyAttr('hint')}
        onClick={help}
      >
        {RUNGS[now.hint]}
      </Button>
    );

  return (
    <Stage className={'teach ask see' + (long ? ' see-is-long' : '')}>
      <div className="teach-field ui-field">
        <StageTop
          leading={<CloseLesson {...toToday} />}
          {...(!long && shown
            ? {
                action: (
                  <span className="see-pic" key={moveName(shown)}>
                    <MovePic mv={shown} />
                  </span>
                ),
              }
            : {})}
        >
          {long ? (
            got.length ? (
              <div className="see-trail" role="img" aria-label={got.map((g) => moveName(g.mv)).join(', ')}>
                {got.map((g, k) => (
                  <i key={k} className={g.told ? 'is-told' : undefined}>
                    <MovePic mv={g.mv} />
                  </i>
                ))}
              </div>
            ) : null
          ) : (
            <StepMarkers
              steps={boards.map((_, k) => (k < turn ? 'done' : k === turn ? 'now' : 'later'))}
              label={`Board ${String(turn + 1)} of ${String(boards.length)}`}
            />
          )}
        </StageTop>
        <OtherTab />
        <SeeSay
          words={words}
          again={now.miss?.id ?? 0}
          big={solved || words === ask}
          fit={fit}
          say={say}
          probe={probe}
          headline={headline}
        />
      </div>
      <div className="stage-board" ref={board} style={fit?.board ? { width: `${String(fit.board)}px` } : undefined}>
        <Board
          key={long ? 'long' : turn}
          className="see-board"
          values={boardNow}
          given={at.given}
          notes={notes}
          {...drawn}
          label="Sudoku board"
          selected={opened ? now.sel : null}
          highlightPeers={false}
          highlightSame={false}
          flash={flash}
          solved={star < 0 ? null : { last: star, star: starred }}
          onPress={tap}
          overlay={tie ? null : link}
          behind={tie ? link : null}
        />
        {opened ? (
          <OpenSquare
            key={now.sel}
            i={now.sel}
            width={wide}
            notes={notes[now.sel] ?? []}
            cut={now.cut?.[1] ?? 0}
            no={now.miss}
            onPick={(n) => {
              strike(now.sel, n);
            }}
          />
        ) : null}
      </div>
      <div className="teach-foot" ref={foot}>
        {under}
      </div>
    </Stage>
  );
}
const inside = (i: number) => i > 8 && i < 72 && i % 9 > 0 && i % 9 < 8;
