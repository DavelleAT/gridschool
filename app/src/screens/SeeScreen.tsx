// #/see: "What do you see?", on Today in turns with the mix. Close goes back to Today.
import { Suspense } from 'react';
import { lazyScreen } from '../shell/lazyScreen';

const See = lazyScreen(() => import('./see/See'));

export default function SeeScreen() {
  return (
    <Suspense fallback={null}>
      <See />
    </Suspense>
  );
}
