// The save store: owns the save in memory, writes it (debounced), follows other tabs, never loses progress to bad
// data, and runs restores. Screens use it through the hooks (hooks.ts); nothing else touches storage.
import {
  backupPayload,
  makeBackupCode,
  readBackupCode,
  restoreErrorMessage,
  restoredSave,
  RESTORE_MESSAGES,
  masteredIn,
} from './backup';
import type { RestorePreview } from './backup';
import { OWN_LIVE_KEYS, WRITE_DELAY_MS } from './config';
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { importFromLive } from './live';
import { hasNoProgress, parseSave, toLegacy } from './model';
import type { StorageAdapter } from './storage';
import { runSwitchMigration } from './switch';
import type { SaveV1, Settings } from './types';

/** A change: a pure function from one save to the next (return the same object for no change). */
export type Recipe = (s: SaveV1) => SaveV1;

export type LoadSource = 'save' | 'last-good' | 'live' | 'fresh' | 'switch';
export interface SaveStatus {
  /** where this visit's save came from */
  loadedFrom: LoadSource;
  /** gsnext.save couldn't be read; its text was kept in gsnext.save.corrupt */
  recovered: boolean;
  /** the last write reached storage (false: progress is safe in memory; the next change tries again) */
  lastWriteOk: boolean;
}

export interface SaveStoreOptions {
  adapter: StorageAdapter;
  writeDelay?: number;
  now?: () => number;
  /** the switch flag; defaults to OWN_LIVE_KEYS (off) */
  ownLiveKeys?: boolean;
}

export type RestoreCheck = { ok: false; message: string } | ({ ok: true } & RestorePreview);
export interface RestoreResult {
  ok: boolean;
  message: string;
}

export class SaveStore {
  private state: SaveV1;
  private readonly adapter: StorageAdapter;
  private readonly delay: number;
  private readonly now: () => number;
  private readonly ownLive: boolean;
  private readonly listeners = new Set<() => void>();
  /** changes not yet written, kept so they can be replayed on top of a newer save from another tab */
  private pending: Recipe[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** the text in gsnext.save that is known good (read fine, or written by us): the next last-good copy */
  private lastText: string | null = null;
  private readonly unwatch: () => void;
  status: SaveStatus;

  constructor(opts: SaveStoreOptions) {
    this.adapter = opts.adapter;
    this.delay = opts.writeDelay ?? WRITE_DELAY_MS;
    this.now = opts.now ?? Date.now;
    this.ownLive = opts.ownLiveKeys ?? OWN_LIVE_KEYS;
    const { save, status } = this.load();
    this.state = save;
    this.status = status;
    this.mirrorTheme();
    this.unwatch = this.adapter.watch((key) => {
      this.onExternal(key);
    });
  }

  private load(): { save: SaveV1; status: SaveStatus } {
    const now = this.now();
    if (this.ownLive && this.adapter.get(NEXT_KEYS.switched) !== '1') {
      const r = runSwitchMigration(this.adapter, now);
      if (r.done) this.lastText = JSON.stringify(r.save);
      return { save: r.save, status: { loadedFrom: 'switch', recovered: false, lastWriteOk: r.done } };
    }
    const text = this.adapter.get(NEXT_KEYS.save);
    const main = parseSave(text, now);
    if (main.kind === 'ok') {
      this.lastText = text;
      return { save: main.save, status: { loadedFrom: 'save', recovered: false, lastWriteOk: true } };
    }
    let recovered = false;
    if (main.kind === 'unreadable' && text !== null) {
      // never write over a save we couldn't read: keep its text aside first
      this.adapter.set(NEXT_KEYS.corrupt, text);
      recovered = true;
    }
    const lastGoodText = this.adapter.get(NEXT_KEYS.lastGood);
    const lastGood = parseSave(lastGoodText, now);
    let save: SaveV1, loadedFrom: LoadSource;
    if (lastGood.kind === 'ok') {
      save = lastGood.save;
      loadedFrom = 'last-good';
    } else {
      save = importFromLive(this.adapter, now);
      loadedFrom = save.meta.importedFrom === 'none' ? 'fresh' : 'live';
    }
    const ok = this.write(save);
    return { save, status: { loadedFrom, recovered, lastWriteOk: ok } };
  }

  /** Writes a save as is: the previous good text becomes the last-good copy. */
  private write(save: SaveV1): boolean {
    const text = JSON.stringify(save);
    if (this.lastText !== null && this.lastText !== text) this.adapter.set(NEXT_KEYS.lastGood, this.lastText);
    const ok = this.adapter.set(NEXT_KEYS.save, text);
    if (ok) {
      this.lastText = text;
      if (this.ownLive) this.adapter.set(LIVE_KEYS.store, JSON.stringify(toLegacy(save)));
    }
    return ok;
  }

  private mirrorTheme(): void {
    // index.html reads gsnext.theme before first paint (no flash), so it stays in step
    const t = this.state.settings.theme;
    if (this.adapter.get(NEXT_KEYS.theme) !== t) this.adapter.set(NEXT_KEYS.theme, t);
  }

  private notify(): void {
    for (const l of [...this.listeners]) l();
  }

  private onExternal(key: string | null): void {
    if (key === NEXT_KEYS.theme) return;
    if (key !== null && key !== NEXT_KEYS.save) return;
    const text = this.adapter.get(NEXT_KEYS.save);
    const r = parseSave(text, this.now());
    if (r.kind !== 'ok' || r.save.rev <= this.state.rev) return;
    // another tab saved something newer: take it, with this tab's unwritten changes on top
    this.lastText = text;
    this.state = this.pending.reduce((s, f) => f(s), r.save);
    this.notify();
  }

  // ---------------------------------------------------------------- reading

  get = (): SaveV1 => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  // ---------------------------------------------------------------- changing

  update = (recipe: Recipe): void => {
    const next = recipe(this.state);
    if (next === this.state) return;
    const themeChanged = next.settings.theme !== this.state.settings.theme;
    this.state = next;
    this.pending.push(recipe);
    if (themeChanged) this.mirrorTheme();
    this.notify();
    this.schedule();
  };

  setSettings = (patch: Partial<Settings>): void => {
    this.update((s) => {
      const keys = Object.keys(patch) as (keyof Settings)[];
      if (keys.every((k) => s.settings[k] === patch[k])) return s;
      return { ...s, settings: { ...s.settings, ...patch } };
    });
  };

  private schedule(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, this.delay);
  }

