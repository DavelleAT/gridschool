import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { RESTORE_MESSAGES, getSaveStore, useSaveActions, type RestoreCheck } from '../../save';
import { Button, LinkButton } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { IconButton } from '../../ui/IconButton';
import { IconBack } from '../../ui/icons';
import { Pip } from '../../ui/pip/Pip';
import type { PipPose } from '../../ui/pip/pipRig';
import { feedback } from '../../ui/feedback';
import { Confetti } from '../Confetti';
import { settingsHref, todayHref } from '../links';
import { streakOf } from '../today/todayModel';
import { IconAlert, IconPaste } from '../screenIcons';
import { SubHeader } from './SubHeader';

type Preview = Extract<RestoreCheck, { ok: true }>;
interface Done {
  learned: number;
  streak: number;
  solved: number;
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
    const s = getSaveStore().get();
    setDone({
      learned: preview.masteredInCode,
      streak: streakOf(s),
      solved: s.stats.solved.reduce((a, b) => a + b, 0),
      message: r.message,
    });
    feedback('solved');
  };
  const restore = async () => {
    if (busy) return;
    setBusy(true);
    const r = await checkRestore(code, 'home');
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
    try {
      const text = await navigator.clipboard.readText();
      setCode(text.trim());
      setError('');
    } catch {
      // the phone said no: the box is there to paste into by hand
    }
    input.current?.focus();
  };

  if (done) {
    const figs: [number, string, string, string][] = [
      [done.learned, 'skills learned', 'mint', '300ms'],
      [done.streak, done.streak === 1 ? 'day in a row' : 'days in a row', 'sun', '380ms'],
      [done.solved, done.solved === 1 ? 'puzzle solved' : 'puzzles solved', 'pink', '460ms'],
    ];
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
        <p className="settings-done-sum">Everything from your code is here.</p>
        <div className="settings-figs">
          {figs.map(([n, label, c, d]) => (
            <div key={label} className={'settings-fig settings-fig-' + c} style={{ '--d': d } as CSSProperties}>
              <b>{n}</b>
              <span>{label}</span>
            </div>
          ))}
        </div>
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
        aria-describedby="settings-restore-msg"
        aria-invalid={error ? true : undefined}
        onChange={(e) => {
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
      </Dialog>
    </div>
  );
}
