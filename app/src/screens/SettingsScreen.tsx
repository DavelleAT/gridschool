// Settings (D-screens settingsFull, backup, restore, about): the main list at #/settings, and its pages at
// #/settings/backup, #/settings/restore and #/settings/about. Each page is its own screen, so it remounts and its
// title takes focus.
import { useRoute } from '../shell/router';
import { AboutPage } from './settings/AboutPage';
import { BackupPage } from './settings/BackupPage';
import { RestorePage } from './settings/RestorePage';
import { SettingsMain } from './settings/SettingsMain';
import './settings/Settings.css';

export default function SettingsScreen() {
  const page = useRoute().rest[0];
  if (page === 'backup') return <BackupPage key="backup" />;
  if (page === 'restore') return <RestorePage key="restore" />;
  if (page === 'about') return <AboutPage key="about" />;
  return <SettingsMain key="main" />;
}
