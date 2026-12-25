// The save store: owns the save in memory and writes it (debounced). One tab saves at a time (writer.ts); the others
// are read-only and follow its saves. Bad or newer data is never written over before it is kept. Restores are checked
// again at the moment they are written. Screens use it through the hooks (hooks.ts); nothing else touches storage.
import {
  backupPayload,
  makeBackupCode,
  readBackupCode,
  restoreErrorMessage,
  restoredSave,
  RESTORE_MESSAGES,
  masteredIn,
  summaryOf,
} from './backup';
import type { RestorePreview } from './backup';
import { OWN_LIVE_KEYS, WRITE_DELAY_MS } from './config';
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { fingerprint, importFromLive } from './live';
import { markSoundMet, startOver } from './actions';
import { mergeSaves } from './merge';
import { hasNoProgress, parseSave, playGameKey, toLegacy } from './model';
import type { StorageAdapter } from './storage';
import { liveIsFrom, readSave, reconcileFromLive, runSwitchMigration } from './switch';
import type { SaveV1, Settings } from './types';
import { tabWriter, type Writer, type WriterState } from './writer';

/** A change: a pure function from one save to the next (return the same object for no change). */
export type Recipe = (s: SaveV1) => SaveV1;

export type LoadSource = 'save' | 'last-good' | 'live' | 'fresh' | 'switch';
/**
 * Why this tab won't write: gsnext.save is from a newer app version, or unreadable and couldn't be kept aside, or (after
 * the switch only) the switch stopped halfway and runs again next load, or storage refused even this tab's claim to save
 * ('storage': nothing at all can be written; review 4, B5). All but 'newer' are storage refusing: retry() tries again.
 */
export type BlockReason = 'newer' | 'unreadable' | 'switch' | 'storage';

export interface SaveStatus {
  /** where this visit's save came from */
  loadedFrom: LoadSource;
  /** gsnext.save couldn't be read when this visit started */
  recovered: boolean;
  /** the last write reached storage */
  lastWriteOk: boolean;
  /** storage refused the latest changes: they are only in memory (tell the player) */
  saveFailed: boolean;
  /** this tab saves ('active'), another tab does ('elsewhere'), or it's finding out ('starting') */
  writer: WriterState;
  /** changes made here will be saved: this tab is the writer and nothing blocks writing */
  canSave: boolean;
  blocked: BlockReason | null;
  /**
   * nothing can be saved and there was nothing to lose, so the player chose to play anyway: changes are taken but not
   * written, until retry() finds storage working (then they are saved) (B5)
   */
  temporary: boolean;
}

export interface SaveStoreOptions {
  adapter: StorageAdapter;
  /**
   * Who may write. Default: the tab protocol on the storage claim alone. The page's store (hooks.ts) adds the
   * browser's Web Locks; tests make many stores in one process, where one shared lock would be wrong.
   */
  writer?: Writer;
  writeDelay?: number;
  now?: () => number;
  /** the switch flag; defaults to OWN_LIVE_KEYS (on for the published app) */
  ownLiveKeys?: boolean;
}

export type RestoreCheck = { ok: false; message: string } | ({ ok: true } & RestorePreview);
/**
 * A check the screens add before a restore is offered: can what the restore would leave be opened (an open Play puzzle
 * against its givens, a Use it board against its puzzle, a warm-up or Practice round through the engine, which only
 * the engine knows)? False refuses the code (Codex R1 #8, re-review #8). A save instead: the one to restore, with what
 * the lessons would drop anyway left out (an old warm-up step or round), so it is never counted (Codex R1-lite #3).
 */
export type RestoreVerify = (pending: SaveV1) => Promise<boolean | SaveV1>;
export interface RestoreResult {
  ok: boolean;
  message: string;
  /** progress changed since the preview: check the code again (and ask again) */
  stale?: boolean;
}

interface Loaded {
  save: SaveV1;
  loadedFrom: LoadSource;
  recovered: boolean;
  blocked: BlockReason | null;
  lastWriteOk: boolean;
}

