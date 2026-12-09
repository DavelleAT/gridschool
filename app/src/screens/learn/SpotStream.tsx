// Spot practice and Keep sharp (the live app's, js/spot.js): an endless stream of boards, each with the skill's
// pattern: tap its squares, then Check. Spot practice is one skill, with its level and streak (three right first
// time, no hint, moves you up a level; Skip moves on); Keep sharp deals boards from every finished skill, each at
// its own level, with one shared streak and the hint ladder. The engine deals, checks and scores; this keeps the
// run and saves it where the live app saves it (each lesson's spot, learn.keep, learn.how).
import { useEffect, useState, type ReactNode } from 'react';
import {
  checkSpot,
  hintSpot,
  IDS,
  isDue,
  keepSkills,
  keepStreakLine,
  nextSpot,
  ORDER,
  saveSpot,
  skipSpot,
  spotCompletionCopy,
  spotDone,
  spotStreakLine,
  spotStreakNote,
  spotUpText,
  startKeep,
  startSpot,
  stayAtSpotLevel,
  T,
  type OpenSpot,
  type SpotProgress as EngineSpot,
  type SpotRun,
  type SpotSettings,
  type Technique,
} from '../../engine';
import { getSaveStore, markPractice, useSaveActions, type Recipe, type SaveV1, type SpotProgress } from '../../save';
import { hrefFor } from '../../shell/router';
import { LinkButton } from '../../ui/Button';
import { FinishedCard } from '../../ui/Card';
import { feedback } from '../../ui/feedback';
import { changeLesson, lessonOf, logAttempt } from './model';
import { QuestionView } from './QuestionView';
import { SkillIcon } from './SkillIcon';
import { SpotBest, SpotTimer } from './SpotTimer';

// ---------------------------------------------------------------- the save <-> the engine's spot settings

function spotSettingsOf(s: SaveV1): SpotSettings {
  const skills: SpotSettings['skills'] = {};
  for (const t of ORDER) {
    const sp = s.learn.lessons[IDS[t] ?? '']?.spot;
    if (sp) skills[t] = sp as unknown as EngineSpot;
  }
  return {
    skills,
    how: { keep: s.learn.how.keep, spot: s.learn.how.spot },
    keep: structuredClone(s.learn.keep) as unknown as SpotSettings['keep'],
  };
}

const putSpotSettings =
  (st: SpotSettings): Recipe =>
  (s) => {
    let next = s;
    for (const t of ORDER) {
      const sp = st.skills[t];
      if (!sp) continue;
      next = changeLesson(t, (L) =>
        JSON.stringify(L.spot) === JSON.stringify(sp) ? L : { ...L, spot: sp as unknown as SpotProgress },
      )(next);
    }
    const how = { ...next.learn.how, keep: st.how.keep, spot: st.how.spot };
    const keep = st.keep as unknown as SaveV1['learn']['keep'];
    const sameHow = how.keep === next.learn.how.keep && how.spot === next.learn.how.spot;
    const sameKeep = JSON.stringify(keep) === JSON.stringify(next.learn.keep);
    if (sameHow && sameKeep) return next;
    return { ...next, learn: { ...next.learn, how, keep } };
  };

/** Keep sharp's skills (finished, with Spot practice, not done) and which of them are due. */
function keepOf(s: SaveV1, now: number) {
  const lessons = Object.fromEntries(ORDER.map((k) => [k, lessonOf(s, k)])) as Parameters<typeof keepSkills>[0];
  const skills = keepSkills(lessons, spotSettingsOf(s).skills);
  const due = new Set(
    skills.filter((k) => {
      const L = lessonOf(s, k);
      return isDue(L.attempts, L.mastered, now);
    }),
  );
  return { skills, due };
}

// ---------------------------------------------------------------- the stream

interface Props {
  /** Spot practice's skill; none for Keep sharp. */
  t?: Technique;
  readOnly: boolean;
  /** The header above the board (the lesson's, or Keep sharp's). */
  head: (run: SpotRun | null) => ReactNode;
  /** Nothing to deal (Keep sharp with no finished skill). */
  empty?: ReactNode;
}

type Live = { state: SpotSettings; run: OpenSpot | null };

