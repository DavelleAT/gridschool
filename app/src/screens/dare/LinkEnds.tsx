// A link that opens on an ending: a reply, with both times in it, or a dare for a puzzle this phone has solved already.
// A link gets forwarded, and a group reads all of them, so "You" is only ever a solve this phone made: every solve has a
// number of its own, and this phone knows its own. Anyone else sees the two names, or Sender and Friend, and can play it.
import { useEffect, useState, type ReactNode } from 'react';
import { bestOf, playPuzzle, type Board, type Dare, type Solve } from '../../engine';
import {
  getSaveStore,
  keepFriendSolve,
  keepOwnSolve,
  localDay,
  puzzleKey,
  readDares,
  useSave,
  useSaveActions,
  useSaveStatus,
  type OwnSolve,
} from '../../save';
import { closeBack, navigate } from '../../shell/router';
import { Button } from '../../ui/Button';
import { AskNew } from '../play/AskNew';
import { startNewPuzzle } from '../play/model';
import { useOpen, useOpenPuzzle } from '../play/openPuzzle';
import { useNewPuzzle } from '../play/useNewPuzzle';
import { useStartExtra } from '../play/useStartExtra';
import { setClosedLink } from '../visit';
import { YourEnd } from './DareEnd';
import { firstSolve, linkOf } from './dareModel';
import { Ending } from './Ending';
import { useShare } from './useShare';

interface Props {
  name: string;
  given: Board;
  solution: Board;
  dare: Dare;
}
/** `children`: the puzzle to play, when there's no ending to show. */
export function LinkEnd({ children, ...link }: Props & { children: ReactNode }) {
  const { given, dare } = link;
  const [first, second] = dare.solves;
  // as it was when the link opened
  const [own] = useState(() => firstSolve(getSaveStore().get(), given, dare.day));
  if (!first) return children;
  const mine = own && [first, second].find((x) => x?.id === own.id);
  // the reply to yours, or yours to theirs
  if (own && mine && second)
    return <Yours {...link} own={own} them={mine === first ? second : first} back={mine === first} />;
  // your own dare: nobody to beat
  if (own && mine) return <Yours {...link} own={own} them={null} back={false} />;
  if (second) return <Theirs {...link} left={first} right={second} solved={!!own} />;
  return own ? <Already {...link} own={own} them={first} /> : children;
}

/** The last square of a solve, as far as it says; else the puzzle's last empty one. */
const lastOf = (given: Board, { at }: Solve | OwnSolve): number => {
  const k = at?.lastIndexOf('_') ?? -1;
  return k < 0 ? given.lastIndexOf(0) : (given.flatMap((n, i) => (n ? [] : [i]))[k] ?? given.lastIndexOf(0));
};
const leave = () => {
  if (getSaveStore().get().app.welcomed) closeBack('today');
  else navigate('welcome');
};
/** The day's has both times on Today too, until midnight. `sent`: yours has gone to them already. */
function useKeep({ given, dare }: Pick<Props, 'given' | 'dare'>, them: Solve | null, always: boolean, sent: boolean) {
  const { update } = useSaveActions();
  const [keep] = useState(() => them && (always || dare.day === localDay(new Date())));
  useEffect(() => {
    if (!keep || !them) return;
    update(keepFriendSolve({ ...them, puzzle: puzzleKey(given), ...(sent ? { back: true as const } : {}) }));
  }, [keep, them, given, sent, update]);
}

/** Someone new comes in by Welcome first, as at the end of a game (YourEnd). */
function NewPuzzle({ onClick }: { onClick: () => void }) {
  const welcomed = useSave((s) => s.app.welcomed);
  return welcomed ? <Button onClick={onClick}>New puzzle</Button> : <Button onClick={leave}>Open Gridschool</Button>;
}

