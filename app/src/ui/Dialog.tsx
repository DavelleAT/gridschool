// Dialog (D-screens sheet): a bottom sheet (centered on laptops), radius 28, with Pip perched on its top edge in a
// pose that fits. Buttons stacked full width; the safe choice is the sun button. Escape and tapping outside
// close it, focus stays inside, and goes back where it was when it closes.
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Button, type ButtonVariant } from './Button';
import { Pip } from './pip/Pip';
import type { PipPose } from './pip/pipRig';
import './Dialog.css';

export interface DialogAction {
  label: string;
  onClick: () => void;
  variant?: ButtonVariant;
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
  const modal = placement === 'modal';

  useEffect(() => {
    if (!open || !modal) return;
    const back = document.activeElement as HTMLElement | null;
    sheet.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    return () => {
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
        {actions.map((a, k) => (
          <Button key={a.label} variant={a.variant ?? (k === 0 ? 'sun' : 'white')} onClick={a.onClick}>
            {a.label}
          </Button>
        ))}
      </div>
    </div>
  );
  if (!modal) return box;
  return (
    <div
      className="ui-dialog-scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {box}
    </div>
  );
}
