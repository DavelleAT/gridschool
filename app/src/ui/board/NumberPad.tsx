// Number keys (D-screens sheet, "Number keys and tools"; D-blend: A's two-row keys).
// 5 across, two rows: 1-5, then 6-9 and Erase. Height 60 (46 on short phones), radius 14, lip 4, digit 24px with
// "n left" under it. Notes mode: violet outline and violet digit, nothing else changes. A digit with none left
// dims to 35% and can't be pressed (every copy is placed). The counts are a Setting: `showCounts` false hides
// them, and the dimming with them.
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
  className?: string;
}

export function NumberPad({
  onDigit,
  onErase,
  counts,
  showCounts = true,
  notesMode = false,
  eraseDisabled,
  className,
}: NumberPadProps) {
  return (
    <div
      className={'pad' + (notesMode ? ' pad-notes' : '') + (className ? ' ' + className : '')}
      role="group"
      aria-label={notesMode ? 'Number keys, notes mode' : 'Number keys'}
    >
      {DIGITS.map((d) => {
        const left = counts?.[d - 1];
        const show = showCounts && left !== undefined;
        const done = show && left === 0;
        const name = (notesMode ? `Note ${d}` : String(d)) + (show ? `, ${left === 0 ? 'none' : left} left` : '');
        return (
          <button
            key={d}
            type="button"
            className={'pad-key' + (done ? ' is-done' : '')}
            aria-label={name}
            aria-disabled={done ? true : undefined}
            onClick={() => {
              if (!done) onDigit(d);
            }}
          >
            {d}
            {show ? <small aria-hidden="true">{left} left</small> : null}
          </button>
        );
      })}
      <button type="button" className="pad-key pad-erase" aria-label="Erase" disabled={eraseDisabled} onClick={onErase}>
        <IconErase />
      </button>
    </div>
  );
}
