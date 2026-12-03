# Gridschool: making it a better learning tool

Written 2026-12-02 after two passes over sudoku.coach. First I went through the campaign map, the Hidden Single lesson, Practice and the Skyscraper write-up. Then an independent reviewer read about 20 Learn write-ups, stepped through the X-Wing and Y-Wing lessons, played a campaign puzzle and the hint ladder, and compared all of it with Gridschool. We take how they teach, not their lessons, wording or look.

## What makes their teaching work
- **Every pattern lesson shows why it works, on the board.** "It'll be like this… or like this" (two outcomes drawn as big digits), then "suppose the erased note were true: this row is left with no home for the digit".
- **Focus.** Everything outside the area under discussion is greyed. Early steps strip the board to one digit.
- **It teaches how to search,** not only what the pattern is. Y-Wing fades solved squares, then squares with more than two notes, and scans what's left. It also shows a "false alarm": a valid pattern that erases nothing.
- **Counter-examples:** "this looks like it, but isn't", and "allowed / not allowed".
- **Links between skills:** XYZ-Wing as "Y-Wing minus one restriction", a Swordfish shrinking into an X-Wing, a hidden pair turning into a naked pair.
- **The same outline every time:** what you need first, a one-line definition, how it works, why it works, "In short" (with colour chips that match the board), turned around, examples.
- **Lots of real solving:** 9 puzzles, then a boss puzzle, then endless, per skill.

## What we already do better (keep)
- Checked, interactive steps: you tap the pattern and erase the notes, and every tap is checked. Their lessons are read-only and their practice is self-graded.
- Wrong-tap feedback that explains the mistake. Theirs just turns a wrong digit red.
- Plain wording. Theirs needs chain jargon ("AIC", "bi-local") before Skyscraper.
- Spaced review and a mastery measure. Skills are open to everyone, not locked.

## Plan

### Round 1: bugs, live as soon as tests pass
1. Find and "Is there one?" prompts say the pattern must erase a note. A tapped pattern that erases nothing gets "That's a pointing pair, but it erases nothing here." Check "no move" boards for such patterns and reword their answers to match.
2. Hints:
   - Never blank: hint 2 currently shows an empty "Hint 2 of 3" on "No" boards, which gives the answer away.
   - No automatic hint on "What's next?" questions, because it names the answer.
3. Small slips:
   - the Hidden singles wrong-tap message names the digit
   - Simple Colouring finds don't say which digit to follow
   - "a 8" / "a X-Wing" (a vs an)
   - "pairs, then pointing" in the wrong order
   - Swordfish squares called "corners"
   - the XY-Wing hint outlines only the pivot's box

### Round 2: walkthroughs that teach (branch, screenshots before going live)
4. Walkthroughs start paused; you press Next. Autoplay stays available.
5. Dim the board outside each step's focus. The first frame shows only the chosen digit's notes.
6. **Why frames** for every pattern skill: two (or three) "if it's this… or this…" frames with pencilled digits, then "if this note were true, this area breaks".
7. **How to find it** frames: fade what can't be part of the pattern, then scan. Add one "erases nothing, doesn't count" frame.
8. One "looks like it, isn't" frame per pattern skill.
9. Closing frames: one-sentence "In short" with colour chips, then "how this relates to <the skill it builds on>".
10. Hidden singles walkthrough shows the blocking digits, as Scanning does.
11. Split long captions; one idea per step. No step cap.

### Round 3: Apply that feels like a real solve
12. From Pointing onward, an Apply puzzle needs the new skill **several times** (2–3 separate uses, not one move then a chain of singles) **and earlier skills** along the way. Singles alone still get stuck. Puzzles start earlier in the solve (more empty squares). Scanning to Elimination keep singles-only puzzles. Up to 5 per skill. Mastered = mastery round plus 3 Apply puzzles solved.
   - User report (2026-12-02): today, one use of the technique turns the rest into a chain of singles, because the notes are given and tidy themselves.
