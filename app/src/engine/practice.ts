import { GROUPS, MAIN, RANK_ORDER, S, SIDE_BRANCH, isSide, logicOrder, rank } from './curriculum';
import { explainSet } from './explanations';
import { digits } from './solver';
import { cap, hash, seededShuffle } from './words';
import { pool } from './catalog';
import { findName, spotTaps } from './prompts';
import { IDS, skillName, tIndex } from './lessons';
import { position } from './position';
import { checkTask, orderSection, revealTask } from './check';
import { maxHint } from './hints';
/* eslint-disable @typescript-eslint/no-non-null-assertion, @typescript-eslint/restrict-plus-operands -- Catalog and practice plan invariants. */
import type { Technique } from './curriculum';
import type { Position, Question, QuestionAction, QuestionKind, QuestionMode, QuestionState } from './question';
import type { PoolKind, Puzzle } from './types';

export type LessonStep = { type: 'intro' } | { type: 'task'; example: number; kind: QuestionAction };
export type DrillKind = QuestionKind | 'spot+' | 'spot-';
export type DrillStep = [Technique, DrillKind];
export interface DrillSource {
  t: Technique;
  kind: DrillKind;
  pk: PoolKind;
  idx: number;
}
export interface DrillQuestion extends Question {
  t: Technique;
  src: DrillSource;
  qi: number;
}
export interface PracticeRound {
  t: Technique;
  mode: 'drill';
  plan: DrillStep[];
  i: number;
  retries: number;
  seed: number;
  used: Set<string>;
  hist: DrillQuestion[];
  task: DrillQuestion | null;
  view: number | null;
  clean?: boolean;
  wasMastered?: boolean;
  /** a checkpoint's "What's next?" boards: only answers up to this section of the list (0 singles, 1 intermediate) */
  cap?: number;
}
export interface LessonProgress {
  learned?: boolean;
  drilled?: boolean;
  passed?: boolean;
  mastered?: boolean;
  cheer?: boolean;
  warm?: boolean;
  applied?: boolean;
  applyDone?: string[];
  recent?: string[];
  attempts?: unknown[];
  step?: number;
  applyIdx?: number;
}

export const lessonKinds = (t: Technique): QuestionAction[] =>
  t === S.CORNER
    ? ['find', 'place']
    : t === S.CENTER
      ? ['notes', 'place']
      : t === S.SCAN || t === S.STRONG
        ? ['find']
        : t === S.NOTES
          ? ['notes']
          : t === S.NAKED_SINGLE || t === S.HIDDEN_SINGLE
            ? ['find', 'place']
            : t === S.ELIM
              ? ['cut']
              : t === S.TOGETHER
                ? ['order', 'act']
                : ['find', 'cut'];
