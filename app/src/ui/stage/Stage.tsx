// A puzzle's full screen: the bar on top, the board from edge to edge, and under it the line of words and the number pad
// (or Paused's and Solved's words and buttons). On a laptop, and on a phone held sideways, the board takes the left and
// everything else the right. Play and the first sudoku share it. It never scrolls.
import type { MouseEvent, ReactNode } from 'react';
import { Button, LinkButton } from '../Button';
import { guardDoubleTap } from '../guard';
import './Stage.css';

export function Stage({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={'stage' + (className ? ' ' + className : '')}>{children}</div>;
}

/** What sits at the right end of the top bar: mistakes, the clock, Pause. */
export function StageMeter({ children }: { children?: ReactNode }) {
  return <div className="stage-meter">{children}</div>;
}

export interface StageButton {
  label: string;
  onClick?: () => void;
  href?: string;
}

/** Paused and Solved: words, then two buttons. */
export function StageUnder({
  children,
  foot,
  centered = false,
}: {
  children: ReactNode;
  foot: ReactNode;
  /** the words in the middle of the room over the buttons (Paused in a puzzle) */
  centered?: boolean;
}) {
  return (
    <div className={'stage-under' + (centered ? ' is-centered' : '')}>
      <div className="stage-under-words">{children}</div>
      {foot}
    </div>
  );
}

export function StageButtons({
  main,
  other,
  variant = 'quiet',
}: {
  main: StageButton;
  other?: StageButton;
  variant?: 'quiet' | 'line';
}) {
  return (
    <div className="stage-buttons">
      <StageAct {...main} variant="main" />
      {other ? <StageAct {...other} variant={variant} /> : null}
    </div>
  );
}
function StageAct({ label, onClick, href, variant }: StageButton & { variant: 'main' | 'quiet' | 'line' }) {
  // whatever comes next has its own buttons in this place
  const press = (e: MouseEvent) => {
    guardDoubleTap(e);
    onClick?.();
  };
  if (href)
    return (
      <LinkButton variant={variant} href={href} onClick={press}>
        {label}
      </LinkButton>
    );
  return (
    <Button variant={variant} onClick={press}>
      {label}
    </Button>
  );
}