export class SaveStore {
  private state: SaveV1;
  private readonly adapter: StorageAdapter;
  private readonly writer: Writer;
  private readonly delay: number;
  private readonly now: () => number;
  private readonly ownLive: boolean;
  private readonly listeners = new Set<() => void>();
  /** changes not yet written (made by this tab while it saves) */
  private pending: Recipe[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** the text in gsnext.save this tab knows (read, or written by it): anything else there is someone else's */
  private lastText: string | null = null;
  /** counts every change to the save in memory: a restore preview remembers it */
  private changes = 0;
  /**
   * After the switch: storage refused the old app's key ('stillgrid-training', what a rollback runs on) or the record
   * of what was written there (gsnext.live-sync), so the old app's copy is behind gsnext.save. The player is told
   * (saveFailed) and every flush tries again. It is durable without a write of its own: gsnext.live-sync still names
   * what the old app's key holds, so the next start sees that key behind this save and writes it (review B2).
   */
  private liveBehind = false;
  /** playing without saving (B5): the save play began on, kept to tell what was played on top of it */
  private temporary: { base: SaveV1 } | null = null;
  /** what storage refused before this tab stopped saving, and the stored save it was made on */
  private unsaved: { text: string | null; changes: Recipe[] } | null = null;
  private readonly unwatch: () => void;
  /** read it with getStatus() or useSaveStatus(); replaced (never mutated) on every change */
  status: SaveStatus;

  constructor(opts: SaveStoreOptions) {
    this.adapter = opts.adapter;
    this.delay = opts.writeDelay ?? WRITE_DELAY_MS;
    this.now = opts.now ?? Date.now;
    this.ownLive = opts.ownLiveKeys ?? OWN_LIVE_KEYS;
    this.writer = opts.writer ?? tabWriter(this.adapter, { liveTabKeys: this.ownLive });
    // a first look, read-only, so the first render shows the right progress before this tab knows if it saves
    const first = this.peek();
    this.state = first.save;
    this.status = this.makeStatus(first, 'starting');
    this.unwatch = this.adapter.watch((key) => {
      this.onExternal(key);
    });
    this.writer.start({
      onChange: (s) => {
        this.onWriter(s);
      },
      // another tab, or the old app after a rollback, takes over: the leave work (the Play clock ticking on screen
      // since its last save) goes in, then everything is written, while this tab still holds the claim
      beforeHandoff: () => {
        this.leaving();
      },
    });
  }

  private makeStatus(l: Omit<Loaded, 'save'>, writer: WriterState): SaveStatus {
    return {
      loadedFrom: l.loadedFrom,
      recovered: l.recovered,
      lastWriteOk: l.lastWriteOk,
      saveFailed: !l.lastWriteOk,
      writer,
      canSave: writer === 'active' && (!l.blocked || !!this.temporary),
      blocked: l.blocked,
      temporary: !!this.temporary,
    };
  }

  private setStatus(patch: Partial<SaveStatus>): void {
    const s = { ...this.status, ...patch };
    s.saveFailed = !s.lastWriteOk;
    s.canSave = s.writer === 'active' && (!s.blocked || s.temporary);
    const keys = Object.keys(s) as (keyof SaveStatus)[];
    if (keys.every((k) => s[k] === this.status[k])) return;
    this.status = s;
  }

  private notify(): void {
    for (const l of [...this.listeners]) l();
  }

  // ---------------------------------------------------------------- loading

  /** Reads what's stored, writing nothing. */
  private peek(): Loaded {
    const now = this.now();
    const text = this.adapter.get(NEXT_KEYS.save);
    const main = this.read(now);
    if (main.kind === 'ok') {
      this.lastText = text;
      return { save: main.save, loadedFrom: 'save', recovered: false, blocked: null, lastWriteOk: true };
    }
    const fallback = this.fallback(now);
    return {
      ...fallback,
      recovered: main.kind === 'unreadable',
      blocked: main.kind === 'unreadable' && main.reason === 'newer' ? 'newer' : null,
      lastWriteOk: true,
    };
  }

  private read(now: number): ReturnType<typeof readSave> {
    return this.ownLive ? readSave(this.adapter, now) : parseSave(this.adapter.get(NEXT_KEYS.save), now);
  }

  /** The save to use when gsnext.save can't be: the last-good copy, else the live app's save (or a fresh one). */
  private fallback(now: number): { save: SaveV1; loadedFrom: LoadSource } {
    const lastGood = parseSave(this.adapter.get(NEXT_KEYS.lastGood), now);
    if (lastGood.kind === 'ok') return { save: lastGood.save, loadedFrom: 'last-good' };
    const save = importFromLive(this.adapter, now);
    return { save, loadedFrom: save.meta.importedFrom === 'none' ? 'fresh' : 'live' };
  }

  /** Loads as the writer: the first run's import, recovery and the switch write here, and only here. */
  private load(): Loaded {
    const now = this.now();
    const main = this.read(now);
    if (this.ownLive && this.adapter.get(NEXT_KEYS.switched) !== '1') {
      // only the mark that the switch is done is gone: run again, it would put the save back to the day of the switch
      if (main.kind === 'ok' && liveIsFrom(this.adapter, main.save) && this.adapter.set(NEXT_KEYS.switched, '1')) {
        this.adapter.remove(LIVE_KEYS.oldStore);
        return this.load();
      }
      const r = runSwitchMigration(this.adapter, now);
      if (r.done) this.lastText = this.adapter.get(NEXT_KEYS.save);
      // a switch that stopped halfway runs again next load; until then nothing else is written
      const blocked = r.done ? null : (r.blocked ?? 'switch');
      return { save: r.save, loadedFrom: 'switch', recovered: false, blocked, lastWriteOk: r.done };
    }
    const text = this.adapter.get(NEXT_KEYS.save);
    if (main.kind === 'ok') {
      this.lastText = text;
      // written whole again, if there's room as it is: the spare never gives way to a repair
      const whole = JSON.stringify(main.save);
      if (main.mended && this.writer.holds() && this.adapter.set(NEXT_KEYS.save, whole)) this.lastText = whole;
      // after the switch: progress made in the live app since this app last saved (a rollback) comes first
      const fromLive = this.ownLive ? reconcileFromLive(this.adapter, main.save, now) : null;
      if (fromLive) {
        const ok = this.commit(fromLive);
        return { save: fromLive, loadedFrom: 'live', recovered: false, blocked: null, lastWriteOk: this.saved(ok) };
      }
      // the old app's key behind this save (a write to it was refused, or a cached preview saved since): write it now,
      // so a rollback shows everything
      const synced = !this.ownLive || (this.writer.holds() && this.syncLive(main.save));
      return { save: main.save, loadedFrom: 'save', recovered: false, blocked: null, lastWriteOk: synced };
    }
    const { save, loadedFrom } = this.fallback(now);
    if (main.kind === 'unreadable' && text !== null) {
      this.lastText = null;
      // a newer app's save stays untouched; an unreadable one is kept aside first, or not written over at all
      if (main.reason === 'newer') return { save, loadedFrom, recovered: true, blocked: 'newer', lastWriteOk: true };
      if (!this.keepAside(text)) return { save, loadedFrom, recovered: true, blocked: 'unreadable', lastWriteOk: true };
      this.lastText = text; // kept aside: it may be replaced
    }
    // after the switch, a recovered copy is checked against the live app's key too
    const fromLive = this.ownLive && loadedFrom === 'last-good' ? reconcileFromLive(this.adapter, save, now) : null;
    const use = fromLive ?? save;
    const ok = this.commit(use);
    return {
      save: use,
      loadedFrom: fromLive ? 'live' : loadedFrom,
      recovered: main.kind === 'unreadable',
      blocked: null,
      lastWriteOk: this.saved(ok),
    };
  }

  /** Copies text that can't be read to gsnext.save.corrupt. True when it's there. */
  private keepAside(text: string): boolean {
    return this.adapter.get(NEXT_KEYS.corrupt) === text || this.adapter.set(NEXT_KEYS.corrupt, text);
  }

  private onWriter(w: WriterState): void {
    if (w === 'active') this.becomeActive();
    else {
      if (w === 'elsewhere') {
        // changes another tab took over before they were written can't be saved here any more: show what's stored. They
        // are kept, for when this tab saves again and nothing else has been saved since
        if (this.pending.length && !this.temporary) this.unsaved = { text: this.lastText, changes: this.pending };
        if (this.timer !== null) clearTimeout(this.timer);
        this.timer = null;
        // (playing without saving ends here too: the other tab's save is what's shown now, B5)
        if (this.pending.length || this.temporary) {
          this.temporary = null;
          this.pending = [];
          this.adoptStored(true);
        }
        this.setStatus({ temporary: false });
      }
      this.setStatus({ writer: w });
      this.notify();
    }
  }

  private becomeActive(): void {
    // read everything again: the tab that saved before may have written up to the moment it handed over. Only then
    // does this tab take changes (status.writer turns 'active' here, after the read), so nothing made on an older
    // save can be written over a newer one.
    this.pending = [];
    const temp = this.temporary ? this.state : null;
    let loaded = this.load();
    // the claim itself didn't go into storage: nothing can be written, so nothing is taken either (B5)
    if (!loaded.blocked && !this.writer.holds()) loaded = { ...loaded, blocked: 'storage' };
    if (temp) {
      // still can't save: play on where you were; storage works again: what was played is saved now (B5)
      if (loaded.blocked) loaded = { ...loaded, save: temp };
      else loaded = this.savePlayed(loaded, temp);
    }
    if (this.unsaved && !loaded.blocked) {
      const { text, changes } = this.unsaved;
      this.unsaved = null;
      // the save as it was, and nothing newer in the old app's copy either ('live'): those win, written or not
      if (loaded.loadedFrom === 'save' && this.adapter.get(NEXT_KEYS.save) === text) {
        this.pending = changes;
        loaded = { ...loaded, save: changes.reduce((s, f) => f(s), loaded.save), lastWriteOk: false };
        this.schedule();
      }
    }
    if (loaded.save !== this.state) this.changes++;
    this.state = loaded.save;
    this.status = this.makeStatus(loaded, 'active');
    this.mirrorTheme();
    this.notify();
  }

  /**
   * Try again worked after playing without saving (B5): what was played goes on top of what storage holds now, as an
   * ordinary write. When storage still holds no progress (the fresh save the first start writes) the game, the moves
   * and the settings come over as they are (Codex R1 #2). When it holds progress (saved meanwhile by another tab or the
   * old app, or there all along and only unreadable when play began: Codex R1-lite #1), nothing it holds is written
   * over: its settings, its open puzzle at each level and its lesson sessions stay as they are. What was played comes
   * over only where storage has nothing: skill progress merged in (it only adds), an open puzzle at a level with none
   * open and no game under that key, a lesson session under a key storage doesn't have.
   */
  private savePlayed(loaded: Loaded, temp: SaveV1): Loaded {
    const base = this.temporary?.base ?? temp;
    this.temporary = null;
    const played = (stored: SaveV1): SaveV1 => {
      const now = this.now();
      if (hasNoProgress(stored)) return { ...temp, meta: stored.meta, rev: stored.rev + 1, updatedAt: now };
      // storage's side is the one used last ('app'): its settings, place, open puzzles and sessions on a shared key
      const m = mergeSaves(stored, temp, 'app', now);
      const games = { ...stored.play.games };
      const cur = stored.play.cur.map((n, L) => {
        const t = temp.play.cur[L] ?? -1;
        const k = playGameKey(L, t);
        const g = temp.play.games[k];
        if (n >= 0 || t < 0 || Object.hasOwn(games, k) || !g) return n;
        games[k] = g;
        return t;
      });
      return { ...m, play: { ...m.play, cur, games } };
    };
    // nothing was played: nothing to write
    if (temp === base) return loaded;
    const next = played(loaded.save);
    if (this.commit(next)) return { ...loaded, save: next, lastWriteOk: this.saved(true) };
    // refused after all: it waits like any change that couldn't be written, and is tried again at every write
    this.pending = [(s) => (s === next ? s : played(s))];
    return { ...loaded, save: next, lastWriteOk: false };
  }

  // ---------------------------------------------------------------- writing

  /**
   * The one way a save reaches storage. Only the writer writes; never over data that can't be read unless it has been
   * kept aside. The save itself first, then (after the switch) the old app's copy, the last-good copy last (from
   * memory): the spare copy gives way when either needs its space. True when the save itself was written; the old
   * app's copy may still be behind (liveBehind, so `saved()`).
   */
  private commit(save: SaveV1): boolean {
    if (!this.writer.holds() || this.status.blocked) return false;
    const cur = this.adapter.get(NEXT_KEYS.save);
    if (cur !== null && cur !== this.lastText) {
      const p = parseSave(cur, this.now());
      if (p.kind === 'unreadable') {
        if (p.reason === 'newer') {
          this.setStatus({ blocked: 'newer' });
          return false;
        }
        if (!this.keepAside(cur)) {
          this.setStatus({ blocked: 'unreadable' });
          return false;
        }
      }
    }
    const text = JSON.stringify(save);
    if (!this.write(NEXT_KEYS.save, text)) return false;
    const previous = this.lastText;
    this.lastText = text;
    if (this.ownLive) this.syncLive(save);
    if (previous !== null && previous !== text && parseSave(previous, this.now()).kind === 'ok')
      this.adapter.set(NEXT_KEYS.lastGood, previous);
    return true;
  }

  /** A write that matters more than the spare copy: if storage is full, the last-good copy goes and it's tried again. */
  private write(key: string, value: string): boolean {
    if (this.adapter.set(key, value)) return true;
    if (this.adapter.get(NEXT_KEYS.lastGood) === null) return false;
    this.adapter.remove(NEXT_KEYS.lastGood);
    return this.adapter.set(key, value);
  }

  /**
   * The old app's key, in its format (a rollback keeps everything), then what was written there (gsnext.live-sync),
   * so a later start can tell if the old app saved since. Either refused: liveBehind, until a later write gets both.
   */
  private syncLive(save: SaveV1): boolean {
    const liveText = JSON.stringify(toLegacy(save));
    const mark = fingerprint(liveText);
    const has = (k: string, v: string): boolean => this.adapter.get(k) === v || this.write(k, v);
    this.liveBehind = !(has(LIVE_KEYS.store, liveText) && has(NEXT_KEYS.liveSync, mark));
    // refused, it names an older save, and proves nothing: the copy just isn't used to mend this one
    const rev = String(save.rev);
    if (!this.liveBehind && this.adapter.get(NEXT_KEYS.liveRev) !== rev) this.adapter.set(NEXT_KEYS.liveRev, rev);
    return !this.liveBehind;
  }

  /** Storage has everything: the save went in and the old app's copy isn't behind it. */
  private saved(ok: boolean): boolean {
    return ok && !this.liveBehind;
  }

  private mirrorTheme(): void {
    // index.html reads gsnext.theme before first paint (no flash), so the writer keeps it in step
    if (!this.writer.holds()) return;
    const t = this.state.settings.theme;
    if (this.adapter.get(NEXT_KEYS.theme) !== t) this.adapter.set(NEXT_KEYS.theme, t);
  }

  /** Shows what's in storage (a read-only tab following the writer). */
  private adoptStored(force = false): void {
    const text = this.adapter.get(NEXT_KEYS.save);
    if (!force && text === this.lastText) return;
    const r = parseSave(text, this.now());
    if (r.kind !== 'ok') return;
    this.lastText = text;
    this.state = this.pending.reduce((s, f) => f(s), r.save);
    this.changes++;
    this.notify();
  }

  private onExternal(key: string | null): void {
    if (key !== null && key !== NEXT_KEYS.save) return;
    // the writer is the only tab writing; a read-only or starting tab follows it
    if (this.writer.state === 'active') return;
    this.adoptStored();
  }

  // ---------------------------------------------------------------- reading

  get = (): SaveV1 => this.state;

  getStatus = (): SaveStatus => this.status;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  // ---------------------------------------------------------------- changing

  /**
   * A change. Taken only once this tab saves and has read the latest save (status.writer 'active'). A tab still
   * starting, or read-only (another tab saves), ignores it and returns false: it may be showing an older save, and a
   * change made on that (a whole board, say) would erase newer progress. Screens disable editing until then.
   */
  update = (recipe: Recipe): boolean => {
    if (this.status.writer !== 'active' || this.writer.state !== 'active') return false;
    // nothing can be written (a newer save, storage refusing): a change would only live in memory (B5)
    if (this.status.blocked && !this.temporary) return false;
    const next = recipe(this.state);
    if (next === this.state) return true;
    const themeChanged = next.settings.theme !== this.state.settings.theme;
    this.state = next;
    this.changes++;
    this.pending.push(recipe);
    if (themeChanged) this.mirrorTheme();
    this.schedule();
    this.notify();
    return true;
  };

  setSettings = (patch: Partial<Settings>): boolean =>
    this.update((s) => {
      const keys = Object.keys(patch) as (keyof Settings)[];
      if (keys.every((k) => s.settings[k] === patch[k])) return s;
      const next = { ...s, settings: { ...s.settings, ...patch } };
      return next.settings.sound === s.settings.sound ? next : markSoundMet(next);
    });

  private schedule(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, this.delay);
  }

