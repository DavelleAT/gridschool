// Settings: the list at #/settings, with Restore and the backup code as sheets over it (#/settings/restore and
// #/settings/backup), and About, a page of its own (#/settings/about).
import { closeTo, useRoute } from '../shell/router';
import { AboutPage } from './settings/AboutPage';
import { BackupSheet } from './settings/BackupSheet';
import { RestoreSheet } from './settings/RestoreSheet';
import { SettingsMain } from './settings/SettingsMain';
import './settings/Settings.css';

const back = () => {
  closeTo('settings');
};

export default function SettingsScreen() {
  const page = useRoute().rest[0];
  if (page === 'about') return <AboutPage />;
  return (
    <>
      <SettingsMain />
      {page === 'backup' ? <BackupSheet onClose={back} /> : null}
      {page === 'restore' ? <RestoreSheet onClose={back} /> : null}
    </>
  );
}
