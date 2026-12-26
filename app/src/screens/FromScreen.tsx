// A puzzle's link, #/from/<code>, with a dare after it or without: the whole puzzle, what there is to beat, and one button.
// A link can be from anywhere, so its numbers are checked as a damaged save's are, and nothing is started until Play this
// puzzle. It then joins the ones left open on Play, and ends none of them.
// A link with both times, or one for a puzzle solved here before, opens on the ending instead (dare/LinkEnds.tsx).
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  oneAnswer,
  readBoard,
  readDare,
  readPuzzleCode,
  rememberPuzzle,
  runSliced,
  type Board as Numbers,
  type Dare,
} from '../engine';
import {
  getSaveStore,
  keepFriendSolve,
  localDay,
  puzzleKey,
  readExtra,
  useSave,
  useSaveActions,
  useSaveStatus,
  wasDropped,
  type ExtraKind,
} from '../save';
import { takeTitleFocus } from '../shell/focus';
import { closeBack, navigate, useRoute } from '../shell/router';
import { useFieldTop } from '../shell/theme';
import { Board } from '../ui/board/Board';
import { Button, LinkButton } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { IconClose } from '../ui/icons';
import { StageTop } from '../ui/ScreenHeader';
import { Stage } from '../ui/stage/Stage';
import { hintsUsed, timeOf, timeWords } from './dare/dareModel';
import { LinkEnd } from './dare/LinkEnds';
import { Name } from './dare/Name';
import { introHref, playHref, welcomeHref } from './links';
import { CANT_EXPLAIN, codeInLink, extraInText, extraTitle, levelWords, loadDay } from './play/extraPuzzle';
import { useStartExtra } from './play/useStartExtra';
import { setClosedLink } from './visit';
import './FromScreen.css';

const NOTHING: Dare = { day: null, by: '', solves: [] };
/** A day's numbers are a download: with no connection the puzzle opens as any other, soon. */
const DAY_MS = 3000;
/** The day's name for it, when these really are that day's numbers. */
const dayCheck = (day: string, code: string): Promise<string | null> =>
  Promise.race([
    loadDay(day).then(
      (name) => (name.endsWith('.' + code) ? name : null),
      () => null,
    ),
    new Promise<null>((r) => {
      window.setTimeout(() => {
        r(null);
      }, DAY_MS);
    }),
  ]);

export default function FromScreen() {
  const { rest } = useRoute();
  const code = codeInLink(rest[0]);
  const piece = rest[1] ?? '';
  const text = useMemo(() => readPuzzleCode(code), [code]);
  const [checked, setChecked] = useState<{ at: string; solution: Numbers | null; dare: Dare; name: string } | null>(
    null,
  );
  const at = `${code}/${piece}`;
  useEffect(() => {
    if (!text) return;
    const stop = new AbortController();
    const given = readBoard(text);
    // a piece that isn't whole: only the puzzle
    const dare = readDare(code, piece, given.filter((n) => !n).length) ?? NOTHING;
    void Promise.all([
      runSliced(oneAnswer(given), { signal: stop.signal }),
      dare.day ? dayCheck(dare.day, code) : Promise.resolve(null),
    ]).then(([solution, day]) => {
      if (stop.signal.aborted) return;
      if (solution) rememberPuzzle(text, { given, solution });
      setChecked({ at, solution, dare: { ...dare, day: day && dare.day }, name: day ?? code });
    });
    return () => {
      stop.abort();
    };
  }, [text, code, piece, at]);
  if (!text) return <Broken />;
  // a few milliseconds
  if (checked?.at !== at) return <Stage className="from">{null}</Stage>;
  const { solution, dare, name } = checked;
  if (!solution) return <Broken />;
  const link = { name, given: readBoard(text), dare };
  return (
    <LinkEnd key={at} {...link} solution={solution}>
      <Whole {...link} />
    </LinkEnd>
  );
}

function Leave({ onClick, action }: { onClick: () => void; action?: ReactNode }) {
  return (
    <StageTop
      leading={
        <IconButton label="Close" onClick={onClick}>
          <IconClose />
        </IconButton>
      }
      action={action}
    />
  );
}

