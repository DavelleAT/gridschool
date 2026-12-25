// Number keys: 1 to 5, then 6 to 9 and Erase, in two rows of five. A finished number looks and works like any other, unless
// Dim finished numbers (a Setting) is on: then it loses its key (no fill, faint) and can't be pressed. With notes on, the numbers shrink and their keys become outlines; with corner notes on, they shrink
// into the top left of their keys, so a key shows what it will write.
import type { ReactNode } from 'react';
import { HapticTick } from '../HapticTick';
import { IconErase } from '../icons';
import { DIGITS } from './boardLogic';
import './NumberPad.css';

/** What the keys write: numbers, full notes, corner notes or center notes. */
export type PadMode = 'off' | 'notes' | 'corner' | 'center';

const SAY: Record<PadMode, { key: string; group: string }> = {
  off: { key: '', group: 'Number keys' },
  notes: { key: 'Note ', group: 'Number keys, notes on' },
  corner: { key: 'Corner note ', group: 'Number keys, corner notes on' },
  center: { key: 'Center note ', group: 'Number keys, center notes on' },
};

export interface NumberPadProps {
  onDigit: (d: number) => void;
  onErase: () => void;
  mode?: PadMode;
  /** The numbers with all nine on the board (finishedNumbers): a screen reader hears it. */
  finished?: ReadonlySet<number>;
  /** They're dimmed, and can't be pressed (a Setting). */
  dimFinished?: boolean;
  /** Erase has nothing to erase. */
  eraseDisabled?: boolean;
  /** Keys shown pressed (a lesson's notes: the digits written so far). */
  on?: ReadonlySet<number> | undefined;
  /** Only these keys can be pressed (a lesson's erase sheet: the square's notes). */
  enabled?: ReadonlySet<number> | null;
  /** No Erase key (a lesson question toggles its notes instead). */
  noErase?: boolean;
  /** What takes the tenth place when there's no Erase (a question's Hint, Check, then Next). */
  tenth?: ReactNode;
  /** The group's spoken name, when it isn't plain number keys. */
  label?: string;
  /** What goes before each key's number when it's read out ("Erase "). */
  say?: string;
  /** The numbers can be seen but not pressed (an answered question); the tenth place still works. */
  inert?: boolean;
  className?: string;
}

export function NumberPad({
  onDigit,
  onErase,
  mode = 'off',
  finished,
  dimFinished = false,
  eraseDisabled,
  on,
  enabled,
  noErase = false,
  tenth,
  label,
  say = SAY[mode].key,
  inert = false,
  className,
}: NumberPadProps) {
  return (
    <div
      className={
        'number-pad' +
        (mode === 'off' ? '' : ' number-pad-notes') +
        (mode === 'corner' ? ' number-pad-corner' : '') +
        (className ? ' ' + className : '')
      }
      role="group"
      aria-label={label ?? SAY[mode].group}
    >
      {DIGITS.map((d) => {
        const done = !!finished?.has(d);
        const spent = done && dimFinished;
        const off = spent || (enabled != null && !enabled.has(d));
        const pressed = on ? on.has(d) : undefined;
        return (
          <button
            key={d}
            type="button"
            className={'number-pad-key' + (spent ? ' is-spent' : off ? ' is-off' : '') + (pressed ? ' is-on' : '')}
            aria-label={done ? `${String(d)}, finished` : say + String(d)}
            aria-pressed={pressed}
            aria-disabled={off || inert ? true : undefined}
            onClick={() => {
              if (!off && !inert) onDigit(d);
            }}
          >
            <span className="number-pad-num">{d}</span>
            <HapticTick disabled={off || inert} />
          </button>
        );
      })}
      {noErase ? (
        tenth
      ) : (
        <button
          type="button"
          className="number-pad-key number-pad-erase"
          aria-label="Erase"
          disabled={eraseDisabled}
          onClick={onErase}
        >
          <IconErase />
          <span className="number-pad-erase-l" aria-hidden="true">
            Erase
          </span>
          <HapticTick disabled={eraseDisabled} />
        </button>
      )}
    </div>
  );
}
