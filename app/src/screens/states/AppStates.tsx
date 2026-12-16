// App-wide states (D-screens "States"): loading, offline, error, the read-only "open in another tab" cover, a calm
// toast when saving fails, and the glue that applies the settings app-wide (sound, haptics, motion) and the laptop
// keys (T Today, L Learn, P Play). The shell (App.tsx) places them; screens don't.
import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { hasNoProgress, useSave, useSaveStatus, useSettings } from '../../save';
import { Banner } from '../../ui/Card';
import { Button, LinkButton } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { setHapticsEnabled } from '../../ui/haptics';
import { IconFlag, IconOffline, IconRefresh } from '../../ui/icons';
import { setAppMotion } from '../../ui/motion';
import { Pip } from '../../ui/pip/Pip';
import { setSoundEnabled } from '../../ui/sound';
import { useToast } from '../../ui/useToast';
import { feedbackUrl } from '../feedback';
import { errorCode } from './appHooks';
import { DownloadError } from './DownloadError';
import './AppStates.css';

// ---------------------------------------------------------------- settings, app-wide

/** Sound, haptics, motion and text size follow the settings everywhere (the kit stores nothing itself). */
export function SettingsBridge() {
  const [settings] = useSettings();
  useEffect(() => {
    setSoundEnabled(settings.sound);
  }, [settings.sound]);
  useEffect(() => {
    setHapticsEnabled(settings.haptics);
  }, [settings.haptics]);
  useEffect(() => {
    setAppMotion(settings.motion);
  }, [settings.motion]);
  // Bigger text: the small type tokens step up (tokens.css, :root[data-text='bigger'])
  useEffect(() => {
    if (settings.textSize === 'bigger') document.documentElement.dataset.text = 'bigger';
    else delete document.documentElement.dataset.text;
  }, [settings.textSize]);
  return null;
}

// ---------------------------------------------------------------- offline

/** A sun note on top of the screen. The app works offline; this only reassures. */
export function OfflineBanner() {
  return (
    <div className="state-offline">
      <Banner icon={<IconOffline />}>
        <b>You’re offline.</b> Lessons and puzzles still work. Your progress saves on this phone.
      </Banner>
    </div>
  );
}

// ---------------------------------------------------------------- loading

/**
 * A skeleton of Today (or Learn's path) and Pip's line, while a screen's code arrives. It waits a moment first, so a fast load
 * shows nothing at all instead of a flash.
 */
