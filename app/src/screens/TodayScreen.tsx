// Today (D-screens "today", "today-three", "firstrun"; laptop: "today-1280"). The day and a greeting, this week's
// strip with the streak, Up next as a mint sticker, and Today's three from the engine's todayRows. A first run shows
// "How sudoku works" as Up next and an empty Today's three with a sleeping Pip.
import { IDS, ORDER } from '../engine';
import { useSave } from '../save';
import type { SaveV1 } from '../save';
import { HeroCard } from '../ui/Card';
import { IconButton } from '../ui/IconButton';
import { IconBook, IconGear } from '../ui/icons';
import { Pip } from '../ui/pip/Pip';
import { ProgressBar } from '../ui/Progress';
import { CheckRow, OutlineList } from '../ui/Rows';
import { ScreenHeader } from '../ui/ScreenHeader';
import { introHref, keepHref, learnHref, lessonHref, playHref, settingsHref, spotHref } from './links';
import { SkillGlyph } from './skillGlyph';
import {
  WEEKDAYS,
  firstRun,
  greeting,
  heroOf,
  levelCardOf,
  rowsOf,
  skillName,
  streakOf,
  weekOfSave,
  type HeroView,
} from './today/todayModel';
import './TodayScreen.css';

const go = (href: string) => () => {
  window.location.hash = href;
};
const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
const DAY_SAY = {
  on: 'practiced',
  rest: 'rest day',
  off: 'no practice',
  later: 'still to come',
  today: 'today',
} as const;
const plural = (n: number, w: string) => String(n) + ' ' + w + (n === 1 ? '' : 's');

function Week({ s, now, first }: { s: SaveV1; now: Date; first: boolean }) {
  const days = weekOfSave(s, now);
  const streak = streakOf(s, now);
  const label = streak > 0 ? plural(streak, 'day') + ' in a row' : first ? 'Day 1' : '';
  return (
    <div className="today-week">
      <ol className="today-week-days" aria-label="This week">
        {days.map((d, k) => {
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

function Hero({ hero }: { hero: HeroView }) {
  if (hero.k === 'intro')
    return (
      <HeroCard
        glyph={<IconBook />}
        kicker="Start here"
        name="How sudoku works"
        done={0}
        total={6}
        action="Start"
        onClick={go(introHref(1))}
      />
    );
  if (hero.k === 'keep')
    return (
      <HeroCard
        glyph={<SkillGlyph t="keep" />}
        kicker={`All ${String(ORDER.length)} learned`}
        name="Keep sharp"
        done={0}
        total={0}
        meta={<span>{hero.due.length ? dueLine(hero.due) : 'Mixed boards from finished skills.'}</span>}
        action={hero.started ? 'Keep going' : 'Start'}
        onClick={go(keepHref())}
      />
    );
  if (hero.k === 'play')
    return (
      <HeroCard
        glyph={<SkillGlyph t={1} />}
        kicker={`All ${String(ORDER.length)} learned`}
        name="Play a puzzle"
        done={0}
        total={0}
        action="Play"
        onClick={go(playHref())}
      />
    );
  // Owner, 12/8: an Up next card is the skill's name alone, under a small "Next up" label (no steps line)
  const id = IDS[hero.t] ?? '';
  return (
    <HeroCard
      glyph={<SkillGlyph t={hero.t} />}
      kicker="Next up"
      name={skillName(hero.t)}
      done={hero.done}
      total={hero.steps.length}
      action={hero.action}
      onClick={go(hero.spot ? spotHref(id) : lessonHref(id))}
    />
  );
}

// the live app's dueWords
const dueLine = (ts: readonly number[]) =>
  'Due: ' + (ts.length > 2 ? `${String(ts.length)} skills` : ts.map((t) => skillName(t as never)).join(', '));

function Three({ s, hero, now }: { s: SaveV1; hero: HeroView; now: Date }) {
  const rows = rowsOf(s, hero, { learn: learnHref(), keep: keepHref(), play: playHref(), spot: spotHref }, now);
  const open = rows.filter((r) => !r.soon).length;
  const done = rows.filter((r) => r.done).length;
  const streak = streakOf(s, now);
  const all = open > 0 && done === open;
  const line = all
    ? (rows.length === 3 ? 'All three.' : 'All done.') + ' That’s day ' + String(streak) + ' in a row.'
    : done > 0
      ? 'Nice. ' + String(open - done) + ' to go.'
      : 'Do any one and the day counts toward your streak.';
  return (
    <section className="today-three" aria-labelledby="today-three-title">
      <div className="today-sec">
        <h2 className="today-sec-title" id="today-three-title">
          {rows.length === 3 ? 'Today’s three' : 'Also today'}
        </h2>
        <span className="today-sec-count">
          {done} of {open} done
        </span>
      </div>
      <OutlineList label={rows.length === 3 ? 'Today’s three' : 'Also today'}>
        {rows.map((r) => (
          <CheckRow key={r.k} title={r.name} sub={r.sub} done={r.done} soon={r.soon} href={r.href} />
        ))}
      </OutlineList>
      <div className="today-pip">
        <Pip pose={all ? 'cheering' : 'idle'} size={52} />
        <p role="status">{line}</p>
      </div>
    </section>
  );
}

function EmptyThree({ introDone }: { introDone: boolean }) {
  return (
    <section className="today-three" aria-labelledby="today-three-title">
      <div className="today-sec">
        <h2 className="today-sec-title" id="today-three-title">
          Today’s three
        </h2>
        <span className="today-sec-count">Opens after your first lesson</span>
      </div>
      <div className="ui-olist today-empty">
        <Pip pose="sleeping" size={72} />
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
        label={card.name + ' learned'}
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

export default function TodayScreen() {
  const s = useSave((x) => x);
  const now = new Date();
  const first = firstRun(s);
  const hero = heroOf(s, now.getTime());
  return (
    <div className="today-wide">
      <div className="today-main">
        <ScreenHeader
          kicker={WEEKDAYS[now.getDay()] ?? ''}
          title={first ? 'Welcome!' : greeting(now.getHours())}
          action={
            <IconButton label="Settings" href={settingsHref()}>
              <IconGear />
            </IconButton>
          }
        />
        <Week s={s} now={now} first={first} />
        <Hero hero={hero} />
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
