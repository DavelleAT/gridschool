// Plain string ids the save needs, kept here so the save never depends on the engine or the lesson content.
// A test (legacy.test.ts) runs the live app's js/lessons.js and js/core/curriculum.js and checks these match.

/** Every skill (lesson), in the live app's catalog order (its T list). Saves key lessons by these ids. */
export const LESSON_IDS = [
  'scan',
  'notes',
  'nakedsingle',
  'hiddensingle',
  'elim',
  'nakedsubset',
  'hiddensubset',
  'pointing',
  'boxline',
  'xwing',
  'swordfish',
  'xywing',
  'together',
  'strong',
  'skyscraper',
  'kite',
  'colouring',
  'xyzwing',
  'corner',
  'center',
  'wwing',
  'er',
] as const;
export type LessonId = (typeof LESSON_IDS)[number];

/** Saves before v4 listed lessons by position, in this order. Never edit: it is how old saves are read. */
export const V3_ORDER: readonly string[] = [
  'scan',
  'notes',
  'nakedsingle',
  'hiddensingle',
  'elim',
  'nakedsubset',
  'hiddensubset',
  'pointing',
  'boxline',
  'xwing',
  'swordfish',
  'xywing',
  'together',
];

/** The skill map's sections (the live app's GROUPS names); `folded` keeps the ones a player folded. */
export const GROUP_NAMES: readonly string[] = ['Basics', 'Intermediate', 'Advanced', 'Final step'];

/** Play's four difficulties, by index (0 easy ... 3 hardest). */
export const PLAY_LEVELS = 4;

const LESSON_SET: ReadonlySet<string> = new Set(LESSON_IDS);
export const isLessonId = (x: unknown): x is LessonId => typeof x === 'string' && LESSON_SET.has(x);

/** The live app's saved keys. The new app may only READ these before the switch (plan step 8). */
export const LIVE_KEYS = {
  store: 'stillgrid-training',
  oldStore: 'stillgrid-training-v1',
  tab: 'gridschool-tab',
  tabRequest: 'gridschool-tab-request',
} as const;

/** Everything the new app writes starts with this. */
export const NEXT_PREFIX = 'gsnext.';
export const NEXT_KEYS = {
  save: 'gsnext.save',
  lastGood: 'gsnext.save.last-good',
  corrupt: 'gsnext.save.corrupt',
  /**
   * changes a tab couldn't save that lost to a newer write of the same board or puzzle, or that were made before a
   * Start over or a restore elsewhere: kept here (newest last, a few at most), never merged back in (Codex R1 #3, #5)
   */
  kept: 'gsnext.save.kept',
  /** step 1's theme key; still written as a mirror, because index.html reads it before first paint */
  theme: 'gsnext.theme',
  /** set once the switch migration has run (plan step 8) */
  switched: 'gsnext.switched',
  /**
   * After the switch: the fingerprint of the text this app last wrote to 'stillgrid-training' (or took from it). If
   * the live key holds something else, the live app wrote it (a rollback): its progress comes first.
   */
  liveSync: 'gsnext.live-sync',
  /**
   * After the switch: which save the old app's key holds, `{"f": its fingerprint, "rev": that save's rev}`, written when
   * that key takes a new copy. Recovery reads it to tell which copy is newer when the save is lost: the old app's key
   * (the spare's write was refused) or the spare (the old app's key's write was refused) (Codex re-review #5).
   */
  liveSyncRev: 'gsnext.live-sync.rev',
} as const;