  /** Writes waiting changes now (leaving the page, a handoff). True when storage has everything. */
  flush = (): boolean => {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    // playing without saving: nothing is written, and that was said when it started (B5)
    if (this.temporary) {
      this.pending = [];
      return false;
    }
    if (!this.pending.length) {
      // nothing new, but the old app's copy is behind the save: try it again
      if (this.liveBehind && this.writer.holds() && !this.status.blocked) {
        this.syncLive(this.state);
        this.setStatus({ lastWriteOk: !this.liveBehind });
        this.notify();
      }
      return this.status.lastWriteOk;
    }
    if (!this.writer.holds()) return false;
    // another writer shouldn't exist, but if something else saved a newer save, build on top of it
    let base = this.state;
    let storedRev = 0;
    const storedText = this.adapter.get(NEXT_KEYS.save);
    if (storedText !== this.lastText) {
      const stored = parseSave(storedText, this.now());
      if (stored.kind === 'ok') {
        storedRev = stored.save.rev;
        if (stored.save.rev > this.state.rev) {
          this.lastText = storedText;
          base = this.pending.reduce((s, f) => f(s), stored.save);
        }
      }
    }
    const next: SaveV1 = { ...base, rev: Math.max(base.rev, storedRev) + 1, updatedAt: this.now() };
    const ok = this.commit(next);
    if (ok) {
      this.pending = [];
      this.state = next;
    } else if (base !== this.state) {
      this.state = base;
      this.changes++;
    }
    this.setStatus({ lastWriteOk: this.saved(ok) });
    this.notify();
    return this.saved(ok);
  };

