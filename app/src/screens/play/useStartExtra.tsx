// Starting a puzzle typed in, sent or of the day. None of them ends another, up to the ten that can be open: then it asks
// first, naming the one played longest ago.
import { useState, type ReactNode } from 'react';
import { extraToEnd, getSaveStore, localDay, setTyped, startExtra, type ExtraKind, type ExtraPuzzle } from '../../save';
import { hrefFor, navigate } from '../../shell/router';
import { Dialog } from '../../ui/Dialog';
import { extraInText } from './extraPuzzle';
import { openPuzzle } from './intent';
import { doneWords } from './model';

interface Start {
  name: string;
  kind: ExtraKind;
  /** the page it's started from doesn't come back (a link) */
  replace?: boolean;
}
/** Opens it with its clock running: the one with these numbers that's still open, or a new one. */
function open({ name, kind, replace }: Start, end: string | null): boolean {
  const store = getSaveStore();
  const now = new Date();
  const change = startExtra({
    name,
    kind,
    mode: store.get().play.mode,
    now: now.getTime(),
    today: localDay(now),
    end,
  });
  // one that was typed in is done being typed
  if (!store.update((s) => (kind === 'own' ? setTyped(null)(change(s)) : change(s)))) return false;
  openPuzzle('resume');
  if (replace) window.location.replace(hrefFor('play', 'x', name));
  else navigate('play', 'x', name);
  return true;
}

export function useStartExtra(): { start: (puzzle: Start) => void; asking: ReactNode } {
  const [ask, setAsk] = useState<{ puzzle: Start; over: ExtraPuzzle } | null>(null);
  const close = () => {
    setAsk(null);
  };
  const over = ask?.over;
  const given = over ? Array.from(over.given, Number) : [];
  return {
    start: (puzzle) => {
      const full = extraToEnd(getSaveStore().get(), puzzle.name);
      if (full) setAsk({ puzzle, over: full });
      else open(puzzle, null);
    },
    asking: (
      <Dialog
        open={!!ask}
        title="Too many puzzles are open"
        onClose={close}
        actions={[
          {
            label: 'Go to Play',
            onClick: () => {
              close();
              navigate('play');
            },
          },
          {
            label: 'Yes, end it',
            destructive: true,
            onClick: () => {
              close();
              if (ask) open(ask.puzzle, ask.over.name);
            },
          },
        ]}
      >
        {over
          ? `Starting this one ends ${extraInText(over)}, ${doneWords(over.game?.data.b ?? given, given).toLowerCase()}.`
          : null}
      </Dialog>
    ),
  };
}
