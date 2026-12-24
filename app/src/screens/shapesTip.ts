// The first time a mistake is shown on a board, one line says the color-blind shapes setting exists (E7): it's off to
// start with. Once ever, and never with the shapes already on. It waits for the line of words under the board to be
// free, so it covers nothing and never talks over what's wrong.
import { useEffect, useRef, useState } from 'react';
import { getSaveStore, markShapesTip } from '../save';
import { announce } from '../ui/announce';

/** How long it stays, from when it first shows. */
export const SHAPES_TIP_MS = 6000;
export const SHAPES_TIP = 'Color-blind shapes are in Settings.';

const due = () => {
  const store = getSaveStore();
  return !store.get().app.shapesTip && !store.get().settings.colorBlindShapes && store.getStatus().canSave;
};

/** `free`: the line has nothing else to say, and the puzzle isn't solved. Call `mention` when a mistake shows, and put
 *  `line` where the words go ('' for nothing). */
export function useShapesTip(free: boolean): { mention: () => void; line: string } {
  const [waiting, setWaiting] = useState(false);
  const timer = useRef(0);
  const shown = waiting && free;
  useEffect(() => {
    if (!shown || timer.current) return;
    getSaveStore().update(markShapesTip);
    announce(SHAPES_TIP);
    timer.current = window.setTimeout(() => {
      setWaiting(false);
    }, SHAPES_TIP_MS);
  }, [shown]);
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      timer.current = 0;
    },
    [],
  );
  return {
    mention: () => {
      if (due()) setWaiting(true);
    },
    line: shown ? SHAPES_TIP : '',
  };
}