export function LoadingScreen({ delay = 250, kind = 'today' }: { delay?: number; kind?: 'today' | 'path' }) {
  const [show, setShow] = useState(delay === 0);
  useEffect(() => {
    if (delay === 0) return;
    const t = window.setTimeout(() => {
      setShow(true);
    }, delay);
    return () => {
      window.clearTimeout(t);
    };
  }, [delay]);
  if (!show) return null;
  // Learn's path: a column of round stops, not Today's cards (design review P7)
  if (kind === 'path')
    return (
      <div className="state-loading" aria-busy="true">
        <div className="state-ld state-ld-line state-ld-tall state-w50" />
        <div className="state-ld-path">
          {[0, 1, 2, 3, 4].map((k) => (
            <div key={k} className={'state-ld state-ld-stop state-ld-stop-' + String(k % 3)} />
          ))}
        </div>
        <p className="state-ld-say" role="status">
          <Pip pose="thinking" size={48} />
          <span>Getting your path…</span>
        </p>
      </div>
    );
  return (
    <div className="state-loading" aria-busy="true">
      <div className="state-ld state-ld-line state-w40" />
      <div className="state-ld state-ld-line state-ld-tall state-w60" />
      <div className="state-ld state-ld-card" />
      <div className="state-ld state-ld-line state-w50" />
      <div className="state-ld state-ld-row" />
      <div className="state-ld state-ld-row" />
      <div className="state-ld state-ld-row" />
      <p className="state-ld-say" role="status">
        <Pip pose="thinking" size={48} />
        <span>Getting your puzzles…</span>
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- error

export function ErrorScreen({ code }: { code: string }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="state-error">
      <div className="state-error-art">
        <Pip pose="oops" size={140} />
      </div>
      <h1 className="state-error-title" id="screen-title" tabIndex={-1} ref={title}>
        Something went wrong
      </h1>
      <p className="state-error-text">
        The app hit a problem it couldn’t fix by itself. Your progress is safe on this phone.
      </p>
      <div className="state-error-acts">
        <Button
          icon={<IconRefresh />}
          onClick={() => {
            window.location.reload();
          }}
        >
          Reload
        </Button>
        <LinkButton variant="white" href={feedbackUrl('Error ' + code)} target="_blank" rel="noopener">
          Tell me what happened<span className="sr-only"> (opens outside the app)</span>
        </LinkButton>
      </div>
      <p className="state-error-code">Error code: {code}. Mention it if you send feedback.</p>
    </div>
  );
}

interface BoundaryState {
  code: string | null;
}

/** Catches a screen that breaks, and shows the error screen instead of a blank page. Resets on the next route. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, BoundaryState> {
  override state: BoundaryState = { code: null };
  static getDerivedStateFromError(e: unknown): BoundaryState {
    return { code: errorCode(e) };
  }
  override componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.code) this.setState({ code: null });
  }
  override render() {
    if (this.state.code?.startsWith('LOAD-')) return <DownloadError what="this screen" />;
    return this.state.code ? <ErrorScreen code={this.state.code} /> : this.props.children;
  }
}

// ---------------------------------------------------------------- saving: another tab, a newer save, a failed write

const noop = () => undefined;

/**
 * Another tab saves (writer 'elsewhere'): this one is read-only, under a cover with "Use this tab" (the live app's
 * tab cover). A save from a newer Gridschool can't be written over: the cover says to update.
 */
export function SaveCover({ inline = false, backingUp = false }: { inline?: boolean; backingUp?: boolean }) {
  const status = useSaveStatus();
  const empty = useSave(hasNoProgress);
  // a screen with its own "open in another tab" line (a lesson, Keep sharp, Play) shows that instead
  if (status.writer === 'elsewhere' && !inline)
    return (
      <div className="state-cover">
        <Dialog
          open
          title="Gridschool is open in another tab."
          pose="thinking"
          onClose={noop}
          actions={[{ label: 'Use this tab', onClick: status.takeOver }]}
        />
      </div>
    );
  if (status.blocked === 'newer')
    return (
      <div className="state-cover">
        <Dialog
          open
          title="Your progress is from a newer Gridschool."
          pose="thinking"
          onClose={noop}
          actions={[
            {
              label: 'Reload',
              onClick: () => {
                window.location.reload();
              },
            },
          ]}
        >
          <p>Close and reopen the app to update it.</p>
        </Dialog>
      </div>
    );
  // storage refuses even the claim, the switch or keeping a broken save aside: a lasting cover, not a toast that goes
  // (review 4, B5). Back up stays open under it, so a code can be copied.
  if (storageCovered(status) && !backingUp)
    return (
      <div className="state-cover">
        <Dialog
          open
          title="Can’t save on this device."
          pose="oops"
          onClose={noop}
          actions={[
            { label: 'Try again', onClick: status.retry },
            empty
              ? {
                  label: 'Play without saving',
                  onClick: () => {
                    status.playWithoutSaving();
                  },
                }
              : {
                  label: 'Back up',
                  onClick: () => {
                    window.location.hash = '#/settings/backup';
                  },
                },
          ]}
        >
          <p>
            {empty
              ? 'Your browser isn’t letting Gridschool save. You can still play, but nothing will be kept.'
              : 'Your browser isn’t letting Gridschool save. Your progress is safe, but nothing new can be saved.'}
          </p>
        </Dialog>
      </div>
    );
  return null;
}

/** Playing without saving (B5): said on every screen with the tab bar, with a way to try saving again. */
export function NotSavingBanner() {
  const { retry } = useSaveStatus();
  return (
    <div className="state-offline state-not-saving">
      <Banner icon={<IconFlag />}>
        <b>Not saving.</b> Nothing you do here is kept.{' '}
        <button type="button" className="state-not-saving-retry" onClick={retry}>
          Try again
        </button>
      </Banner>
    </div>
  );
}

/** Draft copy for the owner: the one line every screen shows. */
const SAVE_FAILED_LINE = 'Couldn’t save on this device. Your progress is kept while this tab is open.';

/**
 * Storage refuses even the claim, the switch or keeping a broken save aside (B5): SaveCover's lasting "Can’t save"
 * cover says so ('newer' has a cover of its own).
 */
const storageCovered = (s: { writer: string; blocked: string | null; temporary: boolean }): boolean =>
  s.writer === 'active' && !!s.blocked && s.blocked !== 'newer' && !s.temporary;

/**
 * Storage refused a write: say so once, calmly (the store keeps the progress in memory and tries again). Not when the
 * lasting can't-save cover already says it (Codex R1-lite #6: the toast sat over Try again); not either once the player
 * chose to play without saving after it (the Not saving line says it).
 */
export function SaveFailedToast() {
  const status = useSaveStatus();
  const { saveFailed } = status;
  const cover = storageCovered(status);
  const toast = useToast();
  // said once per failure, by the toast or by the cover: quiet again only once a save works
  const told = useRef(false);
  useEffect(() => {
    if (!saveFailed) told.current = false;
    else if (cover) told.current = true;
    else if (!told.current) {
      told.current = true;
      toast(SAVE_FAILED_LINE, <IconOffline />);
    }
  }, [saveFailed, cover, toast]);
  return null;
}
