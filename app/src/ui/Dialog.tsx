// Dialog (D-screens sheet): a bottom sheet (centered on laptops), radius 28, with Pip perched on its top edge in a
// pose that fits. Buttons stacked full width; the safe choice is the sun button. Escape and tapping outside
// close it, focus stays inside, and goes back where it was when it closes.
// A modal one is mounted straight on <body>, over the whole shell (the tab pill and rail too), and everything else on
// the page is inert while it's open: no tap or key can reach what's under the dim (B1).
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button, type ButtonVariant } from './Button';
import { Pip } from './pip/Pip';
import type { PipPose } from './pip/pipRig';
import './Dialog.css';

export interface DialogAction {
  label: string;
  onClick: () => void;
  variant?: ButtonVariant;
  /** It loses something for good: no answer is taken until the sheet has been up a moment (GUARD_MS). */
  destructive?: boolean;
}

/**
 * The sheet can open with its destructive answer right under the finger that opened it, so the second half of a double
 * tap would confirm it unread (Codex R7b #1). Longer than a double tap and the sheet's rise, shorter than reading it.
 */
export const GUARD_MS = 600;

/** Ignores every press until GUARD_MS of quiet: a press that comes too soon starts the wait again. It keeps focus. */
function GuardedButton({ label, onClick, variant = 'white' }: Omit<DialogAction, 'destructive'>) {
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
  children?: ReactNode;
  actions: readonly DialogAction[];
  onClose: () => void;
  pose?: PipPose;
  /** inline: just the sheet, in the flow, not modal (the gallery). */
  placement?: 'modal' | 'inline';
}

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])';

export function Dialog({
  open,
  title,
  children,
  actions,
  onClose,
  pose = 'thinking',
  placement = 'modal',
}: DialogProps) {
  const id = useId();
  const sheet = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const modal = placement === 'modal';

  useEffect(() => {
    if (!open || !modal) return;
    const back = document.activeElement as HTMLElement | null;
    // the rest of the page: inert until it closes (what was inert already stays so)
    const made = [...document.body.children].filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el !== scrim.current && !el.hasAttribute('inert'),
    );
    for (const el of made) el.setAttribute('inert', '');
    sheet.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    return () => {
      for (const el of made) el.removeAttribute('inert');
      back?.focus();
    };
  }, [open, modal]);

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
      onKeyDown={onKeyDown}
    >
      <Pip pose={pose} size={56} className="ui-dialog-pip" />
      <h2 className="ui-dialog-title" id={id}>
        {title}
      </h2>
      {children ? <div className="ui-dialog-body">{children}</div> : null}
      <div className="ui-dialog-actions">
        {actions.map((a, k) => {
          const variant = a.variant ?? (k === 0 ? 'sun' : 'white');
          return a.destructive ? (
            <GuardedButton key={a.label} label={a.label} variant={variant} onClick={a.onClick} />
          ) : (
            <Button key={a.label} variant={variant} onClick={a.onClick}>
              {a.label}
            </Button>
          );
        })}
      </div>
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
