// Solved (B's layout, A's life): a huge "Solved!" on a sun marker, Pip cheering, the solved board with a color wave,
// and the numbers as stickers (time in pink, mistakes in orange only when there are some). A new best turns the time
// sticker into the moment (a mint "New best!", confetti inside, the time it beat); else one line (none after a hint), and with a coach the hints it gave and a Spot round on the hardest (P2, P3, P5). Then New
// puzzle and Back to Today. The X shows the solved board itself, with See results to come back.
import { useEffect } from 'react';
import { T, playHintCount, playHintsGiven, playStuckOn, type PlayGame } from '../../engine';
import { useSave } from '../../save';
import { takeTitleFocus } from '../../shell/focus';
import { Board } from '../../ui/board/Board';
import { Button, LinkButton } from '../../ui/Button';
import { TextLink } from '../../ui/Chip';
import { IconButton } from '../../ui/IconButton';
import { IconClose } from '../../ui/icons';
import { motionOn } from '../../ui/motion';
import { Pip } from '../../ui/pip/Pip';
import { Confetti as Burst } from '../Confetti';
import { spotHref, todayHref } from '../links';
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

type BestLine = { best: true; was: string; line: '' } | { best: false; line: string };

/**
 * The best-time line (P3): a new best ("4:12, beat 5:03"), none after a hint ("No best time: you used a hint"), or
 * how many puzzles and the best so far. game.data.was is the best before this solve, kept with the puzzle.
 */
function useBestLine(game: PlayGame): BestLine {
  const stats = useSave((s) => s.stats);
  const name = levelName(game.L);
  const n = stats.solved[game.L] ?? 0;
  const secs = Math.max(1, Math.round(game.elapsed / 1000));
  const was = game.data.was;
  if (game.data.hints.length) return { best: false, line: 'No best time: you used a hint.' };
  if (typeof was === 'number' && secs < was) return { best: true, was: clock(was * 1000), line: '' };
  if (n <= 1) return { best: false, line: `Your first ${name} puzzle. Nice work.` };
  const best = stats.best[game.L] ?? secs;
  return { best: false, line: `Your ${ordinal(n)} ${name} puzzle. Your best ${name} time is ${clock(best * 1000)}.` };
}

/** "2 hints: pointing, naked pair" (each technique once), or "No hints". */
function hintsLine(game: PlayGame): string {
  const n = playHintCount(game);
  if (!n) return 'No hints';
  const names = playHintsGiven(game).map((h) => h.name);
  return `${String(n)} ${n === 1 ? 'hint' : 'hints'}: ${names.join(', ')}`;
}

export function PlaySolved({ game, onClose, onNew }: { game: PlayGame; onClose: () => void; onNew: () => void }) {
  const coached = game.mode === 'coach';
  const mistakes = game.data.mistakes;
  const best = useBestLine(game);
  const stuck = coached ? playStuckOn(game) : null;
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
          {/* the time tile is the new-best moment (P3): a mint sticker, confetti inside, and the time it beat */}
          <li
            className={'play-fig play-fig-time' + (best.best ? ' is-best' : '')}
            aria-label={'Time ' + clockWords(game.elapsed) + (best.best ? ', a new best, beat ' + best.was : '')}
          >
            {best.best ? <Burst seed={game.s + 7} /> : null}
            {best.best ? (
              <span className="play-best-badge" aria-hidden="true">
                New best!
              </span>
            ) : null}
            <b aria-hidden="true">{clock(game.elapsed)}</b>
            <span aria-hidden="true">{best.best ? 'beat ' + best.was : 'time'}</span>
          </li>
          {/* orange only when there are mistakes; a zero is calm white paper */}
          <li className={'play-fig ' + (mistakes ? 'play-fig-tang' : 'play-fig-zero')}>
            <b>{mistakes}</b>
            <span>{mistakes === 1 ? 'mistake' : 'mistakes'}</span>
          </li>
        </ul>
      </div>
      {best.line || coached ? (
        <div className="play-solved-words">
          {best.line ? <p className="play-solved-line">{best.line}</p> : null}
          {coached ? <p className="play-solved-hints">{hintsLine(game)}</p> : null}
          {stuck !== null ? (
            <TextLink className="play-solved-practice ui-link-inline" href={spotHref(T[stuck]?.id ?? 'scan')}>
              Practice what you got stuck on
            </TextLink>
          ) : null}
        </div>
      ) : null}
      <div className="play-solved-acts">
        <Button onClick={onNew}>New puzzle</Button>
        <LinkButton variant="white" href={todayHref()}>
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
