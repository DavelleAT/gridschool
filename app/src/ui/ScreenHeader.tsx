// One header shape on every screen (D-blend): an optional 44px button on the left, the title, one action.
// The title is the screen's <h1>; the shell moves focus to it when the screen changes (id "screen-title").
import { useEffect, type ReactNode } from 'react';
import { takeTitleFocus } from '../shell/focus';
import './ScreenHeader.css';

interface Props {
  title: string;
  kicker?: string;
  leading?: ReactNode;
  action?: ReactNode;
}

export function ScreenHeader({ title, kicker, leading, action }: Props) {
  useEffect(takeTitleFocus, []);
  return (
    <header className="screen-header">
      {leading}
      <div className="screen-header-text">
        {kicker ? <p className="screen-header-kicker">{kicker}</p> : null}
        <h1 id="screen-title" className="screen-header-title" tabIndex={-1}>
          {title}
        </h1>
      </div>
      {action}
    </header>
  );
}
