// Reading the live app's saves: a line-by-line port of sanitize() in the live app's js/progress.js (version 7),
// returning the stored shape (lessons keyed by id) that the live app's toStored(sanitize(raw)) gives.
// Every old save the live app accepts (v1-v7, both v6s, the old 'stillgrid-training-v1' key, backup codes) goes
// through here, and so does gsnext.save's progress. legacy.test.ts runs the live app's own code on the same input and
// checks the results are equal, including on thousands of junk saves, so keep this a faithful port: JS quirks
// included, with one rule of its own (R1 fix pass 4, principle 1): a damaged field is missing, never a value. A
// progress flag counts only when it is true (the live app's `!!` made `{}` or "junk" a mastery), an answer only with
// a real true or false (its `!!a.ok` made a damaged one a miss), a session only as an object, and Spot progress only
// as a record. The test gives the live app the same save with those fields taken out (legacy.test.ts `undamaged`).
// Merging, which keeps every answer and every flag either copy has, then never counts damage as an answer, a miss or
// a mastery. A copy this app's version wrote (`current`: gsnext.save, or the old app's key after the switch) always
// has its tap-and-Check counts, so one without them has none: counting them from the boards played is for saves from
// before they existed.
import { GROUP_NAMES, LESSON_IDS, V3_ORDER } from './ids';
import type {
  Attempt,
  HowCounts,
  KeepProgress,
  LegacyPrefs,
  LegacyStored,
  LessonProgress,
  LessonStage,
  PlayProgress,
  SpotAnswer,
  SpotProgress,
  Streak,
  StreakKind,
  Where,
} from './types';

export const LEGACY_VERSION = 7;
const ATTEMPT_LIMIT = 60,
  APPLY_DONE_LIMIT = 30,
  RECENT_BOARD_LIMIT = 10,
  DAY_HISTORY_LIMIT = 400;
const HOW_BOARDS = 3;
export const REST_DAYS = 2;
const STREAK_DAY_LIMIT = 400,
  STREAK_DID_LIMIT = 60;
export const STREAK_KINDS: readonly StreakKind[] = ['lesson', 'spot', 'keep', 'play'];

type Obj = Record<string, unknown>;
/** JS `x && typeof x === 'object'` (arrays too) */
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null;
const isPlain = (x: unknown): x is Obj => isObj(x) && !Array.isArray(x);
/** JS relational comparisons with a number coerce the other side like Number() */
const num = (x: unknown): number => Number(x);
/** JS property-key conversion */
const key = (x: unknown): string => String(x);
/** JS `V3_ORDER[x]`: any key, exactly as the live app indexes its array (so '9' and [9] work, 'length' is 13) */
const v3At = (x: unknown): unknown => (V3_ORDER as unknown as Obj)[key(x)];
const tIndex = (id: unknown): number => (LESSON_IDS as readonly unknown[]).indexOf(id);
const includes = (list: readonly unknown[], x: unknown): boolean => list.includes(x);

export const freshLesson = (): LessonProgress => ({
  stage: 'learn',
  step: 0,
  attempts: [],
  mastered: false,
  applied: false,
  passed: false,
  seen: false,
  recent: [],
});
export const freshKeep = (): KeepProgress => ({ n: 0, id: '', sn: -1, streak: 0 });
export const freshLegacyPrefs = (): LegacyPrefs => ({
  timer: true,
  mistakes: true,
  haptics: true,
  auto: false,
  match: true,
  peers: true,
  marks: false,
  motion: true,
  sound: false,
  bigText: false,
  shapes: false,
});
export const freshPlay = (): PlayProgress => ({
  level: 0,
  mode: 'coach',
  n: [0, 0, 0, 0],
  cur: [-1, -1, -1, -1],
  tip: false,
});
export const freshHow = (): HowCounts => ({ spot: 0, keep: 0, drill: 0 });
export const freshStreak = (): Streak => ({ days: [], did: {} });
export const freshLegacy = (): LegacyStored => ({
  v: 7,
  theme: 'auto',
  prefs: freshLegacyPrefs(),
  play: freshPlay(),
  lessons: Object.fromEntries(LESSON_IDS.map((id) => [id, freshLesson()])),
  days: [],
  last: null,
  sessions: {},
  welcomed: false,
  folded: [],
  keep: freshKeep(),
  how: freshHow(),
  where: 'home',
  streak: freshStreak(),
});

