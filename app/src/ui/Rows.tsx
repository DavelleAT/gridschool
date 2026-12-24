// Rows for lists: Settings and Today. 60px high (64 on Today), a thin line under each.
// - CheckRow: a square that is outlined until the thing is done, then filled. No check marks.
// - SwitchRow: words and a Switch.
// - LinkRow: words and a chevron (or the leave-the-app icon).
import { useId, type ReactNode } from 'react';
import { IconChevron, IconExternal } from './icons';
import { PartSquare } from './Progress';
import { Switch } from './Switch';
import './Rows.css';

export function OutlineList({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className="ui-olist" role="list" aria-label={label}>
      {children}
    </div>
  );
}

export interface CheckRowProps {
  title: string;
  sub?: string;
  done?: boolean;
  onClick?: () => void;
  /** A link instead of a button (Today's three go to other screens). */
  href?: string;
}

export function CheckRow({ title, sub, done = false, onClick, href }: CheckRowProps) {
  const go = onClick !== undefined || href !== undefined;
  const inner = (
    <>
      <PartSquare state={done ? 'done' : 'later'} />
      <span className="ui-row-text">
        <b>{title}</b>
        {sub ? <span>{sub}</span> : null}
      </span>
      {done || !go ? null : (
        <span className="ui-row-end" aria-hidden="true">
          <IconChevron />
        </span>
      )}
      <span className="sr-only">{done ? ', done' : ', not done yet'}</span>
    </>
  );
  return (
    <div role="listitem" className={'ui-row-item' + (done ? ' is-done' : '')}>
      {href !== undefined ? (
        <a className="ui-row ui-row-task" href={href}>
          {inner}
        </a>
      ) : onClick ? (
        <button type="button" className="ui-row ui-row-task" onClick={onClick}>
          {inner}
        </button>
      ) : (
        <div className="ui-row ui-row-task">{inner}</div>
      )}
    </div>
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
  sub?: string;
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
