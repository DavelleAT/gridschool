// The tools over the number keys: an icon over its name, outlined; ink while it's on. And the pad itself, tools and
// keys in one block, the same in every puzzle: Undo, Redo, Notes and Hint (or Coach), then the numbers and Erase.
import type { HTMLAttributes, MouseEvent, ReactNode } from 'react';
import { HapticTick } from '../HapticTick';
import './Tools.css';

export interface ToolItem {
  id: string;
  label: string;
  icon: ReactNode;
  onClick: (e: MouseEvent) => void;
  /** A toggle: true/false (aria-pressed). Leave out for a plain action. */
  pressed?: boolean;
  disabled?: boolean;
  /** Spoken name if the label isn't enough ("Where?, 1 hint used"). */
  ariaLabel?: string;
  /** Its key on a laptop, for a screen reader. */
  shortcut?: string;
}

export function ToolRow({ items, className }: { items: readonly ToolItem[]; className?: string }) {
  return (
    <div
      className={'ui-tools' + (className ? ' ' + className : '')}
      role="toolbar"
      aria-label="Tools"
      style={{ gridTemplateColumns: `repeat(${String(items.length)}, minmax(0, 1fr))` }}
    >
      {items.map((t) => (
        <button
          key={t.id}
          type="button"
          className="ui-tools-btn"
          aria-pressed={t.pressed}
          aria-label={t.ariaLabel}
          aria-keyshortcuts={t.shortcut}
          disabled={t.disabled}
          onClick={t.onClick}
        >
          {t.icon}
          <span className="ui-tools-label">{t.label}</span>
          <HapticTick disabled={t.disabled} />
        </button>
      ))}
    </div>
  );
}

/** The number pad of a puzzle: the tools, then the keys (a NumberPad), filling the height it's given. `hold` is
 *  press-and-hold on a key (usePadHold). */
export function PuzzlePad({
  tools,
  hold,
  children,
}: {
  tools: readonly ToolItem[];
  hold?: HTMLAttributes<HTMLDivElement>;
  children: ReactNode;
}) {
  return (
    <div className="puzzle-pad">
      <ToolRow items={tools} />
      <div className="puzzle-pad-keys" {...hold}>
        {children}
      </div>
    </div>
  );
}
