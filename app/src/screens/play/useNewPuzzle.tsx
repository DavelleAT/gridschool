// New puzzle, where there's no next one of the same kind (the puzzle of the day, one typed in or sent): one at the level
// played last (F5). It asks first when one is open there.
import { useState, type ReactNode } from 'react';
import { readPlayGame, useSave, useSaveStatus } from '../../save';
import { navigate } from '../../shell/router';
import { announce } from '../../ui/announce';
import { AskNew } from './AskNew';
import { levelName, startNewPuzzle } from './model';
import { useOpen } from './openPuzzle';

export function useNewPuzzle(): { startNew: () => void; asking: ReactNode } {
  const save = useSave((s) => s);
  const { canSave } = useSaveStatus();
  const { level, mode } = save.play;
  const open = useOpen();
  const [asking, setAsking] = useState(false);
  const left = readPlayGame(save, level);
  const start = () => {
    announce(`New ${levelName(level)} puzzle.`, { carry: true });
    open(level, startNewPuzzle(level, mode));
  };
  return {
    startNew: () => {
      // this tab can't start one: Play says why
      if (!canSave) navigate('play');
      else if (left && !left.data.finished) setAsking(true);
      else start();
    },
    asking: (
      <AskNew
        open={asking}
        at={level}
        onClose={() => {
          setAsking(false);
        }}
        onKeep={() => {
          open(level);
        }}
        onStart={start}
      />
    ),
  };
}
