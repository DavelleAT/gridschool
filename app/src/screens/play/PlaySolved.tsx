// Solved (the Alive direction, screen change 2): the X and "Easy puzzle", the tilted sun "Solved!" banner with Pip
// cheering, the solved board in a mint frame, the time big with one line beside it (a new best and the time it beat,
// none after a hint, else how many and the best so far), what you needed a hint for (a Spot round on it), then New
// puzzle and Done. No confetti: the banner and the frame carry it. The X shows the board, with See results to come back.
// A new best has a screen of its own (BestSolved).
import { useEffect } from 'react';
import { T, playStuckOn, wholeSecs, type PlayGame } from '../../engine';
import { useSave } from '../../save';
import { takeTitleFocus } from '../../shell/focus';
import { Board } from '../../ui/board/Board';
import { Button, LinkButton } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { IconClose } from '../../ui/icons';
import { Pip } from '../../ui/pip/Pip';
import { SolvedMark } from '../../ui/SolvedMark';
import { SkillIcon } from '../learn/SkillIcon';
import { todayHref } from '../links';
import { BestSolved } from './BestSolved';
import { clock, clockWords, levelName, ordinal, stuckLink } from './model';

type BestLine = { best: true; was: number; line: '' } | { best: false; line: string };

/**
 * The best-time line (P3): a new best (and the seconds it beat), none after a hint ("Hints on, so no best time."), or
 * how many puzzles and the best so far. game.data.was is the best before this solve, kept with the puzzle.
 */
function useBestLine(game: PlayGame): BestLine {
  const stats = useSave((s) => s.stats);
  const name = levelName(game.L);
  const n = stats.solved[game.L] ?? 0;
  const secs = wholeSecs(game.elapsed / 1000);
  const was = game.data.was;
  // as recordSolve saves it: a solve with any help, a hint or a number check, is never a best (Codex R7b #3)
  if (typeof was === 'number' && secs < was && !game.data.hints.length) return { best: true, was, line: '' };
  // the good news first; a hint is no telling-off (E1)
  const first = n <= 1 ? `Your first ${name} solve!` : '';
  if (game.data.hints.length)
    return { best: false, line: [first, 'Hints on, so no best time.'].filter(Boolean).join(' ') };
  if (first) return { best: false, line: first };
  const best = stats.best[game.L] ?? secs;
  return { best: false, line: `Your ${ordinal(n)} ${name} puzzle. Your best ${name} time is ${clock(best * 1000)}.` };
}

export function PlaySolved({ game, onClose, onNew }: { game: PlayGame; onClose: () => void; onNew: () => void }) {
  const mistakes = game.data.mistakes;
  const best = useBestLine(game);
  const stuck = game.mode === 'coach' ? playStuckOn(game) : null;
  const skill = stuck !== null ? T[stuck] : undefined;
  const save = useSave((s) => s);
  const link = stuck !== null ? stuckLink(save, stuck) : null;
  const name = levelName(game.L);
  useEffect(() => {
    // a new best takes its own title's focus
    if (!best.best) takeTitleFocus();
  }, [best.best]);
  if (best.best)
    return (
      <BestSolved
        id={`${String(game.L)}:${String(game.s)}:${String(game.elapsed)}`}
        name={name}
        elapsed={game.elapsed}
        was={best.was}
        mistakes={mistakes}
        onClose={onClose}
        onNew={onNew}
      />
    );
  return (
    <div className="play-solved">
      <header className="play-head">
        <IconButton label="Close and see the board" onClick={onClose}>
          <IconClose />
        </IconButton>
        <span className="play-solved-kicker">{name} puzzle</span>
      </header>
      <div className="play-solved-top">
        <h1 id="screen-title" className="play-solved-title" tabIndex={-1}>
          <SolvedMark />
        </h1>
        <Pip pose="cheering" size={84} />
      </div>
      <Board
        readOnly
        className="play-solved-board board-wave"
        values={game.data.b}
        given={game.given.map(Boolean)}
        label="Solved board"
      />
      <div className="play-solved-time" role="group" aria-label={'Time ' + clockWords(game.elapsed)}>
        <b aria-hidden="true">{clock(game.elapsed)}</b>
        <p className="play-solved-line">
          {best.line}
          {mistakes ? (
            <span className="play-solved-mistakes">
              {' '}
              {String(mistakes)} {mistakes === 1 ? 'mistake' : 'mistakes'}.
            </span>
          ) : null}
        </p>
      </div>
      {skill && link ? (
        <section className="play-solved-stuck" aria-labelledby="play-stuck-h">
          <h2 id="play-stuck-h" className="play-solved-stuck-h">
            You needed a hint for
          </h2>
          <a className="play-solved-practice" href={link.href}>
            <span className="play-solved-stuck-ic" aria-hidden="true">
              <SkillIcon t={stuck ?? 0} />
            </span>
            <span className="play-solved-stuck-t">
              <b>{skill.name}</b>
              <span>{link.line}</span>
            </span>
          </a>
        </section>
      ) : null}
      <div className="play-solved-acts">
        <Button onClick={onNew}>New {name} puzzle</Button>
        <LinkButton variant="white" block={false} href={todayHref()}>
          Done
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
