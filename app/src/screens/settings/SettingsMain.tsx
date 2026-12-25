import { getSaveStore, useSettings, type Settings } from '../../save';
import { THEME_PREFS, useTheme, type ThemePref } from '../../shell/theme';
import { IconButton } from '../../ui/IconButton';
import { IconBack } from '../../ui/icons';
import { hapticWay } from '../../ui/haptics';
import { LinkRow, OutlineList, SwitchRow } from '../../ui/Rows';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { hasSilentMode, playSample } from '../../ui/sound';
import { Segmented } from '../../ui/Switch';
import { feedbackUrl } from '../feedback';
import { introHref, lessonHref, settingsHref, todayHref } from '../links';
import { NoteStylePick } from './NoteStylePick';
import { StartOverRow } from './StartOver';
import { useBackUp } from './useBackUp';

const THEME_LABEL: Record<ThemePref, string> = { light: 'Light', dark: 'Dark', auto: 'Auto' };
const THEME_CHOICES = THEME_PREFS.map((p) => ({ value: p, label: THEME_LABEL[p] }));

type Flag =
  | 'motion'
  | 'colorBlindShapes'
  | 'haptics'
  | 'showTimer'
  | 'showMistakes'
  | 'highlightMatching'
  | 'highlightPeers'
  | 'dimFinished'
  | 'autoNotes';

export function SettingsMain() {
  const { pref, setPref } = useTheme();
  const [settings, setSettings] = useSettings();
  const backUp = useBackUp();
  const sw = (key: Flag) => ({
    checked: !!settings[key],
    onChange: (on: boolean) => {
      const patch: Partial<Settings> = {};
      patch[key] = on;
      setSettings(patch);
    },
  });
  return (
    <div className="settings">
      <ScreenHeader
        title="Settings"
        leading={
          <IconButton
            label="Back"
            onClick={() => {
              if (window.history.length > 1) window.history.back();
              else window.location.hash = todayHref();
            }}
          >
            <IconBack />
          </IconButton>
        }
      />

      <h2 className="settings-h">Look</h2>
      <div className="settings-theme">
        <Segmented choices={THEME_CHOICES} value={pref} onChange={setPref} label="Theme" />
      </div>
      <OutlineList>
        <SwitchRow title="Motion" {...sw('motion')} />
        <SwitchRow
          title="Bigger text"
          checked={settings.textSize === 'bigger'}
          onChange={(on) => {
            setSettings({ textSize: on ? 'bigger' : 'default' });
          }}
        />
        <SwitchRow title="Color-blind shapes" {...sw('colorBlindShapes')} />
      </OutlineList>

      <h2 className="settings-h">Sound</h2>
      <OutlineList>
        <SwitchRow
          title="Sound"
          {...(hasSilentMode(navigator) ? { sub: 'Off in silent mode' } : {})}
          checked={settings.sound}
          onChange={(on) => {
            setSettings({ sound: on });
            // in the tap itself: iPhones start audio only from one. Not in a tab that can't save the switch
            if (on && getSaveStore().get().settings.sound) playSample();
          }}
        />
        {/* only where the phone can give one (an iPhone or a phone that vibrates) */}
        {hapticWay() !== 'none' ? <SwitchRow title="Haptics" {...sw('haptics')} /> : null}
      </OutlineList>

      <h2 className="settings-h">Puzzle</h2>
      <OutlineList>
        <SwitchRow title="Show timer" {...sw('showTimer')} />
        <SwitchRow title="Show mistakes" {...sw('showMistakes')} />
        <SwitchRow title="Highlight matching numbers" {...sw('highlightMatching')} />
        <SwitchRow title="Highlight row, column and box" {...sw('highlightPeers')} />
        <SwitchRow title="Dim finished numbers" {...sw('dimFinished')} />
      </OutlineList>
      <NoteStylePick
        value={settings.noteStyle}
        onChange={(noteStyle) => {
          setSettings({ noteStyle });
        }}
      />
      <OutlineList>
        {settings.noteStyle === 'marks' ? (
          <>
            <LinkRow title="How corner notes work" href={lessonHref('corner')} />
            <LinkRow title="How center notes work" href={lessonHref('center')} />
            <SwitchRow title="Auto-notes" sub="Full notes only" checked={false} onChange={() => undefined} disabled />
          </>
        ) : (
          <SwitchRow title="Auto-notes" {...sw('autoNotes')} />
        )}
      </OutlineList>

      <h2 className="settings-h">Your progress</h2>
      <OutlineList>
        <LinkRow title="Back up" onClick={backUp} />
        <LinkRow title="Restore" href={settingsHref('restore')} />
        <StartOverRow />
      </OutlineList>

      <h2 className="settings-h">Help</h2>
      <OutlineList>
        <LinkRow title="How sudoku works" href={introHref(1)} />
        <LinkRow title="Send feedback" href={feedbackUrl('settings')} external />
        <LinkRow title="About Gridschool" href={settingsHref('about')} />
      </OutlineList>
    </div>
  );
}
