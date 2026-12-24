// The toast hook: `const toast = useToast(); toast('Code copied.')`. Needs a <ToastProvider> (Toast.tsx) above it.
import { createContext, use } from 'react';

/** Shows it, and returns a way to take it down early. */
export type ShowToast = (message: string) => () => void;
export const ToastContext = createContext<ShowToast | null>(null);

export function useToast(): ShowToast {
  const show = use(ToastContext);
  if (!show) throw new Error('useToast needs a <ToastProvider> above it');
  return show;
}
