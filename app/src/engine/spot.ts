import { catalog } from './catalog';
import { ORDER, S } from './curriculum';
import type { Technique } from './curriculum';
import { IDS, tIndex } from './lessons';
import { maxHint } from './hints';
import { HOW_BOARDS, newTask, questionAnswer, submitQuestion } from './practice';
import type { LessonProgress } from './practice';
import { position } from './position';
import type { Question, QuestionState } from './question';
import { bit, encodeNotes } from './solver';
import { SPOT_SKILLS, spotBoard, spotSources } from './spot-stream';
import type { SpotLevel } from './types';
import { hash } from './words';

export type SpotBoard = ReturnType<typeof spotBoard>;
export interface SpotAnswer {
  n: number;
  lv: SpotLevel;
  find?: boolean;
  h?: string;
  sel: number[];
  st: QuestionState;
  yes?: number;
  correction: boolean;
  hint: number;
  tries: number;
  counted: boolean;
  broke: boolean;
  up: number;
}
export interface SpotProgress {
  level: SpotLevel;
  best: number;
  streak: number;
  n: number;
  prev: string;
  spent: number;
  got?: number;
  logged?: number;
  /** each speed's best time: `fast` is speed 1's, and every best kept before each speed had its own */
  fast?: number;
  fast2?: number;
  fast3?: number;
  seen?: { n: number; by: 'keep' | 'spot'; lv: SpotLevel; hint?: number };
  ans?: SpotAnswer;
}
export interface KeepProgress {
  n: number;
  id: string;
  sn: number;
  streak: number;
  ans?: SpotAnswer & { id: string };
}
export interface SpotSettings {
  skills: Partial<Record<Technique, SpotProgress>>;
  how: { keep: number; spot: number };
  keep: KeepProgress;
  /** the mix's skills that have had their turn in this round of it */
  had?: Technique[];
  /** the last one answered: it's never the next, a new round or not */
  last?: Technique;
}
export interface SpotRun {
  t: Technique;
  board: SpotBoard;
  task: Question;
  lv: SpotLevel;
  mixed: boolean;
  how: boolean;
  up: number;
  broke: boolean;
  t0?: number;
  stop?: number;
  best?: boolean;
}
export type OpenSpot = SpotRun | { t: Technique; mixed: false; enough: true };
export const SPOT_UP = 3;
export const SPOT_ENOUGH: Partial<Record<Technique, number>> = { [S.NAKED_SINGLE]: 2 };
const SPOT_REMADE = new Set<Technique>([
  S.NAKED_SUBSET,
  S.HIDDEN_SUBSET,
  S.POINTING,
  S.BOXLINE,
  S.XYWING,
  S.COLORING,
  S.WWING,
  S.ER,
]);
const BEST = { 1: 'fast', 2: 'fast2', 3: 'fast3' } as const;
/** The best time at one speed, in seconds. */
export const spotBest = (s: SpotProgress | undefined, lv: SpotLevel): number | undefined => s?.[BEST[lv]];
export const hasSpot = (t: Technique) => SPOT_SKILLS.includes(t);
export const freshSpot = (): SpotProgress => ({ level: 1, best: 1, streak: 0, n: 0, prev: '', spent: -1 });
export const freshKeep = (): KeepProgress => ({ n: 0, id: '', sn: -1, streak: 0 });
export const spotHash = (b: Pick<SpotBoard, 'b' | 'm'>) => hash(b.b.join('') + '|' + b.m.join(',')).toString(36);
export function spotDone(t: Technique, s?: SpotProgress) {
  const enough = SPOT_ENOUGH[t];
  return !!enough && (s?.got ?? 0) >= enough;
}
/**
 * Keep sharp's and Today's Spot practice skills: learned (mastered), with Spot practice not ended. A skill only
 * finished (watched, a round, a Use it) isn't in review yet (fix T7; the live app took finished skills).
 */
export const keepSkills = (lessons: Partial<Record<Technique, LessonProgress>>, spots: SpotSettings['skills']) =>
  ORDER.filter((t) => hasSpot(t) && !!lessons[t]?.mastered && !spotDone(t, spots[t]));
