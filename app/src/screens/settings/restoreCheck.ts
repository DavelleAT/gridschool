// What Restore checks with the engine before it offers a code (Codex R1 #8): the save module reads a code's open Play
// puzzles field by field, but only the engine knows each puzzle's givens. A board that doesn't keep them is one Play
// would throw away when it opens it, so the code is refused instead of restoring as a success that loses the game.
import {
  applySessionKey,
  boardHash,
  buildLearnTask,
  lessonSteps,
  playPuzzle,
  pool,
  resumePractice,
  resumesUseIt,
  resumeWarmStep,
  tIndex,
  type SavedPracticeRound,
  type SavedWarmStep,
  type Technique,
} from '../../engine';
import { readPlayGame, type RestoreVerify } from '../../save';
import { lessonOf } from '../learn/model';

export const gamesOpen: RestoreVerify = async (pending) => {
  for (let L = 0; L < pending.play.cur.length; L++) {
    const n = pending.play.cur[L] ?? -1;
    const game = readPlayGame(pending, L);
    if (n < 0 || !game) continue;
    const { given } = await playPuzzle(L, n);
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
    return resumeWarmStep(t, step, saved) !== null;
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
        if (!resumePractice(t, saved as SavedPracticeRound, lessonOf(pending, t), pending.learn.how.drill))
          Reflect.deleteProperty(sessions, k);
      } catch {
        return Promise.resolve(false);
      }
    }
  }
  return Promise.resolve({ ...pending, learn: { ...pending.learn, sessions } });
};

/**
 * Everything Restore checks with the engine before it offers a code: the open Play puzzles, the Use it boards, the
 * warm-ups and the Practice rounds. The save to restore, or false to refuse the code.
 */
export const restoreOpens: RestoreVerify = async (pending) =>
  (await gamesOpen(pending)) && (await lessonsOpen(pending)) && roundsOpen(pending);
