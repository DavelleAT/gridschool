# Gridschool redesign: the design system

> **Vision 2, Round 1 (branch `DavelleAT/v2-build`).** The tokens, fonts, depth and motion below are the vision 2 foundation (spec: `gridschool-review/vision2/HANDOFF.md`). The sections after "Choices, and why" describe the earlier redesign and still hold for layouts; where they mention ink outlines, Rubik or hard down-right shadows, those are gone.

Branch `DavelleAT/redesign`. Today vs new, light and dark, at three sizes: open `comparison.html` (the shots are in `mock/`, made by `mock/shots.mjs`; `mock/build-comparison.mjs` rebuilds the page).

## What changed, in one breath

*(History, before vision 2.)* The same app and the same layouts, on a new visual system. Every size in `css/app.css` now comes from one set of scales. Day mode has punchier stickers and a deeper ink. Night mode is rebuilt: it uses the same bright stickers as day mode, with near-black outlines and hard shadows, on a deep violet page. Titles and buttons are set in Rubik, a heavier rounded display face; reading text and the board stay in Atkinson Hyperlegible. The 22 skill icons follow one set of drawing rules. Right and wrong squares carry a shape, not only a color. Finishing, mastering and empty pages get small sticker art.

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

*(History, before vision 2.)* Weights: Atkinson 400 / 700 / 800; Rubik 700 (buttons, eyebrows) and 900 (titles). The twelve `font-weight: 900` rules that rendered as 800 are now 800, and real 900 comes from Rubik.

### Corners, depth (vision 2)

| Token | Value | Use |
|---|---|---|
| `--r-1` | 4px | legend chips, logo dots |
| `--r-2` | 8px | board squares, small keys |
| `--r-3` | 14px | tools, icon buttons, small cards |
| `--r-key` | 15px | number keys |
| `--r-btn` | 18px | buttons |
| `--r-board` | 18px | the board |
| `--r-4` | 24px | cards, sheets |
| `--r-pill` | 999px | pills, the nav |
| `--bw-1..3` | 1 / 2 / 3px | grid lines; small parts; borders that keep their room |
| `--lift-1..3` | 2 / 4 / 6px | lip heights: chips and small tools; keys, tiles, rows; the board and hero |

