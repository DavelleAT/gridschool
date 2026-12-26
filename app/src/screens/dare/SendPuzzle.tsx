// Send puzzle: a link that holds the puzzle's first numbers. From Solved it can carry your time and a picture of the solve,
// so whoever opens it has something to beat; the sheet has the one switch. One that isn't finished has no time, and
// neither has one you'd solved before. The name is asked for the first time, and not again (Settings changes it).
import { useState } from 'react';
import { cleanName, type PlayGame, type Solve } from '../../engine';
import { getSaveStore, keepOwnSolve, readDares, setDareName, useSave, useSaveActions, useSettings } from '../../save';
import { Dialog } from '../../ui/Dialog';
import { feedback } from '../../ui/feedback';
import { Switch } from '../../ui/Switch';
import { canDare, dareWords, dayOf, linkOf, solveOf } from './dareModel';
import { NameField } from './Name';
import { usePicture } from './picture';
import { useShare } from './useShare';
import './dare.css';

export function SendPuzzle({ game, className = 'ui-word-btn' }: { game: PlayGame; className?: string }) {
  const [open, setOpen] = useState(false);
  const share = useShare();
  const timed = useSave((s) => canDare(s, game));
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          feedback('tap');
          const { asked, name } = readDares(getSaveStore().get());
          // nothing to choose: straight to the phone's own sheet
          if (asked && !timed) void share({ url: linkOf(game.given, { day: dayOf(game), by: name, solves: [] }) });
          else setOpen(true);
        }}
      >
        Send puzzle
      </button>
      {open ? (
        <SendSheet
          game={game}
          timed={timed}
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

function SendSheet({ game, timed, onClose }: { game: PlayGame; timed: boolean; onClose: () => void }) {
  const saved = useSave(readDares);
  const { update } = useSaveActions();
  const [{ showTimer }] = useSettings();
  const share = useShare();
  const [ask] = useState(!saved.asked);
  const [typed, setTyped] = useState(saved.name);
  // someone who has put the clock away starts without it
  const [on, setOn] = useState(timed && showTimer);
  const name = cleanName(typed);
  const own = solveOf(game.given, game);
  const solve: Solve | null = timed ? { ...own, name } : null;
  const picture = usePicture(game.given, solve);
  const send = () => {
    const day = dayOf(game);
    void share(
      solve && on
        ? {
            url: linkOf(game.given, { day, by: '', solves: [solve] }),
            text: dareWords(solve),
            picture: picture.take(),
          }
        : { url: linkOf(game.given, { day, by: name, solves: [] }) },
    );
    if (ask) update(setDareName(name));
    // one solved before solves were kept: it's yours when the link comes back
    if (solve && on) update(keepOwnSolve(own));
    onClose();
  };
  const field = ask ? <NameField value={typed} onChange={setTyped} /> : null;
  return (
    <Dialog open title="Send puzzle" onClose={onClose} actions={[{ label: 'Send', onClick: send }]}>
      {solve ? (
        <div className={'send-sheet' + (on ? '' : ' is-off')}>
          <div className="send-pic">
            {picture.url ? <img src={picture.url} alt="The picture that goes with it" aria-hidden={!on} /> : null}
          </div>
          <div className="send-set">
            <label className="send-row" htmlFor="send-time">
              <b>My time</b>
              <Switch id="send-time" checked={on} onChange={setOn} label="My time" />
            </label>
            {field}
          </div>
        </div>
      ) : (
        field
      )}
    </Dialog>
  );
}
