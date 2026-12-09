// Progress (D-screens: Learn's level bar, Paused's bar, the lesson question dots, the level segments).
// - ProgressBar: one bar, mint on the line color; 8px (default) or 10px tall. role=progressbar.
// - StepBar: one segment per step, done (mint), now (sun or grape) and to do.
import './Progress.css';

export interface ProgressBarProps {
  value: number;
  max?: number;
  /** The spoken name ("Level 1 progress"). */
  label: string;
  /** The spoken value, if the percent isn't the right words ("4 of 7 skills"). */
  valueText?: string;
  size?: 'md' | 'lg';
}

export function ProgressBar({ value, max = 100, label, valueText, size = 'md' }: ProgressBarProps) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div
      className={'ui-progress' + (size === 'lg' ? ' ui-progress-lg' : '')}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      {...(valueText ? { 'aria-valuetext': valueText } : {})}
    >
      <i style={{ width: `${pct}%` }} />
    </div>
  );
}

export interface StepBarProps {
  total: number;
  done: number;
  /** Mark the step after the done ones as the current one. */
  current?: boolean;
  /** The current step's color: sun (Learn's level) or grape (a lesson's questions). */
  tone?: 'sun' | 'grape';
  label: string;
}

export function StepBar({ total, done, current = true, tone = 'sun', label }: StepBarProps) {
  return (
    <div
      className={`ui-steps ui-steps-${tone}`}
      role="img"
      aria-label={`${label}: ${done} of ${total} done`}
    >
      {Array.from({ length: total }, (_, k) => (
        <i key={k} className={k < done ? 'is-done' : current && k === done ? 'is-now' : undefined} />
      ))}
    </div>
  );
}
