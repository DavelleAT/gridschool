// Outlined rows for lists (D-screens sheet, "Rows (lists)"): Today's three and Settings.
// A 2px line, radius 20; rows at least 64 high with a 1px rule between.
// - CheckRow: a 30x30 checkbox (outline at rest, mint with a darker edge when done, the title struck through).
// - SwitchRow: an icon tile, title and line, and a Switch.
// - LinkRow: an icon tile, title and line, and a chevron (or the leave-the-app icon).
import type { ReactNode } from 'react';
import { IconCheck, IconChevron, IconExternal } from './icons';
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
  /** Not open yet (Today: Keep sharp before two finished skills): pale, no chevron, still goes where it says. */
  soon?: boolean;
}

export function CheckRow({ title, sub, done = false, onClick, href, soon = false }: CheckRowProps) {
  const go = onClick !== undefined || href !== undefined;
  const inner = (
    <>
      <span className="ui-check" aria-hidden="true">
        {done ? <IconCheck /> : null}
      </span>
      <span className="ui-row-text">
        <b>{title}</b>
        {sub ? <span>{sub}</span> : null}
      </span>
      {done || !go || soon ? null : (
        <span className="ui-row-end" aria-hidden="true">
          <IconChevron />
        </span>
      )}
      <span className="sr-only">{done ? ', done' : soon ? ', opens later' : ', not done yet'}</span>
    </>
  );
  return (
    <div role="listitem" className={'ui-row-item' + (done ? ' is-done' : '') + (soon ? ' is-soon' : '')}>
      {href !== undefined ? (
        <a className="ui-row" href={href}>
          {inner}
        </a>
      ) : onClick ? (
        <button type="button" className="ui-row" onClick={onClick}>
          {inner}
        </button>
      ) : (
        <div className="ui-row">{inner}</div>
      )}
    </div>
  );
}

export interface IconTileProps {
  icon: ReactNode;
  /** One of the sticker colors, as a CSS variable name without the dashes: 'mint', 'blue', 'sun', 'grape'... */
  tint?: 'mint' | 'blue' | 'sun' | 'grape' | 'pink' | 'tang';
}

function IconTile({ icon, tint = 'grape' }: IconTileProps) {
  return (
    <span className={`ui-row-icon ui-row-icon-${tint}`} aria-hidden="true">
      {icon}
    </span>
  );
}

export interface SwitchRowProps extends IconTileProps {
  title: string;
  sub?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function SwitchRow({ icon, tint, title, sub, checked, onChange, disabled }: SwitchRowProps) {
  return (
    <div role="listitem" className="ui-row-item">
      <div className="ui-row">
        <IconTile icon={icon} {...(tint ? { tint } : {})} />
        <span className="ui-row-text">
          <b>{title}</b>
          {sub ? <span>{sub}</span> : null}
        </span>
        <Switch checked={checked} onChange={onChange} label={title} {...(disabled ? { disabled } : {})} />
      </div>
    </div>
  );
}

export interface LinkRowProps extends IconTileProps {
  title: string;
  sub?: string;
  onClick?: () => void;
  href?: string;
  /** Opens outside the app (Send feedback): the end icon says so. */
  external?: boolean;
}

export function LinkRow({ icon, tint, title, sub, onClick, href, external }: LinkRowProps) {
  const inner = (
    <>
      <IconTile icon={icon} {...(tint ? { tint } : {})} />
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
