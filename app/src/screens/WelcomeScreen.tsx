// Welcome (the Alive direction, fix 4 and section 16): the wordmark, the huge headline, a tilted board with a square
// picked, Pip cheering beside it, one line, then the stacked ways in: the sun button, "I've played before" full
// width under it, and "Restore your progress" as a small link.
// Leaving it either way counts as welcomed, so a new visit opens on Today.
import { useEffect } from 'react';
import { markIntro, markWelcomed, useSaveActions } from '../save';
import { takeTitleFocus } from '../shell/focus';
import { Button } from '../ui/Button';
import { Pip } from '../ui/pip/Pip';
import { introHref, lessonHref, settingsHref } from './links';
import './WelcomeScreen.css';

// The board on the page (the Alive direction, fix 4 and section 16): a whole puzzle, tilted like a sticker, one square
// picked with its row, column and box in pale sun, as Play shows them. Decorative.
const PUZZLE = '53.6..9.26..1.5..81..3.2.6.8..7.1..34.6...7.17..9.4..69.1..7.8.2..4.9..53.5..6.7.';
const SEL = 40;
const peer = (i: number) =>
  i !== SEL &&
  (Math.floor(i / 9) === Math.floor(SEL / 9) ||
    i % 9 === SEL % 9 ||
    (Math.floor(i / 27) === Math.floor(SEL / 27) && Math.floor((i % 9) / 3) === Math.floor((SEL % 9) / 3)));

export function Wordmark() {
  return (
    <span className="welcome-brand">
      <span className="welcome-brand-mark" aria-hidden="true">
        <img src={`${import.meta.env.BASE_URL}icons/mark.svg`} alt="" width={32} height={32} />
      </span>
      <span>
        grid<b>school</b>
      </span>
    </span>
  );
}

export default function WelcomeScreen() {
  const save = useSaveActions();
  useEffect(takeTitleFocus, []);
  const leave = (href: string) => () => {
    save.update(markWelcomed);
    window.location.hash = href;
  };
  // a player who knows the rules skips the intro and starts on Scanning, with Today's three open (owner, L2)
  const played = () => {
    save.update(markIntro('skipped'));
    window.location.hash = lessonHref('scan');
  };
  return (
    <div className="welcome">
      <Wordmark />
      <h1 className="welcome-title" id="screen-title" tabIndex={-1}>
        Sudoku, <br />
        one pattern <br />
        at a time.
      </h1>
      <div className="welcome-art" aria-hidden="true">
        <div className="welcome-board">
          {Array.from(PUZZLE).map((d, i) => (
            <span key={i} className={i === SEL ? 'is-sel' : peer(i) ? 'is-peer' : undefined}>
              {d === '.' ? '' : d}
            </span>
          ))}
        </div>
        <span className="welcome-pip">
          <Pip pose="cheering" size={64} />
        </span>
      </div>
      <p className="welcome-sub">
        Short lessons show you where to look. Small puzzles let you try it. Pip helps when you’re stuck.
      </p>
      <div className="welcome-acts">
        <Button onClick={leave(introHref(1))}>Start with the basics</Button>
        <Button variant="white" onClick={played}>
          I’ve played before
        </Button>
        {/* a returning player with a backup code, as live Welcome offers (hunt B6) */}
        <a className="welcome-restore" href={settingsHref('restore')}>
          Restore your progress
        </a>
      </div>
    </div>
  );
}
