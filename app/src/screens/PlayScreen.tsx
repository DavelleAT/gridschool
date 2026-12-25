// Play: #/play is the setup (Continue, a new puzzle's level and how); #/play/game is a level's puzzle (playing, paused,
// solved) and #/play/skill the one for a skill, both full screen without the tab pill.
import { useEffect, useRef } from 'react';
import { requestTitleFocus } from '../shell/focus';
import { useRoute } from '../shell/router';
import { PlayGame } from './play/PlayGame';
import { PlaySetup } from './play/PlaySetup';
import './play/Play.css';

export default function PlayScreen() {
  const { rest } = useRoute();
  const view = rest[0] === 'game' || rest[0] === 'skill' ? rest[0] : 'setup';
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
  return <>{view === 'setup' ? <PlaySetup key="setup" /> : <PlayGame key={view} skill={view === 'skill'} />}</>;
}
