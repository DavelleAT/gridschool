import { useState } from 'react';
import { installEnv, needsIosInstallHelp } from '../../shell/install';
import { Dialog } from '../../ui/Dialog';
import { IconChevron, IconExternal } from '../../ui/icons';
import { Pip } from '../../ui/pip/Pip';
import { Wordmark } from '../WelcomeScreen';
import { SubHeader } from './SubHeader';

/** About (D-screens about): the maker's note (the live app's words), version and fonts. Start over is in Settings,
 * under Your progress (C36). */
export function AboutPage() {
  const [why, setWhy] = useState(false);
  const [iosHelp] = useState(() => needsIosInstallHelp(installEnv()));
  return (
    <div className="settings settings-page">
      <SubHeader title="About" />
      <div className="settings-brand">
        <Wordmark />
        {/* the note has its own Pip (D25) */}
        <span className={why ? 'settings-pip-away' : undefined}>
          <Pip pose="pointing" size={76} flip />
        </span>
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
    </div>
  );
}
