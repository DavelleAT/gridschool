// The win, wherever a puzzle ends: green spreads from the last square you filled, which rises and smiles. Then each
// number takes its turn, 1 to 9, and yours finishes. Tap a number to see all nine of it.
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import type { BoardProps } from '../board/Board';
import { DIGITS, colOf, rowOf } from '../board/boardLogic';
import { drop, hop } from '../board/boardMotion';
import { feedback } from '../feedback';
import { endWinSound } from '../sound';

export interface Win {
  /** where the green spreads from: the flood's style */
  spread: CSSProperties | undefined;
  board: Pick<BoardProps, 'values' | 'given' | 'solved' | 'onSelect' | 'label' | 'className' | 'style'>;
}

/** `ref`: the board's. `on`: the win is what's on the board. Play's Solved puts a replay there; coming back, the board turns green at once. */
export function useWin(
  ref: RefObject<HTMLDivElement | null>,
  values: readonly number[],
  given: readonly boolean[],
  last: number,
  on = true,
): Win {
  // the square that's smiling, whose number the board is showing
  const [at, setAt] = useState(last);
  const [spread, setSpread] = useState<CSSProperties | undefined>();
  const [left, setLeft] = useState(false);
  if (!on && !left) setLeft(true);
  const moves = useRef<Animation[]>([]);
  const cells = useCallback(() => [...(ref.current?.querySelectorAll('.board-cell') ?? [])], [ref]);
  const stop = () => {
    for (const a of moves.current) a.cancel();
    moves.current = [];
  };

  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const px = (k: number, from: number, size: number) => `${String(Math.round(from + ((k + 0.5) / 9) * size))}px`;
    setSpread({
      '--fx': px(colOf(last), box.left, box.width),
      '--fy': px(rowOf(last), box.top, box.height),
    } as CSSProperties);
  }, [ref, last]);
  useEffect(() => {
    const all = cells();
    drop(all[last]);
    const mine = values[last];
    [...DIGITS.filter((d) => d !== mine), mine].forEach((d, k) => {
      const list = values.flatMap((v, i) => (v === d ? [i] : []));
      hop(all, list, last, 1250 + k * 190, moves.current);
    });
    return stop;
  }, [cells, last, values]);
  useEffect(() => {
    if (!on) stop();
  }, [on]);
  useEffect(() => {
    // React's trial run in development opens and closes a screen at once: the win has only just been asked for
    let open = false;
    queueMicrotask(() => (open = true));
    return () => {
      if (open) endWinSound();
    };
  }, []);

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
  return {
    spread,
    board: {
      values,
      given,
      solved,
      onSelect: show,
      label: 'Solved board. Pick a number to see all nine.',
      ...(left ? { className: 'is-calm' } : {}),
      ...(at === last && !left ? {} : { style: { '--rise': '0s' } as CSSProperties }),
    },
  };
}