12a. **Notes in Apply** (agreed with the user):
   - Notes are filled in at the start.
   - From Elimination onward, you tidy notes yourself after each placement: nothing tidies itself.
   - A gentle nudge instead of a lock. If you go to place a digit that an out-of-date note made look possible, or you ask for a hint while notes are out of date, the coach says so and outlines those notes. It never tidies them for you.
   - No "tidy for me" switch.
13. A correct "No" on a spot question outlines the nearest near-miss and says why it fails.

### Desktop number pad (user picked option A, 2026-12-02)
15. On desktop (900px and wider) the 1–9 pad moves beside the board: a 3x3 pad between the board and the coach card, with Place/Erase (Notes/Erase/Undo in Play) on top. Applies to Play, Apply and drill place/erase steps. Phone layout unchanged. Keyboard 1–9 keeps working.

### Round 4: spot practice (new mode)
14. A stream of boards per skill, every tap checked. Level 1 is late-game with only the digit's notes, level 2 has all notes, level 3 is earlier in the game. It moves up after a few right in a row.
   - Agreed 2026-12-03: a "Spot practice" tab after Learn/Drill/Apply. Boards come from the existing ones made new-looking by relabelling digits, swapping rows/columns within bands/stacks, turning and flipping. About 1 in 4 has no pattern.
   - A board counts only if right first time with no hint. A wrong answer or Skip resets the streak, never the level.
   - After 3 in a row it moves up on its own, with a small card and a "Stay on this level" link.
   - Doesn't count toward mastery; the best level shows on the lesson page.
   - Built 2026-12-03 (branch spot-practice). Skills: naked and hidden singles plus every pattern skill; not Scanning (its boards ask about one row, column or box, not the whole board), Pencil marks, Elimination, Strong links or Putting it together. Every board asks "Is there one?": tap its squares and Check, or tap No, so the prompt never gives the answer away. Level 1: the later half of the drill and lesson boards; skills about one digit (hidden singles, pointing, box/line, X-Wing, Swordfish, Skyscraper, Kite, Colouring) show only that digit's notes, the others show all notes. Level 3: patterns met while tracing the skill's Apply solves, kept only when the board is at least as early as a typical level-2 board, topped up with the drill boards that have the most empty squares (singles may still be on a level-3 board). A hint means the board doesn't count but doesn't reset the streak; Show me resets it like Skip. Tested by tests/spot-stream.mjs.
   - Review fixes 2026-12-03: levels made distinct. Level 3 is now boards rewound offline (tools/build-spot-boards.mjs): solved squares blanked, their notes back, while the skill's move stays the only one; topped up with other skills' boards rewound and Apply puzzles played forward. About 8 more empty squares than level 2 (hidden singles 5), at least 15 pattern boards (hidden singles 13) and 5 without per skill. Skills that show every note (naked singles, naked/hidden groups, XY-Wing, XYZ-Wing) get a real level 1: the same boards fast-forwarded (squares filled in, singles they leave filled, no single left), about 10 fewer empty squares; their levels read late in the game, mid-game, earlier in the game. Level-up copy says what changes for each skill; the answer stays on screen with the level-up card under it. A board answered before a reload comes back answered (also on the level-up card), so it can't count twice or get stuck not counting. The prompt stays after answering, so nothing moves. The best level is a small "Best / Level 2" badge after the stage tabs on every tab (hidden before level 2, but its space kept), and To master shows on Learn too, so the tabs never move between tabs. "Right!" for a right Yes or No, "Not quite." for a wrong one; level-1 Where to look names the digit showing.

### Not now
A campaign tree with locked chapters, boss puzzles, endless mode, stars, variants, candidate helpers (auto-fill notes).

## How the work runs
- **Bug fixes (Round 1)** go live after the full `npm test` passes; check the live site each time.
- **Visible changes (Rounds 2–4)** go on a separate branch, with phone and desktop screenshots for review before going live.
- **One builder agent edits the app (`index.html`, `css/`, `js/`) at a time,** and an independent reviewer agent checks each round. Each round is its own commit.
