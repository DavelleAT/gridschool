// A level's check (owner, 12/9, audit E8; D9 names it "Basics check"): #/learn/checkpoint/<basics|intermediate|advanced|expert>. A short mixed
// round from questions the level's lessons already ask, in Practice's frame (header, QuestionView, the round end).
// Optional and blocks nothing: it opens with its level (C3). It records only its best score (sessions
// 'checkpoint:<id>') and a practice day; no attempts or mastery. While the next level isn't open, it is the way to skip
// ahead: all but one right opens the next level. Taken from Welcome's "Start where?" (#/learn/checkpoint/<id>/start,
// C3), a miss starts the player on this level instead; the round end says which.
import { useEffect, useState } from 'react';
import {
  CHECKPOINTS,
  GROUPS,
  type Technique,
  firstTime,
  nextPractice,
  questionAnswer,
  questionHint,
  shownTask,
  startCheckpoint,
  submitQuestion,
  viewPracticeHistory,
  type PracticeState,
  type Question,
} from '../../engine';
import { closeTo, navigate } from '../../shell/router';
import { markPractice, useSave, useSaveActions, useSaveStatus, type Recipe } from '../../save';
import { Button, LinkButton } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { IconClose } from '../../ui/icons';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { feedback } from '../../ui/feedback';
import { hrefFor } from '../../shell/router';
import { lessonHref } from '../links';
import { checkLeadsOpen, checkOpen, checkPassed, checkStart, idOf, isStartCheck, nameOf, recordCheck } from './model';
import { QuestionView } from './QuestionView';
import { RoundEnd } from './RoundEnd';
import '../../ui/Card.css';
import './lesson.css';

export default function Checkpoint({ id, start: asked = false }: { id: string | undefined; start?: boolean }) {
  const c = CHECKPOINTS.find((x) => x.id === id);
  // the level it leads to isn't open yet: a pass would open it (R4-C7: it said so when that level was already open)
  const shut = useSave((s) => !!c && !checkLeadsOpen(s, c));
  // only a check Start where? offers skips ahead, and only to a level not open yet; any other /start is the ordinary
  // check, open or not (R4-C2)
  const start = asked && !!c && isStartCheck(c) && shut;
  const open = useSave((s) => !!c && (start || checkOpen(s, c)));
  // decided once as it starts: a check to skip ahead (C3), and whether its pass opens a level
  const [ahead] = useState(() => start);
  const [skip] = useState(() => shut);
  useEffect(() => {
    if (!c || !open) navigate('learn');
  }, [c, open]);
  if (!c || !open) return null;
  return <Round key={c.id} id={c.id} start={ahead} skip={skip} />;
}

