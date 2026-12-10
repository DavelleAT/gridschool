# tools

Scripts that build the puzzle data. They load the app's own solver from `js/core/engine.js` (through `engine.mjs`), so what they make is checked by the same code the app runs.

**Never edit `js/data.js` by hand.** It is written by `inject-catalog.mjs` and `inject-play.mjs` from the JSON files in this folder. Change the JSON or the generators, then inject.

## Build order

Run from the repo root. Runtimes are rough and the generators are random, so each run can differ.

1. `node tools/build-catalog.mjs [minutes] [skills]`
   Lesson, drill and "no move" boards for every technique, plus Apply boards for the skills it handles, into `catalog.json`. Only the skills with a yes-or-no Practice question (Full notes, Elimination, Putting it together, Strong links) have "no move" boards. Some pools keep a mix (naked and hidden groups: about 6 pairs, 6 triples, 2 quads; Putting it together: two boards at most per technique): a board over its share is replaced in place. It skips the two marks lessons (Corner marks and Center marks; step 3 rebuilds both) and leaves the W-Wing and Empty Rectangle Apply boards to step 2. Time-boxed: default 12 minutes. Pass skill numbers (for example `20,21`) to fill only those.
2. `node tools/build-apply.mjs [minutes] [poolFile]`
   The Apply puzzles for the pattern skills (each needs its own technique at least twice). Time-boxed: default 30 minutes. Keeps a pool of candidates between runs and writes 5 per skill into `catalog.json` once every skill has 5. If time runs out it can write fewer than 5 for a skill (it prints a NOTE), and a skill that never finds a second use falls back to puzzles with one use of the technique.
3. `node tools/build-marks.mjs [seed]`
   Boards for Corner marks and Center marks, into `catalog.json`. Seconds to a minute.
   Then `node tools/build-watch.mjs [minutes]`: the extra Watch boards for the two group lessons (a real triple and quad each, the naked triple with no square holding all three digits), into `catalog.json` as `watch`. Seconds; default limit 6 minutes. Rerun it after step 1 if step 1 remade those lessons, so no grid is shared.
4. `node tools/build-spot-boards.mjs`
   Spot practice boards (the rewound and fast-forwarded drill boards), into `spot-boards.json`. A few minutes; each skill runs in its own process. `node tools/build-spot-boards.mjs 5,6` remakes only those skills' lists. When it finishes it runs `inject-catalog.mjs` itself.
5. `node tools/inject-catalog.mjs`
   Writes `catalog.json` and `spot-boards.json` into `js/data.js` (between the `CATALOG` markers). Instant. Run it by hand after steps 1 to 3 (step 4 already does).
6. `node tools/build-play.mjs [minutes] [poolFile]`
   Candidates for the Play library into `play-puzzles.json`, aiming for 40 puzzles per difficulty (a target; a level can come up short and the script prints a NOTE). Time-boxed: default 30 minutes. This does not change the app.
7. `node tools/inject-play.mjs`
   Writes `play-puzzles.json` into `js/data.js` (the `playLibrary` line). This is the step that updates the shipped Play library. Instant.

Then run `npm run test:data` to verify.

Not every run needs every step. For one skill, run step 1 (or 3) for it, then 4 (which injects). To update the shipped Play library, run step 7 (`inject-play.mjs`) after regenerating candidates in step 6.

## Other files

- `engine.mjs`: loads the classic scripts in `js/core/` for tools and tests.
- The icons are not built here. `icons/favicon.svg` and `icons/mark.svg` are the logo's source (21a, pen-and-paper box with a violet highlighter on the found 7); the PNG app icons, apple-touch icon, maskable icon and favicon-32 were exported from it, and the link preview `icons/og-v2.png` from the vision-2 share mock. (The old `make-icons.mjs` and `make-og.mjs` drew the retired sticker grid over these files, so they are gone.)
- `catalog.json`, `spot-boards.json`, `play-puzzles.json`: the sources that get injected into `js/data.js`.
