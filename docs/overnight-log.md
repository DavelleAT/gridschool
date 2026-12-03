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

## Stopped: usage limit
- Usage limit hit while Round 3b was being built. I stopped the builder; its unfinished changes are saved in `git stash` ("Round 3b partial work"), not committed. learning-v2 is clean at the last tested commit.
- Done: Round 1 (live), Apply puzzles, Round 2a + review fixes, desktop number pad (all on learning-v2, tested).
- Left: Round 3b (app side of Apply), a review of the number pad + 3b, Round 2b (why / how-to-find / looks-like-it frames), Round 4 mock-up.
