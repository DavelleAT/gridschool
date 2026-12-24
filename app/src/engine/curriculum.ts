/* eslint-disable @typescript-eslint/no-non-null-assertion -- Board indices and legacy message interpolation follow the engine contracts. */
// Technique IDs, skill flags, solver ranking and teaching order.
export const S = {
  SCAN: 0,
  NOTES: 1,
  NAKED_SINGLE: 2,
  HIDDEN_SINGLE: 3,
  ELIM: 4,
  NAKED_SUBSET: 5,
  HIDDEN_SUBSET: 6,
  POINTING: 7,
  BOXLINE: 8,
  XWING: 9,
  SWORDFISH: 10,
  XYWING: 11,
  TOGETHER: 12,
  STRONG: 13,
  SKYSCRAPER: 14,
  KITE: 15,
  COLORING: 16,
  XYZWING: 17,
  CORNER: 18,
  CENTER: 19,
  WWING: 20,
  ER: 21,
} as const;
export type Technique = (typeof S)[keyof typeof S];
export const SPOT_ONE_DIGIT = new Set<Technique>([
  S.HIDDEN_SINGLE,
  S.POINTING,
  S.BOXLINE,
  S.XWING,
  S.SWORDFISH,
  S.SKYSCRAPER,
  S.KITE,
  S.COLORING,
  S.ER,
]);
export const YES_NO_SKILLS = new Set<Technique>([S.NOTES, S.ELIM, S.TOGETHER, S.STRONG]);
export const FIND_IN_ONE_AREA = new Set<Technique>([S.SCAN, S.STRONG, S.CORNER, S.CENTER]);
export const SINGLE_SQUARE_ANSWERS = new Set<Technique>([S.SCAN, S.NAKED_SINGLE, S.HIDDEN_SINGLE]);
export const SUBSET_SKILLS = new Set<Technique>([S.NAKED_SUBSET, S.HIDDEN_SUBSET]);
export const FISH_SKILLS = new Set<Technique>([S.XWING, S.SWORDFISH]);
export const ERASE_ZONE_SKILLS = new Set<Technique>([
  S.NAKED_SUBSET,
  S.HIDDEN_SUBSET,
  S.POINTING,
  S.BOXLINE,
  S.XWING,
  S.SWORDFISH,
  S.XYWING,
  S.SKYSCRAPER,
  S.KITE,
  S.COLORING,
  S.XYZWING,
  S.WWING,
  S.ER,
]);
export const ONE_DIGIT_IDLE_SHAPES = new Set<Technique>([
  S.POINTING,
  S.BOXLINE,
  S.XWING,
  S.SWORDFISH,
  S.SKYSCRAPER,
  S.KITE,
  S.COLORING,
  S.ER,
]);
export const AREA_SINGLES = new Set<Technique>([S.SCAN, S.HIDDEN_SINGLE]);
export const FOUR_SPOT_TAPS = new Set<Technique>([S.XWING, S.SKYSCRAPER, S.KITE, S.WWING]);

export const logicOrder: readonly Technique[] = [
  S.NAKED_SINGLE,
  S.HIDDEN_SINGLE,
  S.POINTING,
  S.BOXLINE,
  S.NAKED_SUBSET,
  S.HIDDEN_SUBSET,
  S.XWING,
  S.SKYSCRAPER,
  S.KITE,
  S.ER,
  S.COLORING,
  S.SWORDFISH,
  S.XYWING,
  S.WWING,
  S.XYZWING,
];

// Difficulty rank of each technique id; used to decide which tools a position may assume.
export const techRank: Partial<Record<Technique, number>> = {
  [S.SCAN]: 1,
  [S.NAKED_SINGLE]: 1,
  [S.HIDDEN_SINGLE]: 1,
  [S.POINTING]: 2,
  [S.BOXLINE]: 2,
  [S.NAKED_SUBSET]: 3,
  [S.HIDDEN_SUBSET]: 4,
  [S.XWING]: 5,
  [S.SKYSCRAPER]: 5.5,
  [S.KITE]: 5.6,
  [S.ER]: 5.7,
  [S.COLORING]: 5.8,
  [S.SWORDFISH]: 6,
  [S.XYWING]: 7,
  [S.WWING]: 7.2,
  [S.XYZWING]: 7.5,
};
export const toolsUpTo = (t: Technique) => logicOrder.filter((x) => techRank[x]! <= techRank[t]!);
// Skill map sections, easiest first: the main path. Lesson ids index T. Basics teaches solving before note styles
// (owner, 12/9, audit E4): Scanning, Full notes, Elimination, then the singles.
export const GROUPS: [string, string, Technique[]][] = [
  ['Basics', 'Fill the easy squares', [S.SCAN, S.NOTES, S.ELIM, S.NAKED_SINGLE, S.HIDDEN_SINGLE]],
  ['Intermediate', 'Patterns in the notes', [S.NAKED_SUBSET, S.HIDDEN_SUBSET, S.POINTING, S.BOXLINE]],
  // Advanced was half the course with no checkpoint (L3): one digit's patterns first, then chains, fish and wings
  ['Advanced', 'One number across the board', [S.STRONG, S.XWING, S.SKYSCRAPER, S.KITE, S.ER]],
  ['Expert', 'Chains, fish and wings', [S.COLORING, S.SWORDFISH, S.XYWING, S.XYZWING, S.WWING]],
  ['Final step', 'Everything on one board', [S.TOGETHER]],
];
// Corner and Center notes: "Another way to take notes", an optional side branch of Basics (owner, 12/9, audit E4).
// It opens after Scanning (Corner, then Center) and blocks nothing: no main skill, level or Up next waits on it.
export const SIDE_BRANCH = {
  level: 0,
  // review 4 C14: named for what it teaches (was "Another way to take notes")
  name: 'Corner and center notes',
  after: S.SCAN as Technique,
  skills: [S.CORNER, S.CENTER] as Technique[],
};
export const isSide = (t: Technique) => SIDE_BRANCH.skills.includes(t);
// The main path's skills in order (Next skill and Up next follow it).
export const MAIN = GROUPS.flatMap((g) => g[2]);
// Every skill, as the path lists them: the main path with the side branch after its level.
export const ORDER: Technique[] = GROUPS.flatMap((g, k) =>
  k === SIDE_BRANCH.level ? [...g[2], ...SIDE_BRANCH.skills] : g[2],
);
// The live app's order (Corner and Center after Scanning). What a lesson may assume goes by it, unchanged: the tools
// an Apply puzzle uses, whether Use it tidies notes, and the coach's "earlier lesson" lines (applyTools, selfTidy).
export const RANK_ORDER: readonly Technique[] = [
  S.SCAN,
  S.CORNER,
  S.CENTER,
  S.NOTES,
  S.ELIM,
  S.NAKED_SINGLE,
  S.HIDDEN_SINGLE,
  ...MAIN.slice(5),
];
export const rank = (t: Technique) => RANK_ORDER.indexOf(t);
// Skills an Apply puzzle may use: the solving techniques taught at or before t (in the live app's order).
export const applyTools = (t: Technique) => logicOrder.filter((x) => rank(x) <= rank(t));
