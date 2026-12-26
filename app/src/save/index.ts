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
export { DEFAULT_SETTINGS, readPlayGame, playGameKey, hasNoProgress } from './model';
export { RESTORE_MESSAGES } from './backup';
export type { ProgressSummary } from './backup';
export {
  didToday,
  finishIntro,
  kindStreak,
  markIntro,
  markPractice,
  markWelcomed,
  recordSolve,
  setPlayGame,
  startOver,
  updateLesson,
  markShapesTip,
  markSoundMet,
} from './actions';
export {
  offerSkill,
  readSkillPuzzle,
  recordSkillSolve,
  setSkillGame,
  skillCounts,
  skillOffered,
  skillPlaying,
  startSkillPuzzle,
  withoutSkillPuzzle,
} from './skillPuzzle';
export type { SkillPuzzleSave } from './skillPuzzle';
export { leaveMixRound, readMixHad, readMixRound, setMixHad, setMixRound } from './mix';
export {
  dropTry,
  friendSolves,
  keepFriendSolve,
  keepOwnSolve,
  markSentBack,
  ownSolve,
  puzzleKey,
  readDares,
  setDareName,
  solveId,
  wasDropped,
} from './dares';
export type { FriendSolve, OwnSolve } from './dares';
export { hadBoard, readSee, setTurn } from './see';
export type { SeeRecord, Turn } from './see';
export {
  MOST_OPEN,
  extraName,
  extraPlaying,
  extraToEnd,
  extrasSolved,
  openExtras,
  readExtra,
  readExtraName,
  readTyped,
  recordExtraSolve,
  setExtraGame,
  setExtraPlaying,
  setTyped,
  startExtra,
  withoutExtras,
} from './extraPuzzles';
export type { ExtraKind, ExtraPuzzle, NewExtra, TypedPuzzle } from './extraPuzzles';
export { quitExtra, quitLevel, quitSkill } from './quit';
export { LESSON_IDS } from './ids';
export { localDay } from './legacy';
export type * from './types';
