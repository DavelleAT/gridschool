// Solved (B's layout, A's life): a huge "Solved!" on a sun marker, Pip cheering, the solved board with a color wave,
// and the numbers as stickers (time, mistakes, hints with a coach). One line on how it went, What you used (from
// the solve log, with a coach), then New puzzle and Back to Today. The X shows the solved board itself (the live
// app's finish screen), with See results to come back.
import { useEffect } from 'react';
import { playHintCount, playUsed, type PlayGame } from '../../engine';
import { useSave } from '../../save';
import { hrefFor } from '../../shell/router';
import { takeTitleFocus } from '../../shell/focus';
import { Board } from '../../ui/board/Board';
import { Button, LinkButton } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { IconClose } from '../../ui/icons';
import { motionOn } from '../../ui/motion';
import { Pip } from '../../ui/pip/Pip';
import { clock, clockWords, levelName, ordinal } from './model';

const CONFETTI = ['sun', 'pink', 'mint', 'blue', 'tang', 'grape'] as const;

function Confetti() {
  if (!motionOn()) return null;
  return (
    <div className="play-confetti" aria-hidden="true">
      {Array.from({ length: 36 }, (_, k) => (
        <i
          key={k}
          className={'play-confetti-' + (CONFETTI[k % CONFETTI.length] ?? 'sun')}
          style={{
            left: `${String((k * 37) % 100)}%`,
            animationDelay: `${String((k % 12) * 70)}ms`,
            rotate: `${String((k * 53) % 360)}deg`,
          }}
        />
      ))}
    </div>
  );
}

/** "Your 12th Easy puzzle, and your best Easy time yet." from the stats the save keeps. */
function useStatsLine(game: PlayGame): string {
  const stats = useSave((s) => s.stats);
  const name = levelName(game.L);
  const n = stats.solved[game.L] ?? 0;
  const best = stats.best[game.L] ?? null;
  const secs = Math.max(1, Math.round(game.elapsed / 1000));
  if (n <= 1) return `Your first ${name} puzzle. Nice work.`;
  if (best !== null && secs <= best) return `Your ${ordinal(n)} ${name} puzzle, and your best ${name} time yet.`;
  return `Your ${ordinal(n)} ${name} puzzle. Your best ${name} time is ${clock((best ?? secs) * 1000)}.`;
}

export function PlaySolved({ game, onClose, onNew }: { game: PlayGame; onClose: () => void; onNew: () => void }) {
  const coached = game.mode === 'coach';
  const hints = playHintCount(game);
  const mistakes = game.data.mistakes;
  const used = coached ? playUsed(game) : [];
  const line = useStatsLine(game);
  useEffect(takeTitleFocus, []);
  return (
    <div className="play-solved">
      <Confetti />
      <header className="play-head">
        <IconButton label="Close and see the board" onClick={onClose}>
          <IconClose />
        </IconButton>
        <span className="play-solved-kicker">{levelName(game.L)} puzzle</span>
      </header>
      <div className="play-solved-top">
        <h1 id="screen-title" className="play-solved-title" tabIndex={-1}>
          <span className="play-solved-mark">Solved!</span>
        </h1>
        <Pip pose="cheering" size={128} />
      </div>
      <div className="play-solved-row">
        <Board
          readOnly
          className="play-solved-board"
          values={game.data.b}
          given={game.given.map(Boolean)}
          label="Solved board"
        />
        <ul className="play-figs" aria-label="How it went">
          <li className="play-fig play-fig-sun" aria-label={'Time ' + clockWords(game.elapsed)}>
            <b aria-hidden="true">{clock(game.elapsed)}</b>
            <span aria-hidden="true">time</span>
          </li>
          <li className="play-fig play-fig-mint">
            <b>{mistakes}</b>
            <span>{mistakes === 1 ? 'mistake' : 'mistakes'}</span>
          </li>
          {coached ? (
            <li className="play-fig play-fig-pink">
              <b>{hints}</b>
              <span>{hints === 1 ? 'hint' : 'hints'}</span>
            </li>
          ) : null}
        </ul>
      </div>
      <p className="play-solved-line">{line}</p>
      {used.length ? (
        <div className="play-used">
          <h2 className="play-used-h">What you used</h2>
          <ul className="play-used-list">
            {used.map(([name, , n]) => (
              <li key={name} className="play-used-chip">
                {n > 1 && /(single|pair|triple|quad)$/i.test(name) ? name + 's' : name} <b>{n}</b>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="play-solved-acts">
        <Button onClick={onNew}>New puzzle</Button>
        <LinkButton variant="white" href={hrefFor('today')}>
          Back to Today
        </LinkButton>
      </div>
    </div>
  );
}

/** With the results closed: the solved board stays, and this line says so and offers them again. */
export function PlaySolvedLine({ game, onShow, onNew }: { game: PlayGame; onShow: () => void; onNew: () => void }) {
  return (
    <div className="play-solved-strip">
      <p>
        <b>Solved!</b> {clock(game.elapsed)}
      </p>
      <div className="play-solved-strip-acts">
        <Button variant="white" size="sm" block={false} onClick={onShow}>
          See results
        </Button>
        <Button size="sm" block={false} onClick={onNew}>
          New puzzle
        </Button>
      </div>
    </div>
  );
}
