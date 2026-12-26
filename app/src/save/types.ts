// Every shape the save module reads and writes. Two families:
//  - Legacy*: the live app's save as it stores it (version 7, lessons keyed by id). Backup codes carry this shape,
//    and at the switch the new app keeps writing it to the live key, so field names stay the live app's.
//  - SaveV1 and Settings: the new app's own save (gsnext.save), grouped by what the screens need.

export type ThemePref = 'light' | 'dark' | 'auto';

// ---------------------------------------------------------------- lessons (skills)

export type LessonStage = 'learn' | 'drill' | 'apply' | 'spot' | 'done';

/** One answer that counts toward a skill: right or wrong, and when (ms since 1970). */
export interface Attempt {
  ok: boolean;
  time: number;
}

/** A Spot practice (or Keep sharp) board answered before a reload, so it shows answered again. */
export interface SpotAnswer {
  n: number;
  lv: 1 | 2 | 3;
  yes: 0 | 1 | null;
  sel: number[];
  st: 'right' | 'wrong' | 'shown' | 'open';
  correction?: true;
  hint: number;
  tries: number;
  counted: boolean;
  broke: boolean;
  up: 0 | 2 | 3;
  find?: true;
  h?: string;
}

export interface SpotProgress {
  level: 1 | 2 | 3;
  best: 1 | 2 | 3;
  streak: number;
  /** where the board stream is */
  n: number;
  prev: string;
  spent: number;
  /** boards right first time, no hint */
  got?: number;
  /** fastest board right first time, in seconds, at speed 1 (and every best kept before each speed had its own) */
  fast?: number;
  /** the same at speeds 2 and 3 */
  fast2?: number;
  fast3?: number;
  /** the last board shown, and where, so the other place doesn't show it again */
  seen?: { n: number; by: 'spot' | 'keep'; lv: 1 | 2 | 3; hint?: number };
  /** the last board whose first answer went into attempts */
  logged?: number;
  ans?: SpotAnswer;
}

/** One skill's progress. Field names are the live app's (see js/progress.js). */
export interface LessonProgress {
  stage: LessonStage;
  /** step in the warm-up */
  step: number;
  attempts: Attempt[];
  mastered: boolean;
  applied: boolean;
  passed: boolean;
  seen: boolean;
  /** recent practice boards, 'xwing:drill:4' */
  recent: string[];
  /** walkthrough seen to the end */
  learned?: true;
  /** a Practice round finished */
  drilled?: true;
  /** warm-up done */
  warm?: true;
  spot?: SpotProgress;
  watchFrame?: number;
  watchStep?: string;
  applyIdx?: number;
  /** Use it puzzles solved, one key per board */
  applyDone?: string[];
  /** the Mastered cheer has played */
  cheer?: true;
}

export interface KeepProgress {
  n: number;
  id: string;
  sn: number;
  streak: number;
  ans?: SpotAnswer & { id: string };
}

/** How many boards showed the "Tap its squares, then Check." line, per place. */
export interface HowCounts {
  spot: number;
  keep: number;
  drill: number;
}

export type StreakKind = 'lesson' | 'spot' | 'keep' | 'play';

/** The kind streak: the days practiced ('YYYY-MM-DD', local), and what was finished each day (Today's three). */
export interface Streak {
  days: string[];
  did: Record<string, StreakKind[]>;
}

export type IntroState = 'done' | 'skipped';

export type Where = 'home' | 'learn' | 'play' | 'lesson' | 'keep';

// ---------------------------------------------------------------- Play

export type PlayMode = 'coach' | 'free';
export type Level = 0 | 1 | 2 | 3;

/** Play's place: the difficulty and mode, puzzles started per difficulty (n), which one is open (cur, -1 none). */
export interface PlayProgress {
  level: Level;
  mode: PlayMode;
  n: number[];
  cur: number[];
  /** the press-and-hold tip has done its job */
  tip: boolean;
}

/** A board's state inside a saved game (the live app's game.data). Note fields are 81 bitmasks (bit d = digit d). */
export interface PlayBoardSave {
  b: number[];
  notes: number[];
  corner: number[];
  center: number[];
  removed: number[];
  proven: number[];
  mistakes: number;
  log: unknown[];
  hints: { tier: number }[];
  last: { cell: number; text: string } | null;
  reasons: Record<string, { cell: number; text: string }>;
  seen?: unknown[];
  /** when it was finished (ms) */
  finished?: number;
  /** the level's best time (seconds) before this puzzle was solved; null: none yet (P3) */
  was?: number | null;
}

