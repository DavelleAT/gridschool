// A board of the round once more, from its end: as it was when its move was found, with the answer on it (F4). It has the
// round's own layout, so the board is where it was; Back, or Escape, goes to the end.
import { useEffect, useEffectEvent, useMemo, useRef } from 'react';
import { foundWords, values } from '../../engine';
import { useFieldTop } from '../../shell/theme';
import { Board } from '../../ui/board/Board';
import { guardDoubleTap } from '../../ui/guard';
import { IconButton } from '../../ui/IconButton';
import { IconBack } from '../../ui/icons';
import { StageTop } from '../../ui/ScreenHeader';
import { Stage } from '../../ui/stage/Stage';
import { StepLines } from '../learn/StepLines';
import { useFitWords } from '../learn/useFitWords';
import { MovePic, SeeSay, type Got } from './SeeParts';
import { moveView } from './seeView';
import { seeSizes } from './seeWords';
import '../learn/LessonPlayer.css';
import '../learn/AskStage.css';
import './See.css';

export function SeeAgain({ one, onBack }: { one: Got; onBack: () => void }) {
  const { at, mv, told } = one;
  const headline = useRef<HTMLDivElement>(null);
  const { fit, say, probe, board } = useFitWords({ sizes: seeSizes });
  useFieldTop();
  useEffect(() => {
    headline.current?.focus({ preventScroll: true });
  }, []);
  const leave = useEffectEvent(onBack);
  useEffect(() => {
    // before Escape means leaving for Today
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      leave();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
    };
  }, []);
  const notes = useMemo(() => at.m.map((x, i) => (at.b[i] ? [] : values(x))), [at]);
  const { lines, tie, ...drawn } = useMemo(() => moveView(at, mv, () => true), [at, mv]);
  const link = lines.length ? <StepLines lines={lines} tie={tie} /> : null;
  return (
    <Stage className="teach ask see see-again">
      <div className="teach-field ui-field">
        <StageTop
          leading={
            <IconButton
              label="Back"
              onClick={(e) => {
                // Close is in the same place on the end
                guardDoubleTap(e);
                onBack();
              }}
            >
              <IconBack />
            </IconButton>
          }
          action={
            <span className="see-pic">
              <MovePic mv={mv} />
            </span>
          }
        />
        <SeeSay
          words={foundWords(at, mv, told ? 'shown' : 'saw')}
          again={0}
          big={false}
          fit={fit}
          say={say}
          probe={probe}
          headline={headline}
        />
      </div>
      <div className="stage-board" ref={board} style={fit?.board ? { width: `${String(fit.board)}px` } : undefined}>
        <Board
          className="see-board"
          values={at.b}
          given={at.given}
          notes={notes}
          {...drawn}
          label="Sudoku board"
          highlightPeers={false}
          highlightSame={false}
          overlay={tie ? null : link}
          behind={tie ? link : null}
        />
      </div>
      <div className="teach-foot" />
    </Stage>
  );
}
