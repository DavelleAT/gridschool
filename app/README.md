# Gridschool, the new app (the rebuild)

React 19 + TypeScript (strict) + Vite 8. Built to `app/dist` with base `/gridschool/`: since the switch (plan step 8)
this is the app at https://davelleat.github.io/gridschool/. The old app's files at the repo root stay as they were
(tag `legacy-v55` is what a rollback publishes). `public/next/` retires the old /next/ preview. Full setup notes:
gridschool-review/rebuild/STEP1-REPORT.md; the switch: gridschool-review/rebuild/SWITCH-RUNBOOK.md.

```sh
cd app && npm ci
npm run dev          # http://localhost:5173/gridschool/   (design tokens: ...?tokens)
npm run typecheck    # tsc -b, strict
npm run lint         # ESLint (strict, type-checked) + Prettier check;  npm run format fixes formatting
npm test             # Vitest (src/**/*.test.ts[x])
npm run e2e          # build, then Playwright: 402x874 + 1280x800, Chromium + WebKit
npm run check        # all of the above
npm run shots -- <out dir> [D-blend shots dir]   # screenshots (+ side-by-side sheets)
```

Layout: `src/shell` (App frame, router, theme, service worker registration), `src/screens` (one file per screen),
`src/ui` (shared pieces), `src/styles` (tokens.css, fonts, base, contrast math), `src/engine` (step 2),
`src/save` (step 3), `src/dev` (tokens page), `build` (service worker template + plugin), `e2e` (Playwright).
