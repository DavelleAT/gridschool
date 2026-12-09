// Paused (D-screens): Pip naps on the covered board (nine soft color tiles, floating z's, a breathing nap). The
// board itself isn't drawn at all, so the clock stays fair. The card shows how far you've come, one tip, and every
// way out: Keep playing, New puzzle (behind the dialog), Today.
import type { PlayGame } from '../../engine';
import { hrefFor } from '../../shell/router';
import { Button, LinkButton } from '../../ui/Button';
import { Chip } from '../../ui/Chip';
import { IconButton } from '../../ui/IconButton';
import { IconPlayTri } from '../../ui/icons';
import { Pip } from '../../ui/pip/Pip';
import { ProgressBar } from '../../ui/Progress';
import { PlayOtherTab } from './OtherTab';
import { clock, clockWords, filledOf, levelName, PAUSE_TIPS } from './model';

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
  return (
    <div className="play-paused">
      <header className="play-head">
        <IconButton label="Keep playing" onClick={onResume}>
          <IconPlayTri />
        </IconButton>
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
        <p className="play-paused-line">
          {showTimer
            ? `Pip’s taking five too. The clock stopped at ${time}.`
            : 'Pip’s taking five too. The clock stopped.'}
        </p>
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
        <p className="play-tip">
          <Chip tone="sun">Tip</Chip>
          <span>{PAUSE_TIPS[game.L] ?? PAUSE_TIPS[0]}</span>
        </p>
        <div className="play-paused-acts">
          <Button icon={<IconPlayTri />} onClick={onResume}>
            Keep playing
          </Button>
          <div className="play-paused-two">
            <Button variant="white" onClick={onNew}>
              New puzzle
            </Button>
            <LinkButton variant="white" href={hrefFor('today')}>
              Today
            </LinkButton>
          </div>
        </div>
      </section>
    </div>
  );
}