export function SpotStream({ t, readOnly, head, empty }: Props) {
  const mixed = t === undefined;
  const { update } = useSaveActions();
  const [init] = useState<Live>(() => {
    const s = getSaveStore().get();
    const now = Date.now();
    if (!mixed) return startSpot(t, spotSettingsOf(s), now);
    const { skills, due } = keepOf(s, now);
    if (skills.length < 2) return { state: spotSettingsOf(s), run: null };
    return startKeep(spotSettingsOf(s), skills, due, now);
  });
  const [live, setLive] = useState<Live>(init);
  // opening deals (or resumes) a board, which moves the stream on: saved straight away
  useEffect(() => {
    if (!readOnly) update(putSpotSettings(init.state));
    // once, for the board dealt on opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the clock doesn't run while the app is in the background: its start moves on by the time away
  useEffect(() => {
    let away = 0;
    const seen = () => {
      if (document.hidden) {
        away = Date.now();
        return;
      }
      const gone = away ? Date.now() - away : 0;
      away = 0;
      if (!gone) return;
      setLive((l) =>
        l.run && !('enough' in l.run) && l.run.t0 && l.run.stop === undefined
          ? { ...l, run: { ...l.run, t0: l.run.t0 + gone } }
          : l,
      );
    };
    document.addEventListener('visibilitychange', seen);
    return () => {
      document.removeEventListener('visibilitychange', seen);
    };
  }, []);

  const put = (next: Live, more?: Recipe) => {
    setLive(next);
    if (readOnly) return;
    update((s) => {
      const s1 = putSpotSettings(next.state)(s);
      return more ? more(s1) : s1;
    });
  };
  const kind = mixed ? 'keep' : 'spot';
  const { run, state } = live;

  if (!run) return <>{empty}</>;
  if ('enough' in run) {
    const copy = spotCompletionCopy(run.t);
    return (
      <>
        {head(null)}
        <FinishedCard counts title={copy.title} line={copy.text}>
          <div className="q-done-act">
            <LinkButton href={hrefFor('learn')}>Back to Learn</LinkButton>
          </div>
        </FinishedCard>
      </>
    );
  }

  const progress = state.skills[run.t] ?? { level: 1, best: 1, streak: 0, n: 0, prev: '', spent: -1 };
  const task = { ...run.task, how: run.how };
  const answered = task.state !== 'open';
  const done = !mixed && answered && spotDone(run.t, progress);
  const streak = mixed ? null : spotStreakLine(run, progress);
  const note = spotStreakNote(run, progress);
  const next = () => {
    const s = getSaveStore().get();
    const { skills, due } = mixed ? keepOf(s, Date.now()) : { skills: [], due: new Set<Technique>() };
    put(nextSpot(run, state, Date.now(), skills, due));
  };
  const scored = (r: ReturnType<typeof checkSpot>) => {
    const ok = !!r.practiced && r.run.task.state === 'right';
    if (r.practiced !== undefined) feedback(ok ? 'right' : 'wrong');
    put({ state: r.state, run: r.run }, (s) => {
      const s1 = r.attempt === undefined ? s : logAttempt(run.t, r.attempt)(s);
      return r.practiced === undefined ? s1 : markPractice(kind, ok)(s1);
    });
  };

  const extra = mixed ? (
    state.keep.streak ? (
      <p className={'spot-keep-streak' + (task.counted ? ' is-new' : '')} role="status">
        <b>{state.keep.streak}</b> {keepStreakLine(state.keep.streak).replace(/^\d+ /, '')}
      </p>
    ) : null
  ) : streak ? (
    <SpotStreak streak={streak} />
  ) : null;

  const levelUp =
    run.up && !mixed ? (
      <div className="spot-up" role="status">
        <b>Level up!</b> {spotUpText(run.t, run.up as 2 | 3)}
      </div>
    ) : null;
  const completion = done ? (
    <div className="spot-up" role="status">
      <b>{spotCompletionCopy(run.t).title}</b> {spotCompletionCopy(run.t).text}
    </div>
  ) : null;

  return (
    <>
      {head(run)}
      <QuestionView
        key={`${String(run.t)}:${String(progress.n)}:${String(state.keep.n)}`}
        task={task}
        where={mixed ? (T[run.t]?.name ?? '') + ` · Level ${String(run.lv)}` : 'Spot practice'}
        readOnly={readOnly}
        extra={extra}
        side={
          mixed ? (
            <span className="spot-qtile" aria-hidden="true">
              <SkillIcon t={run.t} />
            </span>
          ) : (
            <SpotTimer run={run} />
          )
        }
        {...(mixed ? {} : { under: <SpotBest fast={progress.fast} best={!!run.best} /> })}
        onChange={(q) => {
          const r = { ...run, task: q };
          put({ run: r, state: saveSpot(r, state) });
        }}
        onCheck={(q) => {
          scored(checkSpot(run, q, state, Date.now()));
        }}
        onHint={() => {
          put(hintSpot(run, state));
        }}
        onReveal={() => {
          scored(checkSpot(run, task, state, Date.now(), true));
        }}
        {...(mixed
          ? {}
          : {
              onSkip: () => {
                const r = skipSpot(run, state, Date.now());
                const attempt = 'attempt' in r ? r.attempt : undefined;
                put(r, (s) => (attempt === undefined ? s : logAttempt(run.t, attempt)(s)));
              },
            })}
        panelExtra={
          <>
            {note ? <p className="spot-note">{note}</p> : null}
            {levelUp}
            {completion}
          </>
        }
        done={[
          ...(run.up && !mixed
            ? [
                {
                  label: `Stay on level ${String(run.up - 1)}`,
                  variant: 'white' as const,
                  onClick: () => {
                    put(stayAtSpotLevel(run, state));
                  },
                },
              ]
            : []),
          done
            ? { label: 'Back to Learn', variant: 'ink', onClick: () => (window.location.hash = hrefFor('learn')) }
            : { label: 'Next', variant: 'ink', onClick: next },
        ]}
        back={{ label: 'Previous board', disabled: true, onClick: () => undefined }}
      />
    </>
  );
}

function SpotStreak({ streak }: { streak: ReturnType<typeof spotStreakLine> }) {
  const dots = streak.dots;
  return (
    <div className="spot-streak">
      {streak.level ? <span className="spot-level">{streak.level}</span> : null}
      {dots ? (
        <span className="spot-dots" aria-hidden="true">
          {Array.from({ length: dots.total }, (_, k) => (
            <i key={k} className={(k < dots.on ? 'is-on' : '') + (k === dots.fresh ? ' is-new' : '')} />
          ))}
        </span>
      ) : null}
      <p>{streak.text}</p>
    </div>
  );
}
