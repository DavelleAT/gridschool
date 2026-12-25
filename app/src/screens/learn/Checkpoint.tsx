// A level's check (owner, 12/9, audit E8; D9 names it "Basics check"): #/learn/checkpoint/<basics|intermediate|advanced|expert>. A short mixed
// round from questions the level's lessons already ask, on Practice's question screen: one try each, and no hints.
// Optional and blocks nothing: it opens with its level (C3). It records only its best score (sessions
// 'checkpoint:<id>') and a practice day; no attempts or mastery. While the next level isn't open, it is the way to skip
// ahead: all but one right opens the next level. Taken from Welcome's "Start where?" (#/learn/checkpoint/<id>/start,
// C3), a miss starts the player on this level instead; the end says which.
import { useEffect, useState } from 'react';
import {
  CHECKPOINTS,
  GROUPS,
  firstTime,
  nextPractice,
  questionAnswer,
  startCheckpoint,
  submitQuestion,
  type PracticeState,
  type Question,
} from '../../engine';
import { markPractice, useSave, useSaveActions, useSaveStatus, type Recipe } from '../../save';
import { requestTitleFocus } from '../../shell/focus';
import { closeTo, hrefFor, navigate } from '../../shell/router';
import { feedback } from '../../ui/feedback';
import { checkRoom } from './askRoom';
import { AskStage } from './AskStage';
import {
  answeredNumber,
  checkLeadsOpen,
  checkOpen,
  checkPassed,
  isStartCheck,
  lessonHref,
  nameInText,
  recordCheck,
} from './model';
import { CheckedSkills, LevelOpened } from './RoundEnd';
import { checkedSkills, roundCount, roundSteps } from './roundEndModel';
import { useAsked } from './useAsked';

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

function Round({ id, start, skip }: { id: string; start: boolean; skip: boolean }) {
  const c = CHECKPOINTS.find((x) => x.id === id) ?? CHECKPOINTS[0];
  const readOnly = !useSaveStatus().canSave;
  const { update } = useSaveActions();
  const [ps, setPs] = useState<PracticeState | null>(() => (c ? startCheckpoint(c, Date.now()) : null));
  const qid = ps ? `${String(ps.round.seed)}:${String(ps.round.i)}` : '';
  const task = useAsked(ps?.round.task ?? null, qid);
  if (!c || !ps) return null;
  const { round } = ps;
  const n = round.plan.length;
  const level = GROUPS[c.level]?.[0] ?? '';
  const opens = Math.min(GROUPS.length - 1, c.level + 1);
  const put = (q: Question, more?: Recipe) => {
    setPs({ ...ps, round: { ...round, task: q as typeof round.task } });
    if (!readOnly && more) update(more);
  };
  const close = {
    label: 'Close the check',
    onClick: () => {
      // from Start where?, back to it
      if (start) navigate('welcome', 'where');
      else closeTo('learn');
    },
  };

  if (task) {
    const next = () => {
      const after = nextPractice({ ...ps, round: { ...round, task: task } });
      if (!after.round.task) {
        const got = firstTime(after.round);
        feedback(checkPassed({ best: got, of: n }) ? 'solved' : 'place');
        requestTitleFocus();
        if (!readOnly) update(recordCheck(c, got, n));
      }
      setPs(after);
    };
    const last = round.i + 1 >= n;
    return (
      <AskStage
        task={task}
        id={qid}
        name={`${level} check`}
        steps={roundSteps(round)}
        count={roundCount(round)}
        room={checkRoom(c)}
        readOnly={readOnly}
        once
        onChange={(q) => {
          put(q);
        }}
        onCheck={(q) => {
          const { question } = submitQuestion(q);
          const ok = question.state === 'right';
          feedback(ok ? 'right' : 'wrong', { n: answeredNumber(q) });
          // one try: a miss shows the answer
          put(question.state === 'open' ? questionAnswer(question) : question, markPractice('lesson', ok));
        }}
        onHint={() => undefined}
        onReveal={() => {
          put(questionAnswer(task));
        }}
        next={{ label: last ? 'See results' : 'Next question', short: last ? 'See results' : 'Next', onClick: next }}
        close={close}
      />
    );
  }

  const got = firstTime(round);
  const passed = checkPassed({ best: got, of: n });
  const learn = { label: 'Go to Learn', href: hrefFor('learn') };
  if (passed && skip)
    return <LevelOpened level={opens} main={learn} other={{ label: 'Today', href: hrefFor('today') }} close={close} />;
  const skills = checkedSkills(round);
  const first = skills.find((s) => s.right.includes(false));
  const again = {
    label: 'Try again',
    onClick: () => {
      requestTitleFocus();
      setPs(startCheckpoint(c, Date.now()));
    },
  };
  return (
    <CheckedSkills
      title={`${String(got)} of ${String(n)} right.`}
      line={
        skip && !passed
          ? `Get ${String(n - 1)} to open ${GROUPS[opens]?.[0] ?? ''}.${start && c.level > 0 ? ` For now, you start with ${level}.` : ''}`
          : ''
      }
      skills={skills}
      main={first ? { label: `Practice ${nameInText(first.t)}`, href: lessonHref(first.t, 'drill') } : learn}
      other={again}
      close={close}
    />
  );
}
