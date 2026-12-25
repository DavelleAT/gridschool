# src/screens: one file per screen

Each screen is a default-exported component, lazy-loaded through `src/shell/screens.ts` (title,
whether the tab bar shows). Routes are hash routes from `src/shell/router.ts`: `#/today`, `#/learn`, `#/play`,
`#/settings`, `#/type` (typing in a puzzle), `#/from/<code>` (a puzzle's link), with extra parts in `route.rest` (`#/learn/skill-3` gives `['skill-3']`). To add a screen: add its
id to `SCREENS`, a row in `SCREEN_DEFS`, and the component here. Start every screen with `<ScreenHeader>`.
