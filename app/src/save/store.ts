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
import { fingerprint, importFromLive, readLiveSave } from './live';
import { holdsAll, mergeSaves, rebaseSave, repairFrom } from './merge';
import { startOver } from './actions';
import { fromLegacy, hasNoProgress, parseSave, replacedCount, toLegacy, type Damaged } from './model';
import type { StorageAdapter } from './storage';
import {
  OLD_APP_ASIDE_KEY,
  PREVIEW_ASIDE_KEY,
  REPLACED_MARK,
  mirroredCopy,
  mirroredText,
  reconcileFromLive,
  recoverWithMirror,
  runSwitchMigration,
} from './switch';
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
   * this tab stopped saving (another tab took over, or the page was left) with changes it couldn't write: they are
   * kept here and go in when this tab saves again (A11)
   */
  unsaved: boolean;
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
  /** the switch flag; defaults to OWN_LIVE_KEYS (off) */
  ownLiveKeys?: boolean;
}

export type RestoreCheck = { ok: false; message: string } | ({ ok: true } & RestorePreview);
/**
 * A check the screens add before a restore is offered: can what the restore would leave be opened (an open Play puzzle
 * against its givens, which only the engine knows)? False refuses the code (Codex R1 #8).
 */
export type RestoreVerify = (pending: SaveV1) => Promise<boolean>;
export interface RestoreResult {
  ok: boolean;
  message: string;
  /** progress changed since the preview: check the code again (and ask again) */
  stale?: boolean;
}

/** Changes this tab couldn't write before it stopped saving (`save`), and the save they were made on (`base`). */
interface Unsaved {
  save: SaveV1;
  base: SaveV1;
}

/**
 * A save that took data from the old app's key ('stillgrid-training'). `fromLive`: what that key held before this app
 * wrote it (a reconciliation), or a copy of such a save, as opposed to this app's own copy.
 */
interface Mirrored {
  fromLive: boolean;
}

