// Every skill is drawn as the shape it makes on the board, on 6 by 6 squares (the mock's PIC). One color: the words'
// around it. Where a shape has two sides (Simple Coloring) the second is cut out in the tile's color, --tile.
// The two notes lessons aren't in the mock; they're drawn the same way (a square with its notes where they sit).
import type { CSSProperties, ReactElement, ReactNode } from 'react';
import { S, type Technique } from '../engine';
import './SkillPic.css';

type Point = readonly [number, number];
const DRAW = 'skill-pic-draw';
const from = (sx: number, sy: number, more?: CSSProperties) => ({ '--sx': sx, '--sy': sy, ...more }) as CSSProperties;

/** A square: solid, or an outline; `s` squares wide. */
const Sq = ({ x, y, solid = true, s = 1 }: { x: number; y: number; solid?: boolean; s?: number }) => (
  <rect
    x={x * 8 + 0.8}
    y={y * 8 + 0.8}
    width={8 * s - 1.6}
    height={8 * s - 1.6}
    rx="1.4"
    {...(solid ? { fill: 'currentColor', stroke: 'none' } : { strokeWidth: 1.8 })}
  />
);
/** A line through the middles of squares. */
const Line = ({ to }: { to: readonly Point[] }) => (
  <path
    className={DRAW}
    style={from(0, 0)}
    d={'M' + to.map(([x, y]) => `${String(x * 8 + 4)} ${String(y * 8 + 4)}`).join('L')}
  />
);
const Cross = ({ x, y }: { x: number; y: number }) => (
  <path d={`M${String(x * 8 + 2)} ${String(y * 8 + 2)}l4 4m0-4l-4 4`} strokeWidth="1.8" />
);
/** A row, column or box being looked along. */
const Bar = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => (
  <rect
    className={DRAW}
    style={w < h ? from(1, 0) : from(0, 1)}
    x={x * 8}
    y={y * 8}
    width={w * 8}
    height={h * 8}
    fill="currentColor"
    stroke="none"
    opacity="0.34"
  />
);
const Dot = ({ x, y, r, late = 0 }: { x: number; y: number; r: number; late?: number }) => (
  <circle
    className={DRAW}
    style={from(0, 0, { animationDelay: `${String(late)}s` })}
    cx={x}
    cy={y}
    r={r}
    fill="currentColor"
    stroke="none"
  />
);
const Hole = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r="5.6" fill="var(--tile, transparent)" />;

const NINE = [0, 1, 2].flatMap((y) => [0, 1, 2].map((x) => ({ x, y, k: y * 3 + x })));
const frame = <Sq x={0} y={0} solid={false} s={6} />;
const squares = (at: readonly Point[], s: number) =>
  at.map(([x, y]) => <Sq key={`${String(x)} ${String(y)}`} x={x} y={y} s={s} />);

