// Solved: the win, your time, large, and under it the skills this puzzle can use. Tap one and the board goes back to that
// moment and plays it; Back returns to the win. One pink button, the way on (skills.ts's offerAfter): practice for a
// skill they needed a hint for, the lesson of one that's new to them, else a new puzzle.
// A new best has the old one struck out beside it; after a hint there's no best to beat. With Show timer off there's no
// time at all, and nothing about a best: both are still kept (usePlayGame's recordSolve).
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { skillOrder, wholeSecs, type PlayGame, type Technique } from '../../engine';
import { useSave, useSettings } from '../../save';
import { takeTitleFocus } from '../../shell/focus';
import { useFieldTop } from '../../shell/theme';
import { announce } from '../../ui/announce';
import { Board } from '../../ui/board/Board';
import { feedback } from '../../ui/feedback';
import { IconButton } from '../../ui/IconButton';
import { IconBack, IconChevron, IconClose } from '../../ui/icons';
import { motionOn } from '../../ui/motion';
import { SkillPic } from '../../ui/SkillPic';
import { useMedia } from '../../ui/useMedia';
import { Stage, StageButtons } from '../../ui/stage/Stage';
import { useWin } from '../../ui/stage/useWin';
import { StepLines } from '../learn/StepLines';
import { todayHref } from '../links';
import { SoundSwitch } from '../SoundOnce';
import { useSoundOnce } from '../useSoundOnce';
import { clock, clockWords } from './model';
import { heard, useReplay } from './replay';
import { opens, places, routeOf, why, type Route, type Use } from './route';
import { SendPuzzle } from '../dare/SendPuzzle';
import { hintedSkills, knownSkills, markOf, offerAfter, offerFor, toneOf, type Offer } from './skills';

interface Props {
  game: PlayGame;
  onNew: () => void;
}

