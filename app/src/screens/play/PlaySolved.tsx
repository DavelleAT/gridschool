// Solved: your time, large. A new best has the old one struck out beside it; after a hint there's no best to beat, and a
// row offers what to practice; a first solve at a level says nothing more. With Show timer off there's no time at all, and
// nothing about a best: both are still kept (usePlayGame's recordSolve).
import { useEffect } from 'react';
import { wholeSecs, type PlayGame } from '../../engine';
import { useSave, useSettings } from '../../save';
import { takeTitleFocus } from '../../shell/focus';
import { IconChevron } from '../../ui/icons';
import { SkillPic } from '../../ui/SkillPic';
import { SolvedStage } from '../../ui/stage/SolvedStage';
import { todayHref } from '../links';
import { clock, clockWords, practiceLink } from './model';

export function PlaySolved({ game, onNew }: { game: PlayGame; onNew: () => void }) {
  useEffect(takeTitleFocus, []);
  const [{ showTimer }] = useSettings();
  const { b, hints, was } = game.data;
  // as recordSolve saves it: a solve with any help, a hint or a number check, is never a best (Codex R7b #3)
  const helped = hints.length > 0;
  const old = typeof was === 'number' ? clock(was * 1000) : '';
  const best = !!old && !helped && wholeSecs(game.elapsed / 1000) < (was ?? 0);
  const practice = practiceLink(
    useSave((s) => s),
    game,
  );
  const last = game.placed >= 0 ? game.placed : (game.data.last?.cell ?? game.given.lastIndexOf(0));
  return (
    <SolvedStage
      values={b}
      given={game.given.map(Boolean)}
      last={last}
      main={{ label: 'Done', href: todayHref() }}
      other={{ label: 'New puzzle', onClick: onNew }}
      practice={
        helped && practice ? (
          <a className="stage-practice" href={practice.href}>
            <SkillPic t={practice.t} />
            {practice.label}
            <IconChevron />
          </a>
        ) : null
      }
    >
      {showTimer ? (
        <>
          <h1
            id="screen-title"
            className="stage-time"
            tabIndex={-1}
            aria-label={`Solved in ${clockWords(game.elapsed)}${best ? `, beating ${clockWords((was ?? 0) * 1000)}` : ''}`}
          >
            {clock(game.elapsed)}
            {best ? <span className="stage-time-old">{old}</span> : null}
          </h1>
          {helped ? <p>No best time with a hint.</p> : best ? <p>New best</p> : old ? <p>Best {old}</p> : null}
        </>
      ) : (
        <h1 id="screen-title" tabIndex={-1}>
          Solved
        </h1>
      )}
    </SolvedStage>
  );
}