  /** Writes waiting changes now (leaving the page, before a restore). True when storage has everything. */
  flush = (): boolean => {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.pending.length) return this.status.lastWriteOk;
    // another tab may have saved since this one last read: build on top of it
    const storedText = this.adapter.get(NEXT_KEYS.save);
    const stored = parseSave(storedText, this.now());
    let base = this.state;
    if (stored.kind === 'ok' && stored.save.rev > this.state.rev) {
      this.lastText = storedText;
      base = this.pending.reduce((s, f) => f(s), stored.save);
    }
    const storedRev = stored.kind === 'ok' ? stored.save.rev : 0;
    const next: SaveV1 = { ...base, rev: Math.max(base.rev, storedRev) + 1, updatedAt: this.now() };
    const ok = this.write(next);
    this.status = { ...this.status, lastWriteOk: ok };
    if (ok) {
      this.pending = [];
      this.state = next;
      this.notify();
    } else if (base !== this.state) {
      this.state = base;
      this.notify();
    }
    return ok;
  };

  // ---------------------------------------------------------------- backup codes

  /** This device's backup code (the live app's format). */
  makeBackupCode = (): Promise<string> => makeBackupCode(this.state);

  /** The fields a code would carry, for tests and debugging. */
  backupPayload = (): Record<string, unknown> => backupPayload(this.state);

  /** Reads a pasted code. Nothing changes yet; the caller asks first when askFirst, then calls applyRestore. */
  checkRestore = async (code: string, where: 'home' | 'play' = 'home'): Promise<RestoreCheck> => {
    if (!code.trim()) return { ok: false, message: RESTORE_MESSAGES.empty };
    try {
      const d = await readBackupCode(code);
      const pending = restoredSave(this.state, d, where);
      return {
        ok: true,
        pending,
        masteredHere: masteredIn(this.state),
        masteredInCode: masteredIn(pending),
        askFirst: !hasNoProgress(this.state),
      };
    } catch (e) {
      return { ok: false, message: restoreErrorMessage(e) };
    }
  };

  /** Replaces this device's save with a checked restore. If it can't be saved, nothing changes. */
  applyRestore = (pending: SaveV1): RestoreResult => {
    const next = this.replace({ ...pending, meta: this.state.meta });
    return next
      ? { ok: true, message: RESTORE_MESSAGES.restored(masteredIn(next)) }
      : { ok: false, message: RESTORE_MESSAGES.cantSave };
  };

  /** Copies the live app's save in again, replacing this one (a preview tester who played on in the live app). */
  reimportFromLive = (): boolean => this.replace(importFromLive(this.adapter, this.now())) !== null;

  /** Writes a whole new save now; on failure nothing changes (unwritten changes stay waiting). */
  private replace(save: SaveV1): SaveV1 | null {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const stored = parseSave(this.adapter.get(NEXT_KEYS.save), this.now());
    const storedRev = stored.kind === 'ok' ? stored.save.rev : 0;
    const next: SaveV1 = { ...save, rev: Math.max(this.state.rev, storedRev) + 1, updatedAt: this.now() };
    if (!this.write(next)) {
      this.status = { ...this.status, lastWriteOk: false };
      if (this.pending.length) this.schedule();
      return null;
    }
    this.pending = [];
    this.state = next;
    this.status = { ...this.status, lastWriteOk: true };
    this.mirrorTheme();
    this.notify();
    return next;
  }

  /** Stops following other tabs, and writes what's waiting (unless told not to, as tests do). */
  dispose = (flush = true): void => {
    if (flush) this.flush();
    else if (this.timer !== null) clearTimeout(this.timer);
    this.unwatch();
    this.listeners.clear();
  };
}
