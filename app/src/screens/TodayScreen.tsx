// Today is a row: the run of days as a headline over three day squares, then what's next with its one pink button, then
// the rest of today as rows. When everything's done, nothing is left open, so nothing is pink: the run shows as a board,
// a square a day, and what's next joins the rows.
import { useEffect, useState, type CSSProperties } from 'react';
import { S } from '../engine';
import { localDay, useSave, useSaveActions, useSaveStatus } from '../save';
import { takeTitleFocus } from '../shell/focus';
import { navigate } from '../shell/router';
import { useFieldTop } from '../shell/theme';
import { LinkButton } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { IconGear } from '../ui/icons';
import { Parts } from '../ui/Progress';
import { ItemRow } from '../ui/Rows';
import { BrandTop } from '../ui/ScreenHeader';
import { SkillPic } from '../ui/SkillPic';
import { idOf, nameOf } from './learn/model';
import { introHref, keepHref, playHref, settingsHref, spotHref } from './links';
import { openPuzzle } from './play/intent';
import { chooseLevel, startNewPuzzle, type LevelIndex } from './play/model';
import { useOpenPuzzle } from './play/openPuzzle';
import {
  dayBoards,
  dayRun,
  DAYS_ON_BOARD,
  heroOf,
  listOf,
  type DayRun,
  type HeroView,
  type TodayItem,
} from './today/todayModel';
import { useTodayClock } from './today/useTodayClock';
import './TodayScreen.css';

// the day Today was last seen still open: coming back with it done, today's number falls into its square
let seenOpen = '';

/** Opens the puzzle itself (C21): the one left at that difficulty, or a new one there, the way Play was last set. */
function usePuzzle(): (level: LevelIndex, open: boolean) => void {
  const { update } = useSaveActions();
  const { canSave } = useSaveStatus();
  const mode = useSave((s) => s.play.mode);
  return (level, open) => {
    if (!canSave) {
      navigate('play');
      return;
    }
    if (!update(open ? chooseLevel(level) : startNewPuzzle(level, mode))) return;
    openPuzzle('resume');
    navigate('play', 'game');
  };
}

