// Spot practice and Keep sharp: an endless stream of boards, each with the skill's pattern to find, on the question screen
// Practice uses (AskStage). The engine deals, checks and scores; this keeps the run, saves it where the live app does
// (each lesson's spot, learn.keep, learn.how) and says what stands around the question.
// - Spot practice is one skill against the clock, at three speeds. Three right in a row, each on the first try, offer
//   the next speed. Naked singles ends after two.
// - Keep sharp mixes the skills you've mastered, each at its own speed: no clock, no best time, nothing to count. Three in
//   a row move a skill up here too, and the third says so.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  SPOT_ENOUGH,
  SPOT_UP,
  checkSpot,
  freshSpot,
  hintSpot,
  nextSpot,
  saveSpot,
  skipSpot,
  spotBest,
  spotDone,
  spotEndWords,
  spotMovedWords,
  spotUpWords,
  startKeep,
  startSpot,
  stayAtSpotLevel,
  wholeSecs,
  type OpenSpot,
  type SpotRun,
  type SpotSettings,
  type Technique,
  type Words,
} from '../../engine';
import { getSaveStore, markPractice, useSaveActions, type Recipe } from '../../save';
import { closeTo } from '../../shell/router';
import { feedback } from '../../ui/feedback';
import type { StepState } from '../../ui/Progress';
import { SkillPic } from '../../ui/SkillPic';
import { AskStage, type AskSpot } from './AskStage';
import { speedUpView } from './askView';
import { logAttempt, nameOf } from './model';
import { SpotClock, SpotPace } from './SpotClock';
import { keepOf, keepOpenSkills, putSpotChanges, spotResumed, spotSettingsOf } from './spotSettings';
import { hasClock, secsSay } from './spotTime';

interface Props {
  /** Spot practice's skill; none for Keep sharp. */
  t?: Technique;
  readOnly: boolean;
  /** Spot practice for this skill has ended. */
  ended?: ReactNode;
  /** Nothing to deal (Keep sharp with fewer than two mastered skills). */
  empty?: ReactNode;
}

interface Live {
  state: SpotSettings;
  run: OpenSpot | null;
  /** Next was pressed on the third in a row: the next speed is offered over that board. */
  offered?: boolean;
}
/** what the stream opened from, to save only what it changed */
type Opened = Live & { from: SpotSettings };

/** Counted so far: filled squares, one for each still to come. */
const markers = (on: number, of: number): StepState[] =>
  Array.from({ length: of }, (_, k) => (k < on ? 'done' : 'later'));

