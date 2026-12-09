// Learn path nodes (D-screens sheet, "Learn path"): 64px tiles (the current one 80).
// Done: a solid mint tile. Up next: a sun tile with a halo that breathes. Locked: outline only, muted, a lock.
// They differ by fill, size and outline, not color alone.
// Started (step 5): a skill opened out of order: a white tile with a sun ring and its icon, so it reads as open.
import type { ReactNode } from 'react';
import { IconLock } from './icons';
import './PathNode.css';

export type PathNodeState = 'done' | 'now' | 'started' | 'lock';

export interface PathNodeProps {
  state: PathNodeState;
  icon: ReactNode;
  /** The skill's name; the spoken label adds the state. */
  name: string;
  onClick?: () => void;
  /** A tap on a locked tile (it opens nothing; the screen can say what opens it). */
  onLocked?: () => void;
}

const SAY: Record<PathNodeState, string> = { done: 'learned', now: 'up next', started: 'started', lock: 'locked' };

export function PathNode({ state, icon, name, onClick, onLocked }: PathNodeProps) {
  return (
    <button
      type="button"
      className={`ui-node ui-node-${state}`}
      aria-label={`${name}, ${SAY[state]}`}
      aria-disabled={state === 'lock' && !onLocked ? true : undefined}
      onClick={state === 'lock' ? onLocked : onClick}
    >
      {state === 'lock' ? <IconLock /> : icon}
    </button>
  );
}