// Step 0 is the walkthrough; the rest is the Practice warm-up: two guided examples, three for naked and hidden
// groups (a pair, a triple and a quad).
export function lessonSteps(t: Technique): LessonStep[] {
  const s: LessonStep[] = [{ type: 'intro' }];
  for (let e = 0; e < (t === S.NAKED_SUBSET || t === S.HIDDEN_SUBSET ? 3 : 2); e++)
    for (const k of lessonKinds(t)) s.push({ type: 'task', example: e, kind: k });
  return s;
}
export function newTask(
  kind: QuestionAction,
  source: Position,
  mode: QuestionMode,
  extra: Partial<Question> = {},
): Question {
  const x = structuredClone(source);
  const task: Question = {
    kind: kind === 'act' ? (x.move?.put ? 'place' : 'cut') : kind,
    x,
    mode,
    sel: new Set(),
    cell: -1,
    digit: 0,
    notes: new Set(),
    cuts: new Set(),
    choice: null,
    yes: null,
    pick: null,
    state: 'open',
    fb: null,
    hint: 0,
    tries: 0,
    example: 0,
    ...extra,
  };
  // a guided place step has its square picked; Corner notes asks for the square, Center notes always has it
  if (task.kind === 'place' && ((mode === 'learn' && x.t !== S.TOGETHER && x.t !== S.CORNER) || x.t === S.CENTER))
    task.cell = x.move!.put![0];
  if (task.kind === 'notes') task.cell = x.cell;
  if (kind === 'explain') task.opts = explainSet(x);
  // Strong links' Find question in Practice names only the digit: any area where it has two notes is a right answer
  if (kind === 'find' && x.t === S.STRONG && mode !== 'learn') x.anyLink = true;
  if (task.kind === 'spot' && x.t === S.NOTES) {
    if (x.kind === 'none') x.shownNotes = x.notes!;
    else {
      const extra = digits.filter((d) => !x.notes!.includes(d));
      const r = hash(x.id) % 2;
      x.shownNotes =
        r && x.notes!.length > 2
          ? x.notes!.filter((_, k) => k !== hash(x.id + 'd') % x.notes!.length)
          : [...x.notes!, extra[hash(x.id + 'e') % extra.length]!].sort();
      x.wrongNote = x.shownNotes.find((d) => !x.notes!.includes(d)) ?? x.notes!.find((d) => !x.shownNotes!.includes(d));
    }
  }
  if (kind === 'notesMulti') {
    const cells = x.cells!;
    return {
      ...task,
      cells,
      notesBy: Object.fromEntries(cells.map((i) => [i, new Set<number>()])),
      cell: cells[0]!,
    };
  }
  return task;
}
// Pools of positions, by technique and purpose. Every board appears in exactly one pool.
// (only the skills with a yes-or-no question have "no move" boards: the rest have an empty pool)
// avoid: boards already in this round, never shown twice. used also holds the boards of recent rounds: once those
// run out, the one seen longest ago comes back first.
export function pickPosition(
  t: Technique,
  k: PoolKind,
  used: ReadonlySet<string>,
  seed: number,
  avoid: ReadonlySet<string> = new Set(),
  keep?: (p: Puzzle) => boolean,
  repeats?: (p: Puzzle) => number,
) {
  const P = pool(t, k);
  // the last drill board is the worked example on the lesson's intro, so drills skip it; keep narrows the boards
  const order = seededShuffle(
    P.map((_, i) => i).filter((i) => (k !== 'drill' || i < P.length - 1) && (!keep || keep(P[i]!))),
    seed,
  );
  const free = order.filter((i) => !avoid.has(boardKey(t, k, i)));
  const age = [...used];
  const seenAt = (i: number) => age.indexOf(boardKey(t, k, i));
  // repeats: boards from the round just played go last, then the ones whose number this round has asked least
  const justSeen = (i: number) => Number(used.has(boardKey(t, k, i)) && seenAt(i) >= age.length - ROUND_LENGTH);
  const idx = repeats
    ? (free.sort((a, b) => justSeen(a) - justSeen(b) || repeats(P[a]!) - repeats(P[b]!) || seenAt(a) - seenAt(b))[0] ??
      order[0])
    : (free.find((i) => !used.has(boardKey(t, k, i))) ?? free.sort((a, b) => seenAt(a) - seenAt(b))[0] ?? order[0]);
  const seen = boardKey(t, k, idx!);
  return { p: P[idx!]!, idx: idx!, used: new Set([...used].filter((id) => id !== seen).concat(seen)) };
}
// The boards a round has shown so far (answered ones, similar questions included).
export const roundBoards = (s: PracticeRound) =>
  new Set(s.hist.map((task) => boardKey(task.src.t, task.src.pk, task.src.idx)));

/* ============================================================
   Sessions: warm-up and Practice rounds
   ============================================================ */
// A round's six questions. 'spot+' is a Find question (always on a board with the pattern); the slot a "none"
// question took ("Is there one?" with nothing there) is a why question now. The plain yes-or-no questions ('spot')
// are a yes ('spot+') or a no ('spot-') at random, so neither the order nor the answers can be learned by heart.
// A Find question asks what a 'find' one does, so a round has at most two of them (maxFinds; Scanning, whose why
// question is always the same idea, has three): the rest are why questions, and erasing notes where the skill has it.
export const MAX_FINDS = 2;
export const maxFinds = (t: Technique) => (t === S.SCAN ? 4 : MAX_FINDS);
export const findLike = (t: Technique, k: DrillKind) => k === 'find' || (spotTaps(t) && k.startsWith('spot'));
export const findSwap = (t: Technique): DrillKind => (lessonKinds(t).includes('cut') ? 'cut' : 'explain');
// Scanning: four Find questions and two why; its two 'find' ones are on a box (audit E12: a third why question was
// the same idea again, and the other Finds are mostly rows and columns). Strong links: "Find a strong link on 7" (any area), "Is this a
// strong link?" (yes or no) and why, two of each. Putting it together: "What's next?" on four boards, two yes or no.
export const drillPlanBase = (t: Technique): DrillKind[] =>
  t === S.CORNER
    ? ['find', 'place', 'explain', 'find', 'place', 'explain']
    : t === S.CENTER
      ? ['notes', 'place', 'explain', 'notes', 'place', 'explain']
      : t === S.SCAN
        ? ['find', 'explain', 'spot+', 'explain', 'spot+', 'find']
        : t === S.STRONG
          ? ['find', 'spot', 'explain', 'find', 'spot', 'explain']
          : t === S.NOTES
            ? ['notes', 'explain', 'spot', 'notes', 'spot', 'explain']
            : t === S.NAKED_SINGLE || t === S.HIDDEN_SINGLE
              ? ['place', 'explain', 'spot+', 'place', 'explain', 'explain']
              : t === S.ELIM
                ? ['cut', 'explain', 'spot', 'cut', 'spot', 'explain']
                : t === S.TOGETHER
                  ? ['order', 'spot', 'order', 'spot', 'order', 'order']
                  : ['find', 'cut', 'explain', 'spot+', 'cut', 'explain'];
