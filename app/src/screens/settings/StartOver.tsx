// Erase all progress (C36: people look for it under Settings, Your progress). A row that asks first, with Back up first
// and Cancel.
import { useState } from 'react';
import { useSaveActions } from '../../save';
import { Dialog } from '../../ui/Dialog';
import { LinkRow } from '../../ui/Rows';
import { useToast } from '../../ui/useToast';
import { welcomeHref } from '../links';
import { useBackUp } from './useBackUp';

export function StartOverRow() {
  const { startOver, getStatus } = useSaveActions();
  const toast = useToast();
  const backUp = useBackUp();
  const [erase, setErase] = useState(false);
  return (
    <>
      <LinkRow
        title="Erase all progress"
        onClick={() => {
          setErase(true);
        }}
      />
      <Dialog
        open={erase}
        title="Erase all progress?"
        onClose={() => {
          setErase(false);
        }}
        actions={[
          {
            label: 'Back up first',
            onClick: () => {
              setErase(false);
              backUp();
            },
          },
          {
            label: 'Erase everything',
            destructive: true,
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
              if (!getStatus().saveFailed) toast('All progress erased.');
            },
          },
          // a plain way out, not only the corner close (fix T20)
          {
            label: 'Cancel',
            onClick: () => {
              setErase(false);
            },
          },
        ]}
      >
        <p>This erases every lesson, streak and puzzle on this device. It can’t be undone.</p>
      </Dialog>
    </>
  );
}
