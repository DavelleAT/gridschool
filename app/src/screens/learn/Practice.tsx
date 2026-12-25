// Practice: the warm-up (the skill's guided examples, steps 1 and on, until it's been done once), then a round of
// questions from the engine. Every question, hint and answer is the engine's; this keeps them, saves them as the
// live app saves them (warm:<id>, drill:<id>:drill), and records what the live app records: the first answer to each
// round question (attempts), a practice day, the round finished (drilled), a clean round (passed), mastery.
import { useEffect, useState } from 'react';
import {
  drillKey,
  firstTime,
  lessonSteps as warmSteps,
  nextPractice,
  questionAnswer,
  questionHint,
  resumePractice,
  resumeWarmStep,
  savePractice,
  saveWarmStep,
  startPractice,
  submitQuestion,
  warmDone,
  type PracticeState,
  type Question,
  type SavedPracticeRound,
  type SavedWarmStep,
  type Technique,
} from '../../engine';
import { getSaveStore, markPractice, useSave, useSaveActions, type LessonProgress, type Recipe } from '../../save';
import { feedback } from '../../ui/feedback';
import { requestTitleFocus } from '../../shell/focus';
import { AskStage } from './AskStage';
import { lessonRoom } from './askRoom';
import { isOver } from './askView';
import type { StageProps } from './Lesson';
import {
  answeredNumber,
  changeLesson,
  idOf,
  lessonHref,
  lessonOf,
  logAttempt,
  nameOf,
  nextLesson,
  setHow,
  setSession,
} from './model';
import { RoundEnd } from './RoundEnd';
import { useAsked } from './useAsked';
import { roundCount, roundEnd, roundSteps } from './roundEndModel';

export default function Practice(props: StageProps) {
  const { t } = props;
  const L = useSave((s) => lessonOf(s, t));
  const hasRound = useSave((s) => !!s.learn.sessions[drillKey(t)]);
  const warming = !warmDone(L, hasRound);
  return warming ? <WarmUp {...props} /> : <Round {...props} />;
}

// ---------------------------------------------------------------- the warm-up

const warmKey = (t: Technique) => 'warm:' + idOf(t);
type WarmSave = { steps?: Record<number, SavedWarmStep> };

const finishWarm =
  (t: Technique): Recipe =>
  (s) =>
    setSession(warmKey(t), undefined)(changeLesson(t, (L) => (L.warm ? L : { ...L, warm: true }))(s));

function WarmUp({ t, readOnly }: StageProps) {
  const { update } = useSaveActions();
  const total = warmSteps(t).length - 1;
  const step = Math.max(
    1,
    Math.min(
      total,
      useSave((s) => lessonOf(s, t).step),
    ),
  );
  const open = () => {
    const saved = getSaveStore().get().learn.sessions[warmKey(t)] as WarmSave | undefined;
    return { step, task: resumeWarmStep(t, step, saved?.steps?.[step]) };
  };
  const [at, setAt] = useState(open);
  if (at.step !== step) setAt(open());
  const id = `warm:${String(step)}`;
  const task = useAsked(at.step === step ? at.task : null, id);
  if (!task) return null;

  const put = (q: Question, more?: Recipe) => {
    setAt({ step, task: q });
    if (readOnly) return;
    update((s) => {
      const old = (s.learn.sessions[warmKey(t)] as WarmSave | undefined)?.steps ?? {};
      const s1 = setSession(warmKey(t), { steps: { ...old, [step]: saveWarmStep(q, step) } })(s);
      return more ? more(s1) : s1;
    });
  };
  const toRound = () => {
    requestTitleFocus();
    update(finishWarm(t));
  };
  const last = step >= total;

  return (
    <AskStage
      task={task}
      id={id}
      name={`${nameOf(t)}: warm-up`}
      steps={Array.from({ length: total }, (_, k) =>
        k + 1 < step || (k + 1 === step && isOver(task)) ? 'done' : k + 1 === step ? 'now' : 'later',
      )}
      count={`Warm-up, ${String(step)} of ${String(total)}`}
      room={lessonRoom(t)}
      readOnly={readOnly}
      skip={readOnly ? null : { label: 'Skip', say: 'Skip the warm-up', onClick: toRound }}
      onChange={(q) => {
        put(q);
      }}
      onCheck={(q) => {
        const { question } = submitQuestion(q);
        const ok = question.state === 'right';
        feedback(ok ? 'right' : 'wrong', { n: answeredNumber(q) });
        put(question, markPractice('lesson', ok));
      }}
      onHint={() => {
        put(questionHint(task));
      }}
      onReveal={() => {
        put(questionAnswer(task), task.state === 'open' ? markPractice('lesson', false) : undefined);
      }}
      next={
        last
          ? { label: 'Start the round', short: 'Start', onClick: toRound }
          : {
              label: 'Next',
              short: 'Next',
              onClick: () => {
                update(changeLesson(t, (L) => ({ ...L, step: step + 1 })));
              },
            }
      }
    />
  );
}

// ---------------------------------------------------------------- a round