function Round({ id, start, skip: skip0 }: { id: string; start: boolean; skip: boolean }) {
  const [skip] = useState(skip0);
  const c = CHECKPOINTS.find((x) => x.id === id) ?? CHECKPOINTS[0];
  const level = GROUPS[c?.level ?? 0]?.[0] ?? '';
  const status = useSaveStatus();
  const readOnly = !status.canSave;
  const { update } = useSaveActions();
  const [ps, setPs] = useState<PracticeState | null>(() => (c ? startCheckpoint(c, Date.now()) : null));
  if (!c || !ps) return null;
  const put = (next: PracticeState, more?: Recipe) => {
    setPs(next);
    if (!readOnly && more) update(more);
  };
  const { round } = ps;
  const task = shownTask(round);
  const viewing = round.view !== null;
  const withTask = (q: Question): PracticeState => ({ ...ps, round: { ...round, task: q as typeof round.task } });
  // one heading, the level's; the question count under it (Codex C21)
  const progress = task
    ? `Question ${String(((task as { qi?: number }).qi ?? round.i) + 1)} of ${String(round.plan.length)}`
    : '';
  const header = (
    <ScreenHeader
      title={`${level} check`}
      size="small"
      leading={
        <IconButton
          label="Close the checkpoint"
          onClick={() => {
            // from Start where?, back to it
            if (start) navigate('welcome', 'where');
            else closeTo('learn');
          }}
        >
          <IconClose />
        </IconButton>
      }
      {...(progress ? { below: <p className="cp-count">{progress}</p> } : {})}
    />
  );

  const n0 = round.plan.length;
  const got0 = firstTime(round);
  const passed = checkPassed({ best: got0, of: n0 });
  const nextLevel = GROUPS[Math.min(GROUPS.length - 1, c.level + 1)]?.[0] ?? '';
  const to: Technique | undefined = skip ? checkStart(c, got0, n0) : undefined;

  if (!task) {
    return (
      <div className="lesson-page lesson-q">
        {header}
        <RoundEnd
          round={round}
          lesson={{}}
          checkpoint={level}
          {...(to !== undefined && (passed || start)
            ? {
                verdict: passed
                  ? {
                      passed: true,
                      title: `${nextLevel} is open.`,
                      line: `You start with ${nameOf(to)}. The ${level} lessons stay open if you want them.`,
                    }
                  : {
                      passed: false,
                      title: `You start with ${level}.`,
                      line: `${String(n0 - 1)} right opens ${nextLevel}. Tap an answer above to see it again.`,
                    },
              }
            : to !== undefined
              ? {
                  // from Learn, a miss changes nothing: try it again any time
                  verdict: {
                    passed: false,
                    title: `${level} check done.`,
                    line: `${String(n0 - 1)} right opens ${nextLevel}. Try it again any time.`,
                  },
                }
              : {})}
          onView={(i) => {
            setPs({ ...ps, round: { ...round, view: i } });
          }}
          actions={
            to !== undefined && (passed || start) ? (
              <>
                <LinkButton href={lessonHref(idOf(to))}>Start {nameOf(to)}</LinkButton>
                {passed ? (
                  <LinkButton variant="quiet" href={hrefFor('learn')}>
                    See your path
                  </LinkButton>
                ) : (
                  <Button
                    variant="quiet"
                    onClick={() => {
                      setPs(startCheckpoint(c, Date.now()));
                    }}
                  >
                    Try it again
                  </Button>
                )}
              </>
            ) : (
              <>
                <LinkButton href={hrefFor('learn')}>Back to your path</LinkButton>
                <Button
                  variant="quiet"
                  onClick={() => {
                    setPs(startCheckpoint(c, Date.now()));
                  }}
                >
                  Try it again
                </Button>
              </>
            )
          }
        />
      </div>
    );
  }

  const n = round.plan.length;
  const qi = (task as { qi?: number }).qi ?? round.i;
  const where = [task.retry ? 'Another question' : '', viewing ? 'Looking back' : ''].filter(Boolean).join(' · ');
  const missed = task.state !== 'right' || task.tries > 0;
  const lastQ = round.i + 1 >= n;
  const next = (retry: boolean) => {
    const after = nextPractice(ps, retry);
    if (after.round.task) {
      put(after);
      return;
    }
    const got = firstTime(after.round);
    feedback(got === n ? 'solved' : 'place');
    put(after, recordCheck(c, got, n));
  };

  return (
    <div className="lesson-page lesson-q">
      {header}
      <QuestionView
        key={`${String(round.i)}:${String(round.retries)}:${String(round.view)}`}
        task={task}
        where={where}
        // what a check is, in the hint line beside Hint on its first question: no line of its own above the board (B20)
        {...(qi === 0 && !task.retry && !viewing
          ? {
              rest: skip
                ? `Get ${String(n - 1)} right and ${nextLevel} opens.`
                : 'Just practice: it won’t change your progress.',
            }
          : {})}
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
          put(withTask(r.question), markPractice('lesson', ok));
        }}
        onHint={() => {
          put(withTask(questionHint(task)));
        }}
        onReveal={() => {
          put(withTask(questionAnswer(task)));
        }}
        done={
          viewing
            ? [
                {
                  label:
                    round.view !== null && round.view < round.hist.length - 1
                      ? 'Next'
                      : round.task
                        ? 'Next'
                        : 'Results',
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
    </div>
  );
}
