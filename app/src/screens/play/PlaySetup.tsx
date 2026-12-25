// Play is a column: a puzzle for the newest skill you've learned, then the four levels, one under another. The chosen one's
// square grows into a box and the top of its next puzzle deals itself out beside it. A level whose puzzles can use skills
// you haven't learned wears its own dark tone, and can still be started. Before a skill is learned there's no row for one.
// A puzzle left open comes first, with a small picture of its board; a level keeps one puzzle at a time, and so do the
// skills together, so any others left open are rows under it, and starting over one asks first. With one open, both parts
// draw in (Play.css, .play-open), so the new puzzle's button still shows above the tab bar.
import { useState, type CSSProperties } from 'react';
import { LEVEL_SKILLS, type Technique } from '../../engine';
import { aN, numWord } from '../../engine/words';
import { useSave, useSaveStatus, useSettings, type PlayMode } from '../../save';
import { announce } from '../../ui/announce';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { ItemRow } from '../../ui/Rows';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { Segmented } from '../../ui/Switch';
import { SkillPic } from '../../ui/SkillPic';
import { useRadio } from '../../ui/useRadio';
import { useToast } from '../../ui/useToast';
import { nameInText, nameOf } from '../learn/model';
import { openPuzzles } from '../today/todayModel';
import { clock, clockWords, levelName, LEVELS, startNewPuzzle, type LevelIndex } from './model';
import { useGiven, useOpen, useOpenPuzzle, type Place } from './openPuzzle';
import { manyOf, newestSkill, newSkillPuzzle, nextOf, openSkill, useNextSkillPuzzle } from './skillPuzzle';
import { knownSkills } from './skills';
import { OtherTab } from '../OtherTab';

const HOW: { value: PlayMode; label: string }[] = [
  { value: 'coach', label: 'With a coach' },
  { value: 'free', label: 'On my own' },
];
const ALL: readonly LevelIndex[] = [0, 1, 2, 3];

/** What a puzzle left open is called: its level, or the skill it's for. */
function useNameOf(at: Place): string {
  const skill = useSave((s) => openSkill(s)?.t);
  return at === 'skill' ? (skill === undefined ? '' : nameOf(skill)) : levelName(at);
}

/** The puzzle left open: its board, small, with your numbers green, then how far it is. */
function Resume({ at, onOpen }: { at: Place; onOpen: () => void }) {
  const left = useOpenPuzzle(at);
  const name = useNameOf(at);
  const [{ showTimer }] = useSettings();
  if (!left) return null;
  const { board, given, done, elapsed } = left;
  return (
    <section className="play-resume" aria-labelledby="play-resume-level">
      <div className="play-resume-row">
        <div className="play-mini" aria-hidden="true">
          {board.map((n, i) => (
            <i key={i} className={n && given && !given[i] ? 'is-mine' : undefined}>
              {n || null}
            </i>
          ))}
        </div>
        <div className="play-resume-side">
          <h2 id="play-resume-level">{name}</h2>
          <div className="play-resume-facts">
            <p>{done}</p>
            {showTimer ? (
              <p>
                <span aria-hidden="true">{clock(elapsed)}</span>
                <span className="sr-only">{clockWords(elapsed)}</span>
              </p>
            ) : null}
          </div>
          <Button onClick={onOpen} aria-describedby="play-resume-level">
            Keep playing
          </Button>
        </div>
      </div>
    </section>
  );
}
function Other({ at, onOpen }: { at: Place; onOpen: () => void }) {
  return <ItemRow say="Keep playing:" title={useNameOf(at)} note={useOpenPuzzle(at)?.done} onClick={onOpen} />;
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
  value: Place;
  onChange: (at: Place) => void;
  whole: boolean;
}
function Column({ skill, value, onChange, whole }: ColumnProps) {
  // best times come from solves without a hint (P3, P4)
  const best = useSave((s) => s.stats.best);
  const known = knownSkills(useSave((s) => s));
  const [{ showTimer }] = useSettings();
  const { onKeyDown, bind } = useRadio<Place>(skill === null ? ALL : ['skill', ...ALL], value, onChange);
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
  const [pick, setPick] = useState<Place>(skill === null ? save.play.level : 'skill');
  const [how, setHow] = useState<PlayMode>(save.play.mode);
  const [asking, setAsking] = useState(false);
  const picked = useOpenPuzzle(pick);
  const pickedName = useNameOf(pick);
  // the one played last first
  const [first, ...others] = openPuzzles(save);
  const open = useOpen();

  const start = () => {
    if (pick !== 'skill') open(pick, startNewPuzzle(pick, how));
    else if (skill !== null)
      newSkillPuzzle(save, skill, how).then(
        (change) => open('skill', change),
        () => toast('Couldn’t load your puzzle. Check your connection and try again.'),
      );
  };
  const close = () => {
    setAsking(false);
  };
  return (
    <div
      className={first === undefined ? 'play' : 'play play-open'}
      // a row is 65px, and there are 16 over the first
      style={others.length ? ({ '--others': `${String(others.length * 65 + 16)}px` } as CSSProperties) : undefined}
    >
      <ScreenHeader title="Play" />
      <OtherTab className="play-other-tab" />
      {first !== undefined ? (
        <>
          <Resume
            at={first}
            onOpen={() => {
              open(first);
            }}
          />
          {others.length ? (
            <div className="play-others" role="group" aria-label="Other puzzles left open">
              {others.map((at) => (
                <Other
                  key={at}
                  at={at}
                  onOpen={() => {
                    open(at);
                  }}
                />
              ))}
            </div>
          ) : null}
          <h2 className="play-new">New puzzle</h2>
        </>
      ) : null}
      <Column skill={skill} value={pick} onChange={setPick} whole={first !== undefined} />
      <div className="play-foot">
        <Segmented label="Help" choices={HOW} value={how} onChange={setHow} />
        <Button
          className="play-go"
          variant={first === undefined ? 'main' : 'quiet'}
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
      <Dialog
        open={asking}
        title="Start a new puzzle?"
        onClose={close}
        actions={[
          {
            label: 'Keep playing',
            onClick: () => {
              close();
              open(pick);
            },
          },
          {
            label: 'Yes, new puzzle',
            destructive: true,
            onClick: () => {
              close();
              // said as the puzzle opens: it goes with the page change (Codex #6)
              announce(`New ${pick === 'skill' && skill !== null ? nameOf(skill) : pickedName} puzzle.`, {
                carry: true,
              });
              start();
            },
          },
        ]}
      >
        {picked?.done
          ? `Your ${pickedName} puzzle ${picked.board.includes(0) ? `is ${picked.done}` : 'has a full board'}. A new one ends it.`
          : `You left ${aN(pickedName)} puzzle open. A new one ends it.`}
      </Dialog>
    </div>
  );
}