/** A puzzle in progress, saved per difficulty under the session key 'play:<level>:<n>'. */
export interface PlayGameSave {
  data: PlayBoardSave;
  undo: PlayBoardSave[];
  redo: PlayBoardSave[];
  noteMode: boolean;
  markMode: 'corner' | 'center' | null;
  lastMark: 'corner' | 'center';
  /** the timer, in seconds */
  elapsed: number;
  uses: unknown[] | null;
  mode: PlayMode;
  paused: boolean;
  hint: number;
  /** the second each square's right number went in, 81 of them, -1 for none (engine/play.ts). An older version drops it */
  fills?: number[];
}

// ---------------------------------------------------------------- the live app's save

/** The live app's settings (progress.prefs). */
export interface LegacyPrefs {
  timer: boolean;
  mistakes: boolean;
  haptics: boolean;
  auto: boolean;
  match: boolean;
  peers: boolean;
  marks: boolean;
  motion: boolean;
  sound: boolean;
  bigText: boolean;
  shapes: boolean;
  /** Dim finished numbers, only when it's on: the old app never had it, and drops it when it saves */
  dimFinished?: true;
}

/** The live app's save as stored (localStorage 'stillgrid-training', version 7) and as its sanitize() leaves it. */
export interface LegacyStored {
  v: 7;
  theme: ThemePref;
  prefs: LegacyPrefs;
  play: PlayProgress;
  lessons: Record<string, LessonProgress>;
  days: string[];
  last: { id: string; up?: string } | null;
  /** unfinished things: Play games, Practice rounds, warm-ups, Use it puzzles. Kept as the live app keys them. */
  sessions: Record<string, unknown>;
  welcomed: boolean;
  folded: string[];
  keep: KeepProgress;
  how: HowCounts;
  where: Where;
  streak: Streak;
}

// ---------------------------------------------------------------- the new app's save

export type NoteStyle = 'full' | 'marks';
export type TextSize = 'default' | 'bigger';

/** One set for the whole app. */
export interface Settings {
  theme: ThemePref;
  sound: boolean;
  haptics: boolean;
  /** animations on; the phone's reduce-motion setting turns them off whatever this says */
  motion: boolean;
  /** wrong numbers flip and shake */
  showMistakes: boolean;
  /** a small shape on right and wrong squares */
  colorBlindShapes: boolean;
  /** pencil in every possible digit (full notes only) */
  autoNotes: boolean;
  showTimer: boolean;
  highlightMatching: boolean;
  highlightPeers: boolean;
  noteStyle: NoteStyle;
  textSize: TextSize;
  /** a number with all nine on the board is dimmed on the pad, and can't be pressed. Left out of the save: off */
  dimFinished?: boolean;
}

/** Play results the new app keeps (the live app kept none): per difficulty, puzzles solved and the best time. */
export interface Stats {
  solved: number[];
  /** seconds, null until one is solved */
  best: (number | null)[];
}

export type ImportSource = 'none' | 'stillgrid-training' | 'stillgrid-training-v1';

export interface SaveMeta {
  /** when this save was first made (ms) */
  createdAt: number;
  /** where the first run's progress came from */
  importedFrom: ImportSource;
  /** a fingerprint of the live save as imported, so the switch can tell if the live app was played on since */
  liveFingerprint: string;
}

/** The new app's save, gsnext.save. */
export interface SaveV1 {
  schema: 1;
  /** goes up by one on every write: newer wins across tabs (and, later, across devices) */
  rev: number;
  updatedAt: number;
  settings: Settings;
  learn: {
    lessons: Record<string, LessonProgress>;
    /** the last skill opened, and Up next */
    last: { id: string; up?: string } | null;
    /** skill map sections folded */
    folded: string[];
    keep: KeepProgress;
    how: HowCounts;
    /** unfinished Practice rounds, warm-ups and Use it puzzles, keyed as the live app keys them */
    sessions: Record<string, unknown>;
  };
  today: {
    /** the kind streak and, per day, what was finished (Today's three) */
    streak: Streak;
    /** the old practice-days list ('YYYY-MM-DD'), kept for the live app's sake */
    days: string[];
  };
  play: PlayProgress & {
    /** puzzles in progress, 'play:<level>:<n>' -> PlayGameSave (read them with readPlayGame) */
    games: Record<string, unknown>;
  };
  stats: Stats;
  app: {
    /** Welcome done */
    welcomed: boolean;
    where: Where;
    /** the beginner intro "How sudoku works": finished, or skipped with "I know the rules" (new; not in codes) */
    intro?: IntroState;
    /** the color-blind shapes setting was mentioned, at the first mistake shown (new; not in codes) */
    shapesTip?: true;
    /** the Sound switch was used, or shown on Solved: it's not shown there again (new; codes carry it as `soundMet`) */
    soundMet?: true;
  };
  meta: SaveMeta;
}
