# Gridschool redesign: the design system

Branch `DavelleAT/redesign`. Today vs new, light and dark, at three sizes: open `comparison.html` (the shots are in `mock/`, made by `mock/shots.mjs`; `mock/build-comparison.mjs` rebuilds the page).

## What changed, in one breath

The same app and the same layouts, on a new visual system. Every size in `css/app.css` now comes from one set of scales. Day mode has punchier stickers and a deeper ink. Night mode is rebuilt: it uses the same bright stickers as day mode, with near-black outlines and hard shadows, on a deep violet page. Titles and buttons are set in Rubik, a heavier rounded display face; reading text and the board stay in Atkinson Hyperlegible. The 22 skill icons follow one set of drawing rules. Right and wrong squares carry a shape, not only a color. Finishing, mastering and empty pages get small sticker art.

I kept the page layouts, the copy and the phone question dock as they are. They are tuned and tested for the owner's phone (the pinned bar, the docked keys, boards that fit above them), and a new look shouldn't cost any of that.

## Tokens

All tokens are at the top of `css/app.css`. Night overrides only colors, under `[data-theme=dark]`.

### Spacing: 9 steps on a 4px grid

| Token | px | Use |
|---|---|---|
| `--sp-1` | 2 | hairline nudges |
| `--sp-2` | 4 | inside chips, between a pill's parts |
| `--sp-3` | 8 | between related items, icon to text |
| `--sp-4` | 12 | inside small cards, between keys |
| `--sp-5` | 16 | card padding, phone page edge |
| `--sp-6` | 20 | roomy card padding |
| `--sp-7` | 24 | between groups |
| `--sp-8` | 32 | between sections |
| `--sp-9` | 48 | big breaks (laptop) |

Before: 40 different values from 1 to 94px. Every plain padding, margin and gap from 2 to 48px now uses a step (600 values moved). Ties went to the multiple of 8 (6 became 8, 10 became 8, 14 became 16). Larger numbers that reserve room for the pinned bar or the safe area (56 to 94px) are measurements, not rhythm, so they stay as they are.

### Type: 9 sizes, two fluid display sizes

| Token | px | Use |
|---|---|---|
| `--fs-1` | 12 | eyebrows, legend, tiny labels |
| `--fs-2` | 13 | captions, notes under a row |
| `--fs-3` | 15 | body (the default) |
| `--fs-4` | 17 | lead text, walkthrough captions, inputs (16 or more stops iPhone zoom) |
| `--fs-5` | 20 | card titles, the phone lesson title |
| `--fs-6` | 22 | sheet titles, number keys |
| `--fs-7` | 28 | section titles |
| `--fs-8` | 36 | page titles on phones |
| `--fs-9` | 46 | big numbers |
| `--fs-display` | 30 to 46 | page titles, fluid |
| `--fs-hero` | 38 to 72 | the welcome line on laptops, fluid |

Before: 31 fixed sizes, including half pixels (11.5, 12.5, 13.5, 14.5). Board digits and notes are still fitted to the square (they scale with the board), so they are not on this list. Line heights: 1.1 to 1.2 for display, 1.4 to 1.55 for reading.

Weights: Atkinson 400 / 700 / 800; Rubik 700 (buttons, eyebrows) and 900 (titles). The twelve `font-weight: 900` rules that rendered as 800 are now 800, and real 900 comes from Rubik.

### Corners, outlines, depth

| Token | Value | Use |
|---|---|---|
| `--r-1` | 4px | legend chips, logo dots |
| `--r-2` | 8px | board squares, small keys |
| `--r-3` | 14px | buttons, small cards, icon tiles |
| `--r-4` | 20px | cards, sheets |
| `--r-pill` | 999px | pills, the nav |
| `--bw-1` | 1px | grid lines, dividers |
| `--bw-2` | 2px | chips, keys, small parts |
| `--bw-3` | 3px | cards, buttons, title stickers, rings |
| `--lift-1` | 2px | chips, small stickers |
| `--lift-2` | 4px | cards, buttons (`--shadow`) |
| `--lift-3` | 6px | hover lift, celebration |

Before: 26 corner radii and outlines of 1, 1.5, 2, 2.5 and 3px. The main sticker outline went from 2.5 to 3px: it is the bolder look, and it renders as a whole pixel. Shadows are always a hard offset in the ink color (`--drop`), never blurred.

