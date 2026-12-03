# Overnight log (2026-12-02 → 03)

Plan: docs/learning-plan.md. Round 1 goes live on main; Rounds 2–4 go on branch `learning-v2` for morning review.

## Timeline
- Round 1 (audit bug fixes) builder started.
- Desktop side-numpad mock-ups started (user request: less mouse travel in Play/Apply). Three options, screenshots only, nothing shipped; You picked **A** (3x3 pad beside the board, Place/Erase on top, desktop only, phone unchanged). Built after Round 1 on `learning-v2`. Mock-up: scratchpad numpad/option-a.html.
- Round 1 built (local commit 1e975db, 1534 e2e checks pass). Independent review running.
- Round 1 review: ready apart from one should-fix (a partly right pick was told it erased nothing) and wording nits. Fixed; full tests 1524/0. **Round 1 is live** (ac8881a), checked on the live site.
- Branch `learning-v2` created from main for Rounds 2-4. Round 2a (paused start, dimming, digit-only first look, In short, how it connects, Hidden singles blockers) builder started.
- Round 3a done (branch learning-v2-apply, b2149fd): 5 new Apply puzzles for each of the 11 pattern skills; each uses the skill 2-3 times, mixes in earlier skills (except Pointing, which has none before it), 38-55 empty squares. ~53 min of generation. Swordfish needed a local search to find puzzles needing it twice.
- Round 2a built (ecf356e, e2e 1640/0). Review: 3 must-fix (Naked singles caption names row/column but only the box is in focus; Colouring "these squares" when one is erased; box tint looks like a highlight once dimmed), spacing should-fixes (chips wrapping alone, controls jumping as captions change height, caption below the fold at 1280x800), a few captions to reword. Queued for after the number pad build.
- Desktop number pad (option A) built (7b4875e, e2e 1646/0): 3x3 pad between board and coach card from 900px; Apply pad now fully visible at 1280x800; phone/tablet pixel-identical.
- Round 2a review fixes done (b123294, e2e 1722/0). On desktop the walkthrough caption and Back/Next now sit beside the board, and the board fits the window: nothing below the fold at 1280x800.
- Apply puzzles merged into learning-v2 (9cd2b2a, 481 boards verified). Round 3b builder started: Apply hints use earlier skills, new intro + puzzle switcher, notes you tidy yourself with a gentle nudge, mastery needs 3 Apply puzzles, near-miss on a correct No.
- Round 3a started in parallel in a separate worktree (branch learning-v2-apply): generating new Apply puzzles (skill used 2+ times, plus an earlier pattern skill, 35-55 empty squares, 5 per skill).

## Decisions made without you
- Round 1: spot questions stop at the "Where to look" hint (no hint 2/3), since any area hint would give away yes or no.
- Apply puzzle notes start as plain candidates from the givens (nothing pre-erased), so the solve really starts at the start.
- Number pad: top-aligned with the board (not centred as in the mock-up); pad tasks keep the column after Check so the feedback card doesn't jump.
- Known side effect: on a 390x844 phone, Naked pairs/Hidden pairs walkthroughs open with Next ~30px below the fold (taller caption + two-line "Builds on"). Accepted for now.
- Apply order within a skill: empties + 4 per non-single step (easier first), not empties alone.

## Morning summary

**Live on the site (main):** Round 1 bug fixes only (ac8881a). Everything else is on branch `learning-v2`, waiting for you. Nothing there is live.

**On `learning-v2` (all tested, last full run 1940 passed / 0 failed, 481 boards verified):**
1. **Walkthroughs that teach**
   - They start paused, with big Back/Next buttons. On desktop the caption and buttons sit beside the board, and everything fits at 1280x800.
   - Each step fades the board outside its focus. Single-digit skills open on that digit's notes only.
   - New "Either… or…" steps pencil in the possibilities. An "If this square were N…" step shows what would break.
   - A "Careful: this looks like it, but…" step appears where the board has one. Each skill closes with "In short" (colour chips), then how it connects to the skill it builds on.
   - Hidden singles now shows its blocking digits.
2. **Apply is a real solve**
   - 5 puzzles per pattern skill, 38-55 empty squares. Each uses the skill 2-3 times plus skills taught earlier on the map (never later ones).
   - Puzzle switcher ("Puzzle 2 of 5").
   - From Elimination on, you tidy notes yourself. The coach nudges you, never locks you out and never tidies for you.
   - Hints name the skill needed right now, even an earlier one, and point out out-of-date notes first.
   - Mastery = mastery round + 3 Apply puzzles, shown as "To master" chips.
3. **Near miss:** a correct "No" on a spot question outlines the closest look-alike and says why it doesn't count.
4. **Desktop number pad (your option A):** a 3x3 pad beside the board in Play, Apply and drills. Phone and tablet are unchanged.

