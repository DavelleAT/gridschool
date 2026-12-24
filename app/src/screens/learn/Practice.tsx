// Practice: the warm-up (the skill's guided examples, steps 1 and on, until it's been done once), then a round of
// questions from the engine. Every question, hint and answer is the engine's; this keeps them, saves them as the
// live app saves them (warm:<id>, drill:<id>:drill), and records what the live app records: the first answer to each
// round question (attempts), a practice day, the round finished (drilled), a clean round (passed), mastery.
import { useEffect, useState } from 'react';
import {
  roundGoal,
  roundHintRule,
  applyMet,
  drillKey,
  firstTime,
  hasApply,
  lessonSteps as warmSteps,
  nextPractice,
  questionAnswer,
  questionHint,
  resumePractice,
  resumeWarmStep,
  savePractice,
  saveWarmStep,
  shownTask,
  startPractice,
  submitQuestion,
  viewPracticeHistory,
  warmDone,
  type PracticeState,
  type Question,
  type SavedPracticeRound,
  type SavedWarmStep,
  type Technique,
} from '../../engine';
import { getSaveStore, markPractice, useSave, useSaveActions, type LessonProgress, type Recipe } from '../../save';
import { Button, LinkButton } from '../../ui/Button';
import { feedback } from '../../ui/feedback';
import type { StageProps } from './Lesson';
import { LessonHeader } from './LessonHeader';
import { changeLesson, idOf, lessonHref, lessonOf, logAttempt, nextLesson, setHow, setSession } from './model';
import { QuestionView } from './QuestionView';
import { RoundEnd } from './RoundEnd';
import { roundEnd } from './roundEndModel';

export default function Practice(props: StageProps) {
  const { t } = props;
  const L = useSave((s) => lessonOf(s, t));
  const hasRound = useSave((s) => !!s.learn.sessions[drillKey(t)]);
  const warming = !warmDone(L, hasRound);
  return (
    <div className="lesson-page lesson-q">
      <LessonHeader t={t} stage="drill" />
      {warming ? <WarmUp {...props} /> : <Round {...props} />}
    </div>
  );
}

// ---------------------------------------------------------------- the warm-up

const warmKey = (t: Technique) => 'warm:' + idOf(t);
type WarmSave = { steps?: Record<number, SavedWarmStep> };

function WarmUp(props: StageProps) {
  const { t } = props;
  const step = useSave((s) => lessonOf(s, t).step);
  const total = warmSteps(t).length - 1;
  const st = Math.max(1, Math.min(total, step));
  return <WarmStep key={st} {...props} step={st} total={total} />;
}

const finishWarm =
  (t: Technique): Recipe =>
  (s) =>
    setSession(warmKey(t), undefined)(changeLesson(t, (L) => (L.warm ? L : { ...L, warm: true }))(s));