Icons: `--icon-stroke: 2.2` for line icons on a 24px grid, `--glyph-stroke: 3` for chevrons, ticks and arrows. Skill icons draw at 2 on their 24px grid.

Motion: `--t-press` 120ms (a press), `--t-state` 220ms (a change), `--t-party` 450ms (celebrations only). Every animation stays off under reduced motion.

### Fonts

- **Rubik** (OFL, `fonts/rubik-latin.woff2`, 35 KB, weights 300 to 900) for titles, buttons, the brand, eyebrows and big numbers. It has the rounded corners and the weight of a sticker, and it goes to 900, where Atkinson stops at 800.
- **Atkinson Hyperlegible Next** (as before) for reading text and every digit on the board: legibility wins where people read and count.
- Both are embedded in `css/app.css` as data URLs, as Atkinson already was. A font file linked from CSS is blocked when the app runs from `file://`, and embedding keeps it working offline with no change to `sw.js`. The woff2 and its license (`fonts/OFL-Rubik.txt`) sit in `fonts/` as the source.

## Color

### Day

| Token | Hex | Role |
|---|---|---|
| `--bg` | #fff2de | page (warm paper) |
| `--paper` | #fffaf2 | cards, board squares |
| `--ink` | #1d1433 | text, outlines, shadows |
| `--muted` | #564c6d | secondary text |
| `--accent` | #5a3ff0 | main button (white label), rings |
| `--accentInk` | #4a2fd6 | your digits, purple text |
| `--key` | #ffd23f | gold key squares |
| `--cut` / `--cutInk` / `--cutbg` | #e5243b / #b3122a / #ffd6dc | wrong: ring / text / fill |
| `--answer` / `--answerInk` | #a8f0c6 / #0a6436 | right square |
| `--notes` | #4d4466 | pencil notes |
| `--c0`…`--c5` | #ff5c5c #ff9a2e #ffd23f #3ccf5e #2f9bff #a487ff | stickers: coral, orange, yellow, green, blue, purple |

### Night

| Token | Hex | Role |
|---|---|---|
| `--bg` | #18132d | page: deep violet, never black |
| `--paper` | #262041 | cards, board squares (one step up) |
| `--raise` | #332c51 | raised parts (two steps up) |
| `--ink` | #f6f2ff | text |
| `--muted` | #c0bdda | secondary text |
| `--edge` / `--drop` | #030109 | outlines and hard shadows: still ink, still dark |
| `--accent` | #a98dff | main button (near-black label) |
| `--accentInk` | #c4b2ff | purple text |
| `--onSticker` | #120c22 | text on every sticker fill |
| `--cutInk` / `--cutbg` | #ff9aa2 / #4d1d33 | wrong text / fill |
| `--entered` | #8fd0ff | your digits |
| `--notes` | #cdc7e6 | pencil notes |
| `--heavy` | #8580a8 | board box lines |
| `--c0`…`--c5` | #ff6b6b #ffa13d #ffd23f #47d86a #46a8ff #a98dff | the same bright stickers as day |

A solid sticker card at night (Continue, a lesson's question card, the answer panel, the coach, Mastered, Spot's level-up, the backup check) is "a piece of day": inside it, paper, ink, muted and the main button take their day values (`#f7f2ff`, `#120c22`, `#3a3152`, and the day purple button), so chips and second buttons are light paper with dark text, as in day mode. A board on such a card keeps its night colors.

### Measured contrast

WCAG 2 ratios, computed from the hex values (mixed tints resolved in sRGB, as the browser does). Text needs 4.5:1; large text and parts of controls need 3:1. Every pair below passes; the lowest text pair is 5.24:1.

