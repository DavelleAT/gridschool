// "Quit puzzle?": asked before one goes with your numbers or notes on it. It names the puzzle: Play's row can have ten.
import { useSave } from '../../save';
import { Dialog } from '../../ui/Dialog';
import { placeInText, type Place } from './openPuzzle';

interface Props {
  /** the puzzle; null: nothing is asked */
  at: Place | null;
  onClose: () => void;
  onKeep: () => void;
  onQuit: () => void;
}

export function AskQuit({ at, onClose, onKeep, onQuit }: Props) {
  const name = useSave((s) => (at === null ? '' : placeInText(s, at)));
  return (
    <Dialog
      open={at !== null}
      title="Quit puzzle?"
      onClose={onClose}
      actions={[
        {
          label: 'Keep playing',
          onClick: () => {
            onClose();
            onKeep();
          },
        },
        {
          label: 'Yes, quit',
          destructive: true,
          onClick: () => {
            onClose();
            onQuit();
          },
        },
      ]}
    >
      {`You’ll lose your numbers and notes in ${name}.`}
    </Dialog>
  );
}
