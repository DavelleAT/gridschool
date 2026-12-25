import { useEffect, useRef, useState } from 'react';
import { useSaveActions, type RestoreCheck } from '../../save';
import { navigate } from '../../shell/router';
import { announce } from '../../ui/announce';
import { Dialog } from '../../ui/Dialog';
import { feedback } from '../../ui/feedback';
import { useToast } from '../../ui/useToast';
import { restoreOpens } from './restoreCheck';
import { restoredLine, swapRows } from './restoreModel';
import { useBackUp } from './useBackUp';
import './RestoreSheet.css';

type Preview = Extract<RestoreCheck, { ok: true }>;

/** Restore, over Welcome or Settings: paste a code, ask first when this phone has progress, then Today. */
export function RestoreSheet({ onClose }: { onClose: () => void }) {
  const { checkRestore, applyRestore } = useSaveActions();
  const toast = useToast();
  const backUp = useBackUp();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Preview | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  // a code is read in the background: a newer request, an edit or closing the sheet makes an older answer stale, and a
  // stale answer is never shown or applied (A18)
  const request = useRef(0);
  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );
  const canPaste = 'clipboard' in navigator && typeof navigator.clipboard.readText === 'function';

  const fail = (message: string) => {
    setError(message);
    feedback('wrong');
    input.current?.focus();
  };
  const apply = (preview: Preview) => {
    const r = applyRestore(preview);
    if (!r.ok) {
      fail(r.message);
      return;
    }
    feedback('solved');
    navigate('today');
    // Today shows what came over, so that's only heard; a code with nothing in it looks like a failure, so it says so
    if (preview.inCode.empty) toast(restoredLine(preview.inCode));
    else announce(restoredLine(preview.inCode), { carry: true });
  };
  const restore = async () => {
    if (busy) return;
    const id = ++request.current;
    setBusy(true);
    const r = await checkRestore(code, 'home', restoreOpens);
    if (id !== request.current) return;
    setBusy(false);
    if (!r.ok) {
      fail(r.message);
      return;
    }
    setError('');
    if (r.askFirst) setAsk(r);
    else apply(r);
  };
  const paste = async () => {
    const id = request.current;
    try {
      const text = await navigator.clipboard.readText();
      // the sheet was closed, or a restore started, while the phone was asked: that paste is too late
      if (id !== request.current) return;
      setCode(text.trim());
      setError('');
    } catch {
      // the phone said no: the box is there to paste into by hand
    }
    if (id === request.current) input.current?.focus();
  };

  if (ask)
    return (
      <Dialog
        key="ask"
        open
        title="Replace your progress?"
        onClose={() => {
          setAsk(null);
        }}
        actions={[
          { label: 'Back up first', onClick: backUp },
          {
            label: 'Yes, replace',
            destructive: true,
            onClick: () => {
              setAsk(null);
              apply(ask);
            },
          },
          // a plain way out, back to the code with this phone's progress kept (review2 #5)
          {
            label: 'Cancel',
            onClick: () => {
              setAsk(null);
            },
          },
        ]}
      >
        <p>This phone has progress of its own. Restoring replaces it with the code’s progress.</p>
        <ul className="restore-swap">
          {swapRows(ask.here, ask.inCode).map(([label, a, b]) => (
            <li key={label}>
              <span>{label}</span>
              <b aria-hidden="true">
                {a} → {b}
              </b>
              <span className="sr-only">
                {' '}
                {a} now, {b} after
              </span>
            </li>
          ))}
        </ul>
      </Dialog>
    );
  return (
    <Dialog
      key="code"
      open
      title="Restore progress"
      onClose={onClose}
      actions={[
        {
          label: 'Restore',
          disabled: busy,
          onClick: () => {
            void restore();
          },
        },
        { label: 'Close', onClick: onClose },
      ]}
    >
      <div className="restore-head">
        <label htmlFor="restore-code">Paste your backup code.</label>
        {canPaste ? (
          <button
            type="button"
            className="ui-word-btn restore-paste"
            disabled={busy}
            onClick={() => {
              void paste();
            }}
          >
            Paste
          </button>
        ) : null}
      </div>
      <textarea
        id="restore-code"
        ref={input}
        className="restore-box"
        rows={3}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        value={code}
        // locked while the code is read (A18): what gets restored is what was in the box when Restore was tapped
        readOnly={busy}
        aria-busy={busy || undefined}
        aria-describedby="restore-msg"
        aria-invalid={error ? true : undefined}
        onChange={(e) => {
          request.current++;
          setBusy(false);
          setError('');
          setCode(e.target.value);
        }}
      />
      <p className="restore-msg" id="restore-msg" role="alert">
        {error}
      </p>
    </Dialog>
  );
}
