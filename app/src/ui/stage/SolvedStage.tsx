// Solved, for a lesson's puzzle and the first sudoku: the win (useWin), and under the board what it counted for and the
// ways on. Play's own is screens/play/PlaySolved.tsx, which can also play the puzzle's skills again.
import { useRef, type ReactNode } from 'react';
import { useFieldTop } from '../../shell/theme';
import { Board } from '../board/Board';
import { Stage, StageButtons, StageUnder, type StageButton } from './Stage';
import { useWin } from './useWin';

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
  /** The Sound switch, the once it shows here (screens/SoundOnce). */
  sound?: ReactNode;
}

export function SolvedStage({ values, given, last, children, practice, main, other, close, sound }: SolvedStageProps) {
  useFieldTop();
  const board = useRef<HTMLDivElement>(null);
  const win = useWin(board, values, given, last);
  return (
    <Stage className="is-solved">
      <div className="stage-flood" style={win.spread} />
      <div className="ui-stage-top">
        {close}
        {sound ? <div className="ui-stage-top-mid">{sound}</div> : null}
      </div>
      <Board ref={board} {...win.board} />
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
