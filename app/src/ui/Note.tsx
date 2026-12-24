// A line about the app itself: offline, not saving, open in another tab. With a button when there's something to do.
import type { ReactNode } from 'react';
import './Note.css';

export interface NoteProps {
  icon?: ReactNode;
  children: ReactNode;
  action?: { label: string; onClick: () => void };
  className?: string;
}

export function Note({ icon, children, action, className }: NoteProps) {
  return (
    <div className={'ui-note' + (className ? ' ' + className : '')}>
      {icon}
      <p role="status">{children}</p>
      {action ? (
        <button type="button" className="ui-word-btn" onClick={action.onClick}>
          {action.label}
        </button>
      ) : null}
    </div>
  );
}
