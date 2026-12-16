// Today's "Next up" picture: the skill's own pattern on a small tilted board (miniModel.ts). The lesson's Watch
// frames load lazily (each skill's own chunk); until they arrive the board sits empty at its full size, so nothing
// moves when it fills in.
import { useEffect, useState } from 'react';
import { walkthrough, type Technique } from '../../engine';
import { miniOf, pickFrame, type MiniView } from './miniModel';

const CACHE = new Map<Technique, MiniView | null>();

/** An empty 3x3, the picture for "How sudoku works" and while a skill's frames load. */
const BLANK: MiniView = {
  rows: 3,
  cols: 3,
  cells: [0, 1, 2].map((r) =>
    [0, 1, 2].map((c) => ({
      kinds: r === 1 && c === 1 ? ['q' as const] : [],
      pattern: false,
      ...([5, 0, 3, 0, 0, 7, 9, 1, 0][r * 3 + c] ? { digit: [5, 0, 3, 0, 0, 7, 9, 1, 0][r * 3 + c] } : {}),
    })),
  ),
  lines: [],
};

export function TodayMini({ t }: { t: Technique | null }) {
  // re-render once a skill's frames arrive; the picture itself is read from the cache
  const [, setLoaded] = useState(0);
  useEffect(() => {
    if (t === null || CACHE.has(t)) return;
    let live = true;
    const done = (m: MiniView | null) => {
      CACHE.set(t, m);
      if (live) setLoaded((n) => n + 1);
    };
    void walkthrough(t).then(
      (frames) => {
        const v = pickFrame(frames);
        done(v ? miniOf(v) : null);
      },
      () => {
        // Keep the preview optional and try again on the next visit.
      },
    );
    return () => {
      live = false;
    };
  }, [t]);
  const cached = t === null ? BLANK : CACHE.get(t);
  const view = cached === undefined ? null : (cached ?? BLANK);
  const v = view;
  const n = v ? Math.max(v.rows, v.cols) : 3;
  const u = 100 / n;
  const at = ([r, c]: [number, number]) => [c * u + u / 2, r * u + u / 2] as const;
  return (
    <div className={'today-mini today-mini-' + String(n)} aria-hidden="true">
      <div className="today-mini-board" style={{ gridTemplateColumns: `repeat(${String(n)}, 1fr)` }}>
        {v
          ? v.cells.flatMap((row, r) =>
              row.map((c, k) => (
                <span
                  key={`${String(r)}-${String(k)}`}
                  className={['tm-cell', c.pattern ? 'is-pat' : '', ...c.kinds.map((x) => 'is-' + x)].join(' ')}
                >
                  {c.kinds.includes('q') ? (
                    '?'
                  ) : c.digit ? (
                    c.digit
                  ) : c.notes || c.gone ? (
                    <span className="tm-notes">
                      {[...new Set([...(c.notes ?? []), ...(c.gone ?? [])])]
                        .sort((a, b) => a - b)
                        .map((d) => (
                          <i key={d} className={c.gone?.includes(d) ? 'is-gone' : undefined}>
                            {d}
                          </i>
                        ))}
                    </span>
                  ) : null}
                </span>
              )),
            )
          : null}
        {v?.lines.length ? (
          <svg className="tm-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
            {v.lines.map((l, k) => {
              const [x1, y1] = at(l.from);
              const [x2, y2] = at(l.to);
              // stop short of each end's digit, so a line never crosses a number
              const L = Math.hypot(x2 - x1, y2 - y1) || 1;
              const s = u * 0.32;
              const dx = ((x2 - x1) / L) * s;
              const dy = ((y2 - y1) / L) * s;
              return (
                <line
                  key={k}
                  x1={x1 + dx}
                  y1={y1 + dy}
                  x2={l.kind === 'look' ? x2 : x2 - dx}
                  y2={l.kind === 'look' ? y2 : y2 - dy}
                  className={'tm-' + l.kind}
                />
              );
            })}
          </svg>
        ) : null}
      </div>
    </div>
  );
}
