// Play is a column: a puzzle for the newest skill you've learned, then the four levels, one under another. The chosen one's
// square grows into a box and the top of its next puzzle deals itself out beside it. A level whose puzzles can use skills
// you haven't learned wears its own dark tone, and can still be started. Before a skill is learned there's no row for one.
// Puzzles left open come first, each with a small picture of its board, in one strip to swipe: ten take the height of one.
// A level keeps one puzzle at a time, and so do the skills together, so starting over one asks first; those typed in, sent
// or of the day never end another. With any open, both parts draw in (Play.css, .play-open), so the new puzzle's button
// still shows above the tab bar.
// The small x on a board's picture quits that puzzle: at once with nothing of yours on it, else it asks first.
import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from 'react';
import { LEVEL_SKILLS, type Technique } from '../../engine';
import { numWord } from '../../engine/words';
import {
  getSaveStore,
  offerSkill,
  skillOffered,
  useSave,
  useSaveActions,
  useSaveStatus,
  useSettings,
  type PlayMode,
  type Recipe,
} from '../../save';
import { announce } from '../../ui/announce';
import { Button } from '../../ui/Button';
import { guardDoubleTap } from '../../ui/guard';
import { IconClose } from '../../ui/icons';
import { easing, motionOn } from '../../ui/motion';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { Segmented } from '../../ui/Switch';
import { SkillPic } from '../../ui/SkillPic';
import { useRadio } from '../../ui/useRadio';
import { useToast } from '../../ui/useToast';
import { idOf, nameInText, nameOf } from '../learn/model';
import { openPuzzles } from '../today/todayModel';
import { clock, clockWords, levelName, LEVELS, startNewPuzzle, type LevelIndex } from './model';
import { AskNew } from './AskNew';
import { AskQuit } from './AskQuit';
import {
  isExtra,
  nameOfPlace,
  placeInText,
  placeKey,
  quitPlace,
  useGiven,
  useOpen,
  useOpenPuzzle,
  type Place,
} from './openPuzzle';
import { manyOf, newestSkill, newSkillPuzzle, nextOf, useNextSkillPuzzle } from './skillPuzzle';
import { knownSkills } from './skills';
import { typeHref } from '../links';
import { OtherTab } from '../OtherTab';

const HOW: { value: PlayMode; label: string }[] = [
  { value: 'coach', label: 'With a coach' },
  { value: 'free', label: 'On my own' },
];
const ALL: readonly LevelIndex[] = [0, 1, 2, 3];
/** What a new puzzle can be started for here. */
type Pick = LevelIndex | 'skill';

/** A puzzle's first numbers; null until they're here. */
type Given = readonly number[] | null;

/** A puzzle left open: its board, small, with your numbers green, then how far it is. */
function Resume({
  at,
  onOpen,
  onQuit,
}: {
  at: Place;
  onOpen: () => void;
  onQuit: (given: Given, ask: boolean) => void;
}) {
  const left = useOpenPuzzle(at);
  const name = useSave((s) => nameOfPlace(s, at));
  const inText = useSave((s) => placeInText(s, at));
  const [{ showTimer }] = useSettings();
  const { canSave } = useSaveStatus();
  const id = useId();
  if (!left) return null;
  const { board, given, done, elapsed, yours } = left;
  const quit = (e: MouseEvent) => {
    // the next puzzle slides in under the finger, and its x with it
    guardDoubleTap(e);
    onQuit(given, yours);
  };
  return (
    <section className="play-resume" aria-labelledby={id} data-place={placeKey(at)}>
      <div className="play-resume-row">
        <div className="play-mini" aria-hidden="true">
          {board.map((n, i) => (
            <i key={i} className={n && given && !given[i] ? 'is-mine' : undefined}>
              {n || null}
            </i>
          ))}
        </div>
        <div className="play-resume-side">
          <h2 id={id} className={isExtra(at) ? 'is-long' : undefined}>
            {name}
          </h2>
          <div className="play-resume-facts">
            {done || !showTimer ? <p>{done}</p> : null}
            {showTimer ? (
              <p>
                <span aria-hidden="true">{clock(elapsed)}</span>
                <span className="sr-only">{clockWords(elapsed)}</span>
              </p>
            ) : null}
          </div>
          <Button onClick={onOpen} aria-describedby={id}>
            Keep playing
          </Button>
        </div>
        <button type="button" className="play-quit" aria-label={`Quit ${inText}`} disabled={!canSave} onClick={quit}>
          <span>
            <IconClose />
          </span>
        </button>
      </div>
    </section>
  );
}

