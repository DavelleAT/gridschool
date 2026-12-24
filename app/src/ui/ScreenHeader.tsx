// The tops of screens, from the mock.
// - ScreenHeader: a page's title. Big (38) on Today, Learn and Play; 28 with a Back button before it. The title is the
//   screen's <h1>; the shell moves focus to it when the screen changes (id "screen-title").
// - BrandTop: gridschool and one action (Today, Welcome).
// - StageTop: 54 high, over a board: Close, then the steps in the middle, then one action.
import { useEffect, type ReactNode } from 'react';
import { takeTitleFocus } from '../shell/focus';
import { Logo } from './Logo';
import './ScreenHeader.css';

interface Props {
  title: string;
  kicker?: string;
  leading?: ReactNode;
  action?: ReactNode;
  /** Under the title, in the same column (a lesson's steps). */
  below?: ReactNode;
  /** 'small': a lesson, where the board is the page. */
  size?: 'title' | 'small';
  className?: string;
}

export function ScreenHeader({ title, kicker, leading, action, below, size = 'title', className }: Props) {
  useEffect(takeTitleFocus, []);
  const kind = size === 'small' ? 'small' : leading ? 'back' : 'page';
  return (
    <header className={`screen-header screen-header-${kind}` + (className ? ' ' + className : '')}>
      {leading}
      <div className="screen-header-text">
        {kicker ? <p className="screen-header-kicker">{kicker}</p> : null}
        <h1 id="screen-title" className="screen-header-title" tabIndex={-1}>
          {title}
        </h1>
        {below}
      </div>
      {action}
    </header>
  );
}

/** The wordmark; with the mark before it on Welcome. */
export function Brand({ mark = false }: { mark?: boolean }) {
  return (
    <span className="ui-brand">
      {mark ? <Logo /> : null}
      gridschool
    </span>
  );
}

export function BrandTop({ mark, children }: { mark?: boolean; children?: ReactNode }) {
  return (
    <div className="ui-brand-top">
      <Brand {...(mark ? { mark } : {})} />
      {children}
    </div>
  );
}

export function StageTop({
  leading,
  children,
  action,
}: {
  leading: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="ui-stage-top">
      {leading}
      <div className="ui-stage-top-mid">{children}</div>
      {action}
    </div>
  );
}