/** A board key before v4 was '9drill4'; now 'xwing:drill:4'. */
function oldBoardKey(x: unknown): unknown {
  const m = /^(\d+)([a-z]+)(\d+)$/.exec(key(x));
  return m && v3At(m[1]) ? key(v3At(m[1])) + ':' + key(m[2]) + ':' + key(m[3]) : x;
}

// ---------------------------------------------------------------- days and the kind streak

export const dayNum = (x: string): number => Date.UTC(+x.slice(0, 4), +x.slice(5, 7) - 1, +x.slice(8, 10)) / 86400000;
/** a real calendar date (no Feb 30, no month 13) */
export function isDayKey(x: unknown): x is string {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const d = new Date(dayNum(x) * 86400000);
  return d.toISOString().slice(0, 10) === x;
}
export const localDay = (d: Date): string =>
  String(d.getFullYear()) +
  '-' +
  String(d.getMonth() + 1).padStart(2, '0') +
  '-' +
  String(d.getDate()).padStart(2, '0');
export const dayShift = (d: Date, n: number): Date => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + n);
  return x;
};
/** past the history limit, drop the oldest days, but never the run the streak is on now */
export function trimDays(days: string[]): string[] {
  if (days.length <= STREAK_DAY_LIMIT) return days;
  let i = days.length - 1;
  while (i > 0 && dayNum(days[i] ?? '') - dayNum(days[i - 1] ?? '') - 1 <= REST_DAYS) i--;
  return days.slice(Math.min(i, days.length - STREAK_DAY_LIMIT));
}
/** what was done on each day: only practice days, only known kinds, the most recent STREAK_DID_LIMIT days */
export function trimDid(
  did: Record<string, readonly unknown[]>,
  days: readonly string[],
): Record<string, StreakKind[]> {
  const has = new Set(days),
    out: Record<string, StreakKind[]> = {};
  for (const day of Object.keys(did)
    .filter((d) => has.has(d))
    .sort()
    .slice(-STREAK_DID_LIMIT)) {
    const k = [...new Set((did[day] ?? []).filter((x): x is StreakKind => includes(STREAK_KINDS, x)))];
    if (k.length) out[day] = k;
  }
  return out;
}
function sanitizeStreak(q: unknown): Streak {
  const s = freshStreak();
  if (!isPlain(q)) return s;
  if (Array.isArray(q.days)) s.days = trimDays([...new Set(q.days.filter(isDayKey))].sort());
  const d = q.did,
    raw: Record<string, unknown[]> = {};
  // Round 4's first saves kept one day: {day, k}
  if (isPlain(d)) {
    if ('day' in d || 'k' in d) {
      if (isDayKey(d.day) && Array.isArray(d.k)) raw[d.day] = d.k;
    } else for (const [day, k] of Object.entries(d)) if (isDayKey(day) && Array.isArray(k)) raw[day] = k as unknown[];
  }
  s.did = trimDid(raw, s.days);
  return s;
}

// ---------------------------------------------------------------- Play, sessions, Spot answers

function sanitizePlay(q: unknown): PlayProgress {
  const p = freshPlay();
  if (!isObj(q)) return p;
  if (includes([0, 1, 2, 3], q.level)) p.level = q.level as PlayProgress['level'];
  if (q.mode === 'free') p.mode = 'free';
  const nat = (v: unknown): number => (Number.isInteger(v) && (v as number) >= 0 ? Math.min(v as number, 1e6) : 0);
  const qn = q.n,
    qc = q.cur;
  if (Array.isArray(qn)) p.n = p.n.map((_, l) => nat(qn[l]));
  if (Array.isArray(qc))
    p.cur = p.cur.map((_, l) => {
      const c: unknown = qc[l];
      return Number.isInteger(c) && (c as number) >= 0 && (c as number) < (p.n[l] ?? 0) ? (c as number) : -1;
    });
  p.tip = q.tip === true;
  return p;
}

