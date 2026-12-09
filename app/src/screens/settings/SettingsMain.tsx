import { useSettings, type Settings } from '../../save';
import { THEME_PREFS, useTheme, type ThemePref } from '../../shell/theme';
import { IconButton } from '../../ui/IconButton';
import {
  IconAuto,
  IconBack,
  IconBook,
  IconEye,
  IconHand,
  IconShapes,
  IconSound,
  IconToday,
  IconVibrate,
} from '../../ui/icons';
import { Pip } from '../../ui/pip/Pip';
import { LinkRow, OutlineList, SwitchRow } from '../../ui/Rows';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { Segmented } from '../../ui/Switch';
import { feedbackUrl } from '../feedback';
import { introHref, settingsHref, todayHref } from '../links';
import { IconChat, IconInfo, IconKeyCount, IconPaste, IconSave, IconTarget } from '../screenIcons';

const THEME_LABEL: Record<ThemePref, string> = { light: 'Light', dark: 'Dark', auto: 'Match phone' };
const THEME_CHOICES = THEME_PREFS.map((p) => ({ value: p, label: THEME_LABEL[p] }));

type Flag =
  | 'motion'
  | 'colorBlindShapes'
  | 'sound'
  | 'haptics'
  | 'showTimer'
  | 'showMistakes'
  | 'highlightMatching'
  | 'autoNotes'
  | 'numbersLeft';

export function SettingsMain() {
  const { pref, setPref } = useTheme();
  const [settings, setSettings] = useSettings();
  const sw = (key: Flag) => ({
    checked: settings[key],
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
      <div className="settings-hello">
        <Pip pose="pointing" size={64} flip />
        <p>Make gridschool yours. Changes save right away.</p>
      </div>

      <h2 className="settings-h">Look</h2>
      <div className="settings-theme">
        <p className="settings-theme-label" aria-hidden="true">
          Theme
        </p>
        <Segmented choices={THEME_CHOICES} value={pref} onChange={setPref} label="Theme" />
      </div>
      <div className="settings-gap">
        <OutlineList>
          <SwitchRow
            icon={<IconHand />}
            tint="grape"
            title="Motion"
            sub="Buttons bounce and boards animate."
            {...sw('motion')}
          />
          <SwitchRow
            icon={<IconShapes />}
            tint="grape"
            title="Color-blind shapes"
            sub="A small shape on right and wrong squares."
            {...sw('colorBlindShapes')}
          />
        </OutlineList>
      </div>

      <h2 className="settings-h">Sound and touch</h2>
      <OutlineList>
        <SwitchRow icon={<IconSound />} tint="sun" title="Sound" sub="Soft ticks and chimes." {...sw('sound')} />
        <SwitchRow
          icon={<IconVibrate />}
          tint="sun"
          title="Haptics"
          sub="A light buzz on taps, right and wrong."
          {...sw('haptics')}
        />
      </OutlineList>

      <h2 className="settings-h">In Play</h2>
      <OutlineList>
        <SwitchRow
          icon={<IconToday />}
          tint="mint"
          title="Show timer"
          sub="The clock at the top of the board."
          {...sw('showTimer')}
        />
        <SwitchRow
          icon={<IconEye />}
          tint="mint"
          title="Show mistakes"
          sub="Wrong digits turn red and shake."
          {...sw('showMistakes')}
        />
        <SwitchRow
          icon={<IconTarget />}
          tint="mint"
          title="Highlight matching digits"
          sub="Tap a 5 to see every 5."
          {...sw('highlightMatching')}
        />
        <SwitchRow
          icon={<IconAuto />}
          tint="mint"
          title="Auto-notes"
          sub="Pencil in every possible digit for you."
          {...sw('autoNotes')}
        />
        <SwitchRow
          icon={<IconKeyCount />}
          tint="mint"
          title="Numbers left"
          sub="How many of each digit are left, under the keys."
          {...sw('numbersLeft')}
        />
      </OutlineList>

      <h2 className="settings-h">Your progress</h2>
      <OutlineList>
        <LinkRow
          icon={<IconSave />}
          tint="pink"
          title="Back up or move progress"
          sub="A code you can keep or paste on another phone"
          href={settingsHref('backup')}
        />
        <LinkRow
          icon={<IconPaste />}
          tint="pink"
          title="Restore your progress"
          sub="Paste a backup code"
          href={settingsHref('restore')}
        />
      </OutlineList>

      <h2 className="settings-h">Help</h2>
      <OutlineList>
        <LinkRow
          icon={<IconBook />}
          tint="blue"
          title="How sudoku works"
          sub="The rules, hands-on"
          href={introHref(1)}
        />
        <LinkRow
          icon={<IconChat />}
          tint="blue"
          title="Send feedback"
          sub="Opens a short form"
          href={feedbackUrl('settings')}
          external
        />
        <LinkRow
          icon={<IconInfo />}
          tint="blue"
          title="About gridschool"
          sub="Why I made this, version, thanks"
          href={settingsHref('about')}
        />
      </OutlineList>
      <p className="settings-foot">Your progress is saved on this device only.</p>
    </div>
  );
}