function Days({ run, now, hero, left }: { run: DayRun; now: Date; hero: HeroView; left: LevelIndex | undefined }) {
  const puzzle = usePuzzle();
  const key = localDay(now);
  const [falls] = useState(run.done && seenOpen === key);
  useEffect(() => {
    seenOpen = run.done ? '' : key;
  }, [run.done, key]);
  // tapping today's square goes where today can be filled: a puzzle left open, or what's next
  const next = heroNext(hero);
  return (
    <ol className="today-row" aria-label="Your days">
      {run.squares.map(({ day, n, name, state }, i) => {
        const inside = (
          <>
            <span className="today-num" aria-hidden="true">
              {n}
            </span>
            <span className="today-name">{name}</span>
            <span className="sr-only">
              , day {day}
              {state === 'done' ? ', done' : state === 'later' ? ', still to come' : ', not done yet. '}
              {state === 'open' ? (left !== undefined ? 'Keep playing your puzzle' : next.say) : null}
            </span>
          </>
        );
        const props = {
          className:
            `today-sq is-${state}` +
            (falls ? (state === 'done' && name === 'Today' ? ' is-filling' : '') : ' enter-row'),
          style: { '--k': 2 - i } as CSSProperties,
        };
        return (
          <li key={day}>
            {state !== 'open' ? (
              <div {...props}>{inside}</div>
            ) : left !== undefined ? (
              <button
                type="button"
                {...props}
                onClick={() => {
                  puzzle(left, true);
                }}
              >
                {inside}
              </button>
            ) : (
              <a {...props} href={next.href}>
                {inside}
              </a>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** What's next: its name, its button and where that goes. `say` is the button with its name, for a screen reader. */
function heroNext(hero: HeroView): { name: string; button: string; href: string; say: string } {
  switch (hero.k) {
    case 'intro':
      return { name: 'How sudoku works', button: 'Start lesson', href: introHref(1), say: 'Start How sudoku works' };
    case 'keep':
      return {
        name: 'Every skill mastered',
        button: 'Spot a mix of skills',
        href: keepHref(),
        say: 'Spot a mix of skills',
      };
    case 'play':
      return { name: 'Every skill mastered', button: 'Play a puzzle', href: playHref(), say: 'Play a puzzle' };
    case 'lesson':
      return {
        name: nameOf(hero.t),
        button: hero.action,
        href: hero.href,
        say: `${hero.action}: ${nameOf(hero.t)}`,
      };
  }
}

function Next({ hero }: { hero: HeroView }) {
  const { name, button, href } = heroNext(hero);
  const first = hero.k === 'intro';
  const t = hero.k === 'lesson' ? hero.t : first ? 'intro' : S.TOGETHER;
  return (
    <section className={'today-next' + (first ? ' is-first' : '')} aria-labelledby="today-next-title">
      <div className="today-head">
        <h2 id="today-next-title">{name}</h2>
        <SkillPic t={t} {...(hero.k === 'lesson' ? { draws: 'loops' as const } : {})} />
      </div>
      {hero.k === 'lesson' ? <Parts parts={hero.parts} /> : null}
      <LinkButton className="today-go" href={href} aria-describedby="today-next-title">
        {button}
      </LinkButton>
    </section>
  );
}

/** The run as a sudoku board, a square a day. Day 82 starts a new one, and the full ones stay under it, small. */
function DayBoard({ day }: { day: number }) {
  const { filled, full } = dayBoards(day);
  return (
    <>
      <div
        className="today-board"
        role="img"
        aria-label={`${String(filled)} of ${String(DAYS_ON_BOARD)} days on this board`}
      >
        {Array.from({ length: DAYS_ON_BOARD }, (_, i) => (
          <i key={i} className={i < filled ? 'is-on' : undefined} style={{ '--k': Math.min(i, 30) } as CSSProperties} />
        ))}
      </div>
      {full ? (
        <div
          className="today-boards"
          role="img"
          aria-label={`${String(full)} full ${full === 1 ? 'board' : 'boards'} before it`}
        >
          {Array.from({ length: full }, (_, k) => (
            <i key={k} />
          ))}
        </div>
      ) : null}
    </>
  );
}

function PuzzleItem({ name, level, open }: { name: string; level: LevelIndex; open: boolean }) {
  const puzzle = usePuzzle();
  const left = useOpenPuzzle(level);
  return (
    <ItemRow
      title={name}
      note={open ? left?.done : undefined}
      onClick={() => {
        puzzle(level, open);
      }}
    />
  );
}
const Item = ({ item }: { item: TodayItem }) =>
  item.puzzle ? (
    <PuzzleItem name={item.name} level={item.puzzle.level} open={item.puzzle.open} />
  ) : item.k === 'back' && item.t !== undefined ? (
    <ItemRow
      title={item.name}
      note={
        <>
          <span className="sr-only">last practiced </span>
          {item.note}
        </>
      }
      pic={item.t}
      href={spotHref(idOf(item.t))}
    />
  ) : (
    <ItemRow title={item.name} note={item.note} href={item.t === undefined ? keepHref() : spotHref(idOf(item.t))} />
  );

export default function TodayScreen() {
  const s = useSave((x) => x);
  const now = useTodayClock();
  const run = dayRun(s, now);
  const hero = heroOf(s);
  const { items, allDone } = listOf(s, hero, now);
  const next = heroNext(hero);
  useFieldTop();
  useEffect(takeTitleFocus, []);
  // someone who doesn't know the rules yet has one thing to do
  const rows = hero.k === 'intro' ? [] : items;
  return (
    <div className="today">
      <header className="today-top ui-field">
        <BrandTop>
          <IconButton label="Settings" href={settingsHref()}>
            <IconGear />
          </IconButton>
        </BrandTop>
        <h1 id="screen-title" className="today-title" tabIndex={-1}>
          {run.title}
        </h1>
        <Days run={run} now={now} hero={hero} left={rows.find((r) => r.puzzle?.open)?.puzzle?.level} />
      </header>
      <div className="today-rest">
        {allDone ? <DayBoard day={run.day} /> : <Next hero={hero} />}
        {rows.length ? (
          <nav className="today-list" aria-label="More for today">
            {allDone && hero.k !== 'play' ? (
              <ItemRow title={hero.k === 'lesson' ? next.name : next.button} href={next.href} />
            ) : null}
            {rows.map((r) => (
              <Item key={r.k} item={r} />
            ))}
          </nav>
        ) : null}
      </div>
    </div>
  );
}
