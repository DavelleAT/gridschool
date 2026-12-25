// What Restore checks with the engine before it offers a code (Codex R1 #8): the save module reads a code's open Play
// puzzles field by field, but only the engine knows each puzzle's givens. A board that doesn't keep them is one Play
// would throw away when it opens it, so the code is refused instead of restoring as a success that loses the game.
import {
  ORDER_SECTIONS,
  applySessionKey,
  boardHash,
  buildLearnTask,
  dayPuzzle,
  lessonSteps,
  oneAnswer,
  playPuzzle,
  pool,
  readBoard,
  readSkillGiven,
  resumePractice,
  resumesUseIt,
  resumeWarmStep,
  runSliced,
  soundMarks,
  tIndex,
  type SavedPracticeRound,
  type Question,
  type SavedWarmStep,
  type Technique,
} from '../../engine';
import {
  openExtras,
  readPlayGame,
  readSkillPuzzle,
  setExtraGame,
  withoutExtras,
  withoutSkillPuzzle,
  type ExtraPuzzle,
  type RestoreVerify,
  type SaveV1,
} from '../../save';
import { lessonOf } from '../learn/model';

export const gamesOpen: RestoreVerify = async (pending) => {
  for (let L = 0; L < pending.play.cur.length; L++) {
    const n = pending.play.cur[L] ?? -1;
    const game = readPlayGame(pending, L);
    if (n < 0 || !game) continue;
    const { given } = await playPuzzle(L, n, game.data.b);
    if (!game.data.b.every((v, i) => !given[i] || v === given[i])) return false;
  }
  return true;
};

const USE_IT = /^apply:([a-z]+):/;

/**
 * Each Use it board in what the restore would leave: for a puzzle the lesson has, in the kind of session that skill
 * saves, and one the lesson resumes as it was (Codex re-review #8). One the lesson would quietly start fresh, losing
 * its hints and the coach flag, refuses the code instead of being counted as in progress.
 */
export const lessonsOpen: RestoreVerify = (pending) => {
  for (const [k, saved] of Object.entries(pending.learn.sessions)) {
    const m = USE_IT.exec(k);
    if (!m) continue;
    const t = tIndex(m[1] ?? '');
    if (t < 0) return Promise.resolve(false);
    const idx = pool(t as never, 'apply').findIndex((p) => applySessionKey(t as never, p) === k);
    if (idx < 0 || !resumesUseIt(t as never, idx, saved)) return Promise.resolve(false);
  }
  return Promise.resolve(true);
};

const WARM = /^warm:([a-z]+)$/,
  DRILL = /^drill:([a-z]+):drill$/;

const ORDER_OPTIONS = new Set<unknown>(ORDER_SECTIONS.flatMap(([, ks]) => ks));
const isIndex = (x: unknown, size: number): boolean =>
  Number.isInteger(x) && (x as number) >= 0 && (x as number) < size;

/**
 * A resumed answer points only at things its question has (Codex R1-lite recheck): the reason picked (an explanation
 * question's options), the skill picked (an order question's), yes or no, a square on the board and a number 1 to 9,
 * or nothing yet. One that points elsewhere would break Check (a reason that isn't there has no "why").
 */
function answerFits(q: Question): boolean {
  const options = q.opts?.all.length ?? 0;
  return (
    (q.choice === null || isIndex(q.choice, options)) &&
    (q.pick === null || ORDER_OPTIONS.has(q.pick)) &&
    (q.yes === null || q.yes === 0 || q.yes === 1) &&
    (q.cell === -1 || isIndex(q.cell, 81)) &&
    isIndex(q.digit, 10)
  );
}

/**
 * A warm-up step as the warm-up opens it: null when the warm-up would ignore it (a step this skill's warm-up doesn't
 * have, or saved on another board: an old one), false when it would break the warm-up, true when it comes back.
 */
function warmStepResumes(t: Technique, k: string, saved: SavedWarmStep): boolean | null {
  const step = Number(k);
  if (!Number.isInteger(step) || step < 1 || step >= lessonSteps(t).length || saved.step !== step) return null;
  const initial = buildLearnTask(t, step);
  if (!initial || saved.h !== boardHash(initial.x.p)) return null;
  try {
    const q = resumeWarmStep(t, step, saved);
    // an answer that doesn't fit its question: left out like an old step, the warm-up starts that step fresh
    return q === null ? false : answerFits(q) ? true : null;
  } catch {
    return false;
  }
}

