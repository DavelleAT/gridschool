# src/ui: shared pieces

Components used by more than one screen. Each is `Name.tsx` plus `Name.css` with classes prefixed by the
component (`.tabbar-tab`, `.icon-btn`, `.screen-header-title`); never bare `.title`, `.status`, `.link`.
All colors, sizes, radii, lips and timings come from `src/styles/tokens.css` variables.

`TabBar` (pill under 900px, rail at 900px+), `ScreenHeader` (one
header shape on every screen; its h1 is `#screen-title` and takes focus on navigation), `IconButton`, and `icons`.

Run `npm run dev` and open `/gridschool/?ui` to inspect light and dark examples of `Button`/`LinkButton`, `Chip`,
`TextLink`, `Switch`, `Segmented`, `OptionTiles`, `StickerCard`, `HeroCard`, `Card`, `CoachCard`, `FinishedCard`,
`Banner`, `OutlineList` + `CheckRow`/`SwitchRow`/`LinkRow`, `ProgressBar`, `StepBar`, `PathNode`, `AnswerPanel`,
`HintRow`, `Toast` (+ `ToastProvider`, `useToast`), `Dialog`, `board/Board`, `board/NumberPad`, `board/ToolRow` +
`PlayTools`, `pip/Pip`, and the helpers `motion.ts`, `sound.ts`, `haptics.ts`, `feedback.ts`. Colors that change
with the theme are tokens (`--btn-grape-bg`, `--key-shadow`, ...), not `[data-theme=dark] .x` rules, so a light
pane inside a dark page stays light. Props are plain: the board takes 81 digits (0 = empty) and notes as arrays.
