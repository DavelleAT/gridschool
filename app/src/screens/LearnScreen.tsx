// #/learn is the path; #/learn/<skill id>[/<step>] is a lesson (Watch, Practice, Use it, Spot practice, Mastered);
// #/learn/checkpoint/<basics|intermediate|advanced|expert> is a level's check (audit E8, D9).
import { lazy, Suspense } from 'react';
import { useRoute } from '../shell/router';
import { LearnPath } from './learn/LearnPath';

const Lesson = lazy(() => import('./learn/Lesson'));
const Checkpoint = lazy(() => import('./learn/Checkpoint'));

export default function LearnScreen() {
  const { rest } = useRoute();
  const [id, step] = rest;
  return (
    <>
      {id === 'checkpoint' ? (
        <Suspense fallback={null}>
          <Checkpoint key={step} id={step} />
        </Suspense>
      ) : id ? (
        <Suspense fallback={null}>
          <Lesson key={id} id={id} step={step} />
        </Suspense>
      ) : (
        <LearnPath />
      )}
    </>
  );
}
