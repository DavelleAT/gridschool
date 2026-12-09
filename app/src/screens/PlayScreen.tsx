// Play: #/play is the setup (Continue, a new puzzle's level and how); #/play/game is the puzzle itself (playing,
// paused, solved), full screen without the tab pill.
import { useEffect, useRef } from 'react';
import { useSaveStatus } from '../save';
import { requestTitleFocus } from '../shell/focus';
import { useRoute } from '../shell/router';
import { ToastProvider } from '../ui/Toast';
import { useToast } from '../ui/useToast';
import { PlayGame } from './play/PlayGame';
import { PlaySetup } from './play/PlaySetup';
import './play/Play.css';

export const PLAY_GAME = 'game';
/** Draft copy (D-screens has none; for the owner to check): storage refused a write; progress stays in memory. */
export const SAVE_FAILED = 'Couldn’t save on this device. Keep this tab open for now.';

/** saveFailed: a calm toast, once each time saving starts failing. */
function SaveFailedToast() {
  const { saveFailed } = useSaveStatus();
  const toast = useToast();
  useEffect(() => {
    if (saveFailed) toast(SAVE_FAILED);
  }, [saveFailed, toast]);
  return null;
}

export default function PlayScreen() {
  const { rest } = useRoute();
  const view = rest[0] === PLAY_GAME ? 'game' : 'setup';
  // moving between setup and a puzzle: the top of the page, and focus to the new title (the shell does this for
  // screen changes; these are two views of one screen)
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo(0, 0);
    requestTitleFocus();
  }, [view]);
  return (
    <ToastProvider>
      <SaveFailedToast />
      {view === 'game' ? <PlayGame key="game" /> : <PlaySetup key="setup" />}
    </ToastProvider>
  );
}
