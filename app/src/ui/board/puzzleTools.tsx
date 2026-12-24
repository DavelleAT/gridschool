// The tools of a puzzle, in their order: Undo, Redo, Notes (or Corner and Center) and Hint.
import type { ReactNode } from 'react';
import { IconCenter, IconCorner, IconHint, IconNotes, IconRedo, IconUndo } from '../icons';
import type { PadMode } from './NumberPad';
import type { ToolItem } from './Tools';

export interface PuzzleTools {
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  /** Corner and center notes instead of full ones: Notes becomes two keys. */
  marks?: boolean;
  mode: PadMode;
  setMode: (mode: PadMode) => void;
  /** Nothing can be changed (a read-only tab). */
  off?: boolean;
  /** Left out with no coach: three tools share the row. */
  hint?: { label?: string; say?: string; shortcut?: string; onClick: () => void };
}

export function puzzleTools(t: PuzzleTools): ToolItem[] {
  const note = (id: 'notes' | 'corner' | 'center', label: string, icon: ReactNode, shortcut: string): ToolItem => ({
    id,
    label,
    icon,
    pressed: t.mode === id,
    disabled: !!t.off,
    shortcut,
    onClick: () => {
      t.setMode(t.mode === id ? 'off' : id);
    },
    ...(id === 'notes' ? {} : { ariaLabel: `${label} notes` }),
  });
  return [
    { id: 'undo', label: 'Undo', icon: <IconUndo />, onClick: t.undo, disabled: !!t.off || !t.canUndo },
    { id: 'redo', label: 'Redo', icon: <IconRedo />, onClick: t.redo, disabled: !!t.off || !t.canRedo },
    ...(t.marks
      ? [note('corner', 'Corner', <IconCorner />, 'C'), note('center', 'Center', <IconCenter />, 'N')]
      : [note('notes', 'Notes', <IconNotes />, 'N')]),
    ...(t.hint
      ? [
          {
            id: 'hint',
            label: t.hint.label ?? 'Hint',
            icon: <IconHint />,
            onClick: t.hint.onClick,
            disabled: !!t.off,
            ...(t.hint.say ? { ariaLabel: t.hint.say } : {}),
            ...(t.hint.shortcut ? { shortcut: t.hint.shortcut } : {}),
          },
        ]
      : []),
  ];
}