const PIC: Record<Technique, ReactElement> = {
  [S.SCAN]: (
    <>
      <Bar x={0} y={2} w={6} h={1} />
      <Bar x={2} y={0} w={1} h={6} />
      <Bar x={0} y={0} w={3} h={3} />
      <Sq x={2} y={2} />
    </>
  ),
  [S.NOTES]: (
    <>
      {frame}
      {NINE.map(({ x, y, k }) => (
        <Dot key={k} x={12 + x * 12} y={12 + y * 12} r={2.6} late={k * 0.07} />
      ))}
    </>
  ),
  [S.ELIM]: (
    <>
      {frame}
      {NINE.map(({ x, y, k }) =>
        k === 4 ? (
          <circle key={k} cx="24" cy="24" r="4.2" fill="currentColor" stroke="none" />
        ) : (
          <path key={k} d={`M${String(10 + x * 12)} ${String(10 + y * 12)}l4 4m0-4l-4 4`} strokeWidth="1.8" />
        ),
      )}
    </>
  ),
  [S.NAKED_SINGLE]: (
    <>
      {frame}
      <circle cx="24" cy="24" r="6.5" fill="currentColor" stroke="none" />
    </>
  ),
  [S.HIDDEN_SINGLE]: (
    <>
      {NINE.map(({ x, y, k }) => (
        <Sq key={k} x={x * 2} y={y * 2} solid={k === 5} s={2} />
      ))}
    </>
  ),
  [S.NAKED_SUBSET]: (
    <>
      {[2, 3, 4].map((n, i) => (
        <g key={n}>
          {Array.from({ length: n }, (_, x) => (
            <Sq key={x} x={x * 1.5} y={i * 2 + 0.1} s={1.4} />
          ))}
        </g>
      ))}
    </>
  ),
  [S.HIDDEN_SUBSET]: (
    <>
      {[
        [1, 4],
        [0, 2, 5],
        [1, 2, 3, 5],
      ].map((row, i) => (
        <g key={i}>
          {[0, 1, 2, 3, 4, 5].map((x) => (
            <Sq key={x} x={x} y={i * 2 + 0.5} solid={row.includes(x)} />
          ))}
        </g>
      ))}
    </>
  ),
  [S.POINTING]: (
    <>
      {NINE.map(({ x, y, k }) => (
        <Sq key={k} x={x} y={y + 1.5} solid={y === 1 && x < 2} />
      ))}
      <Line
        to={[
          [3.1, 2.5],
          [5.2, 2.5],
        ]}
      />
      <path d="M41 18l6 6-6 6" />
    </>
  ),
  [S.BOXLINE]: (
    <>
      <Bar x={0} y={2.5} w={6} h={1} />
      {NINE.map(({ x, y, k }) =>
        y !== 1 ? <Cross key={k} x={x + 3} y={y + 1.5} /> : x < 2 ? <Sq key={k} x={x + 3} y={2.5} /> : null,
      )}
      <rect x="24" y="12" width="24" height="24" rx="1.5" strokeWidth="1.8" />
    </>
  ),
  [S.STRONG]: (
    <>
      <Line
        to={[
          [0.5, 4.5],
          [4.5, 0.5],
        ]}
      />
      {squares(
        [
          [0, 4],
          [4, 0],
        ],
        2,
      )}
    </>
  ),
  [S.XWING]: (
    <>
      <Line
        to={[
          [0, 0],
          [5, 5],
        ]}
      />
      <Line
        to={[
          [5, 0],
          [0, 5],
        ]}
      />
      {squares(
        [
          [0, 0],
          [4.5, 0],
          [0, 4.5],
          [4.5, 4.5],
        ],
        1.5,
      )}
    </>
  ),
  [S.SKYSCRAPER]: (
    <>
      <Line
        to={[
          [1, 0],
          [1, 5],
          [4, 5],
          [4, 2],
        ]}
      />
      {squares(
        [
          [0.75, -0.05],
          [3.75, 1.8],
          [0.75, 4.5],
          [3.75, 4.5],
        ],
        1.5,
      )}
    </>
  ),
  [S.KITE]: (
    <>
      <Line
        to={[
          [1.4, 0.2],
          [5, 0.2],
        ]}
      />
      <Line
        to={[
          [0.2, 1.4],
          [0.2, 5],
        ]}
      />
      <path d="M42 10L10 42" strokeDasharray="1 5" />
      {squares(
        [
          [1.2, -0.1],
          [4.7, -0.1],
          [-0.1, 1.2],
          [-0.1, 4.7],
        ],
        1.3,
      )}
    </>
  ),
  [S.ER]: (
    <>
      <Bar x={0} y={4} w={6} h={1} />
      <Bar x={1} y={0} w={1} h={6} />
      {NINE.map(({ x, y, k }) => (
        <Sq key={k} x={x} y={y + 3} solid={x === 1 || y === 1} />
      ))}
    </>
  ),
  [S.COLORING]: (
    <>
      <Line
        to={[
          [0.3, 0.3],
          [4.3, 0.3],
          [4.3, 4.5],
          [0.3, 4.5],
        ]}
      />
      <Sq x={-0.05} y={-0.05} s={1.7} />
      <Hole x={38} y={6.4} />
      <Sq x={3.9} y={3.9} s={1.7} />
      <Hole x={6.5} y={40} />
    </>
  ),
  [S.SWORDFISH]: (
    <>
      <Line
        to={[
          [0, 0],
          [2.5, 0],
          [2.5, 2.5],
          [5, 2.5],
          [5, 5],
          [0, 5],
          [0, 0],
        ]}
      />
      {squares(
        [
          [0, 0],
          [2.3, 0],
          [2.3, 2.3],
          [4.6, 2.3],
          [4.6, 4.6],
          [0, 4.6],
        ],
        1.4,
      )}
    </>
  ),
  [S.XYWING]: (
    <>
      <Line
        to={[
          [0.4, 0.7],
          [2.5, 4.5],
          [4.6, 0.7],
        ]}
      />
      <Sq x={-0.05} y={0.05} s={1.7} />
      <Sq x={4.3} y={0.05} s={1.7} />
      <Sq x={1.95} y={3.9} s={2.1} />
    </>
  ),
  [S.XYZWING]: (
    <>
      <Line
        to={[
          [0.4, 0.7],
          [2.5, 4.5],
          [4.6, 0.7],
        ]}
      />
      <Sq x={-0.05} y={0.05} s={1.7} />
      <Sq x={4.3} y={0.05} s={1.7} />
      {squares(
        [
          [2.25, 2.3],
          [1.4, 4],
          [3.1, 4],
        ],
        1.5,
      )}
    </>
  ),
  [S.WWING]: (
    <>
      <Line
        to={[
          [0.1, 0.6],
          [1.3, 4.6],
          [2.5, 1.6],
          [3.7, 4.6],
          [4.9, 0.6],
        ]}
      />
      {squares(
        [
          [-0.1, -0.1],
          [4.6, -0.1],
        ],
        1.5,
      )}
    </>
  ),
  [S.TOGETHER]: (
    <>
      {NINE.map(({ x, y, k }) => (
        <Sq key={k} x={x * 2} y={y * 2} s={2} />
      ))}
    </>
  ),
  [S.CORNER]: (
    <>
      {frame}
      <Dot x={11.5} y={11.5} r={3.4} />
      <Dot x={36.5} y={11.5} r={3.4} late={0.07} />
      <Dot x={11.5} y={36.5} r={3.4} late={0.14} />
    </>
  ),
  [S.CENTER]: (
    <>
      {frame}
      <Dot x={17} y={24} r={3.4} />
      <Dot x={31} y={24} r={3.4} late={0.07} />
    </>
  ),
};
/** A level's check: three of its four squares done. */
const CHECK = (
  <>
    <Sq x={0} y={0} s={3} />
    <Sq x={3} y={0} s={3} />
    <Sq x={0} y={3} s={3} />
    <Sq x={3} y={3} solid={false} s={3} />
  </>
);

/** How sudoku works: one box with a square still to fill. */
const INTRO = (
  <>
    {NINE.map(({ x, y, k }) => (
      <Sq key={k} x={x * 2} y={y * 2} solid={k !== 5} s={2} />
    ))}
  </>
);

export interface SkillPicProps {
  /** A skill, a level's check, or How sudoku works. */
  t: Technique | 'check' | 'intro';
  /** Its moving parts draw themselves: over and over (the next skill), or once (mastered). */
  draws?: 'loops' | 'once';
  className?: string;
  /** Drawn over it, in its own units (Mastered's eyes). */
  children?: ReactNode;
}

export function SkillPic({ t, draws, className, children }: SkillPicProps) {
  return (
    <svg
      className={'skill-pic' + (draws ? ` skill-pic-${draws}` : '') + (className ? ' ' + className : '')}
      viewBox="-1 -1 50 50"
      aria-hidden="true"
      focusable="false"
    >
      {t === 'check' ? CHECK : t === 'intro' ? INTRO : PIC[t]}
      {children}
    </svg>
  );
}
