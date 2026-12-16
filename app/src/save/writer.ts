// One tab saves at a time (review blockers 1-3). Like the live app's tab claim (js/app.js requestTab): the newest tab
// asks the tab that holds the claim to hand over; that tab writes what it has, passes the claim and turns read-only
// ("Gridschool is open in another tab", with "Use this tab" = takeOver()). If nobody answers within HANDOFF_MS (a
// crashed or frozen tab), the new tab takes the claim anyway.
//
// Two layers:
//  - Web Locks (navigator.locks), where the browser has them: real mutual exclusion; a lock dies with its tab; a
//    takeover from an unresponsive tab steals the lock.
//  - A fencing token in storage (gsnext.writer), always: every write checks it right before writing (holds()), so a
//    tab that lost the claim can't write even before it has noticed. Without Web Locks this token and the handoff are
//    the whole protocol (as in the live app).
// With liveTabKeys (only after the switch, OWN_LIVE_KEYS) the writer also holds the live app's own claim
// (gridschool-tab = 'gsnext:<token>'), so a live-app tab still open can't save (its tabCanSave() sees another
// owner), and answers the live app's handoff request, so a rolled-back live app can reclaim the save.
import { LIVE_KEYS } from './ids';
import type { StorageAdapter } from './storage';

export type WriterState = 'starting' | 'active' | 'elsewhere';

export interface WriterHooks {
  onChange(state: WriterState): void;
  /** another tab is taking over: write everything now (the claim passes right after) */
  beforeHandoff(): void;
}

export interface Writer {
  readonly state: WriterState;
  start(hooks: WriterHooks): void;
  /** "Use this tab": ask the tab that saves to hand over (or take over from one that doesn't answer) */
  takeOver(): void;
  /** right before every write: is this tab still the one that saves? */
  holds(): boolean;
  /** leaving the page: give the claim back so another tab can take it at once */
  release(): void;
  stop(): void;
}

/** Web Locks, as much as the writer uses (navigator.locks fits). */
export interface LockManagerLike {
  request(name: string, options: { steal?: boolean }, cb: () => Promise<void>): Promise<unknown>;
}

/** The browser's Web Locks, if it has them. */
export function browserLocks(): LockManagerLike | null {
  const n = (globalThis as { navigator?: { locks?: LockManagerLike } }).navigator;
  return n?.locks && typeof n.locks.request === 'function' ? n.locks : null;
}

export const WRITER_KEY = 'gsnext.writer';
export const WRITER_REQUEST_KEY = 'gsnext.writer-request';
export const WRITER_LOCK = 'gsnext-writer';
export const HANDOFF_MS = 250;
/** the live app's claim value while the new app holds it */
export const LIVE_CLAIM_PREFIX = 'gsnext:';

export interface TabWriterOptions {
  /** navigator.locks; null or missing: the storage token alone */
  locks?: LockManagerLike | null;
  handoffMs?: number;
  /** also hold the live app's claim (after the switch only) */
  liveTabKeys?: boolean;
  newToken?: () => string;
}

const randomToken = (): string => Date.now().toString(36) + '.' + Math.random().toString(36).slice(2, 10);

function readRequest(text: string | null): { from: string; to: string } | null {
  if (!text) return null;
  try {
    const r = JSON.parse(text) as unknown;
    if (r && typeof r === 'object') {
      const { from, to } = r as Record<string, unknown>;
      if (typeof from === 'string' && typeof to === 'string') return { from, to };
    }
  } catch {
    /* not a request */
  }
  return null;
}

