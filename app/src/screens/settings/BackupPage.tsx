import { useEffect, useRef, useState } from 'react';
import { useSaveActions } from '../../save';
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
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  const codeEl = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    let live = true;
    void makeBackupCode().then((c) => {
      if (live) setCode(c);
    });
    return () => {
      live = false;
    };
  }, [makeBackupCode]);
  const selectCode = () => {
    const el = codeEl.current;
    const sel = window.getSelection();
    if (!el || !sel) return;
    sel.selectAllChildren(el);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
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
          aria-busy={!code}
          // a long code scrolls in its box, so the box takes Tab focus for keyboard scrolling
          tabIndex={0}
        >
          {code || '…'}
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
