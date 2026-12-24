// An intro screen's place survives a reload in the same tab (fix T19): where the player is on the screen and what
// they have entered. (A new number in KEY when the steps change, so an old place never opens in a new step.) sessionStorage, not the save: the intro isn't progress to sync, restore or count.
const KEY = 'gs.intro2.';

export function kept<T>(screen: number, ok: (v: T) => boolean): T | undefined {
  try {
    const raw = sessionStorage.getItem(KEY + String(screen));
    const v = raw ? (JSON.parse(raw) as T) : undefined;
    return v !== undefined && ok(v) ? v : undefined;
  } catch {
    return undefined;
  }
}

export function keep(screen: number, v: unknown): void {
  try {
    if (v === undefined) sessionStorage.removeItem(KEY + String(screen));
    else sessionStorage.setItem(KEY + String(screen), JSON.stringify(v));
  } catch {
    // private mode or full: the screen just starts over on a reload
  }
}

/** A board's worth of entries: 81 numbers, and 81 lists of notes. */
export const isGrid = (v: { values?: unknown; notes?: unknown }) =>
  Array.isArray(v.values) &&
  v.values.length === 81 &&
  v.values.every((n) => Number.isInteger(n)) &&
  Array.isArray(v.notes) &&
  v.notes.length === 81 &&
  v.notes.every((x) => Array.isArray(x));