/** The puzzles left open. When one is quit, the rest slide over into its room. */
function Strip({ left, onOpen }: { left: readonly Place[]; onOpen: (at: Place) => void }) {
  const { update } = useSaveActions();
  // the change a yes makes: it quits the puzzle that was asked about
  const [asking, setAsking] = useState<{ at: Place; change: Recipe } | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  // as one is quit: where each one was, and which place it had
  const was = useRef<Map<string, number> | null>(null);
  const gone = useRef<number | null>(null);
  const all = () => [...(strip.current?.querySelectorAll<HTMLElement>('.play-resume') ?? [])];
  const keys = left.map(placeKey).join(' ');
  useLayoutEffect(() => {
    const x = was.current;
    was.current = null;
    if (!x || !motionOn()) return;
    for (const el of all()) {
      const from = (x.get(el.dataset.place ?? '') ?? 0) - el.getBoundingClientRect().left;
      if (from && typeof el.animate === 'function')
        el.animate([{ transform: `translateX(${String(from)}px)` }, { transform: 'none' }], {
          duration: 400,
          easing: easing('--glide'),
        });
    }
  }, [keys]);
  // to the one that took its place; to the title once there's none. Not before the question has closed: until then the
  // page is inert (Dialog) and takes no focus
  useEffect(() => {
    const at = gone.current;
    gone.current = null;
    if (at === null) return;
    const now = all();
    const next = now[Math.min(at, now.length - 1)];
    (next?.querySelector<HTMLElement>('.ui-btn') ?? document.getElementById('screen-title'))?.focus({
      preventScroll: true,
    });
  }, [keys]);
  const quit = (at: Place, change: Recipe) => {
    const s = getSaveStore().get();
    const name = placeInText(s, at);
    was.current = new Map(all().map((el) => [el.dataset.place ?? '', el.getBoundingClientRect().left]));
    gone.current = left.findIndex((p) => placeKey(p) === placeKey(at));
    if (update(change) && getSaveStore().get() !== s) announce(`Quit ${name}.`);
    else was.current = gone.current = null;
  };
  return (
    <>
      {left.length ? (
        <>
          <div
            ref={strip}
            className={'play-strip' + (left.length > 1 ? ' is-many' : '')}
            {...(left.length > 1 ? { role: 'group', 'aria-label': 'Puzzles left open' } : {})}
          >
            {left.map((at) => (
              <Resume
                key={placeKey(at)}
                at={at}
                onOpen={() => {
                  onOpen(at);
                }}
                onQuit={(given, ask) => {
                  const change = quitPlace(getSaveStore().get(), at, given);
                  if (ask) setAsking({ at, change });
                  else quit(at, change);
                }}
              />
            ))}
          </div>
          <h2 className="play-new">New puzzle</h2>
        </>
      ) : null}
      <AskQuit
        at={asking?.at ?? null}
        onClose={() => {
          setAsking(null);
        }}
        onKeep={() => {
          if (asking) onOpen(asking.at);
        }}
        onQuit={() => {
          if (asking) quit(asking.at, asking.change);
        }}
      />
    </>
  );
}

/** The top of the next puzzle: its first three rows, from the fourth column on; `whole` with a puzzle open, when its box
 *  is smaller. */
function Deal({ given, whole }: { given: readonly number[] | null; whole: boolean }) {
  const squares = [0, 1, 2].flatMap((r) =>
    (whole ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : [3, 4, 5, 6, 7, 8]).map((c) => given?.[r * 9 + c] ?? 0),
  );
  return (
    <span className="play-deal" aria-hidden="true">
      {squares.map((n, i) => (
        <i key={i}>
          {n ? <span style={{ '--k': squares.slice(0, i).filter(Boolean).length } as CSSProperties}>{n}</span> : null}
        </i>
      ))}
    </span>
  );
}

function LevelDeal({ L, whole }: { L: LevelIndex; whole: boolean }) {
  const next = useSave((s) => s.play.n[L] ?? 0);
  return <Deal given={useGiven(L, next)} whole={whole} />;
}
function SkillDeal({ t, whole }: { t: Technique; whole: boolean }) {
  const next = useSave((s) => nextOf(s, t));
  return <Deal given={useNextSkillPuzzle(t, next)} whole={whole} />;
}