// A saved round from before MAX_FINDS: Find questions past the cap that are still to come take findSwap instead.
export function capFinds(plan: DrillStep[], from: number): DrillStep[] {
  let n = 0;
  return plan.map(([t, k], j) => (findLike(t, k) && ++n > maxFinds(t) && j > from ? [t, findSwap(t)] : [t, k]));
}
export const drillPlan = (t: Technique, seed: number): DrillKind[] => {
  const yes = hash('yes' + seed + ':' + t) % 3;
  let s = 0;
  return seededShuffle(
    drillPlanBase(t).map((k) => (k === 'spot' ? (s++ < yes ? 'spot+' : 'spot-') : k)),
    hash(seed + ':plan' + t),
  );
};
export const HOW_BOARDS = 3;
export const RECENT_BOARD_LIMIT = 10;
const ROUND_LENGTH = 6;
export const APPLY_DONE_LIMIT = 30;
export const boardKey = (t: Technique, k: PoolKind, i: number) => IDS[t] + ':' + k + ':' + i;
export const boardHash = (p: Puzzle) => hash(p.b).toString(36);
export const applyKey = boardHash;
export const hasApply = (t: Technique) => pool(t, 'apply').length > 0;
export const applyNeed = (t: Technique) => (pool(t, 'apply').length >= 5 ? 3 : 1);
export function applySolved(t: Technique, lesson: LessonProgress) {
  const done = new Set(lesson.applyDone);
  const n = pool(t, 'apply').filter((p) => done.has(applyKey(p))).length;
  return applyNeed(t) === 1 && lesson.applied ? Math.max(n, 1) : n;
}
export const applyMet = (t: Technique, l: LessonProgress) => !hasApply(t) || applySolved(t, l) >= applyNeed(t);
export const applyIsSolved = (l: LessonProgress, p: Puzzle) => (l.applyDone ?? []).includes(applyKey(p));
export function checkMastered(t: Technique, lesson: LessonProgress): LessonProgress {
  return !lesson.mastered && lesson.passed && applyMet(t, lesson) ? { ...lesson, mastered: true, cheer: true } : lesson;
}
export const learnDone = (l: LessonProgress) => !!(l.learned || l.passed || l.mastered);
export const drillDone = (l: LessonProgress) => !!(l.drilled || l.passed || l.mastered);
export const applyDone = (t: Technique, l: LessonProgress) => !hasApply(t) || applySolved(t, l) > 0;
export const pathDone = (t: Technique, l: LessonProgress, stage: 'learn' | 'drill' | 'apply') =>
  stage === 'learn' ? learnDone(l) : stage === 'drill' ? !!(l.passed || l.mastered) : applyMet(t, l);
export const lessonFinished = (t: Technique, l: LessonProgress) =>
  l.mastered || (learnDone(l) && drillDone(l) && applyDone(t, l));
/**
 * Which skills are open on the path (owner decision, 12/9; an intended difference from the live app, which let any
 * skill open and moved Up next only through mastery): the first skill, and any skill whose previous one is done
 * (watched to the end, a Practice round finished whatever the score, a Use it puzzle solved) or mastered. Being
 * open is not mastery: the green tile, Today and Keep sharp still go by mastered.
 */
