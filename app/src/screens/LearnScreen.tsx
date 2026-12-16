// #/learn is the path; #/learn/<skill id>[/<step>] is a lesson (Watch, Practice, Use it, Spot practice, Mastered);
// #/learn/checkpoint/<basics|intermediate|advanced|expert> is a level's check (audit E8, D9); with /start, the check
// taken from Welcome's "Start where?" to skip ahead (C3).
import { Suspense } from 'react';
import { lazyScreen } from '../shell/lazyScreen';
import { useRoute } from '../shell/router';
import { LearnPath } from './learn/LearnPath';

const Lesson = lazyScreen(() => import('./learn/Lesson'));
const Checkpoint = lazyScreen(() => import('./learn/Checkpoint'));

export default function LearnScreen() {
  const { rest } = useRoute();
  const [id, step, mode] = rest;
  return (
    <>
      {id === 'checkpoint' ? (
        <Suspense fallback={null}>
          <Checkpoint key={step} id={step} start={mode === 'start'} />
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
