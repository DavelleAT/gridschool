// Welcome: the name, a real board you can play with (tap a number and it wakes up and looks along its row, column and
// box; its eyes follow your finger), then the two ways in. "I know sudoku" opens Start where? over it (#/welcome/where),
// and Restore progress a sheet of its own (#/welcome/restore).
import { useEffect, useRef, useState } from 'react';
import { markWelcomed, useSaveActions } from '../save';
import { takeTitleFocus } from '../shell/focus';
import { closeTo, hrefFor, useRoute } from '../shell/router';
import { Board } from '../ui/board/Board';
import { beamsOf, parseGrid } from '../ui/board/boardLogic';
import { Button, LinkButton } from '../ui/Button';
import { Logo } from '../ui/Logo';
import { motionOn } from '../ui/motion';
import { BrandTop } from '../ui/ScreenHeader';
import { introHref } from './links';
import { RestoreSheet } from './settings/RestoreSheet';
import { StartWhere } from './welcome/StartWhere';
import './WelcomeScreen.css';

/** The board Scanning is taught on. */
const BOARD = parseGrid('000028007042000069070030005021600003003000008000372004234809006080000032567240981');
const GIVEN = BOARD.map((v) => v > 0);
const FIRST = 59;
/** One line after another: the row, the column, the box (seconds). */
const DELAYS = [0.1, 0.3, 0.5];

const back = () => {
  closeTo('welcome');
};

export default function WelcomeScreen() {
  const { rest } = useRoute();
  return (
    <>
      <Welcome />
      {rest[0] === 'where' ? <StartWhere onClose={back} /> : null}
      {rest[0] === 'restore' ? <RestoreSheet onClose={back} /> : null}
    </>
  );
}

function Welcome() {
  const save = useSaveActions();
  const [awake, setAwake] = useState(FIRST);
  const board = useRef<HTMLDivElement>(null);
  useEffect(takeTitleFocus, []);
  // the eyes follow the finger, or the pointer
  useEffect(() => {
    const follow = (e: PointerEvent) => {
      const eyes = board.current?.querySelector<HTMLElement>('.board-eyes');
      if (!eyes || !motionOn()) return;
      const r = eyes.getBoundingClientRect();
      const dx = e.clientX - r.x - r.width / 2,
        dy = e.clientY - r.y - r.height / 2,
        far = Math.max(Math.hypot(dx, dy), 14);
      eyes.style.setProperty('--lx', (dx / far).toFixed(2));
      eyes.style.setProperty('--ly', (dy / far).toFixed(2));
    };
    window.addEventListener('pointermove', follow);
    window.addEventListener('pointerdown', follow);
    return () => {
      window.removeEventListener('pointermove', follow);
      window.removeEventListener('pointerdown', follow);
    };
  }, []);
  return (
    <div className="welcome">
      <BrandTop mark>
        <a className="ui-word-btn" href={hrefFor('welcome', 'restore')}>
          Restore progress
        </a>
      </BrandTop>
      <div className="welcome-name">
        <Logo />
        <h1 id="screen-title" tabIndex={-1}>
          gridschool
        </h1>
      </div>
      <div className="welcome-art">
        <Board
          ref={board}
          values={BOARD}
          given={GIVEN}
          awake={[{ cell: awake, at: 'around' }]}
          beams={beamsOf(awake).map((b, k) => ({ ...b, delay: DELAYS[k] ?? 0 }))}
          onSelect={(i) => {
            setAwake(BOARD[i] ? i : FIRST);
          }}
          label="A sudoku. Tap a number to see its row, column and box."
        />
      </div>
      <div className="welcome-go">
        <Button
          onClick={() => {
            // leaving it either way counts as welcomed, so a new visit opens on Today
            save.update(markWelcomed);
            window.location.hash = introHref(1);
          }}
        >
          Start with the basics
        </Button>
        <LinkButton variant="quiet" href={hrefFor('welcome', 'where')}>
          I know sudoku
        </LinkButton>
      </div>
    </div>
  );
}
