// Start over from scratch (C36: it lived in About; people look for it under Settings, Your progress). A row that
// asks first, with Back up first and Cancel.
import { useState } from 'react';
import { useSaveActions } from '../../save';
import { Dialog } from '../../ui/Dialog';
import { IconRefresh } from '../../ui/icons';
import { LinkRow } from '../../ui/Rows';
import { useToast } from '../../ui/useToast';
import { settingsHref, welcomeHref } from '../links';

export function StartOverRow() {
  const { startOver, getStatus } = useSaveActions();
  const toast = useToast();
  const [erase, setErase] = useState(false);
  return (
    <>
      <LinkRow
        icon={<IconRefresh />}
        tint="pink"
        title="Start over from scratch"
        sub="Erase all progress on this phone"
        onClick={() => {
          setErase(true);
        }}
      />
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
            destructive: true,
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
    </>
  );
}
