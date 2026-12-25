// Play is a column: the four levels, one under another. The chosen one's square grows into a box and the top of its next
// puzzle deals itself out beside it. A puzzle left open comes first, with a small picture of its board; a level keeps one
// puzzle at a time, so any others left open are rows under it, and starting over one asks first. With one open, both parts
// draw in (Play.css, .play-open), so the new puzzle's button still shows above the tab bar.
import { useState, type CSSProperties } from 'react';
import { useSave, useSaveActions, useSaveStatus, useSettings, type PlayMode } from '../../save';
import { navigate } from '../../shell/router';
import { announce } from '../../ui/announce';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { ItemRow } from '../../ui/Rows';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { Segmented } from '../../ui/Switch';
import { useRadio } from '../../ui/useRadio';
import { openLevels } from '../today/todayModel';
import { openPuzzle } from './intent';
import { chooseLevel, clock, clockWords, levelName, LEVELS, startNewPuzzle, type LevelIndex } from './model';
import { useGiven, useOpenPuzzle } from './openPuzzle';
import { OtherTab } from '../OtherTab';

const HOW: { value: PlayMode; label: string }[] = [
  { value: 'coach', label: 'With a coach' },
  { value: 'free', label: 'On my own' },
];
const ALL: readonly LevelIndex[] = [0, 1, 2, 3];

/** The puzzle left open: its board, small, with your numbers green, then how far it is. */
function Resume({ L, onOpen }: { L: LevelIndex; onOpen: () => void }) {
  const left = useOpenPuzzle(L);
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
          <h2 id="play-resume-level">{levelName(L)}</h2>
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
function Other({ L, onOpen }: { L: LevelIndex; onOpen: () => void }) {
  return <ItemRow say="Keep playing:" title={levelName(L)} note={useOpenPuzzle(L)?.done} onClick={onOpen} />;
}

/** The top of a level's next puzzle: its first three rows, from the fourth column on; `whole` with a
 *  puzzle open, when the level's box is smaller. */
function Deal({ L, whole }: { L: LevelIndex; whole: boolean }) {
  const next = useSave((s) => s.play.n[L] ?? 0);
  const given = useGiven(L, next);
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

function Levels({ value, onChange, whole }: { value: LevelIndex; onChange: (L: LevelIndex) => void; whole: boolean }) {
  // best times come from solves without a hint (P3, P4)
  const best = useSave((s) => s.stats.best);
  const [{ showTimer }] = useSettings();
  const { onKeyDown, bind } = useRadio(ALL, value, onChange);
  return (
    <div className="play-column" role="radiogroup" aria-label="Level" onKeyDown={onKeyDown}>
      {ALL.map((L) => {
        const time = showTimer ? (best[L] ?? null) : null;
        const name = levelName(L);
        return (
          <button
            key={L}
            className="play-level"
            {...bind(L)}
            aria-label={time === null ? name : `${name}, best time ${clockWords(time * 1000)}`}
          >
            <span className="play-level-num enter-col" style={{ '--k': 3 - L } as CSSProperties}>
              <b>{L + 1}</b>
            </span>
            {L === value ? (
              <Deal L={L} whole={whole} />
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
  const { update } = useSaveActions();
  const { canSave } = useSaveStatus();
  const save = useSave((s) => s);
  const [pick, setPick] = useState<LevelIndex>(save.play.level);
  const [how, setHow] = useState<PlayMode>(save.play.mode);
  const [asking, setAsking] = useState(false);
  const picked = useOpenPuzzle(pick);
  // the one played last first
  const [first, ...others] = openLevels(save);
  const name = levelName(pick);

  const go = () => {
    openPuzzle('resume');
    navigate('play', 'game');
  };
  const resume = (L: LevelIndex) => {
    if (update(chooseLevel(L))) go();
  };
  const start = () => {
    if (update(startNewPuzzle(pick, how))) go();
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
            L={first}
            onOpen={() => {
              resume(first);
            }}
          />
          {others.length ? (
            <div className="play-others" role="group" aria-label="Other puzzles left open">
              {others.map((L) => (
                <Other
                  key={L}
                  L={L}
                  onOpen={() => {
                    resume(L);
                  }}
                />
              ))}
            </div>
          ) : null}
          <h2 className="play-new">New puzzle</h2>
        </>
      ) : null}
      <Levels value={pick} onChange={setPick} whole={first !== undefined} />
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
          Start {LEVELS[pick].article} {name} puzzle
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
              resume(pick);
            },
          },
          {
            label: 'Yes, new puzzle',
            destructive: true,
            onClick: () => {
              close();
              // said as the puzzle opens: it goes with the page change (Codex #6)
              announce(`New ${name} puzzle.`, { carry: true });
              start();
            },
          },
        ]}
      >
        {picked?.done
          ? `Your ${name} puzzle ${picked.board.includes(0) ? `is ${picked.done}` : 'has a full board'}. A new one ends it.`
          : `You left ${LEVELS[pick].article} ${name} puzzle open. A new one ends it.`}
      </Dialog>
    </div>
  );
}
