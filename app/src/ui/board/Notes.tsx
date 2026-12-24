// What stands in an empty square: full notes (a 3 by 3 grid, 1 at the top left), or corner and center notes. Corner
// notes run along the top, then the bottom, and never the middle; center notes stand in a line in the middle.
import { DIGITS, centerSize, cornerRows } from './boardLogic';

type ClassOf = (d: number) => string | undefined;

/** Full notes. `has` says which numbers are written; every slot is drawn, so a note never moves another. */
export function FullNotes({ has, classOf }: { has: (d: number) => boolean; classOf?: ClassOf }) {
  return (
    <span className="board-notes" aria-hidden="true">
      {DIGITS.map((d) => (
        <i key={d} className={classOf?.(d)}>
          {has(d) ? d : ''}
        </i>
      ))}
    </span>
  );
}

export function CornerCenterNotes({
  corner,
  center,
  classOf,
}: {
  corner: readonly number[];
  center: readonly number[];
  classOf?: ClassOf;
}) {
  const line = (ds: readonly number[], cls: string) =>
    ds.length ? (
      <span className={cls}>
        {ds.map((d) => (
          <b key={d} className={classOf?.(d)}>
            {d}
          </b>
        ))}
      </span>
    ) : null;
  const [top, bottom] = cornerRows(corner);
  return (
    <span className={'board-marks' + (corner.length > 8 ? ' is-many' : '')} aria-hidden="true">
      {line(top, 'board-corner board-corner-top')}
      {line(bottom, 'board-corner board-corner-bottom')}
      {line(center, `board-center board-center-${String(centerSize(center.length))}`)}
    </span>
  );
}

/** One number's note, large: a lesson about that number alone. */
export function BigNote({ d, classOf }: { d: number; classOf?: ClassOf }) {
  return (
    <span className="board-big-note" aria-hidden="true">
      <i className={classOf?.(d)}>{d}</i>
    </span>
  );
}
