import { useEffect, useRef, useState } from 'react';
import { useSave, useSaveActions, type SaveV1 } from '../../save';
import { announce } from '../../ui/announce';
import { Button } from '../../ui/Button';
import { IconCheck, IconCopy } from '../../ui/icons';
import { Pip } from '../../ui/pip/Pip';
import { useToast } from '../../ui/useToast';
import { IconShare } from '../screenIcons';
import { SubHeader } from './SubHeader';

/** Back up (D-screens backup): the code, Copy (and Share… where the phone has a share sheet). */
export function BackupPage() {
  const { makeBackupCode } = useSaveActions();
  const toast = useToast();
  // the code is made again whenever the save changes (another tab saved, this tab took over): it always holds what is
  // saved now (A3). Each code is kept with the save it was made from, and only the current save's code is shown or
  // copied: never an older one while the new one is made, or after making it failed (Codex R1 #10)
  const save = useSave((s) => s);
  const [made, setMade] = useState<{ from: SaveV1; code: string } | null>(null);
  const [failedFor, setFailedFor] = useState<SaveV1 | null>(null);
  const code = made?.from === save ? made.code : '';
  const failed = failedFor === save;
  // the code that was copied: "Copied" shows only while that same code is on screen
  const [copiedCode, setCopiedCode] = useState('');
  const copied = !!code && copiedCode === code;
  const codeEl = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    let live = true;
    makeBackupCode().then(
      (c) => {
        if (live) setMade({ from: save, code: c });
      },
      () => {
        if (live) setFailedFor(save);
      },
    );
    return () => {
      live = false;
    };
  }, [makeBackupCode, save]);
  const selectCode = () => {
    const el = codeEl.current;
    const sel = window.getSelection();
    if (!el || !sel) return;
    sel.selectAllChildren(el);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      // no toast: the button already says Copied, and a toast at the top covered the page's words (re-check N12);
      // screen readers still hear it
      announce('Code copied. Paste it somewhere safe.');
    } catch {
      selectCode();
      toast('Couldn’t copy. The code is selected, so copy it from there.');
    }
  };
  const canShare = typeof navigator.share === 'function';
  return (
    <div className="settings settings-page">
      <SubHeader title="Back up" />
      <p className="settings-lead">
        This code holds all your progress. Keep it somewhere safe, or paste it on another phone to move.
      </p>
      <div className="settings-box">
        <p className="settings-micro" id="settings-code-label">
          Your backup code
        </p>
        <p
          className="settings-code"
          ref={codeEl}
          aria-labelledby="settings-code-label"
          aria-busy={!code && !failed}
          // a long code scrolls in its box, so the box takes Tab focus for keyboard scrolling
          tabIndex={0}
        >
          {code || (failed ? 'Couldn’t make a code. Close this page and try again.' : '…')}
        </p>
      </div>
      <div className={'settings-actions' + (canShare ? '' : ' is-one')}>
        <Button
          variant={copied ? 'mint' : 'sun'}
          icon={copied ? <IconCheck /> : <IconCopy />}
          disabled={!code}
          onClick={() => {
            void copy();
          }}
        >
          {copied ? 'Copied' : 'Copy code'}
        </Button>
        {canShare ? (
          <Button
            variant="white"
            icon={<IconShare />}
            disabled={!code}
            onClick={() => {
              navigator.share({ title: 'Gridschool backup code', text: code }).catch(() => undefined);
            }}
          >
            Share…
          </Button>
        ) : null}
      </div>
      <div className="settings-pip">
        <Pip pose="idle" size={48} />
        <p>Made a new code? Old ones still work. They just hold older progress.</p>
      </div>
    </div>
  );
}