- **No ink outlines.** `--edge` is `transparent`: every `border: … var(--edge)` keeps its width (so nothing moves) and shows the part's own fill. Anything a border used to *show* has its own color instead: the board's 3×3 box lines (2.5px `--bd-box`), the lesson path's connectors (`--line`, grape once reached) and step circles, radio rings and the backup box (`--hint-ink`, 3:1), dividers and the dock's top edge (`--line`), the Use it dots (hint-ink ring, the current one ringed in grape). `tests/board-size.mjs` checks the box lines at phone and laptop sizes, light and dark.
- **The page is plain** (`body { background: var(--bg) }`), no pattern; the header has no rainbow stripe. `tests/board-size.mjs` checks that the page has no background image.
- **Headings have no lip.** The lesson title keeps its level sticker until the Round 4 header; the Skill map title is plain ink.
- **Boards are plain white**: no checker tint (the old `.bx` tint and `--boxTint` are gone); the box lines carry the boxes.
- **Pressable things sit on a lip**, straight down, in their own shade: `box-shadow: 0 <lip> 0 var(--lip)`. `--lip` is set where each part gets its fill (`--c0-d` … `--c5-d`, `--grape-d` for the main button, `--sun-d`, `--line` for paper parts) and is registered with `@property … inherits: false`, so a card's lip never leaks into its children; anything that sets none falls back to `--line`. Buttons have a 5px lip, number keys 4px, rows and tiles 4px, small tools 2px, the board 6px in `--bd-box`.
- **Press:** every pressable part goes down onto its lip (`--lip-h`: down lip − 1px, lip to 1px) in `--t-press` (90ms, `--e-out`), back in `--t-release` (260ms, the spring). Buttons go `translateY(lip − 1px) scale(.985)` with a 1px lip; number keys `translateY(3px) scale(.96)`. `js/app.js` adds `.is-pressed` on `pointerdown` (iOS Safari doesn't run `:active` without a touch listener) and clears it on release, cancel and blur.
- **Cards are not pressable:** `--card-shadow` (day `0 2px 0 rgba(40,30,90,.07), 0 10px 24px -14px rgba(40,30,90,.38)`, night a darker one). Hover lifts are straight up, never diagonal.
- **Tilt** only on badges and stickers (level numbers, the streak and Spot badges, the play level tag, Mastered's sticker and tick, the welcome stickers). Titles, the Continue icon and the avatar sit straight.
- **Focus:** one 3px `--blue` ring, 3px outside, `:focus-visible` only (board squares draw it inside).

Icons: `--icon-stroke: 2.2` for line icons on a 24px grid, `--glyph-stroke: 3` for chevrons, ticks and arrows.

### Motion

| Token | Value | Use |
|---|---|---|
| `--t-press` | 90ms | press down (`--e-out` `cubic-bezier(.2,.8,.2,1)`) |
| `--t-release` | 260ms | spring back (`--e-spring` `cubic-bezier(.3,1.5,.5,1)`) |
| `--t-micro` | 160ms | color, note, selection |
| `--t-ui` | 240ms | tabs, toggles, dots (`--t-state` points here) |
| `--t-screen` / `--t-screen-out` | 340 / 160ms | screen in / out (`--e-in` `cubic-bezier(.4,0,1,1)` out) |
| `--t-teach` | 480ms | band sweep, line draw |
| `--t-panel` | 420ms | panel rise (spring) |
| `--t-shake` | 420ms | wrong shake |
| `--e-bounce` | `cubic-bezier(.34,1.9,.5,1)` | square and sticker pops (`--pop` points here) |
| `--t-party` | 450ms | celebrations |

**Reduced motion** comes from the phone's setting or the **Motion** switch in Settings (Appearance). `progress.prefs.motion` (default on; old saves load with it on). When the phone asks for less motion the switch shows off and can't be turned on. `reducedMotion()` in `js/app.js` reads both, so JS animations obey it, and `render()` puts `gs-still` on `<html>`, which turns off every CSS animation and transition, the same as the phone's media query.

### Fonts

- **Gabarito** (OFL, `fonts/gabarito-latin.woff2`, 34 KB, weights 400 to 900) for titles, buttons, labels, numbers, the board's digits and notes (`--font-display`). It has `× – ’ … ·` and the digits; the few glyphs it lacks (⌘, ✓, arrows) fall back to Atkinson.
- **Atkinson Hyperlegible Next** for every sentence (`--font-body`).
- Both are embedded in `css/app.css` as data URLs: a font file linked from CSS is blocked under `file://`, and embedding keeps them offline with nothing extra in `sw.js` (its `CACHE` is bumped so installed copies pick the new CSS up). The woff2 files and licenses (`fonts/OFL.txt`, `fonts/OFL-Gabarito.txt`) sit in `fonts/` as the source. Rubik is gone.

## Color (vision 2)

Light mode is pale lilac (`#f5f3fb` page, white cards, the board stays white; owner's pick over the warm paper, `gridschool-review/vision2/LILAC.md`). Seven stickers, day and night. Night lifts them a little to glow on violet; fills that carry white text keep the day blue and grape (`--blue-fill`, `--grape-fill`).

| Token | Day | Night | Shade (lip) | Text on it |
|---|---|---|---|---|
| `--sun` (`--c2`) | #ffcd2e | #ffd23f | #d9a400 | ink |
| `--grape` / `--grape-fill` (`--c5`) | #7b4cff | #9566ff marks / #7b4cff fills | #5530d1 | white |
| `--mint` (`--c3`) | #22c46c | #2fd47b | #139250 | ink |
| `--blue` / `--blue-fill` (`--c4`) | #2f6df6 | #4a82ff marks / #2f6df6 fills | #1a4cc2 | white |
| `--tomato` (`--c0`) | #ff5a47 | #ff6553 | #d43a29 | ink |
| `--tang` (`--c1`) | #ff9a1f | #ffa733 | #d27108 | ink |
| `--pink` | #ff6fb1 | #ff7cbb | #db4790 | ink |

`--c0`…`--c5` keep their old jobs (levels, stickers) and now point at the stickers above; `--c0-d`…`--c5-d` are their shades and `--on-c0`…`--on-c5` the text on each. A skill's level color comes with its text color (`lvColor(t)` and `lvOn(t)` in `js/lessons.js`, `--lv` and `--lv-on`), so the Mastered card, the lesson's title sticker and the level badges are white on blue and grape and ink on the rest. A level-colored card's main button is sun.

| Token | Day | Night |
|---|---|---|
| `--bg` | #f5f3fb (pale lilac, the owner's pick) | #15122c |
| `--surface` (`--paper`) | #ffffff | #241f4d |
| `--surface-2` (`--raise`) | #faf9fe | #2c2760 |
| `--line` (plain lips, dividers) | #dedaee | #3a3474 |
| `--ink` | #1c1838 | #f8f5ff |
| `--muted` | #635e80 | #b7b1df |
| `--hint-ink` (switch off, quiet marks) | #8d88a8 | #8b85bb |
| `--accent` (main button) | #7b4cff, white label | #7b4cff, white label |

Board (`--bd-*`; the old names `--grid`, `--heavy`, `--entered`, `--notes`, `--sel`, `--peer`, `--match` now point at these):

| Token | Day | Night |
|---|---|---|
| `--bd-bg` | #ffffff | #262152 |
| `--bd-line` | #dcd2ea | #3a3474 |
| `--bd-box` (box lines, outline, lip) | #2b2752 | #b4acf0 |
| `--bd-given` | #1c1838 | #f8f5ff |
| `--bd-mine` (your digits) | #1d55d8 | #7fa8ff |
| `--bd-note` | #5c5779 | #c4bfe8 |
| `--bd-sel` / ring | #ffe98a / #a87e00 | sun, ink digits / white |
| `--bd-peer` | #fff6cf | #332c5e |
| `--match` (matching digits) | #ece4ff | #3c2e7f |
| `--bd-cut-ink` (`--cutInk`) | #c8261a | #ff8a7d |

The rest of `--bd-*` (bands, key, ok and cut tints) are defined for Round 2's board states and not drawn yet.

A solid sticker card at night (Continue, Mastered, the answer panel, the coach…) is still "a piece of day" inside: paper, ink and muted take day values so chips and second buttons read as on paper.

### Measured contrast

WCAG 2 ratios from the hex values (bands mixed over the board as the browser does). Text needs 4.5:1; parts of controls 3:1. Every text pair passes; the lowest is 4.53:1 (white on the blue fill). An in-browser audit of every visible text element on Home, Practice (with and without the number keys), Right, Not quite, Play (and its coach), Settings, Mastered (blue and grape skills), Watch, Spot practice, Keep sharp and Welcome, light and dark at 402×874, finds none under the bar.

| Theme | Text or part | On | Hex | Ratio | Needs | Where |
|---|---|---|---|---|---|---|
| Day | ink | bg | #1c1838 on #f5f3fb | 15.44 | 4.5:1 | all text |
| Day | muted | bg | #635e80 on #f5f3fb | 5.55 | 4.5:1 | secondary text |
| Day | muted | surface | #635e80 on #ffffff | 6.10 | 4.5:1 | secondary text on cards |
| Day | ink | surface-2 | #1c1838 on #faf9fe | 16.20 | 4.5:1 | raised parts |
| Day | white | grape | #ffffff on #7b4cff | 4.86 | 4.5:1 | main button, Advanced fills |
| Day | white | blue | #ffffff on #2f6df6 | 4.53 | 4.5:1 | coach, Intermediate fills |
| Day | ink | mint | #1c1838 on #22c46c | 7.42 | 4.5:1 | Basics fills, right |
| Day | ink | sun | #1c1838 on #ffcd2e | 11.34 | 4.5:1 | selected, sun buttons |
| Day | ink | tang | #1c1838 on #ff9a1f | 8.00 | 4.5:1 | not quite, Keep sharp |
| Day | ink | tomato | #1c1838 on #ff5a47 | 5.50 | 4.5:1 | Final step fills |
| Day | ink | pink | #1c1838 on #ff6fb1 | 6.60 | 4.5:1 | celebration |
| Day | accentInk | surface | #5530d1 on #ffffff | 7.69 | 4.5:1 | purple text |
| Day | bd-given | bd-bg | #1c1838 on #ffffff | 16.97 | 4.5:1 | givens |
| Day | bd-mine | bd-bg | #1d55d8 on #ffffff | 6.28 | 4.5:1 | your digits |
| Day | bd-mine | bd-sel | #1d55d8 on #ffe98a | 5.17 | 4.5:1 | your digit, selected |
| Day | bd-mine | bd-peer | #1d55d8 on #fff6cf | 5.78 | 4.5:1 | your digit, peer |
| Day | bd-mine | key-tint | #1d55d8 on #ece4ff | 5.12 | 4.5:1 | your digit, matching |
| Day | bd-mine | band | #1d55d8 on #e4ecfe | 5.30 | 4.5:1 | your digit, area band |
| Day | ink | sun (key) | #1c1838 on #ffcd2e | 11.34 | 4.5:1 | any digit on a gold key square (your digits turn ink there) |
| Day | bd-note | bd-bg | #5c5779 on #ffffff | 6.79 | 4.5:1 | notes |
| Day | bd-note | bd-sel | #5c5779 on #ffe98a | 5.58 | 4.5:1 | notes, selected |
| Day | bd-note | sun (key) | #5c5779 on #ffcd2e | 4.53 | 4.5:1 | notes on a key square |
| Day | bd-note | band | #5c5779 on #e4ecfe | 5.73 | 4.5:1 | notes, area band |
| Day | bd-cut-ink | bd-bg | #c8261a on #ffffff | 5.60 | 4.5:1 | wrong digits, struck notes |
| Day | bd-cut-ink | cut-tint | #c8261a on #ffe3de | 4.61 | 4.5:1 | wrong digit on its tint |
| Day | answerInk | answer | #0a6436 on #bff0d4 | 5.76 | 4.5:1 | right square |
| Day | bd-box | bd-bg | #2b2752 on #ffffff | 13.86 | 3:1 | box lines, board outline (UI) |
| Day | bd-line | bd-bg | #dcd2ea on #ffffff | 1.45 | — | cell lines (quiet on purpose; box lines carry the grid) |
| Day | focus (blue) | bg | #2f6df6 on #f5f3fb | 4.12 | 3:1 | focus ring (UI) |
| Day | switch off (hint-ink) | surface | #8d88a8 on #ffffff | 3.38 | 3:1 | switch track (UI) |
| Day | sel ring | bd-bg | #a87e00 on #ffffff | 3.72 | 3:1 | selected-square ring (UI); the designer's #d9a400 measured 2.27, so it is one step darker |
| Night | ink | bg | #f8f5ff on #15122c | 16.88 | 4.5:1 | all text |
| Night | muted | bg | #b7b1df on #15122c | 8.98 | 4.5:1 | secondary text |
| Night | muted | surface | #b7b1df on #241f4d | 7.52 | 4.5:1 | secondary text on cards |
| Night | ink | surface-2 | #f8f5ff on #2c2760 | 12.45 | 4.5:1 | raised parts |
| Night | white | grape-fill | #ffffff on #7b4cff | 4.86 | 4.5:1 | main button, Advanced fills |
| Night | white | blue-fill | #ffffff on #2f6df6 | 4.53 | 4.5:1 | coach, Intermediate fills |
| Night | ink-fixed | mint | #1c1838 on #2fd47b | 8.75 | 4.5:1 | Basics fills, right |
| Night | ink-fixed | sun | #1c1838 on #ffd23f | 11.75 | 4.5:1 | selected square, sun buttons |
| Night | ink-fixed | tang | #1c1838 on #ffa733 | 8.75 | 4.5:1 | Keep sharp |
| Night | ink-fixed | tomato | #1c1838 on #ff6553 | 5.85 | 4.5:1 | Final step fills |
| Night | accentInk | surface | #c4b2ff on #241f4d | 8.10 | 4.5:1 | purple text |
| Night | bd-given | bd-bg | #f8f5ff on #262152 | 13.71 | 4.5:1 | givens |
| Night | bd-mine | bd-bg | #7fa8ff on #262152 | 6.29 | 4.5:1 | your digits |
| Night | bd-mine | bd-peer | #7fa8ff on #332c5e | 5.38 | 4.5:1 | your digit, peer |
| Night | bd-mine | match | #7fa8ff on #3c2e7f | 4.74 | 4.5:1 | your digit, matching digits (darker than the designer's #45348f, which measured 4.18) |
| Night | bd-mine | band | #7fa8ff on #303675 | 4.68 | 4.5:1 | your digit, area band |
| Night | ink-fixed | sun (sel) | #1c1838 on #ffd23f | 11.75 | 4.5:1 | any digit on the selected square |
| Night | bd-note | bd-bg | #c4bfe8 on #262152 | 8.42 | 4.5:1 | notes |
| Night | bd-note | match | #c4bfe8 on #3c2e7f | 6.33 | 4.5:1 | notes, matching digits |
| Night | bd-note | band | #c4bfe8 on #303675 | 6.26 | 4.5:1 | notes, area band |
| Night | bd-cut-ink | bd-bg | #ff8a7d on #262152 | 6.46 | 4.5:1 | wrong digits, struck notes |
| Night | bd-cut-ink | cut-tint | #ff8a7d on #5a2c48 | 4.86 | 4.5:1 | wrong digit on its tint |
| Night | bd-box | bd-bg | #b4acf0 on #262152 | 7.10 | 3:1 | box lines, board outline (UI) |
| Night | focus (blue) | bg | #4a82ff on #15122c | 5.13 | 3:1 | focus ring (UI) |
| Night | switch off (hint-ink) | surface | #8b85bb on #241f4d | 4.48 | 3:1 | switch track (UI) |
| Night | sel ring | sun | #ffffff on #ffd23f | 1.44 | — | white ring on the sun square (the fill itself is 12.6:1 on the board) |

Not in the table: the cell lines (#dcd2ea, 1.45:1) are quiet on purpose, as the designer drew them; the box lines and outline carry the grid at 13.9:1 (7.1:1 at night). Cards sit on the page by their soft shadow, not an outline (#ffffff on #f5f3fb is 1.10:1, so the day card shadow is a little stronger and more violet: `0 2px 0 rgba(40,30,90,.07), 0 10px 24px -14px rgba(40,30,90,.38)`). Disabled controls are exempt.


## Choices, and why

1. **Night uses the same stickers as day.** The old night theme turned big cards into navy slabs with a 7px colored strip, softened every sticker by about 30% chroma, and drew grey outlines. That is why it read as flat: the color was there, just muted and in thin lines. Now every component is the same in both themes and only tokens change. Bright fills with near-black text measure 6.7 to 12.9:1, so they are readable and lively, and the near-black outline keeps the cut-sticker edge.
2. *(History, before vision 2.)* **Outlines and shadows stay dark at night.** Grey outlines on bright fills looked muddy (the B mock's problem). A near-black ink outline on a sticker reads crisp on a deep violet page, and it is the same object in both themes: ink edges, a hard shadow. The page is a lighter violet (#18132d, not black), so the dark outline and shadow still separate from it.
3. **Comfort at night.** The page and most surfaces stay dark; color comes in stickers, buttons, icon tiles and one solid card per screen. Large bright areas are capped at that one card, following Apple's guidance about bright objects on very dark pages.
4. **Purple.** Purple stays the main button in day and night, and the "look here" color on the board. On a night sticker card the button takes the day purple, so it never sits purple on purple (the Mastered card of an Advanced skill is purple).
5. *(History, before vision 2.)* **Display type.** Rubik 900 for titles gives the "bolder" the owner asked for without changing the reading face. Rubik is a little wider than Atkinson, so a few places were resized to keep their lines: the phone lesson title is 20px (it was 22, and "Hidden pairs, triples & quads" still fits on one line), the welcome line is sized to the screen width so it is always two lines, and the sheet titles are 22px.
6. **No gradients and a plain page** (vision 2): the old dotted paper texture and the rainbow header stripe are gone.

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
- *(History, before vision 2.)* Rubik is wider than Atkinson, so the phone lesson title, the welcome line, the sheet titles and the header at 320px and at 200% zoom were resized to keep their lines and fit (see Choices, 5).
- The Play toast is 13px so "Auto-notes only erases notes you can prove." stays on one line at 375px.
- The Play setup card at 390×844 lost 8px of padding to fit without scrolling.

One check reads differently now and is worth knowing: the Play finish card test asks for "no confetti dots" (it looks for classes with `sticker` in them). The new sticker cluster beside "Solved!" is drawn art, not the old confetti dots, so the check still passes. If the owner meant "nothing decorative on the finish card", that cluster is a two-line removal in `js/play.js`.

## Left open

- **Welcome art.** The welcome screen keeps its own title stickers and digit stickers; I didn't add a separate scene, because on a 402×760 phone it would push the two buttons below the fold, which the owner doesn't accept.
- **A sticker collection on the skill map** (the mastered skill's icon as a die-cut sticker on its tile) is not done: the skill map tests pin a clean icon with the green tick in the status slot. It would be the natural next step after the Mastered sticker.
- **iOS Increase Contrast.** Not tuned separately. The night outlines are already near-black and every text pair is over 5:1, so it should hold, but it hasn't been checked on a device.
- **Laptop layouts** are unchanged apart from the new type, colors and spacing steps.
- **Spacing ties.** Moving to a 4px grid rounded 6px and 10px gaps to 8px. Dense phone layouts were checked by the test suite at 320, 375, 390 and 402 wide; a few still feel a touch roomier than before, which I think reads better, but it is a judgement call.
