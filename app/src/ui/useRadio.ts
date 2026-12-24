// A radio group's keys and taps: one stop for Tab, and arrow keys (Home and End too) move the choice, wrapping, as the
// ARIA radio pattern says.
import { useRef, type KeyboardEvent } from 'react';

const STEP: Partial<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

export function useRadio<T extends string | number>(
  values: readonly T[],
  value: T,
  onChange: (value: T) => void,
): {
  onKeyDown: (e: KeyboardEvent) => void;
  bind: (v: T) => {
    ref: (el: HTMLButtonElement | null) => void;
    type: 'button';
    role: 'radio';
    'aria-checked': boolean;
    tabIndex: number;
    onClick: () => void;
  };
} {
  const refs = useRef(new Map<T, HTMLButtonElement>());
  const n = values.length;
  return {
    onKeyDown: (e) => {
      const by = STEP[e.key];
      const to =
        by !== undefined ? (values.indexOf(value) + by + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
      const next = values[to];
      if (next === undefined) return;
      e.preventDefault();
      onChange(next);
      refs.current.get(next)?.focus();
    },
    bind: (v) => ({
      ref: (el) => {
        if (el) refs.current.set(v, el);
        else refs.current.delete(v);
      },
      type: 'button',
      role: 'radio',
      'aria-checked': v === value,
      tabIndex: v === value ? 0 : -1,
      onClick: () => {
        onChange(v);
      },
    }),
  };
}
