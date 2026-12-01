# Audit of the original app (before rebuild)

Run with `tests/audit-original.mjs` + `tests/audit-probe.mjs` (Playwright, 1280px and 390px) and an engine check of every catalog board.

## Crashes / broken state
1. **Stale localStorage crashes the app.** Saved progress with a different shape (e.g. from an older build) throws `Cannot read properties of undefined (reading 'attempts')` and the page renders blank. No version key, no migration.
2. Free-play coach says "I can't find a logical move" whenever the player has entered a wrong-but-legal digit, instead of pointing at the mistake.

## Drill content
3. **Board reuse.** Only 2–6 distinct source puzzles per technique for Scanning, Pencil marks, Naked singles, Hidden singles and Elimination (e.g. all 12 Naked-single drills come from 2 puzzles). 18 solution grids are shared across different techniques.
4. Only 2 "no move here" boards per technique, and the two "Putting it together" no-move boards each contain 4 moves of the technique they're scored against.
5. Two Pencil-mark "no move" boards contain an empty cell with zero notes (impossible position).
6. Many scanning/pencil boards have 53–54 empty cells (almost blank) while others are near-solved; few look like real mid-solve positions.
7. Apply positions: Naked-singles Apply has 14 simultaneous moves (no focus); several Apply boards don't actually require the technique.

## Teaching quality
8. Learn stage is mostly "tap the pattern, read the engine's sentence". No step-by-step doing with targeted correction; hint text comes straight from engine templates.
9. User-facing text still built from engine reason strings with `R3C5`-style labels in places (free-play "Why?", hints).
10. "Explain it" drills for every elimination technique (and Pencil marks/Elimination) show **no ghost digit or target cell** – only 3 of 13 techniques mark the specific move.
11. Wrong answer options are generic and obviously different in tone/length from the right one; same 4 options reused for every board of a technique.
12. Wrong answers get a sentence but no highlight of what was missed.
13. Scanning highlights the whole unit instead of the blocking digits.

## Locking / navigation
14. Review: "Start mixed review" is disabled until you've done a drill. Technique choices in review only list techniques you've already attempted.
15. Skill map statuses read "Ready to learn" (not Not started / Learning / Mastered); "We recommend Scanning first" shows on every lesson regardless of real prerequisite.

## Interaction / layout
16. Elimination drills require tapping a cell then a tiny row of note buttons; on phone the note pad buttons are narrow.
17. Review has no large technique buttons.
18. Legend sometimes lists "Key cells" when none are visible.
19. Every click rebuilds the page markup string and diffs the whole DOM; animations (`pop`) replay on unrelated clicks.
20. Lesson title is 54px+ on drill screens, pushing the board below the fold on phone.
