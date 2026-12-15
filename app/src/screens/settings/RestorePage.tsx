import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { RESTORE_MESSAGES, useSaveActions, type ProgressSummary, type RestoreCheck } from '../../save';
import { Button, LinkButton } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { IconButton } from '../../ui/IconButton';
import { IconBack } from '../../ui/icons';
import { Pip } from '../../ui/pip/Pip';
import type { PipPose } from '../../ui/pip/pipRig';
import { feedback } from '../../ui/feedback';
import { Confetti } from '../Confetti';
import { settingsHref, todayHref } from '../links';
import { IconAlert, IconPaste } from '../screenIcons';
import { gamesOpen } from './restoreCheck';
import { restoredLine, swapRows } from './restoreModel';
import { SubHeader } from './SubHeader';

type Preview = Extract<RestoreCheck, { ok: true }>;
interface Done {
  got: ProgressSummary;
  message: string;
}

/** Pip's line for each answer (D-screens restore). Messages D-screens doesn't show keep the opening line. */
/** Pip's pose follows the error, but the error itself is said once, under the field (D12). */
function pipPose(message: string): PipPose {
  if (message === RESTORE_MESSAGES.bad) return 'oops';
  if (message === RESTORE_MESSAGES.newer) return 'thinking';
  return 'pointing';
}

/** Restore (D-screens restore): paste a code, ask first when this phone has progress, then "Welcome back!". */
export function RestorePage() {
  const { checkRestore, applyRestore } = useSaveActions();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Preview | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  // a code is read in the background: a newer request, an edit or leaving the page makes an older answer stale, and a
  // stale answer is never shown or applied (A18)
  const request = useRef(0);
  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );
  // "Welcome back!" is a new screen: its title takes focus
  useEffect(() => {
    if (done) document.getElementById('screen-title')?.focus({ preventScroll: true });
  }, [done]);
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
    setDone({ got: preview.inCode, message: r.message });
    feedback('solved');
  };
  const restore = async () => {
    if (busy) return;
    const id = ++request.current;
    setBusy(true);
    const r = await checkRestore(code, 'home', gamesOpen);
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
      // the page was left, or a restore started, while the phone was asked: that paste is too late
      if (id !== request.current) return;
      setCode(text.trim());
      setError('');
    } catch {
      // the phone said no: the box is there to paste into by hand
    }
    if (id === request.current) input.current?.focus();
  };

  if (done) {
    // the numbers that came over; none at all is said in words instead (C20)
    const figs = (
      [
        [done.got.learned, done.got.learned === 1 ? 'skill learned' : 'skills learned', 'mint', '300ms'],
        [done.got.streak, 'day streak', 'sun', '380ms'],
        [done.got.solved, done.got.solved === 1 ? 'puzzle solved' : 'puzzles solved', 'pink', '460ms'],
      ] as [number, string, string, string][]
    ).filter(([n]) => n > 0);
    return (
      <div className="settings settings-page settings-done">
        <div className="settings-done-top">
          <IconButton label="Back to Settings" href={settingsHref()}>
            <IconBack />
          </IconButton>
        </div>
        <div className="settings-done-art">
          <Pip pose="cheering" size={150} />
        </div>
        <h1 id="screen-title" tabIndex={-1} className="settings-done-title">
          Welcome back!
        </h1>
        <p className="settings-done-sum">{restoredLine(done.got)}</p>
        {figs.length ? (
          <div className="settings-figs" style={{ '--n': figs.length } as CSSProperties}>
            {figs.map(([n, label, c, d]) => (
              <div key={label} className={'settings-fig settings-fig-' + c} style={{ '--d': d } as CSSProperties}>
                <b>{n}</b>
                <span>{label}</span>
              </div>
            ))}
          </div>
        ) : null}
        <LinkButton href={todayHref()} className="settings-done-go">
          Go to Today
        </LinkButton>
        <Confetti seed={3} />
      </div>
    );
  }

  const pose = pipPose(error);
  return (
    <div className="settings settings-page">
      <SubHeader title="Restore" />
      <p className="settings-lead">Paste a backup code to bring your progress here.</p>
      <label className="settings-micro" htmlFor="settings-restore-code">
        Backup code to restore
      </label>
      <textarea
        id="settings-restore-code"
        ref={input}
        className={'settings-input' + (error ? ' is-bad' : '')}
        rows={3}
        placeholder="GS1.…"
        spellCheck={false}
        autoCapitalize="characters"
        autoComplete="off"
        value={code}
        // locked while the code is read (A18): what gets restored is what was in the box when Restore was tapped
        readOnly={busy}
        aria-busy={busy || undefined}
        aria-describedby="settings-restore-msg"
        aria-invalid={error ? true : undefined}
        onChange={(e) => {
          request.current++;
          setBusy(false);
          setCode(e.target.value);
        }}
      />
      <p className="settings-msg" id="settings-restore-msg" role="alert">
        {error ? (
          <>
            <IconAlert />
            <span>{error}</span>
          </>
        ) : null}
      </p>
      <div className={'settings-actions' + (canPaste ? '' : ' is-one')}>
        <Button
          disabled={busy}
          onClick={() => {
            void restore();
          }}
        >
          Restore
        </Button>
        {canPaste ? (
          <Button
            variant="white"
            icon={<IconPaste />}
            disabled={busy}
            onClick={() => {
              void paste();
            }}
          >
            Paste
          </Button>
        ) : null}
      </div>
      <div className="settings-pip settings-pip-restore">
        <Pip pose={pose} size={64} />
        <p>Paste the whole code, from GS to the end.</p>
      </div>
      <Dialog
        open={ask !== null}
        title="Replace your progress?"
        onClose={() => {
          setAsk(null);
        }}
        actions={[
          {
            label: 'Yes, replace',
            onClick: () => {
              const p = ask;
              setAsk(null);
              if (p) apply(p);
            },
          },
          {
            label: 'Back up first',
            variant: 'white',
            onClick: () => {
              setAsk(null);
              window.location.hash = settingsHref('backup');
            },
          },
          // a plain way out, back to the code field with this phone's progress kept (review2 #5)
          {
            label: 'Cancel',
            variant: 'ghost',
            onClick: () => {
              setAsk(null);
            },
          },
        ]}
      >
        <p>This phone has progress of its own. Restoring replaces it with the code’s progress.</p>
        {ask ? (
          <ul className="settings-swap">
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
        ) : null}
      </Dialog>
    </div>
  );
}
