// #/learn is the path; #/learn/<skill id>[/<step>] is a lesson (Watch, Practice, Use it, Spot practice, Mastered).
import { lazy, Suspense } from 'react';
import { useRoute } from '../shell/router';
import { ToastProvider } from '../ui/Toast';
import { SaveFailedToast } from './learn/SaveFailedToast';
import { LearnPath } from './learn/LearnPath';

const Lesson = lazy(() => import('./learn/Lesson'));

export default function LearnScreen() {
  const { rest } = useRoute();
  const [id, step] = rest;
  return (
    <ToastProvider>
      <SaveFailedToast />
      {id ? (
        <Suspense fallback={null}>
          <Lesson key={id} id={id} step={step} />
        </Suspense>
      ) : (
        <LearnPath />
      )}
    </ToastProvider>
  );
}
