// A lesson: #/learn/<skill id>[/watch|practice|useit|spot|mastered]. With no step named it opens where you left it
// (a mastered skill on Mastered), as the live app's openLesson does. Each step is its own lazily loaded piece.
import { Suspense, useEffect, useState } from 'react';
import { lazyScreen } from '../../shell/lazyScreen';
import { navigate } from '../../shell/router';
import { RESTORE_MESSAGES, useSave, useSaveActions, useSaveStatus } from '../../save';
import { Banner } from '../../ui/Card';
import { Button } from '../../ui/Button';
import { hasApply, hasSpot, type Stage, type Technique } from '../../engine';
import { useLessonKeys } from './lessonKeys';
import { idOf, isStageRoute, lessonHref, openLesson, openingStage, STAGE_OF, techOf } from './model';
import '../../ui/Card.css';
import './lesson.css';

const Watch = lazyScreen(() => import('./Watch'));
const Practice = lazyScreen(() => import('./Practice'));
const UseIt = lazyScreen(() => import('./UseIt'));
const Mastered = lazyScreen(() => import('./Mastered'));
const Spot = lazyScreen(() => import('./Spot'));

export interface StageProps {
  t: Technique;
  /** Go to another step of this lesson. */
  go: (stage: Stage) => void;
  /** Editing is off: this tab doesn't save right now. */
  readOnly: boolean;
}

export default function Lesson({ id, step }: { id: string; step?: string | undefined }) {
  const t = techOf(id);
  if (t === -1) return <Gone />;
  return <LessonOf t={t} step={step} />;
}

function Gone() {
  useEffect(() => {
    navigate('learn');
  }, []);
  return null;
}

/** The step a route asks for, made valid the way enterStage makes it valid. */
function validStage(t: Technique, want: Stage, mastered: boolean): Stage {
  if (want === 'done' && !mastered) return 'drill';
  if (want === 'apply' && !hasApply(t)) return 'drill';
  if (want === 'spot' && !hasSpot(t)) return 'learn';
  return want;
}

function LessonOf({ t, step }: { t: Technique; step?: string | undefined }) {
  const save = useSave((s) => s);
  const status = useSaveStatus();
  const { update } = useSaveActions();
  // no step in the route: where you left it, read once (the steps you move to name themselves)
  const [opening] = useState(() => openingStage(save, t));
  const want = isStageRoute(step) ? STAGE_OF[step] : opening;
  const mastered = !!save.learn.lessons[idOf(t)]?.mastered;
  const stage = validStage(t, want, mastered);
  const writer = status.writer;
  useLessonKeys('learn');

  // entering a step is recorded as the live app records it (last opened, seen, the stage)
  useEffect(() => {
    if (writer !== 'active') return;
    update(openLesson(t, stage));
  }, [t, stage, writer, update]);

  const go = (next: Stage) => {
    window.location.hash = lessonHref(t, next);
  };
  const readOnly = !status.canSave;
  const props: StageProps = { t, go, readOnly };
  return (
    <>
      {writer === 'elsewhere' ? (
        <div className="lesson-cover">
          <Banner>{RESTORE_MESSAGES.otherTab}</Banner>
          <Button size="sm" variant="white" onClick={status.takeOver}>
            Use this tab
          </Button>
        </div>
      ) : null}
      <Suspense fallback={null}>
        {stage === 'learn' ? <Watch key={`w${t}`} {...props} /> : null}
        {stage === 'drill' ? <Practice key={`p${t}`} {...props} /> : null}
        {stage === 'apply' ? <UseIt key={`u${t}`} {...props} /> : null}
        {stage === 'spot' ? <Spot key={`s${t}`} {...props} /> : null}
        {stage === 'done' ? <Mastered key={`m${t}`} {...props} /> : null}
      </Suspense>
    </>
  );
}