/** JS `const [a, b] = x` for the values JSON can hold: arrays and strings destructure, anything else throws */
function pair(x: unknown): [unknown, unknown] {
  if (Array.isArray(x)) return [x[0], x[1]];
  if (typeof x === 'string') {
    // eslint-disable-next-line @typescript-eslint/no-misused-spread -- code points, exactly as JS destructuring
    const c = [...x];
    return [c[0], c[1]];
  }
  throw new TypeError('not iterable');
}
/** JS `.map` on something only arrays have; anything else throws, like the live app */
function mapArr(x: unknown, f: (v: unknown) => unknown): unknown[] {
  if (!Array.isArray(x)) throw new TypeError('not an array');
  return x.map((v: unknown) => f(v));
}

/** v3 drill sessions: key 'drill:9:drill' and lesson positions inside become ids. */
function migrateSessions(o: Obj): Obj {
  const out: Obj = {};
  const task = (x: unknown): unknown => {
    if (!x) return x;
    const xs = isObj(x) ? x.src : undefined;
    if (xs === undefined || xs === null) throw new TypeError('no src');
    const { t, ...src } = Object(xs) as Obj;
    return { ...(x as Obj), src: { ...src, id: v3At(t) } };
  };
  for (const [k, v] of Object.entries(o)) {
    const m = /^drill:(\d+):(\w+)$/.exec(k);
    if (!m) {
      out[k] = v;
      continue;
    }
    try {
      if (v3At(m[1])) {
        if (!isObj(v)) throw new TypeError('no session');
        out['drill:' + key(v3At(m[1])) + ':' + key(m[2])] = {
          ...v,
          plan: mapArr(v.plan, (e) => {
            const [t, kind] = pair(e);
            return [v3At(t), kind];
          }),
          used: mapArr(v.used, oldBoardKey),
          hist: mapArr(v.hist, task),
          cur: task(v.cur),
        };
      }
    } catch {
      /* the live app skips a malformed legacy session and migrates the rest */
    }
  }
  return out;
}

const nat0 = (v: unknown): number => (Number.isInteger(v) && (v as number) >= 0 ? (v as number) : 0);

/** A Spot practice board answered before a reload, if it is board n: cleaned up. */
function spotAnswer(a: unknown, n: unknown): SpotAnswer | null {
  if (!(
    isObj(a) &&
    a.n === n &&
    includes([1, 2, 3], a.lv) &&
    includes(['right', 'wrong', 'shown', 'open'], a.st) &&
    Array.isArray(a.sel)
  ))
    return null;
  const sel = a.sel as unknown[];
  return {
    n: a.n as number,
    lv: a.lv as SpotAnswer['lv'],
    yes: a.yes === 0 || a.yes === 1 ? a.yes : null,
    sel: sel.filter((i): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < 81).slice(0, 81),
    st: a.st as SpotAnswer['st'],
    ...(a.st === 'open' && a.correction === true ? { correction: true as const } : {}),
    hint: nat0(a.hint) > 3 ? 3 : nat0(a.hint),
    tries: Math.min(nat0(a.tries), 99),
    counted: !!a.counted,
    broke: !!a.broke,
    up: includes([2, 3], a.up) ? (a.up as 2 | 3) : 0,
    ...(a.find === true ? { find: true as const } : {}),
    ...(typeof a.h === 'string' && a.h.length < 16 ? { h: a.h } : {}),
  };
}

/** Use it puzzles replaced when X-Wing moved before Skyscraper: old board key -> the key of the board in its place. */
export const APPLY_SWAPS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  xwing: { '1fhmkv1': 'svlgk3' },
  colouring: { '1k17m7f': '1cp8wft', ou068f: '1wu6lr1', '1bw8fkw': '192hgte' },
  er: { nyyluu: '1a9umpx' },
};

const LESSON_STAGES: readonly LessonStage[] = ['learn', 'drill', 'apply', 'spot'];
const WHERES: readonly Where[] = ['home', 'learn', 'play', 'lesson', 'keep'];

/** a place in a walkthrough past its start, as a save holds it */
const isStep = (x: unknown): boolean => Number.isInteger(x) && (x as number) > 0;

