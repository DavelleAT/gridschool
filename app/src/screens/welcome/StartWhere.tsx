// "Start where?", the sheet "I know sudoku" opens over Welcome (C3). Basics opens the first lesson, without How sudoku
// works. A later level is reached by passing the check from the level before it (all but one right); missing it starts the
// player on that level instead, losing nothing.
import { useState } from 'react';
import { CHECKPOINTS, GROUPS } from '../../engine';
import { getSaveStore, markIntro, useSaveActions } from '../../save';
import { navigate } from '../../shell/router';
import { Dialog } from '../../ui/Dialog';
import { LinkRow, OutlineList } from '../../ui/Rows';
import { checkStart, idOf, recordCheck, startCheck } from '../learn/model';
import { levelWords } from '../play/extraPuzzle';
import { visitOf } from '../visit';
import './StartWhere.css';

/** The levels a player can start at: the four with a check before the next (Final step comes after Expert). */
const LEVELS = CHECKPOINTS.map((c) => GROUPS[c.level]?.[0] ?? '');

export function StartWhere({ onClose }: { onClose: () => void }) {
  const save = useSaveActions();
  // a friend's puzzle, solved with no hint, used what the Basics teach: it stands in for their check
  const [solved] = useState(() => {
    const visit = visitOf(getSaveStore().get());
    return visit?.stage === 'solved' && visit.alone ? levelWords(visit.given) : null;
  });
  const start = (k: number) => {
    const check = startCheck(k),
      stood = solved && check?.level === 0 ? checkStart(check, check.plan.length, check.plan.length) : undefined;
    if (check && stood !== undefined) {
      save.update(recordCheck(check, check.plan.length, check.plan.length));
      save.update(markIntro('skipped'));
      navigate('learn', idOf(stood));
      return;
    }
    const first = GROUPS[0]?.[2][0];
    save.update(markIntro('skipped'));
    if (check) navigate('learn', 'checkpoint', check.id, 'start');
    else navigate('learn', first !== undefined ? idOf(first) : 'scan');
  };
  return (
    <Dialog open title="Start where?" onClose={onClose}>
      <p>To skip ahead, pass a short check.</p>
      <div className="welcome-where">
        <OutlineList label="Levels">
          {LEVELS.map((name, k) => (
            <LinkRow
              key={name}
              title={name}
              {...(solved && startCheck(k)?.level === 0 ? { sub: `No check: you solved ${solved}` } : {})}
              onClick={() => {
                start(k);
              }}
            />
          ))}
        </OutlineList>
      </div>
    </Dialog>
  );
}
