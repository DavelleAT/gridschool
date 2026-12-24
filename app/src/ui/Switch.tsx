// The on/off switch, the two-way switch and picture tiles.
// Switch: a 58x32 outlined pill inside a 44px tap area; its square slides, and on is green.
// Segmented: a pill whose ink thumb slides to the choice. A radio group: arrow keys move the choice.
// Picture tiles: choices drawn the way they'll look (Note style). Also a radio group.
import type { CSSProperties, ReactNode } from 'react';
import { useRadio } from './useRadio';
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

interface GroupProps<T extends string> {
  choices: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
  /** The group's spoken name. */
  label: string;
  className?: string;
}

export function Segmented<T extends string>(props: GroupProps<T>) {
  const { onKeyDown, bind } = useRadio(
    props.choices.map((c) => c.value),
    props.value,
    props.onChange,
  );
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

/** Two choices side by side, each drawn the way it will look, with its name under it. */
export function PictureTiles<T extends string>(props: GroupProps<T>) {
  const { onKeyDown, bind } = useRadio(
    props.choices.map((c) => c.value),
    props.value,
    props.onChange,
  );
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
