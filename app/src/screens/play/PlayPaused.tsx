// Paused (D-screens): Pip naps on the covered board (nine soft color tiles, floating z's, a breathing nap). The
// board itself isn't drawn at all, so the clock stays fair. The card shows how far you've come, one tip, and every
// way out: Keep playing, New puzzle (behind the dialog), Today. One clock (the header's) and one way back in (D10).
import type { PlayGame } from '../../engine';
import { Button, LinkButton } from '../../ui/Button';
import { Chip } from '../../ui/Chip';
import { IconPlayTri } from '../../ui/icons';
import { Pip } from '../../ui/pip/Pip';
import { ProgressBar } from '../../ui/Progress';
import { todayHref } from '../links';
import { useSave } from '../../save';
import { PlayOtherTab } from './OtherTab';
import { clock, clockWords, filledOf, levelName, pauseTip } from './model';

const TILES = ['pink', 'sun', 'blue', 'mint', 'grape', 'tang', 'sun', 'pink', 'mint'] as const;

export function PlayPaused({
  game,
  showTimer,
  onResume,
  onNew,
}: {
  game: PlayGame;
  showTimer: boolean;
  onResume: () => void;
  onNew: () => void;
}) {
  const { filled, total } = filledOf(game.data.b, game.given);
  const time = clock(game.elapsed);
  const tip = pauseTip(
    game.L,
    useSave((s) => s.learn.lessons),
  );
  return (
    <div className="play-paused">
      <header className="play-head">
        <span className="play-level-chip">{levelName(game.L)}</span>
        {showTimer ? (
          <span className="play-timer" aria-label={'Clock stopped at ' + clockWords(game.elapsed)}>
            {time}
          </span>
        ) : null}
      </header>
      <div className="play-bed" aria-hidden="true">
        <div className="play-cover">
          {TILES.map((c, k) => (
            <i key={k} className={'play-cover-' + c} style={{ animationDelay: `${String(k * 60)}ms` }} />
          ))}
        </div>
        <span className="play-nap">
          <Pip pose="sleeping" size={150} />
        </span>
        <span className="play-z play-z1">z</span>
        <span className="play-z play-z2">z</span>
        <span className="play-z play-z3">Z</span>
      </div>
      <section className="ui-card play-paused-card">
        <h1 id="screen-title" className="play-paused-title" tabIndex={-1}>
          Paused
        </h1>
        <p className="play-paused-line">Pip’s taking five too.</p>
        <div className="play-paused-prog">
          <ProgressBar
            value={filled}
            max={total}
            size="lg"
            label="Squares filled"
            valueText={`${String(filled)} of ${String(total)} squares filled`}
          />
          <span className="play-paused-count">
            {filled} of {total} squares filled
          </span>
        </div>
        <PlayOtherTab />
        {tip ? (
          <p className="play-tip">
            <Chip tone="sun">Tip</Chip>
            <span>{tip}</span>
          </p>
        ) : null}
        <div className="play-paused-acts">
          <Button icon={<IconPlayTri />} onClick={onResume}>
            Keep playing
          </Button>
          <div className="play-paused-two">
            <Button variant="white" onClick={onNew}>
              New puzzle
            </Button>
            <LinkButton variant="white" href={todayHref()}>
              Today
            </LinkButton>
          </div>
        </div>
      </section>
    </div>
  );
}