interface ColumnProps {
  /** the newest skill that has puzzles, for the top row */
  skill: Technique | null;
  value: Pick;
  onChange: (at: Pick) => void;
  whole: boolean;
}
function Column({ skill, value, onChange, whole }: ColumnProps) {
  // best times come from solves without a hint (P3, P4)
  const best = useSave((s) => s.stats.best);
  const known = knownSkills(useSave((s) => s));
  const [{ showTimer }] = useSettings();
  const { onKeyDown, bind } = useRadio<Pick>(skill === null ? ALL : ['skill', ...ALL], value, onChange);
  return (
    <div
      className={'play-column' + (skill === null ? '' : ' has-skill')}
      role="radiogroup"
      aria-label={skill === null ? 'Level' : 'Skill or level'}
      onKeyDown={onKeyDown}
    >
      {skill === null ? null : (
        <button className="play-level" {...bind('skill')} aria-label={`Uses ${nameInText(skill)}`}>
          <span className="play-level-num enter-col" style={{ '--k': 4 } as CSSProperties}>
            <SkillPic t={skill} />
            {value === 'skill' && !whole ? <em>{nameOf(skill)}</em> : null}
          </span>
          {value === 'skill' ? (
            <SkillDeal t={skill} whole={whole} />
          ) : (
            <span className="play-level-side">
              <b>Uses {nameInText(skill)}</b>
            </span>
          )}
        </button>
      )}
      {ALL.map((L) => {
        const time = showTimer ? (best[L] ?? null) : null;
        const name = levelName(L);
        const ahead = (LEVEL_SKILLS[L] ?? []).filter((t) => !known.has(t)).length;
        return (
          <button
            key={L}
            className={'play-level' + (ahead ? ' is-ahead' : '')}
            style={
              ahead
                ? ({ '--lv': `var(--d${String(L + 1)})`, '--lvi': `var(--d${String(L + 1)}i)` } as CSSProperties)
                : undefined
            }
            {...bind(L)}
            aria-label={[
              name,
              // seen as the dark square: how far ahead the level is
              ...(ahead ? [`can use ${numWord(ahead)} ${ahead === 1 ? 'skill' : 'skills'} you haven’t learned`] : []),
              ...(time === null ? [] : [`best time ${clockWords(time * 1000)}`]),
            ].join(', ')}
          >
            <span className="play-level-num enter-col" style={{ '--k': 3 - L } as CSSProperties}>
              <b>{L + 1}</b>
            </span>
            {L === value ? (
              <LevelDeal L={L} whole={whole} />
            ) : (
              <span className="play-level-side">
                <b>{name}</b>
                {time === null ? null : <small>{clock(time * 1000)}</small>}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function PlaySetup() {
  const { canSave } = useSaveStatus();
  const save = useSave((s) => s);
  const toast = useToast();
  const skill = newestSkill(save);
  // the level played last; a newly learned skill's puzzle, the first time only (I2)
  const [pick, setPick] = useState<Pick>(skill === null || skillOffered(save, idOf(skill)) ? save.play.level : 'skill');
  const { update } = useSaveActions();
  const [first] = useState(pick === 'skill' ? skill : null);
  const offered = useEffectEvent(() => {
    if (skill !== null && canSave && (pick === 'skill' || first === skill)) update(offerSkill(idOf(skill)));
  });
  // again once this tab can save: it was picked before that
  useEffect(() => {
    offered();
  }, [canSave]);
  const [how, setHow] = useState<PlayMode>(save.play.mode);
  const [asking, setAsking] = useState(false);
  const picked = useOpenPuzzle(pick);
  const pickedName = nameOfPlace(save, pick);
  // the one played last first
  const left = openPuzzles(save);
  const open = useOpen();

  const start = () => {
    if (pick !== 'skill') open(pick, startNewPuzzle(pick, how));
    else if (skill !== null)
      newSkillPuzzle(save, skill, how).then(
        (change) => open('skill', change),
        () => toast('Couldn’t load your puzzle. Check your connection and try again.'),
      );
  };
  return (
    <div className={left.length ? 'play play-open' : 'play'}>
      <ScreenHeader
        title="Play"
        action={
          <a className="play-type" href={typeHref()}>
            Type in a puzzle
          </a>
        }
      />
      <OtherTab className="play-other-tab" />
      <Strip left={left} onOpen={open} />
      <Column skill={skill} value={pick} onChange={setPick} whole={left.length > 0} />
      <div className="play-foot">
        <Segmented label="Help" choices={HOW} value={how} onChange={setHow} />
        <Button
          className="play-go"
          variant={left.length ? 'quiet' : 'main'}
          disabled={!canSave}
          onClick={() => {
            if (picked) setAsking(true);
            else start();
          }}
        >
          {pick !== 'skill'
            ? `Start ${LEVELS[pick].article} ${levelName(pick)} puzzle`
            : skill === null
              ? null
              : `Start a puzzle with ${manyOf(skill)}`}
        </Button>
      </div>
      <AskNew
        open={asking}
        at={pick}
        onClose={() => {
          setAsking(false);
        }}
        onKeep={() => {
          open(pick);
        }}
        onStart={() => {
          // said as the puzzle opens: it goes with the page change (Codex #6)
          announce(`New ${pick === 'skill' && skill !== null ? nameOf(skill) : pickedName} puzzle.`, { carry: true });
          start();
        }}
      />
    </div>
  );
}