function WarmStep({ t, readOnly, step, total }: StageProps & { step: number; total: number }) {
  const { update } = useSaveActions();
  const [task, setTask] = useState(() => {
    const saved = getSaveStore().get().learn.sessions[warmKey(t)] as WarmSave | undefined;
    return resumeWarmStep(t, step, saved?.steps?.[step]);
  });
  if (!task) return null;

  const put = (q: Question, more?: Recipe) => {
    setTask(q);
    if (readOnly) return;
    update((s) => {
      const old = (s.learn.sessions[warmKey(t)] as WarmSave | undefined)?.steps ?? {};
      const s1 = setSession(warmKey(t), { steps: { ...old, [step]: saveWarmStep(q, step) } })(s);
      return more ? more(s1) : s1;
    });
  };
  const goStep = (to: number) => {
    update(changeLesson(t, (L) => ({ ...L, step: Math.max(1, Math.min(total, to)) })));
  };
  const last = step >= total;
  const skip =
    !(last && task.state !== 'open') && !readOnly ? (
      <button type="button" className="q-skip-btn" onClick={() => update(finishWarm(t))}>
        Skip warm-up
      </button>
    ) : null;

  return (
    <QuestionView
      task={task}
      where={`Warm-up, ${step} of ${total}`}
      readOnly={readOnly}
      top={skip}
      onChange={(q) => {
        put(q);
      }}
      onCheck={(q) => {
        const r = submitQuestion(q);
        if (r.question.issue) {
          put(r.question);
          return;
        }
        const ok = r.question.state === 'right';
        feedback(ok ? 'right' : 'wrong');
        put(r.question, markPractice('lesson', ok));
      }}
      onHint={() => {
        put(questionHint(task));
      }}
      onReveal={() => {
        put(questionAnswer(task), task.state === 'open' ? markPractice('lesson', false) : undefined);
      }}
      done={[
        last
          ? { label: 'Start the round', variant: 'main', onClick: () => update(finishWarm(t)) }
          : {
              label: 'Next',
              variant: 'main',
              onClick: () => {
                goStep(step + 1);
              },
            },
      ]}
      back={{
        label: 'Previous step',
        disabled: step <= 1,
        onClick: () => {
          goStep(step - 1);
        },
      }}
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
    // a round opens on its question (or its results), not on an answer it was looking back at (C40); Back still
    // looks back
    return back
      ? { ps: { ...back, round: { ...back.round, view: null } }, fresh: false }
      : { ps: startPractice(t, Date.now(), L0, s.learn.how.drill), fresh: true };
  });
  const [ps, setPs] = useState<PracticeState>(init.ps);

  const store =
    (next: PracticeState, more?: Recipe): Recipe =>
    (s) => {
      let s1 = setSession(drillKey(t), savePractice(next.round))(s);
      // the round that first passes the skill: its score, for Mastered (fix T17)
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
  const task = shownTask(round);
  const viewing = round.view !== null;
  const withTask = (q: Question): PracticeState => ({ ...ps, round: { ...round, task: q as typeof round.task } });
  const again = () => {
    const s = getSaveStore().get();
    put(startPractice(t, Date.now(), lessonOf(s, t), s.learn.how.drill));
  };

  if (!task) {
    const nextT = nextLesson(t);
    // the round end shows Today's Up next card for Use it (a clean round with Use it puzzles left)
    const end = roundEnd(round, L);
    const upNext = end.state === 'clean' && end.applyLeft > 0;
    const another = (variant: 'main' | 'quiet') => (
      <Button variant={variant} onClick={again}>
        Another round
      </Button>
    );
    return (
      <RoundEnd
        round={round}
        lesson={L}
        onView={(i) => {
          put({ ...ps, round: { ...round, view: i } });
        }}
        onUseIt={() => {
          go('apply');
        }}
        actions={
          // a round that didn't count (on a skill not yet passed) has one way on: another round (round-end design)
          !round.clean && !L.passed && !L.mastered ? (
            another('main')
          ) : hasApply(t) && !applyMet(t, L) ? (
            // a clean round shows the Up next card instead, its button the way to Use it (RoundEnd's onUseIt)
            upNext ? (
              another('quiet')
            ) : (
              <>
                <Button
                  onClick={() => {
                    go('apply');
                  }}
                >
                  Next: Use it
                </Button>
                {another('quiet')}
              </>
            )
          ) : L.mastered ? (
            <>
              {L.cheer ? (
                <Button
                  onClick={() => {
                    go('done');
                  }}
                >
                  Next
                </Button>
              ) : (
                <LinkButton href={lessonHref(nextT)}>Next skill</LinkButton>
              )}
              {another('quiet')}
            </>
          ) : (
            another('main')
          )
        }
      />
    );
  }

  const n = round.plan.length;
  const qi = (task as { qi?: number }).qi ?? round.i;
  // question 1 says the round's goal, before anything is answered (audit E6, Codex R3 #3)
  const rule = qi === 0 && !task.retry && !viewing && !L.mastered && !L.passed;
  const where =
    `Practice, ${qi + 1} of ${n}` +
    (task.retry ? ' · Another question' : '') +
    (viewing ? ' · Looking back' : '') +
    (rule ? ` · ${roundGoal(n)}` : '');
  const missed = task.state !== 'right' || task.tries > 0;
  const lastQ = round.i + 1 >= n;
  const next = (retry: boolean) => {
    const after = nextPractice(ps, retry);
    if (!after.round.task) feedback(after.round.clean ? 'solved' : 'place');
    put(after);
  };

  return (
    <QuestionView
      key={`${round.i}:${round.retries}:${String(round.view)}`}
      task={task}
      where={where}
      {...(rule ? { rest: roundHintRule } : {})}
      viewing={viewing}
      readOnly={readOnly}
      onChange={(q) => {
        put(withTask(q));
      }}
      onCheck={(q) => {
        const r = submitQuestion(q);
        if (r.question.issue) {
          put(withTask(r.question));
          return;
        }
        const ok = r.question.state === 'right';
        feedback(ok ? 'right' : 'wrong');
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
      done={
        viewing
          ? [
              {
                label:
                  round.view !== null && round.view < round.hist.length - 1 ? 'Next' : round.task ? 'Next' : 'Results',
                variant: 'main',
                onClick: () => {
                  put({ ...ps, round: viewPracticeHistory(round, 'forward') });
                },
              },
            ]
          : [
              ...(missed && !task.retry
                ? [
                    {
                      // C34: says what it does (a new question of the same kind)
                      label: 'One more like this',
                      variant: 'quiet' as const,
                      onClick: () => {
                        next(true);
                      },
                    },
                  ]
                : []),
              {
                label: lastQ ? 'See results' : 'Next',
                variant: 'main',
                onClick: () => {
                  next(false);
                },
              },
            ]
      }
      back={{
        label: 'Previous question',
        disabled: viewing ? round.view === 0 : !round.hist.length,
        onClick: () => {
          put({ ...ps, round: viewPracticeHistory(round, 'back') });
        },
      }}
    />
  );
}
