// Today (the Alive direction, sections 6 and 12 and mock fix 3; laptop: D-screens "today-1280"). The date, this
// week's strip as slightly askew stickers with the streak, Next up as the skill's name on the page with its own small
// board and steps and the sun button, and Today's list as ruled rows, from the engine's todayRows. A first run shows
// "How sudoku works" as Up next and an empty Today's list. Pip is off this screen (the direction).
import { useEffect, useState, type CSSProperties } from 'react';
import { IDS, MAIN } from '../engine';
import { useSave } from '../save';
import type { SaveV1 } from '../save';
import { LinkButton } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { IconCheck, IconGear } from '../ui/icons';
import { ProgressBar } from '../ui/Progress';
import { CheckRow, OutlineList } from '../ui/Rows';
import { ScreenHeader } from '../ui/ScreenHeader';
import { introHref, keepHref, learnHref, lessonHref, lessonStepHref, playHref, settingsHref, spotHref } from './links';
import { SkillGlyph } from './skillGlyph';
import { TodayMini } from './today/TodayMini';
import {
  firstRun,
  heroOf,
  levelCardOf,
  rowsOf,
  threeLine,
  dayCounts,
  skillName,
  streakOf,
  weekOfSave,
  type HeroView,
} from './today/todayModel';
import './TodayScreen.css';

// by the day of the week, Sunday first (Date.getDay)
const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
/** The day of the week of a 'YYYY-MM-DD' key, in local time. */
const weekday = (key: string): number => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y ?? 0, (m ?? 1) - 1, d ?? 1).getDay();
};
const DAY_SAY = {
  on: 'practiced',
  rest: 'rest day: your streak keeps going, with no day added',
  off: 'no practice',
  later: 'still to come',
  today: 'today',
} as const;

function Week({ s, now, first }: { s: SaveV1; now: Date; first: boolean }) {
  const days = weekOfSave(s, now);
  const streak = streakOf(s, now);
  // a streak, not "in a row": up to two rest days keep it going without adding to it (Codex C19)
  const label = streak > 0 ? String(streak) + '-day streak' : first ? 'Day 1' : '';
  return (
    <div className="today-week">
      {/* the seven days ending today (D31): a streak never sits beside an empty week on a Monday */}
      <ol className="today-week-days" aria-label="The last 7 days">
        {days.map((d) => {
          const k = weekday(d.key);
          const today = d.st === 'today';
          const cls =
            'today-week-day' +
            (d.st === 'on' || (today && d.done) ? ' is-on' : '') +
            (today ? ' is-today' : '') +
            (d.st === 'rest' ? ' is-rest' : '');
          return (
            <li key={d.key} className={cls}>
              <span aria-hidden="true">{LETTERS[k]}</span>
              <span className="sr-only">
                {DAY_NAMES[k]}: {today ? (d.done ? 'today, practiced' : 'today') : DAY_SAY[d.st]}
              </span>
            </li>
          );
        })}
      </ol>
      {label ? <span className="today-week-label">{label}</span> : null}
    </div>
  );
}

/** Next up (the Alive direction): the skill's name, big, on the page; its own small board beside the steps; the
 * sun button. No card (the card kit is broken here on purpose). */
function Next({ hero }: { hero: HeroView }) {
  const v =
    hero.k === 'intro'
      ? {
          kicker: 'Start here',
          name: 'How sudoku works',
          t: null,
          steps: [],
          states: [] as boolean[],
          done: 0,
          action: 'Start',
          href: introHref(1),
        }
      : hero.k === 'keep'
        ? {
            kicker: `All ${String(MAIN.length)} mastered`,
            name: 'Keep sharp',
            t: null,
            steps: [],
            states: [],
            done: 0,
            action: hero.started ? 'Keep going' : 'Start',
            href: keepHref(),
          }
        : hero.k === 'play'
          ? {
              kicker: `All ${String(MAIN.length)} mastered`,
              name: 'Play a puzzle',
              t: null,
              steps: [],
              states: [],
              done: 0,
              action: 'Play',
              href: playHref(),
            }
          : {
              // Owner, 12/8: the skill's name alone, under a small "Next up" label
              kicker: 'Next up',
              name: skillName(hero.t),
              t: hero.t,
              steps: hero.steps,
              states: hero.states,
              done: hero.done,
              action: hero.action,
              // a started skill opens on the step that's left (A13), not where it was last
              href: hero.spot
                ? spotHref(IDS[hero.t] ?? '')
                : hero.go
                  ? lessonStepHref(IDS[hero.t] ?? '', hero.go)
                  : lessonHref(IDS[hero.t] ?? ''),
            };
  // a skill not begun says its name on the button ("Start Naked singles"); a started one just goes on
  const label = v.action === 'Start' && v.t !== null ? `Start ${v.name}` : v.action;
  return (
    <section className="today-next" aria-labelledby="today-next-title">
      <p className="today-next-k">{v.kicker}</p>
      {/* the longest word sets the size, so a name wraps between words and never inside one */}
      <h2
        className="today-next-t"
        id="today-next-title"
        style={{ '--longest': Math.max(...v.name.split(' ').map((w) => w.length)) } as CSSProperties}
      >
        {v.name}
      </h2>
      <div className="today-next-row">
        <TodayMini t={v.t} />
        {v.steps.length ? (
          <ol className="today-steps" aria-label={`${String(v.done)} of ${String(v.steps.length)} done`}>
            {/* each step ticks from its own state (A13); the first one not done is the one the button opens */}
            {v.steps.map((name, k) => {
              const done = !!v.states[k];
              const now = k === v.states.indexOf(false);
              return (
                <li key={name} className={done ? 'is-done' : now ? 'is-now' : undefined}>
                  <i aria-hidden="true">{done ? <IconCheck /> : k + 1}</i>
                  {name}
                  {done ? <span className="sr-only">, done</span> : null}
                </li>
              );
            })}
          </ol>
        ) : null}
      </div>
      <LinkButton variant="sun" block className="today-next-go" href={v.href}>
        {label}
      </LinkButton>
    </section>
  );
}