export function PlaySolved({ game, onNew }: Props) {
  useEffect(takeTitleFocus, []);
  const save = useSave((s) => s);
  const [{ showTimer }] = useSettings();
  const { given, solution, data, skill } = game;
  // a skill's own puzzle is played with the skills taught up to it first
  const route = useMemo(
    () => routeOf(given, skill === undefined ? undefined : skillOrder(skill), solution),
    [given, skill, solution],
  );
  const givens = useMemo(() => given.map(Boolean), [given]);
  const known = knownSkills(save),
    hinted = hintedSkills(game);

  const [pick, setPick] = useState<{ use: Use; n: number } | null>(null);
  const k = pick?.use.at[pick.n] ?? null;
  const step = k === null ? undefined : route.steps[k];
  const replay = useReplay(route, k);
  const last = game.placed >= 0 ? game.placed : (data.last?.cell ?? given.lastIndexOf(0));
  const board = useRef<HTMLDivElement>(null);
  const win = useWin(board, data.b, givens, last, !step);

  // heard once each: what the skill is and where, then the number it lets in
  const opened = !!step && !places(step) && replay.beat?.at === 'open';
  const line = step ? (opened ? opens(route, step) : why(step)) : '';
  const say = pick && step ? (opened ? line : `${pick.use.name}. ${line} ${heard(step)}`) : '';
  useEffect(() => {
    if (say) announce(say);
  }, [say, k]);

  const row = useRef<HTMLDivElement>(null);
  const choose = (use: Use, tile: HTMLElement) => {
    feedback('tap');
    if (pick?.use === use) {
      setPick(null);
      return;
    }
    setPick({ use, n: 0 });
    // a tile cut off at the edge comes in whole
    const box = row.current;
    if (!box) return;
    const over = tile.offsetLeft + tile.offsetWidth + 40 - (box.scrollLeft + box.clientWidth),
      under = tile.offsetLeft - 40 - box.scrollLeft;
    const by = under < 0 ? under : Math.max(0, over);
    if (by) box.scrollBy({ left: by, behavior: motionOn() ? 'smooth' : 'auto' });
  };
  const back = () => {
    // Back goes away with the replay: the tile it was opened from takes the focus
    row.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    setPick(null);
  };
  useEffect(() => {
    if (!pick) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      row.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
      setPick(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [pick]);

  const main: Offer = pick ? offerFor(save, pick.use.t) : offerAfter(save, game, route);
  const { view } = replay;
  const met = useSoundOnce();
  // a phone's bar has no room for it beside New puzzle
  const under = useMedia('(max-width: 480px) and (orientation: portrait)');
  const sound = met && !step ? <SoundSwitch n={data.b[last]} /> : null;
  return (
    <Stage className={'play-won' + (step ? '' : ' is-solved')}>
      {step ? null : <FieldTop />}
      <div className={'stage-flood' + (step ? ' is-drained' : '')} style={win.spread} />
      <div className="ui-stage-top">
        {step ? (
          <IconButton label="Back to Solved" onClick={back}>
            <IconBack />
          </IconButton>
        ) : (
          <IconButton label="Close" href={todayHref()}>
            <IconClose />
          </IconButton>
        )}
        <div className="ui-stage-top-mid">
          {under ? null : sound}
          {step && showTimer ? <span className="play-won-top-time">{clock(game.elapsed)}</span> : null}
        </div>
        {main.href === undefined ? null : (
          <button type="button" className="ui-word-btn" onClick={onNew}>
            New puzzle
          </button>
        )}
      </div>
      {step && view ? (
        <Board
          key="board"
          ref={board}
          values={view.values}
          given={view.given}
          marks={view.marks}
          noteMarks={view.noteMarks}
          says={view.says}
          {...(view.notes ? { notes: view.notes } : {})}
          bigNotes={!!view.bigNotes}
          awake={view.awake ?? []}
          beams={view.beams ?? []}
          flash={view.flash ?? null}
          overlay={view.lines.length ? <StepLines lines={view.lines} /> : null}
          onPress={replay.next}
          label="The puzzle at this step. Pick a square for the next part."
        />
      ) : (
        <Board key="board" ref={board} {...win.board} />
      )}
      <div className="play-won-under">
        <div className="play-won-say">
          {pick && step ? (
            <div className="play-won-talk">
              <div className="play-won-talk-top">
                <h1 id="screen-title" tabIndex={-1}>
                  {pick.use.name}
                </h1>
                {pick.use.at.length > 1 ? (
                  <button
                    type="button"
                    className="play-won-again"
                    onClick={() => {
                      feedback('tap');
                      setPick({ use: pick.use, n: (pick.n + 1) % pick.use.at.length });
                    }}
                  >
                    Another one
                    <IconChevron />
                  </button>
                ) : null}
              </div>
              <p key={line}>
                <Words text={line} />
              </p>
              <p className="sr-only">{heard(step)}</p>
            </div>
          ) : (
            <>
              {showTimer ? (
                <Time game={game} />
              ) : (
                <h1 id="screen-title" tabIndex={-1}>
                  Solved
                </h1>
              )}
              {/* the coach may not know a step of a puzzle typed in or sent */}
              {route.uses.length ? <h2 className="play-won-can">This puzzle can use</h2> : null}
              {under ? sound : null}
            </>
          )}
        </div>
        <Tiles
          route={route}
          row={row}
          chosen={pick?.use ?? null}
          mark={(t) => markOf(t, known, hinted)}
          choose={choose}
        />
        <div className="play-won-go">
          {step ? null : <SendPuzzle game={game} className="ui-btn ui-btn-line ui-btn-block" />}
          <StageButtons
            main={
              main.href === undefined ? { label: main.label, onClick: onNew } : { label: main.label, href: main.href }
            }
          />
        </div>
      </div>
    </Stage>
  );
}

/** While it's mounted, the browser's bar and the strip behind the clock are green too. */
function FieldTop() {
  useFieldTop();
  return null;
}

function Time({ game }: { game: PlayGame }) {
  const { hints, was } = game.data;
  // as recordSolve saves it: a solve with any help, a hint or a number check, is never a best (Codex R7b #3)
  const helped = hints.length > 0;
  const old = typeof was === 'number' ? clock(was * 1000) : '';
  const best = !!old && !helped && wholeSecs(game.elapsed / 1000) < (was ?? 0);
  return (
    <div className="play-won-time">
      <h1
        id="screen-title"
        className="stage-time"
        tabIndex={-1}
        aria-label={`Solved in ${clockWords(game.elapsed)}${best ? `, beating ${clockWords((was ?? 0) * 1000)}` : ''}`}
      >
        {clock(game.elapsed)}
        {best ? <span className="stage-time-old">{old}</span> : null}
      </h1>
      {/* only a level's puzzle has best times */}
      {game.skill !== undefined || game.extra !== undefined ? null : helped ? (
        <p>No best time with a hint.</p>
      ) : best ? (
        <p>New best</p>
      ) : old ? (
        <p>Best {old}</p>
      ) : null}
    </div>
  );
}

interface TilesProps {
  route: Route;
  row: RefObject<HTMLDivElement | null>;
  chosen: Use | null;
  mark: (t: Technique) => ReturnType<typeof markOf>;
  choose: (use: Use, tile: HTMLElement) => void;
}
/** One more row of squares under the board: the skills, the hardest first. */
function Tiles({ route, row, chosen, mark, choose }: TilesProps) {
  return (
    <div className="play-won-row" ref={row} role="group" aria-label="This puzzle can use">
      {route.uses.map((use, n) => {
        const says = mark(use.t);
        return (
          <button
            key={use.name}
            type="button"
            className={'play-won-tile' + (says === 'New' ? ' is-new' : '') + (says ? ' is-marked' : '')}
            style={{ ...toneOf(use.t), '--k': n } as CSSProperties}
            aria-pressed={chosen === use}
            onClick={(e) => {
              choose(use, e.currentTarget);
            }}
          >
            <SkillPic t={use.t} />
            <b>{use.name}</b>
            {says ? <small>{says}</small> : null}
          </button>
        );
      })}
    </div>
  );
}

/** A square named in the words looks as it does on the board. */
function Words({ text }: { text: string }): ReactNode {
  return text.split(/(the pink squares?|circles|diamonds)/).map((w, i) =>
    i % 2 ? (
      <span key={i} className={w === 'circles' ? 'play-w-circle' : w === 'diamonds' ? 'play-w-diamond' : 'play-w-open'}>
        {w}
      </span>
    ) : (
      w
    ),
  );
}
