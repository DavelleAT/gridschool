# src/ui: shared pieces

Components used by more than one screen. Each is `Name.tsx` plus `Name.css` with classes prefixed by the
component (`.tabbar-tab`, `.icon-btn`, `.screen-header-title`); never bare `.title`, `.status`, `.link`.
All colors, sizes, corners, shadows and timings come from `src/styles/tokens.css` variables.

The look is the approved mock's; its rules are in DESIGN.md (the clean-design folder). Green is seen or done, pink is
open: what comes next. Squares are sudoku; round things are for your thumb. No check marks: done is a filled square.

Run `npm run dev` and open `/gridschool/?ui` to see every piece in every state, light and dark (`?tokens` shows the
tokens). Buttons and links: `Button`/`LinkButton` (main, quiet, line), `IconButton`, `TextLink`, `.ui-word-btn`.
Frame: `TabBar`, `ScreenHeader` (its h1 is `#screen-title` and takes focus on navigation), `BrandTop`, `StageTop`.
Lists: `OutlineList` + `CheckRow`/`SwitchRow`/`LinkRow`. Choices: `Switch`, `Segmented`, `OptionTiles`, `PictureTiles`. Progress:
`StepMarkers`, `LevelRow`, `Parts`/`PartSquare`, `ProgressBar`. Pictures: `icons`, `SkillPic`, `Logo`. Over the page:
`Dialog`, `Toast` (+ `ToastProvider`, `useToast`), `AnswerPanel`. The board: `board/Board`
(its rules in `boardLogic.ts`: what clashes, which numbers open their eyes and never more than two, the beams),
`board/NumberPad` and `board/Tools` (`PuzzlePad` holds both). A whole puzzle screen: `stage/Stage`, `StageSide` (the
words and the pad), `SolvedStage`. Helpers: `motion.ts`, `sound.ts`, `haptics.ts`, `feedback.ts`; `.enter-row`,
`.enter-box` and `.enter-col` (styles/base.css) make a page's squares arrive.

`Chip`, `StickerCard`, `HeroCard`, `Card`, `CoachCard`, `FinishedCard`, `Banner` and `HintRow` are older layouts in the
new colors; each goes when its screen's round replaces it.

Colors that change with the theme are tokens, not `[data-theme=dark] .x` rules, so a light pane inside a dark page
stays light. Props are plain: the board takes 81 numbers (0 = empty) and notes as arrays.