**To try it:** `git checkout learning-v2`, then open index.html. Or look at the screenshots that opened in Chrome. To ship it: merge into main and push.

**Not done:**
- "How to find it" walkthrough steps (plan item 7).
- Spot practice (Round 4) is a mock-up only; see below.

**Spot practice (Round 4) mock-up:** a fourth "Spot practice" tab after Learn/Drill/Apply; a level pill ("Level 2 · all notes"); "2 in a row. 1 more to level up."; Hint / Skip this board; a short "Yes! Next board"; a small level-up card. Mock: scratchpad/spot/mock.html; screenshots are in the same folder. The board in it is illustrative.
Open questions for you:
1. Does a wrong tap end the streak, or only Skip and Hint?
2. Should level-up move up by itself, or offer "Keep going / Stay"?
3. Should Spot practice count toward "To master"?

**Small things you might want to decide:**
- On a 390px phone, the Naked pairs and Hidden pairs walkthroughs open with Next about 30px below the fold.
- The Pointing "How it works" card uses 5 as its example while the walkthrough uses 3.
- Skills that kept their 2 short Apply puzzles (Scanning to Elimination, Putting it together, Strong links) need 1 solved for mastery.
- The git stash "Round 3b partial work" is an abandoned attempt. It's safe to drop.

## Stopped: usage limit
- Usage limit hit while Round 3b was being built. I stopped the builder; its unfinished changes are saved in `git stash` ("Round 3b partial work"), not committed. learning-v2 is clean at the last tested commit.
- Done: Round 1 (live), Apply puzzles, Round 2a + review fixes, desktop number pad (all on learning-v2, tested).
- Left: Round 3b (app side of Apply), a review of the number pad + 3b, Round 2b (why / how-to-find / looks-like-it frames), Round 4 mock-up.
- 02:40 usage limit reset; Round 3b builder restarted fresh (the stopped attempt's diff stays in the stash, used only as reference).
- Round 3b built (5d5bb24, e2e 1872/0): Apply hints across earlier skills, new intro + "Puzzle 2 of 5" switcher with per-puzzle saves, notes you tidy yourself from Elimination on with an out-of-date-note nudge, mastery = mastery round + 3 Apply puzzles (1 for skills that kept 2 short puzzles), near-miss on a correct No.
- Found: the puzzle generator ranked skills by difficulty, not by skill map order, so Naked/Hidden groups puzzles needed Pointing/Box-line and some Skyscraper/Kite/Colouring puzzles needed X-Wing, all taught later. Decision: keep your skill map as is and regenerate those puzzles so each Apply only needs skills taught before it (map order). Builder running; reviewer for number pad + Round 3b running in parallel on its own copy.
- Review of number pad + 3b: logic solid, hints always real, never stuck (e2e 1874/0). Must-fix: hint says "only one note left" while the square still shows old notes; Apply side panel overflows at 900px. Should-fix: "gold 6" not visibly gold when selected; near-miss text doesn't name the digit; Apply board below the fold at 1280x800; "zero of three" wording. Queued after the map-order regeneration.
- Map-order Apply done (ab7e249, e2e 1874/0): new applyTools(t) follows the skill map. 13 puzzles replaced (Pointing 3, Box/line 4, Hidden groups 3, X-Wing 2, Skyscraper 1); the rest already fit. Every Apply intro now says "along with skills you already know". Round 3 review fixes builder started.
- Round 3 review fixes done (5d6dfb7, e2e 1888/0): hints point out the out-of-date notes a move depends on before describing it; no sideways scroll at 900px; gold digit really gold; near-miss names the digit; "To master" chips on the tab row and Apply/Drill boards fit at 1280x800; Apply keyboard arrows/N/Backspace; "Make the move" erases the notes its digit rules out.
- 04:00 Round 2b builder started (why frames with pencilled possibilities + "if this note were true", a look-alike frame where the board has one, how-to-find for X-Wing/XY-Wing if time). Time-boxed so there's room for a review and the morning summary.
- Round 2b done (c7e8fdc, e2e 1934/0): every pattern skill now has "Either… or…" steps with pencilled digits and an "If this square were N…" step showing what breaks; a look-alike step ("an X-Wing on 6 too, but it erases nothing") on 9 skills whose board has one. "How to find it" steps skipped for time. Independent review running.
- Round 2b review: every why/what-if/look-alike step is logically correct (e2e 1936/0). Should-fix: look-alike step breaks the flow into the erase step; "erases nothing" not checkable on the board; Skyscraper look-alike reuses the real squares; a few wordings; pencilled digits in coloured squares look like givens; 20 dots wrap at 390. 04:30 fix builder started (time-boxed).
- 05:01 Round 2b review fixes done (b2116f8, e2e 1940/0). Spot practice mock-up done. Night's work finished; heartbeat stopped.
