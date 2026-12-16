// The tool row over the keys (D-screens sheet, "Tools"): icon + label, 44+ high, "on" is a grape tint.
// Play: Undo, Redo, Notes, Auto, Hint (Erase is on the pad). The marks note style swaps Notes for Corner and
// Center. Notes and Auto carry an On/Off tag; Hint carries the hints left.
import type { ReactNode } from 'react';
import { IconAuto, IconCenter, IconCorner, IconHint, IconNotes, IconRedo, IconUndo } from '../icons';
import './Tools.css';

export interface ToolItem {
  id: string;
  label: string;
  icon: ReactNode;
  onClick: () => void;
  /** A toggle: true/false (aria-pressed). Leave out for a plain action. */
  pressed?: boolean;
  /** The little badge: "On", "Off", a count. */
  tag?: string;
  disabled?: boolean;
  /** Spoken name if the label isn't enough ("Hint, 2 left"). */
  ariaLabel?: string;
}

export function ToolRow({ items, className }: { items: readonly ToolItem[]; className?: string }) {
  return (
    <div
      className={'ui-tools' + (className ? ' ' + className : '')}
      role="toolbar"
      aria-label="Tools"
      style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}
    >
      {items.map((t) => (
        <button
          key={t.id}
          type="button"
          className="ui-tools-btn"
          aria-pressed={t.pressed}
          aria-label={t.ariaLabel}
          disabled={t.disabled}
          onClick={t.onClick}
        >
          {t.icon}
          <span className="ui-tools-label">{t.label}</span>
          {t.tag ? (
            <span className="ui-tools-tag" aria-hidden="true">
              {t.tag}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

export type NoteMode = 'off' | 'notes' | 'corner' | 'center';

export interface PlayToolsProps {
  onUndo: () => void;
  onRedo: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  /** The note style Setting: full notes (one Notes tool) or corner and center marks (two tools). */
  noteStyle?: 'notes' | 'marks';
  mode: NoteMode;
  onMode: (mode: NoteMode) => void;
  /** Auto-notes; leave out to hide the tool (lessons). */
  auto?: boolean;
  onAuto?: () => void;
  /** Hints left; leave out to hide the tool. */
  hintsLeft?: number;
  onHint?: () => void;
}

export function PlayTools({
  onUndo,
  onRedo,
  canUndo = true,
  canRedo = true,
  noteStyle = 'notes',
  mode,
  onMode,
  auto,
  onAuto,
  hintsLeft,
  onHint,
}: PlayToolsProps) {
  const toggle = (m: NoteMode) => {
    onMode(mode === m ? 'off' : m);
  };
  const items: ToolItem[] = [
    { id: 'undo', label: 'Undo', icon: <IconUndo />, onClick: onUndo, disabled: !canUndo },
    { id: 'redo', label: 'Redo', icon: <IconRedo />, onClick: onRedo, disabled: !canRedo },
  ];
  if (noteStyle === 'marks') {
    items.push(
      {
        id: 'corner',
        label: 'Corner',
        icon: <IconCorner />,
        onClick: () => {
          toggle('corner');
        },
        pressed: mode === 'corner',
      },
      {
        id: 'center',
        label: 'Center',
        icon: <IconCenter />,
        onClick: () => {
          toggle('center');
        },
        pressed: mode === 'center',
      },
    );
  } else {
    const on = mode !== 'off';
    items.push({
      id: 'notes',
      label: 'Notes',
      icon: <IconNotes />,
      onClick: () => {
        toggle('notes');
      },
      pressed: on,
      tag: on ? 'On' : 'Off',
    });
  }
  if (auto !== undefined && onAuto)
    items.push({
      id: 'auto',
      label: 'Auto',
      icon: <IconAuto />,
      onClick: onAuto,
      pressed: auto,
      ariaLabel: 'Auto-notes',
    });
  if (hintsLeft !== undefined && onHint)
    items.push({
      id: 'hint',
      label: 'Hint',
      icon: <IconHint />,
      onClick: onHint,
      tag: String(hintsLeft),
      ariaLabel: `Hint, ${hintsLeft} left`,
      disabled: hintsLeft <= 0,
    });
  return <ToolRow items={items} />;
}