  /** "Use this tab": this tab saves from now on; the other tab writes what it has first. */
  takeOver = (): void => {
    this.writer.takeOver();
  };

  /**
   * "Try again" when storage refused (B5): the claim, the switch and recovery are tried again, as at the start. Nothing
   * changes if storage still refuses.
   */
  retry = (): void => {
    const b = this.status.blocked;
    if (!b || b === 'newer') return;
    // what blocked writing is found again by the load that follows
    this.setStatus({ blocked: null });
    if (this.writer.state === 'active' && this.writer.holds()) this.becomeActive();
    else this.writer.takeOver();
  };

  /**
   * "Play without saving" (B5): only when nothing can be saved and nothing would be lost (no progress here). Changes are
   * taken in memory; retry() saves them once storage works.
   */
  playWithoutSaving = (): boolean => {
    const b = this.status.blocked;
    if (this.status.writer !== 'active' || !b || b === 'newer' || !hasNoProgress(this.state)) return false;
    this.temporary = { base: this.state };
    this.setStatus({ temporary: true });
    this.notify();
    return true;
  };

  private leaveHooks = new Set<() => void>();
  /**
   * Work that must be in the save when the page hides or closes (the Play clock, ticking on screen since its last
   * save): runs just before that write, while this tab still holds the claim (hunt B11). Returns the undo.
   */
  onLeave = (fn: () => void): (() => void) => {
    this.leaveHooks.add(fn);
    return () => {
      this.leaveHooks.delete(fn);
    };
  };

