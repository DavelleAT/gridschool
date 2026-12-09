# src/engine: the learning engine (step 2)

Empty until step 2. Port of the old app's engine to TypeScript: puzzles, techniques, hints, lessons, mastery rules
(including the 3-wrong-digit rule) and Today's three. Same answers as today's engine, proven by tests that run
both on the same inputs (old app: `js/core/engine.js`, `js/core/curriculum.js`, `js/teach/*`, `js/model/*`).

Rules: pure TypeScript, no React, no DOM, no storage. Screens call it; it never calls them. Unit tests sit next to
the code as `*.test.ts` (Vitest, `npm test`).