/**
 * Each warm-up and Practice round in what the restore would leave, resumed through the engine as the lesson resumes it
 * (Codex R1-lite #3). One that would break the lesson refuses the code. One the lesson would quietly drop (a round it
 * would start fresh, a warm-up step for another board) is left out of the restore, so it is never counted as in
 * progress: the lesson starts it fresh, as it would have.
 */
export const roundsOpen: RestoreVerify = (pending) => {
  const sessions = { ...pending.learn.sessions };
  for (const [k, saved] of Object.entries(sessions)) {
    const w = WARM.exec(k),
      d = DRILL.exec(k);
    if (!w && !d) continue;
    const t = tIndex((w ?? d)?.[1] ?? '') as Technique;
    if (t < 0) return Promise.resolve(false);
    if (w) {
      const steps: Record<string, SavedWarmStep> = {};
      for (const [n, q] of Object.entries((saved as { steps?: Record<string, SavedWarmStep> }).steps ?? {})) {
        const ok = warmStepResumes(t, n, q);
        if (ok === false) return Promise.resolve(false);
        if (ok) steps[n] = q;
      }
      if (Object.keys(steps).length) sessions[k] = { ...(saved as object), steps };
      else Reflect.deleteProperty(sessions, k);
    } else {
      try {
        const ps = resumePractice(t, saved as SavedPracticeRound, lessonOf(pending, t), pending.learn.how.drill);
        // a round it would start fresh, or one with an answer that doesn't fit its question: left out, not counted
        const asked = ps ? [...ps.round.hist, ...(ps.round.task ? [ps.round.task] : [])] : [];
        if (!ps || !asked.every(answerFits)) Reflect.deleteProperty(sessions, k);
      } catch {
        return Promise.resolve(false);
      }
    }
  }
  return Promise.resolve({ ...pending, learn: { ...pending.learn, sessions } });
};

/** The puzzle for a skill: one the coach couldn't play is left out, and the rest of the code still restores. */
export function skillOpens(pending: SaveV1): SaveV1 {
  const p = readSkillPuzzle(pending);
  return !p || readSkillGiven(tIndex(p.id) as Technique, p.given) ? pending : withoutSkillPuzzle(pending);
}

/** Milliseconds for one puzzle's check. A real one takes a few; past this it counts as one that can't be checked. */
const CHECK_MS = 1000;
/** A day's has to be that date's puzzle: one that isn't would take its place, or fill the open ones. */
async function isOfItsDay({ day, given }: ExtraPuzzle): Promise<boolean> {
  if (day === null) return true;
  try {
    const at = new Date(day + 'T00:00:00Z');
    // 2026-02-31 isn't a date
    return at.toISOString().startsWith(day) && (await dayPuzzle(day)).join('') === given;
  } catch {
    // not a date, or its numbers couldn't be downloaded: one that can't be checked
    return false;
  }
}
/**
 * Puzzles typed in, sent or a day's: any without exactly one answer, or that isn't its date's, is left out, and the rest
 * still comes back. A mark that rules out a right number goes from the ones that do.
 */
export async function extrasOpen(pending: SaveV1): Promise<SaveV1> {
  const out: string[] = [];
  let kept = pending;
  for (const p of openExtras(pending)) {
    const solution = (await isOfItsDay(p)) ? await runSliced(oneAnswer(readBoard(p.given)), { most: CHECK_MS }) : null;
    if (!solution) out.push(p.name);
    else if (p.game) {
      const { data } = p.game;
      const removed = soundMarks(data.removed, solution),
        proven = soundMarks(data.proven, solution);
      if (removed !== data.removed || proven !== data.proven)
        kept = setExtraGame(p.name, { ...p.game, data: { ...data, removed, proven } }, p.at)(kept);
    }
  }
  return out.length ? withoutExtras(kept, out) : kept;
}

/**
 * Everything Restore checks with the engine before it offers a code: the open Play puzzles, the Use it boards, the
 * warm-ups and the Practice rounds. The save to restore, or false to refuse the code.
 */
export const restoreOpens: RestoreVerify = async (pending) =>
  (await gamesOpen(pending)) && (await lessonsOpen(pending)) && roundsOpen(await extrasOpen(skillOpens(pending)));