/** Solved here before the dare came: straight to both times, with yours to send back. */
function Already({ given, solution, dare, own, them }: Props & { own: OwnSolve; them: Solve }) {
  const { startNew, asking } = useNewPuzzle();
  const { update } = useSaveActions();
  useKeep({ given, dare }, them, true, false);
  useEffect(() => {
    update(keepOwnSolve(own));
  }, [own, update]);
  const back = useSave((s) => readDares(s).friends.some((x) => x.id === them.id && x.puzzle === own.puzzle && x.back));
  const [friend] = useState(() => ({ ...them, puzzle: own.puzzle }));
  return (
    <>
      <YourEnd
        given={given}
        solution={solution}
        last={lastOf(given, own)}
        day={dare.day}
        me={own}
        them={back ? { ...friend, back: true } : friend}
        first
        onNew={startNew}
      />
      {asking}
    </>
  );
}

/** Your own solve is in the link: what's kept here says how it went, not the link. */
function Yours({
  given,
  solution,
  dare,
  own,
  them,
  back,
}: Props & { own: OwnSolve; them: Solve | null; back: boolean }) {
  const { name } = useSave(readDares);
  const welcomed = useSave((s) => s.app.welcomed);
  const { startNew, asking } = useNewPuzzle();
  useKeep({ given, dare }, them, false, true);
  return (
    <>
      <Ending
        given={given}
        solution={solution}
        last={lastOf(given, own)}
        left={them}
        right={{ ...own, name }}
        onClose={leave}
      >
        {back && !dare.day && welcomed ? <SendNew /> : <NewPuzzle onClick={startNew} />}
      </Ending>
      {asking}
    </>
  );
}

/** Two other people's. The board gives nothing away, and the better time is there to beat. */
function Theirs({
  name,
  given,
  solution,
  dare,
  left,
  right,
  solved,
}: Props & { left: Solve; right: Solve; solved: boolean }) {
  const { canSave } = useSaveStatus();
  const welcomed = useSave((s) => s.app.welcomed);
  const { startNew, asking } = useNewPuzzle();
  const { start, asking: full } = useStartExtra();
  const best = bestOf([left, right]) ?? left;
  const link = {
    name,
    kind: dare.day ? ('day' as const) : ('sent' as const),
    friend: { ...best, puzzle: puzzleKey(given) },
  };
  return (
    <>
      <Ending
        given={given}
        solution={solved ? solution : undefined}
        last={given.lastIndexOf(0)}
        left={left}
        right={right}
        mine={false}
        onClose={() => {
          if (!welcomed && !solved) setClosedLink({ ...link, given, by: best.name });
          leave();
        }}
      >
        {!solved ? (
          <Button
            disabled={!canSave}
            onClick={() => {
              start({ ...link, replace: true });
            }}
          >
            Play this puzzle
          </Button>
        ) : (
          <NewPuzzle onClick={startNew} />
        )}
      </Ending>
      {asking}
      {full}
    </>
  );
}

/** One more, in one tap: the next Easy puzzle goes to them, and opens here. One left open there isn't lost without a yes. */
function SendNew() {
  const { canSave } = useSaveStatus();
  const mode = useSave((s) => s.play.mode);
  const n = useSave((s) => s.play.n[0] ?? 0);
  const { name } = useSave(readDares);
  const share = useShare();
  const open = useOpen();
  const there = useOpenPuzzle(0);
  const [asking, setAsking] = useState(false);
  // on hand before the tap
  const [given, setGiven] = useState<Board | null>(null);
  useEffect(() => {
    let live = true;
    playPuzzle(0, n).then(
      (p) => {
        if (live) setGiven(p.given);
      },
      () => {
        /* no connection: there's nothing to send */
      },
    );
    return () => {
      live = false;
    };
  }, [n]);
  const send = async () => {
    if (!given) return;
    if (await share({ url: linkOf(given, { day: null, by: name, solves: [] }) })) open(0, startNewPuzzle(0, mode));
  };
  return (
    <>
      <Button
        disabled={!given || !canSave}
        onClick={() => {
          if (there) setAsking(true);
          else void send();
        }}
      >
        Send a new one
      </Button>
      <AskNew
        open={asking}
        at={0}
        onClose={() => {
          setAsking(false);
        }}
        onKeep={() => {
          open(0);
        }}
        onStart={() => void send()}
      />
    </>
  );
}
