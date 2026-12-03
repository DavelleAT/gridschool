# Overnight log (2026-12-02 → 03)

Plan: docs/learning-plan.md. Round 1 goes live on main; Rounds 2–4 go on branch `learning-v2` for morning review.

## Timeline
- Round 1 (audit bug fixes) builder started.
- Desktop side-numpad mock-ups started (user request: less mouse travel in Play/Apply). Three options, screenshots only, nothing shipped; You picked **A** (3x3 pad beside the board, Place/Erase on top, desktop only, phone unchanged). Built after Round 1 on `learning-v2`. Mock-up: scratchpad numpad/option-a.html.
- Round 1 built (local commit 1e975db, 1534 e2e checks pass). Independent review running.
- Round 3a started in parallel in a separate worktree (branch learning-v2-apply): generating new Apply puzzles (skill used 2+ times, plus an earlier pattern skill, 35-55 empty squares, 5 per skill).

## Decisions made without you
- Round 1: spot questions stop at the "Where to look" hint (no hint 2/3), since any area hint would give away yes or no.
- Apply puzzle notes start as plain candidates from the givens (nothing pre-erased), so the solve really starts at the start.

## Morning summary
