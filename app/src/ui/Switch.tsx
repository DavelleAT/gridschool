// Switch, segmented control and option tiles (D-screens sheet, "Switches and segmented controls").
// Switch: a 52x32 track inside a 52x44 button (the tap area); off is 3:1 against its row, on is mint.
// Segmented: a 4px inset, 44-high segments, the chosen one a sun sticker. A radio group: arrow keys move the choice.
// Option tiles: two-line choices (Level, How); the chosen tile fills violet. Also a radio group.
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import './Switch.css';

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** The spoken name (the row's title, usually). */
  label: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export function Switch({ checked, onChange, label, disabled, id, className }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      id={id}
      className={'ui-switch' + (className ? ' ' + className : '')}
      onClick={() => {
        onChange(!checked);
      }}
    />
  );
}

export interface Choice<T extends string> {
  value: T;
  label: string;
  /** Option tiles only: the line under the label. */
  sub?: ReactNode;
}

/** Arrow keys (and Home/End) move the choice in a radio group, wrapping, as the ARIA radio pattern says. */
export function radioKey<T extends string>(e: KeyboardEvent, choices: readonly Choice<T>[], value: T): T | null {
  const i = choices.findIndex((c) => c.value === value);
  const n = choices.length;
  let j: number;
  switch (e.key) {
    case 'ArrowRight':
    case 'ArrowDown':
      j = (i + 1) % n;
      break;
    case 'ArrowLeft':
    case 'ArrowUp':
      j = (i - 1 + n) % n;
      break;
    case 'Home':
      j = 0;
      break;
    case 'End':
      j = n - 1;
      break;
    default:
      return null;
  }
  return choices[j]?.value ?? null;
}

interface GroupProps<T extends string> {
  choices: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
  /** The group's spoken name. */
  label: string;
  className?: string;
}

function useRadio<T extends string>({ choices, value, onChange }: GroupProps<T>) {
  const refs = useRef(new Map<T, HTMLButtonElement>());
  const onKeyDown = (e: KeyboardEvent) => {
    const next = radioKey(e, choices, value);
    if (next === null) return;
    e.preventDefault();
    onChange(next);
    refs.current.get(next)?.focus();
  };
  const bind = (v: T) => ({
    ref: (el: HTMLButtonElement | null) => {
      if (el) refs.current.set(v, el);
      else refs.current.delete(v);
    },
    type: 'button' as const,
    role: 'radio',
    'aria-checked': v === value,
    tabIndex: v === value ? 0 : -1,
    onClick: () => {
      onChange(v);
    },
  });
  return { onKeyDown, bind };
}

export function Segmented<T extends string>(props: GroupProps<T>) {
  const { onKeyDown, bind } = useRadio(props);
  return (
    <div
      role="radiogroup"
      aria-label={props.label}
      className={'ui-seg' + (props.className ? ' ' + props.className : '')}
      onKeyDown={onKeyDown}
    >
      {props.choices.map((c) => (
        <button key={c.value} className="ui-seg-opt" {...bind(c.value)}>
          {c.label}
        </button>
      ))}
    </div>
  );
}

export function OptionTiles<T extends string>(props: GroupProps<T>) {
  const { onKeyDown, bind } = useRadio(props);
  return (
    <div
      role="radiogroup"
      aria-label={props.label}
      className={'ui-tiles' + (props.className ? ' ' + props.className : '')}
      onKeyDown={onKeyDown}
    >
      {props.choices.map((c) => (
        <button key={c.value} className="ui-tile" {...bind(c.value)}>
          <b>{c.label}</b>
          {c.sub ? <span>{c.sub}</span> : null}
        </button>
      ))}
    </div>
  );
}
