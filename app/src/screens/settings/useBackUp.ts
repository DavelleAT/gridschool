// Back up, from Settings and from the questions that offer it first: it copies the code at once. Where the phone won't
// let it, or there's no code yet, the code is shown instead (#/settings/backup).
import { useEffect, useRef, useState } from 'react';
import { useSave, useSaveActions, type SaveV1 } from '../../save';
import { navigate } from '../../shell/router';
import { useToast } from '../../ui/useToast';

/**
 * The code for what is saved now. It's made again whenever the save changes (another tab saved, this tab took over), and
 * each is kept with the save it was made from: never an older one while the new one is made, or after making it failed
 * (A3, Codex R1 #10).
 */
export function useBackupCode(): { code: string; failed: boolean } {
  const { makeBackupCode } = useSaveActions();
  const save = useSave((s) => s);
  const [made, setMade] = useState<{ from: SaveV1; code: string } | null>(null);
  const [failedFor, setFailedFor] = useState<SaveV1 | null>(null);
  useEffect(() => {
    let live = true;
    makeBackupCode().then(
      (code) => {
        if (live) setMade({ from: save, code });
      },
      () => {
        if (live) setFailedFor(save);
      },
    );
    return () => {
      live = false;
    };
  }, [makeBackupCode, save]);
  return { code: made?.from === save ? made.code : '', failed: failedFor === save };
}

export const COPIED = 'Backup code copied. Keep it safe.';

export function useBackUp(): () => void {
  const { code } = useBackupCode();
  const toast = useToast();
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  return () => {
    const show = () => {
      if (here.current) navigate('settings', 'backup');
    };
    // the code is ready before the tap: a phone only lets a tap itself copy
    if (!code || !('clipboard' in navigator)) {
      show();
      return;
    }
    navigator.clipboard.writeText(code).then(() => {
      toast(COPIED);
    }, show);
  };
}
