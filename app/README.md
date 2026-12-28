# Gridschool

React 19, strict TypeScript and Vite 8. Use Node 22.12 or later in the 22 series.
The build goes to `app/dist` and runs at `/gridschool/`. The parity tests read `../legacy/`.
The files in `public/next/` redirect the former preview. See [deployment and rollback](../README.md#deploy).

```sh
cd app && npm ci
npm run dev          # http://localhost:5173/gridschool/   (design tokens: ...?tokens)
npm run typecheck    # tsc -b, strict
npm run lint         # ESLint (strict, type-checked) + Prettier check;  npm run format fixes formatting
npm test             # Vitest (src/**/*.test.ts[x])
npm run e2e          # build, then Playwright: 402x874 + 1280x800, Chromium + WebKit
npm run check        # all of the above
npm run shots -- <out dir> [reference screenshots dir]   # screenshots (+ side-by-side sheets)
```

Layout: `src/shell` (App frame, router, theme, service worker registration), `src/screens` (one file per screen),
`src/motion` (screens turning into each other; loaded after the first one, and the app works without it),
`src/ui` (shared pieces), `src/styles` (tokens.css, fonts, base, contrast math), `src/engine` (puzzles and lessons),
`src/save` (progress), `src/dev` (local `?ui` and `?tokens` pages), `build` (service worker template + plugin), `e2e` (Playwright).