export function skillOpen(t: Technique, lessons: Partial<Record<Technique, LessonProgress>>): boolean {
  const done = (k: Technique | undefined) => k !== undefined && lessonFinished(k, lessons[k] ?? {});
  const before = openAfter(t);
  if (before === undefined) return true;
  // the live app's order too (Scanning, Corner, Center, Full notes…): a save made before Basics changed order (12/9)
  // keeps every skill it had open
  const r = rank(t);
  return done(before) || (r > 0 && done(RANK_ORDER[r - 1]));
}
/** The skill that opens t: the one before it on the main path; for the side branch, Scanning, then Corner notes. */
export function openAfter(t: Technique): Technique | undefined {
  if (isSide(t)) {
    const k = SIDE_BRANCH.skills.indexOf(t);
    return k > 0 ? SIDE_BRANCH.skills[k - 1] : SIDE_BRANCH.after;
  }
  const k = MAIN.indexOf(t);
  return k > 0 ? MAIN[k - 1] : undefined;
}
export const warmDone = (l: LessonProgress, hasSavedRound = false) =>
  !!(l.warm || l.drilled || l.passed || l.mastered || l.attempts?.length || hasSavedRound);
export const MASTERY_PASS = 5;
export const firstTime = (s: Pick<PracticeRound, 'hist'>, hinted = false) =>
  s.hist.filter((q) => !q.retry && q.state === 'right' && !q.tries && (hinted || !q.hint)).length;
// A round counts at 5 right first time. A question with a hint (or its answer shown) isn't right first time, but it no
// longer voids the round (owner, 12/9, audit E6; the live app voided it). hintOnly: it fell short only by its hints.
export const cleanRound = (s: Pick<PracticeRound, 'hist'>) => firstTime(s) >= MASTERY_PASS;
export const hintOnly = (s: Pick<PracticeRound, 'hist'>) =>
  !cleanRound(s) &&
  firstTime(s, true) >= MASTERY_PASS &&
  !s.hist.some((q) => q.state === 'shown') &&
  s.hist.some((q) => q.hint > 0);
export const shownTask = (s: PracticeRound | null) => (s ? (s.view != null ? s.hist[s.view]! : s.task) : null);
export const drillKey = (t: Technique) => 'drill:' + IDS[t] + ':drill';

export function buildDrillTask(t: Technique, kind: DrillKind, pk: PoolKind, idx: number, qi = 0): DrillQuestion {
  const questionKind = kind === 'spot+' || kind === 'spot-' ? 'spot' : kind;
  return { ...newTask(questionKind, position(t, pool(t, pk)[idx]!, pk), 'drill'), t, src: { t, kind, pk, idx }, qi };
}
export function buildLearnTask(t: Technique, step: number) {
  const plan = lessonSteps(t);
  const st = plan[Math.min(Math.max(0, step), plan.length - 1)]!;
  if (st.type === 'intro') return null;
  return newTask(st.kind, position(t, pool(t, 'ex')[st.example]!, 'ex'), 'learn', { example: st.example });
}

// The UI stores the returned lesson fields and how counter with the round.
export interface PracticeState {
  round: PracticeRound;
  lesson: LessonProgress;
  how: number;
}
// Scanning's 'find' questions are on a box (audit E12): its pool's u is the area, 18-26 for boxes.
const boxFind = (t: Technique, kind: DrillKind) =>
  t === S.SCAN && kind === 'find' ? (p: Puzzle) => (p.u ?? 0) >= 18 : undefined;
// A checkpoint's "What's next?" boards: the answer is something taught by then.
const capped = (t: Technique, cap: number | undefined) =>
  cap !== undefined && t === S.TOGETHER ? (p: Puzzle) => p.a != null && orderSection(p.a) <= cap : undefined;
