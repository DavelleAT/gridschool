// A level's check (owner, 12/9, audit E8; D9 names it "Basics check"): #/learn/checkpoint/<basics|intermediate|advanced|expert>. A short mixed
// round from questions the level's lessons already ask, in Practice's frame (header, QuestionView, the round end).
// Optional and blocks nothing: it opens once the level's skills are all done. It records only its best score
// (sessions 'checkpoint:<id>') and a practice day; no attempts or mastery.
import { useEffect, useState } from 'react';
import {
  CHECKPOINTS,
  GROUPS,
  checkpointKey,
  checkpointOpen,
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
import { checkpointRecord, lessonsOf, setSession } from './model';
import { QuestionView } from './QuestionView';
import { RoundEnd } from './RoundEnd';
import '../../ui/Card.css';
import './lesson.css';

export default function Checkpoint({ id }: { id: string | undefined }) {
  const c = CHECKPOINTS.find((x) => x.id === id);
  const open = useSave((s) => !!c && checkpointOpen(c, lessonsOf(s)));
  useEffect(() => {
    if (!c || !open) navigate('learn');
  }, [c, open]);
  if (!c || !open) return null;
  return <Round key={c.id} id={c.id} />;
}

function Round({ id }: { id: string }) {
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
            closeTo('learn');
          }}
        >
          <IconClose />
        </IconButton>
      }
      {...(progress ? { below: <p className="cp-count">{progress}</p> } : {})}
    />
  );

  if (!task) {
    return (
      <div className="lesson-page lesson-q">
        {header}
        <RoundEnd
          round={round}
          lesson={{}}
          checkpoint={level}
          onView={(i) => {
            setPs({ ...ps, round: { ...round, view: i } });
          }}
          actions={
            <>
              <LinkButton href={hrefFor('learn')}>Back to your path</LinkButton>
              <Button
                variant="white"
                onClick={() => {
                  setPs(startCheckpoint(c, Date.now()));
                }}
              >
                Try it again
              </Button>
            </>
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
    put(after, (s) => {
      const was = checkpointRecord(s.learn.sessions, c.id);
      return was && was.best >= got ? s : setSession(checkpointKey(c), { best: got, of: n })(s);
    });
  };

  return (
    <div className="lesson-page lesson-q">
      {header}
      <QuestionView
        key={`${String(round.i)}:${String(round.retries)}:${String(round.view)}`}
        task={task}
        where={where}
        // what a check is, in the hint line beside Hint on its first question: no line of its own above the board (B20)
        {...(qi === 0 && !task.retry && !viewing ? { rest: 'Just practice: it won’t change your progress.' } : {})}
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
                  variant: 'ink',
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
                        variant: 'white' as const,
                        onClick: () => {
                          next(true);
                        },
                      },
                    ]
                  : []),
                {
                  label: lastQ ? 'See results' : 'Next',
                  variant: 'ink',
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
