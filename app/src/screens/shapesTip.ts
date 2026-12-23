// The first time a mistake is shown on a board, one line says the color-blind shapes setting exists (E7): it's off to
// start with, and until then a mistake is mostly a color. Once ever, and never with the shapes already on.
import { createElement, useEffect, useRef } from 'react';
import { getSaveStore, markShapesTip } from '../save';
import { IconGear } from '../ui/icons';
import { useToast } from '../ui/useToast';

/** After the mistake's own words: the board, the coach and a screen reader have said what's wrong first. */
export const SHAPES_TIP_MS = 1600;
export const SHAPES_TIP = 'Color-blind shapes are in Settings.';

/** Call it when a mistake shows. */
export function useShapesTip(): () => void {
  const toast = useToast();
  const timer = useRef(0);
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
      // a gear, not the tick: this comes right after a mistake
      toast(SHAPES_TIP, createElement(IconGear));
    }, SHAPES_TIP_MS);
  };
}