function sanitizeLesson(id: string, s: Obj, v: unknown): LessonProgress {
  const L = freshLesson();
  // the mastery round is gone: a clean Practice round counts instead, so a save on it opens Practice
  if (includes(LESSON_STAGES, s.stage) || (s.stage === 'done' && s.mastered === true)) L.stage = s.stage as LessonStage;
  else if (s.stage === 'mastery') L.stage = 'drill';
  if (s.learned === true) L.learned = true;
  if (s.drilled === true) L.drilled = true;
  if (s.warm === true) L.warm = true;
  if (isPlain(s.spot)) {
    const q = s.spot,
      lv = (x: unknown): 1 | 2 | 3 => (includes([1, 2, 3], x) ? (x as 1 | 2 | 3) : 1);
    const spot: SpotProgress = {
      level: lv(q.level),
      best: Math.max(lv(q.level), lv(q.best)) as 1 | 2 | 3,
      streak: Math.min(nat0(q.streak), 999),
      n: nat0(q.n),
      prev: typeof q.prev === 'string' ? q.prev.slice(0, 60) : '',
      spent: Number.isInteger(q.spent) ? (q.spent as number) : -1,
    };
    if (nat0(q.got)) spot.got = Math.min(nat0(q.got), 9999);
    if (nat0(q.fast)) spot.fast = Math.min(nat0(q.fast), 3600);
    const sn = q.seen;
    if (isObj(sn) && Number.isInteger(sn.n) && includes(['spot', 'keep'], sn.by) && includes([1, 2, 3], sn.lv)) {
      const hint = Math.min(nat0(sn.hint), 3);
      spot.seen = {
        n: sn.n as number,
        by: sn.by as 'spot' | 'keep',
        lv: sn.lv as 1 | 2 | 3,
        ...(hint ? { hint } : {}),
      };
    }
    if (Number.isInteger(q.logged)) spot.logged = q.logged as number;
    const a = spotAnswer(q.ans, spot.n);
    if (a) spot.ans = a;
    L.spot = spot;
  }
  if (Number.isInteger(s.step) && num(v) >= 3) L.step = Math.max(0, s.step as number);
  if (Number.isSafeInteger(s.watchFrame) && (s.watchFrame as number) > 0) L.watchFrame = s.watchFrame as number;
  if (typeof s.watchStep === 'string' && /^[a-z0-9-]{1,48}$/.test(s.watchStep)) L.watchStep = s.watchStep;
  // saves from before the lesson path (v3, v4): past step 0 means the walkthrough was seen, so Learn is done
  if (num(v) < 5 && L.step > 0) {
    L.learned = true;
    L.step = 1;
  }
  if (Array.isArray(s.attempts))
    L.attempts = (s.attempts as unknown[])
      .filter((a): a is Obj => !!a && isObj(a) && typeof a.time === 'number' && typeof a.ok === 'boolean')
      .map((a): Attempt => ({ ok: a.ok as boolean, time: a.time as number }))
      .slice(-ATTEMPT_LIMIT);
  if (Array.isArray(s.recent))
    L.recent = (s.recent as unknown[])
      .filter((x) => typeof x === 'string')
      .map((x) => oldBoardKey(x) as string)
      .slice(-RECENT_BOARD_LIMIT);
  if (Number.isInteger(s.applyIdx) && (s.applyIdx as number) >= 0) L.applyIdx = s.applyIdx as number;
  if (Array.isArray(s.applyDone)) {
    const sw = APPLY_SWAPS[id] ?? {};
    const d = [
      ...new Set(
        (s.applyDone as unknown[])
          .filter((y): y is string => typeof y === 'string' && y.length < 16)
          .map((y) => (Object.hasOwn(sw, y) ? (sw[y] as string) : y)),
      ),
    ].slice(-APPLY_DONE_LIMIT);
    if (d.length) L.applyDone = d;
  }
  L.mastered = s.mastered === true;
  L.applied = s.applied === true;
  if (L.mastered && s.cheer === true) L.cheer = true;
  L.passed = s.passed === true || L.mastered;
  L.seen = s.seen === true || s.visited === true || isStep(s.step) || L.attempts.length > 0;
  return L;
}

