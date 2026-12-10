// The round end (step 7 design, step7-design/round-end, owner approved 12/9): what the results screen after a
// Practice round shows, from the finished round and the saved lesson. The title, tally and message stay the
// engine's (roundSummary); this adds the tiles (one per question), Pip's pose and line, and the card's state.
import {
  MASTERY_PASS,
  applyNeed,
  applySolved,
  firstTime,
  hasApply,
  hintOnly,
  type LessonProgress,
  type PracticeRound,
} from '../../engine';
import { numWord } from '../../engine/words';

/** first: right first time (mint). later: right on a later try (tang). hint: a hint or the answer was used (pink).
 * missed: never got right (tang, a dash). */
export type TileKind = 'first' | 'later' | 'hint' | 'missed';
export type RoundEndState = 'mastered' | 'clean' | 'again' | 'sharp';

export interface RoundEnd {
  state: RoundEndState;
  first: number;
  total: number;
  /** One per question in the plan, in order; `view` is the answer it opens (an index into hist). */
  /** `digit` is the digit the question is about (what the tile shows; 0 when it has none: the tile shows its number). */
  tiles: { kind: TileKind; view: number; digit: number }[];
  pose: 'cheering' | 'thinking' | 'idle';
  say: string;
  /** Use it puzzles still to solve before the skill is mastered (the checklist in the clean state). */
  applyLeft: number;
  /** Toward counting the round (the not-clean state only). */
  meter: { on: number; of: number; left: number } | null;
  /** Only a hint kept the round from counting: the card adds the engine's hint line. */
  hinted: boolean;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The digit a question is about: the one it places, else the one it erases when every erase is that digit; 0 for
 *  none (a subset erases several digits): the tile then shows the question's number. */
function moveDigit(q: PracticeRound['hist'][number] | undefined): number {
  const m = q?.x.move;
  if (!m) return 0;
  if (m.put) return m.put[1];
  const ds = new Set(m.cut.map((c) => c[1]));
  return ds.size === 1 ? ([...ds][0] ?? 0) : 0;
}

export function roundEnd(
  round: Pick<PracticeRound, 't' | 'plan' | 'hist' | 'clean' | 'wasMastered'>,
  L: LessonProgress,
): RoundEnd {
  const total = round.plan.length;
  const first = firstTime(round);
  const tiles = round.plan.map((_, qi) => {
    const tries = round.hist.filter((q) => q.qi === qi);
    const one = tries[0];
    const kind: TileKind = tries.some((q) => q.hint > 0 || q.state === 'shown')
      ? 'hint'
      : one && !one.retry && one.state === 'right' && !one.tries
        ? 'first'
        : tries.some((q) => q.state === 'right')
          ? 'later'
          : 'missed';
    return { kind, view: one ? round.hist.indexOf(one) : 0, digit: moveDigit(one) };
  });
  const applyLeft = hasApply(round.t) ? Math.max(0, applyNeed(round.t) - applySolved(round.t, L)) : 0;
  const state: RoundEndState = round.clean
    ? round.wasMastered
      ? 'sharp'
      : L.mastered
        ? 'mastered'
        : 'clean'
    : L.passed || L.mastered
      ? 'sharp'
      : 'again';
  const perfect = first === total;
  const say =
    state === 'mastered' || state === 'clean'
      ? perfect && total < 10
        ? `${cap(numWord(total))} for ${numWord(total)}!`
        : 'That one counts!'
      : state === 'sharp'
        ? round.clean
          ? 'Still sharp!'
          : 'Good practice!'
        : 'So close. One more go?';
  const pose = state === 'again' ? 'thinking' : state === 'sharp' && !round.clean ? 'idle' : 'cheering';
  const meter =
    state === 'again'
      ? { on: Math.min(first, MASTERY_PASS), of: MASTERY_PASS, left: Math.max(0, MASTERY_PASS - first) }
      : null;
  return { state, first, total, tiles, pose, say, applyLeft, meter, hinted: state === 'again' && hintOnly(round) };
}
