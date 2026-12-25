// What a puzzle's skills mean for this player: which are new to them, and the one way on from Solved. No React here.
import {
  MAIN,
  hasSpot,
  learnDone,
  logicOrder,
  playHintsGiven,
  techRank,
  type PlayGame,
  type Technique,
} from '../../engine';
import type { SaveV1 } from '../../save';
import {
  checkedLevel,
  idOf,
  isOpen,
  lessonNext,
  lessonOf,
  levelOf,
  nameInText,
  spotEnded,
  spotName,
} from '../learn/model';
import { lessonStepHref, spotHref } from '../links';
import { learnedSkills } from './model';
import type { Route } from './route';

/** The skills a puzzle can use, in the order Learn teaches them. */
export const PLAY_SKILLS: readonly Technique[] = MAIN.filter((t) => logicOrder.includes(t));

/** The skills this player knows: their lesson's Watch is done, or they passed a level check and skipped its level. */
export function knownSkills(s: SaveV1): ReadonlySet<Technique> {
  const level = checkedLevel(s);
  return new Set([...learnedSkills(s.learn.lessons), ...PLAY_SKILLS.filter((t) => levelOf(t) < level)]);
}

export interface Offer {
  label: string;
  /** left out: a new puzzle */
  href?: string;
}
const NEW_PUZZLE: Offer = { label: 'New puzzle' };

/** The way back to a skill whose lesson they've had: spotting it once it's mastered, else its Practice. */
function practiceOf(s: SaveV1, t: Technique): Offer {
  const id = idOf(t);
  const spot = lessonOf(s, t).mastered && hasSpot(t) && !spotEnded(s, t);
  return spot
    ? { label: spotName(t), href: spotHref(id) }
    : { label: `Practice ${nameInText(t)}`, href: lessonStepHref(id, 'drill') };
}

/** The lesson to open for a skill: its own, or while that isn't open yet, the next open one on the way to it. */
export function lessonToward(s: SaveV1, t: Technique): Technique {
  let k = MAIN.indexOf(t);
  while (k > 0 && !isOpen(s, MAIN[k] ?? t)) k--;
  return MAIN[k] ?? t;
}
/** One lesson, named for what's next in it: Watch teaches it, and one they've watched is there to practice or finish. */
function lessonOffer(s: SaveV1, t: Technique): Offer {
  const to = lessonToward(s, t);
  const { stage, href } = lessonNext(s, to);
  const verb = stage === 'learn' ? 'Learn' : stage === 'drill' ? 'Practice' : 'Finish';
  return { label: `${verb} ${nameInText(to)}`, href };
}

/** The way on for one skill: practice when they've learned it, else its lesson. */
export const offerFor = (s: SaveV1, t: Technique): Offer =>
  learnDone(lessonOf(s, t)) ? practiceOf(s, t) : lessonOffer(s, t);

/** The skills they had a hint for, less any an older version may have written that isn't one. */
export const hintedSkills = (g: PlayGame): ReadonlySet<Technique> =>
  new Set(
    playHintsGiven(g)
      .map((h) => h.t)
      .filter((t) => logicOrder.includes(t)),
  );

/**
 * Solved's one button: the hardest skill they needed a hint for. With no hints, the first skill in the puzzle that's new
 * to them, in the order Learn teaches them. With neither, a new puzzle.
 */
export function offerAfter(s: SaveV1, g: PlayGame, r: Route): Offer {
  const hinted = [...hintedSkills(g)].sort(
    (a, b) => (techRank[b] ?? 0) - (techRank[a] ?? 0) || MAIN.indexOf(b) - MAIN.indexOf(a),
  )[0];
  if (hinted !== undefined) return offerFor(s, hinted);
  const known = knownSkills(s),
    uses = new Set(r.uses.map((u) => u.t));
  const fresh = PLAY_SKILLS.find((t) => uses.has(t) && !known.has(t));
  return fresh === undefined ? NEW_PUZZLE : offerFor(s, fresh);
}

/** A tile's mark: a skill new to them, or one they had a hint for. New says more, so it's the one shown. */
export const markOf = (
  t: Technique,
  known: ReadonlySet<Technique>,
  hinted: ReadonlySet<Technique>,
): '' | 'New' | 'Hint' => (!known.has(t) ? 'New' : hinted.has(t) ? 'Hint' : '');

/** Which level's tone a skill wears on Play, as on Learn (0 Basics). */
export const toneOf = (t: Technique) => ({
  '--lv': `var(--d${String(levelOf(t) + 1)})`,
  '--lvi': `var(--d${String(levelOf(t) + 1)}i)`,
});