/** how many sets of changes gsnext.save.kept holds (the oldest go first) */
const KEPT_LIMIT = 3;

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
  /** changes kept when this tab stopped saving before it could write them, oldest first (A11) */
  private unsaved: Unsaved[] = [];
  /**
   * changes that lost a conflict (or came from before a replacement) whose parking in gsnext.save.kept storage refused:
   * the only copy, so held here, the save counts as failed (saveFailed), and every write tries the parking again
   * (Codex re-review #3)
   */
  private unparked: SaveV1[] = [];
  /**
   * the save the changes in memory are made on: the stored save as this tab last read or wrote it, before `pending`
   * (or, playing without saving, the save as it was when that began). Unsaved changes are compared with it (Codex R1 #3).
   */
  private base: SaveV1;
  /** playing without saving (B5) */
  private temporary = false;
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
    this.base = first.save;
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
      canSave: writer === 'active' && (!l.blocked || this.temporary),
      blocked: l.blocked,
      unsaved: this.unsaved.length > 0,
      temporary: this.temporary,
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
    const main = parseSave(text, now);
    if (main.kind === 'ok') {
      this.lastText = text;
      return { save: this.repaired(main, now), loadedFrom: 'save', recovered: false, blocked: null, lastWriteOk: true };
    }
    const fallback = this.fallback(now, main.kind === 'unreadable' ? main.salvage : undefined);
    return {
      ...fallback,
      recovered: main.kind === 'unreadable',
      blocked: main.kind === 'unreadable' && main.reason === 'newer' ? 'newer' : null,
      lastWriteOk: true,
    };
  }

  /**
   * The save to use when gsnext.save can't be: the last-good copy (after the switch merged with the old app's key when
   * that holds this app's newer copy: A1), else the live app's save (or a fresh one). What a damaged gsnext.save still
   * holds (`salvage`) is merged in, so progress only it has isn't lost either (Codex R1 #1); the copies' settings,
   * place and open puzzles win over its defaults. `mirror`: the save took data from the old app's key (Mirrored).
   */
  private fallback(now: number, salvage?: SaveV1): { save: SaveV1; loadedFrom: LoadSource; mirror?: Mirrored } {
    const lastGood = parseSave(this.adapter.get(NEXT_KEYS.lastGood), now);
    let found: { save: SaveV1; loadedFrom: LoadSource; mirror?: Mirrored };
    if (lastGood.kind === 'ok') {
      const newer = this.ownLive ? recoverWithMirror(this.adapter, lastGood.save, now) : null;
      found = newer
        ? { save: newer.save, loadedFrom: 'last-good', mirror: { fromLive: newer.fromLive } }
        : { save: lastGood.save, loadedFrom: 'last-good' };
    } else {
      const save = importFromLive(this.adapter, now);
      found = { save, loadedFrom: save.meta.importedFrom === 'none' ? 'fresh' : 'live' };
    }
    return salvage ? { ...found, save: mergeSaves(found.save, salvage, 'app', now) } : found;
  }

  /** Loads as the writer: the first run's import, recovery and the switch write here, and only here. */
  private load(): Loaded {
    const now = this.now();
    if (this.ownLive && this.adapter.get(NEXT_KEYS.switched) !== '1') {
      const r = runSwitchMigration(this.adapter, now);
      if (r.done) this.lastText = this.adapter.get(NEXT_KEYS.save);
      // a switch that stopped halfway runs again next load; until then nothing else is written
      const blocked = r.done ? null : (r.blocked ?? 'switch');
      return { save: r.save, loadedFrom: 'switch', recovered: false, blocked, lastWriteOk: r.done };
    }
    const text = this.adapter.get(NEXT_KEYS.save);
    const main = parseSave(text, now);
    if (main.kind === 'ok') {
      this.lastText = text;
      const save = this.repaired(main, now);
      // after the switch: progress made in the live app since this app last saved (a rollback) comes first
      const fromLive = this.ownLive ? reconcileFromLive(this.adapter, save, now) : null;
      if (fromLive) {
        const ok = this.commit(fromLive, { fromLive: true });
        return { save: fromLive, loadedFrom: 'live', recovered: false, blocked: null, lastWriteOk: this.saved(ok) };
      }
      // the old app's key behind this save (a write to it was refused, or a cached preview saved since): write it now,
      // so a rollback shows everything
      const synced = !this.ownLive || (this.writer.holds() && this.syncLive(save));
      return { save, loadedFrom: 'save', recovered: false, blocked: null, lastWriteOk: synced };
    }
    const { save, loadedFrom, mirror } = this.fallback(now, main.kind === 'unreadable' ? main.salvage : undefined);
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
    const ok = this.commit(use, fromLive ? { fromLive: true } : mirror, true);
    return {
      save: use,
      loadedFrom: fromLive ? 'live' : loadedFrom,
      recovered: main.kind === 'unreadable',
      blocked: null,
      lastWriteOk: this.saved(ok),
    };
  }

  /**
   * gsnext.save as read, with each part it held damaged (a flag that isn't true or false, an answer without one, a
   * session that isn't one: read as missing, R1 fix pass 4) filled in from the spare, which holds the latest save
   * whole. Main read such a part with a default instead (`!!{}` a mastery, null a miss).
   */
  private repaired(p: { save: SaveV1; damaged?: Damaged }, now: number): SaveV1 {
    if (!p.damaged) return p.save;
    const spare = parseSave(this.adapter.get(NEXT_KEYS.lastGood), now);
    return spare.kind === 'ok' ? repairFrom(p.save, p.damaged, spare.save, now) : p.save;
  }

  /** Copies text that can't be read to gsnext.save.corrupt. True when it's there. */
  private keepAside(text: string): boolean {
    return this.adapter.get(NEXT_KEYS.corrupt) === text || this.adapter.set(NEXT_KEYS.corrupt, text);
  }

  private onWriter(w: WriterState): void {
    if (w === 'active') this.becomeActive();
    else {
      if (w === 'elsewhere') {
        // changes another tab took over before they were written can't be saved here any more: show what's stored
        if (this.timer !== null) clearTimeout(this.timer);
        this.timer = null;
        if (this.pending.length || this.temporary) {
          // kept, not thrown away: they go in when this tab saves again (A11)
          this.unsaved.push({ save: this.state, base: this.base });
          this.temporary = false;
          this.pending = [];
          this.adoptStored(true);
        }
        this.setStatus({ unsaved: this.unsaved.length > 0, temporary: false });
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
    // what blocked writing before is found again by load() (a retry after storage refused starts clean)
    this.setStatus({ blocked: null });
    const temp = this.temporary ? this.state : null;
    let loaded = this.load();
    // the claim itself didn't go into storage: nothing can be written, so nothing is taken either (B5)
    if (!loaded.blocked && !this.writer.holds()) loaded = { ...loaded, blocked: 'storage' };
    if (temp) {
      if (loaded.blocked)
        loaded = { ...loaded, save: temp }; // still can't save: play on where you were
      else {
        // storage works again: what was played without saving is saved now, on top of what storage holds (the fresh
        // save the first start writes): compared with the save play began on, so the game and settings come over
        // (Codex R1 #2)
        this.temporary = false;
        this.unsaved.push({ save: temp, base: this.base });
      }
    }
    loaded = this.withUnsaved(loaded);
    if (loaded.save !== this.state) this.changes++;
    this.state = loaded.save;
    if (!temp || !loaded.blocked) this.base = this.pendingBase ?? loaded.save;
    this.pendingBase = null;
    this.status = this.makeStatus(loaded, 'active');
    this.mirrorTheme();
    this.notify();
  }

  /**
   * Back to saving with changes kept from before (A11): if nothing was saved since they were made, they go in as they
   * are; otherwise the two saves are merged (merge.ts): every skill's progress from both, and where both have a board,
   * a setting or the place in the app, the stored one, which is newer (an old board is never written over a newer one).
   * If storage still refuses, they wait with this tab's other changes and are tried again at every write, as any
   * change that couldn't be written is.
   */
  private withUnsaved(loaded: Loaded): Loaded {
    const list = this.unsaved;
    if (!list.length || loaded.blocked) return loaded;
    this.unsaved = [];
    const now = this.now();
    const { save: base, lost } = this.withChanges(loaded.save, list, now);
    if (lost.length) this.keep(lost);
    const next: SaveV1 = {
      ...base,
      rev: Math.max(loaded.save.rev, ...list.map((u) => u.save.rev)) + 1,
      updatedAt: now,
    };
    if (this.commit(next)) return { ...loaded, save: next, lastWriteOk: this.saved(true) };
    // on top of whatever is stored when the write is tried again (flush builds on a newer save)
    this.pending = [(s) => (s === next ? s : this.withChanges(s, list, this.now()).save)];
    this.pendingBase = loaded.save;
    return { ...loaded, save: next, lastWriteOk: false };
  }

  /** set by withUnsaved when its write failed: the stored save its waiting change is made on */
  private pendingBase: SaveV1 | null = null;

  /**
   * Kept changes put on top of `stored`, each compared with the save it was made on (rebaseSave): what only they
   * changed comes over, what both changed is merged or, for a board or a puzzle, the stored one stays and the kept
   * changes go to `lost` (the caller keeps them aside). The same for a write and for a backup code (Codex R1 #3).
   */
  private withChanges(stored: SaveV1, list: readonly Unsaved[], now: number): { save: SaveV1; lost: SaveV1[] } {
    let save = stored;
    const lost: SaveV1[] = [];
    for (const u of list) {
      // made before a Start over or a restore that came after: the player replaced that progress on purpose, so these
      // changes are kept aside whole, never merged into the replacement (Codex R1 #5)
      if (replacedCount(u.base) !== replacedCount(save)) {
        lost.push(u.save);
        continue;
      }
      const r = rebaseSave(u.base, u.save, save, now);
      if (r.conflict) lost.push(u.save);
      save = r.save;
    }
    return { save, lost };
  }

  /**
   * Keeps changes that couldn't go in, whole, in gsnext.save.kept (a few, newest last), with any still waiting from a
   * refused parking. True once storage holds them (read back); otherwise they are held in memory (unparked) and tried
   * again at the next write: never let go before they are parked (Codex re-review #3).
   */
  private keep(saves: readonly SaveV1[] = []): boolean {
    const all = [...this.unparked, ...saves];
    if (!all.length) return true;
    let list: unknown[] = [];
    try {
      const raw: unknown = JSON.parse(this.adapter.get(NEXT_KEYS.kept) ?? '[]');
      if (Array.isArray(raw)) list = raw;
    } catch {
      /* not a list: start one */
    }
    const at = this.now();
    list = [...list, ...all.map((save) => ({ at, save }))].slice(-KEPT_LIMIT);
    const text = JSON.stringify(list);
    const ok = this.write(NEXT_KEYS.kept, text) && this.adapter.get(NEXT_KEYS.kept) === text;
    this.unparked = ok ? [] : all.slice(-KEPT_LIMIT);
    return ok;
  }

  // ---------------------------------------------------------------- writing

  /**
   * The one way a save reaches storage. Only the writer writes; never over data that can't be read unless it has been
   * kept aside. The save itself first, then (after the switch) the old app's copy, the last-good copy last (from
   * memory): the spare copy gives way when either needs its space. True when the save itself was written; the old
   * app's copy may still be behind (liveBehind, so `saved()`).
   * `mirror`: the save took data from the old app's key (a reconciliation, or recovery with it). Nothing proves every
   * part it took is whole, so the spare is kept as main keeps it: the save this one replaces, if it reads back whole and
   * the spare doesn't already hold one as new; otherwise the spare as it is. The spare takes the latest save again at
   * the next write that took nothing from the old app's key (R1 fix pass 3: R1 never keeps less than main).
   */
  private commit(save: SaveV1, mirror?: Mirrored, recovery = false): boolean {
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
    if (this.ownLive) this.syncLive(save, mirror?.fromLive, recovery);
    // changes whose parking was refused before: tried again with every write
    if (this.unparked.length) this.keep();
    if (mirror) {
      this.keepSpare(previous);
      return true;
    }
    // a recovery leaves the spare as it is unless it holds every piece the spare holds (R1 fix pass 4, principle 3);
    // main never writes the spare when it recovers
    if (recovery && !this.holdsSpare(save)) return true;
    // the spare holds the latest save, once it has read back whole: if gsnext.save breaks, nothing in the last write
    // is lost, not even what only this app keeps (puzzles solved, best times), which the old app's copy can't hold
    // (Codex R1 #4)
    if (
      this.adapter.get(NEXT_KEYS.lastGood) !== text &&
      this.adapter.get(NEXT_KEYS.save) === text &&
      parseSave(text, this.now()).kind === 'ok'
    )
      this.adapter.set(NEXT_KEYS.lastGood, text);
    return true;
  }

  /**
   * After a write that took data from the old app's key: the spare becomes the save that write replaced (`previous`, the
   * stored text this tab knew), as on main, if that reads back whole and is newer than what the spare holds. A spare
   * at least as new (gsnext.save was changed under this tab, or the same save) stays as it is.
   */
  private keepSpare(previous: string | null): void {
    if (previous === null) return;
    const now = this.now();
    const p = parseSave(previous, now);
    if (p.kind !== 'ok') return;
    const spare = this.adapter.get(NEXT_KEYS.lastGood);
    if (spare === previous) return;
    const s = parseSave(spare, now);
    if (s.kind === 'ok' && s.save.rev >= p.save.rev) return;
    this.adapter.set(NEXT_KEYS.lastGood, previous);
  }

  /**
   * Does `save` hold every piece of the spare (holdsAll)? With no spare, yes: there is nothing to lose. A spare that
   * can't be read is left as it is (main leaves it too).
   */
  private holdsSpare(save: SaveV1): boolean {
    const text = this.adapter.get(NEXT_KEYS.lastGood);
    if (text === null) return true;
    const p = parseSave(text, this.now());
    return p.kind === 'ok' && holdsAll(save, p.save);
  }

  /**
   * In a recovery, the old app's key is left as it is when it holds this app's own copy (gsnext.live-sync names it)
   * and the recovered save doesn't hold every piece of it, so a move nothing proved older stays there (R1 fix pass 4,
   * principle 3). The next ordinary write, or the next start, writes it as usual.
   */
  private keepsMirror(save: SaveV1, mark: string): boolean {
    const live = readLiveSave(this.adapter, true);
    if (live.source !== 'stillgrid-training' || live.fingerprint === mark) return false;
    if (live.fingerprint !== this.adapter.get(NEXT_KEYS.liveSync)) return false;
    return !holdsAll(save, fromLegacy(live.progress, { now: this.now() }), true);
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
   * Once both are in, which save that copy is (gsnext.live-sync.rev), so recovery can tell it from a newer spare
   * (Codex re-review #5), and if that save took what the old app's key held before (`fromLive`, R1 fix pass 3). Best
   * effort: without it recovery merges the two, as it did before.
   */
  private syncLive(save: SaveV1, fromLive = false, recovery = false): boolean {
    const liveText = JSON.stringify(toLegacy(save));
    const mark = fingerprint(liveText);
    if (recovery && this.keepsMirror(save, mark)) {
      this.liveBehind = false;
      return true;
    }
    const has = (k: string, v: string): boolean => this.adapter.get(k) === v || this.write(k, v);
    this.liveBehind = !(has(LIVE_KEYS.store, liveText) && has(NEXT_KEYS.liveSync, mark));
    if (!this.liveBehind && mirroredCopy(this.adapter, mark) === null)
      this.adapter.set(NEXT_KEYS.liveSyncRev, mirroredText(mark, save.rev, fromLive));
    return !this.liveBehind;
  }

  /** Storage has everything: the save went in, the old app's copy isn't behind it, and nothing waits to be parked. */
  private saved(ok: boolean): boolean {
    return ok && !this.liveBehind && !this.unparked.length;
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
    this.base = r.save;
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
    // the first change since the save was read or written: remember what it was made on (playing without saving,
    // that stays the save play began on)
    if (!this.pending.length && !this.temporary) this.base = this.state;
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
      return { ...s, settings: { ...s.settings, ...patch } };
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
      // nothing new, but the old app's copy is behind the save, or changes wait to be parked: try them again
      if ((this.liveBehind || this.unparked.length) && this.writer.holds() && !this.status.blocked) {
        if (this.liveBehind) this.syncLive(this.state);
        if (this.unparked.length) this.keep();
        this.setStatus({ lastWriteOk: this.saved(true) });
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
          this.base = stored.save;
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
   * "Try again" when storage refused (B5): the claim, the switch, recovery and any kept changes are tried again, as at
   * the start. Nothing changes if storage still refuses.
   */
  retry = (): void => {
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
    this.base = this.state;
    this.temporary = true;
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

  /** This device's backup code (the live app's format), with any changes this tab couldn't save (A11). */
  makeBackupCode = (): Promise<string> =>
    makeBackupCode(this.unsaved.length ? this.withChanges(this.state, this.unsaved, this.now()).save : this.state);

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
      const pending = restoredSave(this.state, d, where);
      if (verify && !(await verify(pending))) return { ok: false, message: RESTORE_MESSAGES.bad };
      return {
        ok: true,
        pending,
        masteredHere: masteredIn(this.state),
        masteredInCode: masteredIn(pending),
        here: summaryOf(this.state, new Date(this.now())),
        inCode: summaryOf(pending, new Date(this.now())),
        askFirst: !hasNoProgress(this.state),
        basis: this.changes,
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
   * About → Start over: progress goes (settings stay), written now. True only once storage has it; false: nothing
   * changed (A17). The spare copies go with it, so a broken save later can't bring the old progress back.
   */
  startOver = (): boolean => {
    if (!this.status.canSave || !this.writer.holds()) return false;
    if (this.replace(startOver(this.state)) === null) return false;
    // "Every lesson, streak and puzzle on this phone goes": the copies kept aside go too (an unreadable save, and the
    // two saves parked at the switch, which nothing reads once it is done)
    for (const k of [NEXT_KEYS.corrupt, NEXT_KEYS.kept, PREVIEW_ASIDE_KEY, OLD_APP_ASIDE_KEY])
      if (this.adapter.get(k) !== null) this.adapter.remove(k);
    // the changes waiting to be parked go with the kept list they were for
    if (this.unparked.length) {
      this.unparked = [];
      this.setStatus({ lastWriteOk: this.saved(true) });
      this.notify();
    }
    return true;
  };

  /**
   * Writes a whole new save now; on failure nothing changes (unwritten changes stay waiting). A replacement the player
   * chose (a restore, Start over): the last-good copy becomes the new save too, so recovering from a broken save later
   * never brings back what was replaced (A1, A17).
   */
  private replace(save: SaveV1): SaveV1 | null {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const stored = parseSave(this.adapter.get(NEXT_KEYS.save), this.now());
    const storedRev = stored.kind === 'ok' ? stored.save.rev : 0;
    // a replacement the player chose: counted, so changes made before it are never merged into it (Codex R1 #5)
    const replaced = Math.max(replacedCount(this.state), stored.kind === 'ok' ? replacedCount(stored.save) : 0) + 1;
    const next: SaveV1 = {
      ...save,
      rev: Math.max(this.state.rev, storedRev) + 1,
      updatedAt: this.now(),
      meta: { ...save.meta, replaced },
    };
    // after the switch: first mark the old app's copy as from before this replacement, so if its own write is refused
    // the old progress in it can't come back through recovery or a later start (Codex R1 #6)
    const undoMark = this.markLiveReplaced();
    if (undoMark === null || !this.commit(next)) {
      undoMark?.();
      this.setStatus({ lastWriteOk: false });
      if (this.pending.length) this.schedule();
      this.notify();
      return null;
    }
    const text = this.lastText ?? JSON.stringify(next);
    if (!this.adapter.set(NEXT_KEYS.lastGood, text)) this.adapter.remove(NEXT_KEYS.lastGood);
    this.pending = [];
    this.state = next;
    this.changes++;
    // in this app's save it went in; if the old app's copy (what a rollback reads) refused it, that is a failed save,
    // said as every one is (saveFailed, as before R1), and it is written again quietly on later saves, at every flush
    // and at the next start (Codex re-review #6)
    this.setStatus({ lastWriteOk: this.saved(true) });
    this.mirrorTheme();
    this.notify();
    return next;
  }

  /**
   * Before a replacement, after the switch: gsnext.live-sync says the old app's key holds what it held before (see
   * REPLACED_MARK). Returns how to put the record back if the replacement isn't written, or null if storage refused
   * the mark (then nothing is replaced).
   */
  private markLiveReplaced(): (() => void) | null {
    const live = this.ownLive ? this.adapter.get(LIVE_KEYS.store) : null;
    if (live === null) return () => undefined;
    const before = this.adapter.get(NEXT_KEYS.liveSync);
    const mark = REPLACED_MARK + fingerprint(live);
    if (before !== mark && !this.write(NEXT_KEYS.liveSync, mark)) return null;
    return () => {
      if (before === null) this.adapter.remove(NEXT_KEYS.liveSync);
      else this.adapter.set(NEXT_KEYS.liveSync, before);
    };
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
