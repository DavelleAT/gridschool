// Answer panels (D-screens sheet, "Answer panels"): a sheet that rises 360ms over the bottom of the board.
// Mint = right, tang = not quite. Ink text, an ink focus ring, Pip in the top right (cheering on right, oops
// with its cap dropped on not quite). Actions are ink and white buttons, side by side.
// HintRow is the hint "panel": D-screens shows a hint as a line beside the board with the next rung's button
// (Hint, Where?, Show me), not as a sheet, so the board stays in view.
import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from './Button';
import { IconHint } from './icons';
import { Pip } from './pip/Pip';
import type { PipPose } from './pip/pipRig';
import './AnswerPanel.css';

export interface PanelAction {
  label: string;
  onClick: () => void;
  variant?: 'ink' | 'white';
}

export interface AnswerPanelProps {
  tone: 'right' | 'wrong';
  title: string;
  children: ReactNode;
  actions?: readonly PanelAction[];
  /** Pip in the corner (default true). */
  pip?: boolean;
  /** fixed: over the bottom of the screen (default). inline: in the flow (the gallery). */
  placement?: 'fixed' | 'inline';
  /** Move focus to the first action when the panel opens (default true when there are actions). */
  autoFocus?: boolean;
  /** Pip's pose (default: cheering on right, oops on not quite). */
  pose?: PipPose;
}

export function AnswerPanel({
  tone,
  title,
  children,
  actions = [],
  pip = true,
  placement = 'fixed',
  autoFocus,
  pose,
}: AnswerPanelProps) {
  const first = useRef<HTMLButtonElement>(null);
  const focus = autoFocus ?? (actions.length > 0 && placement === 'fixed');
  useEffect(() => {
    if (focus) first.current?.focus();
  }, [focus]);
  return (
    <section
      className={`ui-panel ui-panel-${tone}` + (placement === 'inline' ? ' ui-panel-inline' : '')}
      role="region"
      aria-label={title}
      aria-live="polite"
    >
      {pip ? (
        <Pip
          pose={pose ?? (tone === 'right' ? 'cheering' : 'oops')}
          size={76}
          standing={false}
          className="ui-panel-pip"
        />
      ) : null}
      <h2 className="ui-panel-title">{title}</h2>
      <div className="ui-panel-body">{children}</div>
      {actions.length ? (
        <div className="ui-panel-actions">
          {actions.map((a, k) => (
            <Button
              key={a.label}
              variant={a.variant ?? (k === 0 ? 'ink' : 'white')}
              onClick={a.onClick}
              {...(k === 0 ? { ref: first } : {})}
            >
              {a.label}
            </Button>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export interface HintRowProps {
  /** The hint so far; empty shows the resting line. */
  text?: ReactNode;
  /** The next rung's name: Hint, Where?, Show me. */
  next?: string;
  onNext?: () => void;
}

export function HintRow({ text, next = 'Hint', onNext }: HintRowProps) {
  return (
    <div className="ui-hint">
      <p className={'ui-hint-text' + (text ? '' : ' is-empty')} role="status">
        {text ?? 'Stuck? A hint shows where to look.'}
      </p>
      {onNext ? (
        <Button size="sm" variant="white" icon={<IconHint />} onClick={onNext}>
          {next}
        </Button>
      ) : null}
    </div>
  );
}
