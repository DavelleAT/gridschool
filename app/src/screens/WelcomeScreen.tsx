// Welcome (the Alive direction, fix 4 and section 16): the wordmark, the huge headline, a tilted board with a square
// picked, Pip cheering beside it, one line, then the stacked ways in: the sun button and "I know sudoku" full width
// under it, which opens "Start where?" (#/welcome/where, C3). Restore is its own button beside the wordmark (C3): it
// brings your Gridschool back, it isn't about how much sudoku you know.
// Leaving it either way counts as welcomed, so a new visit opens on Today.
import { useEffect } from 'react';
import { markWelcomed, useSaveActions } from '../save';
import { takeTitleFocus } from '../shell/focus';
import { hrefFor, useRoute } from '../shell/router';
import { Button, LinkButton } from '../ui/Button';
import { Pip } from '../ui/pip/Pip';
import { introHref, settingsHref } from './links';
import { StartWhere } from './welcome/StartWhere';
import './WelcomeScreen.css';

// a clock turning back, as the mock's Restore button has it
const IconRestore = () => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M4 12a8 8 0 1 0 2.4-5.7" />
    <path d="M4 4v4.5h4.5" />
    <path d="M12 8v4l2.8 1.8" />
  </svg>
);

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
  const { rest } = useRoute();
  return rest[0] === 'where' ? <StartWhere /> : <Welcome />;
}

function Welcome() {
  const save = useSaveActions();
  useEffect(takeTitleFocus, []);
  const leave = (href: string) => () => {
    save.update(markWelcomed);
    window.location.hash = href;
  };
  return (
    <div className="welcome">
      <div className="welcome-top">
        <Wordmark />
        {/* a returning player with a backup code (hunt B6): "Restore" alone under 360px wide */}
        <a
          className="welcome-restore"
          href={settingsHref('restore')}
          aria-label="Restore your progress from a backup code"
        >
          <IconRestore />
          <span>
            Restore<span className="welcome-restore-more"> progress</span>
          </span>
        </a>
      </div>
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
        {/* a player who knows the rules picks where to start (C3): Basics from Scanning, or a level's check */}
        <LinkButton variant="white" href={hrefFor('welcome', 'where')}>
          I know sudoku
        </LinkButton>
      </div>
    </div>
  );
}
