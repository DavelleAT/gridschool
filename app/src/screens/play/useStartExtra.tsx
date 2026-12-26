// Starting a puzzle typed in, sent or of the day. None of them ends another, up to the ten that can be open: then it asks
// first, naming the one played longest ago.
import { useState, type ReactNode } from 'react';
import {
  extraToEnd,
  getSaveStore,
  keepFriendSolve,
  localDay,
  readExtra,
  setExtraPlaying,
  setTyped,
  startExtra,
  type ExtraKind,
  type ExtraPuzzle,
  type FriendSolve,
} from '../../save';
import { hrefFor, navigate } from '../../shell/router';
import { Dialog } from '../../ui/Dialog';
import { setClosedLink } from '../visit';
import { extraInText } from './extraPuzzle';
import { openPuzzle } from './intent';
import { doneWords } from './model';

interface Start {
  name: string;
  kind: ExtraKind;
  /** the page it's started from doesn't come back (a link) */
  replace?: boolean;
  /** the time to beat that came with it */
  friend?: FriendSolve | null;
}
/**
 * Opens it with its clock running: the one with these numbers that's still open, or a new one. With no room it ends the
 * one they said yes to (`told`), and only as they were told about it: played since in another tab, say, and nothing
 * changes. Returns the one to ask about then, or null. A day's that's finished opens on its ending, as from Today.
 */
function open({ name, kind, replace, friend }: Start, told: ExtraPuzzle | null): ExtraPuzzle | null {
  const store = getSaveStore();
  const now = new Date();
  const change = startExtra({
    name,
    kind,
    mode: store.get().play.mode,
    now: now.getTime(),
    today: localDay(now),
    end: told,
  });
  const ended = kind === 'day' && !!readExtra(store.get(), name)?.game?.data.finished;
  const saved = store.update((s) => {
    const next = (ended ? setExtraPlaying(name) : change)(s);
    if (!ended && extraToEnd(next, name)) return next;
    // one that was typed in is done being typed, once it's open
    if (kind === 'own') return setTyped(null)(next);
    return friend ? keepFriendSolve(friend)(next) : next;
  });
  if (!saved) return null;
  const full = ended ? null : extraToEnd(store.get(), name);
  if (full) return full;
  setClosedLink(null);
  openPuzzle('resume');
  if (replace) window.location.replace(hrefFor('play', 'x', name));
  else navigate('play', 'x', name);
  return null;
}

export function useStartExtra(): { start: (puzzle: Start) => void; asking: ReactNode } {
  const [ask, setAsk] = useState<{ puzzle: Start; over: ExtraPuzzle } | null>(null);
  const close = () => {
    setAsk(null);
  };
  const start = (puzzle: Start, told: ExtraPuzzle | null) => {
    const over = open(puzzle, told);
    setAsk(over && { puzzle, over });
  };
  const over = ask?.over;
  const given = over ? Array.from(over.given, Number) : [];
  const far = doneWords(over?.game?.data.b ?? given, given);
  return {
    start: (puzzle) => {
      start(puzzle, null);
    },
    asking: (
      <Dialog
        // asked again, it's a new question: it opens afresh, and is read out
        key={over && `${over.name} ${String(over.at)}`}
        open={!!ask}
        title="Too many puzzles are open"
        onClose={close}
        actions={[
          {
            label: 'Go to Play',
            onClick: () => {
              close();
              navigate(getSaveStore().get().app.welcomed ? 'play' : 'welcome');
            },
          },
          {
            label: 'Yes, end it',
            destructive: true,
            onClick: () => {
              if (ask) start(ask.puzzle, ask.over);
            },
          },
        ]}
      >
        {over ? `Starting this one ends ${[extraInText(over), far.toLowerCase()].filter(Boolean).join(', ')}.` : null}
      </Dialog>
    ),
  };
}