export const keepOpen = (skills: readonly Technique[]) => skills.length >= 2;
/** `had`: the skills that have had their turn. Every skill gets one before any comes again. */
export function keepDeal(
  skills: readonly Technique[],
  due: ReadonlySet<Technique>,
  n: number,
  prev: Technique | -1,
  had: readonly Technique[] = [],
): Technique | -1 {
  if (!skills.length) return -1;
  const others = skills.length > 1 ? skills.filter((t) => t !== prev) : skills;
  const left = others.filter((t) => !had.includes(t));
  const ks = left.length ? left : others;
  // of those, a due skill first, in the order Today's preview names them (fix T7: "Due: X-Wing" opens X-Wing)
  const first = ks.find((t) => due.has(t));
  if (first !== undefined) return first;
  const w = ks.map((t) => (due.has(t) ? 3 : 1));
  let r = hash(`keep${n}`) % w.reduce<number>((a, b) => a + b, 0);
  for (const [k, weight] of w.entries()) {
    if (r < weight) return ks[k] ?? -1;
    r -= weight;
  }
  return -1;
}
export function spotQuestion(board: SpotBoard): Question {
  const { t, b, only } = board;
  const m = only && t !== S.HIDDEN_SINGLE ? board.m.map((v) => v & bit(only)) : board.m;
  return { ...newTask('spot', position(t, { b: b.join(''), d: encodeNotes(b, m) }, 'drill'), 'spot'), only };
}

