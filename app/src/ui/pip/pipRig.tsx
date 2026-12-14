/* eslint-disable react-refresh/only-export-components -- a drawing module (parts and colors), not a component */
// Pip's rig: the highlighter drawn as separate, named parts, ported 1:1 from D-blend src/pip-d.js (the same
// generator that drew pip-sheet.svg). Parts carry data-part so CSS (and later Rive) can move each one:
// shadow, feet, arm-l, arm-r, nib, body, eyes, brows, mouth, cap, fx.
// Geometry is in the sheet's 144x144 box (viewBox -12 -14 144 144); nothing here is eyeballed.
import type { ReactElement, ReactNode } from 'react';

/** happy (a nod), wince (the cap stays on) and proud (the rare new-best move) are LivePip's reactions. */
export type PipPose = 'idle' | 'thinking' | 'pointing' | 'cheering' | 'oops' | 'sleeping' | 'happy' | 'wince' | 'proud';
export type PipView = 'front' | '34';
export const PIP_POSES: readonly PipPose[] = [
  'idle',
  'thinking',
  'pointing',
  'cheering',
  'oops',
  'sleeping',
  'happy',
  'wince',
  'proud',
];

/** Pip's own colors (the same violet as the logo). Arms, feet and lines use var(--pip-ink) so they show on ink night. */
export const PIP_COLORS = {
  barrel: '#7b4cff',
  barrelD: '#5530d1',
  band: '#ab93ff',
  nib: '#c9b8ff',
  cap: '#2e2370',
  face: '#ffffff',
  ink: '#17142e',
  hl: '#ab93ff',
  drop: '#7fc4ff',
  sun: '#ffcd2e',
} as const;

const P = PIP_COLORS;
const INK = `var(--pip-ink, ${P.ink})`;

const line = (d: string, w = 3, c: string = INK) => (
  <path d={d} stroke={c} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" />
);
const part = (name: string, children: ReactNode, key?: string) => (
  <g data-part={name} key={key ?? name}>
    {children}
  </g>
);

export interface RigOptions {
  view?: PipView;
  /** Under 56px: no brows, arms 70% long (the sheet's small companion). */
  small?: boolean;
}

