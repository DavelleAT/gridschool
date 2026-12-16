// Answer panels (D-screens sheet, "Answer panels"): the page's own surface with a colored edge along the top (mint =
// right, tang = not quite, a plain line = the answer shown, D15), Pip in the top right (cheering on right, oops with
// its cap dropped on not quite). Actions are ink and white buttons, side by side. In a lesson the sheet is in the
// flow, under the board (inline), so it never covers it.
// HintRow is the hint "panel": D-screens shows a hint as a line beside the board with the next rung's button
// (Hint, Where?, Show me), not as a sheet, so the board stays in view.
import { useEffect, useRef, type ReactNode } from 'react';
import { announce, sayLines } from './announce';
import { Button } from './Button';
import { IconHint } from './icons';
import { LivePip } from './pip/LivePip';
import type { PipPose } from './pip/pipRig';
import './AnswerPanel.css';

export interface PanelAction {
  label: string;
  onClick: () => void;
  variant?: 'ink' | 'white';
  /** A lesson key that presses it (src/screens/learn/lessonKeys.ts): hint is H, dismiss the first Escape. */
  shortcut?: 'hint' | 'dismiss';
}

export interface AnswerPanelProps {
  tone: 'right' | 'wrong' | 'shown';
  title: string;
  children: ReactNode;
  actions?: readonly PanelAction[];
  /** Pip in the corner (default true). */
  pip?: boolean;
  /** fixed: over the bottom of the screen (default). inline: in the flow (the gallery). */
  placement?: 'fixed' | 'inline';
  /** Move focus to the main action (the first ink one, else the first) when the panel opens (default true when there
   *  are actions). */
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
  // the main action takes focus: Try again after a miss, not Hint (Codex C10)
  const main = Math.max(
    0,
    actions.findIndex((a, k) => (a.variant ?? (k === 0 ? 'ink' : 'white')) === 'ink'),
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
      {pip ? (
        <LivePip
          pose={pose ?? (tone === 'right' ? 'cheering' : 'oops')}
          size={76}
          standing={false}
          className="ui-panel-pip"
          enter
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
        {/* Pip has its own column, so the words read as one clean block beside it */}
        <LivePip
          pose={text ? 'pointing' : 'idle'}
          size={34}
          standing={false}
          className="ui-hint-pip"
          target=".q-screen .board-cell:is(.is-sel, .m-answer, .m-key, .m-area, .m-picked)"
          cue={text}
        />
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
        <Button size="sm" variant="white" icon={<IconHint />} onClick={onNext} haptic>
          {next}
        </Button>
      ) : null}
    </div>
  );
}
