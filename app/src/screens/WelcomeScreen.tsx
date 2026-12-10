// Welcome (D-screens "welcome"): B's layout with A's color and motion. The wordmark, the huge headline, number
// stickers in a loose arc over a box with its found 7, Pip leaning in, one line, and two ways in.
// Leaving it either way counts as welcomed, so a new visit opens on Today.
import { useEffect, type CSSProperties } from 'react';
import { markIntro, markWelcomed, useSaveActions } from '../save';
import { takeTitleFocus } from '../shell/focus';
import { Button } from '../ui/Button';
import { Pip } from '../ui/pip/Pip';
import { introHref, lessonHref, settingsHref } from './links';
import './WelcomeScreen.css';

// [digit, color, x, y, size, rotation] (D-screens WST, on the 402 design)
const STICKERS: readonly [number, string, number, number, number, number][] = [
  [3, 'mint', 18, 18, 48, -8],
  [9, 'tang', 112, 0, 42, 6],
  [4, 'pink', 206, 14, 44, -5],
  [5, 'blue', 300, 40, 40, 9],
];
const BOX = ['8', '', '1', '', '6', '', '3', '', '7'];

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
        {STICKERS.map(([n, c, x, y, s, r], k) => (
          <span
            key={n}
            className="welcome-sticker"
            style={
              {
                left: `${String((x / 402) * 100)}%`,
                top: `${String(y)}px`,
                '--s': `${String(s)}px`,
                '--c': `var(--${c})`,
                '--cd': `var(--${c}-d)`,
                rotate: `${String(r)}deg`,
                '--d': `${String(300 + k * 80)}ms`,
              } as CSSProperties
            }
          >
            {n}
          </span>
        ))}
        <span className="welcome-floor" />
        <div className="welcome-box">
          {BOX.map((d, k) => (
            <span key={k} className={k === 8 ? 'is-found' : undefined}>
              {d}
            </span>
          ))}
        </div>
        <span className="welcome-pip">
          <Pip pose="pointing" size={128} flip />
        </span>
      </div>
      <p className="welcome-sub">
        Short lessons show you where to look. Small puzzles let you try it. Pip helps when you’re stuck.
      </p>
      <div className="welcome-acts">
        <Button onClick={leave(introHref(1))}>Let’s go</Button>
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