function sanitizeInner(raw: unknown, current: boolean): LegacyStored {
  const p = freshLegacy();
  if (!isObj(raw)) return p;
  const v = raw.v;
  p.theme = 'light';
  const byId = num(v) >= 4 && isPlain(raw.lessons);
  // Light is the default from v7. Before that "match device" was the default nobody chose, so an 'auto' from an
  // older save becomes light. Two saves were called v6: the Play side's already had light as the default (its 'auto'
  // was chosen), the Learn side's didn't. The Learn side's has the tap-and-Check counts (how) or a logged mark.
  const learnV6 =
    v === 6 &&
    (isObj(raw.how) ||
      (isObj(raw.lessons) &&
        Object.values(raw.lessons).some(
          (s) => isObj(s) && Number.isInteger(isObj(s.spot) ? s.spot.logged : undefined),
        )));
  if (raw.theme === 'dark' || raw.theme === 'light' || (raw.theme === 'auto' && (num(v) >= 7 || (v === 6 && !learnV6))))
    p.theme = raw.theme;
  const prefs = raw.prefs;
  if (isObj(prefs))
    for (const k of Object.keys(p.prefs) as (keyof LegacyPrefs)[])
      if (typeof prefs[k] === 'boolean') p.prefs[k] = prefs[k];
  p.play = sanitizePlay(raw.play);
  if (includes(WHERES, raw.where)) p.where = raw.where as Where;
  if (Array.isArray(raw.folded))
    p.folded = (raw.folded as unknown[]).filter((x): x is string => includes(GROUP_NAMES, x));
  if (Array.isArray(raw.days))
    p.days = (raw.days as unknown[]).filter((d): d is string => typeof d === 'string').slice(-DAY_HISTORY_LIMIT);
  const src: Record<string, unknown> = {};
  if (byId) {
    const ls = raw.lessons as Obj;
    for (const id of LESSON_IDS) if (Object.hasOwn(ls, id)) src[id] = ls[id];
  } else {
    const list = Array.isArray(raw.lessons) ? raw.lessons : Array.isArray(raw.stats) ? raw.stats : [];
    (list as unknown[]).forEach((s, k) => {
      const id = v3At(k);
      if (id) src[key(id)] = s;
    });
  }
  for (const id of LESSON_IDS) {
    const s = src[id];
    if (!isObj(s)) continue;
    p.lessons[id] = sanitizeLesson(id, s, v);
  }
  const rl = raw.last;
  const last = isObj(rl) ? (byId ? tIndex(rl.id) : tIndex(v3At(rl.t))) : tIndex(v3At(raw.lastLesson));
  if (last >= 0) {
    p.last = { id: LESSON_IDS[last] as string };
    // up: Up next, the last skill opened that wasn't learned yet
    const up = byId && isObj(rl) ? tIndex(rl.up) : -1;
    if (up >= 0) p.last.up = LESSON_IDS[up] as string;
  }
  const rs = raw.sessions;
  if (isPlain(rs)) {
    if (num(v) >= 4) p.sessions = { ...rs };
    else if (v === 3) p.sessions = migrateSessions(rs);
  }
  // every session is an object (a board, a round, a record): anything else is damage
  for (const [k, x] of Object.entries(p.sessions)) if (!isPlain(x)) Reflect.deleteProperty(p.sessions, k);
  // games from the old free play library can't be resumed; mastery rounds are gone too
  for (const k of Object.keys(p.sessions))
    if (/^(coach|free):\d+:\d+$/.test(k) || /^drill:.*:mastery$/.test(k)) Reflect.deleteProperty(p.sessions, k);
  for (const id in APPLY_SWAPS)
    for (const k in APPLY_SWAPS[id]) Reflect.deleteProperty(p.sessions, 'apply:' + id + ':' + k);
  // Keep sharp: where the mixed Spot practice is
  const K = raw.keep;
  if (isPlain(K)) {
    p.keep = {
      n: nat0(K.n),
      id: includes(LESSON_IDS, K.id) ? (K.id as string) : '',
      sn: Number.isInteger(K.sn) ? (K.sn as number) : -1,
      streak: Math.min(nat0(K.streak), 9999),
    };
    const ka = K.ans;
    const a = p.keep.id && isObj(ka) && ka.id === p.keep.id ? spotAnswer(ka, p.keep.sn) : null;
    if (a) p.keep.ans = { id: p.keep.id, ...a };
  }
  // the tap-and-Check line: a save with the counts keeps them; one without counts the boards already played
  const H = raw.how,
    cap = (x: unknown): number => (Number.isInteger(x) && (x as number) >= 0 ? Math.min(x as number, HOW_BOARDS) : 0);
  if (isPlain(H)) for (const k of Object.keys(p.how) as (keyof HowCounts)[]) p.how[k] = cap(H[k]);
  else if (!current) {
    p.how.spot = cap(LESSON_IDS.reduce((a, id) => a + (p.lessons[id]?.spot?.n ?? 0), 0));
    p.how.keep = cap(p.keep.n);
  }
  p.streak = sanitizeStreak(raw.streak);
  // only a real true counts; saves from before the flag go by their history
  p.welcomed =
    raw.welcomed === true ||
    LESSON_IDS.some((id) => {
      const L = p.lessons[id];
      return !!L && (L.seen || L.attempts.length > 0);
    }) ||
    p.days.length > 0;
  return p;
}