function dealPractice(state: PracticeState): PracticeState {
  const { round, lesson, how } = state;
  const [t, slot] = round.plan[round.i]!;
  // a yes-or-no asked again after a miss ("One more like this") is a yes or a no of its own: with the slot's answer
  // the first board's answer gave it away (Codex R5 #3). A skill where 'spot+' is a Find keeps its slot's kind
  const kind: DrillKind =
    round.retries > 0 && (slot === 'spot+' || slot === 'spot-') && !spotTaps(t) && pool(t, 'none').length > 0
      ? hash(String(round.seed) + ':again' + String(round.i) + ':' + String(round.retries)) % 2
        ? 'spot+'
        : 'spot-'
      : slot;
  const pk = kind === 'spot-' ? 'none' : 'drill';
  const avoid = roundBoards(round);
  // Scanning, Naked and Hidden singles: the answer is a number, so a round varies it (their pools lean on a few
  // numbers; C4: five of a Scanning round's six answers were 2)
  const seed = round.seed + round.i * 31 + round.retries * 7;
  const asked = round.hist.map((task) => task.x.move?.put?.[1]);
  const repeats =
    t === S.SCAN || t === S.NAKED_SINGLE || t === S.HIDDEN_SINGLE
      ? (p: Puzzle) => {
          const n = position(t, p, pk).move?.put?.[1];
          return n === undefined ? 0 : asked.filter((d) => d === n).length;
        }
      : undefined;
  // Scanning's Find questions are on a box while the round has one it hasn't shown (C4: a round with "Try another"
  // used up its box boards and asked one of them again) and that wouldn't ask a number a third time (Codex R5 #4:
  // half the box boards are 2s, so a round could end 2, 2, 2); else the board whose number it has asked least
  const box = boxFind(t, kind);
  const P = pool(t, pk);
  const boxLeft =
    !!box && P.some((p, i) => i < P.length - 1 && box(p) && !avoid.has(boardKey(t, pk, i)) && (repeats?.(p) ?? 0) < 2);
  const keep = (boxLeft ? box : undefined) ?? capped(t, round.cap);
  let pick = pickPosition(t, pk, round.used, seed, avoid, keep, repeats);
  if (t === S.NOTES && kind === 'explain') {
    for (let i = 0; i < pool(t, 'drill').length && !position(t, pick.p, pk).missing?.length; i++) {
      pick = pickPosition(t, 'drill', pick.used, round.seed + i, avoid);
    }
  }
  const task = buildDrillTask(t, kind, pk, pick.idx, round.i);
  if (round.cap !== undefined && task.kind === 'order') task.sections = round.cap + 1;
  if (task.kind === 'spot' && spotTaps(t)) task.how = how < HOW_BOARDS;
  const seen = boardKey(t, pk, pick.idx);
  return {
    how,
    round: { ...round, used: pick.used, task },
    lesson: {
      ...lesson,
      recent: [...(lesson.recent ?? []).filter((k) => k !== seen), seen].slice(-RECENT_BOARD_LIMIT),
    },
  };
}
export function startPractice(t: Technique, timestamp: number, lesson: LessonProgress = {}, how = 0): PracticeState {
  const seed = (timestamp % 100000) + t * 977;
  const plan = drillPlan(t, seed).map((k): DrillStep => [t, k]);
  return dealPractice({
    lesson,
    how,
    round: {
      t,
      mode: 'drill',
      plan,
      i: 0,
      retries: 0,
      seed,
      used: new Set(lesson.recent),
      hist: [],
      view: null,
      task: null,
    },
  });
}
/*
 * Checkpoints (owner, 12/9, audit E8; L3, D9): a short mixed round at the end of each level before the Final step
 * ("Basics check", ...), from the questions those lessons already ask. Optional: it opens once the level's skills are
 * all done and blocks nothing. The full Putting it all together lesson stays at the end.
 */
export interface Checkpoint {
  id: 'basics' | 'intermediate' | 'advanced' | 'expert';
  /** the level it ends (GROUPS index) */
  level: number;
  plan: DrillStep[];
  cap?: number;
}
export const CHECKPOINTS: readonly Checkpoint[] = [
  {
    id: 'basics',
    level: 0,
    plan: [
      [S.SCAN, 'spot+'],
      [S.NAKED_SINGLE, 'place'],
      [S.HIDDEN_SINGLE, 'place'],
      [S.NAKED_SINGLE, 'explain'],
    ],
  },
  {
    id: 'intermediate',
    level: 1,
    plan: [
      [S.TOGETHER, 'order'],
      [S.POINTING, 'cut'],
      [S.NAKED_SUBSET, 'find'],
      [S.TOGETHER, 'order'],
      [S.HIDDEN_SUBSET, 'find'],
    ],
    cap: 1,
  },
  // no "What's next?" here: its boards can need a skill from later in Advanced
  {
    id: 'advanced',
    level: 2,
    plan: [
      [S.STRONG, 'find'],
      [S.XWING, 'cut'],
      [S.SKYSCRAPER, 'find'],
      [S.KITE, 'cut'],
      [S.ER, 'find'],
    ],
  },
  {
    id: 'expert',
    level: 3,
    plan: [
      [S.COLORING, 'cut'],
      [S.SWORDFISH, 'find'],
      [S.XYWING, 'cut'],
      [S.XYZWING, 'find'],
      [S.WWING, 'cut'],
    ],
  },
];
export const checkpointKey = (c: Pick<Checkpoint, 'id'>) => 'checkpoint:' + c.id;
/** Open once every skill on its level is done (watched, a round finished, a Use it solved) or mastered. */
export const checkpointOpen = (c: Checkpoint, lessons: Partial<Record<Technique, LessonProgress>>) =>
  MAIN_BY_LEVEL(c.level).every((k) => lessonFinished(k, lessons[k] ?? {}));
