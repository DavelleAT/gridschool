// #/keep: Keep sharp, mixed Spot practice from finished skills (the live app's keep page).
import { lazyScreen } from '../shell/lazyScreen';
import { Suspense } from 'react';

const Keep = lazyScreen(() => import('./learn/Keep'));

export default function KeepScreen() {
  return (
    <Suspense fallback={null}>
      <Keep />
    </Suspense>
  );
}
