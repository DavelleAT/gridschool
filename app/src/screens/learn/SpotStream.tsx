// Spot practice and Keep sharp (the live app's, js/spot.js): an endless stream of boards, each with the skill's
// pattern: tap its squares, then Check. Spot practice is one skill, with its level and streak (three right first
// time, no hint, moves you up a level; Skip moves on); Keep sharp deals boards from every finished skill, each at
// its own level, with one shared streak and the hint ladder. The engine deals, checks and scores; this keeps the
// run and saves it where the live app saves it (each lesson's spot, learn.keep, learn.how).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  checkSpot,
  hintSpot,
  keepStreakLine,
  nextSpot,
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
  type SpotRun,
  type SpotSettings,
  type Technique,
} from '../../engine';
import { getSaveStore, markPractice, useSaveActions, type Recipe } from '../../save';
import { hrefFor } from '../../shell/router';
import { Announce } from '../../ui/announce';
import { LinkButton } from '../../ui/Button';
import { FinishedCard } from '../../ui/Card';
import { feedback } from '../../ui/feedback';
import { logAttempt } from './model';
import { QuestionView } from './QuestionView';
import { keepOf, keepOpenSkills, putSpotChanges, spotResumed, spotSettingsOf } from './spotSettings';
import { SkillPic } from '../../ui/SkillPic';
import { SpotBest, SpotTimer } from './SpotTimer';

/** Taps on Skip closer together than this count once. */
const SKIP_GUARD_MS = 350;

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
/** what the stream opened from, to save only what it changed */
type Opened = Live & { from: SpotSettings };

export function SpotStream({ t, readOnly, head, empty }: Props) {
  const mixed = t === undefined;
  const { update } = useSaveActions();
  const [init] = useState<Opened>(() => {
    const s = getSaveStore().get();
    const now = Date.now();
    const from = spotSettingsOf(s);
    if (!mixed) {
      const st = spotSettingsOf(s);
      const out = startSpot(t, st, now);
      // a board shown before: no clock, so no best time from it (audit A8)
      if (spotResumed(st, t) && !('enough' in out.run)) delete out.run.t0;
      return { ...out, from };
    }
    const { skills: mix, due } = keepOf(s, now);
    const skills = keepOpenSkills(s, mix);
    if (skills.length < 2) return { state: spotSettingsOf(s), run: null, from };
    return { ...startKeep(spotSettingsOf(s), skills, due, now), from };
  });
  const [live, setLive] = useState<Live>(init);
  const lastSkip = useRef(0);
  // opening deals (or resumes) a board, which moves the stream on: saved straight away
  useEffect(() => {
    if (!readOnly) update(putSpotChanges(init.from, init.state));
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
    const prev = live.state;
    setLive(next);
    if (readOnly) return;
    update((s) => {
      const s1 = putSpotChanges(prev, next.state)(s);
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
      <div className="spot-up">
        <b>Speed up!</b> {spotUpText(run.t, run.up as 2 | 3)}
        <Announce text={`Speed up! ${spotUpText(run.t, run.up as 2 | 3)}`} />
      </div>
    ) : null;
  const completion = done ? (
    <div className="spot-up">
      <b>{spotCompletionCopy(run.t).title}</b> {spotCompletionCopy(run.t).text}
      <Announce text={`${spotCompletionCopy(run.t).title} ${spotCompletionCopy(run.t).text}`} />
    </div>
  ) : null;

  return (
    <>
      {head(run)}
      <QuestionView
        key={`${String(run.t)}:${String(progress.n)}:${String(state.keep.n)}`}
        task={task}
        where={mixed ? (T[run.t]?.name ?? '') + ` · Speed ${String(run.lv)}` : '' /* the tab says Spot (C35) */}
        readOnly={readOnly}
        extra={extra}
        side={
          mixed ? (
            <span className="spot-qtile" aria-hidden="true">
              <SkillPic t={run.t} />
            </span>
          ) : (
            <SpotTimer run={run} />
          )
        }
        {...(mixed ? {} : { under: <SpotBest fast={progress.fast} best={!!run.best} first={state.how.spot === 0} /> })}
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
                // a second tap of a fast double tap lands on the new board's Skip: ignored (hunt B3, as live)
                const now = Date.now();
                if (now - lastSkip.current < SKIP_GUARD_MS) return;
                lastSkip.current = now;
                const r = skipSpot(run, state, now);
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
                  label: `Stay on speed ${String(run.up - 1)}`,
                  variant: 'quiet' as const,
                  onClick: () => {
                    put(stayAtSpotLevel(run, state));
                  },
                },
              ]
            : []),
          done
            ? { label: 'Back to Learn', variant: 'main', onClick: () => (window.location.hash = hrefFor('learn')) }
            : { label: 'Next', variant: 'main', onClick: next },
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