| Theme | Text or part | On | Hex | Ratio | Needs | Where |
|---|---|---|---|---|---|---|
| Day | ink | bg | #1d1433 on #fff2de | 15.84 | 4.5:1 | all text |
| Day | muted | bg | #564c6d on #fff2de | 7.17 | 4.5:1 | secondary text |
| Day | ink | paper | #1d1433 on #fffaf2 | 16.84 | 4.5:1 | all text |
| Day | muted | paper | #564c6d on #fffaf2 | 7.62 | 4.5:1 | secondary text |
| Day | ink | hero | #1d1433 on #ffe0ad | 13.76 | 4.5:1 | hero card |
| Day | ink | c0 | #1d1433 on #ff5c5c | 5.78 | 4.5:1 | text on sticker fills and solid cards |
| Day | ink | c1 | #1d1433 on #ff9a2e | 8.26 | 4.5:1 | text on sticker fills and solid cards |
| Day | ink | c2 | #1d1433 on #ffd23f | 12.12 | 4.5:1 | text on sticker fills and solid cards |
| Day | ink | c3 | #1d1433 on #3ccf5e | 8.56 | 4.5:1 | text on sticker fills and solid cards |
| Day | ink | c4 | #1d1433 on #2f9bff | 6.04 | 4.5:1 | text on sticker fills and solid cards |
| Day | ink | c5 | #1d1433 on #a487ff | 6.24 | 4.5:1 | text on sticker fills and solid cards |
| Day | accentText | accent | #ffffff on #5a3ff0 | 6.17 | 4.5:1 | main button label |
| Day | entered (accentInk) | paper | #4a2fd6 on #fffaf2 | 7.57 | 4.5:1 | your digits on the board |
| Day | entered (accentInk) | key | #4a2fd6 on #ffd23f | 5.45 | 4.5:1 | your digits on the board |
| Day | entered (accentInk) | sel | #4a2fd6 on #ffe490 | 6.28 | 4.5:1 | your digits on the board |
| Day | entered (accentInk) | match | #4a2fd6 on #e4d7f6 | 5.75 | 4.5:1 | your digits on the board |
| Day | entered (accentInk) | peer | #4a2fd6 on #fff0c7 | 6.95 | 4.5:1 | your digits on the board |
| Day | entered (accentInk) | boxTint | #4a2fd6 on #e0ecf4 | 6.55 | 4.5:1 | your digits on the board |
| Day | notes | paper | #4d4466 on #fffaf2 | 8.66 | 4.5:1 | pencil notes |
| Day | notes | key | #4d4466 on #ffd23f | 6.23 | 4.5:1 | pencil notes |
| Day | notes | sel | #4d4466 on #ffe490 | 7.18 | 4.5:1 | pencil notes |
| Day | notes | match | #4d4466 on #e4d7f6 | 6.58 | 4.5:1 | pencil notes |
| Day | notes | peer | #4d4466 on #fff0c7 | 7.94 | 4.5:1 | pencil notes |
| Day | notes | boxTint | #4d4466 on #e0ecf4 | 7.49 | 4.5:1 | pencil notes |
| Day | cutInk | paper | #b3122a on #fffaf2 | 6.65 | 4.5:1 | wrong digits, crossed-out notes |
| Day | cutInk | cutbg | #b3122a on #ffd6dc | 5.24 | 4.5:1 | wrong digits, crossed-out notes |
| Day | answerInk | answer | #0a6436 on #a8f0c6 | 5.52 | 4.5:1 | right square |
| Day | cut (ring) | paper | #e5243b on #fffaf2 | 4.35 | 3:1 | wrong-square ring (UI) |
| Day | accent (ring) | paper | #5a3ff0 on #fffaf2 | 5.94 | 3:1 | picked-square ring (UI) |
| Day | ink (outline) | paper | #1d1433 on #fffaf2 | 16.84 | 3:1 | sticker outlines (UI) |
| Night | ink | bg | #f6f2ff on #18132d | 16.30 | 4.5:1 | all text |
| Night | muted | bg | #c0bdda on #18132d | 9.86 | 4.5:1 | secondary text |
| Night | ink | paper | #f6f2ff on #262041 | 13.96 | 4.5:1 | all text |
| Night | muted | paper | #c0bdda on #262041 | 8.45 | 4.5:1 | secondary text |
| Night | ink | raise | #f6f2ff on #332c51 | 11.77 | 4.5:1 | all text |
| Night | muted | raise | #c0bdda on #332c51 | 7.12 | 4.5:1 | secondary text |
| Night | onSticker | c0 | #120c22 on #ff6b6b | 6.87 | 4.5:1 | text on sticker fills and solid cards |
| Night | onSticker | c1 | #120c22 on #ffa13d | 9.46 | 4.5:1 | text on sticker fills and solid cards |
| Night | onSticker | c2 | #120c22 on #ffd23f | 13.20 | 4.5:1 | text on sticker fills and solid cards |
| Night | onSticker | c3 | #120c22 on #47d86a | 10.26 | 4.5:1 | text on sticker fills and solid cards |
| Night | onSticker | c4 | #120c22 on #46a8ff | 7.54 | 4.5:1 | text on sticker fills and solid cards |
| Night | onSticker | c5 | #120c22 on #a98dff | 7.21 | 4.5:1 | text on sticker fills and solid cards |
| Night | c0 fill | bg | #ff6b6b on #18132d | 6.47 | 3:1 | sticker fill against the page (UI) |
| Night | c1 fill | bg | #ffa13d on #18132d | 8.90 | 3:1 | sticker fill against the page (UI) |
| Night | c2 fill | bg | #ffd23f on #18132d | 12.43 | 3:1 | sticker fill against the page (UI) |
| Night | c3 fill | bg | #47d86a on #18132d | 9.66 | 3:1 | sticker fill against the page (UI) |
| Night | c4 fill | bg | #46a8ff on #18132d | 7.10 | 3:1 | sticker fill against the page (UI) |
| Night | c5 fill | bg | #a98dff on #18132d | 6.79 | 3:1 | sticker fill against the page (UI) |
| Night | onSticker | accent | #120c22 on #a98dff | 7.21 | 4.5:1 | main button label |
| Night | accentInk | paper | #c4b2ff on #262041 | 8.17 | 4.5:1 | purple text |
| Night | entered | paper | #8fd0ff on #262041 | 9.25 | 4.5:1 | your digits on the board |
| Night | entered | sel | #8fd0ff on #3f3478 | 6.40 | 4.5:1 | your digits on the board |
| Night | entered | match | #8fd0ff on #4a3b8c | 5.50 | 4.5:1 | your digits on the board |
| Night | entered | peer | #8fd0ff on #2f2858 | 8.07 | 4.5:1 | your digits on the board |
| Night | entered | boxTint | #8fd0ff on #2b2450 | 8.59 | 4.5:1 | your digits on the board |
| Night | notes | paper | #cdc7e6 on #262041 | 9.45 | 4.5:1 | pencil notes |
| Night | notes | sel | #cdc7e6 on #3f3478 | 6.54 | 4.5:1 | pencil notes |
| Night | notes | match | #cdc7e6 on #4a3b8c | 5.62 | 4.5:1 | pencil notes |
| Night | notes | peer | #cdc7e6 on #2f2858 | 8.25 | 4.5:1 | pencil notes |
| Night | notes | boxTint | #cdc7e6 on #2b2450 | 8.78 | 4.5:1 | pencil notes |
| Night | cutInk | paper | #ff9aa2 on #262041 | 7.61 | 4.5:1 | wrong digits, crossed-out notes |
| Night | cutInk | cutbg | #ff9aa2 on #4d1d33 | 6.75 | 4.5:1 | wrong digits, crossed-out notes |
| Night | ink | island paper | #120c22 on #f7f2ff | 17.34 | 4.5:1 | chips and second buttons on a solid card |
| Night | muted | island paper | #3a3152 on #f7f2ff | 10.97 | 4.5:1 | small text on a chip on a solid card |
| Night | heavy (box lines) | paper | #8580a8 on #262041 | 4.14 | 3:1 | board box lines (UI) |
| Night | selRing (c2) | paper | #ffd23f on #262041 | 10.65 | 3:1 | selected-square ring (UI) |
| Night | accent (ring) | paper | #a98dff on #262041 | 5.82 | 3:1 | picked-square ring (UI) |
| Night | paper (card) | bg | #262041 on #18132d | 1.17 | 1:1 | card vs page: the outline and shadow carry the edge |

