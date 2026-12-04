# tools

Scripts that build the puzzle data and the icons. They load the app's own solver from `js/engine.js` (through `engine.mjs`), so what they make is checked by the same code the app runs.

**Never edit `js/data.js` by hand.** It is written by `inject-catalog.mjs` and `inject-play.mjs` from the JSON files in this folder. Change the JSON or the generators, then inject.

## Build order

Run from the repo root. Runtimes are rough and the generators are random, so each run can differ.

1. `node tools/build-catalog.mjs [minutes] [skills]`
   Lesson, drill, "no move" and Apply boards for every technique, into `catalog.json`. Time-boxed: default 12 minutes. Pass skill numbers (for example `20,21`) to fill only those.
2. `node tools/build-apply.mjs [minutes] [poolFile]`
   The Apply puzzles for the pattern skills (each needs its own technique at least twice). Time-boxed: default 30 minutes. Keeps a pool of candidates between runs and writes the best 5 per skill into `catalog.json` once every skill has 5.
3. `node tools/build-marks.mjs [seed]`
   Boards for Corner marks and Center marks. Seconds to a minute.
4. `node tools/build-spot-boards.mjs`
   Spot practice boards (the rewound and fast-forwarded drill boards), into `spot-boards.json`. A few minutes; each skill runs in its own process.
5. `node tools/inject-catalog.mjs`
   Writes `catalog.json` and `spot-boards.json` into `js/data.js` (between the `CATALOG` markers). Instant.
6. `node tools/build-play.mjs [minutes] [poolFile]`
   The Play library, 40 puzzles per difficulty, into `play-puzzles.json`. Time-boxed: default 30 minutes.
7. `node tools/inject-play.mjs`
   Writes `play-puzzles.json` into `js/data.js` (the `playLibrary` line). Instant.

Then run `npm run test:data` to verify.

Not every run needs every step: for one skill, run step 1 (or 3) for it, then 4 and 5. Play only changes when you rebuild step 6.

## Other files

- `engine.mjs`: loads `js/engine.js` for the tools and tests.
- `make-icons.mjs`: renders `icons/*.png` (uses Playwright). `node tools/make-icons.mjs`
- `make-og.mjs`: renders `icons/og.png`, the link preview image. `node tools/make-og.mjs`
- `catalog.json`, `spot-boards.json`, `play-puzzles.json`: the sources that get injected into `js/data.js`.
