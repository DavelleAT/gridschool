// Toast (D-screens sheet): an ink pill with a sun icon sticker, above the tab pill, for 2.6s, then it slides
// away. One at a time. Announced to screen readers (role=status).
// Use <ToastProvider> once near the root and `const toast = useToast(); toast('Code copied.')` (useToast.ts).
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { announce } from './announce';
import { IconCheck } from './icons';
import { ToastContext, type ShowToast } from './useToast';
import './Toast.css';

export const TOAST_MS = 2600;
const OUT_MS = 300;

export interface ToastProps {
  message: ReactNode;
  icon?: ReactNode;
  /** fixed: over the screen above the pill (default). inline: in the flow (the gallery). */
  placement?: 'fixed' | 'inline';
  leaving?: boolean;
}

export function Toast({ message, icon, placement = 'fixed', leaving }: ToastProps) {
  return (
    <div className={'ui-toast' + (placement === 'inline' ? ' ui-toast-inline' : '') + (leaving ? ' is-leaving' : '')}>
      <span className="ui-toast-icon" aria-hidden="true">
        {icon ?? <IconCheck />}
      </span>
      <span>{message}</span>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<{ id: number; message: string; icon?: ReactNode; leaving: boolean } | null>(
    null,
  );
  const timers = useRef<number[]>([]);
  const clear = () => {
    timers.current.forEach((t) => {
      window.clearTimeout(t);
    });
    timers.current = [];
  };
  const show = useCallback<ShowToast>((message, icon) => {
    clear();
    const id = Date.now();
    setCurrent({ id, message, icon, leaving: false });
    announce(message, { carry: true }); // heard through the app's live region, not the toast (audit D8); a toast outlives its page
    timers.current.push(
      window.setTimeout(() => {
        setCurrent((c) => (c && c.id === id ? { ...c, leaving: true } : c));
      }, TOAST_MS),
      window.setTimeout(() => {
        setCurrent((c) => (c && c.id === id ? null : c));
      }, TOAST_MS + OUT_MS),
    );
  }, []);
  useEffect(() => clear, []);
  return (
    <ToastContext value={show}>
      {children}
      {current ? (
        <Toast key={current.id} message={current.message} icon={current.icon} leaving={current.leaving} />
      ) : null}
    </ToastContext>
  );
}
