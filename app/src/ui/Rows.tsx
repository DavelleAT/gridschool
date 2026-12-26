// Rows for lists, a thin line under each. The whole row is the button.
// - ItemRow: a place to go, edge to edge, 64px high (Today and Play).
// - Settings' rows, 60px high, in an OutlineList:
// - SwitchRow: words and a Switch.
// - LinkRow: words and a chevron (or the leave-the-app icon).
import { useId, type ReactNode } from 'react';
import type { Technique } from '../engine';
import { IconChevron, IconExternal } from './icons';
import { SkillPic } from './SkillPic';
import { Switch } from './Switch';
import './Rows.css';

export function OutlineList({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className="ui-olist" role="list" aria-label={label}>
      {children}
    </div>
  );
}

export interface ItemRowProps {
  title: string;
  /** Beside the title, quieter: "40% done". */
  note?: ReactNode;
  /** Before the title, for screen readers only: "Keep playing your". */
  say?: string;
  /** A skill's picture, before the arrow. */
  pic?: Technique;
  onClick?: () => void;
  href?: string;
}

/** A place to go, edge to edge (Today's list, Play's other puzzles): the whole row is the button. */
export function ItemRow({ title, note, say, pic, onClick, href }: ItemRowProps) {
  const inner = (
    <>
      <span className="ui-item-text">
        {say ? <span className="sr-only">{say} </span> : null}
        {title}
        {/* the space is outside: beside a picture the small words are a box of their own, which would drop it */}
        {note ? ' ' : null}
        {note ? <small>{note}</small> : null}
      </span>
      {pic === undefined ? null : <SkillPic t={pic} />}
      <IconChevron />
    </>
  );
  return href !== undefined ? (
    <a className="ui-item" href={href}>
      {inner}
    </a>
  ) : (
    <button type="button" className="ui-item" onClick={onClick}>
      {inner}
    </button>
  );
}

export interface SwitchRowProps {
  title: string;
  sub?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function SwitchRow({ title, sub, checked, onChange, disabled }: SwitchRowProps) {
  const id = useId();
  return (
    <div role="listitem" className="ui-row-item">
      <div className={'ui-row' + (disabled ? ' ui-row-off' : '')}>
        {/* the words flip the switch too (Codex C20); its spoken name stays the title */}
        <label className="ui-row-text" htmlFor={id}>
          <b>{title}</b>
          {sub ? <span>{sub}</span> : null}
        </label>
        <Switch id={id} checked={checked} onChange={onChange} label={title} {...(disabled ? { disabled } : {})} />
      </div>
    </div>
  );
}

export interface LinkRowProps {
  title: string;
  sub?: ReactNode;
  onClick?: () => void;
  href?: string;
  /** Opens outside the app (Send feedback): the end icon says so. */
  external?: boolean;
}

export function LinkRow({ title, sub, onClick, href, external }: LinkRowProps) {
  const inner = (
    <>
      <span className="ui-row-text">
        <b>{title}</b>
        {sub ? <span>{sub}</span> : null}
      </span>
      <span className="ui-row-end" aria-hidden="true">
        {external ? <IconExternal /> : <IconChevron />}
      </span>
      {external ? <span className="sr-only">(opens outside the app)</span> : null}
    </>
  );
  return (
    <div role="listitem" className="ui-row-item">
      {href !== undefined ? (
        <a className="ui-row" href={href} {...(external ? { target: '_blank', rel: 'noopener' } : {})}>
          {inner}
        </a>
      ) : (
        <button type="button" className="ui-row" onClick={onClick}>
          {inner}
        </button>
      )}
    </div>
  );
}
