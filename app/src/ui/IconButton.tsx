// A button that is only an icon: a 48px circle, a 26px icon. As a link when given href, else a button.
import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import './IconButton.css';

interface Props {
  label: string;
  children: ReactNode;
  href?: string;
  onClick?: (e: MouseEvent) => void;
  current?: boolean;
  className?: string;
  disabled?: boolean;
  style?: CSSProperties;
}

export function IconButton({ label, children, href, onClick, current, className, disabled, style }: Props) {
  const cls = 'icon-btn' + (className ? ' ' + className : '');
  if (href !== undefined) {
    return (
      <a className={cls} style={style} href={href} aria-label={label} aria-current={current ? 'page' : undefined}>
        {children}
      </a>
    );
  }
  return (
    <button type="button" className={cls} style={style} aria-label={label} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}