/** A skill has had its turn in the mix; the last of them starts a new round. */
function hadTurn(state: SpotSettings, t: Technique, skills: readonly Technique[]) {
  const had = [...(state.had ?? []).filter((k) => k !== t && skills.includes(k)), t];
  state.had = skills.every((k) => had.includes(k)) ? [] : had;
  state.last = t;
}
function progressFor(state: SpotSettings, t: Technique) {
  return (state.skills[t] ??= freshSpot());
}
/** Each skill's source boards, made the first time it's dealt. Every later deal shares them, so nothing may change them. */
const prepared = new Map<Technique, ReturnType<typeof spotSources>>();
function sourcesFor(t: Technique) {
  let sources = prepared.get(t);
  if (!sources) prepared.set(t, (sources = spotSources(catalog, t)));
  return sources;
}
function deal(
  t: Technique,
  state: SpotSettings,
  mixed: boolean,
  now: number,
  skills: readonly Technique[] = [],
  due: ReadonlySet<Technique> = new Set(),
): OpenSpot {
  const spot = progressFor(state, t),
    by = mixed ? 'keep' : 'spot',
    seen = spot.seen,
    K = state.keep;
  const sources = sourcesFor(t);
  const board = (lv: SpotLevel) => spotBoard(catalog, t, lv, spot.n, spot.prev, sources[lv]);
  if (seen && seen.n === spot.n && seen.by !== by) {
    spot.prev = board(seen.lv).src;
    spot.n++;
    delete spot.ans;
  }
  if (mixed) K.sn = spot.n;
  const a = mixed
    ? K.ans && K.ans.id === IDS[t] && K.ans.n === spot.n
      ? K.ans
      : undefined
    : spot.ans?.n === spot.n
      ? spot.ans
      : undefined;
  if (!mixed && !a && spotDone(t, spot)) return { t, mixed, enough: true };
  const lv = a?.lv ?? spot.level,
    B = board(lv);
  if (
    a &&
    ((!a.find && (B.wasNone || a.yes === 0 || a.st === 'wrong')) || (a.h ? a.h !== spotHash(B) : SPOT_REMADE.has(t)))
  ) {
    spot.prev = B.src;
    spot.n++;
    if (!mixed) {
      delete spot.ans;
      return deal(t, state, mixed, now);
    }
    K.n++;
    delete K.ans;
    hadTurn(state, t, skills);
    const next = keepDeal(skills, due, K.n, t, state.had);
    const picked = next === -1 ? t : next;
    K.id = IDS[picked] ?? '';
    K.sn = progressFor(state, picked).n;
    return deal(picked, state, true, now, skills, due);
  }
  const active = B;
  const task = { ...spotQuestion(active), ...(a ? { sel: new Set(a.sel) } : {}) };
  const run: SpotRun = {
    t,
    board: active,
    task,
    lv: active.level,
    up: 0,
    broke: false,
    mixed,
    how: state.how[by] < HOW_BOARDS,
  };
  if (spot.seen?.n === spot.n && spot.seen.by === by && spot.seen.lv === run.lv) task.hint = spot.seen.hint ?? 0;
  else spot.seen = { n: spot.n, by, lv: run.lv };
  if (a) {
    if (a.st === 'shown') run.task = questionAnswer(task);
    else if (a.st !== 'open' || a.correction) run.task = submitQuestion(task).question;
    Object.assign(run.task, { hint: a.hint, tries: a.tries, counted: a.counted });
    run.up = a.up;
    run.broke = a.broke;
  }
  if (!mixed && run.task.state === 'open') run.t0 = now;
  return run;
}
export function startSpot(t: Technique, settings: SpotSettings, now: number) {
  const state = structuredClone(settings);
  return { state, run: deal(t, state, false, now) };
}
export function startKeep(
  settings: SpotSettings,
  skills: readonly Technique[],
  due: ReadonlySet<Technique>,
  now: number,
) {
  const state = structuredClone(settings),
    K = state.keep,
    t = tIndex(K.id) as Technique;
  let stays = t >= 0 && skills.includes(t);
  if (stays && K.sn !== progressFor(state, t).n) {
    // its own Spot moved it on to another board. Answered here before that, it has had its turn; else the turn is still
    // its own, on the new board
    if (K.ans && K.ans.id === K.id && K.ans.st !== 'open') {
      K.n++;
      hadTurn(state, t, skills);
      stays = false;
    }
    K.sn = progressFor(state, t).n;
    delete K.ans;
  }
  const had = state.had ?? [];
  // a board dealt before stays, unless a skill still to have its turn is due and it isn't one (nothing answered on it
  // yet). The one just answered doesn't come straight back
  const stale = !due.has(t) && !K.ans && skills.some((k) => due.has(k) && !had.includes(k) && k !== state.last);
  if (stale || !stays) {
    const next = keepDeal(skills, due, K.n, state.last ?? t, had);
    if (next === -1) return { state, run: null };
    K.id = IDS[next] ?? '';
    K.sn = progressFor(state, next).n;
    delete K.ans;
  }
  const next = tIndex(K.id) as Technique;
  return { state, run: deal(next, state, true, now, skills, due) };
}
export function nextSpot(
  run: SpotRun,
  settings: SpotSettings,
  now: number,
  skills: readonly Technique[] = [],
  due: ReadonlySet<Technique> = new Set(),
) {
  const state = structuredClone(settings),
    s = progressFor(state, run.t),
    by = run.mixed ? 'keep' : 'spot';
  s.prev = run.board.src;
  s.n++;
  if (run.how) state.how[by] = Math.min(HOW_BOARDS, state.how[by] + 1);
  if (run.mixed) {
    const K = state.keep;
    K.n++;
    delete K.ans;
    hadTurn(state, run.t, skills);
    const t = keepDeal(skills, due, K.n, run.t, state.had);
    K.id = IDS[t < 0 ? run.t : t] ?? '';
    K.sn = progressFor(state, tIndex(K.id) as Technique).n;
    return { state, run: deal(tIndex(K.id) as Technique, state, true, now, skills, due) };
  }
  delete s.ans;
  return { state, run: deal(run.t, state, false, now) };
}
export const spotSecs = (run: SpotRun, now: number) => run.stop ?? (run.t0 ? (now - run.t0) / 1000 : 0);
/**
 * A finished time in whole seconds, the one conversion for what the clock shows when it stops and what's kept as a
 * best (A16: the ring stopped at 3 while the best said 4). Whole seconds gone by, at least 1.
 */
