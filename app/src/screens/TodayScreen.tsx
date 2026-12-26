// Today is a row: the run of days as a headline over three day squares, then what's next with its one pink button, then
// the rest of today as rows. When everything's done, nothing is left open, so nothing is pink: the run shows as a board,
// a square a day, and what's next joins the rows.
import { useEffect, useState, type CSSProperties } from 'react';
import { S, SEE_LEAST } from '../engine';
import {
  getSaveStore,
  keepFriendSolve,
  localDay,
  readExtra,
  readExtraName,
  setTurn,
  useSave,
  useSaveActions,
  useSaveStatus,
  type SaveV1,
} from '../save';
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
import { useToast } from '../ui/useToast';
import { idOf, nameOf } from './learn/model';
import { introHref, keepHref, playHref, seeHref, settingsHref, spotHref } from './links';
import { bestFriend, dareHref, firstSolve, timeOf } from './dare/dareModel';
import { Name } from './dare/Name';
import { dayName, loadDay } from './play/extraPuzzle';
import { doneWords, startNewPuzzle } from './play/model';
import { useOpen, useOpenPuzzle, type Place } from './play/openPuzzle';
import { useStartExtra } from './play/useStartExtra';
import {
  dayBoards,
  dayRun,
  DAYS_ON_BOARD,
  SEE_NAME,
  heroOf,
  listOf,
  seeSkillsOf,
  turnOf,
  type DayRun,
  type HeroView,
  type TodayItem,
} from './today/todayModel';
import { useTodayClock } from './today/useTodayClock';
import './TodayScreen.css';

// the day Today was last seen still open: coming back with it done, today's number falls into its square
let seenOpen = '';

/** Opens the puzzle itself (C21): the one left in that place, or a new one there, the way Play was last set. */
function usePuzzle(): (at: Place, open: boolean) => void {
  const go = useOpen();
  const { canSave } = useSaveStatus();
  const mode = useSave((s) => s.play.mode);
  return (at, open) => {
    if (!canSave) navigate('play');
    else go(at, open || typeof at !== 'number' ? undefined : startNewPuzzle(at, mode));
  };
}

