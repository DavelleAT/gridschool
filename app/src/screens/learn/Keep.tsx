// "Spot a mix of skills", #/keep (Keep sharp in the code and in saves): boards from every skill you've mastered, mixed, on Spot's screen. Close goes back to Today. With
// fewer than two mastered skills there's nothing to mix yet. A round left halfway today goes on, and its ending stays
// until it's closed. With nothing due and today's round done, it rests: All caught up, decided on opening.
import { useState } from 'react';
import { MAIN, S } from '../../engine';
import { getSaveStore, useSaveStatus } from '../../save';
import { closeTo, hrefFor } from '../../shell/router';
import { useLessonKeys } from './lessonKeys';
import { allMastered, lessonOf } from './model';
import { RestPage } from './RestPage';
import { keepCaughtUp, mixIsOpen } from './spotSettings';
import { SpotStream } from './SpotStream';

const TO_TODAY = {
  label: 'Back to Today',
  onClick: () => {
    closeTo('today');
  },
};

export default function Keep() {
  const status = useSaveStatus();
  useLessonKeys(TO_TODAY.onClick);
  const [rest, setRest] = useState(() => {
    const s = getSaveStore().get();
    return !mixIsOpen(s, Date.now()) && keepCaughtUp(s, Date.now());
  });
  const [{ learn, last }] = useState(() => {
    const s = getSaveStore().get();
    return { learn: !allMastered(s), last: MAIN.findLast((t) => lessonOf(s, t).mastered) ?? S.SCAN };
  });
  if (rest)
    return (
      <RestPage
        t={last}
        title="All caught up"
        line="There’ll be a few for you tomorrow."
        close={TO_TODAY}
        main={{ label: 'Play a puzzle instead', href: hrefFor('play') }}
        other={
          learn
            ? { label: 'Learn something new', href: hrefFor('learn') }
            : {
                label: 'Spot a mix of skills',
                onClick: () => {
                  setRest(false);
                },
              }
        }
      />
    );
  return (
    <SpotStream
      key={status.writer === 'active' ? 'a' : 'b'}
      readOnly={!status.canSave}
      empty={
        <RestPage
          t={last}
          title="Nothing to mix yet"
          line="This opens once you’ve mastered two skills."
          close={TO_TODAY}
          main={{ label: 'Go to Learn', href: hrefFor('learn') }}
        />
      }
    />
  );
}