const MAIN_BY_LEVEL = (g: number) => GROUPS[g]?.[2] ?? [];
export function startCheckpoint(c: Checkpoint, timestamp: number): PracticeState {
  return dealPractice({
    lesson: {},
    how: HOW_BOARDS,
    round: {
      t: c.plan[0]![0],
      mode: 'drill',
      plan: c.plan.map(([t, k]) => [t, k]),
      i: 0,
      retries: 0,
      seed: timestamp % 100000,
      used: new Set(),
      hist: [],
      view: null,
      task: null,
      ...(c.cap === undefined ? {} : { cap: c.cap }),
    },
  });
}
export function nextPractice(state: PracticeState, retry = false): PracticeState {
  const { round, lesson } = state;
  if (!round.task) return state;
  const how = round.task.how ? Math.min(HOW_BOARDS, state.how + 1) : state.how;
  const next = {
    ...round,
    hist: [...round.hist, round.task],
    view: null,
    i: round.i + (retry ? 0 : 1),
    retries: retry ? round.retries + 1 : 0,
  };
  if (next.i < round.plan.length) {
    const dealt = dealPractice({ round: next, lesson, how });
    if (retry) dealt.round.task!.retry = true;
    return dealt;
  }
  const clean = cleanRound(next);
  return {
    how,
    round: { ...next, task: null, clean, wasMastered: !!lesson.mastered },
    lesson: checkMastered(round.t, { ...lesson, drilled: true, ...(clean ? { passed: true } : {}) }),
  };
}

export function readyToCheck(task: Question) {
  const k = task.kind;
  if (k === 'find') return task.sel.size > 0;
  if (k === 'cut') return task.cuts.size > 0;
  if (k === 'place') return task.cell >= 0 && task.digit > 0;
  if (k === 'notes') return task.notes.size > 0;
  if (k === 'notesMulti') return task.cells!.some((i) => task.notesBy![i]!.size);
  if (k === 'explain') return task.choice !== null;
  if (k === 'spot') return spotTaps(task.x.t) ? task.sel.size > 0 : task.yes !== null;
  return task.pick !== null;
}

export function submitQuestion<Q extends Question>(
  question: Q,
): { question: Q; attempt?: boolean; practiced?: boolean } {
  const task = structuredClone(question);
  if (task.state !== 'open') return { question };
  if (!readyToCheck(task)) {
    task.issue =
      task.kind === 'cut'
        ? 'Mark at least one note to erase first.'
        : task.kind === 'place'
          ? 'Choose a square and a number first.'
          : ['find', 'spot'].includes(task.kind)
            ? cap(skillName(task.x.t, 'spotTap')!) + ' first.'
            : ['explain', 'order'].includes(task.kind)
              ? 'Pick an answer first.'
              : task.kind === 'notes'
                ? 'Tap at least one number first.'
                : 'Write at least one note first.';
    return { question: task };
  }
  task.issue = '';
  const ok = checkTask(task);
  if (task.mode === 'spot') {
    if (ok) {
      task.state = 'right';
      task.fb!.title = 'Right!';
      const { x } = task,
        mv = x.move!;
      task.fb!.text = mv.put
        ? 'That square has to be ' + mv.put[1] + '.'
        : 'That’s the ' + findName(x) + '. The notes it erases are in red.';
    } else {
      task.tries++;
      task.fb!.title = 'Not quite.';
    }
    return { question: task, practiced: ok };
  }
  const counting = task.mode === 'drill' && !task.counted;
  if (counting) task.counted = true;
  if (ok) task.state = 'right';
  else if (task.mode === 'drill' && task.kind === 'spot' && !spotTaps(task.x.t)) task.state = 'wrong';
  else task.tries++;
  return { question: task, practiced: ok, ...(counting ? { attempt: ok } : {}) };
}