/** The figure's parts, in paint order, for one pose. */
export function pipParts(pose: PipPose, { view = 'front', small = false }: RigOptions = {}): ReactElement {
  const q = view === '34';
  const capOn = ['idle', 'thinking', 'sleeping', 'happy', 'wince'].includes(pose);
  // barrel geometry, upright, before the pose tilt
  const bx = 40,
    bw = 40,
    by = 40,
    bh = 64,
    cx = 60;
  const tilt = { thinking: 6, pointing: 38, oops: -8, wince: -7, sleeping: -90 }[pose as string] ?? 0;
  const pivot = pose === 'sleeping' ? '60 88' : '60 106';

  const body = (
    <>
      <rect x={bx} y={by} width={bw} height={bh} rx="13" fill={P.barrel} />
      {q ? (
        <path d={`M${bx + bw - 9} ${by}h-2v${bh}h2a13 13 0 0 0 9 -9v-${bh - 18}a13 13 0 0 0 -9 -9z`} fill={P.barrelD} />
      ) : null}
      <rect x={bx} y={by + 44} width={bw} height="9" fill={P.band} />
      <rect x={bx + 6} y={by + 6} width="5" height="30" rx="2.5" fill="#fff" opacity=".28" />
    </>
  );

  const nib = capOn ? null : (
    <>
      <path d={`M${bx + 6} ${by}L${bx + 10} ${by - 10}H${bx + 30}L${bx + 34} ${by}Z`} fill={P.barrelD} />
      <path
        d={`M${bx + 12} ${by - 10}L${bx + 15} ${by - 21}L${bx + 28} ${by - 17}L${bx + 28} ${by - 10}Z`}
        fill={pose === 'proud' ? P.sun : P.nib}
      />
    </>
  );

  const capShape = (x: number, y: number, r = 0) => (
    <g transform={`translate(${x} ${y}) rotate(${r})`}>
      <rect x="-22" y="-14" width="44" height="30" rx="11" fill={P.cap} />
      <rect x="16" y="-10" width="7" height="22" rx="3.5" fill={P.barrelD} />
      <rect x="-16" y="-9" width="4" height="16" rx="2" fill="#fff" opacity=".2" />
    </g>
  );
  const CAP: Record<PipPose, ReactElement> = {
    idle: capShape(cx, by - 8),
    thinking: capShape(cx, by - 8),
    sleeping: capShape(cx, by - 8),
    pointing: capShape(bx - 18, by + 52, -70),
    cheering: capShape(cx + 8, by - 40, 18),
    oops: capShape(bx + bw + 26, by + 70, 80),
    happy: capShape(cx, by - 8),
    wince: capShape(cx, by - 8),
    proud: capShape(cx - 30, by - 46, -32),
  };

  // face
  const ey = by + 17,
    ex = q ? 7 : 8,
    fx = cx - (q ? 3 : 0);
  const look = ({ thinking: [2, -2], pointing: [3, -1] } as Record<string, [number, number]>)[pose] ?? [0, 0];
  let eyes: ReactNode;
  if (pose === 'cheering' || pose === 'happy' || pose === 'proud')
    eyes = line(`M${fx - ex - 4} ${ey + 1}q4 -6 8 0M${fx + ex - 4} ${ey + 1}q4 -6 8 0`, 2.8, P.face);
  else if (pose === 'sleeping') eyes = line(`M${fx - ex - 4} ${ey}q4 4 8 0M${fx + ex - 4} ${ey}q4 4 8 0`, 2.6, P.face);
  else if (pose === 'wince')
    eyes = line(`M${fx - ex - 4} ${ey - 3}l7 3l-7 3M${fx + ex + 4} ${ey - 3}l-7 3l7 3`, 2.6, P.face);
  else
    eyes = [-1, 1].map((s) => {
      const x = fx + s * ex + look[0],
        y = ey + look[1];
      return (
        <g key={s}>
          <ellipse cx={x} cy={y} rx={q && s === 1 ? 3.4 : 4} ry={pose === 'oops' ? 4.2 : 5.2} fill={P.face} />
          <circle cx={x + 0.4 + look[0] * 0.3} cy={y + 0.6 + look[1] * 0.3} r="2.2" fill={P.ink} />
        </g>
      );
    });

  const bry = ey - 9;
  const BROWS: Record<PipPose, ReactNode> = {
    idle: line(`M${fx - ex - 3} ${bry}h6M${fx + ex - 3} ${bry}h6`, 2.2, P.face),
    thinking: line(`M${fx - ex - 3} ${bry}h6M${fx + ex - 3} ${bry - 3}q3 -2 6 0`, 2.2, P.face),
    pointing: line(`M${fx - ex - 3} ${bry - 1}q3 -2 6 0M${fx + ex - 3} ${bry - 1}q3 -2 6 0`, 2.2, P.face),
    cheering: line(`M${fx - ex - 3} ${bry - 3}q3 -3 6 0M${fx + ex - 3} ${bry - 3}q3 -3 6 0`, 2.2, P.face),
    oops: line(`M${fx - ex - 4} ${bry + 1}l7 -3M${fx + ex + 4} ${bry + 1}l-7 -3`, 2.2, P.face),
    sleeping: null,
    happy: line(`M${fx - ex - 3} ${bry - 2}q3 -3 6 0M${fx + ex - 3} ${bry - 2}q3 -3 6 0`, 2.2, P.face),
    wince: line(`M${fx - ex - 4} ${bry + 1}l7 -3M${fx + ex + 4} ${bry + 1}l-7 -3`, 2.2, P.face),
    proud: line(`M${fx - ex - 3} ${bry - 4}q3 -3 6 0M${fx + ex - 3} ${bry - 4}q3 -3 6 0`, 2.2, P.face),
  };

  const my = ey + 12,
    mx = fx + (pose === 'thinking' ? 4 : 0);
  const MOUTH: Record<PipPose, ReactNode> = {
    idle: line(`M${mx - 5} ${my - 1}q5 5 10 0`, 2.6, P.face),
    thinking: <ellipse cx={mx} cy={my} rx="2.4" ry="2.1" fill={P.face} />,
    pointing: <path d={`M${mx - 6} ${my - 2}q6 9 12 0z`} fill={P.face} />,
    cheering: <path d={`M${mx - 8} ${my - 3}q8 13 16 0z`} fill={P.face} />,
    oops: line(`M${mx - 7} ${my + 1}q3.5 -4 7 0t7 0`, 2.4, P.face),
    sleeping: line(`M${mx - 3} ${my}h6`, 2.4, P.face),
    happy: <path d={`M${mx - 6} ${my - 2}q6 9 12 0z`} fill={P.face} />,
    wince: line(`M${mx - 7} ${my + 1}q3.5 -4 7 0t7 0`, 2.4, P.face),
    proud: <path d={`M${mx - 9} ${my - 3}q9 15 18 0z`} fill={P.face} />,
  };

  // arms: ink strokes from the barrel sides; small Pip's arms are 70% long
  const sl = bx,
    sr = bx + bw,
    sy = by + 34;
  const arm = (x1: number, y1: number, x2: number, y2: number, c?: string) => {
    if (small) {
      x2 = x1 + (x2 - x1) * 0.7;
      y2 = y1 + (y2 - y1) * 0.7;
    }
    return (
      <>
        {line(c ? `M${x1} ${y1}Q${c} ${x2} ${y2}` : `M${x1} ${y1}L${x2} ${y2}`)}
        <circle cx={x2} cy={y2} r="3.4" fill={INK} />
      </>
    );
  };
  const ARMS: Record<PipPose, [ReactNode, ReactNode]> = {
    idle: [arm(sl, sy, sl - 12, sy + 18), arm(sr, sy, sr + 12, sy + 18)],
    thinking: [arm(sl, sy, sl - 12, sy + 18), arm(sr, sy, fx + 9, my + 4, `${sr + 16} ${sy + 14}`)],
    pointing: [arm(sl, sy, bx - 14, by + 44), arm(sr, sy, sr + 16, sy - 10)],
    cheering: [arm(sl, sy - 4, sl - 16, sy - 30), arm(sr, sy - 4, sr + 16, sy - 30)],
    oops: [arm(sl, sy, sl - 18, sy - 4), arm(sr, sy, sr + 18, sy - 4)],
    sleeping: [arm(sl, sy + 4, sl - 6, sy + 14), arm(sr, sy + 4, sr + 6, sy + 14)],
    happy: [arm(sl, sy, sl - 12, sy + 18), arm(sr, sy, sr + 17, sy - 14)],
    wince: [arm(sl, sy, sl - 10, sy - 8), arm(sr, sy, sr + 10, sy - 8)],
    proud: [arm(sl, sy - 4, sl - 18, sy - 32), arm(sr, sy - 4, sr + 18, sy - 32)],
  };

  const feet =
    pose === 'sleeping' ? null : (
      <>
        <ellipse cx={cx - 9} cy={by + bh + 3} rx="7" ry="3.4" fill={INK} />
        <ellipse cx={cx + 9} cy={by + bh + 3} rx="7" ry="3.4" fill={INK} />
      </>
    );

  const FX: Partial<Record<PipPose, ReactNode>> = {
    pointing: <rect x={bx + 5} y={by - 52} width="30" height="34" rx="6" fill={P.hl} opacity=".9" />,
    cheering: line(`M${cx - 10} ${by - 64}l-4 -7M${cx + 26} ${by - 64}l4 -7M${cx + 8} ${by - 68}v-8`, 2.6),
    proud: line(
      `M${cx - 14} ${by - 58}l-6 -8M${cx + 30} ${by - 58}l6 -8M${cx + 8} ${by - 64}v-10M${cx - 30} ${by - 34}h-9M${cx + 46} ${by - 34}h9`,
      2.8,
    ),
    wince: <path d={`M${sr + 6} ${by - 2}q-4 7 0 9q4 -2 0 -9z`} fill={P.drop} />,
    oops: <path d={`M${sr + 6} ${by - 2}q-4 7 0 9q4 -2 0 -9z`} fill={P.drop} />,
    thinking: (
      <>
        <circle cx={sr + 12} cy={by - 14} r="2.6" fill={INK} opacity=".4" />
        <circle cx={sr + 20} cy={by - 24} r="3.6" fill={INK} opacity=".4" />
      </>
    ),
    sleeping: (
      <g fontFamily="var(--f-display)" fontWeight="800" fill={INK} opacity=".6">
        <text x="94" y="46" fontSize="15">
          z
        </text>
        <text x="104" y="32" fontSize="10">
          z
        </text>
      </g>
    ),
  };

  const sleeping = pose === 'sleeping';
  const shadow = (
    <>
      <ellipse
        cx={sleeping ? 60 : cx}
        cy={sleeping ? 112 : 117}
        rx={sleeping ? 40 : 24}
        ry="4"
        fill="#000"
        opacity=".12"
      />
      {pose === 'oops' ? (
        <path d="M44 117c4-4 12-3 16 0 5-3 13-1 13 3s-9 5-15 4c-6 1-16 0-14-7z" fill={P.hl} opacity=".85" />
      ) : null}
    </>
  );

  const fx_ = FX[pose] ?? null;
  return (
    <>
      {part('shadow', shadow)}
      <g className="pip-figure" transform={`rotate(${tilt} ${pivot})${sleeping ? ' translate(0 6)' : ''}`}>
        {part('feet', feet)}
        {part('arm-l', ARMS[pose][0])}
        {part('arm-r', ARMS[pose][1])}
        {part('nib', nib)}
        {part('body', body)}
        {/* the eyes sit in their own group, so watching can turn them while a blink squashes them */}
        {part('look', part('eyes', eyes))}
        {part('brows', small ? null : BROWS[pose])}
        {part('mouth', MOUTH[pose])}
        {capOn ? part('cap', CAP[pose]) : null}
        {pose === 'pointing' ? part('fx', fx_) : null}
      </g>
      {capOn ? null : part('cap', CAP[pose], 'cap-free')}
      {pose === 'pointing' ? null : part('fx', fx_, 'fx-free')}
    </>
  );
}