/**
 * Any old save (parsed JSON, or anything at all) as the live app would load it, in its stored shape. `current`: a copy
 * this app's version wrote (gsnext.save's progress, or the old app's key after the switch), where every section is
 * always written, so a missing one is damage, never an older save to migrate.
 */
export function sanitizeLegacy(raw: unknown, current = false): LegacyStored {
  try {
    return sanitizeInner(raw, current);
  } catch {
    return freshLegacy();
  }
}

/**
 * The same, but a save the live app would have thrown away as fresh progress throws instead. For restoring a backup
 * code (review 4, A9): a damaged code must fail loudly, never replace progress with nothing.
 */
export const sanitizeLegacyOrThrow = (raw: unknown): LegacyStored => sanitizeInner(raw, false);

/** JSON.parse that gives null on bad JSON (the live app's decodeProgress). */
export function decodeJSON(text: string | null): unknown {
  if (text === null) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- derived: streak, week, Today's three

export interface StreakSource {
  streak?: { days: readonly string[] } | undefined;
}
const firstDay = (days: readonly string[]): string => days.reduce((a, b) => (a < b ? a : b), days[0] ?? '');

/** The kind streak on a given day: practice days back from today (or yesterday), through rest days. */
export function kindStreakOf(p: StreakSource, now = new Date()): number {
  const days = p.streak?.days ?? [],
    has = new Set(days),
    first = firstDay(days);
  if (!first) return 0;
  let d = has.has(localDay(now)) ? now : dayShift(now, -1),
    count = 0,
    off = 0;
  while (localDay(d) >= first) {
    if (has.has(localDay(d))) {
      count++;
      off = 0;
    } else if (++off > REST_DAYS) break;
    d = dayShift(d, -1);
  }
  return count;
}

export type WeekDayState = 'on' | 'rest' | 'off' | 'today' | 'later';
export interface WeekDay {
  key: string;
  st: WeekDayState;
  done: boolean;
}
/** This week, Monday to Sunday: practiced, a rest day inside a streak, a day off, today, or still to come. */
export function weekOf(p: StreakSource, now = new Date()): WeekDay[] {
  const days = p.streak?.days ?? [],
    has = new Set(days),
    first = firstDay(days),
    today = localDay(now),
    monday = dayShift(now, -((now.getDay() + 6) % 7));
  const rest = (d: Date): boolean => {
    let a = 0,
      b = 0;
    for (;;) {
      const x = localDay(dayShift(d, -(a + 1)));
      if (has.has(x)) break;
      if (x < first || a >= REST_DAYS) return false;
      a++;
    }
    for (;;) {
      const x = localDay(dayShift(d, b + 1));
      if (x >= today || has.has(x)) break;
      if (b >= REST_DAYS) return false;
      b++;
    }
    return a + b + 1 <= REST_DAYS;
  };
  return Array.from({ length: 7 }, (_, k) => {
    const d = dayShift(monday, k),
      key = localDay(d),
      done = has.has(key);
    const st: WeekDayState =
      key === today ? 'today' : key > today ? 'later' : done ? 'on' : first && key > first && rest(d) ? 'rest' : 'off';
    return { key, st, done };
  });
}
