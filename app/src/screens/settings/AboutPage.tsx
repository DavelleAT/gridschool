import { useEffect, useState } from 'react';
import { takeTitleFocus } from '../../shell/focus';
import { installEnv, needsIosInstallHelp } from '../../shell/install';
import { closeTo } from '../../shell/router';
import { useFieldTop } from '../../shell/theme';
import { LinkButton } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { Eyes } from '../../ui/board/Eyes';
import { IconBack } from '../../ui/icons';
import { StageTop } from '../../ui/ScreenHeader';

/** About: the maker's note, word for word as the owner wrote it, under two numbers looking at each other; the version is
 *  at the bottom. Green all the way down. */
export function AboutPage() {
  const [iosHelp] = useState(() => needsIosInstallHelp(installEnv()));
  useFieldTop();
  useEffect(takeTitleFocus, []);
  return (
    <div className="about ui-field">
      <StageTop
        leading={
          <IconButton
            label="Back to Settings"
            onClick={() => {
              closeTo('settings');
            }}
          >
            <IconBack />
          </IconButton>
        }
      />
      <div className="about-note">
        <div className="about-pair" aria-hidden="true">
          <span>
            <b>
              2<Eyes d={2} look={[1, 0]} />
            </b>
          </span>
          <span>
            <b>
              3<Eyes d={3} look={[-1, 0]} />
            </b>
          </span>
        </div>
        <h1 id="screen-title" tabIndex={-1}>
          Hi, I’m Davelle.
        </h1>
        <p>
          I’m a college senior. Gridschool started as a project in my software development class, but it became a
          passion project because my partner and I are addicted to getting good at sudoku.
        </p>
        <p>I made it with them in mind, and for us to play and learn together.</p>
        <LinkButton
          variant="line"
          block={false}
          href="https://www.linkedin.com/in/davelleat/"
          target="_blank"
          rel="noopener"
        >
          Say hi on LinkedIn
          <span className="sr-only"> (opens outside the app)</span>
        </LinkButton>
      </div>
      <div className="about-foot">
        {iosHelp ? (
          <p>
            <b>Install the app</b> Tap Share, then Add to Home Screen.
          </p>
        ) : null}
        <p>Version 3.0</p>
      </div>
    </div>
  );
}
