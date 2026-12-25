import { catalog } from './catalog';
import { ORDER, S } from './curriculum';
import type { Technique } from './curriculum';
import { IDS } from './lessons';
import { maxHint } from './hints';
import { HOW_BOARDS, newTask, questionAnswer, submitQuestion } from './practice';
import type { LessonProgress } from './practice';
import { position } from './position';
import type { Question, QuestionState } from './question';
import { bit, encodeNotes } from './solver';
import { SPOT_SKILLS, spotBoard, spotSources } from './spot-stream';
import type { SpotLevel } from './types';
import { mixOpen, mixOver, planMix, type MixRound } from './mix-round';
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
  /** the mix's round of six: the one being played, or the last one */
  round?: MixRound;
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
export function spotQuestion(board: SpotBoard): Question {
  const { t, b, only } = board;
  const m = only && t !== S.HIDDEN_SINGLE ? board.m.map((v) => v & bit(only)) : board.m;
  return { ...newTask('spot', position(t, { b: b.join(''), d: encodeNotes(b, m) }, 'drill'), 'spot'), only };
}

/** A skill has had its turn in the mix; the last of them starts a new round. */
function hadTurn(state: SpotSettings, t: Technique, skills: readonly Technique[]) {
  const had = [...(state.had ?? []).filter((k) => k !== t && skills.includes(k)), t];
  state.had = skills.every((k) => had.includes(k)) ? [] : had;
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
const boardAt = (t: Technique, spot: SpotProgress, lv: SpotLevel = spot.level) =>
  spotBoard(catalog, t, lv, spot.n, spot.prev, sourcesFor(t)[lv]);
/** On to the skill's next board. */
function passBoard(t: Technique, spot: SpotProgress, lv?: SpotLevel) {
  spot.prev = boardAt(t, spot, lv).src;
  spot.n++;
  delete spot.ans;
}
/** Is this answer still about the board it was given on? */
function keptAnswer(t: Technique, spot: SpotProgress, a: SpotAnswer) {
  const B = boardAt(t, spot, a.lv);
  if (!a.find && (B.wasNone || a.yes === 0 || a.st === 'wrong')) return false;
  return a.h ? a.h === spotHash(B) : !SPOT_REMADE.has(t);
}
/** The skill's board as it stands, with the answer it had. */
function openBoard(
  t: Technique,
  state: SpotSettings,
  mixed: boolean,
  now: number,
  spot: SpotProgress,
  a?: SpotAnswer,
): SpotRun {
  const by = mixed ? 'keep' : 'spot';
  const board = boardAt(t, spot, a?.lv);
  const task = { ...spotQuestion(board), ...(a ? { sel: new Set(a.sel) } : {}) };
  const run: SpotRun = {
    t,
    board,
    task,
    lv: board.level,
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
function deal(t: Technique, state: SpotSettings, now: number): OpenSpot {
  const spot = progressFor(state, t),
    seen = spot.seen;
  // the mix has shown this one
  if (seen && seen.n === spot.n && seen.by !== 'spot') passBoard(t, spot, seen.lv);
  const a = spot.ans?.n === spot.n ? spot.ans : undefined;
  if (!a && spotDone(t, spot)) return { t, mixed: false, enough: true };
  if (a && !keptAnswer(t, spot, a)) {
    passBoard(t, spot, a.lv);
    return deal(t, state, now);
  }
  return openBoard(t, state, false, now, spot, a);
}
export function startSpot(t: Technique, settings: SpotSettings, now: number) {
  const state = structuredClone(settings);
  return { state, run: deal(t, state, now) };
}

/** The mix's round moves on from its question: the skill has had its turn. */
function mixOn(state: SpotSettings, round: MixRound, t: Technique, skills: readonly Technique[]) {
  hadTurn(state, t, skills);
  state.round = { day: round.day, plan: round.plan, got: round.got, at: round.at + 1 };
  state.keep.n++;
  delete state.keep.ans;
}
/** The mix's own answer to the skill's board as it stands. `same`: that board is still the mix's. */
function mixKept(state: SpotSettings, t: Technique) {
  const K = state.keep,
    id = IDS[t] ?? '',
    spot = progressFor(state, t),
    seen = spot.seen;
  const same = K.id === id && K.sn === spot.n && !(seen?.n === spot.n && seen.by !== 'keep');
  const ans = same && K.ans?.id === id && K.ans.n === spot.n ? K.ans : undefined;
  return { same, ans, a: ans && keptAnswer(t, spot, ans) ? ans : undefined };
}
/** The board for the round's question: the one it had, or the skill's next. No board: the round is over. */
function dealMix(state: SpotSettings, now: number, skills: readonly Technique[]): SpotRun | null {
  const K = state.keep,
    round = state.round;
  if (!round || mixOver(round)) {
    K.id = '';
    K.sn = -1;
    delete K.ans;
    return null;
  }
  const t = round.plan[round.at] as Technique,
    id = IDS[t] ?? '',
    spot = progressFor(state, t),
    seen = spot.seen;
  const { same, ans, a } = mixKept(state, t);
  // answered and counted, but its board is gone (Spot or an older copy of the app moved on): the next question
  if (round.got[round.at] !== undefined && (!a || a.st === 'open')) {
    mixOn(state, round, t, skills);
    return dealMix(state, now, skills);
  }
  // an older copy of the app counted this answer, and doesn't know the round
  if (a && a.st !== 'open' && round.got[round.at] === undefined)
    state.round = { ...round, got: [...round.got, a.counted && !round.late] };
  if (!same || (ans && !a)) {
    // a board of its own: not one Spot has shown, or one tried in a round that was left
    const tried = spot.spent === spot.n || spot.logged === spot.n || seen?.n === spot.n;
    if (tried) passBoard(t, spot, seen?.n === spot.n ? seen.lv : ans?.lv);
    delete K.ans;
  }
  K.id = id;
  K.sn = spot.n;
  return openBoard(t, state, true, now, spot, a);
}
/**
 * Opens the mix: today's round where it was, or a new one. `run` is null at the round's ending, and where there's
 * nothing to mix (then there's no round either). `again`: Six more.
 */
export function startKeep(
  settings: SpotSettings,
  skills: readonly Technique[],
  due: ReadonlySet<Technique>,
  now: number,
  day: string,
  again = false,
) {
  const state = structuredClone(settings);
  if (again || !mixOpen(state.round, day)) {
    const last = state.round;
    delete state.round;
    if (!keepOpen(skills)) return { state, run: null };
    // the mix had no rounds yet (an older version of the app): the question it left half answered comes first
    const left = last ? undefined : skills.find((t) => IDS[t] === state.keep.id && mixKept(state, t).a?.st === 'open');
    state.round = { day, plan: planMix(skills, due, state.keep.n, last, state.had, left), at: 0, got: [] };
    if (left !== undefined) {
      if (state.keep.ans?.hint || state.keep.ans?.tries) mixLate(state);
    } else {
      // a board left from the round before isn't this one's
      state.keep.id = '';
      delete state.keep.ans;
    }
  }
  return { state, run: dealMix(state, now, skills) };
}
/** The question is done with: its skill's next board is a new one. */
function leaveBoard(run: SpotRun, settings: SpotSettings) {
  const state = structuredClone(settings),
    s = progressFor(state, run.t),
    by = run.mixed ? 'keep' : 'spot';
  s.prev = run.board.src;
  s.n++;
  if (run.how) state.how[by] = Math.min(HOW_BOARDS, state.how[by] + 1);
  return state;
}
export function nextSpot(run: SpotRun, settings: SpotSettings, now: number) {
  const state = leaveBoard(run, settings);
  delete progressFor(state, run.t).ans;
  return { state, run: deal(run.t, state, now) };
}
/** The round's next question; no run at its ending. */
export function nextMix(run: SpotRun, settings: SpotSettings, now: number, skills: readonly Technique[]) {
  const state = leaveBoard(run, settings);
  if (state.round) mixOn(state, state.round, run.t, skills);
  return { state, run: dealMix(state, now, skills) };
}
/** The round's question has been missed, or had a hint. */
const mixLate = (state: SpotSettings) => {
  if (state.round) state.round = { ...state.round, late: true };
};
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
  if (run.mixed) mixLate(state);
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
    if (K) mixLate(state);
    s.spent = s.n;
  } else if (q.state === 'right') {
    q.counted = first;
    if (first) {
      s.streak++;
      if (K) K.streak++;
      s.got = (s.got ?? 0) + 1;
      // the mix can ask one whose Spot has ended: there's no speed to move up to
      if (s.streak >= SPOT_UP && s.level < 3 && !spotDone(run.t, s)) {
        s.level = s.level === 1 ? 2 : 3;
        s.best = Math.max(s.best, s.level);
        s.streak = 0;
        next.up = s.level;
      }
    }
    s.spent = s.n;
  }
  const round = K ? state.round : undefined;
  if (round && q.state !== 'open' && round.got[round.at] === undefined)
    state.round = { ...round, got: [...round.got, !!q.counted && !round.late] };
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
