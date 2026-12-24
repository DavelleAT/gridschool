// Straight lines between squares, on a lesson's board. They run from edge to edge of the squares they join. A strong
// link's thick pink line goes behind the numbers it passes (Board's `behind`); the thin ones go over the board. Only a line that's new in this step draws itself; the ones already there stay still.
import { useState } from 'react';
import { box3, colOf, rowOf } from '../../ui/board/boardLogic';

type Line = readonly [a: number, b: number];
/** The middle of a square on a 402 wide board: 44px squares, 3px box lines. */
const middle = (i: number) =>
  [(colOf(i) + 0.5) * 44 + box3(colOf(i)) * 3, (rowOf(i) + 0.5) * 44 + box3(rowOf(i)) * 3] as const;

function path([a, b]: Line): string {
  const [x, y] = middle(a),
    [X, Y] = middle(b);
  const t = Math.min(22 / Math.max(Math.abs(X - x), Math.abs(Y - y)), 0.3);
  const p = (n: number) => n.toFixed(1);
  return `M${p(x + (X - x) * t)} ${p(y + (Y - y) * t)}L${p(X - (X - x) * t)} ${p(Y - (Y - y) * t)}`;
}

/** Its place in line is read once: a line already drawn never draws again. */
function StepLine({ line, wait }: { line: Line; wait: number }) {
  const [delay] = useState(wait);
  return <path className="teach-line" pathLength={1} d={path(line)} style={{ animationDelay: `${String(delay)}s` }} />;
}

export function StepLines({ lines, tie = false }: { lines: readonly Line[]; tie?: boolean | undefined }) {
  const key = lines.join('|');
  const [shown, setShown] = useState({ key, old: 0 });
  if (shown.key !== key) {
    const before = shown.key.split('|');
    setShown({ key, old: lines.filter((l) => before.includes(String(l))).length });
  }
  return (
    <svg
      className={'board-overlay teach-lines' + (tie ? ' is-tie is-behind' : '')}
      viewBox="0 0 402 402"
      aria-hidden="true"
    >
      {lines.map((l, k) => (
        <StepLine key={String(l) + (tie ? 't' : '')} line={l} wait={Math.max(0, k - shown.old) * 0.12} />
      ))}
    </svg>
  );
}