  /** The page hides: the leave work goes in, then everything waiting is written. */
  leaving = (): boolean => {
    for (const fn of this.leaveHooks) fn();
    return this.flush();
  };

  /** Leaving the page: write what's waiting and let another tab save at once. */
  pause = (): void => {
    this.leaving();
    this.writer.release();
  };

  /**
   * The player chose to replace a save this version can't read (from a newer version, or broken). It is kept aside
   * first if storage allows, then this tab's save is written over it.
   */
  replaceUnreadable = (): boolean => {
    if (!this.status.blocked || !this.writer.holds()) return false;
    const cur = this.adapter.get(NEXT_KEYS.save);
    if (cur !== null) this.keepAside(cur);
    this.lastText = cur;
    this.setStatus({ blocked: null });
    const next: SaveV1 = { ...this.state, rev: this.state.rev + 1, updatedAt: this.now() };
    const ok = this.commit(next);
    if (ok) {
      this.pending = [];
      this.state = next;
    }
    this.setStatus({ lastWriteOk: this.saved(ok) });
    this.notify();
    return ok;
  };

  // ---------------------------------------------------------------- backup codes

  /** This device's backup code (the live app's format). */
  makeBackupCode = (): Promise<string> => makeBackupCode(this.state);

  /** The fields a code would carry, for tests and debugging. */
  backupPayload = (): Record<string, unknown> => backupPayload(this.state);

