// A lesson: #/learn/<skill id>[/watch|practice|useit|spot|mastered]. With no step named it opens where you left it
// (a mastered skill on Mastered), as the live app's openLesson does. Each step is its own lazily loaded piece.
import { Suspense, useEffect, useState } from 'react';
import { SpotVisit } from './spotVisit';
import { lazyScreen } from '../../shell/lazyScreen';
import { navigate } from '../../shell/router';
import { RESTORE_MESSAGES, useSave, useSaveActions, useSaveStatus } from '../../save';
import { Banner } from '../../ui/Card';
import { Button } from '../../ui/Button';
import { hasApply, hasSpot, hasSteps, type Stage, type Technique } from '../../engine';
import { useLessonKeys } from './lessonKeys';
import { idOf, isStageRoute, lessonHref, openLesson, openingStage, spotEnded, STAGE_OF, techOf } from './model';
import '../../ui/Card.css';
import './lesson.css';

const LessonPlayer = lazyScreen(() => import('./LessonPlayer'));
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

/** Entering a step is recorded as the live app records it (last opened, seen, the stage), once the step is on screen: it
 *  waits with the step while its code arrives. Recorded sooner, Mastered's cheer was spent before Mastered opened. */
function Entered({ t, stage }: { t: Technique; stage: Stage }) {
  const { writer } = useSaveStatus();
  const { update } = useSaveActions();
  useEffect(() => {
    if (writer !== 'active') return;
    update(openLesson(t, stage));
  }, [t, stage, writer, update]);
  return null;
}

function LessonOf({ t, step }: { t: Technique; step?: string | undefined }) {
  const save = useSave((s) => s);
  const status = useSaveStatus();
  // no step in the route: where you left it, read once (the steps you move to name themselves)
  const [opening] = useState(() => openingStage(save, t));
  const want = isStageRoute(step) ? STAGE_OF[step] : opening;
  const mastered = !!save.learn.lessons[idOf(t)]?.mastered;
  const stage = validStage(t, want, mastered);
  const writer = status.writer;
  useLessonKeys('learn');

  const go = (next: Stage) => {
    window.location.hash = lessonHref(t, next);
  };
  const readOnly = !status.canSave;
  const props: StageProps = { t, go, readOnly };
  // A step reads its board, round or stream from the save once, when it opens. When this tab starts saving again
  // ("Use this tab"), the store has just read the newest save, so the step opens again from it: an old board, round or
  // Spot stream from before another tab played on is never written back (review 4, A2), as Keep sharp does. Only when
  // saving moves between tabs: the first start ('starting' to 'active') doesn't open the step a second time.
  const [moves, setMoves] = useState({ writer, n: 0, away: false });
  if (moves.writer !== writer) {
    const away = moves.away || writer === 'elsewhere';
    const moved = writer === 'elsewhere' || (writer === 'active' && moves.away);
    setMoves({ writer, n: moves.n + (moved ? 1 : 0), away });
  }
  const mount = (k: string) => k + String(t) + '.' + String(moves.n);
  // this visit's Spot tab (C16): once it shows, it stays until the lesson closes or opens another skill. Kept in this
  // component's state, set from render as React allows for its own state, so a render that never commits records
  // nothing (Codex R5 #6)
  const spotOpen = hasSpot(t) && !spotEnded(save, t);
  const [spotVisit, setSpotVisit] = useState({ t, shown: spotOpen });
  if (spotVisit.t !== t || (spotOpen && !spotVisit.shown)) setSpotVisit({ t, shown: spotOpen });
  const spotKept = spotVisit.t === t && spotVisit.shown ? t : null;
  // a lesson written as steps plays in the new player, and says itself when it's open in another tab
  const steps = stage === 'learn' && hasSteps(t);
  return (
    <SpotVisit.Provider value={spotKept}>
      {writer === 'elsewhere' && !steps ? (
        <div className="lesson-cover">
          <Banner>{RESTORE_MESSAGES.otherTab}</Banner>
          <Button size="sm" variant="quiet" onClick={status.takeOver}>
            Use this tab
          </Button>
        </div>
      ) : null}
      <Suspense fallback={null}>
        {steps ? <LessonPlayer key={mount('l')} {...props} /> : null}
        {stage === 'learn' && !steps ? <Watch key={mount('w')} {...props} /> : null}
        {stage === 'drill' ? <Practice key={mount('p')} {...props} /> : null}
        {stage === 'apply' ? <UseIt key={mount('u')} {...props} /> : null}
        {stage === 'spot' ? <Spot key={mount('s')} {...props} /> : null}
        {stage === 'done' ? <Mastered key={mount('m')} {...props} /> : null}
        <Entered key={`${String(t)}.${stage}`} t={t} stage={stage} />
      </Suspense>
    </SpotVisit.Provider>
  );
}
