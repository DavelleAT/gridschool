// The on/off switch, the two-way switch and option tiles.
// Switch: a 58x32 outlined pill inside a 44px tap area; its square slides, and on is green.
// Segmented: a pill whose ink thumb slides to the choice. A radio group: arrow keys move the choice.
// Option tiles: two-line choices (Level, How), the chosen one green. Also a radio group.
// Picture tiles: choices drawn the way they'll look (Note style). Also a radio group.
import { useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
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
  /** Picture tiles only: what the choice looks like. */
  art?: ReactNode;
}

/** Arrow keys (and Home/End) move the choice in a radio group, wrapping, as the ARIA radio pattern says. */
function radioKey<T extends string>(e: KeyboardEvent, choices: readonly Choice<T>[], value: T): T | null {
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
      style={
        {
          '--n': props.choices.length,
          '--on': props.choices.findIndex((c) => c.value === props.value),
        } as CSSProperties
      }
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

/** Two choices side by side, each drawn the way it will look, with its name under it. */
export function PictureTiles<T extends string>(props: GroupProps<T>) {
  const { onKeyDown, bind } = useRadio(props);
  return (
    <div role="radiogroup" aria-label={props.label} className="ui-pictures" onKeyDown={onKeyDown}>
      {props.choices.map((c) => (
        <button key={c.value} className="ui-picture" {...bind(c.value)}>
          <span className="ui-picture-art">{c.art}</span>
          <i className="ui-picture-on" aria-hidden="true" />
          <span>{c.label}</span>
        </button>
      ))}
    </div>
  );
}