function Days({ run, now, hero, left }: { run: DayRun; now: Date; hero: HeroView; left: Place | undefined }) {
  const puzzle = usePuzzle();
  const key = localDay(now);
  const [falls] = useState(run.done && seenOpen === key);
  useEffect(() => {
    seenOpen = run.done ? '' : key;
  }, [run.done, key]);
  // tapping today's square goes where today can be filled: a puzzle left open, or what's next
  const next = heroNext(hero);
  return (
    // one size for all three, from the longest number: 8, 9, 10
    <ol className="today-row" data-digits={String(run.squares.at(-1)?.day).length} aria-label="Your days">
      {run.squares.map(({ day, name, state }, i) => {
        const inside = (
          <>
            <span className="today-num" aria-hidden="true">
              {day}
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
    case 'see':
      return { name: 'Every skill mastered', button: SEE_NAME, href: seeHref(), say: SEE_NAME };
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

function PuzzleItem({ name, at, open }: { name: string; at: Place; open: boolean }) {
  const puzzle = usePuzzle();
  const left = useOpenPuzzle(at);
  return (
    <ItemRow
      title={name}
      note={open ? left?.done : undefined}
      onClick={() => {
        puzzle(at, open);
      }}
    />
  );
}
/** The same puzzle for everyone on this date. A day that's missed leaves nothing; one left open waits with the others. */
function DayPuzzle({ day }: { day: string }) {
  const { canSave } = useSaveStatus();
  const toast = useToast();
  const { start, asking } = useStartExtra();
  const open = useOpen();
  const { update } = useSaveActions();
  const save = useSave((s) => s);
  const [name, setName] = useState(() => dayName(day));
  useEffect(() => {
    let live = true;
    loadDay(day).then(
      (x) => {
        if (live) setName(x);
      },
      () => {
        /* the row does without how far it is; opening the puzzle asks again */
      },
    );
    return () => {
      live = false;
    };
  }, [day]);
  const p = name === null ? null : readExtra(save, name);
  const given = name === null ? [] : Array.from(readExtraName(name)?.given ?? '', Number);
  const done = !!p?.game?.data.finished;
  // a friend's time waits here until midnight; of several, the one to beat. Yours beside it is your first
  const friend = bestFriend(save, given);
  const you = friend && done ? firstSolve(save, given, day) : undefined;
  const note = friend ? (
    <>
      {friend.name ? <Name name={friend.name} /> : you ? 'them' : null} {timeOf(friend.secs)}
      {you ? `, you ${timeOf(you.secs)}` : null}
    </>
  ) : done ? (
    'done today'
  ) : p ? (
    doneWords(p.game?.data.b ?? given, given)
  ) : undefined;
  return (
    <>
      <ItemRow
        title="Puzzle of the day"
        note={note}
        onClick={() => {
          if (!canSave) navigate('play');
          else
            loadDay(day).then(
              (x) => {
                if (friend) update(keepFriendSolve(friend));
                // solved: back to its ending
                if (readExtra(getSaveStore().get(), x)?.game?.data.finished) open({ x });
                else if (friend && !p) window.location.hash = dareHref(given, { day, by: '', solves: [friend] });
                else start({ name: x, kind: 'day' });
              },
              () => toast('Couldn’t load your puzzle. Check your connection and try again.'),
            );
        }}
      />
      {asking}
    </>
  );
}
const Item = ({ item }: { item: TodayItem }) =>
  item.puzzle ? (
    <PuzzleItem name={item.name} at={item.puzzle.at} open={item.puzzle.open} />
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
    <ItemRow
      title={item.name}
      note={item.note}
      href={item.k === 'see' ? seeHref() : item.t === undefined ? keepHref() : spotHref(idOf(item.t))}
    />
  );

/**
 * The mix and "What do you see?" take turns: today's is remembered, so it stays today's and the other has the next. A
 * tab nobody is looking at takes none; back in front, it takes the day it is by then.
 */
function useTurn(s: SaveV1, now: Date) {
  const { canSave } = useSaveStatus();
  const { update } = useSaveActions();
  const ready = seeSkillsOf(s).size >= SEE_LEAST;
  const day = localDay(now);
  useEffect(() => {
    if (!canSave || !ready) return;
    const take = () => {
      if (document.visibilityState !== 'visible') return;
      const at = new Date();
      update((x) => setTurn(turnOf(x, at), at)(x));
    };
    take();
    document.addEventListener('visibilitychange', take);
    return () => {
      document.removeEventListener('visibilitychange', take);
    };
  }, [canSave, ready, day, update]);
}

export default function TodayScreen() {
  const s = useSave((x) => x);
  const now = useTodayClock();
  const run = dayRun(s, now);
  const hero = heroOf(s, now);
  const { items, allDone } = listOf(s, hero, now);
  const next = heroNext(hero);
  useFieldTop();
  useEffect(takeTitleFocus, []);
  useTurn(s, now);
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
        <Days run={run} now={now} hero={hero} left={rows.find((r) => r.puzzle?.open)?.puzzle?.at} />
      </header>
      <div className="today-rest">
        {allDone ? <DayBoard day={run.day} /> : <Next hero={hero} />}
        {rows.length ? (
          <nav className="today-list" aria-label="More for today">
            {allDone && hero.k !== 'play' ? (
              <ItemRow title={hero.k === 'lesson' ? next.name : next.button} href={next.href} />
            ) : null}
            <DayPuzzle key={localDay(now)} day={localDay(now)} />
            {rows.map((r) => (
              <Item key={r.k} item={r} />
            ))}
          </nav>
        ) : null}
      </div>
    </div>
  );
}
