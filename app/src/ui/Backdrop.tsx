// The peeking shapes behind the page (D-blend BG-A): big soft circles and rounded squares, 11-20% color,
// drifting 38-60s. Colors are set per data-c in Backdrop.css (so ink night can swap yellow). Positions are from the 402px-wide design; shapes right of center stay anchored to the right
// edge. Yellow turns violet on ink night (in CSS). Decoration only: aria-hidden, no pointer events.
import type { CSSProperties } from 'react';
import './Backdrop.css';

export type BackdropKind = 'today' | 'learn' | 'page' | 'question' | 'off';

type Shape = [color: string, x: number, y: number, w: number, h: number, radius: string, alpha: number, rot: number];

const SHAPES: Record<BackdropKind, Shape[]> = {
  today: [
    ['pink', -70, 90, 200, 200, '40%', 16, -12],
    ['sun', 300, -50, 160, 160, '50%', 20, 8],
    ['blue', 280, 520, 220, 220, '36%', 12, 14],
    ['mint', -60, 620, 150, 150, '50%', 14, -6],
  ],
  learn: [
    ['blue', 290, 120, 200, 200, '50%', 12, 0],
    ['pink', -80, 420, 190, 190, '38%', 16, 10],
    ['sun', 300, 700, 170, 170, '40%', 20, -8],
  ],
  page: [
    ['pink', 290, -60, 200, 200, '50%', 14, 0],
    ['sun', -70, 560, 180, 180, '38%', 20, 10],
  ],
  question: [['pink', 320, -70, 150, 150, '50%', 11, 0]],
  off: [],
};

const DESIGN_W = 402;

export function Backdrop({ kind }: { kind: BackdropKind }) {
  return (
    <div className="backdrop" aria-hidden="true" data-kind={kind}>
      {SHAPES[kind].map(([color, x, y, w, h, radius, alpha, rot], k) => {
        const style = {
          '--a': `${alpha}%`,
          left: x > DESIGN_W / 2 ? `calc(100% - ${DESIGN_W - x}px)` : `${x}px`,
          top: `${y}px`,
          width: `${w}px`,
          height: `${h}px`,
          borderRadius: radius,
          rotate: `${rot}deg`,
          '--dur': `${38 + k * 5}s`,
          '--dx': `${k % 2 ? -12 : 14}px`,
          '--dy': `${k % 2 ? 10 : -12}px`,
        } as CSSProperties;
        return <i key={`${kind}-${k}`} className="backdrop-shape" data-c={color} style={style} />;
      })}
    </div>
  );
}
