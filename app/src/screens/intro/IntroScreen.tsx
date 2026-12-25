// How sudoku works, #/intro/1 to #/intro/10: nine steps on the lessons' stage (IntroSteps), then a first sudoku to finish
// (FirstSudoku). Finishing it, or skipping, is recorded in the save, so Today opens on a lesson instead; finishing
// it the first time is also that day's work. The x goes back to where it was opened from: Welcome, Today or Settings.
import { useState } from 'react';
import { finishIntro, getSaveStore, markIntro, useSaveActions } from '../../save';
import { closeBack, navigate, useRoute } from '../../shell/router';
import { useToast } from '../../ui/useToast';
import { FirstSudoku } from './FirstSudoku';
import { IntroSteps } from './IntroSteps';
import { INTRO_STEPS, type IntroStep } from './introLogic';

const close = () => {
  closeBack('today');
};

export default function IntroScreen() {
  const n = Number(useRoute().rest[0] ?? '1');
  const save = useSaveActions();
  const toast = useToast();
  // someone who has finished it, or skipped it before, has nothing to skip
  const [first] = useState(() => !getSaveStore().get().app.intro);
  if (n === INTRO_STEPS)
    return (
      <FirstSudoku
        onClose={close}
        onDone={() => {
          save.update(finishIntro());
        }}
      />
    );
  const skip = () => {
    save.update(markIntro('skipped'));
    navigate('learn');
    toast('How sudoku works is in Settings.');
  };
  return (
    <IntroSteps
      step={(Number.isInteger(n) && n > 0 && n < INTRO_STEPS ? n : 1) as IntroStep}
      onClose={close}
      onSkip={first ? skip : null}
    />
  );
}
