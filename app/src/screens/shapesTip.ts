// The first time a mistake is shown on a board, one line says the color-blind shapes setting exists (E7): it's off to
// start with. Once ever, and never with the shapes already on.
import { useEffect, useRef } from 'react';
import { getSaveStore, markShapesTip } from '../save';
import { useToast } from '../ui/useToast';

/** After the mistake's own words: the board, the coach and a screen reader have said what's wrong first. */
export const SHAPES_TIP_MS = 1600;
export const SHAPES_TIP = 'Color-blind shapes are in Settings.';

/** Call what it returns when a mistake shows. Once `over` (the puzzle is solved) a tip still waiting is dropped, and
 *  comes with the next mistake instead; one that's up goes. It never talks over Solved. */
export function useShapesTip(over = false): () => void {
  const toast = useToast();
  const timer = useRef(0);
  const hide = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!over) return;
    window.clearTimeout(timer.current);
    hide.current?.();
  }, [over]);
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    [],
  );
  return () => {
    const store = getSaveStore();
    const due = () => !store.get().app.shapesTip && !store.get().settings.colorBlindShapes && store.getStatus().canSave;
    if (!due()) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (!due()) return;
      store.update(markShapesTip);
      hide.current = toast(SHAPES_TIP);
    }, SHAPES_TIP_MS);
  };
}
