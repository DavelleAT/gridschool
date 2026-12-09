// Play: #/play is the setup (Continue, a new puzzle's level and how); #/play/game is the puzzle itself (playing,
// paused, solved), full screen without the tab pill.
import { useEffect, useRef } from 'react';
import { requestTitleFocus } from '../shell/focus';
import { useRoute } from '../shell/router';
import { ToastProvider } from '../ui/Toast';
import { PlayGame } from './play/PlayGame';
import { PlaySetup } from './play/PlaySetup';
import './play/Play.css';

export const PLAY_GAME = 'game';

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
  return <ToastProvider>{view === 'game' ? <PlayGame key="game" /> : <PlaySetup key="setup" />}</ToastProvider>;
}
