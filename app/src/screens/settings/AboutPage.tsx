import { useEffect, useState } from 'react';
import { takeTitleFocus } from '../../shell/focus';
import { installEnv, needsIosInstallHelp } from '../../shell/install';
import { closeTo } from '../../shell/router';
import { useFieldTop } from '../../shell/theme';
import { LinkButton } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { IconBack } from '../../ui/icons';
import { StageTop } from '../../ui/ScreenHeader';

/** About: the maker's note, word for word as the owner wrote it, then the version and the fonts. */
export function AboutPage() {
  const [iosHelp] = useState(() => needsIosInstallHelp(installEnv()));
  useFieldTop();
  useEffect(takeTitleFocus, []);
  return (
    <div className="about">
      <div className="about-field ui-field">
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
          <h1 id="screen-title" tabIndex={-1}>
            Why I made this
          </h1>
          <p>
            <b>Hi, I’m Davelle.</b> College senior. I made Gridschool.
          </p>
          <p>
            It started as a project in my software development class, but it became a passion project because my partner
            and I are addicted to getting good at sudoku. I made it with them in mind, and for us to play and learn
            together.
          </p>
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
      </div>
      <dl className="about-facts">
        {iosHelp ? (
          <div className="about-install">
            <dt>Install the app</dt>
            <dd>Tap Share, then Add to Home Screen.</dd>
          </div>
        ) : null}
        <div>
          <dt>Version</dt>
          <dd>3.0</dd>
        </div>
        <div>
          <dt>Fonts</dt>
          <dd>Unbounded, Figtree</dd>
        </div>
      </dl>
    </div>
  );
}
