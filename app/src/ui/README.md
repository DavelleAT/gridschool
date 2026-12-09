# src/ui: shared pieces

Components used by more than one screen. Each is `Name.tsx` plus `Name.css` with classes prefixed by the
component (`.tabbar-tab`, `.icon-btn`, `.screen-header-title`); never bare `.title`, `.status`, `.link`.
All colors, sizes, radii, lips and timings come from `src/styles/tokens.css` variables.

Now: `TabBar` (pill under 900px, rail at 900px+), `Backdrop` (peeking shapes per screen), `ScreenHeader` (one
header shape on every screen; its h1 is `#screen-title` and takes focus on navigation), `IconButton`, `icons`,
`Placeholder` (delete once every screen is real).

Step 4 (the UI kit; see every piece in every state at `?ui`, light and dark): `Button`/`LinkButton`, `Chip`,
`TextLink`, `Switch`, `Segmented`, `OptionTiles`, `StickerCard`, `HeroCard`, `Card`, `CoachCard`, `FinishedCard`,
`Banner`, `OutlineList` + `CheckRow`/`SwitchRow`/`LinkRow`, `ProgressBar`, `StepBar`, `PathNode`, `AnswerPanel`,
`HintRow`, `Toast` (+ `ToastProvider`, `useToast`), `Dialog`, `board/Board`, `board/NumberPad`, `board/ToolRow` +
`PlayTools`, `pip/Pip`, and the helpers `motion.ts`, `sound.ts`, `haptics.ts`, `feedback.ts`. Colors that change
with the theme are tokens (`--btn-grape-bg`, `--key-shadow`, ...), not `[data-theme=dark] .x` rules, so a light
pane inside a dark page stays light. Props are plain: the board takes 81 digits (0 = empty) and notes as arrays.
Full list: rebuild/STEP4-REPORT.md in the review folder.
