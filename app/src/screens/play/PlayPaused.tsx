// Paused: the board is covered (its numbers aren't drawn at all, so the clock stays fair), and the number with the most
// left to place rests in the middle. Which puzzle it is and its time, Keep playing, and Quit puzzle, which asks first when
// there's something to lose.
import { useState } from 'react';
import { RESTORE_MESSAGES, getSaveStore, useSave, useSaveStatus, useSettings, type Recipe } from '../../save';
import type { PlayGame } from '../../engine';
import { ClosedEyes } from '../../ui/board/Eyes';
import { IconButton } from '../../ui/IconButton';
import { IconClose } from '../../ui/icons';
import { StageTop } from '../../ui/ScreenHeader';
import { Stage, StageButtons, StageUnder } from '../../ui/stage/Stage';
import { AskQuit } from './AskQuit';
import { clock, clockWords, hasYours, restingNumber } from './model';
import { nameOfPlace, placeIn, quitPlace } from './openPuzzle';
import { SendPuzzle } from '../dare/SendPuzzle';

export function PlayPaused({
  game,
  onLeave,
  onResume,
  onQuit,
}: {
  game: PlayGame;
  onLeave: () => void;
  onResume: () => void;
  onQuit: (change: Recipe) => void;
}) {
  // the change a yes makes: it quits the puzzle that was asked about
  const [asking, setAsking] = useState<{ quit: Recipe } | null>(null);
  const { canSave, takeOver } = useSaveStatus();
  const [{ showTimer }] = useSettings();
  const at = placeIn(game);
  const name = useSave((s) => nameOfPlace(s, at));
  const n = restingNumber(game.data.b);
  return (
    <Stage>
      <StageTop
        leading={
          <IconButton label="Leave puzzle" onClick={onLeave}>
            <IconClose />
          </IconButton>
        }
        action={<SendPuzzle game={game} />}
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
        centered
        foot={
          canSave ? (
            <StageButtons
              main={{ label: 'Keep playing', onClick: onResume }}
              other={{
                label: 'Quit puzzle',
                onClick: () => {
                  const quit = quitPlace(getSaveStore().get(), at, game.given);
                  if (hasYours(game.data, game.given)) setAsking({ quit });
                  else onQuit(quit);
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
        {canSave ? (
          <p>
            {name}
            {showTimer ? (
              <>
                <span aria-hidden="true">, {clock(game.elapsed)}</span>
                <span className="sr-only">, {clockWords(game.elapsed)}</span>
              </>
            ) : null}
          </p>
        ) : (
          <p role="status">{RESTORE_MESSAGES.otherTab}</p>
        )}
      </StageUnder>
      <AskQuit
        at={asking ? at : null}
        onClose={() => {
          setAsking(null);
        }}
        onKeep={onResume}
        onQuit={() => {
          if (asking) onQuit(asking.quit);
        }}
      />
    </Stage>
  );
}
