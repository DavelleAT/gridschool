// The 44px square button with a lip (D-blend .ibtn). As a link when given href, else a button.
import type { ReactNode } from 'react';
import './IconButton.css';

interface Props {
  label: string;
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  current?: boolean;
  className?: string;
}

export function IconButton({ label, children, href, onClick, current, className }: Props) {
  const cls = 'icon-btn' + (className ? ' ' + className : '');
  if (href !== undefined) {
    return (
      <a className={cls} href={href} aria-label={label} aria-current={current ? 'page' : undefined}>
        {children}
      </a>
    );
  }
  return (
    <button type="button" className={cls} aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}
