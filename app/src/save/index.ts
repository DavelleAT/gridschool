// The save module's public face. Screens import from here (src/save), never from the files inside.
export { useSave, useSettings, useSaveActions, useSaveStatus, getSaveStore } from './hooks';
export { SaveStore } from './store';
export type {
  BlockReason,
  Recipe,
  RestoreCheck,
  RestoreResult,
  RestoreVerify,
  SaveStatus,
  SaveStoreOptions,
} from './store';
export type { WriterState } from './writer';
export type { StorageAdapter } from './storage';
export { localStorageAdapter, memoryAdapter } from './storage';
export { DEFAULT_SETTINGS, LESSON_COUNT, readPlayGame, playGameKey, hasNoProgress } from './model';
export { RESTORE_MESSAGES } from './backup';
export type { ProgressSummary } from './backup';
export {
  accuracy,
  didToday,
  kindStreak,
  markIntro,
  markPractice,
  markWelcomed,
  masteredOf,
  recordSolve,
  setPlayGame,
  skillStatus,
  startOver,
  updateLesson,
  weekStrip,
  markShapesTip,
} from './actions';
export { LESSON_IDS, isLessonId } from './ids';
export { localDay } from './legacy';
export type * from './types';
