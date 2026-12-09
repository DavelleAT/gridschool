// Pip, the highlighter. One component for every size:
// - small companion, 32-96px (lessons, hints, the coach card, lists, dialogs). Under 56px the brows go and the
//   arms shorten (the sheet's rule), so the face still reads at 32px.
// - big, 100-250px (Welcome, intro, Solved, Mastered, Paused, Error).
// Every pose moves (idle bobs and blinks, thinking's dots pulse, pointing draws its stroke, cheering hops and its
// cap flies, oops wobbles, sleeping breathes). With motion off (the phone's setting or data-motion="off") the CSS
// drops every animation and Pip shows the pose's still end state. `still` forces that.
// By default Pip "stands on a line": the svg is pulled down so its shadow sits on the baseline below it.
import type { CSSProperties } from 'react';
import { pipParts, type PipPose, type PipView } from './pipRig';
import './Pip.css';

export interface PipProps {
  pose?: PipPose;
  /** Rendered width and height in px. */
  size?: number;
  view?: PipView;
  /** Mirror (faces left). */
  flip?: boolean;
  /** Shadow on the baseline (default). False gives the plain square svg. */
  standing?: boolean;
  /** No animation, whatever the motion setting. */
  still?: boolean;
  /** A spoken name when Pip carries meaning; decorative (hidden) without one. */
  label?: string;
  className?: string;
}

export const SMALL_PIP = 56;

export function Pip({
  pose = 'idle',
  size = 76,
  view = 'front',
  flip,
  standing = true,
  still,
  label,
  className,
}: PipProps) {
  const small = size < SMALL_PIP;
  const svg = (
    <svg
      className={`pip-svg pip-pose-${pose}${small ? ' pip-small' : ''}${still ? ' pip-still' : ''}${!standing && !flip && className ? ' ' + className : ''}`}
      viewBox="-12 -14 144 144"
      width={size}
      height={size}
      data-pose={pose}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      focusable="false"
    >
      {pipParts(pose, { view, small })}
    </svg>
  );
  if (!standing && !flip) return svg;
  return (
    <span
      className={
        'pip' + (standing ? ' pip-standing' : '') + (flip ? ' pip-flip' : '') + (className ? ' ' + className : '')
      }
      style={{ '--pip-size': `${size}px` } as CSSProperties}
    >
      {svg}
    </span>
  );
}
