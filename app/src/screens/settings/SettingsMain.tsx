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
  IconClock,
  IconVibrate,
} from '../../ui/icons';
import { hapticWay } from '../../ui/haptics';
import { LinkRow, OutlineList, SwitchRow } from '../../ui/Rows';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { Segmented } from '../../ui/Switch';
import { feedbackUrl } from '../feedback';
import { introHref, settingsHref, todayHref } from '../links';
import { StartOverRow } from './StartOver';
import { IconChat, IconInfo, IconKeyCount, IconPaste, IconPeers, IconSave, IconTarget, IconText } from '../screenIcons';

const THEME_LABEL: Record<ThemePref, string> = { light: 'Light', dark: 'Dark', auto: 'Match device' };
const THEME_CHOICES = THEME_PREFS.map((p) => ({ value: p, label: THEME_LABEL[p] }));
const NOTE_CHOICES: { value: Settings['noteStyle']; label: string }[] = [
  { value: 'full', label: 'Full notes' },
  { value: 'marks', label: 'Corner & center' },
];

type Flag =
  | 'motion'
  | 'colorBlindShapes'
  | 'sound'
  | 'haptics'
  | 'showTimer'
  | 'showMistakes'
  | 'highlightMatching'
  | 'highlightPeers'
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
      <p className="settings-hello">Changes save right away.</p>

      <div className="settings-cols">
        <div>
          <h2 className="settings-h">Look</h2>
          <div className="settings-theme settings-theme-top">
            <p className="settings-theme-label" aria-hidden="true">
              Theme
            </p>
            <Segmented choices={THEME_CHOICES} value={pref} onChange={setPref} label="Theme" />
          </div>
          <div className="settings-join">
            <OutlineList>
              <SwitchRow
                icon={<IconHand />}
                tint="grape"
                title="Motion"
                sub="Screens slide and numbers pop."
                {...sw('motion')}
              />
              <SwitchRow
                icon={<IconShapes />}
                tint="grape"
                title="Color-blind shapes"
                sub="A small shape on right and wrong squares."
                {...sw('colorBlindShapes')}
              />
              <SwitchRow
                icon={<IconText />}
                tint="grape"
                title="Bigger text"
                sub="For lessons, Pip and the notes on the board."
                checked={settings.textSize === 'bigger'}
                onChange={(on) => {
                  setSettings({ textSize: on ? 'bigger' : 'default' });
                }}
              />
            </OutlineList>
          </div>

          <h2 className="settings-h">{hapticWay() === 'none' ? 'Sound' : 'Sound and touch'}</h2>
          <OutlineList>
            <SwitchRow
              icon={<IconSound />}
              tint="sun"
              title="Sound"
              sub="Soft glass ticks and chimes."
              {...sw('sound')}
            />
            {/* only where the phone can give one (an iPhone or a phone that vibrates) */}
            {hapticWay() !== 'none' ? (
              <SwitchRow
                icon={<IconVibrate />}
                tint="sun"
                title="Haptics"
                sub="A light tick when you tap keys and answers."
                {...sw('haptics')}
              />
            ) : null}
          </OutlineList>

          <h2 className="settings-h">In Play</h2>
          <div className="settings-theme settings-theme-top">
            <p className="settings-theme-label" aria-hidden="true">
              Note style
            </p>
            <Segmented
              choices={NOTE_CHOICES}
              value={settings.noteStyle}
              onChange={(noteStyle) => {
                setSettings({ noteStyle });
              }}
              label="Note style"
            />
          </div>
          <div className="settings-join">
            <OutlineList>
              <SwitchRow
                icon={<IconClock />}
                tint="mint"
                title="Show timer"
                sub="The clock at the top of the board."
                {...sw('showTimer')}
              />
              <SwitchRow
                icon={<IconEye />}
                tint="mint"
                title="Show mistakes"
                sub="Mistakes turn red and shake."
                {...sw('showMistakes')}
              />
              <SwitchRow
                icon={<IconTarget />}
                tint="mint"
                title="Highlight matching numbers"
                sub="Tap a 5 to see every 5."
                {...sw('highlightMatching')}
              />
              <SwitchRow
                icon={<IconPeers />}
                tint="mint"
                title="Highlight row, column and box"
                sub="Tap a square to see its row, column and box."
                {...sw('highlightPeers')}
              />
              {settings.noteStyle === 'marks' ? (
                <SwitchRow
                  icon={<IconAuto />}
                  tint="mint"
                  title="Auto-notes"
                  sub="Works with full notes."
                  checked={false}
                  onChange={() => undefined}
                  disabled
                />
              ) : (
                <SwitchRow
                  icon={<IconAuto />}
                  tint="mint"
                  title="Auto-notes"
                  sub="Pencil in every possible number for you."
                  {...sw('autoNotes')}
                />
              )}
              <SwitchRow
                icon={<IconKeyCount />}
                tint="mint"
                title="Numbers left"
                sub="How many of each number are left, under the keys."
                {...sw('numbersLeft')}
              />
            </OutlineList>
          </div>
        </div>
        <div>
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
            <StartOverRow />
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
      </div>
    </div>
  );
}