export const wholeSecs = (secs: number) => Math.max(1, Math.floor(secs));
export function saveSpot(run: SpotRun, settings: SpotSettings): SpotSettings {
  const state = structuredClone(settings),
    s = progressFor(state, run.t),
    q = run.task;
  const a: SpotAnswer = {
    n: s.n,
    lv: run.lv,
    find: true,
    h: spotHash(run.board),
    sel: [...q.sel],
    st: q.state,
    correction: q.state === 'open' && q.fb?.ok === false,
    hint: q.hint,
    tries: q.tries,
    counted: !!q.counted,
    broke: run.broke,
    up: run.up,
  };
  if (run.mixed) state.keep.ans = { id: IDS[run.t] ?? '', ...a };
  else s.ans = a;
  return state;
}
export function hintSpot(run: SpotRun, settings: SpotSettings) {
  if (run.task.state !== 'open' || run.task.hint >= maxHint(run.task)) return { run, state: settings };
  const state = structuredClone(settings),
    s = progressFor(state, run.t);
  const task = { ...run.task, hint: run.task.hint + 1, fb: null, issue: '' };
  const next = { ...run, task };
  s.spent = s.n;
  if (s.seen) s.seen.hint = task.hint;
  return { run: next, state: saveSpot(next, state) };
}

export function skipSpot(run: SpotRun, settings: SpotSettings, now: number) {
  if (run.mixed || run.task.state !== 'open') return { run, state: settings };
  const state = structuredClone(settings),
    s = progressFor(state, run.t);
  const attempt = s.logged === s.n ? undefined : false;
  s.logged = s.n;
  s.spent = s.n;
  s.streak = 0;
  return { ...nextSpot(run, state, now), attempt };
}

export function stayAtSpotLevel(run: SpotRun, settings: SpotSettings) {
  if (!run.up || run.mixed) return { run, state: settings };
  const state = structuredClone(settings),
    s = progressFor(state, run.t);
  s.level = run.up === 3 ? 2 : 1;
  if (s.ans) s.ans.up = 0;
  return { run: { ...run, up: 0 }, state };
}

export function checkSpot(run: SpotRun, question: Question, settings: SpotSettings, now: number, showAnswer = false) {
  const result = showAnswer ? { question: questionAnswer(question), practiced: false } : submitQuestion(question);
  const next = { ...run, task: result.question };
  if (result.practiced === undefined) return { run: next, state: settings };
  const state = structuredClone(settings),
    s = progressFor(state, run.t),
    K = run.mixed ? state.keep : null;
  const q = next.task,
    ok = result.practiced;
  const first = ok && q.state === 'right' && !q.hint && !q.tries && s.spent !== s.n;
  const attempt = s.logged !== s.n ? first : undefined;
  if (attempt !== undefined) s.logged = s.n;
  if (!ok) {
    if (K ? K.streak : s.streak) next.broke = true;
    s.streak = 0;
    if (K) K.streak = 0;
    s.spent = s.n;
  } else if (q.state === 'right') {
    q.counted = first;
    if (first) {
      s.streak++;
      if (K) K.streak++;
      s.got = (s.got ?? 0) + 1;
      if (s.streak >= SPOT_UP && s.level < 3) {
        s.level = s.level === 1 ? 2 : 3;
        s.best = Math.max(s.best, s.level);
        s.streak = 0;
        next.up = s.level;
      }
    }
    s.spent = s.n;
  }
  if (q.state !== 'open' && next.t0 && next.stop === undefined) {
    next.stop = spotSecs(next, now);
    if (q.counted && !next.mixed) {
      const secs = wholeSecs(next.stop),
        was = spotBest(s, run.lv);
      // a first time at a speed is its best, but there's no old one it beat
      if (!was || secs < was) s[BEST[run.lv]] = secs;
      if (was && secs < was) next.best = true;
    }
  }
  return { run: next, state: saveSpot(next, state), attempt, practiced: ok };
}
