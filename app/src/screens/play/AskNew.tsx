// "Start a new puzzle?": asked before a new one ends the one left open in its place.
import { aN } from '../../engine/words';
import { useSave } from '../../save';
import { Dialog } from '../../ui/Dialog';
import { nameOfPlace, useOpenPuzzle, type Place } from './openPuzzle';

interface Props {
  open: boolean;
  /** where the new one goes */
  at: Place;
  onClose: () => void;
  /** Keep playing the one there */
  onKeep: () => void;
  onStart: () => void;
}

export function AskNew({ open, at, onClose, onKeep, onStart }: Props) {
  const there = useOpenPuzzle(at);
  const name = useSave((s) => nameOfPlace(s, at));
  return (
    <Dialog
      open={open}
      title="Start a new puzzle?"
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
          label: 'Yes, new puzzle',
          destructive: true,
          onClick: () => {
            onClose();
            onStart();
          },
        },
      ]}
    >
      {there?.done
        ? `Your ${name} puzzle ${there.board.includes(0) ? `is ${there.done}` : 'has a full board'}. A new one ends it.`
        : `You left ${aN(name)} puzzle open. A new one ends it.`}
    </Dialog>
  );
}
