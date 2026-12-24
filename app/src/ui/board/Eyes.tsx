// Eyes: this number is showing you why a square can or can't hold a number. Which numbers get them, and never more than
// two, is decided in one place (openEyes in boardLogic.ts). They sit in the top third of a number, inside its span, and
// each number has its own spot. Never read out: the words say the same thing.
// Closed eyes: smiling on the last number of a solved puzzle, resting on Paused.
import type { CSSProperties } from 'react';
import './Eyes.css';

/** Across from the middle and down from the top, in em, for 1 to 9. */
const SPOT = [
  [0.13, 0.31],
  [0.02, 0.18],
  [0.03, 0.15],
  [0.09, 0.15],
  [0.02, 0.13],
  [0.02, 0.17],
  [0.04, 0.13],
  [0, 0.19],
  [-0.01, 0.22],
] as const;
const spot = (d: number) => {
  const [x, y] = SPOT[d - 1] ?? [0, 0.2];
  return { '--ex': `${String(x)}em`, '--ey': `${String(y)}em` };
};

export function Eyes({ d, look }: { d: number; look: readonly [x: number, y: number] | 'around' }) {
  const [x, y] = look === 'around' ? [0, 0] : look;
  return (
    <span
      className={'board-eyes' + (look === 'around' ? ' is-around' : '')}
      aria-hidden="true"
      style={{ ...spot(d), '--lx': x.toFixed(2), '--ly': y.toFixed(2) } as CSSProperties}
    >
      <i>
        <b />
      </i>
      <i>
        <b />
      </i>
    </span>
  );
}

export function ClosedEyes({ d, mood }: { d: number; mood: 'happy' | 'rest' }) {
  const lid = (
    <i>
      <svg viewBox="0 0 20 24" fill="none" strokeLinecap="round" focusable="false">
        <path d={mood === 'happy' ? 'M4.5 15a5.5 5.5 0 0111 0' : 'M4.5 11a5.5 5.5 0 0011 0'} />
      </svg>
    </i>
  );
  return (
    <span className="board-eyes is-shut" aria-hidden="true" style={spot(d) as CSSProperties}>
      {lid}
      {lid}
    </span>
  );
}