  /** Reads a pasted code. Nothing changes yet; the caller asks first when askFirst, then calls applyRestore. */
  checkRestore = async (
    code: string,
    where: 'home' | 'play' = 'home',
    verify?: RestoreVerify,
  ): Promise<RestoreCheck> => {
    if (!code.trim()) return { ok: false, message: RESTORE_MESSAGES.empty };
    if (!this.status.canSave) return { ok: false, message: this.cantSaveMessage() };
    try {
      const d = await readBackupCode(code);
      // the save the restore is built on, and its change count, taken together (Codex R1-lite #5): anything that
      // changes it while the engine checks (here, or another tab taking over and handing back) asks for a new check
      const here = this.state,
        basis = this.changes;
      let pending = restoredSave(here, d, where);
      const checked = verify ? await verify(pending) : true;
      if (checked === false) return { ok: false, message: RESTORE_MESSAGES.bad };
      if (checked !== true) pending = checked;
      if (this.changes !== basis || this.adapter.get(NEXT_KEYS.save) !== this.lastText)
        return { ok: false, message: RESTORE_MESSAGES.changed };
      return {
        ok: true,
        pending,
        masteredHere: masteredIn(here),
        masteredInCode: masteredIn(pending),
        here: summaryOf(here, new Date(this.now())),
        inCode: summaryOf(pending, new Date(this.now())),
        askFirst: !hasNoProgress(here),
        basis,
      };
    } catch (e) {
      return { ok: false, message: restoreErrorMessage(e) };
    }
  };

