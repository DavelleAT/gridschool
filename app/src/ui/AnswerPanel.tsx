// Answer panels: a quiet block with a colored edge along its top (green when right, pink when not quite, a plain line
// when the answer was shown). In a lesson it's in the flow, under the board (inline), so it never covers it.
// HintRow is a hint as a line beside the board with the next step's button (Hint, Where?, Show me), so the board stays
// in view.
import { useEffect, useRef, type ReactNode } from 'react';
import { announce, sayLines } from './announce';
import { Button } from './Button';
import { IconHint } from './icons';
import './AnswerPanel.css';

export interface PanelAction {
  label: string;
  onClick: () => void;
  variant?: 'main' | 'quiet';
  /** A lesson key that presses it (src/screens/learn/lessonKeys.ts): hint is H, dismiss the first Escape. */
  shortcut?: 'hint' | 'dismiss';
}

export interface AnswerPanelProps {
  tone: 'right' | 'wrong' | 'shown';
  title: string;
  children: ReactNode;
  actions?: readonly PanelAction[];
  /** fixed: over the bottom of the screen (default). inline: in the flow (the gallery). */
  placement?: 'fixed' | 'inline';
  /** Move focus to the main action (the first pink one, else the first) when the panel opens (default true when there
   *  are actions). */
  autoFocus?: boolean;
}

export function AnswerPanel({ tone, title, children, actions = [], placement = 'fixed', autoFocus }: AnswerPanelProps) {
  const first = useRef<HTMLButtonElement>(null);
  // the main action takes focus: Try again after a miss, not Hint (Codex C10)
  const main = Math.max(
    0,
    actions.findIndex((a, k) => (a.variant ?? (k === 0 ? 'main' : 'quiet')) === 'main'),
  );
  const box = useRef<HTMLElement>(null);
  // heard through the app's live region as it opens or changes (audit D3): a region inserted with its text is often
  // skipped by VoiceOver on iOS
  useEffect(() => {
    // the title, then each block of the body in turn, joined without a doubled full stop (E2)
    const body = box.current?.querySelector('.ui-panel-body');
    announce(sayLines(title, ...[...(body?.childNodes ?? [])].map((n) => n.textContent)));
  }, [title]);
  const focus = autoFocus ?? (actions.length > 0 && placement === 'fixed');
  useEffect(() => {
    // a sheet in the flow is already placed where it shows: focusing it must not scroll the board away
    if (focus) first.current?.focus({ preventScroll: placement === 'inline' });
  }, [focus, placement]);
  return (
    <section
      className={`ui-panel ui-panel-${tone}` + (placement === 'inline' ? ' ui-panel-inline' : '')}
      role="region"
      aria-label={title}
      ref={box}
    >
      <h2 className="ui-panel-title">{title}</h2>
      <div className="ui-panel-body">{children}</div>
      {actions.length ? (
        <div className="ui-panel-actions">
          {actions.map((a, k) => (
            <Button
              key={a.label}
              variant={a.variant ?? (k === 0 ? 'main' : 'quiet')}
              onClick={a.onClick}
              haptic={!!a.shortcut}
              {...(a.shortcut ? { 'data-lesson-key': a.shortcut } : {})}
              {...(k === main ? { ref: first } : {})}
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
  /** The resting line (no hint yet): "Stuck? Try a hint." unless the button gives the answer straight away. */
  rest?: string;
  /** "Do this first" (Check with nothing to check): said in the words' place, so nothing on the screen moves (B8). The
   *  caller announces it; the line is no status of its own then. */
  issue?: ReactNode;
  onNext?: () => void;
}

export function HintRow({ text, next = 'Hint', rest = 'Stuck? Try a hint.', issue, onNext }: HintRowProps) {
  return (
    <div className="ui-hint">
      <p className={'ui-hint-text' + (issue || text ? '' : ' is-empty')} {...(issue ? {} : { role: 'status' })}>
        {/* with a hint already up, the note goes before it: the hint stays */}
        <span className="ui-hint-words">
          {issue ? (
            <>
              <span className="ui-hint-issue q-issue">{issue}</span>
              {text ? <> {text}</> : null}
            </>
          ) : (
            (text ?? rest)
          )}
        </span>
      </p>
      {onNext ? (
        <Button size="sm" variant="quiet" icon={<IconHint />} onClick={onNext} haptic>
          {next}
        </Button>
      ) : null}
    </div>
  );
}