export function questionHint<Q extends Question>(question: Q): Q {
  if (question.state !== 'open') return question;
  const task = structuredClone(question);
  task.issue = '';
  task.fb = null;
  if (task.kind === 'notesMulti') {
    if (task.hint === 0) task.hints = (task.hints ?? 0) + 1;
    task.hint = Math.min(task.hint + 1, maxHint(task));
  } else {
    task.hint++;
    if (task.hint > maxHint(task)) revealTask(task);
  }
  return task;
}

export function questionAnswer<Q extends Question>(question: Q): Q {
  const task = structuredClone(question);
  task.issue = '';
  revealTask(task);
  return task;
}

export const ROUND_FORMAT = 3;
const ROUND3_REMADE = new Set<Technique>([S.SCAN, S.STRONG, S.TOGETHER, S.NAKED_SUBSET, S.HIDDEN_SUBSET]);
export interface SavedAnswer {
  hint: number;
  state: QuestionState;
  tries: number;
  sel: number[];
  cell: number;
  digit: number;
  notes: number[];
  cuts: string[];
  choice: number | null;
  yes: number | null;
  pick: Technique | null;
  /** Name the skill: the four choices, and the ones already picked wrong */
  skills?: Technique[];
  tried?: Technique[];
}
export interface SavedDrillQuestion extends SavedAnswer {
  src: { id: string; kind: DrillKind; pk: PoolKind; idx: number; h?: string };
  qi: number;
  retry: boolean;
  counted: boolean;
  correction: boolean;
  notesBy: Record<number, number[]> | null;
  missed?: number[];
}
export interface SavedPracticeRound {
  r?: number;
  plan: [string, DrillKind][];
  i: number;
  retries: number;
  seed: number;
  used: string[];
  hist: SavedDrillQuestion[];
  cur: SavedDrillQuestion | null;
  view: number | null;
  clean?: boolean;
  wasMastered?: boolean;
}
function saveAnswer(task: Question): SavedAnswer {
  const { hint, state, tries, sel, cell, digit, notes, cuts, choice, yes, pick } = task;
  return {
    ...{ hint, state, tries, sel: [...sel], cell, digit, notes: [...notes], cuts: [...cuts], choice, yes, pick },
    ...(task.skills ? { skills: [...task.skills] } : {}),
    ...(task.tried?.length ? { tried: [...task.tried] } : {}),
  };
}
const skillList = (saved: unknown): Technique[] =>
  Array.isArray(saved) ? logicOrder.filter((t) => (saved as unknown[]).includes(t)) : [];