  private cantSaveMessage(): string {
    return this.status.writer === 'active' ? RESTORE_MESSAGES.cantSave : RESTORE_MESSAGES.otherTab;
  }

  /**
   * Replaces this device's save with a checked restore. Checked again now: if progress changed since the preview
   * (here, or in storage), nothing is written and the result says to check again. If it can't be saved, nothing
   * changes.
   */
  applyRestore = (preview: RestorePreview): RestoreResult => {
    if (!this.status.canSave || !this.writer.holds()) return { ok: false, message: this.cantSaveMessage() };
    const stored = this.adapter.get(NEXT_KEYS.save);
    if (preview.basis !== this.changes || stored !== this.lastText)
      return { ok: false, stale: true, message: RESTORE_MESSAGES.changed };
    const next = this.replace({ ...preview.pending, meta: this.state.meta });
    return next
      ? { ok: true, message: RESTORE_MESSAGES.restored(masteredIn(next)) }
      : { ok: false, message: RESTORE_MESSAGES.cantSave };
  };

  /** Copies the live app's save in again, replacing this one (a preview tester who played on in the live app). */
  reimportFromLive = (): boolean => this.replace(importFromLive(this.adapter, this.now())) !== null;

  /**
   * About → Start over: progress goes (settings stay), written now. True only once storage has the new save; false:
   * nothing changed (A17). Written the way any replacement is (a restore): the old app's copy refused counts as a failed
   * save (saveFailed), as before; the spare copy is written as every write writes it.
   */
  startOver = (): boolean => {
    if (!this.status.canSave || !this.writer.holds()) return false;
    return this.replace(startOver(this.state)) !== null;
  };

  /** Writes a whole new save now; on failure nothing changes (unwritten changes stay waiting). */
  private replace(save: SaveV1): SaveV1 | null {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const stored = parseSave(this.adapter.get(NEXT_KEYS.save), this.now());
    const storedRev = stored.kind === 'ok' ? stored.save.rev : 0;
    const next: SaveV1 = { ...save, rev: Math.max(this.state.rev, storedRev) + 1, updatedAt: this.now() };
    if (!this.commit(next)) {
      this.setStatus({ lastWriteOk: false });
      if (this.pending.length) this.schedule();
      this.notify();
      return null;
    }
    this.pending = [];
    this.state = next;
    this.changes++;
    this.setStatus({ lastWriteOk: this.saved(true) });
    this.mirrorTheme();
    this.notify();
    return next;
  }

  /** Stops following other tabs, and writes what's waiting (unless told not to, as tests do). */
  dispose = (flush = true): void => {
    if (flush) this.flush();
    else if (this.timer !== null) clearTimeout(this.timer);
    this.writer.stop();
    this.unwatch();
    this.listeners.clear();
  };
}