function Three({ s, hero, now }: { s: SaveV1; hero: HeroView; now: Date }) {
  // only what can be done today: Keep sharp and Spot practice join once they open (audit C14)
  const all3 = rowsOf(s, hero, { learn: learnHref(), keep: keepHref(), play: playHref(), spot: spotHref }, now).filter(
    (r) => !r.soon,
  );
  // a puzzle left open once today's is done: its own item after the three, not counted (fix T8)
  const rows = all3.filter((r) => r.k !== 'resume');
  const resume = all3.filter((r) => r.k === 'resume');
  const open = rows.length;
  const done = rows.filter((r) => r.done).length;
  const streak = streakOf(s, now);
  const line = threeLine({ open, done, streak, counts: dayCounts(s, now) });
  return (
    <section className="today-three" aria-labelledby="today-three-title">
      <div className="today-sec">
        <h2 className="today-sec-title" id="today-three-title">
          Today’s list
        </h2>
        <span className="today-sec-count">
          {done} of {open} done
        </span>
      </div>
      <OutlineList label="Today’s list">
        {rows.map((r) => (
          <CheckRow key={r.k} title={r.name} sub={r.sub} done={r.done} href={r.href} />
        ))}
      </OutlineList>
      {resume.length ? (
        <div className="today-resume">
          <OutlineList label="Still open">
            {resume.map((r) => (
              <CheckRow key={r.k} title={r.name} sub={r.sub} done={false} href={r.href} />
            ))}
          </OutlineList>
        </div>
      ) : null}
      <p className="today-line" role="status">
        {line}
      </p>
    </section>
  );
}

function EmptyThree({ introDone }: { introDone: boolean }) {
  return (
    <section className="today-three" aria-labelledby="today-three-title">
      <div className="today-sec">
        <h2 className="today-sec-title" id="today-three-title">
          Today’s list
        </h2>
        <span className="today-sec-count">Opens after your first lesson</span>
      </div>
      <div className="ui-olist today-empty">
        <p>
          {introDone
            ? 'Nothing here yet. Finish your first lesson and your three daily picks show up here.'
            : 'Nothing here yet. Finish “How sudoku works” and your three daily picks show up here.'}
        </p>
      </div>
    </section>
  );
}

function LevelCard({ s }: { s: SaveV1 }) {
  const card = levelCardOf(s);
  if (!card) return null;
  const now = card.skills.find((x) => x.state === 'now');
  const say = (st: string) =>
    st === 'done'
      ? 'Done'
      : st === 'now'
        ? 'Up next'
        : st === 'started'
          ? 'Started'
          : now
            ? 'Opens after ' + skillName(now.t)
            : 'Not started';
  return (
    <section className="ui-card today-side-card" aria-labelledby="today-level-title">
      <div className="today-sec today-sec-tight">
        <h2 className="today-sec-title" id="today-level-title">
          {card.name}
        </h2>
        <span className="today-sec-count">
          {card.done} of {card.skills.length}
        </span>
      </div>
      <ProgressBar
        value={card.done}
        max={card.skills.length}
        label={card.name + ' mastered'}
        valueText={`${String(card.done)} of ${String(card.skills.length)} skills`}
      />
      <ul className="today-side-skills">
        {card.skills.map((x) => (
          <li key={x.t} className={'today-side-skill is-' + x.state}>
            <span className="today-side-tile" aria-hidden="true">
              <SkillGlyph t={x.t} />
            </span>
            <span className="today-side-text">
              <b>{skillName(x.t)}</b>
              <span>{say(x.state)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The time Today was drawn for, moved on at local midnight and whenever the app comes back to the front (B13). */
export function useTodayClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      const t = new Date();
      // a new day draws Today again; the same day keeps the screen as it is
      setNow((was) => (was.toDateString() === t.toDateString() ? was : t));
      const midnight = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 0, 0, 1);
      window.clearTimeout(timer);
      timer = window.setTimeout(tick, Math.max(1000, midnight.getTime() - t.getTime()));
    };
    const back = () => {
      if (document.visibilityState === 'visible') tick();
    };
    tick();
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    window.addEventListener('pageshow', back);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('focus', back);
      window.removeEventListener('pageshow', back);
    };
  }, []);
  return now;
}

export default function TodayScreen() {
  const s = useSave((x) => x);
  const now = useTodayClock();
  const first = firstRun(s);
  const hero = heroOf(s, now.getTime());
  return (
    <div className="today-wide">
      <div className="today-main">
        <ScreenHeader
          title={now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
          action={
            <IconButton label="Settings" href={settingsHref()} className="header-gear">
              <IconGear />
            </IconButton>
          }
        />
        <Week s={s} now={now} first={first} />
        <Next hero={hero} />
        {first ? <EmptyThree introDone={!!s.app.intro} /> : <Three s={s} hero={hero} now={now} />}
      </div>
      <aside className="today-aside" aria-label="Your level">
        <LevelCard s={s} />
        <p className="today-keys">
          Keys: <kbd>T</kbd> Today, <kbd>L</kbd> Learn, <kbd>P</kbd> Play
        </p>
      </aside>
    </div>
  );
}
