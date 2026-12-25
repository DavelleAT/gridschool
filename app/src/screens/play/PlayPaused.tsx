// Paused: the board is covered (its numbers aren't drawn at all, so the clock stays fair), and the number with the most
// left to place rests in the middle. How far you've come, Keep playing, and Start over, which asks first.
import { useState } from 'react';
import { RESTORE_MESSAGES, useSaveStatus } from '../../save';
import type { PlayGame } from '../../engine';
import { ClosedEyes } from '../../ui/board/Eyes';
import { Dialog } from '../../ui/Dialog';
import { IconButton } from '../../ui/IconButton';
import { IconClose } from '../../ui/icons';
import { StageTop } from '../../ui/ScreenHeader';
import { Stage, StageButtons, StageUnder } from '../../ui/stage/Stage';
import { doneWords, restingNumber } from './model';
import { SendButton } from './SendButton';

export function PlayPaused({
  game,
  onLeave,
  onResume,
  onRestart,
}: {
  game: PlayGame;
  onLeave: () => void;
  onResume: () => void;
  onRestart: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const { canSave, takeOver } = useSaveStatus();
  const n = restingNumber(game.data.b);
  const line = canSave ? doneWords(game.data.b, game.given) : RESTORE_MESSAGES.otherTab;
  const close = () => {
    setAsking(false);
  };
  return (
    <Stage>
      <StageTop
        leading={
          <IconButton label="Leave puzzle" onClick={onLeave}>
            <IconClose />
          </IconButton>
        }
        action={<SendButton given={game.given} />}
      />
      <div className="stage-rest" aria-hidden="true">
        <div className="stage-rest-tile">
          <span className="stage-rest-num">
            {n}
            <ClosedEyes d={n} mood="rest" />
          </span>
        </div>
      </div>
      <StageUnder
        foot={
          canSave ? (
            <StageButtons
              main={{ label: 'Keep playing', onClick: onResume }}
              other={{
                label: 'Start over',
                onClick: () => {
                  setAsking(true);
                },
              }}
            />
          ) : (
            <StageButtons main={{ label: 'Use this tab', onClick: takeOver }} />
          )
        }
      >
        <h1 id="screen-title" tabIndex={-1}>
          Paused
        </h1>
        {line ? <p role="status">{line}</p> : null}
      </StageUnder>
      <Dialog
        open={asking}
        title="Start over?"
        onClose={close}
        actions={[
          {
            label: 'Keep playing',
            onClick: () => {
              close();
              onResume();
            },
          },
          {
            label: 'Yes, start over',
            destructive: true,
            onClick: () => {
              close();
              onRestart();
            },
          },
        ]}
      >
        This clears your numbers and notes. It can’t be undone.
      </Dialog>
    </Stage>
  );
}
