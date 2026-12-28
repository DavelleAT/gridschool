// The eyes a skill opens when it's mastered, drawn in its picture (SkillPic) and placed by hand for each: on the squares that
// do the work, or, where a picture is only dots, on the dots themselves. A pair is one square's two eyes; a single is one
// eye, so two small things side by side make a face.
import { S, type Technique } from '../../engine';
import './SkillEyes.css';

/** x, y: the middle, in the picture's own 48 units. s: the width of the square they're drawn for. */
type Look = readonly [x: number, y: number, s: number, single?: 'one'];

/** The middle of a square of SkillPic's 6 by 6, `n` squares wide. */
const on = (x: number, y: number, n: number): Look => [x * 8 + n * 4, y * 8 + n * 4, n * 8 - 1.6];

const LOOKS: Record<Technique, readonly Look[]> = {
  [S.SCAN]: [[20, 20, 15]],
  [S.NOTES]: [
    [12, 12, 17, 'one'],
    [36, 12, 17, 'one'],
  ],
  [S.ELIM]: [[24, 24, 18]],
  [S.NAKED_SINGLE]: [[24, 24.6, 15.5]],
  [S.HIDDEN_SINGLE]: [on(4, 2, 2)],
  [S.NAKED_SUBSET]: [on(0, 0.1, 1.4), on(1.5, 0.1, 1.4)],
  [S.HIDDEN_SUBSET]: [
    [12, 8, 13, 'one'],
    [36, 8, 13, 'one'],
  ],
  [S.POINTING]: [
    [4, 24, 13, 'one'],
    [12, 24, 13, 'one'],
  ],
  [S.BOXLINE]: [
    [28, 24, 13, 'one'],
    [36, 24, 13, 'one'],
  ],
  [S.STRONG]: [on(0, 4, 2), on(4, 0, 2)],
  [S.XWING]: [on(0, 0, 1.5), on(4.5, 0, 1.5), on(0, 4.5, 1.5), on(4.5, 4.5, 1.5)],
  [S.SKYSCRAPER]: [on(0.75, -0.05, 1.5), on(3.75, 1.8, 1.5), on(0.75, 4.5, 1.5), on(3.75, 4.5, 1.5)],
  [S.KITE]: [on(4.7, -0.1, 1.3), on(-0.1, 4.7, 1.3)],
  [S.ER]: [[12, 36, 15]],
  [S.COLORING]: [on(-0.05, -0.05, 1.7), on(3.9, 3.9, 1.7)],
  [S.SWORDFISH]: [on(0, 0, 1.4), on(2.3, 2.3, 1.4), on(4.6, 4.6, 1.4)],
  [S.XYWING]: [on(1.95, 3.9, 2.1), on(-0.05, 0.05, 1.7), on(4.3, 0.05, 1.7)],
  [S.XYZWING]: [on(-0.05, 0.05, 1.7), on(4.3, 0.05, 1.7)],
  [S.WWING]: [on(-0.1, -0.1, 1.5), on(4.6, -0.1, 1.5)],
  [S.TOGETHER]: [on(2, 2, 2)],
  [S.CORNER]: [
    [11.5, 11.5, 19, 'one'],
    [36.5, 11.5, 19, 'one'],
  ],
  [S.CENTER]: [
    [17, 24, 19, 'one'],
    [31, 24, 19, 'one'],
  ],
};

function Eye({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <>
      <ellipse className="skill-eyes-white" cx={x} cy={y} rx={s * 0.155} ry={s * 0.19} />
      {/* data-down: how far it looks down, in the picture's own units */}
      <g className="skill-eyes-pupil" data-down={(s * 0.055).toFixed(2)}>
        <ellipse className="skill-eyes-black" cx={x} cy={y} rx={s * 0.108} ry={s * 0.125} />
        <circle className="skill-eyes-white" cx={x - s * 0.035} cy={y - s * 0.045} r={s * 0.04} />
      </g>
    </>
  );
}

export function SkillEyes({ t }: { t: Technique }) {
  return (
    <g className="skill-eyes">
      {LOOKS[t].map(([x, y, s, single]) => (
        <g key={`${String(x)} ${String(y)}`} className="skill-eyes-pair">
          {single ? (
            <Eye x={x} y={y} s={s} />
          ) : (
            <>
              <Eye x={x - s * 0.19} y={y - s * 0.05} s={s} />
              <Eye x={x + s * 0.19} y={y - s * 0.05} s={s} />
            </>
          )}
        </g>
      ))}
    </g>
  );
}