function restoreAnswer<Q extends Question>(task: Q, s: SavedAnswer): Q {
  return {
    ...task,
    hint: s.hint || 0,
    tries: s.tries || 0,
    sel: new Set(s.sel),
    cell: s.cell,
    digit: s.digit,
    notes: new Set(s.notes),
    cuts: new Set(s.cuts),
    choice: s.choice,
    yes: s.yes,
    pick: s.pick,
    ...(task.kind === 'order' && s.skills ? { skills: skillList(s.skills) } : {}),
    ...(task.kind === 'order' && s.tried ? { tried: skillList(s.tried) } : {}),
  };
}
function saveDrillQuestion(task: DrillQuestion): SavedDrillQuestion {
  const { t, kind, pk, idx } = task.src;
  return {
    ...saveAnswer(task),
    src: { kind, pk, idx, id: IDS[t]!, h: boardHash(pool(t, pk)[idx]!) },
    qi: task.qi,
    retry: !!task.retry,
    counted: !!task.counted,
    correction: task.state === 'open' && task.fb?.ok === false,
    ...(task.missed?.length ? { missed: [...task.missed] } : {}),
    notesBy: task.notesBy ? Object.fromEntries(Object.entries(task.notesBy).map(([k, v]) => [k, [...v]])) : null,
  };
}
function restoreDrillQuestion(s: SavedDrillQuestion, how: number) {
  const { id, kind, pk, idx, h } = s.src,
    t = tIndex(id) as Technique;
  const p = pool(t, pk)[idx];
  if (!p || (h && h !== boardHash(p))) throw new Error('stale');
  const base = buildDrillTask(t, kind, pk, idx, s.qi);
  const notesBy = s.notesBy
    ? Object.fromEntries(Object.entries(s.notesBy).map(([k, v]) => [k, new Set(v)]))
    : undefined;
  const task = restoreAnswer(notesBy ? { ...base, notesBy } : base, s);
  task.retry = s.retry;
  task.counted = s.counted;
  if (task.kind === 'explain' && !h && s.state !== 'open') {
    const all = task.opts!.all,
      right = all.findIndex((a) => a.right);
    if (s.state === 'right') task.choice = right;
    else if (s.state === 'wrong' && (task.choice === right || !all[task.choice!]))
      task.choice = all.findIndex((a) => !a.right);
  }
  if (task.kind === 'spot' && spotTaps(t)) task.how = how < HOW_BOARDS;
  if (s.state === 'right' || s.state === 'wrong' || s.correction) {
    const tries = task.tries;
    if (s.correction && tries > 0) task.tries--;
    checkTask(task);
    task.tries = tries;
    task.state = s.state;
  }
  // the options picked wrong are as saved (checking again above mustn't add one)
  delete task.missed;
  if (task.kind === 'explain' && Array.isArray(s.missed)) {
    const all = task.opts?.all ?? [];
    const missed = s.missed.filter((k) => Number.isInteger(k) && all[k] && !all[k].right);
    if (missed.length) task.missed = [...new Set(missed)];
  }
  if (s.state === 'shown') revealTask(task);
  return task;
}
export function savePractice(round: PracticeRound): SavedPracticeRound {
  const { plan, i, retries, seed, used, hist, task, view, clean, wasMastered } = round;
  return {
    r: ROUND_FORMAT,
    plan: plan.map(([t, k]) => [IDS[t]!, k]),
    i,
    retries,
    seed,
    used: [...used],
    hist: hist.map(saveDrillQuestion),
    cur: task ? saveDrillQuestion(task) : null,
    view,
    ...(clean === undefined ? {} : { clean }),
    ...(wasMastered === undefined ? {} : { wasMastered }),
  };
}
export function resumePractice(
  t: Technique,
  saved: SavedPracticeRound | undefined,
  lesson: LessonProgress = {},
  how = 0,
): PracticeState | null {
  if (!saved?.cur && !(saved && saved.i === saved.plan.length && saved.hist.length)) return null;
  try {
    const old = (q: SavedDrillQuestion) =>
      spotTaps(tIndex(q.src.id) as Technique) && q.src.kind.startsWith('spot') && (q.src.pk === 'none' || q.yes === 0);
    if (saved.hist.some(old) || (saved.r !== ROUND_FORMAT && ROUND3_REMADE.has(t))) return null;
    const plan = capFinds(
      saved.plan.map(([id, k]) => {
        const tt = tIndex(id);
        if (tt < 0) throw new Error('stale');
        return [tt as Technique, spotTaps(tt as Technique) && k === 'spot-' ? 'explain' : k];
      }),
      saved.i,
    );
    const { i, retries, seed } = saved,
      hist = saved.hist.map((q) => restoreDrillQuestion(q, how));
    const view =
      saved.view !== null && Number.isInteger(saved.view) && saved.view >= 0 && saved.view < hist.length
        ? saved.view
        : null;
    const round: PracticeRound = {
      t,
      mode: 'drill',
      plan,
      i,
      retries,
      seed,
      used: new Set(saved.used),
      hist,
      task: null,
      view,
    };
    if (saved.cur) {
      if (old(saved.cur)) return dealPractice({ round, lesson, how });
      round.task = restoreDrillQuestion(saved.cur, how);
    } else {
      round.clean = !!saved.clean;
      round.wasMastered = !!saved.wasMastered;
    }
    return { round, lesson, how };
  } catch {
    return null;
  }
}

export interface SavedWarmStep extends SavedAnswer {
  step: number;
  h: string;
}
export function saveWarmStep(task: Question, step: number): SavedWarmStep {
  return { ...saveAnswer(task), step, h: boardHash(task.x.p) };
}
export function resumeWarmStep(t: Technique, step: number, saved?: SavedWarmStep) {
  const initial = buildLearnTask(t, step);
  if (!initial || !saved || saved.step !== step || saved.h !== boardHash(initial.x.p)) return initial;
  const task = restoreAnswer(initial, saved);
  if (saved.state === 'right') {
    checkTask(task);
    task.state = 'right';
  }
  if (saved.state === 'shown') revealTask(task);
  return task;
}

export function viewPracticeHistory(round: PracticeRound, direction: 'back' | 'forward'): PracticeRound {
  if (direction === 'back' && round.hist.length) {
    return { ...round, view: round.view === null ? round.hist.length - 1 : Math.max(0, round.view - 1) };
  }
  if (direction === 'forward' && round.view !== null) {
    const view = round.view + 1;
    return { ...round, view: view < round.hist.length ? view : null };
  }
  return round;
}
