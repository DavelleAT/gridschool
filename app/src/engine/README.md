# Gridschool learning engine

Import from `src/engine/index.ts`. State transitions take their state, settings and clock as arguments. The screen owns selection, navigation, sound and animation. The save layer owns storage and records progress using the returned flags and snapshots.

| Area                | Entry points                                                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Board and solver    | `readBoard`, `candidates`, `encodeNotes`, `decodeNotes`, `findMoves`, `movesFor`, `trace`, `solutions`                                           |
| Curriculum and data | `S`, `ORDER`, `GROUPS`, `T`, `IDS`, `pool`, `loadPlayLibrary`                                                                                    |
| Watch               | `stepLesson`, `placeInLesson`, `walkthrough`, `walkthroughResume`, `TUT_SECS`                                                                    |
| Questions           | `buildLearnTask`, `buildDrillTask`, `spotQuestion`, `promptFor`, `boardView`, `readyToCheck`, `submitQuestion`, `questionHint`, `questionAnswer` |
| Practice            | `startPractice`, `nextPractice`, `shownTask`, `savePractice`, `resumePractice`, `saveWarmStep`, `resumeWarmStep`                                 |
| Use it              | `startUseIt`, `updateUseIt`, `submitUseItNotes`, `notesMultiAnswer`, `saveUseIt`, `useItPad`, `applyIndex`, `nextApplyIndex`                     |
| Progress            | `pathDone`, `lessonFinished`, `warmDone`, `applyNeed`, `applySolved`, `cleanRound`, `hintOnly`                                                   |
| Spot and Keep sharp | `startSpot`, `startKeep`, `checkSpot`, `hintSpot`, `nextSpot`, `skipSpot`, `stayAtSpotLevel`, `keepSkills`                                       |
| Play                | `playPuzzle`, `startPlay`, `playEnter`, `playHint`, `playHistory`, `savePlay`, `logicalNotes`, `playWhy`, `playHintsGiven`, `playStuckOn`        |

## Board contract

A board is an 81-entry row-major array. Zero means empty. Notes use one nine-bit mask per cell. `bit(digit)` produces the mask for digits 1 through 9, and `values(mask)` lists its digits. `Move.put` is a `[cell, digit]` pair or null. `Move.cut` is a list of those pairs. Feedback note IDs use `"cell:digit"`. Area indices run 0–8 for rows, 9–17 for columns and 18–26 for boxes.

`findMoves` returns individual engine moves in legacy order. `movesFor` merges erases that belong to one teaching pattern. `trace` copies its inputs and returns the end board, notes and steps. The low-level `apply` helper updates caller-owned board and note arrays in place.

## Connecting lesson screens

A `Question` holds the current board position and input fields such as `sel`, `digit`, `notes` and `choice`. Replace the question with the return value from `toggleSel`, `setQuestionCell`, `setDigit`, `toggleNote`, `toggleCut`, `chooseOption`, `chooseTechnique` or `chooseYesNo`, then pass it to `submitQuestion`. The collections are readonly and the setters return a new question for each accepted edit. The save helpers serialize them as arrays or masks. Use the returned question for feedback and state. `attempt` is present when a Practice question has a first result to log. `practiced` is present when a check was made, and its boolean says whether the board was completed. `boardView` gives the cells, notes, roles and labels to render. Read `hintRungs` or `maxHint` for the ladder and `hintText` after advancing it.

For Practice, replace `state.round.task` with the returned question before calling `nextPractice`. The state includes the recent boards and the number of Find instructions already shown. Persist `savePractice(state.round)` under `drillKey(t)`, along with the updated lesson and instruction count. `resumePractice` returns null for an incompatible round. Warm-up snapshots use the legacy question board hashes.

`startUseIt` returns a board solve, a Full notes question or an empty stage. Pass the current lesson progress to `updateUseIt` or `submitUseItNotes` to receive mastery changes. Every solve finishes a practice board. Up to three wrong digit entries count toward mastery. A fourth wrong digit leaves credit for the day only. Use it accepts the solution digit and permits erasing any displayed note. Play Auto-notes holds other proven cuts from the pattern and keeps them with undo. It clears them when the player removes or replaces a digit.

Await `walkthrough(t)` or `walkthroughResume(t, saved)` to load the selected lesson. Watch frames carry stable IDs, the original captions and the rendered board's data, with sets and maps represented as arrays. `walkthroughResume` recognizes numeric saves from v34. The fixture generator in `__parity__` reads the shipped classic scripts and regenerates the lessons that haven't moved to `steps/` (see `steps/README.md`) after a curriculum edit. Await `startPlay` when opening or resuming a puzzle. The Play library loads on demand, and moves and hints are synchronous after the game opens. Spot sources are built when a skill is opened. Spot and Keep sharp take an explicit clock, current lesson progress and a set of due skills. They return the next run and progress to persist.

For player-facing summaries, use `roundSummary`, `masteredSummary`, `useItIntro`, `useItSolvedSummary`, `spotStreakLine`, `keepStreakLine` and `spotStreakNote`.

The Vitest parity suite runs the legacy classic scripts in Node's VM alongside TypeScript. It also runs the numerical checks from the three legacy data verifiers against the TypeScript exports.
