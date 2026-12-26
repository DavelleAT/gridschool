// The end of a puzzle that came from a friend: both times when theirs came with it, and one tap sends yours back. Without a
// time there's no one to beat, only yours to send. One you'd solved before says your time and nothing about winning.
import { useMemo, useState } from 'react';
import { canSend, cleanName, type PlayGame, type Solve } from '../../engine';
import {
  keepOwnSolve,
  markSentBack,
  ownSolve,
  readDares,
  setDareName,
  useSave,
  useSaveActions,
  type FriendSolve,
  type OwnSolve,
} from '../../save';
import { navigate } from '../../shell/router';
import { Button } from '../../ui/Button';
import { guardDoubleTap } from '../../ui/guard';
import { dareWords, dayOf, isReplay, linkOf, replyWords, rivalOf, solveOf } from './dareModel';
import { Ending } from './Ending';
import { NameField } from './Name';
import { usePicture } from './picture';
import { useShare } from './useShare';

interface Props {
  given: readonly number[];
  solution: readonly number[];
  last: number;
  day: string | null;
  me: OwnSolve;
  /** null: it came without a time, or this isn't your first solve */
  them: FriendSolve | null;
  /** it can go back: your first solve */
  first: boolean;
  onNew: () => void;
}
/** Both times, with yours to send back. */
export function YourEnd({ given, solution, last, day, me, them, first, onNew }: Props) {
  const welcomed = useSave((s) => s.app.welcomed);
  const { name, asked } = useSave(readDares);
  const own = useSave((s) => ownSolve(s, me.puzzle));
  const { update } = useSaveActions();
  const share = useShare();
  const [typed, setTyped] = useState('');
  const toSend = first && canSend(me.secs) && !(them ? them.back : own?.back);
  const ask = toSend && !asked;
  const mine: Solve = { ...me, name: ask ? cleanName(typed) : name };
  const picture = usePicture(given, toSend ? (them ?? mine) : null, them ? mine : undefined);
  const leave = () => {
    // someone new comes in by Welcome, with this puzzle on it
    navigate(welcomed ? 'today' : 'welcome');
  };
  const send = async () => {
    const going = share({
      url: linkOf(given, { day, by: '', solves: them ? [them, mine] : [mine] }),
      text: them ? replyWords(mine) : dareWords(mine),
      picture: picture.take(),
    });
    update(keepOwnSolve(me));
    if (ask) update(setDareName(typed));
    if (await going) update(markSentBack(me.puzzle, them?.id ?? null));
  };
  return (
    <Ending
      given={given}
      solution={solution}
      last={last}
      left={them}
      right={mine}
      slot={ask ? <NameField slot value={typed} onChange={setTyped} /> : undefined}
      onClose={leave}
    >
      {toSend ? (
        <Button
          onClick={(e) => {
            // New puzzle takes its place
            guardDoubleTap(e);
            void send();
          }}
        >
          {them ? 'Send yours back' : 'Send your time back'}
        </Button>
      ) : welcomed ? (
        <Button onClick={onNew}>New puzzle</Button>
      ) : (
        <Button onClick={leave}>Open Gridschool</Button>
      )}
    </Ending>
  );
}

/** The puzzle has just been finished. */
export function DareEnd({ game, onNew }: { game: PlayGame; onNew: () => void }) {
  const save = useSave((s) => s);
  const me = useMemo(() => solveOf(game.given, game), [game]);
  return (
    <YourEnd
      given={game.given}
      solution={game.solution}
      last={game.placed >= 0 ? game.placed : (game.data.last?.cell ?? game.given.lastIndexOf(0))}
      day={dayOf(game)}
      me={me}
      them={rivalOf(save, game) ?? null}
      first={!isReplay(save, game)}
      onNew={onNew}
    />
  );
}
