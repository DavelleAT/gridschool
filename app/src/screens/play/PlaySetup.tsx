// Play setup (D-screens playsetup): Continue on top as a sun sticker card per difficulty with a puzzle open, then a new puzzle's Level (four tiles)
// and How (with a coach or on my own), Start, and where the habits live (Settings). Starting a level that already
// has a puzzle open asks first: one puzzle per difficulty is kept (the live app's rule).
import { useEffect, useState } from 'react';
import { playPuzzle } from '../../engine';
import { readPlayGame, useSave, useSaveActions, useSaveStatus, useSettings, type PlayMode } from '../../save';
import { navigate } from '../../shell/router';
import { introHref, settingsHref } from '../links';
import { Button } from '../../ui/Button';
import { Card, StickerCard } from '../../ui/Card';
import { TextLink } from '../../ui/Chip';
import { Dialog } from '../../ui/Dialog';
import { IconButton } from '../../ui/IconButton';
import { IconChevron, IconGear, IconPlayTri } from '../../ui/icons';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { OptionTiles, Segmented } from '../../ui/Switch';
import { chooseLevel, clock, doneWords, filledOf, LEVELS, startNewPuzzle, type LevelIndex } from './model';
import { announce } from '../../ui/announce';
import { openPuzzle } from './intent';
import { PlayOtherTab } from './OtherTab';

const HOW: { value: PlayMode; label: string }[] = [
  { value: 'coach', label: 'With a coach' },
  { value: 'free', label: 'On my own' },
];

/** The puzzle open at L: "06:41, about 40% done" (the time only with the timer on). */
function useOpenLine(L: number): { open: boolean; line: string; done: string } {
  const save = useSave((s) => s);
  const [settings] = useSettings();
  const g = readPlayGame(save, L);
  const open = !!g && !g.data.finished;
  const n = save.play.cur[L] ?? -1;
  const [given, setGiven] = useState<{ key: string; b: number[] } | null>(null);
  const key = `${String(L)}:${String(n)}`;
  useEffect(() => {
    if (!open || n < 0) return;
    let live = true;
    void playPuzzle(L, n).then(
      (p) => {
        if (live) setGiven({ key, b: p.given });
      },
      () => {
        /* Continue still opens the puzzle and offers retry. */
      },
    );
    return () => {
      live = false;
    };
  }, [L, n, open, key]);
  if (!g || !open) return { open: false, line: '', done: '' };
  let done = '';
  if (given?.key === key) {
    const { filled, total } = filledOf(g.data.b, given.b);
    done = doneWords(filled, total);
  }
  return { open, line: [settings.showTimer ? clock(g.elapsed) : '', done].filter(Boolean).join(', '), done };
}

/** Continue the puzzle open at L (P1: each difficulty keeps its own, so each open one gets a way back in). The most
 *  recent is the sun card; any others are compact rows under it, level and time (Codex C18). */
function ContinueCard({ L, compact, onOpen }: { L: LevelIndex; compact: boolean; onOpen: () => void }) {
  const cont = useOpenLine(L);
  if (!cont.open) return null;
  if (compact)
    return (
      <li>
        <button type="button" className="play-continue-row" onClick={onOpen}>
          <b>
            <span className="sr-only">Continue your </span>
            {LEVELS[L].name}
            <span className="sr-only"> puzzle</span>
          </b>
          {cont.line ? <span>{cont.line}</span> : null}
          <span className="play-continue-end" aria-hidden="true">
            <IconChevron />
          </span>
        </button>
      </li>
    );
  return (
    <StickerCard tone="sun" className="play-continue" onClick={onOpen}>
      <span className="play-continue-icon" aria-hidden="true">
        <IconPlayTri />
      </span>
      <span className="play-continue-text">
        <b>Continue your {LEVELS[L].name} puzzle</b>
        {cont.line ? <span>{cont.line}</span> : null}
      </span>
      <span className="play-continue-end" aria-hidden="true">
        <IconChevron />
      </span>
    </StickerCard>
  );
}

