import { THEME_PREFS, useTheme, type ThemePref } from '../shell/theme';
import { IconButton } from '../ui/IconButton';
import { IconBack } from '../ui/icons';
import { ScreenHeader } from '../ui/ScreenHeader';
import './SettingsScreen.css';

const THEME_LABEL: Record<ThemePref, string> = { light: 'Light', dark: 'Dark', auto: 'Match phone' };

export default function SettingsScreen() {
  const { pref, setPref } = useTheme();
  return (
    <>
      <ScreenHeader
        title="Settings"
        leading={
          <IconButton
            label="Back"
            onClick={() => {
              if (window.history.length > 1) window.history.back();
              else window.location.hash = '#/today';
            }}
          >
            <IconBack />
          </IconButton>
        }
      />
      <section className="settings-group" aria-labelledby="settings-look">
        <h2 id="settings-look" className="settings-group-title">
          Look
        </h2>
        <div className="settings-row">
          <p className="settings-row-label" id="settings-theme-label">
            Theme
          </p>
          <div className="settings-seg" role="radiogroup" aria-labelledby="settings-theme-label">
            {THEME_PREFS.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={pref === p}
                data-theme-choice={p}
                className="settings-seg-option"
                onClick={() => {
                  setPref(p);
                }}
              >
                {THEME_LABEL[p]}
              </button>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
