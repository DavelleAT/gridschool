// Someone who came by a friend's link finds the puzzle they just had on it, and the buttons that fit how far they got.
// Welcome: the name, a real board you can play with (tap a number and it wakes up and looks along its row, column and
// box; its eyes follow your finger), then the two ways in. "I know sudoku" opens Start where? over it (#/welcome/where),
// and Restore progress a sheet of its own (#/welcome/restore).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { getSaveStore, markIntro, markWelcomed, useSave, useSaveActions, type Recipe } from '../save';
import { takeTitleFocus } from '../shell/focus';
import { closeTo, hrefFor, useRoute } from '../shell/router';
import { Board } from '../ui/board/Board';
import { beamsOf, parseGrid } from '../ui/board/boardLogic';
import { Button, LinkButton } from '../ui/Button';
import { Logo } from '../ui/Logo';
import { motionOn } from '../ui/motion';
import { BrandTop } from '../ui/ScreenHeader';
import { Name } from './dare/Name';
import { introHref } from './links';
import { startNewPuzzle } from './play/model';
import { useGiven, useOpen } from './play/openPuzzle';
import { useStartExtra } from './play/useStartExtra';
import { RestoreSheet } from './settings/RestoreSheet';
import { visitOf, type Visit } from './visit';
import { StartWhere } from './welcome/StartWhere';
import './WelcomeScreen.css';

/** The board Scanning is taught on. */
const BOARD = parseGrid('000028007042000069070030005021600003003000008000372004234809006080000032567240981');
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
  // as it was on arrival: leaving counts as welcomed, and the board stays until the next page is here
  const [visit] = useState(() => visitOf(getSaveStore().get()));
  const { given, b } = visit ?? { given: BOARD, b: BOARD };
  const first = visit ? firstAwake(visit) : FIRST;
  const [awake, setAwake] = useState(first);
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
    <div className={'welcome' + (visit && visit.stage !== 'solved' ? ' has-three' : '')}>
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
          values={b}
          given={given.map(Boolean)}
          awake={[{ cell: awake, at: 'around' }]}
          beams={beamsOf(awake).map((b, k) => ({ ...b, delay: DELAYS[k] ?? 0 }))}
          onSelect={(i) => {
            setAwake(b[i] ? i : first);
          }}
          label={`${visit ? LABEL[visit.stage] : 'A sudoku'}. Tap a number to see its row, column and box.`}
        />
      </div>
      <div className="welcome-go">{visit ? <After visit={visit} /> : <WaysIn />}</div>
    </div>
  );
}

const LABEL: Record<Visit['stage'], string> = {
  solved: 'The sudoku you solved',
  half: 'Your sudoku so far',
  closed: 'The sudoku sent to you',
};
/** The last number they put in, or one near the middle. */
const firstAwake = ({ last, b }: Visit): number =>
  last >= 0 && b[last] ? last : b.findIndex((n, i) => n > 0 && i > 38);

function WaysIn({ after = false }: { after?: boolean }) {
  const save = useSaveActions();
  return (
    <>
      <Button
        variant={after ? 'quiet' : 'main'}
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
    </>
  );
}
/** The next Easy puzzle is left out. */
const pastEasy: Recipe = (s) => {
  const n = [...s.play.n];
  n[0] = (n[0] ?? 0) + 1;
  return { ...s, play: { ...s.play, n } };
};
/** After a friend's puzzle: solved, left halfway, or closed before it was started. */
function After({ visit }: { visit: Visit }): ReactNode {
  const save = useSaveActions();
  const open = useOpen();
  const { start, asking } = useStartExtra();
  // the next Easy one can be the very puzzle they were sent. Not here yet, nobody can say it isn't
  const n = useSave((s) => s.play.n[0] ?? 0);
  const next = useGiven(0, visit.stage === 'solved' ? n : -1);
  const again = !next || next.join('') === visit.given.join('');
  if (visit.stage === 'solved')
    return (
      <>
        <LinkButton href={hrefFor('welcome', 'where')}>Learn harder ones</LinkButton>
        <Button
          variant="quiet"
          onClick={() => {
            save.update(markIntro('skipped'));
            const fresh = startNewPuzzle(0, getSaveStore().get().play.mode);
            open(0, again ? (s) => fresh(pastEasy(s)) : fresh);
          }}
        >
          New puzzle
        </Button>
      </>
    );
  if (visit.stage === 'half')
    return (
      <>
        <Button
          onClick={() => {
            open({ x: visit.name });
          }}
        >
          Keep playing
        </Button>
        <WaysIn after />
      </>
    );
  const { link } = visit;
  return (
    <>
      <WaysIn />
      {link ? (
        <Button
          variant="quiet"
          onClick={() => {
            start({ name: link.name, kind: link.kind, friend: link.friend });
          }}
        >
          Play {link.by ? <Name name={link.by} /> : 'the'}
          {link.by ? '’s puzzle' : ' puzzle'}
        </Button>
      ) : null}
      {asking}
    </>
  );
}