/** The lesson fields a round changes (the boards seen, finished, clean, mastered), onto the saved lesson. */
function roundLesson(L: LessonProgress, E: PracticeState['lesson']): LessonProgress {
  let next = L;
  const recent = E.recent ?? L.recent;
  if (recent.join() !== L.recent.join()) next = { ...next, recent: [...recent] };
  if (E.drilled && !L.drilled) next = { ...next, drilled: true };
  if (E.passed && !L.passed) next = { ...next, passed: true };
  if (E.mastered && !L.mastered) next = { ...next, mastered: true, cheer: true };
  return next;
}

function Round({ t, go, readOnly }: StageProps) {
  const { update } = useSaveActions();
  const L = useSave((s) => lessonOf(s, t));
  const [init] = useState(() => {
    const s = getSaveStore().get();
    const L0 = lessonOf(s, t);
    const saved = s.learn.sessions[drillKey(t)] as SavedPracticeRound | undefined;
    const back = resumePractice(t, saved, L0, s.learn.how.drill);
    return back ? { ps: back, fresh: false } : { ps: startPractice(t, Date.now(), L0, s.learn.how.drill), fresh: true };
  });
  const [ps, setPs] = useState<PracticeState>(init.ps);

  const store =
    (next: PracticeState, more?: Recipe): Recipe =>
    (s) => {
      let s1 = setSession(drillKey(t), savePractice(next.round))(s);
      // the round that first passes the skill: its score (fix T17; kept in the save, though Mastered no longer shows it)
      if (next.lesson.passed && !lessonOf(s, t).passed && !lessonOf(s, t).mastered)
        s1 = setSession('pass:' + idOf(t), { best: firstTime(next.round), of: next.round.plan.length })(s1);
      s1 = changeLesson(t, (x) => roundLesson(x, next.lesson))(s1);
      s1 = setHow('drill', next.how)(s1);
      return more ? more(s1) : s1;
    };
  const put = (next: PracticeState, more?: Recipe) => {
    setPs(next);
    if (!readOnly) update(store(next, more));
  };

  // a round just dealt is saved straight away (its boards go into recent, as the live app does)
  useEffect(() => {
    if (init.fresh && !readOnly) update(store(init.ps));
    // once, for the round dealt on opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { round } = ps;
  const id = `${String(round.seed)}:${String(round.i)}:${String(round.retries)}`;
  const task = useAsked(round.task, id);
  const withTask = (q: Question): PracticeState => ({ ...ps, round: { ...round, task: q as typeof round.task } });
  const deal = () => {
    const s = getSaveStore().get();
    requestTitleFocus();
    put(startPractice(t, Date.now(), lessonOf(s, t), s.learn.how.drill));
  };

  if (!task) {
    const end = roundEnd(round, L);
    const again = { label: 'Practice again', onClick: deal };
    const useIt = {
      label: 'Use it',
      onClick: () => {
        go('apply');
      },
    };
    const watch = {
      label: 'Watch again',
      onClick: () => {
        go('learn');
      },
    };
    const onward = L.cheer
      ? {
          label: 'Next',
          onClick: () => {
            go('done');
          },
        }
      : { label: 'Next skill', href: lessonHref(nextLesson(t)) };
    const [main, other] =
      // a round that didn't count, on a skill not passed yet, has one way on: another round
      end.state === 'again'
        ? [again, watch]
        : L.mastered
          ? [onward, again]
          : end.applyLeft > 0
            ? [useIt, again]
            : [again, watch];
    return <RoundEnd end={end} skill={t} main={main} other={other} />;
  }

  const n = round.plan.length;
  const missed = task.state !== 'right' || task.tries > 0;
  const lastQ = round.i + 1 >= n;
  const next = (retry: boolean) => {
    const after = nextPractice(withTask(task), retry);
    if (!after.round.task) {
      feedback(after.round.clean ? 'solved' : 'place');
      requestTitleFocus();
    }
    put(after);
  };

  return (
    <AskStage
      task={task}
      id={id}
      name={`${nameOf(t)}: Practice`}
      steps={roundSteps(round)}
      count={roundCount(round)}
      room={lessonRoom(t)}
      readOnly={readOnly}
      onChange={(q) => {
        put(withTask(q));
      }}
      onCheck={(q) => {
        const r = submitQuestion(q);
        const ok = r.question.state === 'right';
        feedback(ok ? 'right' : 'wrong', { n: answeredNumber(q) });
        put(withTask(r.question), (s) => {
          const s1 = r.attempt === undefined ? s : logAttempt(t, r.attempt)(s);
          return markPractice('lesson', ok)(s1);
        });
      }}
      onHint={() => {
        put(withTask(questionHint(task)));
      }}
      onReveal={() => {
        put(withTask(questionAnswer(task)), task.state === 'open' ? markPractice('lesson', false) : undefined);
      }}
      onAnother={
        missed && !task.retry
          ? () => {
              next(true);
            }
          : null
      }
      next={{
        label: lastQ ? 'See results' : 'Next question',
        short: lastQ ? 'See results' : 'Next',
        onClick: () => {
          next(false);
        },
      }}
    />
  );
}