export function PlaySetup() {
  const save = useSaveActions();
  const status = useSaveStatus();
  const level = useSave((s) => s.play.level);
  const mode = useSave((s) => s.play.mode);
  const [pick, setPick] = useState<LevelIndex>(level);
  const [how, setHow] = useState<PlayMode>(mode);
  const [confirm, setConfirm] = useState(false);
  const picked = useOpenLine(pick);
  // each level's best time (P4), unhinted solves only
  const bests = useSave((s) => s.stats.best);
  const name = LEVELS[pick].name;

  const go = () => {
    openPuzzle('resume');
    navigate('play', 'game');
  };
  // the puzzles going, the one played last first
  const all = useSave((s) => s);
  const open = [level, ...([0, 1, 2, 3] as const).filter((L) => L !== level)].filter((L) => {
    const g = readPlayGame(all, L);
    return !!g && !g.data.finished;
  });
  const resume = (L: LevelIndex | undefined) => {
    if (L !== undefined && save.update(chooseLevel(L))) go();
  };
  const start = () => {
    if (picked.open) {
      setConfirm(true);
      return;
    }
    if (save.update(startNewPuzzle(pick, how))) go();
  };

  return (
    <div className="play-setup">
      <ScreenHeader
        title="Play"
        action={
          <IconButton label="Settings" href={settingsHref()} className="header-gear">
            <IconGear />
          </IconButton>
        }
      />
      <PlayOtherTab />
      {open[0] !== undefined ? (
        <ContinueCard
          L={open[0]}
          compact={false}
          onOpen={() => {
            resume(open[0]);
          }}
        />
      ) : null}
      {open.length > 1 ? (
        <ul className="play-continue-more" aria-label="Other puzzles you have going">
          {open.slice(1).map((L) => (
            <ContinueCard
              key={L}
              L={L}
              compact
              onOpen={() => {
                resume(L);
              }}
            />
          ))}
        </ul>
      ) : null}

      <h2 className="play-setup-h">New puzzle</h2>
      <Card as="section" className="play-setup-card">
        <h3 className="play-setup-label sr-only" id="play-level-label">
          Level
        </h3>
        <OptionTiles
          label="Level"
          className="play-levels"
          choices={LEVELS.map((l, k) => ({ value: String(k), label: l.name, sub: l.sub }))}
          value={String(pick)}
          onChange={(v) => {
            setPick(Number(v) as LevelIndex);
          }}
        />
        <h3 className="play-setup-label play-setup-how sr-only">How</h3>
        <Segmented label="How" choices={HOW} value={how} onChange={setHow} />
        <p className="play-setup-sub">
          {how === 'coach' ? 'Hints when you’re stuck.' : 'No hints. Just you and the puzzle.'}
        </p>
      </Card>
      <Button className="play-start" onClick={start} disabled={!status.canSave}>
        Start {LEVELS[pick].article} {name} puzzle
      </Button>
      {/* each level's best time (P4), unhinted solves only: a ruled list under Start (the Alive direction). None
          until the first one: four lines of "Not yet" said nothing (D26) */}
      {LEVELS.some((_, k) => (bests[k] ?? null) !== null) ? (
        <section className="play-bests" aria-labelledby="play-bests-h">
          <h2 id="play-bests-h" className="play-bests-h">
            Best times
          </h2>
          <ul>
            {LEVELS.map((l, k) => {
              const best = bests[k] ?? null;
              return (
                <li key={l.name} className={best === null ? 'is-none' : undefined}>
                  <span>{l.name}</span>
                  <b>{best === null ? 'Not yet' : clock(best * 1000)}</b>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
      <p className="play-setup-note">
        Timer, mistakes and auto-notes are in{' '}
        <TextLink className="ui-link-inline" href={settingsHref()}>
          Settings
        </TextLink>
        .
      </p>
      <p className="play-setup-note">
        New to sudoku? <TextLink href={introHref(1)}>How sudoku works</TextLink>
      </p>

      <Dialog
        open={confirm}
        title="Start a new puzzle?"
        onClose={() => {
          setConfirm(false);
        }}
        actions={[
          {
            label: 'Keep playing',
            onClick: () => {
              setConfirm(false);
              if (save.update(chooseLevel(pick))) go();
            },
          },
          {
            label: 'Yes, new puzzle',
            destructive: true,
            onClick: () => {
              setConfirm(false);
              if (!save.update(startNewPuzzle(pick, how))) return;
              // said as the puzzle opens: it goes with the page change (Codex #6)
              announce(`New ${name} puzzle. Good luck!`, { carry: true });
              go();
            },
          },
        ]}
      >
        {picked.done === 'just started'
          ? `You just started your ${name} puzzle. Starting a new one ends it.`
          : picked.done
            ? `Your ${name} puzzle is ${picked.done}. Starting a new one ends it.`
            : `You have a ${name} puzzle open. Starting a new one ends it.`}
      </Dialog>
    </div>
  );
}
