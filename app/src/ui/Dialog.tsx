// A sheet that asks something: up from the bottom on a phone, in the middle from 700px. Buttons stacked full width; the
// safe answer is the pink one and comes first, the risky one is outlined. Escape and tapping outside close it, focus
// stays inside, and goes back where it was when it closes.
// A modal one is mounted straight on <body>, over the whole shell (the tab bar too), and everything else on the page is
// inert while it's open: no tap or key can reach what's under the dim (B1).
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button, type ButtonVariant } from './Button';
import './Dialog.css';

export interface DialogAction {
  label: string;
  onClick: () => void;
  variant?: ButtonVariant;
  /** It loses something for good: no answer is taken until the sheet has been up a moment (GUARD_MS). */
  destructive?: boolean;
  disabled?: boolean;
}

/**
 * The sheet can open with its destructive answer right under the finger that opened it, so the second half of a double
 * tap would confirm it unread (Codex R7b #1). Longer than a double tap and the sheet's rise, shorter than reading it.
 */
export const GUARD_MS = 600;

/** Ignores every press until GUARD_MS of quiet: a press that comes too soon starts the wait again. It keeps focus. */
function GuardedButton({ label, onClick, variant = 'line' }: Omit<DialogAction, 'destructive'>) {
  const [ready, setReady] = useState(false);
  const [early, setEarly] = useState(0);
  useEffect(() => {
    if (ready) return;
    const t = window.setTimeout(() => {
      setReady(true);
    }, GUARD_MS);
    return () => {
      window.clearTimeout(t);
    };
  }, [ready, early]);
  return (
    <Button
      variant={variant}
      className="ui-dialog-guarded"
      aria-disabled={ready ? undefined : true}
      onClick={() => {
        if (ready) onClick();
        else setEarly((n) => n + 1);
      }}
    >
      {label}
    </Button>
  );
}

export interface DialogProps {
  open: boolean;
  title: string;
  /** Over the title, to the sheet's edges (a skill's pattern on Learn). */
  art?: ReactNode;
  children?: ReactNode;
  /** Stacked under the words, the main one first. None where the rows inside are the answers: Close is then only there
   *  for a keyboard and a screen reader (a tap outside closes it). */
  actions?: readonly DialogAction[];
  onClose: () => void;
  /** inline: just the sheet, in the flow, not modal (the gallery). */
  placement?: 'modal' | 'inline';
}

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])';

export function Dialog({ open, title, art, children, actions, onClose, placement = 'modal' }: DialogProps) {
  const id = useId();
  const sheet = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const modal = placement === 'modal';
  const answers = !!actions;

  useEffect(() => {
    if (!open || !modal) return;
    const back = document.activeElement as HTMLElement | null;
    // the rest of the page: inert until it closes (what was inert already stays so)
    const made = [...document.body.children].filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el !== scrim.current && !el.hasAttribute('inert'),
    );
    for (const el of made) el.setAttribute('inert', '');
    // where there's a list to read or a box to fill, or it opened by itself, the sheet: its title is read out, no
    // keyboard comes up, and no answer looks picked
    const el = sheet.current;
    const asked = (navigator as Partial<Navigator>).userActivation?.hasBeenActive ?? true;
    (answers && asked && !el?.querySelector('textarea') ? el?.querySelector<HTMLElement>(FOCUSABLE) : el)?.focus();
    return () => {
      for (const el of made) el.removeAttribute('inert');
      back?.focus();
    };
  }, [open, modal, answers]);

  if (!open) return null;

  const onKeyDown = (e: KeyboardEvent) => {
    if (!modal) return;
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab' || !sheet.current) return;
    const f = [...sheet.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (!f.length) return;
    // Move focus ourselves on every Tab, wrapping: Safari's default Tab skips buttons and would leave the sheet.
    e.preventDefault();
    const i = f.indexOf(document.activeElement as HTMLElement);
    const n = f.length;
    f[e.shiftKey ? (i <= 0 ? n - 1 : i - 1) : (i + 1) % n]?.focus();
  };

  const box = (
    <div
      ref={sheet}
      className={'ui-dialog' + (modal ? '' : ' ui-dialog-inline')}
      role={modal ? 'dialog' : 'group'}
      aria-modal={modal ? true : undefined}
      aria-labelledby={id}
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      {art ? <div className="ui-dialog-art">{art}</div> : null}
      <h2 className="ui-dialog-title" id={id}>
        {title}
      </h2>
      {children ? <div className="ui-dialog-body">{children}</div> : null}
      {actions ? (
        <div className="ui-dialog-actions">
          {actions.map((a, k) => {
            const variant = a.variant ?? (k === 0 ? 'main' : a.destructive ? 'line' : 'quiet');
            return a.destructive ? (
              <GuardedButton key={a.label} label={a.label} variant={variant} onClick={a.onClick} />
            ) : (
              <Button key={a.label} variant={variant} onClick={a.onClick} disabled={a.disabled ?? false}>
                {a.label}
              </Button>
            );
          })}
        </div>
      ) : (
        <button type="button" className="ui-dialog-close" onClick={onClose}>
          Close
        </button>
      )}
    </div>
  );
  if (!modal) return box;
  return createPortal(
    <div
      ref={scrim}
      className="ui-dialog-scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {box}
    </div>,
    document.body,
  );
}
