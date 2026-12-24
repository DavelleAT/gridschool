import { useRef } from 'react';
import { Dialog } from '../../ui/Dialog';
import { useToast } from '../../ui/useToast';
import { COPIED, useBackupCode } from './useBackUp';
import './RestoreSheet.css';

/** The backup code to copy by hand, or to share where the phone can. */
export function BackupSheet({ onClose }: { onClose: () => void }) {
  const { code, failed } = useBackupCode();
  const toast = useToast();
  const box = useRef<HTMLTextAreaElement>(null);
  const select = () => {
    box.current?.focus();
    box.current?.select();
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast(COPIED);
    } catch {
      select();
      toast('Couldn’t copy. The code is selected, so copy it from there.');
    }
  };
  const canShare = typeof navigator.share === 'function';
  return (
    <Dialog
      open
      title="Your backup code"
      onClose={onClose}
      actions={[
        {
          label: 'Copy code',
          disabled: !code,
          onClick: () => {
            void copy();
          },
        },
        ...(canShare
          ? [
              {
                label: 'Share',
                disabled: !code,
                onClick: () => {
                  navigator.share({ title: 'Gridschool backup code', text: code }).catch(() => undefined);
                },
              },
            ]
          : []),
        { label: 'Close', onClick: onClose },
      ]}
    >
      <p id="backup-line">Copy it and keep it safe.</p>
      <textarea
        ref={box}
        className="restore-box"
        rows={3}
        readOnly
        aria-label="Your backup code"
        aria-describedby="backup-line"
        aria-busy={!code && !failed}
        value={code || (failed ? 'Couldn’t make a code. Close this and try again.' : '')}
        onFocus={(e) => {
          e.currentTarget.select();
        }}
      />
    </Dialog>
  );
}