export function SpotStream({ t, readOnly, ended, empty }: Props) {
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

  const { run, state } = live;
  const board = run && !('enough' in run) ? run : null;
  const upView = useMemo(
    () => (board && live.offered ? speedUpView(board.task, board.board.m) : null),
    [board, live.offered],
  );

  if (!run) return <>{empty}</>;
  if ('enough' in run) return <>{ended}</>;

  const put = (next: Live, more?: Recipe) => {
    setLive(next);
    if (readOnly) return;
    update((s) => {
      const s1 = putSpotChanges(state, next.state)(s);
      return more ? more(s1) : s1;
    });
  };
  const progress = state.skills[run.t] ?? freshSpot();
  const { task } = run;
  const right = task.state === 'right';
  const go = (from: Pick<Live, 'state'> & { run: SpotRun }) => {
    const s = getSaveStore().get();
    const { skills, due } = mixed ? keepOf(s, Date.now()) : { skills: [], due: new Set<Technique>() };
    put(nextSpot(from.run, from.state, Date.now(), skills, due));
  };
  const scored = (r: ReturnType<typeof checkSpot>) => {
    const ok = !!r.practiced && r.run.task.state === 'right';
    if (r.practiced !== undefined) feedback(ok ? 'right' : 'wrong');
    put({ state: r.state, run: r.run }, (s) => {
      const s1 = r.attempt === undefined ? s : logAttempt(run.t, r.attempt)(s);
      return r.practiced === undefined ? s1 : markPractice(mixed ? 'keep' : 'spot', ok)(s1);
    });
  };
  const skip = () => {
    const r = skipSpot(run, state, Date.now());
    const attempt = 'attempt' in r ? r.attempt : undefined;
    put(r, (s) => (attempt === undefined ? s : logAttempt(run.t, attempt)(s)));
  };

  // Naked singles counts to two and ends; the rest count three in a row, until there's no speed left to move up to
  const enough = SPOT_ENOUGH[run.t] ?? 0;
  const over = !mixed && task.state !== 'open' && spotDone(run.t, progress);
  const up = !mixed && run.up ? (run.up as 2 | 3) : 0;
  // the mix asks nothing: the skill has moved up, and the answer that did it says so
  const moved = mixed && right && run.up ? (run.up as 2 | 3) : 0;
  const count = enough ? Math.min(progress.got ?? 0, enough) : up ? SPOT_UP : Math.min(progress.streak, SPOT_UP);
  const counted = mixed || (!enough && run.lv === 3) ? 0 : enough || SPOT_UP;
  const timed = !mixed && hasClock(run);

  const spot: AskSpot = {
    label: run.lv > 1 ? `Speed ${String(run.lv)}` : undefined,
    side: mixed ? (
      <span className="spot-pic">
        <SkillPic t={run.t} />
      </span>
    ) : timed && task.state === 'open' ? (
      <SpotClock run={run} />
    ) : null,
    pace: timed ? <SpotPace run={run} best={spotBest(progress, run.lv)} /> : null,
    said: over
      ? spotEndWords(run.t)
      : moved
        ? spotMovedWords(run.t, moved)
        : right && timed
          ? timeWords(run)
          : undefined,
    ever: mixed ? (run.lv < 3 ? [spotMovedWords(run.t, run.lv === 1 ? 2 : 3)] : []) : everSaid(run, enough),
    offer:
      up && upView
        ? {
            words: spotUpWords(run.t, up),
            view: upView,
            stay: {
              label: `Stay on speed ${String(up - 1)}`,
              short: 'Stay',
              onClick: () => {
                go(stayAtSpotLevel(run, state));
              },
            },
            start: {
              label: `Start speed ${String(up)}`,
              short: 'Start',
              onClick: () => {
                go({ run, state });
              },
            },
          }
        : null,
  };
  const next = over
    ? {
        label: 'Done',
        short: 'Done',
        onClick: () => {
          closeTo('learn');
        },
      }
    : {
        label: 'Next question',
        short: 'Next',
        onClick: () => {
          if (up) setLive({ ...live, offered: true });
          else go({ run, state });
        },
      };

  return (
    <AskStage
      task={task}
      id={`${String(run.t)}:${String(progress.n)}:${String(state.keep.n)}`}
      name={mixed ? 'Spot a mix of skills' : `${nameOf(run.t)}: Spot practice`}
      steps={markers(count, counted)}
      count={counted ? `${String(count)} right${enough ? '' : ' in a row'}` : ''}
      readOnly={readOnly}
      spot={spot}
      skip={mixed ? null : { label: 'Skip', say: 'Skip this board', onClick: skip }}
      {...(mixed
        ? {
            close: {
              label: 'Back to Today',
              onClick: () => {
                closeTo('today');
              },
            },
          }
        : {})}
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
      next={next}
    />
  );
}

/** Your time takes the place of "Right."; "New best" when it beat an earlier one. */
const timeWords = (run: SpotRun): Words => {
  const time = secsSay(wholeSecs(run.stop ?? 0));
  return run.best ? [time, 'New best'] : [time];
};
const everSaid = (run: SpotRun, enough: number): Words[] => [
  ['59 seconds', 'New best'],
  ...(enough ? [spotEndWords(run.t)] : run.lv < 3 ? [spotUpWords(run.t, run.lv === 1 ? 2 : 3)] : []),
];
