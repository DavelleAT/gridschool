# src/ui: shared pieces

Components used by more than one screen. Each is `Name.tsx` plus `Name.css` with classes prefixed by the
component (`.tabbar-tab`, `.icon-btn`, `.screen-header-title`); never bare `.title`, `.status`, `.link`.
All colors, sizes, radii, lips and timings come from `src/styles/tokens.css` variables.

Now: `TabBar` (pill under 900px, rail at 900px+), `Backdrop` (peeking shapes per screen), `ScreenHeader` (one
header shape on every screen; its h1 is `#screen-title` and takes focus on navigation), `IconButton`, `icons`,
`Placeholder` (delete once every screen is real). Step 4 adds the board, keys, cards, buttons, answer panels and
Pip (keep Pip peeking a little over the tab pill on Learn).
