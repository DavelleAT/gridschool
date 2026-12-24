// A step's name and explanation. A word that's about something on the board wears what the board wears:
// {open|corners} is pink, {beam|row 2} pale green, {line|column} outlined (engine/steps/format.ts has the list).
import { Fragment, type ReactNode } from 'react';
import type { WatchStep } from '../../engine';
import { lastTwo } from './stepView';

/** "<b>sees</b>" as bold, everything else as it is. */
const bold = (s: string): ReactNode[] =>
  s.split(/<b>(.*?)<\/b>/).map((x, k) => (k % 2 ? <b key={k}>{x}</b> : <Fragment key={k}>{x}</Fragment>));

export function StepWords({ step }: { step: WatchStep }) {
  const parts = lastTwo(step.p).split(/\{(\w+)\|([^}]+)\}/);
  return (
    <>
      <h2>{step.h}</h2>
      {/* keyed, so new words arrive and the name stays where it is */}
      <p key={step.id}>
        {parts.map((x, k) =>
          k % 3 === 0 ? (
            <Fragment key={k}>{bold(x)}</Fragment>
          ) : k % 3 === 2 ? (
            <b key={k} className={`teach-word teach-word-${parts[k - 1] ?? ''}`}>
              {x}
            </b>
          ) : null,
        )}
      </p>
    </>
  );
}
