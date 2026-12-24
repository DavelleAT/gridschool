// Progress, as squares. Done is filled in; there are no check marks.
// - StepMarkers: one square a step, on the green field: done, now (pink), later (half size), missed (outlined).
// - LevelRow: 12px squares, one a skill, filled for each one mastered.
// - Parts: Watch, Practice, Use it, each with its square.
// - ProgressBar: a plain bar, until the screens that use it have their round.
import './Progress.css';

export type StepState = 'done' | 'now' | 'later' | 'missed';

export interface StepMarkersProps {
  steps: readonly StepState[];
  /** The steps that start a new part of the lesson: a wider gap goes before each. Giving any (or an empty list) also
   *  sizes the row for a lesson: they share one line, however many there are. */
  parts?: readonly number[];
  /** What it says aloud. By default "Step 4 of 19". */
  label?: string;
}

export function StepMarkers({ steps, parts, label }: StepMarkersProps) {
  const now = steps.indexOf('now');
  const say = label ?? `Step ${String((now < 0 ? steps.length - 1 : now) + 1)} of ${String(steps.length)}`;
  return (
    <div className={'ui-steps' + (parts ? ' ui-steps-many' : '')} role="img" aria-label={say}>
      {steps.map((s, k) => (
        <i key={k} className={`is-${s}` + (parts?.includes(k) ? ' is-part' : '')} />
      ))}
    </div>
  );
}

export function LevelRow({ total, done, label }: { total: number; done: number; label: string }) {
  return (
    <div className="ui-level-row" role="img" aria-label={`${label}: ${String(done)} of ${String(total)} mastered`}>
      {Array.from({ length: total }, (_, k) => (
        <i key={k} className={k < done ? 'is-on' : undefined} />
      ))}
    </div>
  );
}

export type PartState = 'done' | 'now' | 'later';

export const PartSquare = ({ state }: { state: PartState }) => (
  <i className={`ui-part is-${state}`} aria-hidden="true" />
);

export function Parts({ parts }: { parts: readonly { name: string; state: PartState }[] }) {
  const done = parts.filter((p) => p.state === 'done').length;
  return (
    <ol className="ui-parts" aria-label={`${String(done)} of ${String(parts.length)} done`}>
      {parts.map(({ name, state }) => (
        <li key={name} className={`is-${state}`}>
          <PartSquare state={state} />
          {name}
          {state === 'done' ? <span className="sr-only">, done</span> : null}
        </li>
      ))}
    </ol>
  );
}

export interface ProgressBarProps {
  value: number;
  max?: number;
  /** The spoken name ("Level 1 progress"). */
  label: string;
  /** The spoken value, if the percent isn't the right words ("4 of 7 skills"). */
  valueText?: string;
}

export function ProgressBar({ value, max = 100, label, valueText }: ProgressBarProps) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div
      className="ui-progress"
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