function Whole({ name, given, dare }: { name: string; given: Numbers; dare: Dare }) {
  // a try at it was dropped: there's no race left in it
  const dropped = useSave((s) => wasDropped(s, puzzleKey(given)));
  const theirs = dare.solves[0];
  const them = dropped ? undefined : theirs;
  useFieldTop(true, them ? 'open' : 'field');
  useEffect(takeTitleFocus, []);
  const { canSave } = useSaveStatus();
  const { update } = useSaveActions();
  const knows = useSave((s) => s.app.welcomed);
  const here = readExtra(
    useSave((s) => s),
    name,
  );
  const level = useMemo(() => levelWords(given), [given]);
  const { start, asking } = useStartExtra();
  const by = theirs?.name ?? dare.by;
  const kind: ExtraKind = dare.day ? 'day' : 'sent';
  const friend = useMemo(() => (theirs ? { ...theirs, puzzle: puzzleKey(given) } : null), [theirs, given]);
  // the day's waits on Today, opened or not
  const waits = !!friend && dare.day === localDay(new Date());
  useEffect(() => {
    if (waits && getSaveStore().getStatus().canSave) update(keepFriendSolve(friend));
  }, [waits, friend, update]);
  const close = () => {
    if (knows) {
      closeBack('play');
      return;
    }
    setClosedLink({ name, kind, given, by, friend });
    navigate('welcome');
  };
  const time = them ? timeOf(them.secs) : '';
  return (
    <Stage className={'from' + (them ? ' is-dare' : '')}>
      <div className="from-top ui-field">
        <Leave
          onClick={close}
          action={
            dare.day && them ? <span className="from-day">{extraTitle({ kind, day: dare.day })}</span> : undefined
          }
        />
        <h1 id="screen-title" className="from-title" tabIndex={-1}>
          {them ? (
            <>
              <span>
                Beat {by ? <Name name={by} /> : null}
                {by ? '’s ' : null}
              </span>
              <span
                className="from-time"
                data-long={time.length === 5 || undefined}
                data-hours={time.length > 5 || undefined}
              >
                <span aria-hidden="true">{time}</span>
                <span className="sr-only">{timeWords(them.secs)}</span>
              </span>
            </>
          ) : (
            <>
              {by ? <Name name={by} /> : 'Someone'} sent you{' '}
              {dare.day ? extraInText({ kind, day: dare.day }) : (level ?? 'a puzzle')}
            </>
          )}
        </h1>
        {them?.hints ? (
          <p className="from-hint">
            {by ? <Name name={by} /> : 'They'} {hintsUsed(them)}
          </p>
        ) : null}
      </div>
      <div className="from-board">
        <Board values={given} given={given.map(Boolean)} readOnly label="The puzzle" />
      </div>
      <div className="from-foot">
        {level ? null : <p>{CANT_EXPLAIN}</p>}
        <Button
          disabled={!canSave}
          onClick={() => {
            start({ name, kind, friend, replace: true });
          }}
        >
          {here && !here.game?.data.finished ? 'Keep playing' : 'Play this puzzle'}
        </Button>
        {/* someone who has never opened Gridschool may not know the rules */}
        {knows ? null : (
          <LinkButton variant="quiet" href={introHref(1)}>
            Learn how sudoku works
          </LinkButton>
        )}
      </div>
      {asking}
    </Stage>
  );
}
function Broken() {
  useEffect(takeTitleFocus, []);
  const welcomed = useSave((s) => s.app.welcomed);
  return (
    <Stage className="from is-broken">
      <div className="from-top">
        <Leave
          onClick={() => {
            navigate(welcomed ? 'play' : 'welcome');
          }}
        />
      </div>
      <div className="from-broken">
        <h1 id="screen-title" className="from-title" tabIndex={-1}>
          This link doesn’t work
        </h1>
        <p>Ask for it again, or copy all of it.</p>
      </div>
      <div className="from-foot">
        <LinkButton href={welcomed ? playHref() : welcomeHref()}>
          {welcomed ? 'Go to Play' : 'Open Gridschool'}
        </LinkButton>
      </div>
    </Stage>
  );
}