Not in the table, and why that's fine: night cards are only 1.17:1 against the page on fill alone, so their edge comes from the 3px near-black outline and the hard shadow (the same way day cards rely on their ink outline). Disabled keys and Play's finished digits are exempt from contrast rules, and they keep a dashed outline as a second cue.

## Choices, and why

1. **Night uses the same stickers as day.** The old night theme turned big cards into navy slabs with a 7px colored strip, softened every sticker by about 30% chroma, and drew grey outlines. That is why it read as flat: the color was there, just muted and in thin lines. Now every component is the same in both themes and only tokens change. Bright fills with near-black text measure 6.7 to 12.9:1, so they are readable and lively, and the near-black outline keeps the cut-sticker edge.
2. **Outlines and shadows stay dark at night.** Grey outlines on bright fills looked muddy (the B mock's problem). A near-black ink outline on a sticker reads crisp on a deep violet page, and it is the same object in both themes: ink edges, a hard shadow. The page is a lighter violet (#18132d, not black), so the dark outline and shadow still separate from it.
3. **Comfort at night.** The page and most surfaces stay dark; color comes in stickers, buttons, icon tiles and one solid card per screen. Large bright areas are capped at that one card, following Apple's guidance about bright objects on very dark pages.
4. **Purple.** Purple stays the main button in day and night, and the "look here" color on the board. On a night sticker card the button takes the day purple, so it never sits purple on purple (the Mastered card of an Advanced skill is purple).
5. **Display type.** Rubik 900 for titles gives the "bolder" the owner asked for without changing the reading face. Rubik is a little wider than Atkinson, so a few places were resized to keep their lines: the phone lesson title is 20px (it was 22, and "Hidden pairs, triples & quads" still fits on one line), the welcome line is sized to the screen width so it is always two lines, and the sheet titles are 22px.
6. **No gradients**, as before. The dotted paper texture stays; it is part of the brand.

## Icons

One set of rules for the 22 skill icons (`js/lessons.js`, `ICON`) and the UI icons:

- 24px grid, everything inside 3 to 21 (2px of air on each side).
- A round 2px stroke on skill icons, 2.2 on UI line icons, 3 on small glyphs (chevrons, ticks, arrows), all through `--icon-stroke` and `--glyph-stroke`. Before, strokes ran from 1.6 to 3.6.
- Outer frames have 4px corners and inner shapes 1.5px. Before: 1, 1.5, 2, 3 and 3.5.
- **A filled shape always means the key square** (the single, the pair, the pivot, the X-Wing's corners). XY-Wing's pivot is now filled like XYZ-Wing's; its wings are open circles.
- The four skills that were all "a rounded square with something inside" now each have their own outline:
  - Naked singles: a square's notes, all gone but one big dot (no frame).
  - Naked pairs: a pill with two dots (was a box).
  - Corner marks and Center marks: the framed square with small digits (unchanged idea, now drawn at the same stroke as the rest; before they used 1.7 and 1.6).
  - Empty Rectangle: a dashed frame (the empty part) crossed by one solid row and column.
- Pointing gets an arrowhead on its line, so it no longer looks like Box/line.

## Board states without color

- **Right square**: a tick in its top-right corner, in the answer ink.
- **Wrong square**: a cross in the same place, in the wrong ink. Wrong digits and crossed-out notes now use the darker `--cutInk` (6.65:1 on paper; the old red text was 3.99:1).
- **Floor and roof** (Skyscraper, Two-String Kite), the two roles that were only orange vs green: the floor has a bar along its bottom, the roof (and the Kite's ends) a bar along its top. The legend chips and the chips in walkthrough captions carry the same bars, so the key matches the board.

## Art

Built from the app's own pieces: flat sticker colors, ink outlines, a hard shadow, no new characters, no remote files. Art only appears at moments that earn it, never on a question screen (there, the board is the picture).

- **Mastered**: the skill's own icon as a die-cut sticker (a paper rim, a tilt, a hard shadow) with a green tick badge, slapped on with a short bounce (off under reduced motion). It replaces the plain tick box.
- **Finish cards** (Play's Solved!, Use it solved, a clean Practice round): a small cluster of stickers on each side of the title (a star, dots, a square, a squiggle), popping in once.
- **Empty pages** ("No puzzle here yet", "Nothing to practice yet"): an empty sticker sheet with one dashed slot and a sticker peeling up.
- **Welcome**: unchanged layout; the title stickers, digit stickers and the demo board pick up the new type, outlines and colors.

## The board comes first on phones

The owner found the board shrinking to about 60–70% of the width on question screens (Erase notes, Spot practice). Each question piece was a reasonable size, but stacked together they squeezed the board, the thing you're actually reading. The rule now, on every phone question screen (Practice, the number keys, Erase notes, warm-ups, Spot practice, Keep sharp):

- **The board keeps at least 90% of the content width.** `qFit` in `js/screens.js` may shave up to 10% to get everything onto the first screen, never more (it used to shave up to 30%, down to 240px).
- **The rest gets tighter.**
  - The step header loses the "Builds on" line (still on the lesson's other screens) and the skill's sticker is one size down (17px).
  - The question card has less padding, and the step pill runs into the first line of the question.
  - Spot practice and Keep sharp put the title and the three level-up dots on one row, with the question under them. The step pill ("Spot practice · Level 1") and "Get 3 right in a row to level up." are still there for screen readers, and the dots keep the sentence as their tooltip, but they're not shown on a phone.
  - The color key is one 12px line under the board.
  - The docked keys tray is slimmer.
  - The bar's buttons are 44px tall (taps stay 44px).
- **When it still doesn't fit, the page scrolls a little** rather than shrinking the board. This happens with the number keys or Erase keys docked at 390×664, and on most question screens at 320×568. Room kept under the docked keys and bar means nothing ends up behind them.

| Screen | 402×760 before → after | 390×664 before → after | 320×568 before → after |
|---|---|---|---|
| Practice | 90% → 100% | 79% → 93% | 86% → 90% |
| Practice, number keys | 70% → 97% | 70% → 90% | 83% → 90% |
| Erase notes | 70% → 90% | 70% → 90% | 83% → 90% |
| Warm-up | 70% → 100% | 70% → 90% | 83% → 90% |
| Spot practice | 74% → 100% | 70% → 91% | 83% → 91% |
| Keep sharp | 98% → 100% | 87% → 98% | 87% → 100% |

Board width as a share of the content width, measured. `tests/board-size.mjs` (now part of `npm test`) checks every row of this table in light and dark: the board keeps at least 90%; scrolled to the end, the board and its key sit clear of the docked keys and bar; and nothing scrolls sideways. Run against today's app, it fails 33 of its 114 checks.

## Tests changed on purpose

Four changes:

- **The browser bar color** (`theme color` in `tests/e2e.mjs`) checked the old navy and cream (`#181c32`, `#fff6e9`). It now checks the new backgrounds (`#18132d` night, `#fff2de` day), which the app, `index.html` and the manifest now use.
- **Two short-phone checks in `tests/round2-fixes.mjs`** asked the board to shrink until it fit above the bar: 26px squares at 320×568, and "Builds on" shown on taller phones. The owner's new rule (the board keeps 90% and the page may scroll a little) replaces that. They now check 28px squares at 320, the board ending clear of the bar once scrolled, at least 90% of the width at 390×740, 390×720, 375×667 and 320×568, and "Builds on" stepping aside on every phone question screen. The arrow-key focus check and the no-stray-breakpoints check are unchanged.
- **A new test, `tests/board-size.mjs`**, measures the board on phone question screens (see "The board comes first on phones").

Everything else still passes unchanged: the redesign keeps the layouts, the copy and the behavior the tests pin down. Several checks caught real problems along the way and were fixed in the CSS, not the tests:

- The walkthrough caption reserved room for 14px padding; it is now `2 × --sp-5`.
- Rubik is wider than Atkinson, so the phone lesson title, the welcome line, the sheet titles and the header at 320px and at 200% zoom were resized to keep their lines and fit (see Choices, 5).
- The Play toast is 13px so "Auto-notes only erases notes you can prove." stays on one line at 375px.
- The Play setup card at 390×844 lost 8px of padding to fit without scrolling.

One check reads differently now and is worth knowing: the Play finish card test asks for "no confetti dots" (it looks for classes with `sticker` in them). The new sticker cluster beside "Solved!" is drawn art, not the old confetti dots, so the check still passes. If the owner meant "nothing decorative on the finish card", that cluster is a two-line removal in `js/play.js`.

## Left open

- **Welcome art.** The welcome screen keeps its own title stickers and digit stickers; I didn't add a separate scene, because on a 402×760 phone it would push the two buttons below the fold, which the owner doesn't accept.
- **A sticker collection on the skill map** (the mastered skill's icon as a die-cut sticker on its tile) is not done: the skill map tests pin a clean icon with the green tick in the status slot. It would be the natural next step after the Mastered sticker.
- **iOS Increase Contrast.** Not tuned separately. The night outlines are already near-black and every text pair is over 5:1, so it should hold, but it hasn't been checked on a device.
- **Laptop layouts** are unchanged apart from the new type, colors and spacing steps.
- **Spacing ties.** Moving to a 4px grid rounded 6px and 10px gaps to 8px. Dense phone layouts were checked by the test suite at 320, 375, 390 and 402 wide; a few still feel a touch roomier than before, which I think reads better, but it is a judgement call.
