// A puzzle's keys on a laptop: 1 to 9, Backspace or Delete, Ctrl or Cmd+Z to undo (with Shift, or Ctrl+Y, to redo), and the
// screen's own (`more`: N for notes, H for the hint, Space to pause).
import { useEffect, useEffectEvent } from 'react';

export interface PuzzleKeys {
  /** Nothing is played now: only `more` is asked. */
  off?: boolean;
  digit: (d: number) => void;
  erase: () => void;
  undo: () => void;
  redo: () => void;
  /** What another key does, or null. `onControl`: a button or link has the focus. */
  more: (key: string, onControl: boolean) => (() => void) | null | undefined;
}

export function usePuzzleKeys(on: PuzzleKeys) {
  const press = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented) return;
    const t = e.target instanceof HTMLElement ? e.target : null;
    if (t?.closest('input, textarea, select, [role="dialog"]')) return;
    if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
    const onControl = !!t?.closest('button:not(.board-cell), a, [role="radio"], [role="switch"]');
    const k = e.key;
    const mod = e.ctrlKey || e.metaKey;
    // a held key acts once (B15: holding H ran Hint, Where?, Show me and Do it in one press); Undo and Redo repeat
    // A held Enter or Space on a focused button doesn't press it again either (Codex #2: a held Enter on Hint went on to
    // "Yes, check", then played a move)
    if (e.repeat && !(mod && /^[zy]$/i.test(k))) {
      if (k === ' ' || k === 'Enter') e.preventDefault();
      return;
    }
    let act: (() => void) | null | undefined;
    if (mod || e.altKey) {
      if (on.off || e.altKey) return;
      if (/^z$/i.test(k)) act = e.shiftKey ? on.redo : on.undo;
      else if (/^y$/i.test(k) && e.ctrlKey && !e.metaKey) act = on.redo;
    } else if (!on.off && /^[1-9]$/.test(k))
      act = () => {
        on.digit(Number(k));
      };
    else if (!on.off && (k === 'Backspace' || k === 'Delete')) act = on.erase;
    else act = on.more(k.length === 1 ? k.toLowerCase() : k, onControl);
    if (!act) return;
    e.preventDefault();
    act();
  });
  useEffect(() => {
    document.addEventListener('keydown', press);
    return () => {
      document.removeEventListener('keydown', press);
    };
  }, []);
}
