// Number keys (D-screens sheet, "Number keys and tools"; D-blend: A's two-row keys).
// 5 across, two rows: 1-5, then 6-9 and Erase. Height 60 (46 on short phones), radius 14, lip 4, digit 24px with
// "n left" under it. Notes mode: violet outline and violet digit, nothing else changes. A digit with none left
// dims to 35% and can't be pressed (every copy is placed). The counts are a Setting: `showCounts` false hides
// them, and the dimming with them.
import { HapticTick } from '../HapticTick';
import { IconErase } from '../icons';
import { DIGITS } from './boardLogic';
import './NumberPad.css';

export interface NumberPadProps {
  onDigit: (d: number) => void;
  onErase: () => void;
  /** How many of each digit are left to place, index 0 = digit 1 (see remainingCounts). */
  counts?: readonly number[];
  /** The "numbers left" Setting. */
  showCounts?: boolean;
  /** Notes mode (or corner/center marks): keys write notes. */
  notesMode?: boolean;
  /** Erase has nothing to erase. */
  eraseDisabled?: boolean;
  /** Keys shown pressed (a lesson's notes: the digits written so far). */
  on?: ReadonlySet<number> | undefined;
  /** Only these keys can be pressed (a lesson's erase sheet: the square's notes). */
  enabled?: ReadonlySet<number> | null;
  /** No Erase key (a lesson question toggles its notes instead). */
  noErase?: boolean;
  /** The group's spoken name, when it isn't plain number keys. */
  label?: string;
  className?: string;
}

export function NumberPad({
  onDigit,
  onErase,
  counts,
  showCounts = true,
  notesMode = false,
  eraseDisabled,
  on,
  enabled,
  noErase = false,
  label,
  className,
}: NumberPadProps) {
  return (
    <div
      className={'pad' + (notesMode ? ' pad-notes' : '') + (className ? ' ' + className : '')}
      role="group"
      aria-label={label ?? (notesMode ? 'Number keys, notes mode' : 'Number keys')}
    >
      {DIGITS.map((d) => {
        const left = counts?.[d - 1];
        const show = showCounts && left !== undefined;
        const done = (show && left === 0) || (enabled != null && !enabled.has(d));
        const pressed = on ? on.has(d) : undefined;
        const name = (notesMode ? `Note ${d}` : String(d)) + (show ? `, ${left === 0 ? 'none' : left} left` : '');
        return (
          <button
            key={d}
            type="button"
            className={'pad-key' + (done ? ' is-done' : '') + (pressed ? ' is-on' : '')}
            aria-label={name}
            aria-pressed={pressed}
            aria-disabled={done ? true : undefined}
            onClick={() => {
              if (!done) onDigit(d);
            }}
          >
            {d}
            {show ? <small aria-hidden="true">{left} left</small> : null}
            <HapticTick disabled={done} />
          </button>
        );
      })}
      {noErase ? null : (
        <button
          type="button"
          className="pad-key pad-erase"
          aria-label="Erase"
          disabled={eraseDisabled}
          onClick={onErase}
        >
          <IconErase />
          <span className="pad-erase-l" aria-hidden="true">
            Erase
          </span>
          <HapticTick disabled={eraseDisabled} />
        </button>
      )}
    </div>
  );
}
