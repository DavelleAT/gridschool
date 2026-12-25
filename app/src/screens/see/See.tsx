// "What do you see?" Three boards with no skill named: tap a square, cross out a note that can't be right, and the board
// shows what you saw. Then the end, and from one button the same on one long puzzle that carries on from every move. The
// rules are engine/see.ts; what's kept is save/see.ts, and the mix's own record of right answers.
import { useEffect, useState } from 'react';
import {
  SEE_LEAST,
  isAhead,
  loadSeeBoards,
  pickLong,
  pickRound,
  roundText,
  seeBoard,
  type Mix,
  type Move,
  type SeeBoard,
  type SeeFile,
} from '../../engine';
import { getSaveStore, hadBoard, markPractice, readSee, useSaveActions, useSaveStatus } from '../../save';
import { download } from '../../shell/download';
import { closeTo } from '../../shell/router';
import { Stage } from '../../ui/stage/Stage';
import { useLessonKeys } from '../learn/lessonKeys';
import { logAttempt } from '../learn/model';
import { StageTitle } from '../learn/TeachParts';
import { DownloadError } from '../states/DownloadError';
import { Waiting } from '../states/Waiting';
import { seeSkillsOf, turnOf } from '../today/todayModel';
import { SeeAgain } from './SeeAgain';
import { SeeRound } from './SeeRound';
import { SeeEnd, type Got } from './SeeParts';
import { toToday } from './seeWords';

export default function See() {
  const status = useSaveStatus();
  const [file, setFile] = useState<SeeFile | null>(null);
  const [failed, setFailed] = useState(false);
  useLessonKeys(toToday.onClick);
  useEffect(() => {
    let live = true;
    download(loadSeeBoards()).then(
      (f) => {
        if (live) setFile(f);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, []);
  if (failed) return <DownloadError what="your puzzle" leave />;
  if (!file)
    return (
      <Stage>
        <StageTitle name="What do you see?" />
        <Waiting>Getting your puzzle…</Waiting>
      </Stage>
    );
  // when this tab starts saving again, it starts from the save as it is now (as the mix does)
  return <SeeGame key={status.writer === 'active' ? 'a' : 'b'} file={file} readOnly={!status.canSave} />;
}

type Place =
  | { at: 'boards'; n: readonly number[]; k: number }
  | { at: 'end'; again?: Got; back?: Got }
  | { at: 'long'; n: number; k: number };

function SeeGame({ file, readOnly }: { file: SeeFile; readOnly: boolean }) {
  const { update } = useSaveActions();
  // the skills they have when it opens
  const [mix] = useState<Mix>(() => seeSkillsOf(getSaveStore().get()));
  const ready = mix.size >= SEE_LEAST;
  const [place, setPlace] = useState<Place>(() => ({ at: 'boards', n: nextRound(file, mix), k: 0 }));
  const [got, setGot] = useState<readonly Got[]>([]);
  // Today offers it once there are two skills to look for; from its address, it's Today that opens
  useEffect(() => {
    if (!ready) closeTo('today');
  }, [ready]);
  if (!ready) return null;

  /** Something was answered: it's a practice day, and the round's last board fills its row. Past midnight the row can be
   *  the mix's, which is still to do. */
  const answered = (mv: Move | null, done: boolean) => {
    update((s) => {
      const s1 = mv && !isAhead(mv) && mix.has(mv.t) ? logAttempt(mv.t, true)(s) : s;
      return markPractice('keep', done && turnOf(s) === 'see')(s1);
    });
  };
  const long = pickLong(file, mix, readSee(getSaveStore().get()).long);
  const toLong =
    long === undefined
      ? null
      : () => {
          setPlace((p) => ({ at: 'long', n: long, k: 'k' in p ? p.k + 1 : 0 }));
        };
  if (place.at === 'end') {
    const { again, back = null } = place;
    if (again)
      return (
        <SeeAgain
          one={again}
          onBack={() => {
            setPlace({ at: 'end', back: again });
          }}
        />
      );
    return (
      <SeeEnd
        got={got}
        back={back}
        onOpen={(one) => {
          setPlace({ at: 'end', again: one });
        }}
        onLong={toLong}
      />
    );
  }
  if (place.at === 'long')
    return (
      <SeeRound
        key={`long${String(place.k)}`}
        long
        boards={[place.n]}
        boardOf={(n) => seeBoard(file.long[n]?.[0] ?? '')}
        mix={mix}
        readOnly={readOnly}
        onBoard={(n) => {
          update(hadBoard('long', n));
        }}
        onAnswer={(mv) => {
          answered(mv, false);
        }}
        onStart={() => {
          setPlace((p) => ({ at: 'boards', n: nextRound(file, mix), k: 'k' in p ? p.k + 1 : 0 }));
        }}
        onEnd={toLong ?? (() => undefined)}
      />
    );
  return (
    <SeeRound
      key={`boards${String(place.k)}`}
      boards={place.n}
      boardOf={(n): SeeBoard => seeBoard(roundText(file, n) ?? '')}
      mix={mix}
      readOnly={readOnly}
      onBoard={(n) => {
        update(hadBoard('had', n));
      }}
      onAnswer={answered}
      onEnd={(all) => {
        setGot(all);
        setPlace({ at: 'end' });
      }}
    />
  );
}
const nextRound = (file: SeeFile, mix: Mix) => pickRound(file, mix, readSee(getSaveStore().get()).had);
