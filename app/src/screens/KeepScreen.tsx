// #/keep: Keep sharp, mixed Spot practice from finished skills (the live app's keep page).
import { lazy, Suspense } from 'react';
import { ToastProvider } from '../ui/Toast';
import { SaveFailedToast } from './learn/SaveFailedToast';

const Keep = lazy(() => import('./learn/Keep'));

export default function KeepScreen() {
  return (
    <ToastProvider>
      <SaveFailedToast />
      <Suspense fallback={null}>
        <Keep />
      </Suspense>
    </ToastProvider>
  );
}
