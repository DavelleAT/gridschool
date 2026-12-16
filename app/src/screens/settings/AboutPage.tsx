import { useState } from 'react';
import { useSaveActions } from '../../save';
import { installEnv, needsIosInstallHelp } from '../../shell/install';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { IconChevron, IconExternal, IconRefresh } from '../../ui/icons';
import { Pip } from '../../ui/pip/Pip';
import { useToast } from '../../ui/useToast';
import { settingsHref, welcomeHref } from '../links';
import { Wordmark } from '../WelcomeScreen';
import { SubHeader } from './SubHeader';

/** About (D-screens about): the maker's note (the live app's words), version, fonts, and Start over. */
export function AboutPage() {
  const { startOver, getStatus } = useSaveActions();
  const toast = useToast();
  const [why, setWhy] = useState(false);
  const [erase, setErase] = useState(false);
  const [iosHelp] = useState(() => needsIosInstallHelp(installEnv()));
  return (
    <div className="settings settings-page">
      <SubHeader title="About" />
      <div className="settings-brand">
        <Wordmark />
        <Pip pose="pointing" size={76} flip />
      </div>
      <div className="ui-olist settings-about" role="list">
        <div role="listitem" className="ui-row-item">
          <button
            type="button"
            className="ui-row"
            onClick={() => {
              setWhy(true);
            }}
          >
            <span className="ui-row-text">
              <b>Why I made this</b>
              <span>The note from the person who made gridschool</span>
            </span>
            <span className="ui-row-end" aria-hidden="true">
              <IconChevron />
            </span>
          </button>
        </div>
        {iosHelp ? (
          <div role="listitem" className="ui-row-item">
            <div className="ui-row">
              <span className="ui-row-text">
                <b>Install the app</b>
                <span>Tap Share, then Add to Home Screen.</span>
              </span>
            </div>
          </div>
        ) : null}
        <div role="listitem" className="ui-row-item">
          <div className="ui-row">
            <span className="ui-row-text">
              <b>Version</b>
              <span>3.0</span>
            </span>
          </div>
        </div>
        <div role="listitem" className="ui-row-item">
          <div className="ui-row">
            <span className="ui-row-text">
              <b>Fonts</b>
              <span>Bricolage Grotesque, Gabarito and Atkinson Hyperlegible Next, under the SIL Open Font License</span>
            </span>
          </div>
        </div>
      </div>
      <Button
        variant="white"
        className="settings-reset"
        onClick={() => {
          setErase(true);
        }}
      >
        Start over from scratch
      </Button>

      <Dialog
        open={why}
        title="Why I made this"
        onClose={() => {
          setWhy(false);
        }}
        actions={[
          {
            label: 'Close',
            variant: 'white',
            onClick: () => {
              setWhy(false);
            },
          },
        ]}
      >
        <p className="settings-why-hi">
          <b>Hi, I’m Davelle.</b> College senior. I made Gridschool.
        </p>
        <p>
          It started as a project in my software development class, but it became a passion project because my partner
          and I are addicted to getting good at sudoku. I made it with them in mind, and for us to play and learn
          together.
        </p>
        <p>
          <a className="settings-link" href="https://www.linkedin.com/in/davelleat/" target="_blank" rel="noopener">
            Say hi on LinkedIn
            <IconExternal />
            <span className="sr-only"> (opens outside the app)</span>
          </a>
        </p>
      </Dialog>

      <Dialog
        open={erase}
        title="Erase all progress?"
        pose="oops"
        onClose={() => {
          setErase(false);
        }}
        actions={[
          {
            label: 'Back up first',
            onClick: () => {
              setErase(false);
              window.location.hash = settingsHref('backup');
            },
          },
          {
            label: 'Yes, start over',
            variant: 'white',
            onClick: () => {
              setErase(false);
              // written before it says so: false means storage didn't take it and nothing changed (A17)
              if (!startOver()) {
                toast('Couldn’t save on this device. Your progress wasn’t changed.');
                return;
              }
              window.location.hash = welcomeHref();
              // erased here, but storage refused the old app's copy (what a rollback reads): not a full success, so the
              // save-failure toast says so instead (Codex re-review #6)
              if (!getStatus().saveFailed) toast('Everything was erased. Fresh start!', <IconRefresh />);
            },
          },
          // a plain way out, not only the corner close (fix T20)
          {
            label: 'Cancel',
            variant: 'ghost',
            onClick: () => {
              setErase(false);
            },
          },
        ]}
      >
        <p>
          Every lesson, streak and puzzle on this phone goes. This can’t be undone. Back up first if you might want it.
        </p>
      </Dialog>
    </div>
  );
}