export function tabWriter(adapter: StorageAdapter, opts: TabWriterOptions = {}): Writer {
  const locks = opts.locks ?? null;
  const handoffMs = opts.handoffMs ?? HANDOFF_MS;
  const newToken = opts.newToken ?? randomToken;
  let state: WriterState = 'starting';
  let token = '';
  /** the token this tab is trying to claim ('' when not claiming) */
  let claiming = '';
  let hooks: WriterHooks | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let releaseLock: (() => void) | null = null;
  let unwatch: (() => void) | null = null;
  /** waiting for a live-app tab to hand over its claim */
  let liveWaiting = false;

  const liveClaim = (): string => LIVE_CLAIM_PREFIX + token;
  const setState = (s: WriterState): void => {
    if (state === s) return;
    state = s;
    hooks?.onChange(s);
  };
  const clearTimer = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const dropLock = (): void => {
    const r = releaseLock;
    releaseLock = null;
    r?.();
  };
  const toElsewhere = (): void => {
    clearTimer();
    claiming = '';
    liveWaiting = false;
    dropLock();
    setState('elsewhere');
  };

  function activate(to: string): void {
    if (claiming !== to) return; // superseded by a newer claim
    claiming = '';
    token = to;
    adapter.set(WRITER_KEY, to);
    if (opts.liveTabKeys) adapter.set(LIVE_KEYS.tab, liveClaim());
    setState('active');
  }

  function acquire(to: string, steal: boolean): void {
    clearTimer();
    if (!locks) {
      activate(to);
      return;
    }
    locks
      .request(WRITER_LOCK, steal ? { steal: true } : {}, () => {
        if (claiming !== to) return Promise.resolve();
        return new Promise<void>((resolve) => {
          releaseLock = resolve;
          activate(to);
        });
      })
      .catch(() => {
        // the lock was stolen by a tab taking over: this one can't save any more
        if (token === to && state === 'active') toElsewhere();
        // the browser refused the lock itself (never granted): the storage claim alone, as where there are no Web
        // Locks, instead of 'starting' for ever (review 4, B5)
        else if (claiming === to) activate(to);
      });
  }

  function claim(): void {
    const to = newToken();
    claiming = to;
    clearTimer();
    // claiming again while this tab is the writer (its claim didn't go into storage: "Try again"): let go of its own
    // lock first, or the new request would wait behind it for ever
    dropLock();
    setState('starting');
    if (opts.liveTabKeys) {
      // a live-app tab holds its claim (open since before the switch): ask it to save and hand over first, as a new
      // live tab would; take the claim anyway if it doesn't answer
      const liveHolder = adapter.get(LIVE_KEYS.tab);
      if (liveHolder && !liveHolder.startsWith(LIVE_CLAIM_PREFIX)) {
        liveWaiting = true;
        adapter.set(LIVE_KEYS.tabRequest, JSON.stringify({ from: liveHolder, to: LIVE_CLAIM_PREFIX + to }));
        timer = setTimeout(() => {
          if (claiming !== to) return;
          liveWaiting = false;
          claimWriter(to);
        }, handoffMs);
        return;
      }
    }
    claimWriter(to);
  }

  function claimWriter(to: string): void {
    const holder = adapter.get(WRITER_KEY);
    if (!holder || holder === token) {
      acquire(to, false);
      return;
    }
    // ask the tab that saves now to hand over; take over anyway if it doesn't answer
    adapter.set(WRITER_REQUEST_KEY, JSON.stringify({ from: holder, to }));
    timer = setTimeout(() => {
      if (claiming === to) acquire(to, true);
    }, handoffMs);
  }

  function handOff(to: string, liveApp: boolean): void {
    hooks?.beforeHandoff();
    if (liveApp) {
      adapter.set(LIVE_KEYS.tab, to);
      if (adapter.get(WRITER_KEY) === token) adapter.remove(WRITER_KEY);
    } else adapter.set(WRITER_KEY, to);
    toElsewhere();
  }

  function onKey(key: string | null): void {
    if (key === WRITER_REQUEST_KEY) {
      const req = readRequest(adapter.get(WRITER_REQUEST_KEY));
      if (req && state === 'active' && req.from === token) handOff(req.to, false);
      return;
    }
    if (key === WRITER_KEY || key === null) {
      const owner = adapter.get(WRITER_KEY);
      if (claiming && owner === claiming)
        acquire(claiming, false); // handed to this tab
      else if (state === 'active' && owner !== token) toElsewhere(); // another tab took it
      return;
    }
    if (!opts.liveTabKeys) return;
    if (
      key === LIVE_KEYS.tab &&
      liveWaiting &&
      claiming &&
      adapter.get(LIVE_KEYS.tab) === LIVE_CLAIM_PREFIX + claiming
    ) {
      // the live-app tab saved and handed its claim to this one
      clearTimer();
      liveWaiting = false;
      claimWriter(claiming);
      return;
    }
    if (key === LIVE_KEYS.tabRequest) {
      // the live app (a rollback, or a tab from before the switch) asks for its claim back
      const req = readRequest(adapter.get(LIVE_KEYS.tabRequest));
      if (req && state === 'active' && req.from === liveClaim()) handOff(req.to, true);
    } else if (key === LIVE_KEYS.tab && state === 'active' && adapter.get(LIVE_KEYS.tab) !== liveClaim()) toElsewhere();
  }

  return {
    get state() {
      return state;
    },
    start(h) {
      hooks = h;
      unwatch = adapter.watch(onKey);
      claim();
    },
    takeOver() {
      if (state === 'active' && this.holds()) return;
      claim();
    },
    holds() {
      return (
        state === 'active' &&
        token !== '' &&
        adapter.get(WRITER_KEY) === token &&
        (!opts.liveTabKeys || adapter.get(LIVE_KEYS.tab) === liveClaim())
      );
    },
    release() {
      if (state === 'active' && adapter.get(WRITER_KEY) === token) adapter.remove(WRITER_KEY);
      toElsewhere();
    },
    stop() {
      unwatch?.();
      unwatch = null;
      if (state === 'active' && adapter.get(WRITER_KEY) === token) adapter.remove(WRITER_KEY);
      clearTimer();
      claiming = '';
      dropLock();
      hooks = null;
    },
  };
}
