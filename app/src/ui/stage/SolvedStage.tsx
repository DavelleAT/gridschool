// Solved. Green spreads from the last square you filled, which rises and smiles. Then each number takes its turn, 1 to 9,
// and yours finishes. Tap a number to see all nine of it. Under the board: the time, the best it beat, and the ways on.
// A new best has no screen of its own: the old time is struck out beside the new one.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useFieldTop } from '../../shell/theme';
import { Board } from '../board/Board';
import { DIGITS, colOf, rowOf } from '../board/boardLogic';
import { drop, hop } from '../board/boardMotion';
import { feedback } from '../feedback';
import { Stage, StageButtons, StageUnder, type StageButton } from './Stage';

export interface SolvedStageProps {
  /** 81 numbers, all right. */
  values: readonly number[];
  given: readonly boolean[];
  /** The square filled last. */
  last: number;
  /** The h1 (id screen-title), and a line under it. */
  children: ReactNode;
  /** A row over the buttons: what to practice. */
  practice?: ReactNode;
  main: StageButton;
  other?: StageButton | undefined;
  /** The way out, at the top (a lesson's). */
  close?: ReactNode;
}

export function SolvedStage({ values, given, last, children, practice, main, other, close }: SolvedStageProps) {
  useFieldTop();
  const board = useRef<HTMLDivElement>(null);
  // the square that's smiling, whose number the board is showing
  const [at, setAt] = useState(last);
  const [spread, setSpread] = useState<CSSProperties | undefined>();
  const moves = useRef<Animation[]>([]);
  const cells = () => [...(board.current?.querySelectorAll('.board-cell') ?? [])];
  const stop = () => {
    for (const a of moves.current) a.cancel();
    moves.current = [];
  };

  useLayoutEffect(() => {
    const box = board.current?.getBoundingClientRect();
    if (!box) return;
    const px = (k: number, from: number, size: number) => `${String(Math.round(from + ((k + 0.5) / 9) * size))}px`;
    setSpread({
      '--fx': px(colOf(last), box.left, box.width),
      '--fy': px(rowOf(last), box.top, box.height),
    } as CSSProperties);
  }, [last]);
  useEffect(() => {
    const all = cells();
    drop(all[last]);
    const mine = values[last];
    [...DIGITS.filter((d) => d !== mine), mine].forEach((d, k) => {
      const list = values.flatMap((v, i) => (v === d ? [i] : []));
      hop(all, list, last, 1250 + k * 190, moves.current);
    });
    return stop;
  }, [last, values]);

  const show = (i: number) => {
    stop();
    setAt(i);
    hop(
      cells(),
      values.flatMap((v, j) => (v === values[i] ? [j] : [])),
      i,
    );
    feedback('tap');
  };
  const solved = useMemo(() => ({ last: at, star: values[at] ?? 0 }), [at, values]);
  return (
    <Stage className="is-solved">
      <div className="stage-flood" style={spread} />
      <div className="ui-stage-top">{close}</div>
      <Board
        ref={board}
        values={values}
        given={given}
        solved={solved}
        onSelect={show}
        label="Solved board. Pick a number to see all nine."
        {...(at === last ? {} : { style: { '--rise': '0s' } as CSSProperties })}
      />
      <StageUnder
        foot={
          <>
            {practice}
            <StageButtons main={main} {...(other ? { other } : {})} variant="line" />
          </>
        }
      >
        {children}
      </StageUnder>
    </Stage>
  );
}
